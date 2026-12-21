// Bahasa tampilan: Indonesia (asli di kode) atau Inggris. Teks diterjemahkan saat muncul di layar memakai kamus
// i18n-en.js, jadi data tim, lirik, materi edifikasi, dan pesan WhatsApp tidak ikut berubah.
const I18N_ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
const I18N_SKIP = 'script,style,textarea,pre,[contenteditable="true"],[data-no-i18n]';
const I18N_DAYS = { Minggu: 'Sunday', Senin: 'Monday', Selasa: 'Tuesday', Rabu: 'Wednesday', Kamis: 'Thursday', Jumat: 'Friday', Sabtu: 'Saturday', Min: 'Sun', Sen: 'Mon', Sel: 'Tue', Rab: 'Wed', Kam: 'Thu', Jum: 'Fri', Sab: 'Sat' };
const I18N_MONTHS = { Januari: 'January', Februari: 'February', Maret: 'March', April: 'April', Mei: 'May', Juni: 'June', Juli: 'July', Agustus: 'August', September: 'September', Oktober: 'October', November: 'November', Desember: 'December', Jan: 'Jan', Feb: 'Feb', Mar: 'Mar', Apr: 'Apr', Jun: 'Jun', Jul: 'Jul', Agu: 'Aug', Agt: 'Aug', Sep: 'Sep', Okt: 'Oct', Nov: 'Nov', Des: 'Dec' };
const I18N_DATE = { ...I18N_DAYS, ...I18N_MONTHS };
for (const [id, en] of Object.entries({ ...I18N_DATE })) I18N_DATE[id.toUpperCase()] = en.toUpperCase();
const I18N_DATE_WORD = new RegExp(`(?<!\\p{L})(${Object.keys(I18N_DATE).sort((a, b) => b.length - a.length).join('|')})(?!\\p{L})`, 'gu');
// Nama cabang dan istilah yang sama di kedua bahasa
const I18N_SAME = /^(Putat|Ciputra World|GLX|MDC GLX|Manukan|Krian|Mojokerto|Kuta Bali|Singers|Multimedia|Worship Leader|Music Director|Edit|Tab|Setlist|Contact|WIB)( [\d.]+)?$/;
const i18nText = new WeakMap(), i18nAttr = new WeakMap(), i18nCache = new Map();
let i18nPatterns = null, i18nObserver = null;
let i18nLang = (() => { try { return localStorage.getItem('RP_LANG') === 'en' ? 'en' : 'id'; } catch { return 'id'; } })();

