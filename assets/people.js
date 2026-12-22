// Direktori di luar RP TEAM: Pembicara, Hamba Tuhan / fulltimer bertugas (membuka & menutup ibadah), dan Tim tambahan.
// Data di /api/people (kontak hanya untuk RPM & Service Coordinator). Dipakai di Service Rundown dan briefing tim.
const PPL_ROLES = { speaker: 'Pembicara', pastor: 'Hamba Tuhan bertugas', crew: 'Tim tambahan' };
const PPL_TITLES = ['Pdt.', 'Pdm.', 'Pdp.', 'Ev.', 'Ps.', 'Bpk.', 'Ibu', 'Sdr.', 'Sdri.'];
const PPL_INPUT = 'w-full px-3.5 py-2 rounded-xl bg-black/25 border border-white/15 text-sm focus:border-rpGold focus:outline-none';
window.__ppl = window.__ppl || { list: [], manage: false, at: 0, loading: false, filter: 'all', q: '' };

const pplLabel = p => p ? `${p.title ? p.title + ' ' : ''}${p.name}` : '';
const pplFind = id => (window.__ppl.list || []).find(p => p.id === id) || null;
const pplOf = role => (window.__ppl.list || []).filter(p => (p.roles || []).includes(role));
const pplNorm = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
function pplByLabel(text, role) {
  const t = pplNorm(text);
  if (!t) return null;
  return (role ? pplOf(role) : window.__ppl.list).find(p => pplNorm(pplLabel(p)) === t || pplNorm(p.name) === t) || null;
}
function pplCanManage() {
  if (typeof isRPM === 'function' && isRPM()) return true;
  const email = (APP_STATE.currentUser?.email || '').toLowerCase();
  const me = (APP_STATE.teamMembers || []).find(m => (m.email || '').toLowerCase() === email);
  return !!me && (me.role === 'SERVICE_COORD' || (me.positions || []).includes('Service Coordinator'));
}
function pplPhoto(p, size = 'w-12 h-12') {
  const fallback = `https://ui-avatars.com/api/?name=${encodeURIComponent(p?.name || '?')}&background=E5B567&color=090C11&bold=true`;
  return `<img src="${escapeHtml(p?.photo || fallback)}" alt="" onerror="this.onerror=null;this.src='${fallback}'" class="${size} rounded-full object-cover border-2 border-rpGold/40 shrink-0" />`;
}
const pplStatusChip = p => `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${p.status === 'internal' ? 'bg-rpGold/20 text-rpGold' : 'bg-sky-500/20 text-sky-300'}">${p.status === 'internal' ? 'Internal MDC' : 'Eksternal'}</span>`;

