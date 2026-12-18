// Tab ABSENSI: kehadiran ibadah (pelayanan atau beribadah) dan kelompok cell (Contact).
// Datanya dari /api/absensi, hanya ada di memori browser, dan terpisah dari sinkronisasi utama.
const AB_MODE = { ibadah: 'Beribadah', tugas: 'Pelayanan' };
const AB_DAYS = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
const AB_BTN = 'px-4 py-2.5 rounded-full text-xs font-bold';
const AB_INPUT = 'w-full px-3.5 py-2.5 rounded-xl bg-black/25 border border-white/15';

function abReset() { window.__ab = null; }
function abState() {
  const email = (APP_STATE.currentUser?.email || '').toLowerCase();
  if (!window.__ab || window.__ab.email !== email) window.__ab = { email, months: {}, contacts: [], memberContacts: {}, error: null, mk: isoDate(new Date()).slice(0, 7), who: '' };
  return window.__ab;
}

function abApply(st, j) {
  Object.assign(st, { contacts: j.contacts, memberContacts: j.memberContacts, error: null });
  st.months[j.month] = { entries: j.entries, at: Date.now() };
}
async function abCall(url, options) {
  let r, j;
  try { r = await fetch(url, options); j = await r.json(); } catch { throw Object.assign(new Error('Koneksi terputus. Coba lagi.'), { code: 'NET' }); }
  if (!j?.success) throw Object.assign(new Error(j?.message || 'Absensi sedang tidak bisa dibuka. Coba lagi.'), { code: j?.code || 'SERVER' });
  return j;
}

// Memuat satu bulan; dipanggil dari tampilan, jadi tidak mengulang selama masih baru
function abLoad(mk, then) {
  const st = abState(), cur = st.months[mk];
  if (!APP_STATE.currentUser?.isLoggedIn || st.loading === mk || (cur && Date.now() - cur.at < 60000) || (st.error && Date.now() - st.error.at < 60000)) return;
  st.loading = mk;
  setTimeout(async () => {
    const before = JSON.stringify([cur?.entries, st.contacts, st.memberContacts]);
    try {
      const j = await abCall(`/api/absensi?month=${mk}`);
      if (j.email !== st.email) throw Object.assign(new Error('Masuk dengan Google dulu untuk membuka absensi.'), { code: 'LOGIN' });
      abApply(st, j);
    } catch (err) { st.error = { code: err.code, message: err.message, at: Date.now() }; }
    st.loading = '';
    if (window.__ab !== st) return;
    if (then) then();
    else if (['absensi', 'performance'].includes(APP_STATE.activeTab) && (st.error || before !== JSON.stringify([st.months[mk]?.entries, st.contacts, st.memberContacts]))) renderCurrentView();
  }, 0);
}
function abRetry() { abState().error = null; renderCurrentView(); }

async function abSend(body, done, btn) {
  const st = abState();
  if (btn) btn.disabled = true;
  try {
    abApply(st, await abCall('/api/absensi', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ month: st.mk, ...body }) }));
    closeModal();
    renderCurrentView();
    showToast(done);
    return true;
  } catch (err) {
    if (btn) btn.disabled = false;
    const box = document.getElementById('abError');
    if (box) { box.textContent = err.message; box.classList.remove('hidden'); } else showToast(err.message);
    return false;
  }
}
const abErrorBox = '<p id="abError" role="alert" class="hidden p-3 rounded-xl bg-rose-500/20 text-sm font-semibold"></p>';

// ----- Perhitungan -----
const abTimes = s => { const t = String(s.time || '').match(/\d{1,2}[.:]\d{2}/g); return t ? t.map(x => x.replace(':', '.')) : ['']; };
const abSlotKey = s => `${s.b}|${s.t}|${s.p || ''}`;
const abSlotName = s => `${s.b === 'lain' ? s.p : getBranchShortName(s.b)}${s.t ? ` ${s.t}` : ''}`;

// Ibadah per tanggal yang sudah berjalan, beserta siapa yang bertugas
function abDates(mk) {
  const today = isoDate(new Date()), map = new Map();
  (APP_STATE.schedules || []).filter(s => getScheduleMonthKey(s) === mk && s.date <= today).forEach(s => {
    if (!map.has(s.date)) map.set(s.date, { date: s.date, main: false, list: [] });
    const d = map.get(s.date), prayer = pfIsPrayer(s);
    if (!prayer) d.main = true;
    d.list.push({ s, prayer, people: new Map(pfPeople(s).map(p => [p.key, p.positions])), slots: abTimes(s).map(t => ({ b: s.branchId, t })) });
  });
  return [...map.values()].sort((a, b) => b.date.localeCompare(a.date)).map(d => ({ ...d, list: d.list.sort((a, b) => String(a.s.time).localeCompare(String(b.s.time)) || String(a.s.branchId).localeCompare(String(b.s.branchId))) }));
}

