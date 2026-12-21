// Tab ABSENSI: kehadiran ibadah (pelayanan atau beribadah) dan kelompok cell (Contact).
// Datanya dari /api/absensi, hanya ada di memori browser, dan terpisah dari sinkronisasi utama.
const AB_MODE = { ibadah: 'Beribadah', tugas: 'Pelayanan' };
const AB_DAYS = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
const AB_BTN = 'px-4 py-2.5 rounded-full text-xs font-bold';
const AB_INPUT = 'w-full px-3.5 py-2.5 rounded-xl bg-black/25 border border-white/15';

function abReset() { window.__ab = null; }
function abState() {
  const email = (APP_STATE.currentUser?.email || '').toLowerCase();
  if (!window.__ab || window.__ab.email !== email) window.__ab = { email, months: {}, contacts: [], memberContacts: {}, profiles: {}, contactsReady: false, error: null, mk: isoDate(new Date()).slice(0, 7), date: '', draft: null };
  return window.__ab;
}

function abApply(st, j) {
  Object.assign(st, { contacts: j.contacts, memberContacts: j.memberContacts, profiles: j.profiles || {}, contactsReady: true, error: null });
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
    else if (['absensi', 'performance', 'weekly'].includes(APP_STATE.activeTab) && (st.error || before !== JSON.stringify([st.months[mk]?.entries, st.contacts, st.memberContacts]))) renderCurrentView();
  }, 0);
}
// Konfirmasi akun Google sekali lewat popup, tanpa meninggalkan halaman. Harus dipanggil langsung dari klik.
function abConfirm() {
  const st = abState(), oauth = window.google?.accounts?.oauth2;
  if (!oauth) { showToast('Google belum siap. Coba lagi sebentar.'); return Promise.resolve(false); }
  return new Promise(done => {
    const stop = msg => { if (msg) showToast(msg); done(false); };
    oauth.initTokenClient({
      client_id: GOOGLE_OAUTH_CLIENT_ID, scope: 'openid profile email', hint: st.email, prompt: '',
      error_callback: err => stop(err?.type === 'popup_failed_to_open' ? 'Browser memblokir jendela Google. Izinkan popup untuk aplikasi ini, lalu coba lagi.' : 'Konfirmasi Google dibatalkan.'),
      callback: async t => {
        if (!t?.access_token) return stop('Konfirmasi Google dibatalkan.');
        try {
          const j = await abCall('/api/session', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accessToken: t.access_token }) });
          if (j.email !== st.email) fetch('/api/session', { method: 'DELETE' }).catch(() => {});
          if (j.email !== st.email) return stop(`Pilih akun ${st.email}, sama dengan akun yang sedang masuk.`);
          // Anggota baru mungkin belum sampai ke server; sesi sudah sah, jadi pemanggil yang memuat ulang
          try { abApply(st, await abCall(`/api/absensi?month=${st.mk}`)); } catch (err) { if (err.code !== 'MEMBER') throw err; }
          done(true);
        } catch (err) { stop(err.message); }
      }
    }).requestAccessToken();
  });
}
async function abConfirmAndShow() { if (await abConfirm()) renderCurrentView(); }
function abRetry() { abState().error = null; renderCurrentView(); }

async function abSend(body, done, btn) {
  const st = abState();
  if (btn) btn.disabled = true;
  try {
    abApply(st, await abCall('/api/absensi', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ month: st.mk, as: st.email, ...body }) }));
    if (body.op !== 'hari') closeModal();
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

