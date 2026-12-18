// Membaca materi edifikasi dari Word (.docx) atau teks tempel. Dipakai juga oleh Node untuk pengujian.
(function (root) {
  const REF = /^(?:Kisah Para Rasul|KISAH PARA RASUL|(?:[1-3]\s?)?[A-Z][a-zA-Z-]+(?:\s[A-Z][a-zA-Z]+)?)\s\d+(?::\d+[a-z]?(?:\s?[–—-]\s?\d+(?::\d+)?)?(?:[,;]\s?\d+(?:[–—-]\d+)?)*)?/;
  const clean = s => String(s || '').replace(/\*+/g, '').replace(/[⁠​﻿]/g, '').replace(/\s+/g, ' ').trim();

  // ---------- DOCX ----------
  async function inflateRaw(bytes) {
    if (typeof DecompressionStream !== 'function') throw new Error('Browser ini belum bisa membaca file Word. Salin isinya lalu tempel sebagai teks.');
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  async function readZipEntry(buffer, name) {
    const view = new DataView(buffer);
    const bytes = new Uint8Array(buffer);
    let end = buffer.byteLength - 22;
    while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0) throw new Error('File ini bukan dokumen Word (.docx).');
    let pos = view.getUint32(end + 16, true);
    const count = view.getUint16(end + 10, true);
    for (let i = 0; i < count; i++) {
      const size = view.getUint32(pos + 20, true);
      const nameLen = view.getUint16(pos + 28, true);
      const entry = new TextDecoder().decode(bytes.subarray(pos + 46, pos + 46 + nameLen));
      if (entry === name) {
        const local = view.getUint32(pos + 42, true);
        const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
        const data = bytes.subarray(start, start + size);
        return new TextDecoder().decode(view.getUint16(pos + 10, true) === 0 ? data : await inflateRaw(data));
      }
      pos += 46 + nameLen + view.getUint16(pos + 30, true) + view.getUint16(pos + 32, true);
    }
    throw new Error('File ini bukan dokumen Word (.docx).');
  }

  const decodeXml = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d)).replace(/&amp;/g, '&');

  function docxXmlToText(xml) {
    const body = xml.replace(/<mc:Fallback>[\s\S]*?<\/mc:Fallback>/g, '').replace(/<w:del [\s\S]*?<\/w:del>/g, '');
    const out = [];
    for (const p of body.match(/<w:p[ >][\s\S]*?<\/w:p>/g) || []) {
      const text = decodeXml(p.replace(/<w:(?:br|cr)\b[^>]*>/g, '\n').replace(/<w:tab\/>/g, ' ').replace(/<(?!w:t[ >]|\/w:t>)[^>]+>/g, '')
        .replace(/<w:t(?: [^>]*)?>|<\/w:t>/g, ''));
      const bullet = /<w:numPr>/.test(p) && !/<w:numId w:val="0"\/>/.test(p) && !/^\s*(?:\d+\.|[•\-])/.test(text) ? '• ' : '';
      text.split('\n').forEach((line, i) => out.push((i === 0 && line.trim() ? bullet : '') + line));
    }
    return out.join('\n');
  }

  async function docxToText(file) {
    return docxXmlToText(await readZipEntry(await file.arrayBuffer(), 'word/document.xml'));
  }

  // ---------- SETLIST MINGGUAN ----------
  const norm = s => clean(s).toLowerCase().replace(/\s*[:：]\s*$/, '').replace(/\bdan\b/g, '&').replace(/\s*([&/])\s*/g, '$1').trim();
  const SECTIONS = {
    'tema bulan': 'theme', 'tema bulanan': 'theme', 'subtema minggu': 'subtheme', 'subtema minggu ini': 'subtheme',
    'bacaan firman': 'reading', 'konsep lagu': 'concept', 'fokus&tujuan': 'focus', 'kerangka lagu': 'frame',
    'handout tim': 'handout', 'catatan teknis': 'technical', 'panduan diskusi tim': 'discussion',
    'contoh narasi wl': 'wl', 'narasi wl': 'wl', 'dresscode': 'dress', 'dress code': 'dress',
    'renungan&refleksi mingguan': 'reflection', 'renungan mingguan': 'reflection',
    'refleksi&tuntunan doa mingguan': 'prayer', 'tuntunan doa mingguan': 'prayer', 'doa penutup': 'closing'
  };
  const LABELS = {
    reading: { 'ayat utama': 'main', 'ayat fokus': 'main', 'ayat pendukung': 'support' },
    focus: { 'fokus': 'focus', 'fokus utama': 'focus', 'tujuan': 'goals' },
    handout: {
      'subtema': 'theme', 'tema': 'theme', 'ayat fokus': 'verse', 'pesan utama': 'message', 'pesan utama tim': 'message', 'alur pemahaman': 'flow',
      'arah sikap hati': 'heart', 'arah sikap hati tim': 'heart', 'sikap hati': 'heart', 'sikap hati tim': 'heart', 'mood musikal': 'mood', 'arah musikal': 'direction',
      'pengingat': 'reminder', 'pengingat tim': 'reminder', 'pengingat bagi tim pelayan': 'reminder'
    },
    discussion: { 'renungan tim': 'devotion', 'refleksi tim': 'questions', 'doa tim': 'prayer' },
    wl: {
      'opening': 'opening', 'pembukaan': 'opening', 'transisi praise': 'praiseTransition', 'transisi pujian': 'praiseTransition',
      'menuju penyembahan': 'intimacyTransition', 'transisi penyembahan': 'intimacyTransition', 'sebelum firman': 'beforeSermon', 'penutup': 'closing', 'closing': 'closing'
    },
    dress: { 'rekomendasi': 'rec', 'rekomendasi warna': 'rec', 'warna': 'color', 'gaya': 'style', 'nuansa': 'note', 'catatan': 'note' }
  };
  const FRAMES = {
    'penyembahan awal': 'openingWorship', 'pujian': 'praise', 'penyembahan intim': 'closingWorship',
    'penyembahan intim/penutup': 'closingWorship', 'penyembahan penutup': 'closingWorship'
  };
  const FRAME_LABELS = { 'tujuan': 'purpose', 'nuansa': 'nuance', 'penekanan teologis': 'theological' };
  const isBullet = s => /^\s*[•\-▪◦·]\s*/.test(s);
  const unbullet = s => clean(s.replace(/^\s*[•\-▪◦·]\s*/, ''));
  const refOf = s => (REF.exec(s) || [''])[0];
  // "Matius 4:17; Kisah Para Rasul 2:38": seluruh baris berisi satu atau beberapa rujukan
  const isRefs = s => { const p = String(s || '').replace(/\.$/, '').split(/\s*;\s*/).filter(Boolean); return p.length > 0 && p.every(x => refOf(x) === x); };
  const isTitleLine = s => s.length < 90 && !/[.?!:;,”"…]$/.test(s) && !/^["“]/.test(s);

  function matchLabel(line, labels) {
    const m = /^([^:：]{2,40})[:：]\s*(.*)$/.exec(line);
    const key = labels[norm(m ? m[1] : line)];
    return key ? { key, value: m ? clean(m[2]) : '' } : null;
  }

  function parseWeekly(text) {
    const ed = {
      songFramework: { openingWorship: {}, praise: {}, closingWorship: {} }, focusObjectives: {}, teamHandout: {}, teamDiscussion: {}, wlNarratives: {}, dresscode: {}, weeklyReflection: {}
    };
    const left = [];
    const buckets = {};
    let dateText = '';
    let section = '';
    for (const raw of String(text || '').split(/\r?\n/)) {
      const line = clean(raw);
      if (!line) continue;
      if (!dateText && !section) {
        const d = /(\d{1,2}\s+[A-Za-z]+\s+\d{4})/.exec(line);
        if (d) { dateText = d[1]; if (/setlist/i.test(line)) continue; }
      }
      const inline = /^([^:：]{2,40})[:：]\s*(.+)$/.exec(line);
      const whole = !isBullet(raw) && SECTIONS[norm(line)];
      const part = inline && ['theme', 'subtheme', 'dress'].includes(SECTIONS[norm(inline[1])]) ? SECTIONS[norm(inline[1])] : '';
      if (whole || part) {
        section = whole || part;
        buckets[section] = buckets[section] || [];
        if (!whole) buckets[section].push(clean(inline[2]));
        continue;
      }
      if (!section) left.push(line); else buckets[section].push(isBullet(raw) ? '• ' + unbullet(raw) : line);
    }
    const get = k => buckets[k] || [];
    const group = k => {
      const out = { _: [] };
      let cur = '_';
      for (const line of get(k)) {
        const lb = !isBullet(line) && matchLabel(line, LABELS[k]);
        if (lb) { cur = lb.key; out[cur] = out[cur] || []; if (lb.value) out[cur].push(lb.value); } else out[cur].push(line);
      }
      return out;
    };
    const text1 = arr => (arr || []).map(l => isBullet(l) ? '• ' + unbullet(l) : l).join('\n');
    const list = arr => (arr || []).map(unbullet).filter(Boolean);

    ed.themeMonth = get('theme').map(unbullet).join(' ');
    const sub = get('subtheme').slice();
    ed.subtheme = unbullet(sub.shift() || '');
    ed.subthemeDesc = text1(sub);

    const rd = group('reading');
    const main = (rd.main || []).slice();
    const refs = rd._.filter(l => isBullet(l) || isRefs(l)).map(unbullet);
    const mains = [unbullet(main.shift() || '') || refs.shift() || ''];
    while (main.length && isRefs(unbullet(main[0]))) mains.push(unbullet(main.shift()));
    ed.mainVerse = mains.filter(Boolean).join('; ');
    const rest = [...rd._.filter(l => !isBullet(l) && !isRefs(l)), ...main];
    ed.mainVerseQuote = text1(rest.filter(l => !isBullet(l)));
    const pts = rest.filter(isBullet).map(unbullet);
    ed.readingPoints = pts.filter(p => !refOf(p));
    ed.supportingVerses = [...list(rd.support), ...pts.filter(p => refOf(p)), ...refs.filter(r => r !== ed.mainVerse)];

    ed.songConcept = list(get('concept'));
    const fo = group('focus');
    ed.focusObjectives = { focus: text1([...(fo.focus || []), ...fo._]), objectives: list(fo.goals) };

    let frame = '';
    let field = '';
    for (const line of get('frame')) {
      const f = !isBullet(line) && FRAMES[norm(line)];
      if (f) { frame = f; field = ''; continue; }
      const lb = frame && !isBullet(line) && matchLabel(line, FRAME_LABELS);
      if (lb) { field = lb.key; if (lb.value) ed.songFramework[frame][field] = lb.value; continue; }
      // Daftar lagu & lirik yang disisipkan di kerangka bukan bagian materi
      if (!frame || !field || isBullet(line) || /^https?:/.test(line)) { field = ''; left.push(unbullet(line)); continue; }
      const cur = ed.songFramework[frame];
      cur[field] = cur[field] ? cur[field] + '\n' + line : line;
    }

    const h = group('handout');
    ed.teamHandout = {
      focusVerse: text1(h.verse), mainMessage: text1(h.message), learningFlow: list(h.flow), heartAttitude: list(h.heart).join('\n'),
      servantReminder: text1(h.reminder), mood: [text1(h.mood), text1(h.direction)].filter(Boolean).join('\n')
    };
    left.push(...h._);
    ed.technicalNotes = list(get('technical'));
    const dc = group('discussion');
    ed.teamDiscussion = { devotion: text1([...dc._, ...(dc.devotion || [])]), reflectionQuestions: list(dc.questions), prayer: text1(dc.prayer) };
    const wl = group('wl');
    ['opening', 'praiseTransition', 'intimacyTransition', 'beforeSermon', 'closing'].forEach(k => { ed.wlNarratives[k] = text1(wl[k]); });
    left.push(...wl._);

    const ds = group('dress');
    const first = arr => (arr || []).slice(0, 1);
    const extra = [...(ds.rec || []).slice(1), ...(ds.color || []).slice(1), ...(ds.style || []).slice(1)];
    ed.dresscode = {
      palette: [...first(ds.rec), ...first(ds.color), ...ds._.slice(0, 1)].map(unbullet).join(' — '),
      style: text1(first(ds.style)), note: text1([...ds._.slice(1), ...extra, ...(ds.note || [])])
    };

    const wr = { theme: '', verse: '', intro: '', points: [], questions: [], commitment: [] };
    let mode = '';
    let pt = null;
    const addBody = line => { if (pt) pt.body = pt.body ? pt.body + '\n' + line : line; else wr.intro = wr.intro ? wr.intro + '\n' + line : line; };
    for (const line of get('reflection')) {
      const lb = !isBullet(line) && matchLabel(line, {
        'tema': 'theme', 'bacaan': 'verse', 'ayat utama': 'verse', 'ayat fokus': 'verse', 'firman': 'verse', 'refleksi': 'q', 'pertanyaan refleksi': 'q', 'komitmen minggu ini': 'commit', 'komitmen': 'commit', 'refleksi pribadi': 'questions'
      });
      if (lb) {
        mode = lb.key;
        if (!lb.value) continue;
        if (mode === 'theme') wr.theme = lb.value;
        else if (mode === 'verse') { if (pt) pt.verse = lb.value; else wr.verse = lb.value; }
        else if (mode === 'q') { if (pt) pt.question = lb.value; else wr.questions.push(lb.value); }
        else (mode === 'commit' ? wr.commitment : wr.questions).push(lb.value);
        if (['theme', 'verse', 'q'].includes(mode)) mode = '';
        continue;
      }
      if (mode === 'commit') wr.commitment.push(unbullet(line));
      else if (mode === 'questions') wr.questions.push(unbullet(line));
      else if (mode === 'theme') { wr.theme = line; mode = ''; }
      else if (mode === 'verse') { if (pt) pt.verse = line; else wr.verse = line; mode = ''; }
      else if (mode === 'q') { if (pt) pt.question = line; else wr.questions.push(line); mode = ''; }
      else if (!isBullet(line) && isTitleLine(line)) {
        if (!wr.theme && !wr.intro && !pt) wr.theme = line;
        else { pt = { title: line, verse: '', body: '', question: '' }; wr.points.push(pt); }
      } else addBody(line);
    }
    ed.weeklyReflection = wr;

    ed.weeklyPrayerGuide = [];
    ed.prayerFocus = '';
    let day = null;
    for (const line of get('prayer')) {
      const d = /^(Hari\s*\d+(?:\s*[–—-]\s*\d+)?(?:\s*\([^)]*\))?)\s*[:—–-]?\s*(.*)$/i.exec(line);
      if (d && !isBullet(line)) { day = { days: d[1], title: d[2], verse: '', instruction: '', points: [] }; ed.weeklyPrayerGuide.push(day); continue; }
      const lb = matchLabel(line, { 'fokus doa': 'focus', 'bacaan': 'verse', 'firman': 'verse', 'pokok doa': 'points' });
      if (lb) { if (lb.key === 'focus') ed.prayerFocus = lb.value; else if (lb.key === 'verse' && day) day.verse = lb.value; else if (day && lb.value) day.points.push(lb.value); continue; }
      if (!day) ed.prayerFocus = ed.prayerFocus ? ed.prayerFocus + '\n' + unbullet(line) : unbullet(line);
      else if (isBullet(line)) day.points.push(unbullet(line));
      else if (!day.title && isTitleLine(line)) day.title = line;
      else day.instruction = day.instruction ? day.instruction + '\n' + line : line;
    }
    ed.closingPrayer = text1(get('closing'));
    return { ed, dateText, left: left.filter(Boolean), found: Object.keys(buckets).length };
  }

  // ---------- GENERAL OUTLINE BULANAN ----------
  function splitLong(text) {
    if (text.length < 520) return [text];
    const out = [];
    let cur = '';
    for (const s of text.split(/(?<=[.!?]["”’)]?)\s+(?=["“A-Z])/)) {
      if (cur && (cur + ' ' + s).length > 460) { out.push(cur); cur = s; } else cur = cur ? cur + ' ' + s : s;
    }
    if (cur.length < 90 && out.length) out[out.length - 1] += ' ' + cur; else if (cur) out.push(cur);
    return out;
  }

  function parseOutline(text) {
    const articles = [];
    let art = null;
    let mode = '';
    const start = (date, title) => { art = { date, title: title || '', verse: '', message: '', blocks: [], words: 0 }; articles.push(art); mode = 'head'; };
    const push = b => art.blocks.push(b);
    for (const raw of String(text || '').split(/\r?\n/)) {
      const line = clean(raw);
      if (!line) continue;
      // "6 Desember 2026" atau "1. Minggu, 3 Januari 2027"
      const d = /^(?:\d+\.\s*)?(?:(?:Minggu|Senin|Selasa|Rabu|Kamis|Jumat|Sabtu)\s*,?\s*)?(\d{1,2}\s+[A-Za-z]{3,10}\s+\d{4})\s*(?:[–—:-]\s*(.+))?$/i.exec(line);
      if (d) { start(d[1], d[2]); if (d[2]) mode = 'body'; continue; }
      if (/^kesimpulan bulan\b/i.test(line)) { start('', line); art.closing = true; mode = 'body'; continue; }
      if (!art) start('', '');
      art.words += line.split(' ').length;
      const bullet = isBullet(raw);
      const last = art.blocks[art.blocks.length - 1];
      const lead = /^(tema|subtema|ayat utama|ayat fokus|pesan utama)\s*[:：]\s*(.+)$/i.exec(line);
      if (art.date && lead) {
        const key = lead[1].toLowerCase();
        if (/tema/.test(key) && !art.title) { art.title = lead[2]; continue; }
        if (/ayat/.test(key) && !art.verse) { art.verse = lead[2]; continue; }
        if (/pesan/.test(key) && !art.message) { art.message = lead[2]; mode = 'body'; push({ t: 'h', text: lead[1] }); push({ t: 'p', text: lead[2] }); continue; }
      }
      if (mode === 'head') {
        if (!art.title) {
          const v = /^(.*?)\s*\(([^)]+)\)$/.exec(line);
          if (v && refOf(v[2])) { art.title = v[1]; art.verse = v[2]; mode = 'body'; } else art.title = line;
          art.title = art.title.replace(/^["“”]|["“”]$/g, '');
          continue;
        }
        mode = 'body';
        if (isRefs(line)) { art.verse = line; continue; }
      }
      const label = norm(line);
      if (/^pertanyaan pembuka$/.test(label)) { mode = 'opening'; continue; }
      if (/^(penerapan|aplikasi)$/.test(label)) { mode = 'apply'; push({ t: 'apply', items: [] }); continue; }
      if (/^(peneguhan|kesimpulan)$/.test(label)) { mode = 'affirm'; push({ t: 'affirm', title: line.replace(/:$/, ''), items: [] }); continue; }
      if (/^garis besar$/.test(label)) continue;
      if (/^(?:\d+\s+poin utama|pesan penutup|fokus utama\b.*)\s*:$/i.test(line)) { mode = 'body'; push({ t: 'h', text: line }); continue; }
      const use = /^penerapan\s*[:：]\s*(.+)$/i.exec(line);
      if (use) { push({ t: 'apply', items: [use[1]] }); mode = 'body'; continue; }
      const num = /^(\d+)\.\s*(.+)$/.exec(line);
      if (mode === 'affirm') {
        const body = num ? num[2] : unbullet(line);
        if (!num && !bullet && last.items.length) { last.items[last.items.length - 1].text += ' ' + body; continue; }
        const m = /^(.{3,70}?)(?:\s+[–—]\s+|:\s+|\.\s+)(.+)$/.exec(body);
        last.items.push(m ? { title: m[1], text: m[2] } : { title: '', text: body });
        continue;
      }
      if (num && num[2].length <= 130 && !/\?$/.test(num[2])) {
        const m = /^(.*?)\s*\(([^)]+)\)\.?$/.exec(num[2]);
        push({ t: 'point', n: num[1], title: m ? m[1] : num[2], sub: m ? m[2] : '' });
        mode = 'point';
        continue;
      }
      if (mode === 'apply') { last.items.push(num ? num[2] : unbullet(line)); continue; }
      if (mode === 'opening') {
        if (bullet || /\?["”]?$/.test(line)) {
          if (last?.t === 'ask') last.items.push(unbullet(line)); else push({ t: 'ask', items: [unbullet(line)] });
          continue;
        }
        mode = 'body';
      }
      const ref = refOf(line);
      if (ref.includes(':') && last?.t === 'point' && /^\s*["“‘']?\s*[A-Z]/.test(line.slice(ref.length)) && line.length > ref.length + 20) {
        push({ t: 'scripture', ref, text: line.slice(ref.length).replace(/^[\s"“]+|[\s"”]+$/g, '') });
      } else if (/^["“”]/.test(line) && /["”](?:\s*\([^)]*\))?\.?$/.test(line)) {
        const m = /^["“”]\s*([\s\S]*?)["”](?:\s*\(([^)]*)\))?\.?$/.exec(line);
        push({ t: 'scripture', ref: m?.[2] || '', text: m ? m[1] : line });
      } else if (bullet) {
        if (last?.t === 'list') last.items.push(unbullet(line)); else push({ t: 'list', items: [unbullet(line)] });
      } else if (line.length < 70 && isTitleLine(line)) push({ t: 'h', text: line });
      else push({ t: 'p', text: line });
    }
    return articles.filter(a => a.title || a.blocks.length);
  }

  // Judul tema & fokus bulan dari bagian pembuka ringkasan bulanan
  function parseOutlineTheme(text) {
    const lines = String(text || '').split(/\r?\n/).map(clean).filter(Boolean).slice(0, 12);
    const value = re => (lines.map(l => re.exec(l)).find(Boolean) || [])[1] || '';
    const year = value(/^tema tahun(?:\s+\d{4})?\s*:\s*(.+)$/i);
    const month = value(/^tema (?:bulan(?:an)?(?:\s+[a-z]+)?|januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember)(?:\s+\d{4})?\s*:\s*(.+)$/i);
    const at = lines.findIndex(l => /^fokus utama\b.*:/i.test(l));
    const focus = at < 0 ? '' : lines[at].replace(/^[^:]*:\s*/, '') || lines[at + 1] || '';
    return { title: month ? [year, month].filter(Boolean).join(' - ') : '', summary: focus };
  }

  root.RPEdifikasiParser = { parseOutlineTheme, isRefs, docxToText, docxXmlToText, parseWeekly, parseOutline, splitLong, refOf };
  if (typeof module !== 'undefined') module.exports = root.RPEdifikasiParser;
})(typeof window !== 'undefined' ? window : globalThis);
