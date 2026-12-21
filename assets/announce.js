// PENGUMUMAN: RPM menulis pengumuman untuk seluruh tim, satu posisi, atau satu cabang.
// Datanya dari /api/announce (terpisah dari sinkronisasi utama). Anggota menandai "sudah dibaca";
// RPM melihat siapa yang sudah dan belum membaca, lalu bisa mengingatkan lewat WA.
const AN_BTN = 'px-4 py-2 rounded-full text-xs font-bold';
const AN_INPUT = 'w-full px-3.5 py-2.5 rounded-xl bg-black/25 border border-white/15';

function anState() {
  const email = (APP_STATE.currentUser?.email || '').toLowerCase();
  if (!window.__an || window.__an.email !== email) window.__an = { email, items: [], myReads: new Set(), reads: null, rpm: false, at: 0, loading: false, error: null };
  return window.__an;
}
const anLocalKey = () => `RP_AN_READ:${anState().email}`;
function anLocalReads() { try { return new Set(JSON.parse(localStorage.getItem(anLocalKey()) || '[]')); } catch { return new Set(); } }
function anIsRead(id) { return anState().myReads.has(id) || anLocalReads().has(id); }

async function anCall(body) {
  let j;
  try {
    const r = await fetch('/api/announce', body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ as: anState().email, ...body }) } : undefined);
    j = await r.json();
  } catch { throw Object.assign(new Error('Koneksi terputus. Coba lagi.'), { code: 'NET' }); }
  if (!j?.success) throw Object.assign(new Error(j?.message || 'Pengumuman sedang tidak bisa dibuka. Coba lagi.'), { code: j?.code || 'SERVER' });
  return j;
}
function anApply(j) {
  const st = anState();
  // Sesi server milik akun lain (misalnya bergantian masuk di satu browser): isi pengumuman tetap dipakai, tanda baca tidak
  const same = !!j.email && j.email === st.email;
  Object.assign(st, { items: Array.isArray(j.items) ? j.items : [], myReads: new Set(same ? j.myReads || [] : []), reads: same ? j.reads || null : null, rpm: same && !!j.rpm, at: Date.now(), error: null });
  if (!same) return;
  // Tanda baca yang belum sempat terkirim (misalnya sesi Google belum dikonfirmasi) dikirim ulang
  const pending = [...anLocalReads()].filter(id => !st.myReads.has(id) && st.items.some(x => x.id === id));
  if (pending.length && j.me) anCall({ op: 'read', ids: pending }).then(r => { anState().myReads = new Set(r.myReads || []); }).catch(() => {});
}
// Dimuat saat aplikasi dibuka dan diperbarui tiap beberapa menit
function anLoad(force) {
  const st = anState();
  if (st.loading || (!force && Date.now() - st.at < 180000) || (!force && st.error && Date.now() - st.error.at < 60000)) return;
  st.loading = true;
  const before = JSON.stringify([st.items, [...st.myReads], st.reads]);
  anCall().then(anApply).catch(err => { st.error = { code: err.code, message: err.message, at: Date.now() }; }).finally(() => {
    st.loading = false;
    if (window.__an !== st) return;
    anUpdateBadge();
    if (['announce', 'weekly'].includes(APP_STATE.activeTab) && before !== JSON.stringify([st.items, [...st.myReads], st.reads]) && !isAppModalOpen()) renderCurrentView();
  });
}

const anToday = () => isoDate(new Date());
// Anggota menerima pengumuman bila posisinya dan cabangnya cocok (kosong berarti semua)
function anForMember(item, m) {
  const a = item.audience || {}, pos = a.positions || [], br = a.branches || [];
  if (!m) return !pos.length && !br.length;
  return (!pos.length || (m.positions || []).some(p => pos.includes(p))) && (!br.length || (m.branches || []).some(b => br.includes(b)));
}
const anActive = item => !item.expires || item.expires >= anToday();
function anVisible() {
  const st = anState(), me = pfMe();
  const rpm = isRPM();
  return st.items.filter(x => (rpm || anActive(x)) && (rpm || anForMember(x, me)))
    .sort((a, b) => (Number(!!b.pinned) - Number(!!a.pinned)) || String(b.createdAt).localeCompare(String(a.createdAt)));
}
function anUnread() {
  if (!APP_STATE.currentUser?.isLoggedIn) return [];
  const me = pfMe();
  return anState().items.filter(x => anActive(x) && anForMember(x, me) && !anIsRead(x.id));
}