// Hanya bila seluruh teks memang tanggal, misalnya "Minggu, 6 Desember 2026" atau "Sabtu 06.00 WIB"
function i18nDate(s) {
  const out = s.replace(I18N_DATE_WORD, w => I18N_DATE[w]);
  return out !== s && !/\p{L}/u.test(s.replace(I18N_DATE_WORD, '').replace(/\bWI[BT]A?\b/g, '')) ? out : null;
}
function i18nBuild() {
  i18nPatterns = Object.entries(window.RP_EN).filter(([k]) => /\{\*?\}/.test(k)).map(([k, en]) => {
    const free = [...k.matchAll(/\{(\*?)\}/g)].map(m => !!m[1]);
    const letters = k.replace(/\{\*?\}/g, '').replace(/[^\p{L}]/gu, '').length;
    const re = new RegExp('^' + k.split(/\{\*?\}/).map(p => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s*')).join('(.*?)') + '$', 'u');
    return { re, en, letters, free, words: (k.match(/\p{L}{3,}/gu) || []) };
  }).sort((a, b) => b.letters - a.letters);
}
// null berarti tidak ada padanan, jadi teks dibiarkan apa adanya
function i18nFind(s, depth = 0) {
  const exact = window.RP_EN[s];
  if (exact !== undefined) return exact;
  const date = i18nDate(s);
  if (date) return date;
  if (depth > 3 || s.length > 700 || !/\p{L}/u.test(s)) return null;
  for (const { re, en, letters, words, free } of i18nPatterns) {
    if (!words.every(w => s.includes(w))) continue;
    const m = s.match(re);
    if (!m) continue;
    const parts = m.slice(1).map((v, n) => { const t = v.trim(), f = t ? i18nPart(t, depth + 1) : t; return { ok: free[n] || !/\p{L}/u.test(t) || f !== null || I18N_SAME.test(t), text: f === null || !t ? v : v.replace(t, () => f) }; });
    // Pola yang katanya sedikit mudah cocok dengan kalimat orang, jadi isinya harus angka, tanggal, atau kata yang dikenal
    if (letters < 12 && !parts.every(p => p.ok)) continue;
    let i = 0;
    return en.replace(/\{\}/g, () => parts[i++].text).trim().replace(/(?<![\d.,])1 (day|service|session|song|member|event|photo|request|article|file|section|line|activitie|people)s?\b/g, (_, w) => `1 ${{ people: 'person', activitie: 'activity' }[w] || w}`);
  }
  const lead = s.match(/^([^\p{L}\p{N}]+)(.+)$/u);
  if (lead) { const f = i18nFind(lead[2], depth + 1); return f === null ? null : lead[1] + f; }
  // Ikon atau tanda baca di tepi: "🙏 Doa", "Tanggal:", "Semua (3)"
  const edge = s.match(/^([^\p{L}]*)(.*?)([^\p{L}]*(?:WIB)?[^\p{L}]*)$/u);
  if (edge && edge[2] && edge[2] !== s) { const f = i18nFind(edge[2], depth + 1); if (f !== null) return edge[1] + f + edge[3]; }
  // Gabungan beberapa bagian, misalnya "Selasa, 1 Desember, Belum diisi": semua bagiannya harus dikenal
  const bits = s.split(/(, | • | · | — )/);
  if (bits.length < 3) return null;
  let hit = false;
  for (let i = 0; i < bits.length; i += 2) {
    const f = i18nFind(bits[i], depth + 1);
    if (f !== null) { bits[i] = f; hit = true; } else if (/\p{L}/u.test(bits[i]) && !I18N_SAME.test(bits[i])) return null;
  }
  return hit ? bits.join('') : null;
}
function i18nPart(s, depth) {
  const whole = i18nFind(s, depth);
  if (whole !== null) return whole;
  const bits = s.split(/(, | • | · )/);
  if (bits.length < 3) return null;
  let hit = false;
  const out = bits.map((b, i) => { const f = i % 2 ? null : i18nFind(b, depth + 1); if (f !== null) hit = true; return f ?? b; }).join('');
  return hit ? out : null;
}
// Menerjemahkan satu teks bila bahasa Inggris aktif
function i18n(text) {
  if (i18nLang !== 'en' || !window.RP_EN) return text;
  const raw = String(text ?? ''), key = raw.replace(/\s+/g, ' ').trim();
  if (!key) return raw;
  if (!i18nCache.has(key)) { if (i18nCache.size > 5000) i18nCache.clear(); i18nCache.set(key, i18nFind(key)); }
  const en = i18nCache.get(key);
  return en === null ? raw : raw.match(/^\s*/)[0] + en + raw.match(/\s*$/)[0];
}

function i18nNode(node) {
  const rec = i18nText.get(node);
  if (rec && node.data === rec.out) return;
  if (!node.parentElement || node.parentElement.closest(I18N_SKIP)) return;
  const src = node.data, out = i18n(src);
  if (out === src) return;
  const opt = node.parentElement;
  // Pilihan tanpa value memakai teksnya sebagai nilai, jadi nilai aslinya dikunci dulu
  if (opt.tagName === 'OPTION' && !opt.hasAttribute('value')) opt.setAttribute('value', opt.value);
  i18nText.set(node, { src, out });
  node.data = out;
}
function i18nElement(el) {
  if (el.closest('[data-no-i18n]')) return;
  for (const name of I18N_ATTRS) {
    const src = el.getAttribute(name), recs = i18nAttr.get(el) || {};
    if (!src || recs[name]?.out === src) continue;
    const out = i18n(src);
    if (out === src) continue;
    i18nAttr.set(el, { ...recs, [name]: { src, out } });
    el.setAttribute(name, out);
  }
}
function i18nWalk(root, text, element) {
  if (root.nodeType === 3) return text(root);
  if (root.nodeType !== 1) return;
  element(root);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) n.nodeType === 3 ? text(n) : element(n);
}
function i18nRestore() {
  i18nWalk(document.body, n => { const r = i18nText.get(n); if (r && r.out === n.data) n.data = r.src; i18nText.delete(n); },
    el => { const recs = i18nAttr.get(el); if (recs) { for (const [k, r] of Object.entries(recs)) if (el.getAttribute(k) === r.out) el.setAttribute(k, r.src); i18nAttr.delete(el); } });
}
function i18nApply() {
  document.documentElement.lang = i18nLang;
  document.querySelectorAll('[data-lang-btn]').forEach(b => b.setAttribute('aria-pressed', b.dataset.langBtn === i18nLang));
  i18nObserver?.disconnect();
  if (i18nLang !== 'en') return i18nRestore();
  if (!window.RP_EN) return;
  if (!i18nPatterns) i18nBuild();
  i18nWalk(document.body, i18nNode, i18nElement);
  i18nObserver = i18nObserver || new MutationObserver(list => {
    for (const m of list) {
      if (m.type === 'childList') m.addedNodes.forEach(n => i18nWalk(n, i18nNode, i18nElement));
      else if (m.type === 'characterData') i18nNode(m.target);
      else i18nElement(m.target);
    }
  });
  i18nObserver.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: I18N_ATTRS });
}
function i18nLoad(done) {
  if (window.RP_EN) return done(true);
  const s = document.createElement('script');
  s.src = 'assets/i18n-en.js?v=16';
  s.onload = () => done(true);
  s.onerror = () => { s.remove(); done(false); };
  document.head.append(s);
}
function setAppLanguage(lang) {
  if (lang === i18nLang) return;
  const apply = () => { i18nLang = lang; try { localStorage.setItem('RP_LANG', lang); } catch {} i18nApply(); };
  if (lang !== 'en') return apply();
  i18nLoad(ok => ok ? apply() : showToast('Bahasa Inggris belum bisa dimuat. Periksa koneksi lalu coba lagi.'));
}
function i18nStart() { if (i18nLang === 'en') i18nLoad(ok => { if (!ok) i18nLang = 'id'; i18nApply(); }); else i18nApply(); }
for (const name of ['confirm', 'prompt', 'alert']) { const native = window[name].bind(window); window[name] = (msg, ...rest) => native(i18n(msg), ...rest); }
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', i18nStart); else i18nStart();
