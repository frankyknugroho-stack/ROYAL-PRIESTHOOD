// Mencegah lagu tercatat ganda di SONG BANK: diperiksa saat judul/link diisi dan sekali lagi saat disimpan.
// Judul sama bisa saja lagu atau versi lain, jadi pengguna yang memutuskan; aplikasi tidak menggabungkan sendiri.
const SD_FORMS = ['newSong', 'sbNew', 'sbEd'];
const sdForm = {};

function sdTitleKey(title) {
  const plain = String(title || '').replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/\b(feat|ft)\b\.?.*$/i, ' ');
  const key = t => normalizeSongSearchText(t).replace(/\s+/g, '');
  return key(plain) || key(title);
}

function sdMediaKey(url) {
  const yt = extractYoutubeId(url);
  if (yt) return 'yt:' + yt;
  const sp = extractSpotifyEmbedInfo(url);
  return sp ? 'sp:' + sp.canonicalUrl : '';
}

function sdMediaKeys(song) {
  const urls = [...getSongVersions(song), ...getSongSpotifyVersions(song)].map(v => v.url).concat(song.youtubeUrl, song.spotifyUrl);
  return new Set(urls.map(sdMediaKey).filter(Boolean));
}

function sdDistance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

function sdSimilarTitle(a, b) {
  const len = Math.min(a.length, b.length);
  const limit = len >= 14 ? 2 : len >= 8 ? 1 : 0;
  return Math.abs(a.length - b.length) <= limit && sdDistance(a, b) <= limit;
}

// 'media' = video/lagu yang persis sama, 'title' = judul sama, 'similar' = judul hampir sama
function sdReason(a, b) {
  for (const k of a.media) if (b.media.has(k)) return 'media';
  if (!a.title || !b.title) return '';
  if (a.title === b.title) return 'title';
  return sdSimilarTitle(a.title, b.title) ? 'similar' : '';
}

const sdSign = song => ({ title: sdTitleKey(song.title), media: sdMediaKeys(song) });
const SD_RANK = { media: 0, title: 1, similar: 2 };

function sdFind(song, excludeId = '') {
  const sign = sdSign(song);
  return (APP_STATE.songBank || []).filter(x => x && x.id !== excludeId)
    .map(x => ({ song: x, reason: sdReason(sign, sdSign(x)) }))
    .filter(m => m.reason)
    .sort((a, b) => SD_RANK[a.reason] - SD_RANK[b.reason]);
}

function sdPairs() {
  const list = (APP_STATE.songBank || []).filter(Boolean).map(song => ({ song, sign: sdSign(song) }));
  const out = [];
  list.forEach((a, i) => list.slice(i + 1).forEach(b => {
    if ((a.song.notDupOf || []).includes(b.song.id) || (b.song.notDupOf || []).includes(a.song.id)) return;
    const reason = sdReason(a.sign, b.sign);
    if (reason) out.push({ a: a.song, b: b.song, reason });
  }));
  return out.sort((x, y) => SD_RANK[x.reason] - SD_RANK[y.reason]);
}