// Isian anggota digabung dengan catatan ketua tim; catatan ketua tim yang menentukan untuk jadwal tugasnya
function abDay(d, memberId, entry) {
  const rec = entry?.ibadah?.[d.date], slots = new Map((rec?.slots || []).map(s => [abSlotKey(s), s]));
  let filled = !!rec;
  d.list.forEach(x => {
    const st = x.people.has(memberId) && x.s.attendance?.[memberId];
    if (!PF_STATUS[st]) return;
    filled = true;
    x.slots.forEach(s => { if (st === 'absen') slots.delete(abSlotKey(s)); else slots.set(abSlotKey(s), { ...s, m: 'tugas' }); });
  });
  const prayerKeys = new Set(d.list.filter(x => x.prayer).flatMap(x => x.slots.map(abSlotKey)));
  const list = [...slots.values()].map(s => ({ ...s, prayer: prayerKeys.has(abSlotKey(s)) }));
  return { date: d.date, main: d.main, filled, slots: list, present: list.some(s => !s.prayer) };
}

function abPerson(memberId, mk, dates = abDates(mk)) {
  const entry = abState().months[mk]?.entries[memberId];
  const days = dates.map(d => abDay(d, memberId, entry)), main = days.filter(d => d.main), slots = days.flatMap(d => d.slots);
  const contact = Object.entries(entry?.contact || {}).map(([date, r]) => ({ date, ...r })).sort((a, b) => b.date.localeCompare(a.date));
  return {
    days, contact, total: main.length, present: main.filter(d => d.present).length, unfilled: main.filter(d => !d.filled).length,
    tugas: slots.filter(s => !s.prayer && s.m === 'tugas').length, ibadah: slots.filter(s => !s.prayer && s.m !== 'tugas').length, doa: slots.filter(s => s.prayer).length,
    contactHadir: contact.filter(r => r.status === 'hadir').length
  };
}

function abContact(id) {
  const { contacts } = abState();
  let c = contacts.find(x => x.id === id);
  for (let i = 0; c?.mergedInto && i < 20; i++) c = contacts.find(x => x.id === c.mergedInto);
  return c && !c.mergedInto ? c : null;
}
const abContactOf = memberId => { const c = abContact(abState().memberContacts[memberId]); return c && !c.removed ? c : null; };
const abContactList = () => abState().contacts.filter(c => !c.removed && !c.mergedInto).sort((a, b) => a.name.localeCompare(b.name));
const abContactInfo = c => `Ketua ${c.leader}, ${c.day}${c.time ? ` ${c.time.replace(':', '.')}` : ''}, ${c.location}`;
const abIsGroup = m => /^tim\s/i.test(m.nickname || '');

// Siapa saja yang boleh diisi: diri sendiri, anggota tim yang dipimpin, atau semua untuk RPM
function abPeople(positions) {
  const pos = positions || (isRPM() ? null : pfLeadTeams().flatMap(t => t.pos));
  return (APP_STATE.teamMembers || []).filter(m => !abIsGroup(m) && (!pos || (m.positions || []).some(p => pos.includes(p)))).sort((a, b) => String(a.nickname).localeCompare(String(b.nickname)));
}
function abWho() {
  const st = abState(), me = pfMe(), ids = new Set([...(me ? [me.id] : []), ...abPeople().map(m => m.id)]);
  if (!ids.has(st.who)) st.who = me?.id || [...ids][0] || '';
  return (APP_STATE.teamMembers || []).find(m => m.id === st.who) || null;
}
function abGo(patch) { Object.assign(abState(), patch); const y = window.scrollY; renderCurrentView(); window.scrollTo(0, y); }

// ----- Tampilan -----
const abSlotsText = day => day.slots.map(s => `${escapeHtml(abSlotName(s))}, ${AB_MODE[s.m].toLowerCase()}`).join('<br>');
function abDayHtml(day, action) {
  const status = day.slots.length ? abSlotsText(day) : day.filled ? 'Tidak hadir' : 'Belum diisi';
  return `<li><span><b>${pfDate(day.date)}</b><small>${status}</small></span>${action ? `<button onclick="abOpenIbadah('${day.date}')" aria-label="${day.filled ? 'Ubah' : 'Isi'} kehadiran ${pfDate(day.date)}" class="px-3.5 py-2 rounded-full text-xs font-bold shrink-0 ${day.filled || !day.main ? 'bg-white/10 hover:bg-white/20' : 'bg-rpGold text-[#090C11]'}">${day.filled ? 'Ubah' : 'Isi'}</button>` : ''}</li>`;
}
function abContactRowHtml(r, action) {
  return `<li><span><b>${pfDate(r.date)}</b><small>${r.status === 'hadir' ? 'Hadir' : 'Tidak hadir'}, ${escapeHtml(abContact(r.c)?.name || 'Contact')}${r.note ? `<br>${escapeHtml(r.note)}` : ''}</small></span>${action ? `<button onclick="abOpenContactForm('${r.date}')" aria-label="Ubah kehadiran Contact ${pfDate(r.date)}" class="px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold shrink-0">Ubah</button>` : ''}</li>`;
}

