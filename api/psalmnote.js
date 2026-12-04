/**
 * Vercel Serverless Function: /api/psalmnote
 * Mengambil metadata, chord, dan lirik lagu dari halaman publik psalmnote.com/song/...
 * untuk mempermudah pengisian lagu baru ke Setlist & Song Bank Royal Priesthood.
 */

function decodeHtmlEntities(str) {
  if (!str) return '';
  const decodeOnce = (input) => String(input)
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&lsquo;|&rsquo;|&#0*39;|&#0*8216;|&#0*8217;/gi, "'")
    .replace(/&ldquo;|&rdquo;|&#0*8220;|&#0*8221;/gi, '"')
    .replace(/&ndash;/gi, '–')
    .replace(/&mdash;/gi, '—')
    .replace(/&#0*(\d+);/g, (m, dec) => {
      const code = parseInt(dec, 10);
      return code > 0 && code <= 0x10FFFF ? String.fromCodePoint(code) : m;
    })
    .replace(/&#x([0-9a-f]+);/gi, (m, hex) => {
      const code = parseInt(hex, 16);
      return code > 0 && code <= 0x10FFFF ? String.fromCodePoint(code) : m;
    });
  return decodeOnce(decodeOnce(str));
}

function stripTags(html) {
  return decodeHtmlEntities(String(html || '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
}

function normalizeLanguageCode(raw) {
  const code = String(raw || '').trim().toLowerCase();
  const map = {
    eng: 'English',
    en: 'English',
    english: 'English',
    ind: 'Indonesia',
    id: 'Indonesia',
    indonesia: 'Indonesia',
    indonesian: 'Indonesia',
    zho: 'Mandarin',
    zh: 'Mandarin',
    bilingual: 'Bilingual'
  };
  return map[code] || (raw ? raw.trim() : 'Indonesia');
}

function extractPsalmNoteMediaVersions(html) {
  const youtubeVersions = [];
  const spotifyVersions = [];
  const seenYtIds = new Set();
  const seenSpKeys = new Set();

  let lastHeading = '';
  let lastHeadingPos = -1;
  const tokenRegex = /<h4[^>]*>([\s\S]*?)<\/h4>|<iframe([^>]*)>|<a[^>]*href="(https?:\/\/(?:open|embed)\.spotify\.com\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  const parseSpotifyKindId = (rawUrl) => {
    const u = String(rawUrl || '').trim();
    const openMatch = u.match(/open\.spotify\.com\/(?:intl-[a-z]+\/)?(?:embed\/)?(track|album|playlist|episode)\/([A-Za-z0-9]+)/i);
    if (openMatch) return { kind: openMatch[1].toLowerCase(), id: openMatch[2] };
    const uriMatch = u.match(/spotify:(track|album|playlist|episode):([A-Za-z0-9]+)/i);
    if (uriMatch) return { kind: uriMatch[1].toLowerCase(), id: uriMatch[2] };
    return null;
  };

  let tok;
  while ((tok = tokenRegex.exec(html)) !== null) {
    if (tok[1] !== undefined) {
      lastHeading = stripTags(tok[1]);
      lastHeadingPos = tok.index;
      continue;
    }

    const nearHeading = lastHeadingPos >= 0 && (tok.index - lastHeadingPos) < 500 ? lastHeading : '';
    if (tok[2] !== undefined) {
      const attrs = tok[2];
      const srcMatch = /src="([^"]+)"/i.exec(attrs);
      const src = srcMatch ? decodeHtmlEntities(srcMatch[1]) : '';
      const titleAttrMatch = /title="([^"]+)"/i.exec(attrs);
      const titleAttr = titleAttrMatch ? decodeHtmlEntities(titleAttrMatch[1]) : '';

      const ytMatch = src.match(/^https?:\/\/(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be)\/(?:embed\/|live\/|shorts\/|watch\?v=)([A-Za-z0-9_-]{6,})/i);
      if (ytMatch && !seenYtIds.has(ytMatch[1])) {
        const vid = ytMatch[1];
        seenYtIds.add(vid);
        const titleFallback = titleAttr.replace(/^Youtube\s*video\s*[-–—:]\s*/i, '').trim();
        youtubeVersions.push({
          label: nearHeading || titleFallback || `Versi ${youtubeVersions.length + 1}`,
          url: `https://www.youtube.com/watch?v=${vid}`
        });
        lastHeading = '';
        lastHeadingPos = -1;
        continue;
      }

      const spInfo = parseSpotifyKindId(src);
      if (spInfo) {
        const dedupeKey = `${spInfo.kind}:${spInfo.id}`;
        if (!seenSpKeys.has(dedupeKey)) {
          seenSpKeys.add(dedupeKey);
          const spFallback = titleAttr.replace(/^Spotify\s*(?:track|album|playlist|episode)?\s*[-–—:]\s*/i, '').trim();
          spotifyVersions.push({
            label: nearHeading || spFallback || `Spotify ${spotifyVersions.length + 1}`,
            url: `https://open.spotify.com/${spInfo.kind}/${spInfo.id}`
          });
          lastHeading = '';
          lastHeadingPos = -1;
        }
      }
      continue;
    }

    if (tok[3]) {
      const spInfo = parseSpotifyKindId(decodeHtmlEntities(tok[3]));
      if (spInfo) {
        const dedupeKey = `${spInfo.kind}:${spInfo.id}`;
        if (!seenSpKeys.has(dedupeKey)) {
          seenSpKeys.add(dedupeKey);
          const linkText = stripTags(tok[4] || '');
          spotifyVersions.push({
            label: nearHeading || linkText || `Spotify ${spotifyVersions.length + 1}`,
            url: `https://open.spotify.com/${spInfo.kind}/${spInfo.id}`
          });
          lastHeading = '';
          lastHeadingPos = -1;
        }
      }
    }
  }

  return {
    youtubeUrl: youtubeVersions[0]?.url || '',
    youtubeVersions,
    spotifyUrl: spotifyVersions[0]?.url || '',
    spotifyVersions
  };
}