function sdHasChords(lyrics) {
  return String(lyrics || '').split(/\r?\n/).some(l => l.trim() && !/^\s*\[[^\]]{4,}\]\s*$/.test(l) && (isChordOnlyLine(l) || /\[[A-G][#b]?(?:m|maj|sus|add|dim|aug)?\d*(?:\/[A-G][#b]?)?\]/.test(l)));
}

function sdLyricsLabel(song) {
  if (!String(song.lyrics || '').trim()) return 'Belum ada lirik';
  return sdHasChords(song.lyrics) ? 'Lirik + chord' : 'Lirik tanpa chord';
}

const sdLyricsRank = song => (!String(song.lyrics || '').trim() ? 0 : sdHasChords(song.lyrics) ? 2 : 1);
const sdReasonLabel = r => r === 'media' ? 'Link lagu sama persis' : r === 'title' ? 'Judul sama' : 'Judul mirip';
const sdEmpty = v => Array.isArray(v) ? !v.length : !String(v ?? '').trim();

// Mengisi yang masih kosong di lagu lama. Isi yang sudah ada tidak ditimpa, kecuali lirik tanpa chord
// ketika data barunya membawa chord (lirik, key, dan urutan bagian selalu pindah bersama).
function sdFill(target, src) {
  const versions = getSongVersions(target).map(v => ({ ...v }));
  const spotify = getSongSpotifyVersions(target).map(v => ({ ...v }));
  const seen = sdMediaKeys(target);
  const add = (list, items) => items.forEach(v => {
    const key = sdMediaKey(v.url);
    if (key ? seen.has(key) : list.some(x => x.url === v.url)) return;
    if (key) seen.add(key);
    list.push({ label: list.some(x => x.label === v.label) ? src.artist || `Versi ${list.length + 1}` : v.label, url: v.url });
  });
  add(versions, getSongVersions(src));
  add(spotify, getSongSpotifyVersions(src));
  target.versions = versions;
  target.spotifyVersions = spotify;
  target.youtubeUrl = versions[0]?.url || '';
  target.spotifyUrl = spotify[0]?.url || '';
  ['artist', 'album', 'songType', 'language', 'keywords', 'psalmNoteUrl', 'coverImage'].forEach(k => {
    if (sdEmpty(target[k]) && !sdEmpty(src[k])) target[k] = structuredClone(src[k]);
  });
  const better = sdLyricsRank(src) > sdLyricsRank(target);
  if (better) target.lyrics = src.lyrics;
  ['key', 'chords', 'songOrder'].forEach(k => {
    if (!sdEmpty(src[k]) && (better || sdEmpty(target[k]))) target[k] = src[k];
  });
  return target;
}

// ---- Di dalam form ----------------------------------------------------------
function sdBoxHtml(prefix, src) {
  if (!SD_FORMS.includes(prefix)) return '';
  sdForm[prefix] = { exclude: prefix === 'sbEd' ? src?.id || '' : '', link: '', separate: [] };
  return `<div id="${prefix}DupBox" aria-live="polite"></div>`;
}

function sdFormMatches(prefix) {
  const urls = list => [...document.querySelectorAll(`#${prefix}${list} .ver-url`)].map(e => ({ label: '', url: e.value.trim() })).filter(v => v.url);
  return sdFind({
    title: document.getElementById(prefix + 'Title')?.value || '',
    versions: urls('YtVersionsList'),
    spotifyVersions: urls('SpVersionsList')
  }, sdForm[prefix]?.exclude);
}

function sdRefresh(prefix, urgent = false) {
  const box = document.getElementById(prefix + 'DupBox');
  const st = sdForm[prefix];
  if (!box || !st) return [];
  const matches = sdFormMatches(prefix);
  if (!matches.some(m => m.song.id === st.link)) st.link = '';
  const linked = matches.find(m => m.song.id === st.link);
  const separate = matches.length > 0 && matches.every(m => st.separate.includes(m.song.id));
  if (!matches.length) box.innerHTML = '';
  else if (linked) box.innerHTML = `
    <div class="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-400/40 flex flex-wrap items-center justify-between gap-2">
      <div class="min-w-0 flex-1"><div class="text-xs font-bold text-emerald-300">✓ Memakai lagu yang sudah ada</div>
        <div class="text-xs mt-0.5"><strong data-no-i18n>${escapeHtml(linked.song.title)}</strong></div>
        <div class="text-[11px] opacity-75 mt-0.5">Isian di form ini melengkapi data yang masih kosong. Tidak ada lagu baru yang dibuat.</div></div>
      <button type="button" onclick="sdChoose('${prefix}', '')" class="px-3 py-1.5 rounded-full bg-white/10 text-xs font-semibold shrink-0">Batalkan pilihan</button>
    </div>`;
  else if (separate) box.innerHTML = `
    <div class="px-3.5 py-2.5 rounded-2xl bg-white/[0.06] border border-white/15 flex flex-wrap items-center justify-between gap-2 text-xs">
      <span>Akan disimpan sebagai lagu terpisah.</span>
      <button type="button" onclick="sdChoose('${prefix}', '')" class="underline font-semibold">Batalkan pilihan</button>
    </div>`;
  else {
    const edit = prefix === 'sbEd';
    box.innerHTML = `
    <div class="p-3.5 rounded-2xl bg-amber-500/10 border ${urgent ? 'border-amber-300 ring-2 ring-amber-300/50' : 'border-amber-400/40'} space-y-2.5">
      <div class="text-xs font-bold text-amber-300">⚠️ Lagu ini sepertinya sudah ada di Song Bank</div>
      ${matches.slice(0, 4).map(m => `
        <div class="flex items-center gap-3">
          <img src="${escapeHtml(getSongCoverUrl(m.song))}" alt="" class="w-14 h-10 rounded-lg object-cover shrink-0" onerror="this.onerror=null;this.src=APP_ASSETS.HERO_BANNER;" />
          <div class="min-w-0 flex-1">
            <div class="text-xs font-bold" data-no-i18n>${escapeHtml(m.song.title)}</div>
            <div class="text-[11px] opacity-75" data-no-i18n>${escapeHtml([m.song.artist, m.song.album, m.song.key && 'Key ' + m.song.key].filter(Boolean).join(' • '))}</div>
            <div class="text-[11px] text-amber-200"><span>${sdReasonLabel(m.reason)}</span> • <span>${sdLyricsLabel(m.song)}</span></div>
          </div>
          ${edit ? '' : `<button type="button" onclick="sdChoose('${prefix}', '${escapeJsArg(m.song.id)}')" class="px-3 py-1.5 rounded-full bg-rpGold text-[#090C11] text-xs font-bold shrink-0">Pakai lagu ini</button>`}
        </div>`).join('')}
      ${edit ? '<p class="text-[11px] opacity-75">Kalau memang lagu yang sama, gabungkan lewat tombol "Periksa lagu ganda" di Song Bank.</p>' : `
      <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10 text-[11px]">
        <span class="opacity-75">Lagu atau versi yang berbeda?</span>
        <button type="button" onclick="sdChoose('${prefix}', null)" class="underline font-semibold">Simpan sebagai lagu terpisah</button>
      </div>`}
    </div>`;
  }
  return matches;
}

function sdChoose(prefix, id) {
  const st = sdForm[prefix];
  if (!st) return;
  st.link = id || '';
  st.separate = id === null ? sdFormMatches(prefix).map(m => m.song.id) : [];
  sdRefresh(prefix);
}

// null = belum dipilih, jadi jangan simpan dulu
function sdResolve(prefix) {
  const matches = sdRefresh(prefix);
  const st = sdForm[prefix] || { link: '', separate: [] };
  const linked = matches.find(m => m.song.id === st.link);
  if (linked) return { link: linked.song, separate: [] };
  if (matches.every(m => st.separate.includes(m.song.id))) return { link: null, separate: matches.map(m => m.song.id) };
  sdRefresh(prefix, true);
  document.getElementById(prefix + 'DupBox')?.scrollIntoView({ block: 'center' });
  showToast('Lagu ini sepertinya sudah ada. Pilih dulu: pakai yang ada atau simpan terpisah.');
  return null;
}

function sdFillFromForm(target, data) {
  // "MDC Worship" adalah isian bawaan form, jadi belum tentu artis lagunya
  sdFill(target, { ...data, artist: data.artist === 'MDC Worship' ? '' : data.artist });
  const { actor, nowStr } = formatSongAuditStamp();
  target.modifiedBy = actor;
  target.modifiedAt = nowStr;
  trackAuditEvent('songbank', 'Lengkapi lagu di Song Bank', target.title || '');
  return target;
}

document.addEventListener('input', e => {
  const t = e.target;
  if (!t?.matches?.('input')) return;
  const prefix = SD_FORMS.find(p => t.id === p + 'Title' || (t.classList.contains('ver-url') && t.closest(`#${p}YtVersionsList, #${p}SpVersionsList`)));
  if (!prefix) return;
  clearTimeout(window.__sdTimer);
  window.__sdTimer = setTimeout(() => sdRefresh(prefix), 250);
});

// ---- Membereskan yang sudah terlanjur ganda ---------------------------------
function sdNoticeHtml() {
  const n = canEditSetlist() ? sdPairs().length : 0;
  if (!n) return '';
  return `
    <div class="p-4 rounded-2xl bg-amber-500/10 border border-amber-400/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div><div class="text-sm font-bold text-amber-300">⚠️ ${n} pasang lagu mungkin tercatat ganda</div>
        <div class="text-xs opacity-75 mt-0.5">Gabungkan yang sama supaya riwayat WL dan key tidak terpisah.</div></div>
      <button onclick="openSongDupModal()" class="gold-pill-btn px-4 py-2 rounded-full text-xs font-bold shrink-0">Periksa lagu ganda</button>
    </div>`;
}

function openSongDupModal() {
  if (!canEditSetlist()) return showToast('Hanya WL / MD atau RPM yang dapat menggabungkan lagu.');
  const pairs = sdPairs();
  if (!pairs.length) { closeModal(); return showToast('Tidak ada lagi lagu ganda di Song Bank.'); }
  const modalBox = document.getElementById('modalBox');
  if (modalBox) { modalBox.classList.remove('max-w-2xl'); modalBox.classList.add('max-w-3xl'); }
  const side = (s, i, pick) => `
    <label class="block p-3 rounded-2xl bg-black/20 border border-white/15 cursor-pointer has-[:checked]:border-rpGold has-[:checked]:bg-rpGold/10">
      <span class="flex items-center gap-2 text-xs font-bold mb-2"><input type="radio" name="sdKeep${i}" value="${escapeHtml(s.id)}" ${pick ? 'checked' : ''} class="accent-rpGold" /><span>Pertahankan yang ini</span></span>
      <span class="flex gap-3">
        <img src="${escapeHtml(getSongCoverUrl(s))}" alt="" class="w-20 h-14 rounded-lg object-cover shrink-0" onerror="this.onerror=null;this.src=APP_ASSETS.HERO_BANNER;" />
        <span class="min-w-0 text-[11px] space-y-0.5 block">
          <span class="block text-xs font-bold" data-no-i18n>${escapeHtml(s.title)}</span>
          <span class="block opacity-75" data-no-i18n>${escapeHtml([s.artist, s.album, s.key && 'Key ' + s.key].filter(Boolean).join(' • '))}</span>
          <span class="block text-rpGold font-semibold">${sdLyricsLabel(s)}</span>
          ${(s.usageHistory || []).slice(0, 3).map(h => `<span class="block opacity-75" data-no-i18n>${escapeHtml([h.wl, h.keyUsed, h.date, h.branch].filter(Boolean).join(' • '))}</span>`).join('')}
        </span>
      </span>
    </label>`;
  openModal('Periksa Lagu Ganda', `
    <div class="space-y-4 text-xs sm:text-sm max-h-[78vh] overflow-y-auto pr-1">
      <p class="text-xs opacity-80">Lirik dan key mengikuti lagu yang dipertahankan. Link versi, riwayat pemakaian, dan setlist dari lagu satunya dipindahkan ke sana.</p>
      ${pairs.map((p, i) => {
        const pickB = sdLyricsRank(p.b) > sdLyricsRank(p.a);
        return `
        <div class="p-3.5 rounded-2xl border border-white/15 space-y-3" data-sd-pair="${i}">
          <span class="inline-block px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-300 text-[11px] font-bold">${sdReasonLabel(p.reason)}</span>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">${side(p.a, i, !pickB)}${side(p.b, i, pickB)}</div>
          <div class="flex flex-wrap justify-end gap-2">
            <button onclick="sdNotDup('${escapeJsArg(p.a.id)}', '${escapeJsArg(p.b.id)}')" class="px-4 py-2 rounded-full bg-white/10 text-xs font-semibold">Ini lagu berbeda</button>
            <button onclick="sdConfirmMerge(${i}, '${escapeJsArg(p.a.id)}', '${escapeJsArg(p.b.id)}')" class="gold-pill-btn px-5 py-2 rounded-full text-xs font-bold">Gabungkan</button>
          </div>
        </div>`;
      }).join('')}
    </div>`);
}

const sdSong = id => (APP_STATE.songBank || []).find(x => x.id === id);

function sdNotDup(idA, idB) {
  const a = sdSong(idA);
  if (!canEditSetlist() || !a) return;
  a.notDupOf = [...new Set([...(a.notDupOf || []), idB])];
  saveState();
  renderCurrentView();
  openSongDupModal();
}

function sdConfirmMerge(i, idA, idB) {
  const keepId = document.querySelector(`input[name="sdKeep${i}"]:checked`)?.value;
  const keep = sdSong(keepId), drop = sdSong(keepId === idA ? idB : idA);
  if (!keep || !drop) return;
  openConfirmActionModal('Gabungkan Lagu', `
    <div><strong data-no-i18n>${escapeHtml(keep.title)}</strong> <span data-no-i18n>(${escapeHtml(keep.artist || '-')})</span> <span>dipertahankan.</span></div>
    <div class="mt-1"><strong data-no-i18n>${escapeHtml(drop.title)}</strong> <span data-no-i18n>(${escapeHtml(drop.artist || '-')})</span> <span>dihapus dari Song Bank setelah datanya dipindahkan.</span></div>`,
    () => { sdMerge(keep.id, drop.id); if (sdPairs().length) openSongDupModal(); }, 'Ya, Gabungkan', openSongDupModal);
}

function sdMerge(keepId, dropId) {
  if (!canEditSetlist()) return showToast('Hanya WL / MD atau RPM yang dapat menggabungkan lagu.');
  const keep = sdSong(keepId), drop = sdSong(dropId);
  if (!keep || !drop || keep === drop) return;
  // Lirik yang dipilih pengguna tidak diganti, kecuali memang kosong
  sdFill(keep, sdEmpty(keep.lyrics) ? drop : { ...drop, lyrics: '', chords: '', songOrder: '', key: sdEmpty(keep.key) ? drop.key : '' });
  const seen = new Set();
  keep.usageHistory = [...(keep.usageHistory || []), ...(drop.usageHistory || [])].filter(h => {
    const k = [h.date, h.branch, h.wl, h.keyUsed].join('|');
    return !seen.has(k) && seen.add(k);
  });
  const others = [...new Set([...(keep.notDupOf || []), ...(drop.notDupOf || [])])].filter(x => x !== keepId && x !== dropId);
  if (others.length) keep.notDupOf = others;
  APP_STATE.songBank.forEach(s => { if (s !== keep && s.notDupOf?.includes(dropId)) s.notDupOf = [...new Set(s.notDupOf.map(x => x === dropId ? keepId : x))]; });
  Object.values(APP_STATE.setlists || {}).forEach(sl => (sl?.songs || []).forEach(s => { if (s.songId === dropId) s.songId = keepId; }));
  APP_STATE.songBank = APP_STATE.songBank.filter(x => x.id !== dropId);
  const { actor, nowStr } = formatSongAuditStamp();
  keep.modifiedBy = actor;
  keep.modifiedAt = nowStr;
  trackAuditEvent('songbank', 'Gabungkan lagu ganda', `${drop.title || ''} → ${keep.title || ''}`);
  saveState();
  renderCurrentView();
  showToast(`"${keep.title}" sudah digabung.`);
}
