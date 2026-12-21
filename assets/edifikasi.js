// Materi edifikasi: pembaca gaya majalah (bulanan & mingguan) dan editor per bagian.
// Memakai fungsi global dari index.html (escapeHtml, APP_STATE, saveState, dll).

const EZ_SECTIONS = [
  { id: 'tema', title: 'Tema & subtema', hint: 'Tema bulan ini dan subtema khusus minggu ini.', fields: [
    ['themeMonth', 'Tema bulanan', 'text'], ['subtheme', 'Subtema minggu ini', 'text'], ['subthemeDesc', 'Penjelasan subtema', 'area']] },
  { id: 'firman', title: 'Bacaan firman', hint: 'Ayat utama, penjelasan singkat, dan pokok-pokok firman.', fields: [
    ['mainVerse', 'Ayat utama', 'text', 'Beberapa ayat dipisah titik koma: Matius 4:17; Kisah Para Rasul 2:38'], ['mainVerseQuote', 'Penjelasan bacaan', 'area'], ['readingPoints', 'Pokok firman', 'list'], ['supportingVerses', 'Ayat pendukung', 'list']] },
  { id: 'konsep', title: 'Konsep lagu & tujuan', hint: 'Arah pemilihan lagu dan apa yang ingin dicapai lewat ibadah ini.', fields: [
    ['songConcept', 'Konsep lagu', 'list'], ['focusObjectives.focus', 'Fokus utama', 'area'], ['focusObjectives.objectives', 'Tujuan', 'list']] },
  { id: 'kerangka', title: 'Kerangka lagu', hint: 'Tujuan, nuansa, dan penekanan teologis tiap bagian.', groups: [['openingWorship', 'Penyembahan Awal'], ['praise', 'Pujian'], ['closingWorship', 'Penyembahan Intim / Penutup']].map(([k, title]) => ({
    title, fields: [[`songFramework.${k}.purpose`, 'Tujuan', 'area'], [`songFramework.${k}.nuance`, 'Nuansa', 'text'], [`songFramework.${k}.theological`, 'Penekanan teologis', 'area']] })) },
  { id: 'handout', title: 'Handout tim', hint: 'Ringkasan yang dipegang setiap pelayan.', fields: [
    ['teamHandout.focusVerse', 'Ayat fokus', 'text'], ['teamHandout.mainMessage', 'Pesan utama', 'area'], ['teamHandout.learningFlow', 'Alur pemahaman', 'list'],
    ['teamHandout.heartAttitude', 'Arah sikap hati tim', 'area', 'Satu baris satu sikap'], ['teamHandout.servantReminder', 'Pengingat bagi tim pelayan', 'area'], ['teamHandout.mood', 'Mood & arah musikal', 'area']] },
  { id: 'teknis', title: 'Catatan teknis', hint: 'Hal yang perlu dijaga selama ibadah.', fields: [['technicalNotes', 'Catatan teknis', 'list']] },
  { id: 'diskusi', title: 'Diskusi tim', hint: 'Bahan renungan saat latihan atau briefing.', fields: [
    ['teamDiscussion.devotion', 'Renungan tim', 'area'], ['teamDiscussion.reflectionQuestions', 'Refleksi tim', 'list'], ['teamDiscussion.prayer', 'Doa tim', 'area']] },
  { id: 'narasi', title: 'Narasi WL', hint: 'Contoh kalimat pembawaan dari awal sampai penutup.', fields: [
    ['wlNarratives.opening', 'Opening', 'area'], ['wlNarratives.praiseTransition', 'Transisi praise', 'area'], ['wlNarratives.intimacyTransition', 'Menuju penyembahan', 'area'],
    ['wlNarratives.beforeSermon', 'Sebelum firman (opsional)', 'area'], ['wlNarratives.closing', 'Penutup', 'area']] },
  { id: 'dresscode', title: 'Dresscode', hint: 'Warna, gaya, dan foto contoh.', fields: [
    ['dresscode.palette', 'Rekomendasi warna', 'text'], ['dresscode.style', 'Gaya', 'text'], ['dresscode.note', 'Catatan', 'area']] },
  { id: 'renungan', title: 'Renungan mingguan', hint: 'Renungan pribadi untuk dibaca sepanjang minggu.', fields: [
    ['weeklyReflection.theme', 'Tema renungan', 'text'], ['weeklyReflection.verse', 'Bacaan', 'text'], ['weeklyReflection.intro', 'Pembuka', 'area']],
    repeat: { path: 'weeklyReflection.points', item: 'Pokok renungan', empty: { title: '', verse: '', body: '', question: '' }, fields: [['title', 'Judul', 'text'], ['verse', 'Bacaan', 'text'], ['body', 'Isi', 'area'], ['question', 'Pertanyaan refleksi', 'area']] },
    after: [['weeklyReflection.questions', 'Refleksi pribadi', 'list'], ['weeklyReflection.commitment', 'Komitmen minggu ini', 'list']] },
  { id: 'doa', title: 'Tuntunan doa & doa penutup', hint: 'Panduan doa Hari 1 sampai Hari 7.', fields: [['prayerFocus', 'Fokus doa', 'text']],
    repeat: { path: 'weeklyPrayerGuide', item: 'Hari', empty: { days: '', title: '', verse: '', instruction: '', points: [] }, fields: [['days', 'Hari', 'text', 'Contoh: Hari 1–2'], ['title', 'Judul', 'text'], ['verse', 'Bacaan', 'text'], ['instruction', 'Arahan doa', 'area'], ['points', 'Pokok doa', 'list']] },
    after: [['closingPrayer', 'Doa penutup', 'area']] }
];

const ezGet = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
function ezSet(obj, path, value) {
  const keys = path.split('.');
  const last = keys.pop();
  let o = obj;
  keys.forEach((k, i) => { if (o[k] == null || typeof o[k] !== 'object') o[k] = /^\d+$/.test(keys[i + 1] ?? last) ? [] : {}; o = o[k]; });
  o[last] = value;
}
const ezFilled = v => Array.isArray(v) ? v.some(ezFilled) : (v && typeof v === 'object' ? Object.values(v).some(ezFilled) : !!(v && String(v).trim() && String(v).trim() !== '-'));
const ezSectionPaths = s => [...(s.fields || []), ...(s.groups || []).flatMap(g => g.fields), ...(s.after || [])].map(f => f[0]).concat(s.repeat ? [s.repeat.path] : []);
function ezSectionDone(ed, s) {
  if (s.id === 'tema') return ezFilled(ed.subtheme) && !/belum ditentukan/i.test(ed.subtheme) && ezFilled(ed.subthemeDesc);
  if (s.id === 'doa') return ezFilled(ed.weeklyPrayerGuide) && ezFilled(ed.closingPrayer);
  if (s.id === 'renungan') return ezFilled(ed.weeklyReflection?.points) || ezFilled(ed.weeklyReflection?.intro);
  if (s.groups) return s.groups.every(g => g.fields.some(f => ezFilled(ezGet(ed, f[0]))));
  return ezSectionPaths(s).some(p => ezFilled(ezGet(ed, p)));
}

// ---------- DATA: materi yang ditampilkan ----------
const RP_WEEK1_START = '2026-12-06';
const isWeek1Date = iso => iso >= RP_WEEK1_START && iso <= '2026-12-12';

// Setlist lama menyimpan salinan materi 6 Desember di semua tanggal. Bagian yang masih persis salinan itu
// diganti dengan materi minggunya sendiri (atau dikosongkan) saat ditampilkan, tanpa mengubah data tersimpan.
function getEdifikasiForView(schId) {
  const sl = ensureSetlistRecord(schId);
  const sch = (APP_STATE.schedules || []).find(s => s.id === schId);
  const ed = sl.edifikasi || {};
  if (ed.edited || !sch || isWeek1Date(sch.date || '')) return ed;
  const def = APP_STATE.DEFAULT_EDIFIKASI_WEEK1 || DEFAULT_STATE.DEFAULT_EDIFIKASI_WEEK1;
  const fresh = buildEdifikasiForSchedule(sch);
  const slide = getThemeSlideForSchedule(sch) || {};
  const out = structuredClone(ed);
  EZ_SECTIONS.flatMap(ezSectionPaths).forEach(path => {
    const cur = ezGet(out, path);
    const fromSlide = ['subthemeDesc', 'mainVerseQuote'].includes(path) && cur === slide.highlightQuote;
    if (!ezFilled(cur) || fromSlide || JSON.stringify(cur) === JSON.stringify(ezGet(def, path))) {
      const next = ezGet(fresh, path);
      ezSet(out, path, next === undefined ? '' : structuredClone(next));
    }
  });
  return out;
}