function anMarkRead(ids, silent) {
  const local = anLocalReads();
  ids.forEach(id => local.add(id));
  try { localStorage.setItem(anLocalKey(), JSON.stringify([...local].slice(-300))); } catch {}
  anCall({ op: 'read', ids }).then(j => { anApply(j); if (APP_STATE.activeTab === 'announce') renderCurrentView(); }).catch(() => {});
  anUpdateBadge();
  if (!silent) { document.getElementById('anPopup')?.remove(); renderCurrentView(); }
}

function anUpdateBadge() {
  const n = anUnread().length;
  document.querySelectorAll('[data-an-badge]').forEach(el => { el.textContent = n; el.hidden = !n; });
}

function anAudienceLabel(item) {
  const a = item.audience || {}, parts = [];
  if ((a.positions || []).length) parts.push(a.positions.join(', '));
  if ((a.branches || []).length) parts.push(a.branches.map(getBranchShortName).join(', '));
  return parts.length ? parts.join(' • ') : 'Seluruh tim';
}
const anDate = iso => { const d = String(iso || '').slice(0, 10); return d ? getIndonesianDateLabel(d) : ''; };

function anShareText(item) {
  return [`*📢 PENGUMUMAN ROYAL PRIESTHOOD*`, '', `*${item.title}*`, '', item.body, '', `Untuk: ${anAudienceLabel(item)}`, `Detail di aplikasi: ${location.origin}`].join('\n');
}
const anFind = id => anState().items.find(x => x.id === id);
function anShare(id) { const it = anFind(id); if (it) window.open(`https://wa.me/?text=${encodeURIComponent(anShareText(it))}`, '_blank', 'noopener'); }
function anCopy(id) {
  const it = anFind(id);
  if (!it) return;
  const text = anShareText(it), done = () => showToast('Pengumuman disalin. Tempel di grup WA atau di mana saja.');
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(done, () => anCopyFallback(text, done));
  else anCopyFallback(text, done);
}
function anCopyFallback(text, done) {
  const ta = Object.assign(document.createElement('textarea'), { value: text });
  ta.style.cssText = 'position:fixed;opacity:0';
  document.body.append(ta); ta.select();
  try { document.execCommand('copy'); done(); } catch { showToast('Tidak bisa menyalin otomatis. Pakai tombol WA.'); }
  ta.remove();
}

// Anggota yang dituju pengumuman: hanya yang punya email (bisa masuk aplikasi)
const anTargets = item => (APP_STATE.teamMembers || []).filter(m => m.email && anForMember(item, m));
function anReadCount(item) {
  const st = anState();
  if (!st.reads) return null;
  const r = st.reads[item.id] || {}, targets = anTargets(item);
  return { read: targets.filter(m => r[m.id]).length, total: targets.length };
}