// Ibadah per tanggal yang sudah berjalan (atau sebulan penuh), beserta siapa yang bertugas
function abDates(mk, all = false) {
  const today = isoDate(new Date()), map = new Map();
  getServiceSchedules().filter(s => getScheduleMonthKey(s) === mk && (all || s.date <= today)).forEach(s => {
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
const abContactInfo = c => `Ketua ${c.leader}${c.leaderPhone ? ` (${c.leaderPhone})` : ''}, ${c.day}${c.time ? ` ${c.time.replace(':', '.')}` : ''}, ${c.location}`;
const abIsGroup = m => /^tim\s/i.test(m.nickname || '');

// Siapa saja yang boleh dilihat: anggota tim yang dipimpin, atau semua untuk RPM
function abPeople(positions) {
  const pos = positions || (isRPM() ? null : pfLeadTeams().flatMap(t => t.pos));
  return (APP_STATE.teamMembers || []).filter(m => !abIsGroup(m) && (!pos || (m.positions || []).some(p => pos.includes(p)))).sort((a, b) => String(a.nickname).localeCompare(String(b.nickname)));
}
function abGo(patch) { Object.assign(abState(), patch); const y = window.scrollY; renderCurrentView(); window.scrollTo(0, y); }

// ----- Tampilan -----
const abSlotsText = day => day.slots.map(s => `${escapeHtml(abSlotName(s))}, ${AB_MODE[s.m].toLowerCase()}`).join('<br>');
function abDayHtml(day, action) {
  const status = day.slots.length ? abSlotsText(day) : day.filled ? 'Tidak hadir' : 'Belum diisi';
  return `<li><span><b>${pfDate(day.date)}</b><small>${status}</small></span>${action ? `<button onclick="abOpenDate('${day.date}')" aria-label="${day.filled ? 'Ubah' : 'Isi'} kehadiran ${pfDate(day.date)}" class="px-3.5 py-2 rounded-full text-xs font-bold shrink-0 ${day.filled || !day.main ? 'bg-white/10 hover:bg-white/20' : 'bg-rpGold text-[#090C11]'}">${day.filled ? 'Ubah' : 'Isi'}</button>` : ''}</li>`;
}
function abContactRowHtml(r, action) {
  return `<li><span><b>${pfDate(r.date)}</b><small>${r.status === 'hadir' ? 'Hadir' : 'Tidak hadir'}, ${escapeHtml(abContact(r.c)?.name || 'Contact')}${r.note ? `<br>${escapeHtml(r.note)}` : ''}</small></span>${action ? `<button onclick="abOpenDate('${r.date}')" aria-label="Ubah kehadiran Contact ${pfDate(r.date)}" class="px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold shrink-0">Ubah</button>` : ''}</li>`;
}

// Baris kecil bila isian belum bisa dimuat; kalender tetap bisa dipakai
function abNoticeHtml() {
  const st = abState();
  if (!st.error) return '';
  const login = st.error.code === 'LOGIN';
  return `<section class="apple-card p-4 flex flex-wrap items-center justify-between gap-3 text-sm" role="status"><p class="min-w-0 flex-1" style="min-width:220px">${login ? 'Konfirmasi akun Google sekali di perangkat ini untuk menampilkan isian Anda.' : escapeHtml(st.error.message)}</p><button onclick="${login ? 'abConfirmAndShow()' : 'abRetry()'}" class="${AB_BTN} bg-white/10 hover:bg-white/20">${login ? `Lanjutkan sebagai ${escapeHtml(APP_STATE.currentUser?.nickname || 'saya')}` : 'Coba lagi'}</button></section>`;
}

// Kartu bila data belum bisa ditampilkan; kosong bila sudah siap
function abGateHtml(mk) {
  const st = abState();
  if (!APP_STATE.currentUser?.isLoggedIn) return `<section class="apple-card p-6 text-center space-y-3"><h3 class="text-lg font-bold">Presence Tracking</h3><p class="text-sm opacity-80">Masuk dengan Google untuk mengisi kehadiran Anda.</p><button onclick="triggerGoogleOAuthLogin()" class="gold-pill-btn ${AB_BTN}">Masuk dengan Google</button></section>`;
  abLoad(mk);
  if (st.months[mk]) return '';
  if (!st.error) return '<section class="apple-card p-6 text-center text-sm" role="status">Memuat absensi…</section>';
  return abNoticeHtml();
}

function abMonthNav(mk) {
  const b = (d, aria, path) => `<button onclick="abGo({mk:'${shiftMonthKey(mk, d)}'})" aria-label="${aria}" ${d > 0 && mk >= isoDate(new Date()).slice(0, 7) ? 'disabled' : ''} class="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-40 flex items-center justify-center"><svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg></button>`;
  return `<div class="flex items-center gap-2">${b(-1, 'Bulan sebelumnya', 'M15 18l-6-6 6-6')}<span class="text-sm font-bold min-w-[8.5rem] text-center">${formatMonthKeyLabel(mk)}</span>${b(1, 'Bulan berikutnya', 'M9 18l6-6-6-6')}</div>`;
}

// Status satu tanggal: label dan kelas warna di kalender
const AB_STATE = { tugas: 'Pelayanan', ibadah: 'Beribadah', absen: 'Tidak hadir', isi: 'Belum diisi', nanti: 'Akan datang' };
function abDayState(d, day, today) {
  if (d.date > today) return 'nanti';
  const own = day.slots.filter(s => !d.main || !s.prayer), list = own.length ? own : day.slots;
  if (list.length) return list.some(s => s.m === 'tugas') ? 'tugas' : 'ibadah';
  return day.filled ? 'absen' : 'isi';
}
// Semua tanggal dalam sebulan yang punya ibadah atau isian saya
function abMyMonth(mk, memberId) {
  const entry = abState().months[mk]?.entries[memberId], today = isoDate(new Date()), map = new Map();
  abDates(mk, true).forEach(d => map.set(d.date, d));
  Object.keys(entry?.ibadah || {}).forEach(date => { if (!map.has(date)) map.set(date, { date, main: false, list: [] }); });
  return new Map([...map].map(([date, d]) => { const day = abDay(d, memberId, entry); return [date, { d, day, state: abDayState(d, day, today), duty: d.list.some(x => x.people.has(memberId)) }]; }));
}

function abCalendarHtml(mk, days, selected, contact) {
  const today = isoDate(new Date()), first = `${mk}-01`, start = addDaysIso(first, -parseIsoDate(first).getDay());
  const last = addDaysIso(`${shiftMonthKey(mk, 1)}-01`, -1), total = Math.ceil((parseIsoDate(first).getDay() + Number(last.slice(8))) / 7) * 7;
  const cells = Array.from({ length: total }, (_, i) => {
    const iso = addDaysIso(start, i), n = Number(iso.slice(8));
    if (!iso.startsWith(mk)) return `<span class="ab-day is-out">${n}</span>`;
    const x = days.get(iso), c = contact.get(iso);
    const label = !x || (x.state === 'isi' && !abState().months[mk]) ? '' : x.state === 'nanti' && x.duty ? 'Bertugas' : AB_STATE[x.state];
    return `<button type="button" onclick="abPickDate('${iso}')" aria-pressed="${iso === selected}" aria-label="${pfDate(iso)}${label ? `, ${label}` : ''}${c ? `, Contact ${c.status === 'hadir' ? 'hadir' : 'tidak hadir'}` : ''}" class="ab-day ${x ? `is-${x.state}` : ''} ${x && !x.d.main ? 'is-minor' : ''} ${iso === today ? 'is-today' : ''}"><b>${n}</b>${label ? `<small>${label}</small>` : ''}${c ? '<i class="ab-contact"></i>' : ''}</button>`;
  }).join('');
  const key = (cls, t) => `<span><i class="ab-key ${cls}"></i>${t}</span>`;
  return `<div class="ab-cal"><div class="ab-week">${['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'].map(d => `<span>${d}</span>`).join('')}</div><div class="ab-grid">${cells}</div>
    <div class="ab-keys">${['tugas', 'ibadah', 'absen', 'isi'].map(k => key(`is-${k}`, AB_STATE[k])).join('')}<span><i class="ab-contact"></i>Contact</span></div></div>`;
}

// Isian yang sedang diketik disimpan di st.draft supaya tidak hilang saat halaman digambar ulang
function abForm(date, d, day, rec) {
  const st = abState();
  if (st.draft?.date === date) return st.draft;
  const known = new Set(d.list.flatMap(x => x.slots.map(abSlotKey))), other = day.slots.find(s => !known.has(abSlotKey(s)));
  const picked = Object.fromEntries(day.slots.filter(s => known.has(abSlotKey(s))).map(s => [abSlotKey(s), s.m]));
  if (!day.filled) d.list.filter(x => x.people.has(pfMe()?.id)).forEach(x => x.slots.forEach(s => { picked[abSlotKey(s)] = 'tugas'; }));
  return { date, picked, place: other?.p || '', placeMode: other?.m || '', absent: day.filled && !day.slots.length, contact: rec?.status || '', note: rec?.note || '' };
}

function abPanelHtml(mk, me, days) {
  const st = abState(), date = st.date, x = days.get(date), future = date > isoDate(new Date());
  const d = x?.d || { date, main: false, list: [] }, day = x?.day || { filled: false, slots: [] };
  const rec = st.months[mk]?.entries[me.id]?.contact?.[date], f = abForm(date, d, day, rec), c = abContactOf(me.id), seen = new Set();
  const rows = d.list.flatMap(r => r.slots.filter(s => !seen.has(abSlotKey(s)) && seen.add(abSlotKey(s))).map(s => ({ s, duty: r.people.get(me.id), locked: PF_STATUS[r.people.has(me.id) && r.s.attendance?.[me.id]] })));
  const head = `<h3 class="text-xl font-bold">${pfDate(date)}</h3>`;
  if (future) return `<section id="abPanel" class="apple-card p-4 sm:p-5 space-y-3">${head}${rows.length ? `<ul class="pf-duties">${rows.map(r => `<li><span><b>${escapeHtml(abSlotName(r.s))}</b>${r.duty ? `<small>Anda bertugas: ${escapeHtml(r.duty.join(', '))}</small>` : ''}</span></li>`).join('')}</ul>` : ''}<p class="text-sm opacity-75">Absensi bisa diisi mulai hari itu.</p></section>`;
  const chips = (key, value, name) => `<span class="pf-opts">${Object.entries(AB_MODE).map(([k, t]) => `<label><input type="checkbox" data-slot="${escapeHtml(key)}" value="${k}" ${value === k ? 'checked' : ''} aria-label="${t} di ${escapeHtml(name)}" /><span>${t}</span></label>`).join('')}</span>`;
  return `<section id="abPanel" class="apple-card p-4 sm:p-5 space-y-3" onchange="abCapture(event)" oninput="abCapture(event)">${head}
    ${rows.length ? '' : '<p class="text-sm opacity-75">Tidak ada ibadah terjadwal di tanggal ini.</p>'}
    <div>${rows.map(r => `<div class="pf-att"><span class="min-w-0"><b>${escapeHtml(abSlotName(r.s))}</b>${r.duty ? `<small>Anda dijadwalkan: ${escapeHtml(r.duty.join(', '))}</small>` : ''}${r.locked ? `<small>Dicatat ketua tim: ${r.locked.toLowerCase()}. Catatan ini yang dipakai.</small>` : ''}</span>${chips(abSlotKey(r.s), f.picked[abSlotKey(r.s)], abSlotName(r.s))}</div>`).join('')}
      <div class="pf-att"><label class="min-w-0 flex-1" style="min-width:180px"><b>Di tempat lain</b><input id="abPlace" type="text" maxlength="80" value="${escapeHtml(f.place)}" placeholder="Nama cabang atau gereja" class="${AB_INPUT} mt-1.5" /></label>${chips('lain', f.placeMode, 'tempat lain')}</div>
      ${rows.length ? `<label class="pf-att cursor-pointer text-sm"><span class="flex items-center gap-2.5"><input id="abAbsent" type="checkbox" ${f.absent ? 'checked' : ''} class="w-5 h-5 accent-amber-400" /><b>Saya tidak hadir di ibadah hari ini</b></span></label>` : ''}</div>
    ${c ? `<div class="pt-3 border-t border-white/10 space-y-2 text-sm"><div class="flex flex-wrap items-center justify-between gap-2"><span class="min-w-0"><b>Contact ${escapeHtml(c.name)}</b><small>Isi bila ada pertemuan di tanggal ini</small></span><span class="pf-opts">${[['hadir', 'Hadir'], ['absen', 'Tidak hadir']].map(([k, t]) => `<label><input type="checkbox" data-contact value="${k}" ${f.contact === k ? 'checked' : ''} /><span>${t}</span></label>`).join('')}</span></div><input id="abNote" type="text" maxlength="200" value="${escapeHtml(f.note)}" aria-label="Catatan Contact" placeholder="Catatan Contact (boleh kosong)" class="${AB_INPUT}" /></div>` : ''}
    ${abErrorBox}<button onclick="abSaveDay(this)" class="gold-pill-btn w-full ${AB_BTN}">Simpan absensi</button></section>`;
}

// Membaca formulir ke draft; pilihan dalam satu baris saling menggantikan
function abCapture(e) {
  const panel = document.getElementById('abPanel'), t = e?.target, on = (sel, v) => [...panel.querySelectorAll(sel)].forEach(i => { if (i !== t) i.checked = v; });
  if (t?.checked && t.dataset.slot) { [...panel.querySelectorAll('[data-slot]')].filter(i => i !== t && i.dataset.slot === t.dataset.slot).forEach(i => { i.checked = false; }); const a = document.getElementById('abAbsent'); if (a) a.checked = false; }
  if (t?.checked && t.id === 'abAbsent') on('[data-slot]', false);
  if (t?.checked && 'contact' in t.dataset) on('[data-contact]', false);
  const picked = Object.fromEntries([...panel.querySelectorAll('[data-slot]:checked')].map(i => [i.dataset.slot, i.value])), { lain = '', ...slots } = picked;
  return abState().draft = { date: abState().date, picked: slots, place: document.getElementById('abPlace').value, placeMode: lain, absent: !!document.getElementById('abAbsent')?.checked, contact: panel.querySelector('[data-contact]:checked')?.value || '', note: document.getElementById('abNote')?.value || '' };
}

async function abSaveDay(btn) {
  const st = abState(), me = pfMe(), f = abCapture(), mk = st.mk;
  const slots = Object.entries(f.picked).map(([k, m]) => { const [b, t] = k.split('|'); return { b, t, m }; }), place = f.place.trim();
  if (place && !f.placeMode) return showToast('Pilih Beribadah atau Pelayanan untuk tempat lain itu.');
  if (f.placeMode && !place) return showToast('Tulis tempat ibadahnya.');
  if (place) slots.push({ b: 'lain', t: '', p: place, m: f.placeMode });
  const ready = !!st.months[mk], had = st.months[mk]?.entries[me.id], hadContact = had?.contact?.[f.date];
  const body = { op: 'hari', date: f.date };
  if (slots.length || f.absent) body.slots = slots; else if (had?.ibadah?.[f.date]) body.slots = null;
  if (f.contact) body.contact = { status: f.contact, note: f.note }; else if (hadContact) body.contact = null;
  if (body.slots === undefined && body.contact === undefined) return showToast('Pilih ibadah yang dihadiri, atau centang tidak hadir.');
  if (!ready && !await abConfirm()) return;
  if (await abSend(body, 'Absensi tersimpan.', btn)) { st.draft = null; renderCurrentView(); if (typeof rpCelebrate === 'function') rpCelebrate('🙌'); }
  else if (document.getElementById('abError')?.textContent.startsWith('Masuk dengan Google')) { delete st.months[mk]; st.error = { code: 'LOGIN', message: '', at: Date.now() }; renderCurrentView(); showToast('Konfirmasi akun Google sekali lagi, lalu simpan.'); }
}

function abPickDate(date) {
  const st = abState();
  if (st.draft?.date !== date) st.draft = null;
  abGo({ date });
  const r = document.getElementById('abPanel')?.getBoundingClientRect();
  if (r && r.top > window.innerHeight * 0.75) document.getElementById('abPanel').scrollIntoView({ behavior: 'smooth', block: 'center' });
}
// Dari halaman lain langsung ke tanggalnya
function abOpenDate(date) {
  Object.assign(abState(), { mk: date.slice(0, 7), date });
  if (APP_STATE.activeTab !== 'absensi') navigateTo('absensi');
  abPickDate(date);
}

function renderAbsensiTab() {
  const st = abState(), mk = st.mk, me = pfMe();
  if (!APP_STATE.currentUser?.isLoggedIn) return `<div class="pf">${abGateHtml(mk)}</div>`;
  if (!me) return '<section class="apple-card p-6 text-center text-sm">Akun Anda belum terhubung ke data RP TEAM. Minta RPM menambahkan email Anda.</section>';
  abLoad(mk);
  if (isServiceMonthUnloaded(mk) && !(st.tried = st.tried || {})[mk]) { st.tried[mk] = 1; setTimeout(async () => { await ensureServiceMonthLoaded(mk); if (APP_STATE.activeTab === 'absensi') renderCurrentView(); }, 0); }
  const ready = !!st.months[mk], today = isoDate(new Date()), days = abMyMonth(mk, me.id), r = abPerson(me.id, mk), c = abContactOf(me.id);
  if (!st.date.startsWith(mk)) st.date = [...days.values()].filter(x => x.d.main && x.state === 'isi').map(x => x.d.date).sort().pop() || (today.startsWith(mk) ? today : `${mk}-01`);
  const filled = [...days.values()].filter(x => x.day.filled).map(x => x.day).sort((a, b) => b.date.localeCompare(a.date));
  return `<div class="pf space-y-4">
    <section class="apple-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3"><div><h2 class="text-2xl sm:text-3xl font-extrabold tracking-tight">Presence Tracking <span class="font-semibold opacity-80" data-no-i18n>${escapeHtml(me.nickname || '')}</span></h2><p class="text-sm opacity-75 mt-1">${!ready ? 'Pilih tanggal, lalu isi kehadiran Anda' : r.unfilled ? `${r.unfilled} hari ibadah belum diisi` : r.total ? 'Semua hari ibadah sudah diisi' : 'Belum ada ibadah yang berjalan bulan ini'}</p></div>${abMonthNav(mk)}</section>
    ${ready ? '' : abNoticeHtml()}
    <div class="ab-layout">
      <section class="apple-card p-3 sm:p-5 min-w-0">${abCalendarHtml(mk, days, st.date, new Map(r.contact.map(x => [x.date, x])))}</section>
      ${abPanelHtml(mk, me, days)}
      ${ready ? `<div class="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start min-w-0">
      <section class="apple-card p-4 sm:p-5 min-w-0"><h3 class="text-lg font-bold">Yang sudah diisi</h3>${filled.length ? `<ul class="pf-duties">${filled.map(d => abDayHtml(d, true)).join('')}</ul>` : '<p class="text-sm opacity-75 mt-2">Belum ada. Pilih tanggal di kalender untuk mulai.</p>'}</section>
      <section class="apple-card p-4 sm:p-5 min-w-0"><div class="flex flex-wrap items-center justify-between gap-2"><h3 class="text-lg font-bold">Contact</h3>${isRPM() ? `<button onclick="abOpenManage()" class="px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold">Kelola daftar Contact</button>` : ''}</div>${abMyContactHtml(me, c, r, true)}</section>
      </div>` : ''}
    </div></div>`;
}
function abMyContactHtml(me, c, r, action) {
  return c ? `<div class="mt-3 p-3.5 rounded-xl bg-white/[0.06] flex flex-wrap items-center justify-between gap-3"><span class="min-w-0"><b>${escapeHtml(c.name)}</b><small>${escapeHtml(abContactInfo(c))}</small></span><button onclick="abOpenPick('${escapeJsArg(me.id)}')" class="px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold">Ganti</button></div>${r.contact.length ? `<ul class="pf-duties">${r.contact.map(x => abContactRowHtml(x, action)).join('')}</ul>` : '<p class="text-sm opacity-75 mt-3">Belum ada catatan bulan ini. Pilih tanggal pertemuannya di kalender absensi.</p>'}`
    : `<p class="text-sm mt-2">Anda belum memilih kelompok Contact.</p><button onclick="abOpenPick('${escapeJsArg(me.id)}')" class="gold-pill-btn ${AB_BTN} mt-3">Pilih Contact</button>`;
}

// ----- Ringkasan pribadi: MY DASHBOARD dan PERFORMANCE > Saya -----
function abMySummaryHtml(mk, dashboard) {
  const me = pfMe();
  if (!me) return '';
  abLoad(mk);
  const st = abState(), ready = !!st.months[mk], r = abPerson(me.id, mk), pf = pfMonthStats(mk), mine = pf.rows.find(x => x.key === me.id);
  const days = [...abMyMonth(mk, me.id).values()].filter(x => x.d.main).sort((a, b) => a.d.date.localeCompare(b.d.date));
  const share = ready && r.total ? r.present / r.total : 0, len = 2 * Math.PI * 52;
  // Kartu angka dengan ikon dan bilah perbandingan
  const stat = (n, label, note, icon = '', tone = 'gold', part = null) => `<div class="ab-stat is-${tone}"><div class="ab-stat-top"><span class="ab-stat-ic" aria-hidden="true">${icon}</span><div class="text-3xl font-extrabold">${n}</div></div><div class="text-sm font-bold">${label}</div><small>${note}</small>${part !== null ? `<span class="ab-stat-bar" aria-hidden="true"><i style="width:${Math.round(Math.min(1, Math.max(0, part)) * 100)}%"></i></span>` : ''}</div>`;
  return `<section class="pf apple-card p-4 sm:p-6 space-y-5">
    <div class="flex flex-wrap items-center justify-between gap-3"><h3 class="text-xl font-extrabold">${dashboard ? 'Perjalanan saya' : 'Ringkasan'} ${formatMonthKeyLabel(mk)}</h3><div class="flex flex-wrap gap-2"><button onclick="abGo({mk:'${mk}'});navigateTo('absensi')" class="gold-pill-btn ${AB_BTN}">Isi absensi</button>${dashboard ? `<button onclick="window.__pfView={mk:'${mk}',team:'me'};navigateTo('performance')" class="${AB_BTN} bg-white/10 hover:bg-white/20">Lihat performance</button>` : ''}</div></div>
    <div class="ab-hero">
      <div class="ab-ring" role="img" aria-label="${ready ? `Hadir ${r.present} dari ${r.total} hari ibadah` : 'Kehadiran belum dimuat'}"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" class="ab-ring-bg"/>${share ? `<circle cx="60" cy="60" r="52" class="ab-ring-on" stroke-dasharray="${share * len} ${len}" transform="rotate(-90 60 60)"/>` : ''}</svg><div><b>${ready && r.total ? `${r.present}/${r.total}` : '-'}</b><small>hari ke gereja</small></div></div>
      <div class="ab-stats">${stat(`${mine?.count || 0}×`, 'Jadwal pelayanan', `${pfPct(mine?.count || 0, pf.total)} dari ${pf.total} ibadah`, '🎤', 'gold', pf.total ? (mine?.count || 0) / pf.total : 0)}${stat(ready ? `${r.ibadah}×` : '-', 'Beribadah', 'di luar tugas', '🙌', 'green', ready && r.total ? r.ibadah / r.total : null)}${stat(ready ? `${r.doa}×` : '-', 'Ibadah doa', `${mine?.prayer || 0}× dijadwalkan`, '🙏', 'violet', ready && (mine?.prayer || r.doa) ? r.doa / Math.max(r.doa, mine?.prayer || 0, 1) : null)}${stat(ready ? `${r.contactHadir}×` : '-', 'Contact', ready ? escapeHtml(abContactOf(me.id)?.name || 'Belum dipilih') : 'Kelompok cell', '🏠', 'blue', null)}</div>
    </div>
    ${days.length ? `<div><h4 class="text-sm font-bold mb-2">Tanggal ibadah bulan ini</h4><div class="ab-strip">${days.map(x => { const [label, cls] = !ready && x.state === 'isi' ? ['Lihat', 'nanti'] : [x.state === 'nanti' && x.duty ? 'Bertugas' : AB_STATE[x.state], x.state]; return `<button onclick="abOpenDate('${x.d.date}')" class="ab-day is-${cls}" aria-label="${pfDate(x.d.date)}, ${label}, buka absensi"><span>${AB_DAYS[(new Date(`${x.d.date}T00:00:00`).getDay() + 6) % 7]}</span><b>${Number(x.d.date.slice(8))} ${formatMonthKeyLabel(mk).slice(0, 3)}</b><small>${label}</small></button>`; }).join('')}</div><p class="text-sm opacity-75 mt-2">${ready && r.unfilled ? `${r.unfilled} hari belum diisi. Pilih tanggalnya untuk mengisi.` : 'Pilih tanggal untuk membuka absensinya.'}</p></div>` : ''}
    ${ready ? '' : abNoticeHtml().replace('apple-card p-4', 'rounded-xl bg-white/[0.06] p-3.5')}</section>`;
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
    ${input('name', 'Nama Contact', 'Contoh: Agape', 'maxlength="60"')}${input('leader', 'Ketua Contact', 'Nama ketuanya', 'maxlength="60"')}${input('leaderPhone', 'Nomor WhatsApp ketua', '08123456789', 'maxlength="20" inputmode="tel"')}${input('location', 'Lokasi', 'Alamat atau daerahnya', 'maxlength="160"')}
    <div class="grid grid-cols-2 gap-3"><label class="block"><span class="block font-bold mb-1.5">Hari rutin</span><select id="abC_day" class="${AB_INPUT}"><option value="">Pilih hari</option>${AB_DAYS.map(d => `<option ${c.day === d ? 'selected' : ''}>${d}</option>`).join('')}</select></label>
      <label class="block"><span class="block font-bold mb-1.5">Jam (boleh kosong)</span><input id="abC_time" type="time" value="${escapeHtml(c.time || '')}" class="${AB_INPUT}" /></label></div>
    ${abErrorBox}
    <div class="flex justify-end gap-2 pt-3 border-t border-white/10"><button onclick="closeModal()" class="${AB_BTN} bg-white/10 hover:bg-white/20">Batal</button><button onclick="abSaveContact('${escapeJsArg(id)}','${escapeJsArg(joinMemberId)}',this)" class="gold-pill-btn ${AB_BTN}">Simpan Contact</button></div></div>`);
}
function abSaveContact(id, joinMemberId, btn) {
  const v = Object.fromEntries(['name', 'leader', 'leaderPhone', 'location', 'day', 'time'].map(k => [k, document.getElementById(`abC_${k}`).value.trim()]));
  if (!v.name || !v.leader || !v.location || !v.day) return showToast('Isi nama, ketua, lokasi, dan hari Contact.');
  if (!normalizeWaNumber(v.leaderPhone)) return showToast('Isi nomor WhatsApp ketua Contact. Contoh: 08123456789.');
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

// positions kosong berarti semua tim
function abPerformanceHtml(mk, positions) {
  const gate = abGateHtml(mk);
  if (gate) return gate;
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
    return `<span class="opacity-60 block">Contact</span><strong>${st.error || !APP_STATE.currentUser?.isLoggedIn ? 'Buka tab PRESENCE TRACKING sekali untuk menampilkan' : 'Memuat…'}</strong>`;
  }
  const c = abContactOf(memberId), can = pfMe()?.id === memberId;
  return `<span class="opacity-60 block">Contact</span><strong>${c ? `${escapeHtml(c.name)}</strong><span class="block">${escapeHtml(abContactInfo(c))}</span>${normalizeWaNumber(c.leaderPhone) ? `<a href="https://wa.me/${normalizeWaNumber(c.leaderPhone)}" target="_blank" rel="noopener" class="underline font-bold mt-1 mr-3 inline-block">WhatsApp ketua</a>` : ''}` : `${st.profiles[memberId]?.noContact ? 'Belum ikut Contact' : 'Belum diisi'}</strong>`}${can ? `<button onclick="abOpenPick('${escapeJsArg(memberId)}')" class="underline mt-1 font-bold">${c ? 'Ganti Contact' : 'Pilih Contact'}</button>` : ''}${pmDetailHtml(memberId)}`;
}