// ---------- PEMBACA ----------
const ezE = s => escapeHtml(String(s ?? ''));
// "Matius 4:17; Kisah Para Rasul 2:38" -> satu entri per rujukan. Rujukan lanjutan tanpa nama kitab ("; 5:3") memakai kitab sebelumnya.
function ezSplitRefs(text) {
  const out = [];
  let book = '';
  let chapter = '';
  String(text || '').split(/\s*;\s*|\s*,\s*(?=(?:[1-3]\s?)?[A-Za-z])|\s+(?:dan|&)\s+(?=(?:[1-3]\s?)?[A-Z])/).map(p => p.trim()).filter(p => p && p !== '-').forEach(part => {
    const m = /^((?:[1-3]\s*)?[A-Za-z][A-Za-z.\s-]*?)\s+(\d.*)$/.exec(part);
    let label = part;
    let nums = m ? m[2] : '';
    if (m) book = m[1];
    else if (book && /^\d/.test(part)) { nums = /^\d+:/.test(part) || !chapter ? part : `${chapter}:${part}`; label = `${book} ${nums}`; }
    const key = book.toLowerCase().replace(/\./g, '').replace(/\s+/g, ' ').trim();
    const code = nums && (RP_BIBLE_BOOK_CODES[key] || RP_BIBLE_BOOK_CODES[key.replace(/\s/g, '')]);
    const pass = /^\d+(?::\d+(?:-\d+(?::\d+)?)?(?:,\d+(?::\d+)?(?:-\d+)?)*)?/.exec(nums.replace(/[–—−]/g, '-').replace(/(\d)[a-c](?![a-z])/g, '$1').replace(/\s+/g, ''));
    chapter = pass && pass[0].includes(':') ? pass[0].split(':')[0] : '';
    out.push({ label, ref: code && pass ? `${code}.${pass[0]}` : '' });
  });
  return out;
}
const ezVersePill = label => `<a class="ez-verse" href="${ezE(buildYouVersionVerseUrl(label))}" target="_blank" rel="noopener noreferrer" aria-label="Baca ${ezE(label)} di YouVersion">${ezE(label)}<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17L17 7M8 7h9v9"/></svg></a>`;
const ezVerse = text => ezSplitRefs(text).map(r => ezVersePill(r.label)).join(' ');

// Isi ayat diambil dari Alkitab (Terjemahan Baru) saat ditampilkan dan tidak pernah disimpan ke materi yang diunggah
const ezBibleCache = new Map();
const ezBibleWaiting = new Map();
function ezVerseTextHtml(ref) {
  const verses = ezBibleCache.get(ref);
  if (!verses) return '<p class="ez-ayat-note">Memuat isi ayat…</p>';
  const multi = verses.some(v => v.c !== verses[0].c);
  const row = list => `<p>${list.map(v => `${verses.length > 1 ? `<sup>${multi ? `${v.c}:` : ''}${v.n}</sup>` : ''}${ezE(v.text)}`).join(' ')}</p>`;
  if (verses.length <= 5) return row(verses);
  return `${row(verses.slice(0, 3))}<details><summary>Lanjutkan sampai ayat ${verses[verses.length - 1].n}</summary>${row(verses.slice(3))}</details>`;
}
const ezVerseBlock = text => ezSplitRefs(text).map(r => `<div class="ez-ayat">${ezVersePill(r.label)}${r.ref ? ` <small title="Terjemahan Baru (LAI)">TB</small><div class="ez-ayat-text" data-ez-ref="${ezE(r.ref)}"${ezBibleCache.has(r.ref) ? ' data-ez-ready' : ''}>${ezVerseTextHtml(r.ref)}</div>` : ''}</div>`).join('');
function ezLoadVerse(ref) {
  if (!ezBibleWaiting.has(ref)) {
    ezBibleWaiting.set(ref, fetch(`/api/bible?ref=${encodeURIComponent(ref)}`).then(r => r.json()).then(j => {
      if (!j.success || !j.verses?.length) throw new Error(j.message || 'kosong');
      ezBibleCache.set(ref, j.verses);
    }).finally(() => ezBibleWaiting.delete(ref)));
  }
  return ezBibleWaiting.get(ref);
}
function ezHydrateVerses() {
  document.querySelectorAll('[data-ez-ref]:not([data-ez-ready])').forEach(el => {
    el.setAttribute('data-ez-ready', '');
    ezLoadVerse(el.dataset.ezRef).then(() => { el.innerHTML = ezVerseTextHtml(el.dataset.ezRef); }, () => { el.innerHTML = '<p class="ez-ayat-note">Isi ayat belum bisa dimuat. Buka lewat tombol YouVersion di atas.</p>'; });
  });
}
document.addEventListener('DOMContentLoaded', () => {
  new MutationObserver(ezHydrateVerses).observe(document.body, { childList: true, subtree: true });
  ezHydrateVerses();
});
const ezParas = (text, cls = '') => String(text || '').split('\n').filter(l => l.trim()).flatMap(l => RPEdifikasiParser.splitLong(l)).map((p, i) => `<p ${i === 0 && cls && p.length > 180 ? `class="${cls}"` : ''}>${ezE(p.replace(/^•\s*/, ''))}</p>`).join('');
// Data lama memotong "Roma 6:23 — Upah dosa ialah maut; tetapi ..." menjadi dua; potongan tanpa rujukan disambung lagi
const ezJoinVerses = arr => (arr || []).filter(Boolean).reduce((out, v) => {
  if (out.length && !RPEdifikasiParser.refOf(v)) out[out.length - 1] += `, ${v}`; else out.push(v);
  return out;
}, []);
const ezList = arr => (arr || []).filter(Boolean).length ? `<ul>${arr.filter(Boolean).map(x => `<li>${ezRich(x)}</li>`).join('')}</ul>` : '';
// "SEEK CHRIST – penjelasan" / "Roma 3:23 — isi ayat": bagian depan ditebalkan
function ezRich(text) {
  const m = /^(.{3,60}?)(\s+[–—]\s+|:\s+)(.+)$/s.exec(String(text));
  return m ? `<strong>${ezE(m[1])}</strong>${ezE(m[2])}${ezE(m[3])}` : ezE(text);
}
const ezSplitTitle = t => {
  const m = /^(.*?)\s*\(([^)]+)\)\s*$/.exec(String(t || ''));
  return m && m[1] ? `${ezE(m[1])}<small>${ezE(m[2])}</small>` : ezE(t);
};
// "GOD WITH US — Allah Hadir..." -> "Allah Hadir...": nama tema sudah tampil di sampul, tidak perlu diulang di tiap judul
function ezShortTitle(title, themeTitle) {
  const head = String(themeTitle || '').split(/\s*[(—–]/)[0].trim();
  const t = String(title || '').trim();
  if (!head || !t.toLowerCase().startsWith(head.toLowerCase())) return t;
  return t.slice(head.length).replace(/^\s*[—–:-]\s*/, '').trim() || t;
}
const ezMinutes = words => `${Math.max(1, Math.round(words / 190))} menit baca`;
const ezCoverImg = url => url ? `<img src="${ezE(url)}" alt="" onerror="this.remove()" />` : '';

function ezMount(id, html, label) {
  let el = document.getElementById(id);
  if (!el) {
    el = document.createElement('div');
    el.id = id;
    el.className = 'ez no-print';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.tabIndex = -1;
    el.__returnFocus = document.activeElement;
    document.body.appendChild(el);
    document.body.classList.add('ez-lock');
  }
  el.setAttribute('aria-label', label);
  el.innerHTML = html;
  return el;
}

function ezClose(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.remove();
  if (!document.querySelector('.ez')) document.body.classList.remove('ez-lock');
  if (el.__returnFocus?.isConnected) el.__returnFocus.focus({ preventScroll: true });
}

document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || (typeof isModalShellOpen === 'function' && isModalShellOpen())) return;
  if (document.getElementById('ezReader')) ezClose('ezReader');
  else if (document.getElementById('ezEditor')) closeEdifikasiEditor();
});

const EZ_CLOSE_ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

function ezOpenReader(doc) {
  window.__ezDoc = doc;
  ezRenderReader();
  document.getElementById('ezReader').focus({ preventScroll: true });
}

function ezGo(idx) {
  window.__ezDoc.idx = idx;
  ezRenderReader();
  document.getElementById('ezReader').scrollTop = 0;
}

function ezRenderReader() {
  const d = window.__ezDoc;
  const page = d.pages[d.idx];
  const next = d.pages[d.idx + 1];
  const prev = d.pages[d.idx - 1];
  const el = ezMount('ezReader', `
    <div class="ez-bar">
      <button class="ez-btn" style="padding:8px 11px" onclick="ezClose('ezReader')" aria-label="Tutup">${EZ_CLOSE_ICON}</button>
      <div class="ez-bar-title">${ezE(d.title)}</div>
      ${d.actions || ''}
      <div class="ez-progress" aria-hidden="true"></div>
    </div>
    <nav class="ez-tabs" aria-label="Isi">${d.pages.map((p, i) => `<button onclick="ezGo(${i})" aria-current="${i === d.idx}">${ezE(p.tab)}</button>`).join('')}</nav>
    <main>${page.html}</main>
    ${d.idx === 0 && d.cover ? '' : `<div class="ez-foot">
      ${prev ? `<button class="ez-btn" onclick="ezGo(${d.idx - 1})">← ${ezE(prev.tab)}</button>` : '<span></span>'}
      ${next ? `<button class="ez-btn is-main" onclick="ezGo(${d.idx + 1})">Lanjut: ${ezE(next.tab)} →</button>` : `<button class="ez-btn" onclick="ezClose('ezReader')">Selesai</button>`}
    </div>`}`, d.title);
  const bar = el.querySelector('.ez-progress');
  el.onscroll = () => { const max = el.scrollHeight - el.clientHeight; bar.style.transform = `scaleX(${max > 0 ? Math.min(1, el.scrollTop / max) : 1})`; };
  el.onscroll();
  const tabs = el.querySelector('.ez-tabs');
  const tab = tabs.querySelector('[aria-current="true"]');
  if (tab) tabs.scrollLeft = tab.offsetLeft - 40;
}

// ----- Edisi bulanan -----
function getMonthlyOutlineText(mk) {
  const t = getThemeForMonth(mk);
  return t?.outlineText ?? (mk === '2026-12' ? (APP_STATE.MONTHLY_OUTLINE_TEXT || DEFAULT_STATE.MONTHLY_OUTLINE_TEXT || '') : '');
}

