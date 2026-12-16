// Materi edifikasi: pembaca gaya majalah (bulanan & mingguan) dan editor per bagian.
// Memakai fungsi global dari index.html (escapeHtml, APP_STATE, saveState, dll).

const EZ_SECTIONS = [
  { id: 'tema', title: 'Tema & subtema', hint: 'Tema bulan ini dan subtema khusus minggu ini.', fields: [
    ['themeMonth', 'Tema bulanan', 'text'], ['subtheme', 'Subtema minggu ini', 'text'], ['subthemeDesc', 'Penjelasan subtema', 'area']] },
  { id: 'firman', title: 'Bacaan firman', hint: 'Ayat utama, penjelasan singkat, dan pokok-pokok firman.', fields: [
    ['mainVerse', 'Ayat utama', 'text', 'Contoh: Matius 2:1–12'], ['mainVerseQuote', 'Penjelasan bacaan', 'area'], ['readingPoints', 'Pokok firman', 'list'], ['supportingVerses', 'Ayat pendukung', 'list']] },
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
const ezVerse = ref => {
  const text = String(ref || '').trim();
  const url = text && text !== '-' ? buildYouVersionVerseUrl(text) : '';
  return url ? `<a class="ez-verse" href="${ezE(url)}" target="_blank" rel="noopener noreferrer" aria-label="Baca ${ezE(text)} di YouVersion">${ezE(text)}<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17L17 7M8 7h9v9"/></svg></a>` : '';
};
const ezParas = (text, cls = '') => String(text || '').split('\n').filter(l => l.trim()).flatMap(l => RPEdifikasiParser.splitLong(l)).map((p, i) => `<p ${i === 0 && cls && p.length > 180 ? `class="${cls}"` : ''}>${ezE(p.replace(/^•\s*/, ''))}</p>`).join('');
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

function ezBlocksHtml(blocks, themeTitle) {
  let dropped = false;
  return blocks.map(b => {
    if (b.t === 'p') { const cls = dropped ? '' : 'ez-drop'; dropped = true; return ezParas(b.text, /^[A-Za-z]/.test(b.text) ? cls : ''); }
    if (b.t === 'h') return `<h3>${ezE(b.text)}</h3>`;
    if (b.t === 'list') return ezList(b.items);
    if (b.t === 'ask') return `<div class="ez-box"><h3>Pertanyaan pembuka</h3>${b.items.map(x => `<p>${ezE(x)}</p>`).join('')}</div>`;
    if (b.t === 'apply') return b.items.length ? `<div class="ez-box"><h3>Penerapan</h3>${b.items.map(x => `<p>${ezE(x)}</p>`).join('')}</div>` : '';
    if (b.t === 'affirm') return `<h2 class="ez-serif">${ezE(b.title)}</h2><div class="ez-cards">${b.items.map(x => `<div class="ez-box">${x.title ? `<h3 class="ez-serif">${ezE(x.title)}</h3>` : ''}<p>${ezE(x.text)}</p></div>`).join('')}</div>`;
    if (b.t === 'point') return `<div class="ez-point"><b class="ez-serif">${ezE(b.n)}</b><div><h2 class="ez-serif">${ezE(ezShortTitle(b.title, themeTitle))}</h2>${b.sub ? `<p>${ezE(b.sub)}</p>` : ''}</div></div>`;
    if (b.t === 'scripture') return `<blockquote class="ez-quote"><p class="ez-serif">“${ezE(b.text)}”</p>${b.ref ? ezVerse(b.ref) : ''}</blockquote>`;
    return '';
  }).join('');
}

function ezArticleDateIso(date, mk) {
  const day = parseInt(date, 10);
  return day ? `${mk}-${String(day).padStart(2, '0')}` : '';
}

function openMonthlyEdifikasiModal(mk) {
  mk = /^\d{4}-\d{2}$/.test(mk || '') ? mk : (getActiveThemeMonthKey() || isoDate(new Date()).slice(0, 7));
  const theme = getThemeForMonth(mk);
  const label = formatMonthKeyLabel(mk);
  const slides = theme?.weeklySlides || [];
  let articles = RPEdifikasiParser.parseOutline(getMonthlyOutlineText(mk)).map(a => {
    const iso = ezArticleDateIso(a.date, mk);
    const slide = getThemeSlideForDate(theme, iso);
    const own = slide?.subtheme && slide.subtheme !== theme?.title ? slide.subtheme : '';
    return { iso, title: ezShortTitle(own || a.title || label, theme?.title), verse: a.verse || slide?.mainVerse || '', words: a.words, html: ezBlocksHtml(a.blocks, theme?.title) };
  });
  if (!articles.length) {
    articles = slides.map(s => ({ iso: /^\d{4}-\d{2}-\d{2}$/.test(s.id) ? s.id : '', title: ezShortTitle(s.subtheme || s.weekLabel, theme?.title), verse: s.mainVerse, words: 0, html: `${ezParas(s.highlightQuote)}${(s.supportingVerses || []).length ? `<h3>Ayat pendukung</h3><p>${s.supportingVerses.map(ezVerse).join(' ')}</p>` : ''}` }));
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
        <span class="ez-day ez-serif">${a.iso ? Number(a.iso.slice(8)) : i + 1}</span>
        <span class="min-w-0"><h2 class="ez-serif">${ezE(a.title)}</h2><span class="ez-meta block">${a === now ? '<span class="ez-now">Minggu ini</span>' : ''}${[a.verse, a.words ? ezMinutes(a.words) : ''].filter(Boolean).map(ezE).join(', ')}</span></span>
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
      </button>`).join('') || `<p style="padding:32px 0">Materi ${ezE(label)} belum diisi.</p>`}
      ${getMonthlyOutlineText(mk) ? `<p style="padding-top:28px"><button class="ez-btn" style="display:inline-flex;width:auto;padding:8px 18px;border:0" onclick="downloadMonthlyOutline('${mk}')">Unduh teks (.txt)</button></p>` : ''}
    </div>`;
  ezOpenReader({
    title: `Edifikasi ${label}`, idx: 0, cover: true,
    actions: isRPM() ? `<button class="ez-btn" onclick="openMonthlyOutlineEditor('${mk}')">Edit materi</button>` : '',
    pages: [{ tab: 'Sampul', html: cover }, ...articles.map(a => ({
      tab: shortDate(a) || a.title,
      html: `<article class="ez-art"><header><div class="ez-date">${[a.iso ? `Minggu, ${getIndonesianDateLabel(a.iso)}` : '', a.words ? ezMinutes(a.words) : ''].filter(Boolean).join(', ')}</div><h1 class="ez-serif">${ezE(a.title)}</h1><p style="margin-top:20px">${ezVerse(a.verse)}</p></header>${a.html || '<p>Materi minggu ini belum diisi.</p>'}</article>`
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
function ezWeeklyPages(ed, sch) {
  const pages = [];
  const head = (title, verse, lead = '') => `<header><div class="ez-date">${ezE(sch.dateLabel)}</div><h1 class="ez-serif">${ezE(title)}</h1>${lead ? `<p class="ez-lead">${ezE(lead)}</p>` : ''}${verse && verse !== '-' ? `<p style="margin-top:20px">${ezVerse(verse)}</p>` : ''}</header>`;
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

  add('Firman', ezShortTitle(ed.subtheme, ed.themeMonth) || 'Subtema belum ditentukan', ed.mainVerse, [
    pass[1] !== pass[0] ? ezParas(pass[1], /^[A-Za-z]/.test(pass[1] || '') ? 'ez-drop' : '') : '',
    (ed.readingPoints || []).map((p, i) => { const m = /^(.{3,70}?):\s+(.+)$/s.exec(p); return `<div class="ez-point"><b class="ez-serif">${i + 1}</b><div><h2 class="ez-serif">${ezE(m ? m[1] : p)}</h2></div></div>${m ? `<p>${ezE(m[2])}</p>` : ''}`; }).join(''),
    sec('Ayat pendukung', (ed.supportingVerses || []).map(v => { const ref = RPEdifikasiParser.refOf(v) || v; const rest = v.slice(ref.length).replace(/^\s*[–—:-]\s*/, ''); return `<p>${ezVerse(ref)} ${ezE(rest)}</p>`; }).join('')),
    fo.focus ? `<div class="ez-box"><h3>Fokus utama</h3>${ezParas(fo.focus)}</div>` : '',
    sec('Tujuan ibadah', ezList(fo.objectives))
  ].join(''), pass[0]);

  add('Renungan', wr.theme || 'Renungan mingguan', wr.verse, [
    ezParas(wr.intro, /^[A-Za-z]/.test(wr.intro || '') ? 'ez-drop' : ''),
    (wr.points || []).map((p, i) => `<div class="ez-point"><b class="ez-serif">${i + 1}</b><div><h2 class="ez-serif">${ezE(p.title)}</h2></div></div>${p.verse ? `<p>${ezVerse(p.verse)}</p>` : ''}${ezParas(p.body)}${p.question ? `<div class="ez-box"><h3>Refleksi</h3><p>${ezE(p.question)}</p></div>` : ''}`).join(''),
    sec('Refleksi pribadi', ezList(wr.questions)),
    (wr.commitment || []).length ? h2('Komitmen minggu ini') + (wr.commitment.length > 1 ? `<div class="ez-cards">${wr.commitment.map(c => { const m = /^(.{3,40}?)(?::|\s[–—])\s+(.+)$/s.exec(c); return `<div class="ez-box">${m ? `<h3 class="ez-serif">${ezE(m[1])}</h3>` : ''}<p>${ezE(m ? m[2] : c)}</p></div>`; }).join('')}</div>` : `<div class="ez-box">${ezParas(wr.commitment[0])}</div>`) : ''
  ].join(''));

  add('Doa 7 hari', ed.prayerFocus || 'Tuntunan doa mingguan', '', [
    (ed.weeklyPrayerGuide || []).length ? `<div class="ez-days">${ed.weeklyPrayerGuide.map(d => { const n = /\d+(?:\s*[–—-]\s*\d+)?/.exec(d.days || ''); return `<section><div><div style="font-size:15px;color:var(--ez-soft)">Hari</div><div class="ez-num ez-serif">${ezE(n ? n[0].replace(/\s/g, '') : d.days)}</div></div><div><h2 class="ez-serif">${ezE(d.title)}</h2>${d.verse ? `<p>${d.verse.split(/;\s*/).map(ezVerse).join(' ')}</p>` : ''}${ezParas(d.instruction)}${ezList(d.points)}</div></section>`; }).join('')}</div>` : '',
    ed.closingPrayer ? `${h2('Doa penutup')}<p class="ez-amen ez-serif">${ezE(ed.closingPrayer)}</p>` : ''
  ].join(''));

  add('Untuk tim', 'Handout & diskusi tim', th.focusVerse, [
    th.mainMessage ? `<blockquote class="ez-quote"><p class="ez-serif">${ezE(th.mainMessage)}</p></blockquote>` : '',
    sec('Alur pemahaman', ezList(th.learningFlow)),
    sec('Arah sikap hati', ezList(String(th.heartAttitude || '').split(/\n|\s•\s/))),
    sec('Mood musikal', ezParas(th.mood)),
    th.servantReminder ? `<div class="ez-box"><h3>Pengingat bagi pelayan</h3>${ezParas(th.servantReminder)}</div>` : '',
    sec('Renungan tim', ezParas(td.devotion)), sec('Refleksi tim', ezList(td.reflectionQuestions)), sec('Doa tim', ezParas(td.prayer)),
    sec('Catatan teknis', ezList(ed.technicalNotes)),
    dc.palette || getDresscodeImages(dc).length ? `${h2('Dresscode')}${dc.palette ? `<h3 style="margin-top:0">${ezE(dc.palette)}</h3>` : ''}${ezParas(dc.style)}${ezParas(dc.note)}${getDresscodeImages(dc).length ? `<div class="ez-photos">${getDresscodeImages(dc).map((u, i) => `<img src="${ezE(u)}" alt="Contoh dresscode ${i + 1}" loading="lazy" />`).join('')}</div>` : ''}` : ''
  ].join(''));

  const frames = [['openingWorship', 'Penyembahan Awal'], ['praise', 'Pujian'], ['closingWorship', 'Penyembahan Intim / Penutup']].map(([k, t]) => {
    const f = ed.songFramework?.[k] || {};
    const rows = [['Tujuan', f.purpose], ['Nuansa', f.nuance], ['Penekanan', f.theological]].filter(r => ezFilled(r[1]));
    return rows.length ? `<div class="ez-box"><h3 class="ez-serif" style="font-size:26px">${t}</h3><dl class="ez-rows">${rows.map(r => `<div><dt>${r[0]}</dt><dd>${ezE(r[1])}</dd></div>`).join('')}</dl></div>` : '';
  }).join('');
  const narr = [['opening', 'Opening'], ['praiseTransition', 'Transisi praise'], ['intimacyTransition', 'Menuju penyembahan'], ['beforeSermon', 'Sebelum firman'], ['closing', 'Penutup']].filter(([k]) => ezFilled(wl[k])).map(([k, t]) => `<h3>${t}</h3>${ezParas(wl[k])}`).join('');
  add('Untuk WL', 'Panduan worship leader', '', [sec('Konsep lagu', ezList(ed.songConcept)), sec('Kerangka lagu', frames), sec('Contoh narasi', narr)].join(''));
  return pages;
}

function openWeeklyEdifikasiReader(schId, idx = 0, draft = null) {
  const sch = APP_STATE.schedules.find(s => s.id === schId);
  if (!sch) return;
  const pages = ezWeeklyPages(draft || getEdifikasiForView(schId), sch);
  ezOpenReader({
    title: `${draft ? 'Pratinjau: ' : ''}Edifikasi ${sch.dateLabel}`, idx: Math.min(idx, pages.length - 1), pages,
    actions: !draft && canEditSetlist(schId) ? `<button class="ez-btn" onclick="ezClose('ezReader');openEditEdifikasiSetlistModal('${escapeJsArg(schId)}')">Edit</button>` : ''
  });
}

function renderEdifikasiTeaserHtml(sch, ed, editable) {
  const pages = ezWeeklyPages(ed, sch);
  const missing = EZ_SECTIONS.filter(s => !ezSectionDone(ed, s));
  const id = escapeJsArg(sch.id);
  return `
    <section class="ez-teaser no-print">
      ${ezCoverImg(getThemeForMonth(getScheduleMonthKey(sch))?.coverUrl)}
      <p class="text-sm font-semibold mb-2" style="color:#F5D499">Edifikasi ${ezE(sch.dateLabel)}</p>
      <h3 class="ez-serif">${ezE(ezShortTitle(ed.subtheme, ed.themeMonth) || 'Subtema belum ditentukan')}</h3>
      ${ezFilled(ed.mainVerse) ? `<p class="text-sm mt-3" style="color:#E9E6E0">${ezE(ed.mainVerse)}</p>` : ''}
      <div class="flex flex-wrap gap-2 mt-5">
        <button onclick="openWeeklyEdifikasiReader('${id}')" class="gold-pill-btn px-5 py-2.5 rounded-full text-sm font-bold">Baca materi</button>
        ${pages.slice(1).map((p, i) => `<button onclick="openWeeklyEdifikasiReader('${id}', ${i + 1})" class="px-4 py-2.5 rounded-full text-sm font-bold" style="background:rgba(255,255,255,.16);color:#fff">${ezE(p.tab)}</button>`).join('')}
      </div>
    </section>
    ${editable ? `<div class="no-print apple-card p-4 flex flex-wrap items-center justify-between gap-3">
      <p class="text-sm min-w-0">${missing.length ? `<strong>${EZ_SECTIONS.length - missing.length} dari ${EZ_SECTIONS.length} bagian terisi.</strong> <span class="opacity-75">Belum ada: ${missing.map(s => s.title.toLowerCase()).join(', ')}.</span>` : '<strong>Semua bagian materi sudah terisi.</strong>'}</p>
      <button onclick="openEditEdifikasiSetlistModal('${id}')" class="px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-sm font-bold shrink-0">${missing.length ? 'Isi materi' : 'Edit materi'}</button>
    </div>` : ''}`;
}

// ---------- EDITOR ----------
function ezDropZoneHtml(onchange) {
  return `<label class="ez-drop-zone" tabindex="0" ondragover="event.preventDefault();this.classList.add('is-over')" ondragleave="this.classList.remove('is-over')" ondrop="event.preventDefault();this.classList.remove('is-over');window.__ezDropHandler(event.dataTransfer.files)" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();this.querySelector('input').click()}">
    <strong style="display:block;font-size:18px">Pilih file Word (.docx)</strong><span style="color:var(--ez-soft);font-size:15px">atau tarik file ke sini</span>
    <input type="file" accept=".docx,.txt" class="sr-only" tabindex="-1" onchange="${onchange};this.value=''" /></label>`;
}

function ezSiblingSchedules(schId) {
  const sch = APP_STATE.schedules.find(s => s.id === schId);
  const own = getEffectiveSetlistId(schId);
  return APP_STATE.schedules.filter(s => s.date === sch?.date && getEffectiveSetlistId(s.id) !== own && canEditSetlist(s.id));
}

function openEditEdifikasiSetlistModal(schId) {
  if (!canEditSetlist(schId)) return showToast('Hanya RPM atau WL yang bertugas yang dapat mengisi materi.');
  const ed = structuredClone(getEdifikasiForView(schId));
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
  // Bagian yang ada di dokumen menggantikan isi lama secara utuh; yang tidak ada dibiarkan
  const done = EZ_SECTIONS.filter(s => ezSectionPaths(s).some(p => p !== 'themeMonth' && ezFilled(ezGet(ed, p))));
  done.forEach(s => ezSectionPaths(s).forEach(p => {
    const v = ezGet(ed, p);
    if (p !== 'themeMonth' || ezFilled(v)) ezSet(st.ed, p, structuredClone(v ?? ''));
  }));
  const sch = APP_STATE.schedules.find(s => s.id === st.schId);
  const d = /(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/.exec(dateText);
  const m = d ? RP_MONTH_NAMES.findIndex(n => n.toLowerCase().startsWith(d[2].toLowerCase().slice(0, 3))) : -1;
  const iso = m >= 0 ? `${d[3]}-${String(m + 1).padStart(2, '0')}-${d[1].padStart(2, '0')}` : '';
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
        <div id="edDresscodeGallery" class="grid grid-cols-3 sm:grid-cols-6 gap-2 empty:hidden" style="margin-bottom:14px"></div>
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
    const copy = structuredClone(ed);
    // Sesi lain yang sudah punya foto dresscode sendiri tetap memakai fotonya
    const own = i > 0 ? getDresscodeImages(sl.edifikasi?.dresscode) : [];
    if (own.length) Object.assign(copy.dresscode, { images: own.slice(), imageUrl: own[0] });
    sl.edifikasi = copy;
  });
  saveState();
  window.__ezEdit = null;
  ezClose('ezEditor');
  renderCurrentView();
  showToast(targets.length > 1 ? `Materi tersimpan untuk ${targets.length} ibadah.` : 'Materi tersimpan.');
}