// Kartu bila data belum bisa ditampilkan; kosong bila sudah siap
function abGateHtml(mk) {
  const st = abState();
  if (!APP_STATE.currentUser?.isLoggedIn) return `<section class="apple-card p-6 text-center space-y-3"><h3 class="text-lg font-bold">Absensi</h3><p class="text-sm opacity-80">Masuk dengan Google untuk mengisi kehadiran Anda.</p><button onclick="triggerGoogleOAuthLogin()" class="gold-pill-btn ${AB_BTN}">Masuk dengan Google</button></section>`;
  abLoad(mk);
  if (st.months[mk]) return '';
  if (!st.error) return '<section class="apple-card p-6 text-center text-sm" role="status">Memuat absensi…</section>';
  const login = st.error.code === 'LOGIN';
  return `<section class="apple-card p-6 text-center space-y-3" role="alert"><h3 class="text-lg font-bold">${login ? 'Masuk ulang sekali untuk absensi' : 'Absensi belum bisa dibuka'}</h3><p class="text-sm opacity-80">${login ? 'Data kehadiran hanya dibuka untuk akun Google yang sudah diverifikasi.' : escapeHtml(st.error.message)}</p><button onclick="${login ? 'triggerGoogleOAuthLogin()' : 'abRetry()'}" class="gold-pill-btn ${AB_BTN}">${login ? 'Masuk dengan Google' : 'Coba lagi'}</button></section>`;
}

function abMonthNav(mk) {
  const b = (d, aria, path) => `<button onclick="abGo({mk:'${shiftMonthKey(mk, d)}'})" aria-label="${aria}" ${d > 0 && mk >= isoDate(new Date()).slice(0, 7) ? 'disabled' : ''} class="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-40 flex items-center justify-center"><svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg></button>`;
  return `<div class="flex items-center gap-2">${b(-1, 'Bulan sebelumnya', 'M15 18l-6-6 6-6')}<span class="text-sm font-bold min-w-[8.5rem] text-center">${formatMonthKeyLabel(mk)}</span>${b(1, 'Bulan berikutnya', 'M9 18l6-6-6-6')}</div>`;
}