function ezBlocksHtml(blocks) {
  let dropped = false;
  return blocks.map(b => {
    if (b.t === 'p') { const cls = dropped ? '' : 'ez-drop'; dropped = true; return ezParas(b.text, /^[A-Za-z]/.test(b.text) ? cls : ''); }
    if (b.t === 'h') return `<h3>${ezE(b.text)}</h3>`;
    if (b.t === 'list') return ezList(b.items);
    if (b.t === 'ask') return `<div class="ez-box"><h3>Pertanyaan pembuka</h3>${b.items.map(x => `<p>${ezE(x)}</p>`).join('')}</div>`;
    if (b.t === 'apply') return b.items.length ? `<div class="ez-box"><h3>Penerapan</h3>${b.items.map(x => `<p>${ezE(x)}</p>`).join('')}</div>` : '';
    if (b.t === 'affirm') return `<h2 class="ez-serif">${ezE(b.title)}</h2><div class="ez-cards">${b.items.map(x => `<div class="ez-box">${x.title ? `<h3 class="ez-serif">${ezE(x.title)}</h3>` : ''}<p>${ezE(x.text)}</p></div>`).join('')}</div>`;
    if (b.t === 'point') return `<div class="ez-point"><b class="ez-serif">${ezE(b.n)}</b><div><h2 class="ez-serif">${ezE(b.title)}</h2>${b.sub && RPEdifikasiParser.refOf(b.sub) !== b.sub ? `<p>${ezE(b.sub)}</p>` : ''}</div></div>${b.sub && RPEdifikasiParser.refOf(b.sub) === b.sub ? ezVerseBlock(b.sub) : ''}`;
    if (b.t === 'scripture') return `<blockquote class="ez-quote"><p class="ez-serif">“${ezE(b.text)}”</p>${b.ref ? ezVerse(b.ref) : ''}</blockquote>`;
    return '';
  }).join('');
}

function ezArticleDateIso(date, mk) {
  const day = parseInt(date, 10);
  return day ? `${mk}-${String(day).padStart(2, '0')}` : '';
}

function getMonthlyArticles(mk) {
  const theme = getThemeForMonth(mk);
  const text = getMonthlyOutlineText(mk);
  const key = `${mk}|${theme?.title}|${JSON.stringify(theme?.weeklySlides || [])}|${text}`;
  if (window.__ezArticles?.key === key) return window.__ezArticles.list;
  const list = RPEdifikasiParser.parseOutline(text).map(a => {
    const iso = ezArticleDateIso(a.date, mk);
    const slide = getThemeSlideForDate(theme, iso);
    const own = slide?.subtheme && slide.subtheme !== theme?.title ? slide.subtheme : '';
    if (!iso) return { iso, title: a.title, verse: a.verse, words: a.words, html: ezBlocksHtml(a.blocks), tab: a.closing ? 'Kesimpulan' : 'Pengantar' };
    return { iso, title: own || a.title || formatMonthKeyLabel(mk), verse: a.verse || slide?.mainVerse || '', words: a.words, html: ezBlocksHtml(a.blocks) };
  });
  window.__ezArticles = { key, list };
  return list;
}

// Outline bulanan yang berlaku untuk sebuah ibadah (ibadah tengah minggu mengikuti hari Minggunya)
function getOutlineForSchedule(sch) {
  const iso = getThemeSlideForSchedule(sch)?.id || sch.date;
  return getMonthlyArticles(getScheduleMonthKey(sch)).find(a => a.iso && a.iso === iso && a.html) || null;
}

function openMonthlyEdifikasiModal(mk) {
  mk = /^\d{4}-\d{2}$/.test(mk || '') ? mk : (getActiveThemeMonthKey() || isoDate(new Date()).slice(0, 7));
  const theme = getThemeForMonth(mk);
  const label = formatMonthKeyLabel(mk);
  const slides = theme?.weeklySlides || [];
  let articles = getMonthlyArticles(mk);
  if (!articles.length) {
    articles = slides.map(s => ({ iso: /^\d{4}-\d{2}-\d{2}$/.test(s.id) ? s.id : '', title: s.subtheme || s.weekLabel, verse: s.mainVerse, words: 0, html: `${ezParas(s.highlightQuote)}${(s.supportingVerses || []).length ? `<h3>Ayat pendukung</h3>${s.supportingVerses.map(ezVerseBlock).join('')}` : ''}` }));
  }
  const today = isoDate(new Date());
  const now = articles.find(a => a.iso && a.iso >= today) || null;
  const shortDate = a => a.iso ? getIndonesianDateLabel(a.iso).replace(/ \d{4}$/, '') : '';
  const cover = `
    <section class="ez-cover">${ezCoverImg(theme?.coverUrl)}
      <div class="ez-cover-in">
        <div class="ez-date">Edisi ${ezE(label)}</div>
        <h1 class="ez-serif">${ezSplitTitle(theme?.title || 'Tema belum ditentukan')}</h1>
        ${theme?.summary && theme.summary !== theme.title ? `<p>${ezE(theme.summary)}</p>` : ''}
      </div>
    </section>
    <div class="ez-toc">${articles.map((a, i) => `
      <button onclick="ezGo(${i + 1})">
        <span class="ez-day ez-serif">${a.iso ? Number(a.iso.slice(8)) : a.tab ? '' : i + 1}</span>
        <span class="min-w-0"><h2 class="ez-serif">${ezE(a.title)}</h2><span class="ez-meta block">${a === now ? '<span class="ez-now">Minggu ini</span>' : ''}${[a.verse, a.words ? ezMinutes(a.words) : ''].filter(Boolean).map(ezE).join(', ')}</span></span>
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
      </button>`).join('') || `<p style="padding:32px 0">Materi ${ezE(label)} belum diisi.</p>`}
      ${getMonthlyOutlineText(mk) ? `<p style="padding-top:28px"><button class="ez-btn" style="display:inline-flex;width:auto;padding:8px 18px;border:0" onclick="downloadMonthlyOutline('${mk}')">Unduh teks (.txt)</button></p>` : ''}
    </div>`;
  ezOpenReader({
    title: `Edifikasi ${label}`, idx: 0, cover: true,
    actions: isRPM() ? `<button class="ez-btn" onclick="openMonthlyOutlineEditor('${mk}')">Edit materi</button>` : '',
    pages: [{ tab: 'Sampul', html: cover }, ...articles.map(a => ({
      tab: shortDate(a) || a.tab || a.title,
      html: `<article class="ez-art"><header><div class="ez-date">${[a.iso ? `Minggu, ${getIndonesianDateLabel(a.iso)}` : '', a.words ? ezMinutes(a.words) : ''].filter(Boolean).join(', ')}</div><h1 class="ez-serif">${ezE(a.title)}</h1>${ezVerseBlock(a.verse)}</header>${a.html || '<p>Materi minggu ini belum diisi.</p>'}${ezWeeklyLinkHtml(a.iso)}</article>`
    }))]
  });
}

function downloadMonthlyOutline(mk) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([getMonthlyOutlineText(mk)], { type: 'text/plain;charset=utf-8' }));
  a.download = `Edifikasi ${formatMonthKeyLabel(mk)}.txt`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

function ezSchedulesOn(iso) {
  return getServiceSchedules().filter(s => s.date === iso);
}

function ezWeeklyLinkHtml(iso) {
  const sch = iso && ezSchedulesOn(iso)[0];
  if (!sch) return '';
  const tabs = ezWeeklyPages(getEdifikasiForView(sch.id), sch).map(p => p.tab).filter(t => t !== 'Outline');
  return tabs.length ? `<div class="ez-box"><h3>Lanjutkan minggu ini</h3><p>${tabs.map(t => `<button class="ez-btn" style="background:var(--ez-bg);margin:4px 4px 4px 0" onclick="openWeeklyEdifikasiReader('${escapeJsArg(sch.id)}','${t}')">${t}</button>`).join('')}</p></div>` : '';
}

function openMonthlyOutlineEditor(mk) {
  if (!isRPM()) return showToast('Hanya RPM Admin yang dapat mengubah materi bulanan.');
  const theme = getThemeForMonth(mk);
  if (!theme) { ezClose('ezReader'); return openCreateMonthlyThemeModal(mk); }
  window.__ezCover = theme.coverUrl || '';
  const label = formatMonthKeyLabel(mk);
  ezMount('ezEditor', `
    <div class="ez-bar"><button class="ez-btn" style="padding:8px 11px" onclick="ezClose('ezEditor')" aria-label="Tutup">${EZ_CLOSE_ICON}</button><div class="ez-bar-title">Materi bulanan ${ezE(label)}</div></div>
    <div class="ez-form" style="max-width:860px;margin:0 auto">
      <h2 class="ez-serif">General outline ${ezE(label)}</h2>
      <p class="ez-hint">Unggah file Word atau tempel teksnya. Setiap tanggal (misalnya “6 Desember 2026”) otomatis menjadi satu artikel.</p>
      ${ezDropZoneHtml('ezMonthlyFile(this.files)')}
      <label class="ez-field" style="margin-top:22px"><span>Isi materi</span><textarea id="ezOutlineText" rows="16" style="min-height:340px">${ezE(getMonthlyOutlineText(mk))}</textarea></label>
      <div class="ez-field"><span>Foto sampul (opsional)</span>
        <div id="ezCoverBox"></div>
      </div>
    </div>
    <div class="ez-savebar"><div><button class="ez-btn" onclick="ezClose('ezEditor')">Batal</button><button class="ez-btn is-main" onclick="saveMonthlyOutline('${mk}')">Simpan materi</button></div></div>`, `Edit materi ${label}`);
  window.__ezDropHandler = ezMonthlyFile;
  ezRenderCoverBox();
}

function ezRenderCoverBox() {
  const box = document.getElementById('ezCoverBox');
  if (!box) return;
  box.innerHTML = `${window.__ezCover ? `<img src="${ezE(window.__ezCover)}" alt="Foto sampul" style="max-height:180px;border-radius:12px;margin-bottom:10px" />` : ''}
    <div style="display:flex;gap:8px;flex-wrap:wrap"><label class="ez-btn" tabindex="0">${window.__ezCover ? 'Ganti foto' : 'Pilih foto'}<input type="file" accept="image/*" class="sr-only" onchange="ezCoverFile(this.files[0])" /></label>
    ${window.__ezCover ? `<button class="ez-btn" onclick="window.__ezCover='';ezRenderCoverBox()">Hapus</button>` : ''}</div>`;
}