async function pplCall(body) {
  const run = () => fetch('/api/people', body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
  let r = await run(), j = await r.json().catch(() => ({}));
  if (j.code === 'LOGIN' && typeof abConfirm === 'function' && await abConfirm()) { r = await run(); j = await r.json().catch(() => ({})); }
  if (!j.success) throw Object.assign(new Error(j.message || 'Daftar belum bisa dimuat.'), { code: j.code });
  return j;
}
function pplApply(j) {
  Object.assign(window.__ppl, { list: j.people || [], manage: !!j.manage, at: Date.now(), error: '' });
}
async function pplLoad(force) {
  const s = window.__ppl;
  if (!APP_STATE.currentUser?.isLoggedIn || s.loading || (!force && s.at && Date.now() - s.at < 120000)) return;
  s.loading = true;
  try {
    pplApply(await pplCall());
    if (APP_STATE.activeTab === 'rundown' && !(typeof isAppModalOpen === 'function' && isAppModalOpen())) renderCurrentView();
    if (typeof rdPicRefresh === 'function') rdPicRefresh();
    pplRefreshPage();
  } catch (err) { s.error = err.message; pplRefreshPage(); }
  finally { s.loading = false; }
}

// ----- Direktori: halaman tersendiri di tab RP TEAM (bagian "Pembicara & Tim Tambahan") -----
function openPeopleDirectory(role) {
  if (typeof toggleMobileDrawer === 'function' && !document.getElementById('mobileDrawer')?.classList.contains('hidden')) toggleMobileDrawer();
  if (typeof isAppModalOpen === 'function' && isAppModalOpen()) closeModal();
  window.__ppl.filter = role || window.__ppl.filter || 'all';
  setTeamSection('people');
}
function pplRefreshPage() {
  if (document.getElementById('pplDir')) pplRenderDir();
  const n = document.getElementById('pplTabCount');
  if (n && window.__ppl.at) n.textContent = window.__ppl.list.length;
}
// Isi halaman direktori (dipanggil oleh renderTeamTab)
function pplDirPageHtml() {
  setTimeout(() => pplLoad(), 0);
  return `<div class="space-y-3 text-sm">
    <p class="text-xs sm:text-sm opacity-75">Daftar orang di luar RP TEAM untuk rundown dan briefing. ${pplCanManage() ? 'Anda dapat menambah dan mengubah data.' : 'Dikelola oleh RPM dan Service Coordinator.'}</p>
    <div id="pplDir" class="space-y-3">${pplDirInnerHtml()}</div></div>`;
}
function pplRenderDir() {
  const box = document.getElementById('pplDir');
  if (box) box.innerHTML = pplDirInnerHtml();
}
function pplDirInnerHtml() {
  const s = window.__ppl, q = pplNorm(s.q);
  if (!APP_STATE.currentUser?.isLoggedIn) return '<p class="apple-card p-6 text-center text-xs opacity-75">Masuk dengan Google untuk melihat daftar pembicara dan tim tambahan.</p>';
  const tabs = [['all', 'Semua', s.list.length], ...Object.entries(PPL_ROLES).map(([k, v]) => [k, v, pplOf(k).length])];
  const rows = s.list.filter(p => (s.filter === 'all' || p.roles.includes(s.filter)) && (!q || pplNorm([pplLabel(p), p.church, p.city, p.position, p.topics].join(' ')).includes(q)));
  return `
    <div class="flex flex-wrap items-center gap-2">
      <div class="flex gap-1.5 overflow-x-auto no-scrollbar" role="group" aria-label="Saring peran">${tabs.map(([k, v, n]) => `<button onclick="window.__ppl.filter='${k}';pplRenderDir()" aria-pressed="${s.filter === k}" class="shrink-0 px-3 py-1.5 rounded-full text-xs font-bold ${s.filter === k ? 'bg-rpGold text-[#090C11]' : 'bg-white/10 hover:bg-white/20'}">${v} <span class="opacity-70">${n}</span></button>`).join('')}</div>
      ${pplCanManage() ? `<button onclick="openPersonForm('')" class="gold-pill-btn ml-auto px-4 py-2 rounded-full text-xs font-bold">+ Tambah</button>` : ''}
    </div>
    <input value="${escapeHtml(s.q)}" oninput="window.__ppl.q=this.value;clearTimeout(window.__pplT);window.__pplT=setTimeout(()=>{pplRenderDir();const i=document.querySelector('#pplDir input');if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length)}},250)" placeholder="🔍 Cari nama, gereja, kota, topik…" aria-label="Cari" class="${PPL_INPUT}" />
    ${s.loading && !s.at ? '<p class="opacity-70 py-4">Memuat daftar…</p>' : s.error && !s.at ? `<p class="p-3 rounded-xl bg-rose-500/15 text-rose-200">${escapeHtml(s.error)}</p>` : ''}
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">${rows.map(p => `
      <button onclick="openPersonDetail('${escapeJsArg(p.id)}')" class="apple-card text-left p-4 hover:bg-white/10 flex items-center gap-3">
        ${pplPhoto(p, 'w-14 h-14')}
        <span class="min-w-0 flex-1"><b class="block truncate">${escapeHtml(pplLabel(p))}</b>
          <span class="block text-[11px] opacity-70 truncate">${escapeHtml([p.position, p.church, p.city].filter(Boolean).join(' • ') || '-')}</span>
          <span class="flex flex-wrap gap-1 mt-1">${pplStatusChip(p)}${p.roles.map(r => `<span class="px-2 py-0.5 rounded-full bg-white/10 text-[10px] font-semibold">${PPL_ROLES[r]}</span>`).join('')}</span></span>
      </button>`).join('') || (s.at ? '<p class="opacity-70 py-4">Belum ada data.</p>' : '')}</div>`;
}

// Riwayat dari rundown yang sudah dimuat: berkhotbah, membuka, menutup, ikut tim
function pplHistory(p) {
  const out = [];
  const label = pplNorm(pplLabel(p)), name = pplNorm(p.name);
  const is = (id, text) => id === p.id || (!id && text && [label, name].includes(pplNorm(text)));
  Object.entries(APP_STATE.rundowns || {}).forEach(([schId, rd]) => {
    const sch = (APP_STATE.schedules || []).find(s => s.id === schId);
    if (!sch || !rd) return;
    const roles = [];
    if (is(rd.preacherId, rd.preacher)) roles.push(`Berkhotbah${rd.sermonTopic ? `: ${rd.sermonTopic}` : ''}`);
    if (is(rd.openingId, rd.opening)) roles.push('Membuka ibadah');
    if (is(rd.closingId, rd.closing)) roles.push('Menutup ibadah');
    if ((rd.extraCrewIds || []).includes(p.id)) roles.push('Tim tambahan');
    if (roles.length) out.push({ date: sch.date || '', label: `${sch.dateLabel} • ${getBranchShortName(sch.branchId)}${sch.time ? ` (${sch.time})` : ''}`, roles });
  });
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

function openPersonDetail(id) {
  const p = pplFind(id);
  if (!p) return;
  const hist = pplHistory(p), c = p.contact || {};
  const row = (k, v) => v ? `<div><span class="opacity-60 block text-xs">${k}</span><span class="whitespace-pre-wrap">${escapeHtml(v)}</span></div>` : '';
  const wa = typeof normalizeWaNumber === 'function' ? normalizeWaNumber(c.wa) : '';
  openModal(pplLabel(p), `<div class="space-y-4 text-sm">
    <div class="flex items-center gap-4">${pplPhoto(p, 'w-20 h-20')}<div class="min-w-0"><div class="flex flex-wrap gap-1.5 mb-1">${pplStatusChip(p)}${p.roles.map(r => `<span class="px-2 py-0.5 rounded-full bg-white/10 text-[10px] font-semibold">${PPL_ROLES[r]}</span>`).join('')}</div>
      <div class="font-bold">${escapeHtml(p.position || '')}</div><div class="opacity-75">${escapeHtml([p.church, p.city].filter(Boolean).join(', '))}</div></div></div>
    ${p.bio ? `<p class="opacity-90 whitespace-pre-wrap leading-relaxed">${escapeHtml(p.bio)}</p>` : ''}
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 apple-card-soft p-4">
      ${row('Topik yang biasa dibawakan', p.topics)}${row('Bahasa', p.languages)}
      ${row('Catatan teknis', p.techNotes)}
      ${pplCanManage() || window.__ppl.manage ? `${row('WhatsApp', c.wa)}${row('Email', c.email)}${row('Instagram', c.ig)}` : ''}
    </div>
    ${wa && window.__ppl.manage ? `<a href="https://wa.me/${wa}" target="_blank" rel="noopener" class="inline-flex px-4 py-2 rounded-full wa-green-btn text-xs font-bold">💬 Chat WhatsApp</a>` : ''}
    <div><h4 class="font-bold mb-2">Riwayat pelayanan di MDC</h4>${hist.length ? `<ul class="space-y-1.5">${hist.map(h => `<li class="p-2.5 rounded-xl bg-white/[0.05]"><b>${escapeHtml(h.label)}</b><span class="block text-xs opacity-75">${escapeHtml(h.roles.join(' • '))}</span></li>`).join('')}</ul>` : '<p class="text-xs opacity-70">Belum tercatat di rundown yang sudah dimuat.</p>'}</div>
    <div class="flex flex-wrap justify-end gap-2 pt-3 border-t border-white/10">
      <button onclick="closeModal()" class="px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold">Tutup</button>
      ${window.__ppl.manage ? `<button onclick="pplDelete('${escapeJsArg(p.id)}')" class="px-4 py-2 rounded-full bg-rose-500/20 text-rose-300 text-xs font-bold">Hapus</button><button onclick="openPersonForm('${escapeJsArg(p.id)}')" class="gold-pill-btn px-5 py-2 rounded-full text-xs font-bold">Edit</button>` : ''}
    </div></div>`);
}

function openPersonForm(id) {
  if (!pplCanManage()) return showToast('Hanya RPM dan Service Coordinator yang dapat mengubah daftar ini.');
  const p = pplFind(id) || { roles: [window.__ppl.filter !== 'all' ? window.__ppl.filter : 'speaker'], status: 'external', contact: {} };
  const c = p.contact || {};
  const f = (key, label, val, extra = '') => `<label class="block"><span class="block text-xs font-semibold mb-1">${label}</span><input id="ppl_${key}" value="${escapeHtml(val || '')}" ${extra} class="${PPL_INPUT}" /></label>`;
  const ta = (key, label, val, ph) => `<label class="block"><span class="block text-xs font-semibold mb-1">${label}</span><textarea id="ppl_${key}" rows="3" placeholder="${ph}" class="${PPL_INPUT}">${escapeHtml(val || '')}</textarea></label>`;
  openModal(id ? `Edit: ${pplLabel(p)}` : 'Tambah orang', `<div class="space-y-4 text-sm max-h-[78vh] overflow-y-auto pr-1">
    <fieldset><legend class="text-xs font-semibold mb-1.5">Peran (boleh lebih dari satu)</legend><div class="flex flex-wrap gap-2">${Object.entries(PPL_ROLES).map(([k, v]) => `<label class="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/[0.06] border border-white/10 text-xs cursor-pointer"><input type="checkbox" name="pplRole" value="${k}" ${p.roles.includes(k) ? 'checked' : ''} class="accent-amber-400" />${v}</label>`).join('')}</div>
      <p class="text-[11px] opacity-65 mt-1">Hamba Tuhan bertugas = fulltimer yang membuka / menutup ibadah. Tim tambahan = tim di luar member untuk rundown.</p></fieldset>
    <div class="flex items-center gap-3">${pplPhoto(p, 'w-16 h-16')}<div class="space-y-1.5"><input id="ppl_file" type="file" accept="image/*" class="hidden" onchange="pplUploadPhoto(this)" /><button type="button" onclick="document.getElementById('ppl_file').click()" class="px-4 py-2 rounded-full bg-rpGold/20 text-rpGold text-xs font-bold">Upload foto</button><p id="ppl_photoStatus" class="text-[11px] opacity-70"></p><input id="ppl_photo" type="hidden" value="${escapeHtml(p.photo || '')}" /></div></div>
    <section class="space-y-3"><h4 class="font-bold">Identitas</h4>
      <div class="grid grid-cols-[7rem_1fr] gap-2">${f('title', 'Sebutan', p.title, 'list="pplTitles" maxlength="20" placeholder="Pdt."')}${f('name', 'Nama', p.name, 'maxlength="80" required')}</div>
      <datalist id="pplTitles">${PPL_TITLES.map(t => `<option value="${t}">`).join('')}</datalist></section>
    <section class="space-y-3"><h4 class="font-bold">Asal & status</h4>
      <div class="flex flex-wrap gap-2">${[['internal', 'Internal MDC'], ['external', 'Eksternal']].map(([k, v]) => `<label class="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/[0.06] border border-white/10 text-xs cursor-pointer"><input type="radio" name="pplStatus" value="${k}" ${p.status === k ? 'checked' : ''} class="accent-amber-400" />${v}</label>`).join('')}</div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">${f('church', 'Gereja / lembaga', p.church, 'maxlength="100"')}${f('city', 'Kota', p.city, 'maxlength="60"')}</div>
      ${f('position', 'Jabatan / pelayanan', p.position, 'maxlength="100" placeholder="Contoh: Gembala Sidang, Fulltimer Youth, Sound vendor"')}</section>
    <section class="space-y-3"><h4 class="font-bold">Pelayanan</h4>
      ${ta('bio', 'Bio singkat', p.bio, 'Latar belakang singkat')}
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">${f('topics', 'Topik yang biasa dibawakan', p.topics, 'maxlength="200"')}${f('languages', 'Bahasa', p.languages, 'maxlength="80" placeholder="Indonesia, English"')}</div>
      ${ta('techNotes', 'Catatan teknis', p.techNotes, 'Contoh: mic headset, butuh slide, durasi 35 menit, minta air putih')}</section>
    <section class="space-y-3"><h4 class="font-bold">Kontak <span class="text-xs font-normal opacity-65">(hanya terlihat RPM & Service Coordinator)</span></h4>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">${f('wa', 'WhatsApp', c.wa, 'inputmode="tel" maxlength="25" placeholder="08123456789"')}${f('email', 'Email', c.email, 'type="email" maxlength="100"')}${f('ig', 'Instagram', c.ig, 'maxlength="60" placeholder="@username"')}</div></section>
    <p id="ppl_err" class="hidden p-3 rounded-xl bg-rose-500/20 text-sm font-semibold" role="alert"></p>
    <div class="flex justify-end gap-2 pt-3 border-t border-white/10"><button onclick="${id ? `openPersonDetail('${escapeJsArg(id)}')` : 'closeModal()'}" class="px-4 py-2 rounded-full bg-white/10 text-xs font-semibold">Batal</button><button id="ppl_save" onclick="pplSave('${escapeJsArg(id || '')}')" class="gold-pill-btn px-5 py-2 rounded-full text-xs font-bold">Simpan</button></div>
  </div>`);
}
async function pplUploadPhoto(input) {
  const file = input.files?.[0], st = document.getElementById('ppl_photoStatus');
  if (!file) return;
  st.textContent = 'Mengunggah foto…';
  try {
    const { url, isCloudUrl } = await compressAndUploadMediaFile(file, 'people', { maxWidth: 480, maxHeight: 480, quality: 0.82 });
    if (!isCloudUrl) throw new Error('Foto belum bisa diunggah. Coba lagi.');
    document.getElementById('ppl_photo').value = url;
    input.closest('.flex').querySelector('img').src = url;
    st.textContent = 'Foto siap.';
  } catch (err) { st.textContent = err.message || 'Foto belum bisa diunggah.'; }
}
async function pplSave(id) {
  const v = k => document.getElementById('ppl_' + k)?.value.trim() || '';
  const person = {
    id: id || undefined, roles: [...document.querySelectorAll('input[name="pplRole"]:checked')].map(i => i.value),
    title: v('title'), name: v('name'), photo: v('photo'), status: document.querySelector('input[name="pplStatus"]:checked')?.value || 'external',
    church: v('church'), city: v('city'), position: v('position'), bio: v('bio'), topics: v('topics'), languages: v('languages'), techNotes: v('techNotes'),
    contact: { wa: v('wa'), email: v('email'), ig: v('ig') }
  };
  const err = document.getElementById('ppl_err'), btn = document.getElementById('ppl_save');
  const fail = m => { err.textContent = m; err.classList.remove('hidden'); };
  if (!person.name) return fail('Nama wajib diisi.');
  if (!person.roles.length) return fail('Pilih minimal satu peran.');
  btn.disabled = true; btn.textContent = 'Menyimpan…';
  try {
    pplApply(await pplCall({ op: 'save', person }));
    const saved = window.__ppl.list.find(p => (id ? p.id === id : p.name === person.name && p.updatedAt)) || null;
    showToast('Data tersimpan.');
    pplRefreshPage();
    if (saved) openPersonDetail(saved.id); else closeModal();
    if (APP_STATE.activeTab === 'rundown') renderCurrentView();
  } catch (e) { fail(e.message); btn.disabled = false; btn.textContent = 'Simpan'; }
}
function pplDelete(id) {
  const p = pplFind(id);
  if (!p) return;
  openConfirmActionModal('Hapus dari daftar', `<strong data-no-i18n>${escapeHtml(pplLabel(p))}</strong><br>Hapus dari daftar? Riwayat di rundown tetap tersimpan sebagai nama.`, async () => {
    try { pplApply(await pplCall({ op: 'delete', id })); showToast('Dihapus dari daftar.'); closeModal(); pplRefreshPage(); }
    catch (e) { showToast(e.message); }
  }, 'Ya, hapus', () => openPersonDetail(id));
}

// ----- Service Rundown -----
function rdPeopleFieldsHtml(rd) {
  pplLoad();
  const opts = role => pplOf(role).map(p => `<option value="${escapeHtml(pplLabel(p))}">${escapeHtml([p.church, p.status === 'internal' ? 'Internal MDC' : 'Eksternal'].filter(Boolean).join(' • '))}</option>`).join('');
  const crew = pplOf('crew'), picked = new Set(rd.extraCrewIds || []);
  const cls = 'w-full px-3.5 py-2 rounded-xl bg-black/25 border border-white/15';
  return `
    <datalist id="rdSpeakerList">${opts('speaker')}</datalist><datalist id="rdPastorList">${opts('pastor')}</datalist>
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <div><label class="block text-xs font-semibold mb-1">Membuka ibadah (Hamba Tuhan / fulltimer)</label><input id="rdOpening" list="rdPastorList" value="${escapeHtml(rd.opening || '')}" placeholder="Pilih atau ketik nama" class="${cls}" /></div>
      <div><label class="block text-xs font-semibold mb-1">Menutup ibadah (Hamba Tuhan / fulltimer)</label><input id="rdClosing" list="rdPastorList" value="${escapeHtml(rd.closing || '')}" placeholder="Pilih atau ketik nama" class="${cls}" /></div>
    </div>
    <div><span class="block text-xs font-semibold mb-1">Tim tambahan (di luar member)</span>${crew.length ? `<div class="flex flex-wrap gap-1.5">${crew.map(p => `<label class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/10 text-xs cursor-pointer"><input type="checkbox" name="rdExtraCrew" value="${escapeHtml(p.id)}" ${picked.has(p.id) ? 'checked' : ''} class="accent-amber-400" />${escapeHtml(p.name)}${p.position ? ` <span class="opacity-60">(${escapeHtml(p.position)})</span>` : ''}</label>`).join('')}</div>` : '<p class="text-[11px] opacity-65">Belum ada tim tambahan.</p>'}
      <button type="button" onclick="closeModal();openPeopleDirectory('crew')" class="mt-1.5 text-[11px] font-bold text-rpGold hover:underline">Kelola daftar pembicara & tim →</button></div>`;
}
function rdReadPeopleFields(rd) {
  const v = id => document.getElementById(id)?.value.trim() || '';
  rd.preacherId = pplByLabel(rd.preacher, 'speaker')?.id || pplByLabel(rd.preacher)?.id || '';
  rd.opening = v('rdOpening'); rd.openingId = pplByLabel(rd.opening)?.id || '';
  rd.closing = v('rdClosing'); rd.closingId = pplByLabel(rd.closing)?.id || '';
  rd.extraCrewIds = [...document.querySelectorAll('input[name="rdExtraCrew"]:checked')].map(i => i.value);
}
function rdPeopleHeaderHtml(rd) {
  pplLoad();
  const sp = pplFind(rd.preacherId) || pplByLabel(rd.preacher, 'speaker');
  const name = id => pplFind(id)?.name;
  const extra = (rd.extraCrewIds || []).map(id => pplFind(id)).filter(Boolean);
  const duty = [rd.opening && `Membuka: <b>${escapeHtml(rd.opening)}</b>`, rd.closing && `Menutup: <b>${escapeHtml(rd.closing)}</b>`].filter(Boolean);
  if (!sp && !duty.length && !extra.length) return '';
  return `<div class="flex flex-col md:flex-row gap-2.5">
    ${sp ? `<button onclick="openPersonDetail('${escapeJsArg(sp.id)}')" class="flex-1 min-w-0 text-left p-3 rounded-2xl bg-white/[0.05] border border-white/10 hover:border-rpGold/40 flex items-center gap-3">
      ${pplPhoto(sp, 'w-14 h-14')}<span class="min-w-0"><span class="text-[10px] uppercase tracking-wider opacity-60">Pembicara</span><b class="block truncate">${escapeHtml(pplLabel(sp))}</b>
      <span class="block text-[11px] opacity-75 truncate">${escapeHtml([sp.position, sp.church, sp.city].filter(Boolean).join(' • '))}</span>
      <span class="flex flex-wrap gap-1 mt-1">${pplStatusChip(sp)}${sp.techNotes ? `<span class="px-2 py-0.5 rounded-full bg-white/10 text-[10px]">🎛 ${escapeHtml(sp.techNotes.slice(0, 60))}${sp.techNotes.length > 60 ? '…' : ''}</span>` : ''}</span></span></button>` : ''}
    ${duty.length || extra.length ? `<div class="flex-1 min-w-0 p-3 rounded-2xl bg-white/[0.05] border border-white/10 text-xs space-y-1.5">
      ${duty.length ? `<div class="flex flex-wrap gap-x-4 gap-y-1">${duty.join('')}</div>` : ''}
      ${extra.length ? `<div><span class="opacity-60">Tim tambahan:</span> ${extra.map(p => `<span class="inline-block px-2 py-0.5 rounded-full bg-white/10 mr-1 mt-1">${escapeHtml(p.name)}${p.position ? ` • ${escapeHtml(p.position)}` : ''}</span>`).join('')}</div>` : ''}
    </div>` : ''}
  </div>`;
}
function rdPeopleBriefingLines(rd) {
  if (!rd) return '';
  const sp = pplFind(rd.preacherId) || pplByLabel(rd.preacher, 'speaker');
  const extra = (rd.extraCrewIds || []).map(id => pplFind(id)).filter(Boolean);
  let t = '';
  if (sp) {
    t += `🎤 *Pembicara:* ${pplLabel(sp)}${sp.church ? ` (${sp.church}${sp.city ? ', ' + sp.city : ''})` : ''}\n`;
    if (sp.techNotes) t += `   🎛️ Catatan teknis: ${sp.techNotes.replace(/\n+/g, '; ')}\n`;
  }
  if (rd.opening) t += `🙏 *Membuka ibadah:* ${rd.opening}\n`;
  if (rd.closing) t += `🙏 *Menutup ibadah:* ${rd.closing}\n`;
  if (extra.length) t += `👥 *Tim tambahan:* ${extra.map(p => p.name + (p.position ? ` (${p.position})` : '')).join(', ')}\n`;
  return t;
}