function renderAbsensiTab() {
  const st = abState(), mk = st.mk, gate = abGateHtml(mk);
  if (gate) return `<div class="pf space-y-4">${gate}</div>`;
  if (isServiceMonthUnloaded(mk) && !(st.tried = st.tried || {})[mk]) { st.tried[mk] = 1; setTimeout(async () => { await ensureServiceMonthLoaded(mk); if (APP_STATE.activeTab === 'absensi') renderCurrentView(); }, 0); }
  const who = abWho(), me = pfMe();
  if (!who) return '<section class="apple-card p-6 text-center text-sm">Akun Anda belum terhubung ke data RP TEAM. Minta RPM menambahkan email Anda.</section>';
  const r = abPerson(who.id, mk), people = abPeople(), mine = who.id === me?.id, c = abContactOf(who.id);
  const main = r.days.filter(d => d.main), prayer = r.days.filter(d => !d.main);
  const options = [...(me ? [me] : []), ...people.filter(m => m.id !== me?.id)];
  return `<div class="pf space-y-4">
    <section class="apple-card p-4 sm:p-5 space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3"><div><h2 class="text-2xl sm:text-3xl font-extrabold tracking-tight">Absensi</h2><p class="text-sm opacity-75 mt-1">${r.unfilled ? `${r.unfilled} hari ibadah belum diisi` : main.length ? 'Semua hari ibadah sudah diisi' : 'Belum ada ibadah yang berjalan bulan ini'}</p></div>${abMonthNav(mk)}</div>
      ${options.length > 1 ? `<label class="flex flex-wrap items-center gap-2 text-sm"><span class="font-bold">Isi untuk</span><select onchange="abGo({who:this.value})" class="px-3.5 py-2.5 rounded-xl bg-black/25 border border-white/15 max-w-full">${options.map(m => `<option value="${escapeHtml(m.id)}" ${m.id === who.id ? 'selected' : ''}>${escapeHtml(m.nickname || m.fullName)}${m.id === me?.id ? ' (saya)' : ''}</option>`).join('')}</select></label>` : ''}
    </section>
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
      <div class="space-y-4 min-w-0">
        <section class="apple-card p-4 sm:p-5"><h3 class="text-lg font-bold">Ibadah Minggu & hari raya</h3>${main.length ? `<ul class="pf-duties">${main.map(d => abDayHtml(d, true)).join('')}</ul>` : '<p class="text-sm opacity-75 mt-2">Kehadiran bisa diisi mulai hari ibadahnya.</p>'}</section>
        ${prayer.length ? `<section class="apple-card p-4 sm:p-5"><h3 class="text-lg font-bold">Ibadah doa</h3><ul class="pf-duties">${prayer.map(d => abDayHtml(d, true)).join('')}</ul></section>` : ''}
      </div>
      <section class="apple-card p-4 sm:p-5 min-w-0"><div class="flex flex-wrap items-center justify-between gap-2"><h3 class="text-lg font-bold">Contact</h3>${isRPM() ? `<button onclick="abOpenManage()" class="px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold">Kelola daftar Contact</button>` : ''}</div>
        ${c ? `<div class="mt-3 p-3.5 rounded-xl bg-white/[0.06] flex flex-wrap items-center justify-between gap-3"><span class="min-w-0"><b>${escapeHtml(c.name)}</b><small>${escapeHtml(abContactInfo(c))}</small></span><button onclick="abOpenPick('${escapeJsArg(who.id)}')" class="px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold">Ganti</button></div>
          <button onclick="abOpenContactForm()" class="gold-pill-btn ${AB_BTN} mt-3">Catat kehadiran Contact</button>
          ${r.contact.length ? `<ul class="pf-duties">${r.contact.map(x => abContactRowHtml(x, true)).join('')}</ul>` : `<p class="text-sm opacity-75 mt-3">Belum ada catatan Contact di ${formatMonthKeyLabel(mk)}.</p>`}`
        : `<p class="text-sm mt-2">${mine ? 'Anda' : escapeHtml(who.nickname || who.fullName)} belum memilih kelompok Contact.</p><button onclick="abOpenPick('${escapeJsArg(who.id)}')" class="gold-pill-btn ${AB_BTN} mt-3">Pilih Contact</button>`}
      </section>
    </div></div>`;
}

// ----- Isi ibadah -----
function abOpenIbadah(date) {
  const st = abState(), who = abWho(), d = abDates(st.mk).find(x => x.date === date);
  if (!who || !d) return;
  const day = abDay(d, who.id, st.months[st.mk]?.entries[who.id]);
  const picked = new Map(day.slots.map(s => [abSlotKey(s), s.m])), known = new Set(d.list.flatMap(x => x.slots.map(abSlotKey)));
  const other = day.slots.find(s => !known.has(abSlotKey(s)));
  const seen = new Set();
  const rows = d.list.flatMap(x => x.slots.filter(s => !seen.has(abSlotKey(s)) && seen.add(abSlotKey(s))).map(s => ({ s, duty: x.people.get(who.id), locked: PF_STATUS[x.people.has(who.id) && x.s.attendance?.[who.id]] })));
  const radios = (name, value) => `<span class="pf-opts">${[['', 'Tidak'], ...Object.entries(AB_MODE)].map(([k, t]) => `<label><input type="radio" name="${name}" value="${k}" ${value === k ? 'checked' : ''} /><span>${t}</span></label>`).join('')}</span>`;
  openModal(`Kehadiran ${pfDate(date)}`, `<div class="pf space-y-3 text-sm">
    <p class="opacity-80">Pilih ibadah yang ${who.id === pfMe()?.id ? 'Anda hadiri' : `dihadiri ${escapeHtml(who.nickname || who.fullName)}`}.</p>
    <div>${rows.map((x, i) => `<fieldset class="pf-att ab-slot" data-b="${escapeHtml(x.s.b)}" data-t="${escapeHtml(x.s.t)}"><legend class="sr-only">${escapeHtml(abSlotName(x.s))}</legend><span class="min-w-0"><b>${escapeHtml(abSlotName(x.s))}</b>${x.duty ? `<small>Dijadwalkan: ${escapeHtml(x.duty.join(', '))}</small>` : ''}${x.locked ? `<small>Dicatat ketua tim: ${x.locked.toLowerCase()}. Catatan ini yang dipakai.</small>` : ''}</span>${radios(`ab${i}`, picked.get(abSlotKey(x.s)) || (!day.filled && x.duty ? 'tugas' : ''))}</fieldset>`).join('')}
      <fieldset class="pf-att ab-slot" data-b="lain"><legend class="sr-only">Ibadah di tempat lain</legend><label class="min-w-0 flex-1" style="min-width:200px"><b>Di tempat lain</b><input id="abPlace" type="text" maxlength="80" value="${escapeHtml(other?.p || '')}" placeholder="Nama cabang atau gereja" class="${AB_INPUT} mt-1.5" /></label>${radios('abOther', other?.m || '')}</fieldset></div>
    ${abErrorBox}
    <div class="flex flex-wrap justify-end gap-2 pt-3 border-t border-white/10"><button onclick="abSaveIbadah('${date}',true,this)" class="${AB_BTN} bg-white/10 hover:bg-white/20">Tidak hadir di semua ibadah</button><button onclick="abSaveIbadah('${date}',false,this)" class="gold-pill-btn ${AB_BTN}">Simpan</button></div></div>`);
}
function abSaveIbadah(date, none, btn) {
  const slots = none ? [] : [...document.querySelectorAll('.ab-slot')].map(f => ({ b: f.dataset.b, t: f.dataset.t || '', m: f.querySelector(':checked')?.value, ...(f.dataset.b === 'lain' ? { p: document.getElementById('abPlace').value.trim() } : {}) })).filter(s => s.m);
  const other = slots.find(s => s.b === 'lain');
  if (!none && document.getElementById('abPlace').value.trim() && !other) return showToast('Pilih Beribadah atau Pelayanan untuk tempat lain itu.');
  if (other && !other.p) return showToast('Tulis tempat ibadahnya.');
  if (!none && !slots.length) return showToast('Pilih ibadah yang dihadiri, atau klik Tidak hadir di semua ibadah.');
  abSend({ op: 'ibadah', memberId: abWho().id, date, slots }, 'Kehadiran tersimpan.', btn);
}