async function ezCoverFile(file) {
  if (!file) return;
  showToast('Mengunggah foto sampul...');
  try {
    window.__ezCover = (await compressAndUploadMediaFile(file, 'edifikasi', { maxW: 2000, maxH: 1400, quality: 0.85 })).url;
    ezRenderCoverBox();
  } catch (err) { showToast(err.message || 'Foto gagal diunggah.'); }
}

async function ezReadFile(files) {
  const file = files && files[0];
  if (!file) return '';
  if (/\.docx$/i.test(file.name)) return RPEdifikasiParser.docxToText(file);
  if (/\.(txt|md)$/i.test(file.name)) return file.text();
  throw new Error('Gunakan file Word .docx atau .txt. File .doc lama perlu disimpan ulang sebagai .docx.');
}

async function ezMonthlyFile(files) {
  try {
    const text = await ezReadFile(files);
    if (!text) return;
    document.getElementById('ezOutlineText').value = text.replace(/\n{3,}/g, '\n\n').trim();
    showToast(`${RPEdifikasiParser.parseOutline(text).length} artikel terbaca. Periksa lalu simpan.`);
  } catch (err) { showToast(err.message); }
}

function saveMonthlyOutline(mk) {
  if (!isRPM()) return;
  saveThemeForMonth(mk, { outlineText: document.getElementById('ezOutlineText').value.trim(), coverUrl: window.__ezCover || '' });
  saveState();
  ezClose('ezEditor');
  openMonthlyEdifikasiModal(mk);
  renderCurrentView();
  showToast('Materi bulanan tersimpan.');
}

// ----- Edisi mingguan -----
function ezDayLabel(d) {
  const n = /\d+(?:\s*[–—-]\s*\d+)?/.exec(d.days || '');
  return n ? n[0].replace(/\s/g, '') : (d.days || '');
}

function ezPrayerDayHtml(d) {
  return `<h2 class="ez-serif">${ezE(d.title)}</h2>${ezVerseBlock(d.verse)}${ezParas(d.instruction)}${ezList(d.points)}`;
}

function ezWeeklyPages(ed, sch) {
  const pages = [];
  const head = (title, verse, lead = '') => `<header><div class="ez-date">${ezE(sch.dateLabel)}</div><h1 class="ez-serif">${ezE(title)}</h1>${lead ? `<p class="ez-lead">${ezE(lead)}</p>` : ''}${ezVerseBlock(verse)}</header>`;
  const h2 = t => `<h2 class="ez-serif">${ezE(t)}</h2>`;
  const sec = (title, body) => body ? h2(title) + body : '';
  const add = (tab, title, verse, body, lead) => { if (body || lead) pages.push({ tab, html: `<article class="ez-art">${head(title, verse, lead)}${body}</article>` }); };
  const th = ed.teamHandout || {};
  const td = ed.teamDiscussion || {};
  const wl = ed.wlNarratives || {};
  const wr = ed.weeklyReflection || {};
  const fo = ed.focusObjectives || {};
  const dc = ed.dresscode || {};
  const pass = ['subthemeDesc', 'mainVerseQuote'].map(k => ed[k] === '-' ? '' : ed[k]);

  add('Firman', ed.subtheme || 'Subtema belum ditentukan', ed.mainVerse, [
    pass[1] !== pass[0] ? ezParas(pass[1], /^[A-Za-z]/.test(pass[1] || '') ? 'ez-drop' : '') : '',
    (ed.readingPoints || []).map((p, i) => { const m = /^(.{3,70}?):\s+(.+)$/s.exec(p); return `<div class="ez-point"><b class="ez-serif">${i + 1}</b><div><h2 class="ez-serif">${ezE(m ? m[1] : p)}</h2></div></div>${m ? `<p>${ezE(m[2])}</p>` : ''}`; }).join(''),
    sec('Ayat pendukung', ezJoinVerses(ed.supportingVerses).map(v => { const ref = RPEdifikasiParser.refOf(v) || v; const rest = v.slice(ref.length).replace(/^\s*[–—:-]\s*/, ''); return `${ezVerseBlock(ref)}${rest ? `<p>${ezE(rest)}</p>` : ''}`; }).join('')),
    fo.focus ? `<div class="ez-box"><h3>Fokus utama</h3>${ezParas(fo.focus)}</div>` : '',
    sec('Tujuan ibadah', ezList(fo.objectives))
  ].join(''), pass[0]);

  const outline = getOutlineForSchedule(sch);
  if (outline) add('Outline', outline.title, outline.verse, outline.html);

  add('Renungan', wr.theme || 'Renungan mingguan', wr.verse, [
    ezParas(wr.intro, /^[A-Za-z]/.test(wr.intro || '') ? 'ez-drop' : ''),
    (wr.points || []).map((p, i) => `<div class="ez-point"><b class="ez-serif">${i + 1}</b><div><h2 class="ez-serif">${ezE(p.title)}</h2></div></div>${ezVerseBlock(p.verse)}${ezParas(p.body)}${p.question ? `<div class="ez-box"><h3>Refleksi</h3><p>${ezE(p.question)}</p></div>` : ''}`).join(''),
    sec('Refleksi pribadi', ezList(wr.questions)),
    (wr.commitment || []).length ? h2('Komitmen minggu ini') + (wr.commitment.length > 1 ? `<div class="ez-cards">${wr.commitment.map(c => { const m = /^(.{3,40}?)(?::|\s[–—])\s+(.+)$/s.exec(c); return `<div class="ez-box">${m ? `<h3 class="ez-serif">${ezE(m[1])}</h3>` : ''}<p>${ezE(m ? m[2] : c)}</p></div>`; }).join('')}</div>` : `<div class="ez-box">${ezParas(wr.commitment[0])}</div>`) : ''
  ].join(''));

  add('Doa 7 hari', ed.prayerFocus || 'Tuntunan doa mingguan', '', [
    (ed.weeklyPrayerGuide || []).length ? `<div class="ez-days">${ed.weeklyPrayerGuide.map(d => `<section><div><div style="font-size:15px;color:var(--ez-soft)">Hari</div><div class="ez-num ez-serif">${ezE(ezDayLabel(d))}</div></div><div>${ezPrayerDayHtml(d)}</div></section>`).join('')}</div>` : '',
    ed.closingPrayer ? `${h2('Doa penutup')}<p class="ez-amen ez-serif">${ezE(ed.closingPrayer)}</p>` : ''
  ].join(''));

  add('Untuk tim', 'Handout & diskusi tim', th.focusVerse, [
    th.mainMessage ? `<blockquote class="ez-quote"><p class="ez-serif">${ezE(th.mainMessage)}</p></blockquote>` : '',
    sec('Alur pemahaman', ezList(th.learningFlow)),
    sec('Arah sikap hati', ezList(String(th.heartAttitude || '').split(/\n|\s•\s/))),
    sec('Mood musikal', ezParas(th.mood)),
    th.servantReminder ? `<div class="ez-box"><h3>Pengingat bagi tim pelayan</h3>${ezParas(th.servantReminder)}</div>` : '',
    sec('Renungan tim', ezParas(td.devotion)), sec('Refleksi tim', ezList(td.reflectionQuestions)), sec('Doa tim', ezParas(td.prayer)),
    sec('Catatan teknis', ezList(ed.technicalNotes))
  ].join(''));

  const frames = [['openingWorship', 'Penyembahan Awal'], ['praise', 'Pujian'], ['closingWorship', 'Penyembahan Intim / Penutup']].map(([k, t]) => {
    const f = ed.songFramework?.[k] || {};
    const rows = [['Tujuan', f.purpose], ['Nuansa', f.nuance], ['Penekanan teologis', f.theological]].filter(r => ezFilled(r[1]));
    return rows.length ? `<div class="ez-box"><h3 class="ez-serif" style="font-size:26px">${t}</h3><dl class="ez-rows">${rows.map(r => `<div><dt>${r[0]}</dt><dd>${ezE(r[1])}</dd></div>`).join('')}</dl></div>` : '';
  }).join('');
  const narr = [['opening', 'Opening'], ['praiseTransition', 'Transisi praise'], ['intimacyTransition', 'Menuju penyembahan'], ['beforeSermon', 'Sebelum firman'], ['closing', 'Penutup']].filter(([k]) => ezFilled(wl[k])).map(([k, t]) => `<h3>${t}</h3>${ezParas(wl[k])}`).join('');
  add('Untuk WL', 'Panduan worship leader', '', [sec('Konsep lagu', ezList(ed.songConcept)), sec('Kerangka lagu', frames), sec('Contoh narasi', narr)].join(''));

  const photos = getDresscodeImages(dc);
  add('Dresscode', 'Dresscode', '', [
    dc.style ? `<h3>Gaya</h3>${ezParas(dc.style)}` : '',
    dc.note ? `<div class="ez-box">${ezParas(dc.note)}</div>` : '',
    photos.length ? `<div class="ez-photos">${photos.map((u, i) => `<a href="${ezE(u)}" target="_blank" rel="noopener noreferrer" aria-label="Buka foto dresscode ${i + 1}"><img src="${ezE(u)}" alt="Contoh dresscode ${i + 1}" loading="lazy" /></a>`).join('')}</div>` : '',
  ].join(''), dc.palette);
  return pages;
}