function parsePsalmNoteHtml(html, sourceUrl) {
  const titleMatch = /<h1[^>]*class="[^"]*songviewer-h1[^"]*"[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
  const ogTitleMatch = /<meta[^>]*property="og:site_name"[^>]*content="([^"]+)"/i.exec(html)
    || /<title>([\s\S]*?)<\/title>/i.exec(html);
  const rawTitle = titleMatch
    ? stripTags(titleMatch[1].replace(/<svg[\s\S]*?<\/svg>/gi, ''))
    : stripTags((ogTitleMatch && ogTitleMatch[1]) || '').split(/\s+chords\s*&\s*lyrics/i)[0].trim();

  const artistMatch = /<div[^>]*data-cy="artist"[^>]*>([\s\S]*?)<\/div>\s*<\/a>\s*<\/div>/i.exec(html)
    || /<div[^>]*data-cy="artist"[^>]*>([\s\S]*?)<\/div>/i.exec(html);
  const artist = artistMatch ? stripTags(artistMatch[1]) : '';

  const albumMatch = /<div[^>]*data-cy="album"[^>]*>([\s\S]*?)<\/div>\s*<\/a>\s*<\/div>/i.exec(html)
    || /<div[^>]*data-cy="album"[^>]*>([\s\S]*?)<\/div>/i.exec(html);
  const album = albumMatch ? stripTags(albumMatch[1]) : '';

  const songTypeMatch = /Song type<\/div>\s*<div[^>]*>([\s\S]*?)<\/div>/i.exec(html);
  const songType = songTypeMatch ? stripTags(songTypeMatch[1]) : '';

  const langMatch = /Language<\/div>\s*<div[^>]*>([\s\S]*?)<\/div>/i.exec(html);
  const language = normalizeLanguageCode(langMatch ? stripTags(langMatch[1]) : '');

  const keyMatch = /data-cy="chord-base"[^>]*>([\s\S]*?)<\/span>/i.exec(html);
  const key = keyMatch ? stripTags(keyMatch[1]) : 'C';

  const coverMatch = /<link[^>]*rel="preload"[^>]*href="(https:\/\/www\.psalmnote\.com\/album-image\/[^"]+)"/i.exec(html)
    || /<meta[^>]*property="og:image"[^>]*content="([^"]+)"/i.exec(html);
  const coverImage = coverMatch ? decodeHtmlEntities(coverMatch[1]) : '';

  const kwMetaMatch = /<meta[^>]*name="keywords"[^>]*content="([^"]+)"/i.exec(html);
  const metaKeywords = kwMetaMatch
    ? decodeHtmlEntities(kwMetaMatch[1]).split(',').map(s => s.trim()).filter(Boolean)
    : [];

  // Extract structured song parts with preserved chord alignment spacing
  const contentStart = html.indexOf('songviewer-content');
  const bodyHtml = contentStart >= 0 ? html.slice(contentStart, contentStart + 35000) : html;

  const partRegex = /song-part-tag[^>]*>([\s\S]*?)<\/button>([\s\S]*?)(?=<button[^>]*song-part-tag|<\/div>\s*<\/div>\s*<\/div>\s*<div[^>]*class="d-flex|$)/gi;
  const lineRegex = /<section[^>]*class="([^"]*(?:chords-line|lyric)[^"]*)"[^>]*>([\s\S]*?)<\/section>/gi;

  const formattedBlocks = [];
  const songPartsOrder = [];
  let partMatch;
  while ((partMatch = partRegex.exec(bodyHtml)) !== null) {
    const rawTag = decodeHtmlEntities(partMatch[1].replace(/<[^>]+>/g, '')).replace(/[\[\]]/g, '').replace(/\s+/g, ' ').trim();
    const partBody = partMatch[2] || '';
    if (rawTag) songPartsOrder.push(rawTag);

    const lines = [];
    if (rawTag) lines.push(`[${rawTag}]`);
    let lm;
    lineRegex.lastIndex = 0;
    while ((lm = lineRegex.exec(partBody)) !== null) {
      // Preserve leading and internal spacing on chord/lyric lines
      const rawLine = decodeHtmlEntities(lm[2].replace(/<[^>]+>/g, '')).replace(/\r?\n/g, ' ').replace(/\s+$/, '');
      if (rawLine.trim()) lines.push(rawLine);
    }
    if (lines.length > 0) formattedBlocks.push(lines.join('\n'));
  }

  // Fallback if no explicit song-part-tag wrappers were matched
  if (formattedBlocks.length === 0) {
    const fallbackLines = [];
    let lm;
    lineRegex.lastIndex = 0;
    while ((lm = lineRegex.exec(bodyHtml)) !== null) {
      const rawLine = decodeHtmlEntities(lm[2].replace(/<[^>]+>/g, '')).replace(/\r?\n/g, ' ').replace(/\s+$/, '');
      if (rawLine.trim()) fallbackLines.push(rawLine);
    }
    if (fallbackLines.length > 0) formattedBlocks.push(fallbackLines.join('\n'));
  }

  const lyricsAndChords = formattedBlocks.join('\n\n').trim();
  const isFast = /upbeat|fast|praise|cepat|joyful/i.test(songType);
  const tempoCategory = isFast ? 'Lagu Cepat' : 'Lagu Lambat';

  const cleanKeywords = Array.from(new Set([
    rawTitle,
    ...metaKeywords.filter(k => k.length < 40 && !/chords|lyrics|psalmnote/i.test(k))
  ].filter(Boolean))).slice(0, 6);

  const media = extractPsalmNoteMediaVersions(html);

  return {
    title: rawTitle,
    artist,
    album,
    coverImage,
    songType: songType || (tempoCategory === 'Lagu Cepat' ? 'Upbeat (Praise)' : 'Slowbeat (Worship)'),
    tempoCategory,
    language,
    key,
    songOrder: songPartsOrder.join(' → '),
    keywords: cleanKeywords,
    youtubeUrl: media.youtubeUrl,
    youtubeVersions: media.youtubeVersions,
    spotifyUrl: media.spotifyUrl,
    spotifyVersions: media.spotifyVersions,
    lyrics: lyricsAndChords,
    psalmNoteUrl: sourceUrl
  };
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'GET') return res.status(405).json({ success: false, message: 'Method Not Allowed' });

  const rawUrl = typeof req.query?.url === 'string' ? req.query.url.trim() : '';
  if (!rawUrl) {
    return res.status(400).json({ success: false, message: 'Parameter url wajib diisi (contoh: https://www.psalmnote.com/song/...).' });
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(rawUrl.startsWith('http') ? rawUrl : 'https://' + rawUrl);
  } catch {
    return res.status(400).json({ success: false, message: 'Format URL tidak valid.' });
  }

  const host = parsedUrl.hostname.toLowerCase();
  if (host !== 'psalmnote.com' && host !== 'www.psalmnote.com') {
    return res.status(400).json({ success: false, message: 'Hanya mendukung link dari psalmnote.com.' });
  }

  // Normalize /app/song/<slug> -> /song/<slug> for reliable SSR extraction
  let pathname = parsedUrl.pathname || '/';
  if (pathname.startsWith('/app/song/')) {
    pathname = pathname.replace(/^\/app\/song\//, '/song/');
  }
  if (!pathname.startsWith('/song/')) {
    return res.status(400).json({ success: false, message: 'Gunakan link halaman lagu PsalmNote (contoh: https://www.psalmnote.com/song/...).' });
  }

  const targetUrl = `https://www.psalmnote.com${pathname}`;
  try {
    const upstream = await fetch(targetUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; RoyalPriesthoodApp/1.0)',
        'Accept': 'text/html'
      }
    });
    if (!upstream.ok) {
      return res.status(upstream.status === 404 ? 404 : 502).json({
        success: false,
        message: upstream.status === 404 ? 'Lagu tidak ditemukan di PsalmNote.' : `Gagal mengambil data PsalmNote (HTTP ${upstream.status}).`
      });
    }
    const html = await upstream.text();
    const song = parsePsalmNoteHtml(html, targetUrl);
    if (!song.title && !song.lyrics) {
      return res.status(422).json({ success: false, message: 'Struktur halaman PsalmNote tidak memuat data lirik/chord.' });
    }
    return res.status(200).json({ success: true, song });
  } catch (err) {
    return res.status(502).json({ success: false, message: 'Koneksi ke PsalmNote gagal: ' + err.message });
  }
}