// ----- Isi Contact -----
function abOpenContactForm(date = '') {
  const st = abState(), who = abWho(), c = abContactOf(who?.id);
  if (!c) return abOpenPick(who?.id);
  const today = isoDate(new Date()), rec = date && st.months[st.mk]?.entries[who.id]?.contact?.[date];
  const [y, m] = st.mk.split('-').map(Number), last = `${st.mk}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
  const max = last < today ? last : today;
  openModal(`Kehadiran Contact ${c.name}`, `<div class="pf space-y-4 text-sm">
    <label class="block"><span class="block font-bold mb-1.5">Tanggal Contact</span><input id="abDate" type="date" value="${date || max}" min="${st.mk}-01" max="${max}" ${date ? 'disabled' : ''} class="${AB_INPUT}" /></label>
    <fieldset><legend class="font-bold mb-1.5">Kehadiran</legend><span class="pf-opts">${[['hadir', 'Hadir'], ['absen', 'Tidak hadir']].map(([k, t]) => `<label><input type="radio" name="abContact" value="${k}" ${rec?.status === k ? 'checked' : ''} /><span>${t}</span></label>`).join('')}</span></fieldset>
    <label class="block"><span class="block font-bold mb-1.5">Catatan (boleh kosong)</span><input id="abNote" type="text" maxlength="200" value="${escapeHtml(rec?.note || '')}" class="${AB_INPUT}" /></label>
    ${abErrorBox}
    <div class="flex flex-wrap justify-end gap-2 pt-3 border-t border-white/10">${rec ? `<button onclick="abSend({op:'contact',memberId:abWho().id,date:'${date}',remove:true},'Catatan Contact dihapus.',this)" class="${AB_BTN} bg-white/10 hover:bg-white/20">Hapus catatan</button>` : ''}<button onclick="abSaveContactForm(this)" class="gold-pill-btn ${AB_BTN}">Simpan</button></div></div>`);
}
function abSaveContactForm(btn) {
  const el = document.getElementById('abDate'), status = document.querySelector('input[name=abContact]:checked')?.value;
  if (!el.value || !el.checkValidity()) return showToast(`Pilih tanggal di ${formatMonthKeyLabel(abState().mk)} yang sudah lewat.`);
  if (!status) return showToast('Pilih hadir atau tidak hadir.');
  abSend({ op: 'contact', memberId: abWho().id, date: el.value, status, note: document.getElementById('abNote').value }, 'Kehadiran Contact tersimpan.', btn);
}

// ----- Daftar Contact -----
function abOpenPick(memberId) {
  const list = abContactList(), cur = abContactOf(memberId), m = (APP_STATE.teamMembers || []).find(x => x.id === memberId);
  if (!m) return;
  const id = escapeJsArg(memberId);
  openModal(`Contact ${m.nickname || m.fullName}`, `<div class="pf space-y-3 text-sm">
    ${list.length ? `<p class="opacity-80">Pilih kelompok Contact dari daftar.</p><div class="space-y-2 max-h-[45vh] overflow-y-auto">${list.map(c => `<button onclick="abSend({op:'joinContact',memberId:'${id}',contactId:'${escapeJsArg(c.id)}'},'Contact tersimpan.',this)" aria-pressed="${c.id === cur?.id}" class="w-full text-left p-3.5 rounded-xl ${c.id === cur?.id ? 'bg-rpGold/20' : 'bg-white/[0.06]'} hover:bg-white/10"><b>${escapeHtml(c.name)}${c.id === cur?.id ? ' (dipilih)' : ''}</b><small>${escapeHtml(abContactInfo(c))}</small></button>`).join('')}</div>` : '<p class="opacity-80">Daftar Contact masih kosong. Tambahkan yang pertama.</p>'}
    ${abErrorBox}
    <div class="flex flex-wrap justify-end gap-2 pt-3 border-t border-white/10">${cur && (cur.mine || isRPM()) ? `<button onclick="abOpenContactEdit('${escapeJsArg(cur.id)}','')" class="${AB_BTN} bg-white/10 hover:bg-white/20">Ubah data Contact ini</button>` : ''}<button onclick="abOpenContactEdit('','${id}')" class="${list.length ? 'bg-white/10 hover:bg-white/20' : 'gold-pill-btn'} ${AB_BTN}">Tambah Contact baru</button></div></div>`);
}
function abOpenContactEdit(id, joinMemberId) {
  const c = id ? abContact(id) || {} : {};
  const input = (key, label, ph, extra = '') => `<label class="block"><span class="block font-bold mb-1.5">${label}</span><input id="abC_${key}" type="text" value="${escapeHtml(c[key] || '')}" placeholder="${ph}" ${extra} class="${AB_INPUT}" /></label>`;
  openModal(id ? 'Ubah data Contact' : 'Tambah Contact baru', `<div class="pf space-y-3 text-sm">
    ${input('name', 'Nama Contact', 'Contoh: Agape', 'maxlength="60"')}${input('leader', 'Ketua Contact', 'Nama ketuanya', 'maxlength="60"')}${input('location', 'Lokasi', 'Alamat atau daerahnya', 'maxlength="160"')}
    <div class="grid grid-cols-2 gap-3"><label class="block"><span class="block font-bold mb-1.5">Hari rutin</span><select id="abC_day" class="${AB_INPUT}"><option value="">Pilih hari</option>${AB_DAYS.map(d => `<option ${c.day === d ? 'selected' : ''}>${d}</option>`).join('')}</select></label>
      <label class="block"><span class="block font-bold mb-1.5">Jam (boleh kosong)</span><input id="abC_time" type="time" value="${escapeHtml(c.time || '')}" class="${AB_INPUT}" /></label></div>
    ${abErrorBox}
    <div class="flex justify-end gap-2 pt-3 border-t border-white/10"><button onclick="closeModal()" class="${AB_BTN} bg-white/10 hover:bg-white/20">Batal</button><button onclick="abSaveContact('${escapeJsArg(id)}','${escapeJsArg(joinMemberId)}',this)" class="gold-pill-btn ${AB_BTN}">Simpan Contact</button></div></div>`);
}
function abSaveContact(id, joinMemberId, btn) {
  const v = Object.fromEntries(['name', 'leader', 'location', 'day', 'time'].map(k => [k, document.getElementById(`abC_${k}`).value.trim()]));
  if (!v.name || !v.leader || !v.location || !v.day) return showToast('Isi nama, ketua, lokasi, dan hari Contact.');
  abSend({ op: 'saveContact', id, ...v, ...(joinMemberId ? { join: true, memberId: joinMemberId } : {}) }, 'Contact tersimpan.', btn);
}
function abOpenManage() {
  if (!isRPM()) return;
  const list = abContactList(), count = id => (APP_STATE.teamMembers || []).filter(m => abContactOf(m.id)?.id === id).length;
  openModal('Kelola daftar Contact', `<div class="pf space-y-3 text-sm"><p class="opacity-80">Kalau ada Contact yang tercatat dua kali, gabungkan. Anggota dan riwayatnya ikut pindah.</p>${abErrorBox}
    <div class="space-y-2">${list.map(c => { const n = count(c.id), id = escapeJsArg(c.id); return `<div class="p-3.5 rounded-xl bg-white/[0.06] space-y-2"><div><b>${escapeHtml(c.name)}</b><small>${escapeHtml(abContactInfo(c))}</small><small>${n} anggota RP</small></div>
      <div class="flex flex-wrap gap-2"><button onclick="abOpenContactEdit('${id}','')" class="px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold">Ubah</button>${n ? '' : `<button onclick="abSend({op:'removeContact',id:'${id}'},'Contact dihapus.',this)" class="px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold">Hapus</button>`}${list.length > 1 ? `<select aria-label="Gabungkan ${escapeHtml(c.name)} ke Contact lain" onchange="abMerge('${id}',this)" class="px-3 py-2 rounded-xl bg-black/25 border border-white/15 text-xs max-w-full"><option value="">Gabungkan ke</option>${list.filter(x => x.id !== c.id).map(x => `<option value="${escapeHtml(x.id)}">${escapeHtml(x.name)}</option>`).join('')}</select>` : ''}</div></div>`; }).join('') || '<p>Daftar Contact masih kosong.</p>'}</div>
    <div class="flex justify-end pt-3 border-t border-white/10"><button onclick="abOpenContactEdit('','')" class="gold-pill-btn ${AB_BTN}">Tambah Contact baru</button></div></div>`);
}
function abMerge(id, el) {
  const into = el.value;
  if (!into) return;
  if (!window.confirm(`Gabungkan "${abContact(id)?.name}" ke "${abContact(into)?.name}"? Ini tidak bisa dibatalkan.`)) { el.value = ''; return; }
  abSend({ op: 'removeContact', id, into }, 'Contact digabungkan.', el);
}

// ----- Bagian di PERFORMANCE dan RP TEAM -----
const abSummary = r => `${r.tugas} pelayanan, ${r.ibadah} beribadah${r.doa ? `, ${r.doa} doa` : ''}`;
function abPersonHtml(memberId, mk) {
  if (!abState().months[mk]) return '';
  const r = abPerson(memberId, mk), c = abContactOf(memberId);
  return `<div class="pf space-y-2"><h4 class="text-base font-bold">Kehadiran di gereja</h4><p>Hadir <b>${r.present} dari ${r.total}</b> hari ibadah: ${abSummary(r)}.${r.unfilled ? ` ${r.unfilled} hari belum diisi.` : ''}</p>
    <ul class="pf-duties">${r.days.filter(d => d.main || d.slots.length).map(d => abDayHtml(d)).join('')}</ul>
    <h4 class="text-base font-bold">Contact</h4><p>${c ? `<b>${escapeHtml(c.name)}</b>. ${escapeHtml(abContactInfo(c))}.` : 'Belum memilih Contact.'}</p>${r.contact.length ? `<ul class="pf-duties">${r.contact.map(x => abContactRowHtml(x)).join('')}</ul>` : '<p class="opacity-75">Belum ada catatan Contact bulan ini.</p>'}</div>`;
}
function abOpenPerson(memberId) {
  const m = (APP_STATE.teamMembers || []).find(x => x.id === memberId), mk = pfView().mk;
  if (m) openModal(`${m.nickname || m.fullName}, ${formatMonthKeyLabel(mk)}`, `<div class="text-sm">${abPersonHtml(memberId, mk)}</div>`);
}

// positions kosong berarti semua tim; memberId untuk tampilan "Saya"
function abPerformanceHtml(mk, positions, memberId) {
  const gate = abGateHtml(mk);
  if (gate) return gate;
  if (memberId) return `<section class="apple-card p-4 sm:p-5 text-sm">${abPersonHtml(memberId, mk)}</section>`;
  const dates = abDates(mk), v = pfView();
  const rows = abPeople(positions).map(m => ({ m, ...abPerson(m.id, mk, dates) })).sort((a, b) => b.present - a.present || b.contactHadir - a.contactHadir || a.unfilled - b.unfilled || String(a.m.nickname).localeCompare(String(b.m.nickname)));
  const total = rows[0]?.total || 0, open = v.allChurch, shown = open ? rows : rows.slice(0, 12);
  const empty = rows.filter(r => r.unfilled).sort((a, b) => b.unfilled - a.unfilled || String(a.m.nickname).localeCompare(String(b.m.nickname)));
  const groups = new Map();
  rows.forEach(r => {
    const c = abContactOf(r.m.id), seen = new Set();
    const add = (x, rec) => { if (!groups.has(x?.id || '')) groups.set(x?.id || '', { c: x, people: new Map() }); const g = groups.get(x?.id || '').people; if (!g.has(r.m.id)) g.set(r.m.id, []); if (rec) g.get(r.m.id).push(rec); };
    r.contact.forEach(x => { const k = abContact(x.c); seen.add(k?.id || ''); add(k, x); });
    if (!seen.has(c?.id || '') && (c || !r.contact.length)) add(c);
  });
  const name = id => { const m = (APP_STATE.teamMembers || []).find(x => x.id === id); return escapeHtml(m?.nickname || m?.fullName || ''); };
  const sorted = [...groups.values()].filter(g => g.c).sort((a, b) => a.c.name.localeCompare(b.c.name)), none = groups.get('');
  const chip = (id, text) => `<button onclick="abOpenPerson('${escapeJsArg(id)}')" class="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-semibold" style="overflow-wrap:anywhere">${text}</button>`;
  return `<section class="apple-card p-4 sm:p-5"><h3 class="text-lg font-bold">Kehadiran di gereja</h3><p class="text-sm opacity-75">${total ? `Dari ${total} hari ibadah yang sudah berjalan, saat pelayanan maupun beribadah.` : 'Belum ada ibadah yang berjalan bulan ini.'}</p>
      ${total ? `<div class="mt-3">${shown.map(r => `<button type="button" onclick="abOpenPerson('${escapeJsArg(r.m.id)}')" class="pf-row" aria-label="${escapeHtml(r.m.nickname || r.m.fullName)}, hadir ${r.present} dari ${total} hari ibadah, lihat rincian">
        <span class="pf-who">${getMemberAvatarHtml(r.m.nickname || r.m.fullName, 'w-8 h-8 text-xs')}<span class="min-w-0"><b>${escapeHtml(r.m.nickname || r.m.fullName)}</b><small>${r.days.some(d => d.filled) ? abSummary(r) : 'Belum ada catatan'}</small></span></span>
        <span class="pf-track" aria-hidden="true"><i style="width:${r.present / total * 100}%"></i></span>
        <span class="pf-num"><b>${r.present} dari ${total}</b><small>Contact ${r.contactHadir}×${r.unfilled ? `, ${r.unfilled} belum diisi` : ''}</small></span></button>`).join('')}</div>${rows.length > 12 ? `<button onclick="pfGo({allChurch:${!open}})" class="mt-3 px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold">${open ? 'Ringkas daftar' : `Tampilkan semua ${rows.length} orang`}</button>` : ''}` : ''}</section>
    ${empty.length ? `<section class="apple-card p-4 sm:p-5"><h3 class="text-lg font-bold">Belum mengisi kehadiran</h3><p class="text-sm opacity-75">${empty.length} orang. Mereka belum tentu tidak hadir.</p><details class="mt-3"><summary class="cursor-pointer text-sm font-bold">Lihat nama</summary><div class="flex flex-wrap gap-1.5 mt-3">${empty.map(r => chip(r.m.id, `${name(r.m.id)}, ${r.unfilled} hari`)).join('')}</div></details></section>` : ''}
    <section class="apple-card p-4 sm:p-5"><h3 class="text-lg font-bold">Daftar hadir Contact</h3>
      ${sorted.map(g => `<div class="mt-4"><b>${escapeHtml(g.c.name)}</b><small>${escapeHtml(abContactInfo(g.c))}</small><ul class="pf-duties">${[...g.people].map(([id, recs]) => `<li><span><b>${name(id)}</b></span><span>${recs.filter(x => x.status === 'hadir').length}× hadir<small>${recs.length ? recs.slice().reverse().map(x => `${Number(x.date.slice(8))}${x.status === 'hadir' ? '' : ' (tidak hadir)'}`).join(', ').replace(/^/, 'Tanggal ') : 'Belum ada catatan'}</small></span></li>`).join('')}</ul></div>`).join('') || '<p class="text-sm opacity-75 mt-2">Belum ada anggota yang memilih Contact.</p>'}
      ${none?.people.size ? `<details class="mt-4"><summary class="cursor-pointer text-sm font-bold">${none.people.size} orang belum memilih Contact</summary><div class="flex flex-wrap gap-1.5 mt-3">${[...none.people.keys()].map(id => chip(id, name(id))).join('')}</div></details>` : ''}</section>`;
}

// Baris Contact di profil RP TEAM
function abMemberContactHtml(memberId) {
  const mk = isoDate(new Date()).slice(0, 7), st = abState();
  if (!st.months[mk]) {
    abLoad(mk, () => { const el = document.getElementById('abMemberContact'); if (el?.dataset.id === memberId) el.innerHTML = abMemberContactHtml(memberId); });
    return `<span class="opacity-60 block">Contact</span><strong>${st.error || !APP_STATE.currentUser?.isLoggedIn ? 'Masuk dengan Google di tab ABSENSI untuk melihat' : 'Memuat…'}</strong>`;
  }
  const c = abContactOf(memberId), can = pfMe()?.id === memberId || abPeople().some(m => m.id === memberId);
  return `<span class="opacity-60 block">Contact</span><strong>${c ? `${escapeHtml(c.name)}</strong><span class="block">${escapeHtml(abContactInfo(c))}</span>` : 'Belum diisi</strong>'}${can ? `<button onclick="abOpenPick('${escapeJsArg(memberId)}')" class="underline mt-1 font-bold">${c ? 'Ganti Contact' : 'Pilih Contact'}</button>` : ''}`;
}