function openWeeklyEdifikasiReader(schId, idx = 0, draft = null) {
  if (!draft && typeof ptRead === 'function') ptRead(schId);
  const sch = APP_STATE.schedules.find(s => s.id === schId);
  if (!sch) return;
  const pages = ezWeeklyPages(draft || getEdifikasiForView(schId), sch);
  if (!pages.length) return showToast('Materi ibadah ini belum diisi.');
  if (typeof idx === 'string') idx = Math.max(0, pages.findIndex(p => p.tab === idx));
  ezOpenReader({
    title: `${draft ? 'Pratinjau: ' : ''}Edifikasi ${sch.dateLabel}`, idx: Math.min(idx, pages.length - 1), pages,
    actions: !draft && canEditSetlist(schId) ? `<button class="ez-btn" onclick="ezClose('ezReader');openEditEdifikasiSetlistModal('${escapeJsArg(schId)}')">Edit</button>` : ''
  });
}

// Materi dibaca langsung di halaman (tanpa jendela baru); "Layar penuh" tetap tersedia
function ezInlineOpen(schId, tab) {
  const box = document.querySelector(`[data-ez-inline="${CSS.escape(schId)}"]`);
  const sch = APP_STATE.schedules.find(s => s.id === schId);
  if (!box || !sch) return openWeeklyEdifikasiReader(schId, tab);
  const pages = ezWeeklyPages(getEdifikasiForView(schId), sch);
  const idx = Math.max(0, pages.findIndex(p => p.tab === tab));
  const week = box.closest('.ez-week');
  if (typeof ptRead === 'function') ptRead(schId);
  const same = !box.hidden && box.dataset.tab === pages[idx]?.tab;
  week.querySelectorAll('[data-ez-tab]').forEach(b => b.setAttribute('aria-expanded', String(!same && b.dataset.ezTab === pages[idx]?.tab)));
  if (same || !pages.length) { box.hidden = true; box.dataset.tab = ''; box.innerHTML = ''; return; }
  const id = escapeJsArg(schId), next = pages[idx + 1];
  box.dataset.tab = pages[idx].tab;
  box.innerHTML = `
    <div class="ez-inline-bar">
      <nav class="ez-inline-tabs" aria-label="Isi materi">${pages.map((p, i) => `<button onclick="ezInlineOpen('${id}','${escapeJsArg(p.tab)}')" aria-current="${i === idx}">${ezE(p.tab)}</button>`).join('')}</nav>
      <div class="ez-inline-actions"><button class="ez-btn" onclick="openWeeklyEdifikasiReader('${id}','${escapeJsArg(pages[idx].tab)}')">Layar penuh</button><button class="ez-btn" onclick="ezInlineOpen('${id}','${escapeJsArg(pages[idx].tab)}')" aria-label="Tutup materi">Tutup</button></div>
    </div>
    ${pages[idx].html}
    <div class="ez-inline-foot">${next ? `<button class="ez-btn is-main" onclick="ezInlineOpen('${id}','${escapeJsArg(next.tab)}')">Lanjut: ${ezE(next.tab)} →</button>` : `<button class="ez-btn" onclick="ezInlineOpen('${id}','${escapeJsArg(pages[idx].tab)}')">Selesai</button>`}</div>`;
  box.hidden = false;
  box.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// Hari doa yang berjalan; Hari 1 = hari ibadahnya. -1 bila minggu itu belum/sudah lewat.
function ezTodayPrayerIndex(guide, iso) {
  const day = Math.round((parseIsoDate(isoDate(new Date())) - parseIsoDate(iso)) / 864e5) + 1;
  if (day < 1 || day > 7) return -1;
  return guide.findIndex(d => { const [a, b = a] = (ezDayLabel(d).match(/\d+/g) || []).map(Number); return day >= a && day <= b; });
}

function ezPrayerPanelHtml(sch, ed, pick) {
  const guide = ed.weeklyPrayerGuide || [];
  const id = escapeJsArg(sch.id);
  const now = ezTodayPrayerIndex(guide, sch.date || '');
  const tabs = [...guide.map((d, i) => ({ label: `Hari ${ezDayLabel(d)}`, now: i === now, html: ezPrayerDayHtml(d) })),
    ...(ed.closingPrayer ? [{ label: 'Doa penutup', html: `<p class="ez-amen ez-serif">${ezE(ed.closingPrayer)}</p>` }] : [])];
  if (!tabs.length) return '';
  const idx = Math.min(pick ?? Math.max(0, now), tabs.length - 1);
  return `
    <h4 class="ez-week-h">Tuntunan doa minggu ini</h4>
    ${ed.prayerFocus ? `<p class="ez-week-sub">${ezE(ed.prayerFocus)}</p>` : ''}
    <div class="ez-days-tabs" role="tablist" aria-label="Hari doa">${tabs.map((t, i) => `<button role="tab" aria-selected="${i === idx}" onclick="ezPickDay('${id}', ${i})">${ezE(t.label)}${t.now ? ' <small>hari ini</small>' : ''}</button>`).join('')}</div>
    <div class="ez-day-body" role="tabpanel">${tabs[idx].html}</div>`;
}

function ezPickDay(schId, i) {
  const box = document.getElementById('ezPrayerPanel');
  const sch = APP_STATE.schedules.find(s => s.id === schId);
  if (!box || !sch) return;
  const left = box.querySelector('.ez-days-tabs')?.scrollLeft || 0;
  box.innerHTML = ezPrayerPanelHtml(sch, getEdifikasiForView(schId), i);
  const tabs = box.querySelector('.ez-days-tabs');
  tabs.scrollLeft = left;
  const tab = tabs.children[i];
  tab.focus({ preventScroll: true });
  if (tab.offsetLeft + tab.offsetWidth > tabs.scrollLeft + tabs.clientWidth || tab.offsetLeft < tabs.scrollLeft) tabs.scrollLeft = tab.offsetLeft - 20;
}

function renderEdifikasiTeaserHtml(sch, ed, editable, opts = {}) {
  const pages = ezWeeklyPages(ed, sch);
  const missing = EZ_SECTIONS.filter(s => !ezSectionDone(ed, s));
  const id = escapeJsArg(sch.id);
  const outline = getOutlineForSchedule(sch);
  const about = {
    Firman: ezFilled(ed.mainVerse) ? `Bacaan ${ed.mainVerse}` : 'Bacaan dan pokok firman',
    Outline: outline ? `Outline khotbah, ${ezMinutes(outline.words)}` : '',
    Renungan: ed.weeklyReflection?.theme || 'Renungan pribadi',
    'Untuk tim': 'Handout, diskusi, dan catatan teknis',
    'Untuk WL': 'Konsep lagu, kerangka, dan contoh narasi',
    Dresscode: ed.dresscode?.palette || 'Warna, gaya, dan foto contoh'
  };
  const prayer = opts.prayer === false ? '' : ezPrayerPanelHtml(sch, ed);
  const lead = ezFilled(ed.subthemeDesc) ? ed.subthemeDesc : '';
  return `
    <section class="ez-week no-print">
      <div class="ez-teaser">
        ${ezCoverImg(getThemeForMonth(getScheduleMonthKey(sch))?.coverUrl)}
        <p class="text-sm font-semibold mb-2" style="color:#F5D499">Materi edifikasi ${ezE(sch.dateLabel)}</p>
        <h3 class="ez-serif">${ezE(ed.subtheme || 'Subtema belum ditentukan')}</h3>
        ${lead ? `<p class="ez-teaser-lead">${ezE(lead)}</p>` : ''}
        ${pages.length ? `<div class="mt-5"><button onclick="openWeeklyEdifikasiReader('${id}')" class="gold-pill-btn px-6 py-2.5 rounded-full text-sm font-bold">Baca materi</button></div>` : ''}
      </div>
      <div class="ez-week-grid ${prayer ? '' : 'is-single'}">
        <nav class="ez-week-toc" aria-label="Isi materi">
          ${pages.filter(p => about[p.tab]).map(p => `<button data-ez-tab="${ezE(p.tab)}" aria-expanded="false" onclick="ezInlineOpen('${id}','${p.tab}')"><span><strong>${p.tab}</strong><span>${ezE(about[p.tab])}</span></span><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button>`).join('')}
        </nav>
        ${prayer ? `<div id="ezPrayerPanel" class="ez-week-prayer">${prayer}</div>` : `<p class="ez-week-note">${(ed.weeklyPrayerGuide || []).length ? 'Tuntunan doa harian ada di tombol <strong>Doa minggu ini</strong>.' : ''}</p>`}
      </div>
      <div class="ez-inline" data-ez-inline="${ezE(sch.id)}" hidden></div>
      ${editable ? `<div class="ez-week-edit">
        <p>${missing.length ? `<strong>${EZ_SECTIONS.length - missing.length} dari ${EZ_SECTIONS.length} bagian terisi.</strong> Belum ada: ${missing.map(s => s.title.toLowerCase()).join(', ')}.` : '<strong>Semua bagian materi sudah terisi.</strong>'}</p>
        <button onclick="openEditEdifikasiSetlistModal('${id}')" class="ez-btn">${missing.length ? 'Isi materi' : 'Edit materi'}</button>
      </div>` : ''}
    </section>`;
}

// ---------- SCHEDULE: daftar minggu & unggah materi ----------
function renderMonthMaterialHtml(mk) {
  const theme = getThemeForMonth(mk);
  const slides = theme?.weeklySlides || [];
  const special = [...new Set(getServiceSchedules().filter(s => getScheduleMonthKey(s) === mk && !/doa/i.test(`${s.id} ${s.sessionName}`)).map(s => s.date))].filter(d => !slides.some(s => s.id === d));
  const rows = [...slides.map(s => ({ iso: /^\d{4}-\d{2}-\d{2}$/.test(s.id) ? s.id : '', slide: s })), ...special.map(iso => ({ iso }))].sort((a, b) => a.iso.localeCompare(b.iso));
  const rpm = isRPM();
  return `<div class="ez-month">${rows.map(({ iso, slide }) => {
    const list = iso ? ezSchedulesOn(iso) : [];
    const sch = list[0];
    const views = list.map(s => getEdifikasiForView(s.id));
    const ed = views[0];
    const done = views.length ? Math.min(...views.map(v => EZ_SECTIONS.filter(s => ezSectionDone(v, s)).length)) : 0;
    const title = ezShortTitle(slide?.subtheme || ed?.subtheme || 'Subtema belum ditentukan', theme?.title);
    const verse = slide?.mainVerse || ed?.mainVerse || '';
    const read = sch ? `openWeeklyEdifikasiReader('${escapeJsArg(sch.id)}')` : `openMonthlyEdifikasiModal('${mk}')`;
    const edit = sch ? `openEditEdifikasiSetlistModal('${escapeJsArg(sch.id)}')` : (slide ? `openEditWeeklyEdifikasiModal('${escapeJsArg(slide.id)}')` : '');
    return `<div class="ez-month-row">
      <button class="ez-month-main" onclick="${read}" aria-label="Baca materi ${ezE(iso ? getIndonesianDateLabel(iso) : title)}">
        <span class="ez-day ez-serif">${iso ? Number(iso.slice(8)) : ''}</span>
        <span class="min-w-0"><strong>${ezE(title)}</strong><span>${ezE(verse === '-' ? '' : verse)}</span></span>
      </button>
      ${rpm && edit ? `<button class="ez-month-state ${done === EZ_SECTIONS.length ? 'is-full' : ''}" onclick="${edit}">${!sch ? 'Edit tema' : done === EZ_SECTIONS.length ? 'Lengkap' : `${done} dari ${EZ_SECTIONS.length} terisi`}</button>` : ''}
    </div>`;
  }).join('')}</div>`;
}

function ezDateIn(text, year) {
  const d = /(\d{1,2})\s+([A-Za-z]{3,10})\.?(?:\s+(\d{4}))?/.exec(String(text || ''));
  if (!d) return '';
  const m = RP_MONTH_NAMES.findIndex(n => n.toLowerCase().startsWith(d[2].toLowerCase().slice(0, 3)));
  return m >= 0 && (d[3] || year) ? `${d[3] || year}-${String(m + 1).padStart(2, '0')}-${d[1].padStart(2, '0')}` : '';
}

function openMaterialUpload(mk) {
  if (!isRPM()) return showToast('Hanya RPM Admin yang dapat mengunggah materi.');
  window.__ezEdit = null;
  window.__ezUp = { mk, items: [] };
  ezRenderUpload();
  document.getElementById('ezEditor').focus({ preventScroll: true });
}

async function ezUploadFiles(files) {
  const up = window.__ezUp;
  for (const file of Array.from(files || [])) {
    try { ezClassifyMaterial(file.name, await ezReadFile([file])); } catch (err) { up.items.push({ name: file.name, kind: 'error', note: err.message }); }
  }
  ezRenderUpload();
}

// Satu pintu unggah: outline bulanan dan setlist mingguan dikenali dari isinya, lalu diarahkan ke tanggalnya
function ezClassifyMaterial(name, text) {
  const up = window.__ezUp;
  const year = up.mk.slice(0, 4);
  const weekly = RPEdifikasiParser.parseWeekly(text);
  const dated = RPEdifikasiParser.parseOutline(text).filter(a => a.date);
  if (weekly.found < 4 && dated.length >= 2) {
    const mk = ezDateIn(dated[0].date).slice(0, 7);
    if (mk) {
      const meta = RPEdifikasiParser.parseOutlineTheme(text);
      return up.items.push({ name, kind: 'monthly', mk, text: text.replace(/\n{3,}/g, '\n\n').trim(), articles: dated, title: meta.title || getThemeForMonth(mk)?.title || '', summary: meta.summary });
    }
  }
  if (weekly.found < 3) return up.items.push({ name, kind: 'error', note: 'Isi file tidak dikenali sebagai outline bulanan atau setlist mingguan.' });
  up.items.push({ name, kind: 'weekly', parsed: weekly, iso: ezDateIn(weekly.dateText) || ezDateIn(name, year) });
}

function ezRenderUpload() {
  const up = window.__ezUp;
  const ready = up.items.filter(ezUploadReady).length;
  const dates = [...new Set(getServiceSchedules().map(s => s.date).filter(Boolean))].sort();
  const row = (it, i) => {
    let body = '';
    if (it.kind === 'error') body = `<p>${ezE(it.note)}</p>`;
    if (it.kind === 'monthly') {
      body = `<p>Outline bulanan ${ezE(formatMonthKeyLabel(it.mk))}, ${it.articles.length} artikel: ${it.articles.map(a => ezE(a.date.replace(/\s+\d{4}$/, ''))).join(', ')}.</p>`
        + (getMonthlyOutlineText(it.mk) ? `<p>Outline ${ezE(formatMonthKeyLabel(it.mk))} yang sekarang akan diganti.</p>` : '')
        + (getSavedThemeForMonth(it.mk)?.title ? '' : `<label class="ez-field" style="margin-top:12px"><span>Judul tema ${ezE(formatMonthKeyLabel(it.mk))}</span><input type="text" value="${ezE(it.title || '')}" oninput="window.__ezUp.items[${i}].title=this.value;ezUploadButton()" /><small>Periksa judulnya sebelum disimpan.</small></label>`);
    }
    if (it.kind === 'weekly') {
      const list = ezSchedulesOn(it.iso);
      const miss = EZ_SECTIONS.filter(s => !ezImportedSections(it.parsed.ed).includes(s));
      body = `<p>Setlist mingguan, ${EZ_SECTIONS.length - miss.length} dari ${EZ_SECTIONS.length} bagian.${miss.length ? ` Tidak ada di file: ${miss.map(s => s.title.toLowerCase()).join(', ')}.` : ''}</p>
        <label class="ez-field" style="margin:12px 0 0"><span>Untuk ibadah</span><select onchange="window.__ezUp.items[${i}].iso=this.value;ezRenderUpload()">${list.length ? '' : `<option value="">Pilih tanggal</option>`}${dates.map(d => `<option value="${d}" ${d === it.iso ? 'selected' : ''}>${ezE(getIndonesianDateLabel(d))}</option>`).join('')}</select>
        <small>${list.length ? `Dipakai di ${list.map(s => ezE(`${getBranchShortName(s.branchId)} ${String(s.time || '').replace(' WIB', '')}`)).join(', ')}.` : it.iso ? `Belum ada jadwal ibadah pada ${ezE(getIndonesianDateLabel(it.iso))}. Buat jadwalnya dulu atau pilih tanggal lain.` : 'Tanggal tidak ditemukan di file.'}</small></label>
        ${it.parsed.left.length ? `<details style="margin-top:12px"><summary style="cursor:pointer;font-weight:700">${it.parsed.left.length} baris tidak ikut tersimpan (biasanya lagu dan lirik)</summary><p style="white-space:pre-line;margin-top:8px;font-size:15px;max-height:220px;overflow:auto">${ezE(it.parsed.left.join('\n'))}</p></details>` : ''}`;
    }
    return `<div class="ez-group"><h3><span style="overflow-wrap:anywhere">${ezE(it.name)}</span><button class="underline" style="font-size:14px;flex:none" onclick="window.__ezUp.items.splice(${i},1);ezRenderUpload()">Hapus</button></h3>${body}</div>`;
  };
  ezMount('ezEditor', `
    <div class="ez-bar"><button class="ez-btn" style="padding:8px 11px" onclick="ezClose('ezEditor')" aria-label="Tutup">${EZ_CLOSE_ICON}</button><div class="ez-bar-title">Unggah materi</div></div>
    <div class="ez-form" style="max-width:860px;margin:0 auto">
      <h2 class="ez-serif">Unggah materi edifikasi</h2>
      <p class="ez-hint">Pilih outline bulanan, setlist mingguan, atau beberapa file sekaligus. Tiap file dikenali dan masuk ke tanggal ibadahnya, baik di Schedule maupun di Setlist.</p>
      ${ezDropZoneHtml('ezUploadFiles(this.files)', true)}
      <div style="margin-top:22px">${up.items.map(row).join('')}</div>
      <p><button class="ez-btn" onclick="openMonthlyOutlineEditor('${up.mk}')">Tulis atau tempel outline ${ezE(formatMonthKeyLabel(up.mk))}</button></p>
    </div>
    <div class="ez-savebar"><div><span style="font-size:14px">${up.items.length ? `${ready} dari ${up.items.length} file siap disimpan` : 'Belum ada file dipilih'}</span><button id="ezUpSave" class="ez-btn is-main" onclick="saveMaterialUpload()" ${ready ? '' : 'disabled'}>Simpan materi</button></div></div>`, 'Unggah materi edifikasi');
  window.__ezDropHandler = ezUploadFiles;
}

const ezUploadReady = it => it.kind === 'weekly' ? ezSchedulesOn(it.iso).length > 0 : it.kind === 'monthly' && !!(getSavedThemeForMonth(it.mk)?.title || (it.title || '').trim());
function ezUploadButton() { document.getElementById('ezUpSave').disabled = !window.__ezUp.items.some(ezUploadReady); }

// Pakai daftar ayat baru bila memuat semua ayat yang lama; selain itu pertahankan yang lama
function ezFullerVerses(old, next) {
  if (!ezFilled(next)) return old;
  const refs = new Set(ezSplitRefs(next).map(r => r.ref));
  return !ezFilled(old) || ezSplitRefs(old).every(r => refs.has(r.ref)) ? next : old;
}

// Ayat yang sudah menjadi ayat utama tidak ditampilkan dua kali
function ezWithoutMain(list, mainVerse) {
  const main = new Set(ezSplitRefs(mainVerse).map(r => r.ref));
  return list.filter(v => !(RPEdifikasiParser.isRefs(v) && ezSplitRefs(v).every(r => main.has(r.ref))));
}

function saveMaterialUpload() {
  if (!isRPM()) return;
  const up = window.__ezUp;
  const ready = up.items.filter(ezUploadReady);
  // Outline dulu, supaya subtema dari file mingguan yang lebih rinci menjadi yang terakhir
  ready.filter(it => it.kind === 'monthly').forEach(it => {
    const theme = getThemeForMonth(it.mk);
    const title = getSavedThemeForMonth(it.mk)?.title || it.title.trim();
    const slides = theme?.weeklySlides?.length ? structuredClone(theme.weeklySlides) : getSundaysOfMonth(it.mk).map((iso, i) => ({ id: iso, weekLabel: `WEEK ${i + 1}`, dateText: getIndonesianDateLabel(iso), subtheme: title, mainVerse: '-', highlightQuote: '', supportingVerses: [] }));
    it.articles.forEach(a => {
      const iso = ezDateIn(a.date);
      let s = slides.find(x => x.id === iso);
      if (!s && getSundaysOfMonth(it.mk).includes(iso)) { s = { id: iso, weekLabel: `WEEK ${getSundaysOfMonth(it.mk).indexOf(iso) + 1}`, dateText: getIndonesianDateLabel(iso), subtheme: '', mainVerse: '-', highlightQuote: '', supportingVerses: [] }; slides.push(s); }
      if (!s) return;
      if (a.title && (!s.subtheme || s.subtheme === title)) s.subtheme = a.title;
      s.mainVerse = ezFullerVerses(s.mainVerse, a.verse);
      s.supportingVerses = ezWithoutMain(s.supportingVerses || [], s.mainVerse);
      if (a.message && !ezFilled(s.highlightQuote)) s.highlightQuote = a.message;
      // Ayat utama yang lebih lengkap juga dipakai di materi mingguan yang sudah terisi
      ezSchedulesOn(iso).forEach(sch => {
        const ed = APP_STATE.setlists?.[getEffectiveSetlistId(sch.id)]?.edifikasi;
        if (!ed?.edited) return;
        ed.mainVerse = ezFullerVerses(ed.mainVerse, a.verse);
        if (Array.isArray(ed.supportingVerses)) ed.supportingVerses = ezWithoutMain(ed.supportingVerses, ed.mainVerse);
        if (Array.isArray(ed.readingPoints)) ed.readingPoints = ezWithoutMain(ed.readingPoints, ed.mainVerse);
      });
    });
    slides.sort((a, b) => String(a.id).localeCompare(String(b.id)));
    saveThemeForMonth(it.mk, { monthLabel: formatMonthKeyLabel(it.mk), title, mainVerse: theme?.mainVerse || '', summary: theme?.summary || it.summary || '', weeklySlides: slides, outlineText: it.text });
  });
  ready.filter(it => it.kind === 'weekly').forEach(it => {
    const seen = new Set();
    ezSchedulesOn(it.iso).forEach(sch => {
      const key = getEffectiveSetlistId(sch.id);
      if (seen.has(key)) return;
      seen.add(key);
      const ed = structuredClone(getEdifikasiForView(sch.id));
      const before = getEdifikasiForView(sch.id);
      ezApplyImport(ed, it.parsed.ed);
      delete ed.autoTheme;
      ed.edited = true;
      const sl = ensureSetlistRecord(sch.id);
      sl.edifikasi = ed;
      syncSongsWithFrames(sl, before, ed);
    });
    ezSyncThemeSlide(it.iso, getEdifikasiForView(ezSchedulesOn(it.iso)[0].id));
  });
  saveState();
  const rest = up.items.filter(it => !ready.includes(it));
  if (rest.length) { up.items = rest; ezRenderUpload(); } else ezClose('ezEditor');
  renderCurrentView();
  showToast(`${ready.length} file tersimpan ke Schedule dan Setlist.`);
}

// Subtema & ayat di Schedule mengikuti materi mingguan yang disimpan RPM
function ezSyncThemeSlide(iso, ed) {
  const slide = isRPM() && (getThemeForMonth(String(iso).slice(0, 7))?.weeklySlides || []).find(s => s.id === iso);
  if (!slide) return;
  if (ezFilled(ed.subtheme)) slide.subtheme = ed.subtheme;
  if (ezFilled(ed.mainVerse)) slide.mainVerse = ed.mainVerse;
  const quote = [ed.subthemeDesc, ed.mainVerseQuote].find(ezFilled);
  if (quote) slide.highlightQuote = quote;
  if (ezFilled(ed.supportingVerses)) slide.supportingVerses = ezJoinVerses(ed.supportingVerses).map(v => RPEdifikasiParser.refOf(v) || v);
  refreshAutoEdifikasiForMonth(iso.slice(0, 7));
}

const ezImportedSections = ed => EZ_SECTIONS.filter(s => ezSectionPaths(s).some(p => p !== 'themeMonth' && ezFilled(ezGet(ed, p))));

// Bagian yang ada di dokumen menggantikan isi lama secara utuh; yang tidak ada dibiarkan
function ezApplyImport(target, ed) {
  const done = ezImportedSections(ed);
  done.forEach(s => ezSectionPaths(s).forEach(p => {
    const v = ezGet(ed, p);
    if (p !== 'themeMonth' || ezFilled(v)) ezSet(target, p, structuredClone(v ?? ''));
  }));
  return done;
}

// ---------- EDITOR ----------
function ezDropZoneHtml(onchange, multiple = false) {
  return `<label class="ez-drop-zone" tabindex="0" ondragover="event.preventDefault();this.classList.add('is-over')" ondragleave="this.classList.remove('is-over')" ondrop="event.preventDefault();this.classList.remove('is-over');window.__ezDropHandler(event.dataTransfer.files)" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();this.querySelector('input').click()}">
    <strong style="display:block;font-size:18px">Pilih file Word (.docx)</strong><span style="color:var(--ez-soft);font-size:15px">atau tarik file ke sini</span>
    <input type="file" accept=".docx,.txt" ${multiple ? 'multiple' : ''} class="sr-only" tabindex="-1"  onchange="${onchange}" onclick="this.value=''" /></label>`;
}

function ezSiblingSchedules(schId) {
  const sch = APP_STATE.schedules.find(s => s.id === schId);
  const own = getEffectiveSetlistId(schId);
  return APP_STATE.schedules.filter(s => s.date === sch?.date && getEffectiveSetlistId(s.id) !== own && canEditSetlist(s.id));
}

function openEditEdifikasiSetlistModal(schId) {
  if (!canEditSetlist(schId)) return showToast('Hanya RPM atau WL yang bertugas yang dapat mengisi materi.');
  const ed = structuredClone(getEdifikasiForView(schId));
  ed.supportingVerses = ezJoinVerses(ed.supportingVerses);
  window.__ezEdit = { schId, ed, step: EZ_SECTIONS.every(s => ezSectionDone(ed, s)) ? 'tema' : 'impor', dirty: false, shareAll: true, result: null };
  window.__dresscodeEdit = { images: getDresscodeImages(ed.dresscode).slice(0, RP_DRESSCODE_MAX), busy: 0 };
  ezRenderEditor();
  document.getElementById('ezEditor').focus({ preventScroll: true });
}

function closeEdifikasiEditor() {
  if (window.__ezEdit?.dirty && !window.confirm('Perubahan belum disimpan. Tutup tanpa menyimpan?')) return;
  window.__ezEdit = null;
  ezClose('ezEditor');
}

function ezFieldHtml([path, label, type, placeholder], prefix = '') {
  const full = prefix + path;
  const v = ezGet(window.__ezEdit.ed, full);
  const text = Array.isArray(v) ? v.join('\n') : (v === '-' ? '' : (v || ''));
  const attrs = `data-ez="${ezE(full)}" data-ez-type="${type}" oninput="ezInput(this)" placeholder="${ezE(placeholder || '')}"`;
  return `<label class="ez-field"><span>${label}</span>${type === 'text' ? `<input type="text" value="${ezE(text)}" ${attrs} />` : `<textarea rows="${type === 'list' ? 4 : 3}" ${attrs}>${ezE(text)}</textarea>`}${type === 'list' ? '<small>Satu baris untuk satu poin.</small>' : ''}</label>`;
}

function ezInput(el) {
  const st = window.__ezEdit;
  ezSet(st.ed, el.dataset.ez, el.dataset.ezType === 'list' ? el.value.split('\n').map(x => x.replace(/^\s*[•\-]\s*/, '').trim()).filter(Boolean) : el.value);
  st.dirty = true;
  ezRefreshSteps();
}

function ezRefreshSteps() {
  const st = window.__ezEdit;
  EZ_SECTIONS.forEach(s => {
    const dot = document.querySelector(`[data-ez-dot="${s.id}"]`);
    const done = ezSectionDone(st.ed, s);
    if (dot) { dot.classList.toggle('is-done', done); dot.textContent = done ? '✓' : ''; dot.setAttribute('aria-label', done ? 'Terisi' : 'Belum terisi'); }
  });
}

function ezStep(id) {
  window.__ezEdit.step = id;
  ezRenderEditor();
  document.getElementById('ezEditor').scrollTop = 0;
}

function ezRepeat(path, action, i) {
  const st = window.__ezEdit;
  const sec = EZ_SECTIONS.find(s => s.repeat?.path === path);
  const arr = (ezGet(st.ed, path) || []).slice();
  if (action === 'add') arr.push(structuredClone(sec.repeat.empty)); else arr.splice(i, 1);
  ezSet(st.ed, path, arr);
  st.dirty = true;
  ezRenderEditor();
}

function ezImportHtml() {
  const r = window.__ezEdit.result;
  return `
    <h2 class="ez-serif">Isi otomatis dari Word</h2>
    <p class="ez-hint">Pakai dokumen “SETLIST IBADAH” seperti biasa. Setiap judul bagian di dokumen dikenali dan masuk ke tempatnya. Anda tetap bisa mengisi sendiri lewat daftar bagian.</p>
    ${ezDropZoneHtml('ezImportFile(this.files)')}
    <label class="ez-field" style="margin-top:22px"><span>Atau tempel teksnya</span><textarea id="ezPaste" rows="6" placeholder="Salin seluruh isi dokumen, lalu tempel di sini"></textarea></label>
    <button class="ez-btn" onclick="ezImportText(document.getElementById('ezPaste').value)">Baca teks</button>
    ${r ? `
      <div class="ez-box" role="status">
        <h3>${r.done.length} bagian berhasil diisi</h3>
        ${r.warn ? `<p><strong>${ezE(r.warn)}</strong></p>` : ''}
        ${r.missing.length ? `<p>Tidak ada di dokumen: ${r.missing.map(s => s.title.toLowerCase()).join(', ')}.</p>` : '<p>Semua bagian lengkap. Periksa isinya, lalu simpan.</p>'}
        ${r.left.length ? `<details><summary style="cursor:pointer;font-weight:700">${r.left.length} baris tidak masuk ke bagian mana pun</summary><p style="white-space:pre-line;margin-top:10px;font-size:15px;max-height:260px;overflow:auto">${ezE(r.left.join('\n'))}</p></details>` : ''}
        <p style="margin-top:16px"><button class="ez-btn is-main" onclick="ezStep('tema')">Periksa isinya</button></p>
      </div>` : ''}`;
}

async function ezImportFile(files) {
  try { ezImportText(await ezReadFile(files)); } catch (err) { showToast(err.message); }
}

function ezImportText(text) {
  if (!String(text || '').trim()) return showToast('Belum ada teks untuk dibaca.');
  const st = window.__ezEdit;
  const { ed, dateText, left, found } = RPEdifikasiParser.parseWeekly(text);
  if (found < 2) return showToast('Format dokumen tidak dikenali. Pastikan ada judul seperti “Bacaan Firman” dan “Konsep Lagu”.');
  const done = ezApplyImport(st.ed, ed);
  const sch = APP_STATE.schedules.find(s => s.id === st.schId);
  const iso = ezDateIn(dateText);
  st.result = { done, left, missing: EZ_SECTIONS.filter(s => !done.includes(s)), warn: iso && sch && iso !== sch.date ? `Perhatian: dokumen ini untuk ${getIndonesianDateLabel(iso)}, sedangkan Anda sedang mengisi ${sch.dateLabel}.` : '' };
  st.dirty = true;
  st.step = 'impor';
  ezRenderEditor();
  document.querySelector('#ezEditor [role="status"]')?.scrollIntoView({ block: 'center' });
}

function ezRenderEditor() {
  const st = window.__ezEdit;
  const sch = APP_STATE.schedules.find(s => s.id === st.schId);
  const idx = EZ_SECTIONS.findIndex(s => s.id === st.step);
  const sec = EZ_SECTIONS[idx];
  const next = EZ_SECTIONS[idx + 1];
  const siblings = ezSiblingSchedules(st.schId);
  let body = '';
  if (!sec) body = ezImportHtml();
  else {
    body = `<h2 class="ez-serif">${sec.title}</h2><p class="ez-hint">${sec.hint}</p>${(sec.fields || []).map(f => ezFieldHtml(f)).join('')}`;
    body += (sec.groups || []).map(g => `<div class="ez-group"><h3>${g.title}</h3>${g.fields.map(f => ezFieldHtml(f)).join('')}</div>`).join('');
    if (sec.repeat) {
      const { path, item, fields } = sec.repeat;
      const items = ezGet(st.ed, path) || [];
      body += items.map((_, i) => `<div class="ez-group"><h3><span>${item === 'Hari' ? 'Tuntunan' : item} ${i + 1}</span><button class="underline" style="font-size:14px" onclick="ezRepeat('${path}','del',${i})">Hapus</button></h3>${fields.map(f => ezFieldHtml(f, `${path}.${i}.`)).join('')}</div>`).join('')
        + `<p style="margin-bottom:26px"><button class="ez-btn" onclick="ezRepeat('${path}','add')">+ Tambah ${item === 'Hari' ? 'hari doa' : 'pokok renungan'}</button></p>`;
    }
    body += (sec.after || []).map(f => ezFieldHtml(f)).join('');
    if (sec.id === 'dresscode') {
      body += `<div id="dresscodeDropZone" ondragover="handleDresscodeDragOver(event)" ondragleave="handleDresscodeDragLeave(event)" ondrop="handleDresscodeDrop(event)" class="ez-group">
        <h3>Foto contoh <span id="edDresscodeCount" style="font-weight:500;font-size:14px;color:var(--ez-soft)"></span></h3>
        <div id="edDresscodeGallery" class="grid grid-cols-3 sm:grid-cols-5 gap-2 empty:hidden" style="margin-bottom:14px"></div>
        <label class="ez-btn">Pilih foto<input type="file" accept="image/*" multiple onchange="handleDresscodeImageUpload(this);window.__ezEdit.dirty=true" class="sr-only" /></label>
        <p style="font-size:14px;color:var(--ez-soft);margin-top:10px">Bisa beberapa sekaligus, maksimal ${RP_DRESSCODE_MAX}. Klik foto untuk menjadikannya yang pertama.</p></div>`;
    }
    body += next ? `<button class="ez-btn" onclick="ezStep('${next.id}')">Lanjut: ${next.title} →</button>` : '';
  }
  const top = document.querySelector('#ezEditor')?.scrollTop || 0;
  const el = ezMount('ezEditor', `
    <div class="ez-bar">
      <button class="ez-btn" style="padding:8px 11px" onclick="closeEdifikasiEditor()" aria-label="Tutup">${EZ_CLOSE_ICON}</button>
      <div class="ez-bar-title">Materi ${ezE(sch.dateLabel)}, ${ezE(getBranchShortName(sch.branchId))}</div>
      <button class="ez-btn" onclick="ezPreview()">Pratinjau</button>
    </div>
    <div class="ez-edit">
      <nav class="ez-steps" aria-label="Bagian materi">
        <button onclick="ezStep('impor')" ${!sec ? 'aria-current="step"' : ''}>Isi otomatis dari Word</button>
        ${EZ_SECTIONS.map(s => `<button onclick="ezStep('${s.id}')" ${s === sec ? 'aria-current="step"' : ''}><span class="ez-dot" data-ez-dot="${s.id}" role="img"></span>${s.title}</button>`).join('')}
      </nav>
      <div class="ez-form">${body}</div>
    </div>
    <div class="ez-savebar"><div>
      ${siblings.length ? `<label style="display:flex;align-items:center;gap:10px;font-size:14px;max-width:560px"><input type="checkbox" ${st.shareAll ? 'checked' : ''} onchange="window.__ezEdit.shareAll=this.checked" style="width:20px;height:20px;flex:none;accent-color:var(--ez-accent)" /><span>Pakai juga untuk ${siblings.map(s => ezE(`${getBranchShortName(s.branchId)} ${String(s.time || '').replace(' WIB', '')}`)).join(', ')}</span></label>` : '<span></span>'}
      <button class="ez-btn is-main" onclick="saveEditEdifikasiSetlist()">Simpan materi</button>
    </div></div>`, 'Isi materi edifikasi');
  el.scrollTop = top;
  ezRefreshSteps();
  if (sec?.id === 'dresscode') renderDresscodeEditGallery();
  window.__ezDropHandler = ezImportFile;
  const step = el.querySelector('[aria-current="step"]');
  const nav = el.querySelector('.ez-steps');
  if (step && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = step.offsetLeft - 40;
}

function ezCollectDraft() {
  const ed = structuredClone(window.__ezEdit.ed);
  const images = (window.__dresscodeEdit?.images || []).slice();
  ed.dresscode = { ...(ed.dresscode || {}), images, imageUrl: images[0] || '' };
  return ed;
}

function ezPreview() {
  openWeeklyEdifikasiReader(window.__ezEdit.schId, 0, ezCollectDraft());
}

function saveEditEdifikasiSetlist() {
  const st = window.__ezEdit;
  if (!st) return;
  if (window.__dresscodeEdit?.busy) return showToast('Tunggu sebentar, foto dresscode masih diunggah.');
  const ed = ezCollectDraft();
  delete ed.autoTheme;
  ed.edited = true;
  const targets = [st.schId, ...(st.shareAll ? ezSiblingSchedules(st.schId).map(s => s.id) : [])];
  targets.forEach((id, i) => {
    const sl = ensureSetlistRecord(id);
    const before = getEdifikasiForView(id);
    const copy = structuredClone(ed);
    // Sesi lain yang sudah punya foto dresscode sendiri tetap memakai fotonya
    const own = i > 0 ? getDresscodeImages(sl.edifikasi?.dresscode) : [];
    if (own.length) Object.assign(copy.dresscode, { images: own.slice(), imageUrl: own[0] });
    sl.edifikasi = copy;
    syncSongsWithFrames(sl, before, copy);
  });
  if (st.shareAll) ezSyncThemeSlide(APP_STATE.schedules.find(s => s.id === st.schId)?.date, ed);
  saveState();
  window.__ezEdit = null;
  ezClose('ezEditor');
  renderCurrentView();
  showToast(targets.length > 1 ? `Materi tersimpan untuk ${targets.length} ibadah.` : 'Materi tersimpan.');
}