function anCardHtml(item, compact) {
  const unread = APP_STATE.currentUser?.isLoggedIn && anForMember(item, pfMe()) && !anIsRead(item.id);
  const expired = !anActive(item);
  const cnt = isRPM() ? anReadCount(item) : null;
  const id = escapeJsArg(item.id);
  const badges = [
    unread ? '<span class="px-2 py-0.5 rounded-full bg-rpGold text-black text-[10px] font-extrabold">BARU</span>' : '',
    item.important ? '<span class="px-2 py-0.5 rounded-full bg-rose-500/25 text-rose-200 text-[10px] font-extrabold">PENTING</span>' : '',
    item.pinned ? '<span class="px-2 py-0.5 rounded-full bg-white/10 text-[10px] font-bold">📌 Disematkan</span>' : '',
    expired ? '<span class="px-2 py-0.5 rounded-full bg-white/10 text-[10px] font-bold opacity-75">Sudah berakhir</span>' : ''
  ].join('');
  const body = compact && item.body.length > 220 ? item.body.slice(0, 220).replace(/\s+\S*$/, '') + ' …' : item.body;
  return `<article id="an-${escapeHtml(item.id)}" class="apple-card p-4 sm:p-5 space-y-3 border ${item.important ? 'border-rose-400/40' : unread ? 'border-rpGold/50' : 'border-white/10'} ${expired ? 'opacity-70' : ''}">
    <div class="flex flex-wrap items-center gap-1.5">${badges}<span class="text-[11px] opacity-70">${anDate(item.createdAt)}${item.createdByName ? ` • <span data-no-i18n>${escapeHtml(item.createdByName)}</span>` : ''}</span></div>
    <h3 class="text-base sm:text-lg font-extrabold leading-snug" data-no-i18n>${escapeHtml(item.title)}</h3>
    ${item.imageUrl && !compact ? `<img src="${escapeHtml(item.imageUrl)}" alt="" loading="lazy" class="w-full max-h-[420px] object-contain rounded-2xl bg-black/30 border border-white/10">` : ''}
    <div data-no-i18n class="text-sm whitespace-pre-line leading-relaxed opacity-95" style="overflow-wrap:anywhere">${evRichText(body)}</div>
    <div class="text-[11px] opacity-75">Untuk: <span class="font-semibold">${escapeHtml(anAudienceLabel(item))}</span>${item.expires ? ` • tampil sampai ${anDate(item.expires)}` : ''}</div>
    <div class="flex flex-wrap items-center gap-2 pt-1">
      ${compact ? `<button onclick="anOpen('${id}')" class="${AN_BTN} bg-white/10 hover:bg-white/20">Baca selengkapnya</button>` : ''}
      ${unread ? `<button onclick="anMarkRead(['${id}'])" class="gold-pill-btn ${AN_BTN}">✓ Sudah saya baca</button>` : ''}
      ${compact ? '' : `<button onclick="anShare('${id}')" class="${AN_BTN} wa-green-btn">Kirim ke WA</button>
      <button onclick="anCopy('${id}')" class="${AN_BTN} bg-white/10 hover:bg-white/20">Salin</button>`}
      ${!compact && isRPM() ? `${cnt ? `<button onclick="anOpenReads('${id}')" class="${AN_BTN} bg-white/10 hover:bg-white/20">👁 Dibaca ${cnt.read}/${cnt.total}</button>` : ''}
      <button onclick="anOpenForm('${id}')" class="${AN_BTN} bg-rpGold/20 hover:bg-rpGold/30 text-rpGold">Edit</button>
      <button onclick="anRemove('${id}')" class="${AN_BTN} bg-rose-500/20 hover:bg-rose-500/35 text-rose-300">Hapus</button>` : ''}
    </div>
  </article>`;
}

function anOpen(id) {
  navigateTo('announce');
  setTimeout(() => document.getElementById(`an-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 200);
}

// MY DASHBOARD hanya menampilkan pengumuman yang disematkan RPM; yang baru disapa lewat pop-up
function anDashboardHtml() {
  const me = pfMe();
  const list = anState().items.filter(x => x.pinned && anActive(x) && anForMember(x, me))
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, 3);
  if (!list.length) return '';
  return `<section class="space-y-3">
    <div class="flex items-center justify-between gap-2">
      <h3 class="text-lg sm:text-xl font-extrabold tracking-tight">📌 Announcement</h3>
      <button onclick="navigateTo('announce')" class="text-xs text-rpGold font-bold hover:underline">Lihat semua &rarr;</button>
    </div>
    <div class="grid grid-cols-1 ${list.length > 1 ? 'lg:grid-cols-2' : ''} gap-3">${list.map(x => anCardHtml(x, true)).join('')}</div>
  </section>`;
}

function renderAnnounceTab() {
  anLoad();
  const st = anState(), list = anVisible(), rpm = isRPM();
  const unread = anUnread().length;
  const filter = window.__anFilter || 'all';
  const shown = list.filter(x => filter === 'all' || (filter === 'unread' ? anUnread().includes(x) : !anActive(x)));
  const empty = st.loading && !st.at ? 'Memuat pengumuman…'
    : st.error && !st.items.length ? escapeHtml(st.error.message)
    : filter === 'unread' ? 'Semua pengumuman sudah dibaca.' : 'Belum ada pengumuman.';
  const chip = (id, label) => `<button onclick="window.__anFilter='${id}';renderCurrentView()" aria-pressed="${filter === id}" class="${AN_BTN} ${filter === id ? 'bg-rpGold text-[#090C11]' : 'bg-white/[0.06] hover:bg-white/10'}">${label}</button>`;
  return `<div class="space-y-5 max-w-3xl mx-auto">
    <div class="apple-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div>
        <div class="text-xs uppercase tracking-widest text-rpGold font-bold">Announcement</div>
        <h2 class="text-xl sm:text-2xl font-bold mt-0.5">Kabar untuk tim Royal Priesthood</h2>
        <p class="text-xs sm:text-sm opacity-75 mt-1">${rpm ? 'Tulis pengumuman untuk seluruh tim, posisi, atau cabang tertentu. Anda bisa melihat siapa yang sudah membacanya.' : 'Pengumuman dari RPM. Tekan "Sudah saya baca" setelah membaca.'}</p>
      </div>
      ${rpm ? `<button onclick="anOpenForm()" class="gold-pill-btn ${AN_BTN} py-2.5 shrink-0">+ Buat pengumuman</button>` : ''}
    </div>
    <div class="flex flex-wrap items-center gap-2">
      ${chip('all', `Semua (${list.length})`)}${chip('unread', `Belum dibaca (${unread})`)}${rpm ? chip('ended', 'Sudah berakhir') : ''}
      ${unread > 1 ? `<button onclick="anMarkRead(anUnread().map(x => x.id))" class="${AN_BTN} bg-white/10 hover:bg-white/20 ml-auto">Tandai semua sudah dibaca</button>` : ''}
    </div>
    ${st.error && st.items.length ? `<p class="text-xs text-amber-300">${escapeHtml(st.error.message)}</p>` : ''}
    <div class="space-y-4">${shown.length ? shown.map(x => anCardHtml(x, false)).join('') : `<div class="apple-card-soft p-8 text-center text-sm opacity-75">${empty}</div>`}</div>
  </div>`;
}

// ---- Formulir RPM ----
function anOpenForm(id) {
  if (!isRPM()) return showToast('Hanya RPM yang bisa membuat pengumuman.');
  const it = id ? anFind(id) : null;
  if (id && !it) return showToast('Pengumuman tidak ditemukan. Muat ulang halaman.');
  const a = it?.audience || {}, positions = APP_STATE.servicePositions || [], branches = getScheduleBranches().filter(b => !String(b.id).startsWith('doa'));
  const targeted = !!((a.positions || []).length || (a.branches || []).length);
  const box = (name, value, label, on) => `<label class="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/[0.06] border border-white/10 text-xs font-semibold cursor-pointer"><input type="checkbox" name="${name}" value="${escapeHtml(value)}" ${on ? 'checked' : ''}> <span>${escapeHtml(label)}</span></label>`;
  window.__anImage = it?.imageUrl || '';
  openModal(it ? 'Edit pengumuman' : 'Buat pengumuman', `<form id="anForm" onsubmit="event.preventDefault();anSave(${it ? `'${escapeJsArg(it.id)}'` : ''})" class="space-y-4 text-sm">
    <div><label for="anTitle" class="block text-xs font-semibold mb-1">Judul</label><input id="anTitle" maxlength="120" required value="${escapeHtml(it?.title || '')}" placeholder="Contoh: Latihan gabungan Natal" class="${AN_INPUT}"></div>
    <div><label for="anBody" class="block text-xs font-semibold mb-1">Isi pengumuman</label><textarea id="anBody" rows="7" maxlength="3000" required placeholder="Bisa pakai *tebal* dan _miring_ seperti di WA. Link bisa langsung ditempel." class="${AN_INPUT}">${escapeHtml(it?.body || '')}</textarea></div>
    <div class="space-y-2">
      <div class="text-xs font-semibold">Gambar (opsional)</div>
      <div id="anImgPrev">${anImagePrevHtml()}</div>
      <input id="anImgFile" type="file" accept="image/*" onchange="anPickImage(this)" class="text-xs">
    </div>
    <fieldset class="space-y-2">
      <legend class="text-xs font-semibold mb-1">Untuk siapa</legend>
      <div class="flex flex-wrap gap-2">
        <label class="inline-flex items-center gap-2 text-xs font-semibold"><input type="radio" name="anWho" value="all" ${targeted ? '' : 'checked'} onchange="anWhoChange()"> Seluruh tim</label>
        <label class="inline-flex items-center gap-2 text-xs font-semibold"><input type="radio" name="anWho" value="some" ${targeted ? 'checked' : ''} onchange="anWhoChange()"> Pilih posisi atau cabang</label>
      </div>
      <div id="anWhoBox" class="space-y-2 p-3 rounded-2xl bg-black/20 border border-white/10" ${targeted ? '' : 'hidden'}>
        <div class="text-[11px] opacity-75">Posisi (kosongkan bila semua posisi)</div>
        <div class="flex flex-wrap gap-1.5">${positions.map(p => box('anPos', p, p, (a.positions || []).includes(p))).join('')}</div>
        <div class="text-[11px] opacity-75 pt-1">Cabang (kosongkan bila semua cabang)</div>
        <div class="flex flex-wrap gap-1.5">${branches.map(b => box('anBr', b.id, b.shortName || b.name, (a.branches || []).includes(b.id))).join('')}</div>
      </div>
    </fieldset>
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <label class="flex items-center gap-2 text-xs font-semibold"><input id="anImportant" type="checkbox" ${it?.important ? 'checked' : ''}> Penting (ditandai merah)</label>
      <label class="flex items-center gap-2 text-xs font-semibold"><input id="anPinned" type="checkbox" ${it?.pinned ? 'checked' : ''}> Sematkan di MY DASHBOARD</label>
      <div class="sm:col-span-2"><label for="anExpires" class="block text-xs font-semibold mb-1">Tampil sampai (opsional)</label><input id="anExpires" type="date" value="${escapeHtml(it?.expires || '')}" min="${anToday()}" class="${AN_INPUT} sm:w-60"><p class="text-[11px] opacity-70 mt-1">Setelah tanggal ini pengumuman tidak tampil lagi untuk anggota.</p></div>
      ${it ? `<label class="sm:col-span-2 flex items-center gap-2 text-xs font-semibold"><input id="anReset" type="checkbox"> Kirim ulang sebagai pengumuman baru (semua orang dapat notifikasi lagi)</label>` : ''}
    </div>
    <p id="anErr" class="text-xs text-rose-300" role="alert"></p>
    <div class="flex justify-end gap-2"><button type="button" onclick="closeModal()" class="${AN_BTN} bg-white/10 hover:bg-white/20">Batal</button><button id="anSaveBtn" type="submit" class="gold-pill-btn ${AN_BTN}">${it ? 'Simpan' : 'Terbitkan'}</button></div>
  </form>`);
}
function anWhoChange() { document.getElementById('anWhoBox').hidden = document.querySelector('input[name=anWho]:checked')?.value !== 'some'; }
function anImagePrevHtml() {
  return window.__anImage ? `<div class="relative inline-block"><img src="${escapeHtml(window.__anImage)}" alt="" class="max-h-40 rounded-xl border border-white/10"><button type="button" onclick="window.__anImage='';document.getElementById('anImgPrev').innerHTML=anImagePrevHtml();document.getElementById('anImgFile').value=''" class="absolute -top-2 -right-2 w-7 h-7 rounded-full bg-black/80 text-xs font-bold" aria-label="Hapus gambar">✕</button></div>` : '';
}
function anPickImage(input) {
  const f = input.files?.[0];
  if (!f) return;
  if (!/^image\//.test(f.type)) { input.value = ''; return showToast('Pilih file gambar.'); }
  if (f.size > 8 * 1024 * 1024) { input.value = ''; return showToast('Gambar terlalu besar (maksimal 8 MB).'); }
  const rd = new FileReader();
  rd.onload = () => { window.__anImage = rd.result; document.getElementById('anImgPrev').innerHTML = anImagePrevHtml(); };
  rd.readAsDataURL(f);
}
async function anSave(id) {
  const err = document.getElementById('anErr'), btn = document.getElementById('anSaveBtn');
  const some = document.querySelector('input[name=anWho]:checked')?.value === 'some';
  const pick = n => some ? [...document.querySelectorAll(`input[name=${n}]:checked`)].map(x => x.value) : [];
  const body = {
    op: 'save', id: id || '', title: document.getElementById('anTitle').value, body: document.getElementById('anBody').value,
    audience: { positions: pick('anPos'), branches: pick('anBr') }, important: document.getElementById('anImportant').checked,
    pinned: document.getElementById('anPinned').checked, expires: document.getElementById('anExpires').value,
    resetReads: !!document.getElementById('anReset')?.checked, byName: pfMe()?.nickname || APP_STATE.currentUser?.nickname || ''
  };
  if (some && !body.audience.positions.length && !body.audience.branches.length) { err.textContent = 'Pilih minimal satu posisi atau cabang, atau pilih "Seluruh tim".'; return; }
  btn.disabled = true; err.textContent = '';
  try {
    let img = window.__anImage || '';
    if (img.startsWith('data:')) {
      img = await uploadMediaDataUrlToR2(img, 'announce');
      if (img.startsWith('data:')) throw new Error('Gambar belum bisa diunggah. Coba lagi atau hapus gambarnya.');
    }
    const before = new Set(anState().items.map(x => x.id));
    const j = await anCall({ ...body, imageUrl: img });
    anApply(j);
    const saved = id ? anFind(id) : j.items.find(x => !before.has(x.id));
    if (saved) { const local = anLocalReads(); local.add(saved.id); try { localStorage.setItem(anLocalKey(), JSON.stringify([...local])); } catch {} }
    closeModal();
    if (APP_STATE.activeTab !== 'announce') navigateTo('announce'); else renderCurrentView();
    if (saved && !id) anAfterPublish(saved.id);
    else showToast('Pengumuman disimpan.');
  } catch (e) {
    btn.disabled = false;
    err.innerHTML = e.code === 'LOGIN'
      ? `Konfirmasi akun Google dulu supaya pengumuman bisa disimpan. <button type="button" onclick="anConfirmThenSave(${id ? `'${escapeJsArg(id)}'` : ''})" class="underline font-bold">Konfirmasi sekarang</button>`
      : escapeHtml(e.message);
  }
}
async function anConfirmThenSave(id) { if (await abConfirm()) anSave(id); }
function anAfterPublish(id) {
  const it = anFind(id);
  openModal('Pengumuman terbit', `<div class="space-y-4 text-sm">
    <p>Anggota akan melihatnya saat membuka aplikasi. Supaya yang jarang membuka aplikasi juga tahu, kirim juga ke grup WA.</p>
    <div class="p-3 rounded-xl bg-black/25 border border-white/10 text-xs whitespace-pre-line max-h-48 overflow-y-auto" data-no-i18n>${escapeHtml(anShareText(it))}</div>
    <div class="flex flex-wrap justify-end gap-2">
      <button onclick="closeModal()" class="${AN_BTN} bg-white/10 hover:bg-white/20">Nanti saja</button>
      <button onclick="anCopy('${escapeJsArg(id)}')" class="${AN_BTN} bg-white/10 hover:bg-white/20">Salin</button>
      <button onclick="anShare('${escapeJsArg(id)}');closeModal()" class="${AN_BTN} wa-green-btn">Kirim ke grup WA</button>
    </div></div>`);
}
async function anRemove(id) {
  const it = anFind(id);
  if (!it || !confirm(`Hapus pengumuman "${it.title}"?`)) return;
  try { anApply(await anCall({ op: 'remove', id })); renderCurrentView(); showToast('Pengumuman dihapus.'); }
  catch (e) { if (e.code === 'LOGIN' && await abConfirm()) return anRemove(id); showToast(e.message); }
}

// ---- Laporan baca untuk RPM ----
function anOpenReads(id) {
  const it = anFind(id), st = anState();
  if (!it || !st.reads) return;
  const r = st.reads[id] || {}, targets = anTargets(it);
  const read = targets.filter(m => r[m.id]).sort((a, b) => String(r[a.id]).localeCompare(String(r[b.id])));
  const unread = targets.filter(m => !r[m.id]).sort((a, b) => String(a.nickname).localeCompare(String(b.nickname)));
  const remind = m => {
    const wa = normalizeWaNumber(m.phone || '');
    const text = `Shalom ${m.nickname || ''}, ada pengumuman baru dari RPM: *${it.title}*. Buka aplikasi Royal Priesthood untuk membacanya ya: ${location.origin}`;
    return wa ? `<a href="https://wa.me/${wa}?text=${encodeURIComponent(text)}" target="_blank" rel="noopener noreferrer" class="px-3 py-1 rounded-full wa-green-btn text-[11px] font-bold shrink-0">Ingatkan via WA</a>` : '<span class="text-[11px] opacity-60 shrink-0">Belum ada nomor WA</span>';
  };
  const row = (m, right) => `<li class="flex items-center justify-between gap-2 py-2 border-b border-white/[0.06]"><span class="min-w-0 truncate"><b data-no-i18n>${escapeHtml(m.nickname || m.fullName || '')}</b> <span class="text-[11px] opacity-60">${escapeHtml((m.positions || []).join(', '))}</span></span>${right}</li>`;
  const time = iso => { const d = new Date(iso); return isNaN(d) ? '' : `${anDate(iso)} ${String(d.getHours()).padStart(2, '0')}.${String(d.getMinutes()).padStart(2, '0')}`; };
  openModal(`Dibaca ${read.length} dari ${targets.length} orang`, `<div class="space-y-4 text-sm">
    <p class="text-xs opacity-75" data-no-i18n>${escapeHtml(it.title)}</p>
    <div class="h-2 rounded-full bg-white/10 overflow-hidden" role="img" aria-label="${read.length} dari ${targets.length} sudah membaca"><div class="h-full bg-rpGold" style="width:${targets.length ? Math.round(read.length / targets.length * 100) : 0}%"></div></div>
    <section><h4 class="text-xs font-bold uppercase tracking-wider text-rpGold mb-1">Belum membaca (${unread.length})</h4><ul>${unread.map(m => row(m, remind(m))).join('') || '<li class="text-xs opacity-70 py-2">Semua sudah membaca.</li>'}</ul></section>
    <details><summary class="cursor-pointer text-xs font-bold uppercase tracking-wider text-rpGold">Sudah membaca (${read.length})</summary><ul class="mt-1">${read.map(m => row(m, `<span class="text-[11px] opacity-70 shrink-0">${time(r[m.id])}</span>`)).join('') || '<li class="text-xs opacity-70 py-2">Belum ada.</li>'}</ul></details>
    <p class="text-[11px] opacity-65">Hanya anggota yang punya email di RP TEAM yang dihitung. Tanda baca tercatat setelah anggota menekan "Sudah saya baca".</p>
  </div>`);
}

// ---- Pop-up di tengah layar saat masuk aplikasi: satu pengumuman yang belum dibaca per tampilan ----
function anPopupHtml(list, idx) {
  const it = list[idx], id = escapeJsArg(it.id);
  return `<div id="anPopup" data-ids="${escapeHtml(list.map(x => x.id).join(','))}" data-idx="${idx}" class="no-print fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onclick="if(event.target===this)anPopupLater()">
    <div role="dialog" aria-modal="true" aria-labelledby="anPopupTitle" class="apple-card w-full max-w-lg max-h-[88vh] overflow-y-auto p-5 sm:p-6 space-y-4 shadow-2xl border ${it.important ? 'border-rose-400/60' : 'border-rpGold/50'}">
      <div class="flex items-start justify-between gap-3">
        <div class="flex items-center gap-2.5">
          <span class="w-11 h-11 rounded-full bg-rpGold/15 border border-rpGold/40 flex items-center justify-center text-xl" aria-hidden="true">📢</span>
          <div>
            <div class="text-[11px] uppercase tracking-widest font-bold text-rpGold">New announcement${list.length > 1 ? ` <span class="opacity-80">${idx + 1}/${list.length}</span>` : ''}</div>
            <div class="text-[11px] opacity-70">${anDate(it.createdAt)}${it.createdByName ? ` • <span data-no-i18n>${escapeHtml(it.createdByName)}</span>` : ''}</div>
          </div>
        </div>
        <button onclick="anPopupLater()" aria-label="Tutup" class="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 shrink-0 text-sm font-bold">✕</button>
      </div>
      ${it.important ? '<span class="inline-block px-2 py-0.5 rounded-full bg-rose-500/25 text-rose-200 text-[10px] font-extrabold">PENTING</span>' : ''}
      <h2 id="anPopupTitle" class="text-xl sm:text-2xl font-extrabold leading-snug" data-no-i18n>${escapeHtml(it.title)}</h2>
      ${it.imageUrl ? `<img src="${escapeHtml(it.imageUrl)}" alt="" class="w-full max-h-[300px] object-contain rounded-2xl bg-black/30 border border-white/10">` : ''}
      <div data-no-i18n class="text-sm whitespace-pre-line leading-relaxed" style="overflow-wrap:anywhere">${evRichText(it.body)}</div>
      <div class="text-[11px] opacity-75">Untuk: <span class="font-semibold">${escapeHtml(anAudienceLabel(it))}</span></div>
      <div class="flex flex-col-reverse sm:flex-row gap-2 pt-1">
        <button onclick="anPopupLater()" class="${AN_BTN} py-2.5 bg-white/10 hover:bg-white/20 sm:flex-1">Nanti saja</button>
        <button id="anPopupOk" onclick="anPopupRead('${id}')" class="gold-pill-btn ${AN_BTN} py-2.5 sm:flex-1">${idx + 1 < list.length ? '✓ Sudah dibaca, berikutnya' : '✓ Sudah saya baca'}</button>
      </div>
    </div>
  </div>`;
}
function anShowPopup(list, idx) {
  document.getElementById('anPopup')?.remove();
  document.body.insertAdjacentHTML('beforeend', anPopupHtml(list, idx));
  if (typeof i18nApply === 'function') i18nApply();
  document.getElementById('anPopupOk')?.focus();
}
// "Nanti saja": tidak muncul lagi selama aplikasi masih terbuka; muncul lagi saat masuk berikutnya
function anPopupLater() {
  const box = document.getElementById('anPopup');
  if (!box) return;
  window.__anNoticeLater = box.dataset.ids;
  box.remove();
}
function anPopupRead(id) {
  const box = document.getElementById('anPopup');
  const ids = (box?.dataset.ids || '').split(',').filter(Boolean), idx = Number(box?.dataset.idx || 0);
  anMarkRead([id], true);
  const list = ids.slice(idx + 1).map(anFind).filter(Boolean);
  if (list.length) anShowPopup(ids.map(anFind).filter(Boolean), idx + 1);
  else { box?.remove(); showToast('Terima kasih, pengumuman sudah ditandai dibaca.'); if (['weekly', 'announce'].includes(APP_STATE.activeTab)) renderCurrentView(); }
}
function anCheckNotice() {
  const modalOpen = !document.getElementById('appModal')?.classList.contains('hidden');
  if (!window.__hasLoadedCloudData || modalOpen || document.getElementById('anPopup') || APP_STATE.activeTab === 'announce') return;
  const list = anUnread().sort((a, b) => (Number(!!b.important) - Number(!!a.important)) || String(b.createdAt).localeCompare(String(a.createdAt)));
  if (!list.length || window.__anNoticeLater === list.map(x => x.id).join(',')) return;
  document.getElementById('evNotice')?.remove();
  anShowPopup(list, 0);
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.getElementById('anPopup')) anPopupLater(); });

setTimeout(() => anLoad(true), 1500);
setInterval(() => { anLoad(); anUpdateBadge(); anCheckNotice(); }, 3000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') anLoad(); });
