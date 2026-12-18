// Profil wajib anggota. Nama, WA, tanggal lahir, posisi, dan cabang ada di RP TEAM;
// alamat, kontak terdekat, dan Contact disimpan lewat /api/absensi (terkunci, hanya terlihat pemiliknya dan RPM).
// member.profileVersion = 2 berarti semua isian wajib sudah lengkap.
const PM_VERSION = 2;
const PM_BRANCHES = [['putat', 'Putat'], ['cw', 'Ciputra World'], ['glx', 'GLX'], ['manukan', 'Manukan'], ['krian', 'Krian'], ['mojokerto', 'Mojokerto'], ['bali', 'Kuta Bali']];
const PM_INPUT = 'w-full px-3.5 py-2.5 rounded-xl bg-black/25 border border-white/15 text-sm';
const pmVal = id => document.getElementById(id)?.value?.trim() || '';
const pmText = v => escapeHtml(v && v !== '-' ? v : '');
const pmMember = id => (APP_STATE.teamMembers || []).find(m => m.id === id);
const pmLeaderPhoneMissing = m => { const c = abState().contactsReady && abContactOf(m.id); return !!c && !c.leaderPhone; };
// Data yang masih kurang, dipakai untuk menagih ulang dan ditulis di atas formulir
function pmMissing(m) {
  const st = abState(), p = st.profiles[m.id] || {}, auto = pmAuto(m), gone = [];
  const need = (ok, label) => { if (!ok) gone.push(label); };
  need((m.fullName || '').trim().length > 2, 'nama lengkap');
  need(m.profileVersion >= PM_VERSION || !pmNicknameError((m.nickname || '').trim(), m.id), 'nama panggilan');
  need(normalizeWaNumber(m.phone), 'nomor WhatsApp');
  need(/^\d{4}-\d{2}-\d{2}$/.test(m.birthday || ''), 'tanggal lahir');
  need(!auto && m.positions?.length, 'posisi');
  need(!auto && m.branches?.length, 'cabang pelayanan');
  if (st.contactsReady) {
    need(abContactOf(m.id) || p.noContact, 'Contact');
    need(!pmLeaderPhoneMissing(m), 'nomor ketua Contact');
    need(p.address, 'alamat');
    need(p.emergencyName && p.emergencyPhone, 'kontak terdekat');
  } else if (!(m.profileVersion >= PM_VERSION)) gone.push('Contact', 'alamat', 'kontak terdekat');
  return gone;
}
const pmAuto = m => /Cloud Whitelist/.test(m.notes || '') && !m.profileCompleted;
const pmIncomplete = m => !!m && (!(m.profileVersion >= PM_VERSION) || pmMissing(m).length > 0);
const pmNicknameLocked = m => !isRPM() && m?.profileVersion >= PM_VERSION;

function pmField(id, label, value, { type = 'text', hint = '', ph = '', max = 120, extra = '' } = {}) {
  return `<label class="block text-sm" data-field="${id}"><span class="block font-bold mb-1.5">${label}</span><input id="${id}" type="${type}" value="${pmText(value)}" maxlength="${max}" placeholder="${ph}" ${extra} class="${PM_INPUT}" />${hint ? `<small>${hint}</small>` : ''}<em class="pm-err" role="alert"></em></label>`;
}
function pmChecks(id, label, options, picked) {
  return `<fieldset data-field="${id}" class="text-sm"><legend class="font-bold mb-1.5">${label}</legend><div class="pf-opts" style="flex-wrap:wrap">${options.map(([v, t]) => `<label><input type="checkbox" name="${id}" value="${escapeHtml(v)}" ${picked.includes(v) ? 'checked' : ''} /><span>${escapeHtml(t)}</span></label>`).join('')}</div><em class="pm-err" role="alert"></em></fieldset>`;
}

// ----- Foto profil: contoh foto yang mudah dikenali -----
const pmIsPhone = () => window.matchMedia('(pointer: coarse)').matches;
const PM_FACE = (x, y, k, extra = '<path d="M-5-2h0M5-2h0" stroke-width="3.4"/><path d="M-5 5q5 4.500 10 0"/>') => `<g transform="translate(${x} ${y}) scale(${k})" fill="none" stroke="#14181F" stroke-width="1.8" stroke-linecap="round"><path d="M-21 33c0-11 9-17 21-17s21 6 21 17z" fill="#5E7FB1" stroke="none"/><path d="M-5 9h10v9q-5 5-10 0z" fill="#D9A67C" stroke="none"/><ellipse cy="0" rx="13" ry="15" fill="#EDC09A" stroke="none"/><path d="M-14-1c-2-20 30-20 28 0-3-8-9-9-14-9s-11 1-14 9z" fill="#3A2E2A" stroke="none"/>${extra}</g>`;
const PM_PHOTOS = [
  [true, 'Wajah jelas, menghadap kamera', PM_FACE(32, 31, 1.15)],
  [false, 'Terlalu jauh', PM_FACE(32, 42, .36)],
  [false, 'Wajah tertutup', PM_FACE(32, 31, 1.15, '<path d="M-11-5h9v5q-4.500 3-9 0zM2-5h9v5q-4.500 3-9 0zM-2-4h4" fill="#14181F"/><path d="M-10 5q10-4 20 0l-2 7q-8 5-16 0z" fill="#E8EDF4" stroke="none"/>')],
  [false, 'Foto ramai-ramai', PM_FACE(15, 33, .6) + PM_FACE(49, 33, .6) + PM_FACE(32, 35, .66)],
];
function pmPhotoGuideHtml() {
  return `<ul class="pm-photos" aria-label="Contoh foto profil">${PM_PHOTOS.map(([ok, label, art], i) => `<li class="${ok ? 'is-ok' : ''}"><span class="pm-photo"><svg viewBox="0 0 64 64" aria-hidden="true"><clipPath id="pmClip${i}"><circle cx="32" cy="32" r="32"/></clipPath><g clip-path="url(#pmClip${i})"><rect width="64" height="64" fill="#C9D3E0"/>${art}</g></svg><b aria-hidden="true">${ok ? '✓' : '✕'}</b></span><span>${label}</span></li>`).join('')}</ul>`;
}
const pmPhotoBusy = prefix => !!document.getElementById(`${prefix}AvatarUploadBtn`)?.disabled;

// ----- Nama panggilan: dipakai formasi di Schedule, jadi harus tetap dan tidak kembar -----
function pmNicknameError(name, memberId) {
  if (!/^\p{L}[\p{L} .'-]{1,19}$/u.test(name)) return 'Pakai 2 sampai 20 huruf, tanpa angka.';
  const same = (APP_STATE.teamMembers || []).find(m => m.id !== memberId && String(m.nickname || '').trim().toLowerCase() === name.toLowerCase());
  return same ? `"${name}" sudah dipakai ${same.fullName || 'anggota lain'}. Tambahkan pembeda, misalnya nama belakang.` : '';
}
// Formasi menyimpan nama panggilan, jadi nama lama di jadwal ikut diganti
function pmRename(member, next) {
  const old = String(member.nickname || '').trim().toLowerCase();
  if (!old || old === next.toLowerCase() || (APP_STATE.teamMembers || []).some(m => m.id !== member.id && String(m.nickname || '').trim().toLowerCase() === old)) return;
  (APP_STATE.schedules || []).forEach(s => Object.entries(s.assignments || {}).forEach(([pos, names]) => {
    if (Array.isArray(names) && names.some(n => String(n).trim().toLowerCase() === old)) s.assignments[pos] = [...new Set(names.map(n => String(n).trim().toLowerCase() === old ? next : n))];
  }));
}

// ----- Bagian terkunci: alamat, kontak terdekat, Contact -----
function pmPrivateHtml(m) {
  const st = abState();
  if (!st.contactsReady) {
    const login = st.error?.code === 'LOGIN';
    return `<div class="p-3.5 rounded-xl bg-white/[0.06] text-sm space-y-2.5" role="status"><p>${login ? 'Konfirmasi akun Google sekali untuk membuka bagian Contact, alamat, dan kontak terdekat.' : st.error ? escapeHtml(st.error.message) : 'Memuat daftar Contact…'}</p>${st.error ? `<button type="button" onclick="pmUnlock(${login})" class="${AB_BTN} bg-white/10 hover:bg-white/20">${login ? 'Lanjutkan dengan Google' : 'Coba lagi'}</button>` : ''}</div>`;
  }
  const p = st.profiles[m.id] || {}, cur = abContactOf(m.id), pick = cur?.id || (p.noContact ? 'none' : ''), list = abContactList();
  return `<div class="space-y-4">
    <h4 class="text-base font-bold">Contact (kelompok cell)</h4>
    <label class="block text-sm" data-field="pmContact"><span class="block font-bold mb-1.5">Nama Contact</span><select id="pmContact" onchange="pmContactChange()" class="${PM_INPUT}"><option value="">Pilih Contact</option>${list.map(c => `<option value="${escapeHtml(c.id)}" ${c.id === pick ? 'selected' : ''}>${escapeHtml(c.name)}, ketua ${escapeHtml(c.leader)}</option>`).join('')}<option value="new">Contact saya belum ada di daftar</option><option value="none" ${pick === 'none' ? 'selected' : ''}>Belum ikut Contact</option></select><small id="pmContactInfo"></small><em class="pm-err" role="alert"></em></label>
    <div id="pmLeaderBox" hidden>${pmField('pmLeaderPhone', 'Nomor WhatsApp ketua Contact', '', { type: 'tel', max: 20, ph: '08123456789', hint: 'Nomor ketua Contact ini belum ada di daftar' })}</div>
    <div id="pmNewContact" class="space-y-3 p-3.5 rounded-xl bg-white/[0.06]" hidden>
      ${pmField('pmCName', 'Nama Contact', '', { max: 60, ph: 'Contoh: Agape' })}${pmField('pmCLeader', 'Ketua Contact', '', { max: 60 })}${pmField('pmCPhone', 'Nomor WhatsApp ketua Contact', '', { type: 'tel', max: 20, ph: '08123456789' })}${pmField('pmCLocation', 'Lokasi Contact', '', { max: 160, ph: 'Alamat atau daerahnya' })}
      <label class="block text-sm" data-field="pmCDay"><span class="block font-bold mb-1.5">Hari rutin</span><select id="pmCDay" class="${PM_INPUT}"><option value="">Pilih hari</option>${AB_DAYS.map(d => `<option>${d}</option>`).join('')}</select><em class="pm-err" role="alert"></em></label></div>
    <h4 class="text-base font-bold pt-1">Alamat dan kontak terdekat</h4>
    <p class="text-sm opacity-80">Hanya terlihat oleh ${m.id === pfMe()?.id ? 'Anda' : 'orangnya'} dan RPM.</p>
    ${pmField('pmAddress', 'Alamat tinggal', p.address, { max: 250 })}
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">${pmField('pmEName', 'Nama kontak terdekat', p.emergencyName || m.altContact, { max: 80, ph: 'Contoh: Maria (istri)', hint: 'Dihubungi bila nomor Anda tidak bisa dihubungi' })}${pmField('pmEPhone', 'Nomor kontak terdekat', p.emergencyPhone, { type: 'tel', max: 20, ph: '08123456789' })}</div></div>`;
}
function pmContactChange() {
  const v = pmVal('pmContact'), c = abContact(v);
  document.getElementById('pmNewContact').hidden = v !== 'new';
  document.getElementById('pmLeaderBox').hidden = !c || !!c.leaderPhone;
  document.getElementById('pmContactInfo').textContent = c ? abContactInfo(c) : '';
}
function pmFillPrivate() {
  const el = document.getElementById('pmPrivate'), m = el && pmMember(el.dataset.id);
  if (!m) return;
  el.innerHTML = pmPrivateHtml(m);
  if (abState().contactsReady) pmContactChange();
  pmFillMissing(m);
}
function pmFillMissing(m) {
  const el = document.getElementById('pmMissing'), gone = el ? pmMissing(m) : [];
  if (!el) return;
  el.hidden = !gone.length;
  el.innerHTML = `<b>Masih kurang:</b> <span>${gone.join(', ')}</span>`;
}
// Anggota yang baru masuk mungkin belum sampai ke server, jadi dicoba beberapa kali
async function pmCall(url, options) {
  for (let i = 0; ; i++) {
    try { return await abCall(url, options); } catch (err) {
      if (err.code !== 'MEMBER' || i >= 4) throw err;
      await syncStateToCloud();
      await new Promise(r => setTimeout(r, 600 * (i + 1)));
    }
  }
}
async function pmLoadPrivate() {
  const st = abState();
  pmFillPrivate();
  if (st.contactsReady) return;
  try {
    const j = await pmCall(`/api/absensi?month=${st.mk}`);
    if (j.email !== st.email) throw Object.assign(new Error(''), { code: 'LOGIN' });
    abApply(st, j);
  } catch (err) { st.error = { code: err.code, message: err.message, at: Date.now() }; }
  if (window.__ab === st) pmFillPrivate();
}
async function pmUnlock(login) {
  if (login && !await abConfirm()) return;
  abState().error = null;
  pmLoadPrivate();
}

// Mengembalikan { data, errors } dari bagian terkunci
function pmReadPrivate(required, ownPhone) {
  const errors = {}, pick = pmVal('pmContact'), phone = pmVal('pmEPhone');
  const data = { address: pmVal('pmAddress'), emergencyName: pmVal('pmEName'), emergencyPhone: phone };
  if (pick === 'new') {
    data.newContact = { name: pmVal('pmCName'), leader: pmVal('pmCLeader'), leaderPhone: pmVal('pmCPhone'), location: pmVal('pmCLocation'), day: pmVal('pmCDay') };
    Object.entries({ pmCName: 'name', pmCLeader: 'leader', pmCPhone: 'leaderPhone', pmCLocation: 'location', pmCDay: 'day' }).forEach(([id, k]) => { if (!data.newContact[k]) errors[id] = 'Wajib diisi.'; });
    if (data.newContact.leaderPhone && !normalizeWaNumber(data.newContact.leaderPhone)) errors.pmCPhone = 'Nomor tidak valid. Contoh: 08123456789.';
  } else if (pick === 'none') data.noContact = true;
  else if (pick) {
    data.contactId = pick;
    if (!abContact(pick)?.leaderPhone) {
      data.leaderPhone = pmVal('pmLeaderPhone');
      if (data.leaderPhone ? !normalizeWaNumber(data.leaderPhone) : required) errors.pmLeaderPhone = data.leaderPhone ? 'Nomor tidak valid. Contoh: 08123456789.' : 'Wajib diisi.';
    }
  }
  if (required) {
    if (!pick) errors.pmContact = 'Pilih Contact, atau pilih "Belum ikut Contact".';
    if (data.address.length < 8) errors.pmAddress = 'Tulis alamat lengkap.';
    if (!data.emergencyName) errors.pmEName = 'Wajib diisi.';
    if (!phone) errors.pmEPhone = 'Wajib diisi.';
  }
  if (phone && !normalizeWaNumber(phone)) errors.pmEPhone = 'Nomor tidak valid. Contoh: 08123456789.';
  else if (phone && normalizeWaNumber(phone) === normalizeWaNumber(ownPhone)) errors.pmEPhone = 'Isi nomor orang lain, bukan nomor Anda sendiri.';
  return { data, errors };
}
async function pmSavePrivate(memberId, data) {
  const st = abState();
  abApply(st, await pmCall('/api/absensi', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ month: st.mk, as: st.email, op: 'profil', memberId, ...data }) }));
}
function pmShowErrors(errors) {
  document.querySelectorAll('#modalBody [data-field]').forEach(f => { const msg = errors[f.dataset.field] || ''; f.querySelector('.pm-err').textContent = msg; f.querySelector('input,select')?.setAttribute('aria-invalid', !!msg); });
  const first = [...document.querySelectorAll('#modalBody [data-field]')].find(f => errors[f.dataset.field]);
  if (first) { first.scrollIntoView({ block: 'center' }); first.querySelector('input:not([disabled]),select')?.focus({ preventScroll: true }); }
  return !first;
}

// ----- Formulir wajib -----
function pmLock(on) {
  window.__pmLocked = on;
  document.getElementById('modalCloseBtn').style.display = on ? 'none' : '';
}
function dismissModal() {
  if (window.__pmLocked) return showToast('Lengkapi profil dulu untuk melanjutkan.');
  closeModal();
}

function openMandatoryProfileModal(member, { lock = false } = {}) {
  if (!member) return;
  if (!pmMember(member.id)) { APP_STATE.teamMembers.push({ role: 'GENERAL', nickname: '', fullName: '', ...member }); }
  const m = pmMember(member.id), auto = pmAuto(m), locked = pmNicknameLocked(m);
  const positions = (APP_STATE.servicePositions || []).map(p => [p, p]);
  openModal(pmIncomplete(m) ? 'Lengkapi profil Anda' : 'Profil pelayanan', `<div class="pf space-y-6">
    <p class="text-sm opacity-85">${lock ? 'Isi semua data berikut sebelum melanjutkan. Foto boleh menyusul.' : 'Semua data di bawah wajib diisi, kecuali foto dan bagian tambahan.'} Anda masuk sebagai ${escapeHtml(m.email || '')}.</p>
    <p id="pmMissing" class="p-3.5 rounded-xl bg-white/[0.06] text-sm" hidden></p>
    ${renderMemberAvatarPickerHtml('mand', m)}
    <section class="space-y-4"><h4 class="text-base font-bold">Data diri</h4>
      ${pmField('pmFullName', 'Nama lengkap', m.fullName, { max: 80 })}
      ${pmField('pmNickname', 'Nama panggilan', m.nickname, { max: 20, extra: locked ? 'disabled' : '' })}
      <p class="p-3.5 rounded-xl bg-rpGold/20 text-sm">${locked ? 'Nama panggilan sudah dipakai di semua jadwal, jadi tidak bisa diubah sendiri. Hubungi RPM bila perlu diganti.' : '<b>Penting: pilih nama panggilan yang tetap.</b> Nama ini dipakai di jadwal dan koordinasi, jadi pakai nama yang paling dikenal tim. Setelah disimpan, hanya RPM yang bisa mengubahnya.'}</p>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">${pmField('pmPhone', 'Nomor WhatsApp aktif', m.phone, { type: 'tel', max: 20, ph: '08123456789' })}${pmField('pmBirthday', 'Tanggal lahir', m.birthday, { type: 'date', extra: `min="1930-01-01" max="${isoDate(new Date())}"` })}</div></section>
    <section class="space-y-4"><h4 class="text-base font-bold">Pelayanan</h4>
      ${pmChecks('pmPositions', 'Posisi, boleh lebih dari satu', positions, auto ? [] : m.positions || [])}
      ${pmChecks('pmBranches', 'Cabang pelayanan, boleh lebih dari satu', PM_BRANCHES, auto ? [] : m.branches || [])}</section>
    <section id="pmPrivate" data-id="${escapeHtml(m.id)}"></section>
    <details class="text-sm"><summary class="cursor-pointer font-bold">Tambahan (boleh dilewati)</summary><div class="space-y-4 pt-4">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">${pmField('pmSong', 'Lagu rohani favorit', m.favoriteSong)}${pmField('pmHobby', 'Hobi', m.hobby)}${pmField('pmIg', 'Instagram', m.instagram, { ph: '@username' })}${pmField('pmTiktok', 'TikTok', m.tiktok, { ph: '@username' })}</div>${pmField('pmNotes', 'Catatan', auto ? '' : m.notes, { max: 400 })}</div></details>
    <p id="pmError" role="alert" class="hidden p-3 rounded-xl bg-rose-500/20 text-sm font-semibold"></p>
    <div class="flex flex-wrap justify-end gap-2 pt-3 border-t border-white/10">
      ${lock ? `<button type="button" onclick="pmRequire('');pmLock(false);closeModal();signOutGoogle()" class="${AB_BTN} bg-white/10 hover:bg-white/20">Keluar dari akun</button>` : `<button type="button" onclick="closeModal()" class="${AB_BTN} bg-white/10 hover:bg-white/20">Nanti saja</button>`}
      <button type="button" id="pmSkip" onclick="pmRequire('');pmLock(false);closeModal()" class="hidden ${AB_BTN} bg-white/10 hover:bg-white/20">Lanjut dulu, lengkapi nanti</button>
      <button type="button" onclick="saveMandatoryProfile('${escapeJsArg(m.id)}',this)" class="gold-pill-btn ${AB_BTN}">Simpan profil</button></div></div>`);
  pmLock(lock);
  pmLoadPrivate();
}

async function saveMandatoryProfile(memberId, btn) {
  const m = pmMember(memberId), ready = abState().contactsReady;
  if (!m) return showToast('Data Anda berubah di perangkat lain. Muat ulang halaman.');
  if (pmPhotoBusy('mand')) return showToast('Tunggu sebentar, foto masih diunggah.');
  const picked = n => [...document.querySelectorAll(`input[name="${n}"]:checked`)].map(i => i.value);
  const nickname = pmNicknameLocked(m) ? m.nickname : pmVal('pmNickname').replace(/\s+/g, ' ');
  const v = { fullName: pmVal('pmFullName'), phone: pmVal('pmPhone'), birthday: pmVal('pmBirthday'), positions: picked('pmPositions'), branches: picked('pmBranches') };
  const priv = ready ? pmReadPrivate(true, v.phone) : { data: null, errors: {} }, errors = { ...priv.errors };
  if (v.fullName.length < 3) errors.pmFullName = 'Tulis nama lengkap.';
  const nickErr = pmNicknameLocked(m) ? '' : pmNicknameError(nickname, m.id);
  if (nickErr) errors.pmNickname = nickErr;
  if (!normalizeWaNumber(v.phone)) errors.pmPhone = 'Nomor tidak valid. Contoh: 08123456789.';
  if (!v.birthday || v.birthday < '1930-01-01' || v.birthday >= isoDate(new Date())) errors.pmBirthday = 'Isi tanggal lahir yang benar.';
  if (!v.positions.length) errors.pmPositions = 'Pilih minimal satu.';
  if (!v.branches.length) errors.pmBranches = 'Pilih minimal satu.';
  if (!pmShowErrors(errors)) return;

  const fail = msg => { const e = document.getElementById('pmError'); e.textContent = msg; e.classList.remove('hidden'); e.scrollIntoView({ block: 'center' }); btn.disabled = false; btn.textContent = 'Simpan profil'; };
  btn.disabled = true; btn.textContent = 'Menyimpan…';
  pmRename(m, nickname);
  Object.assign(m, v, { nickname, favoriteSong: pmVal('pmSong') || '-', hobby: pmVal('pmHobby') || '-', instagram: pmVal('pmIg') || '-', tiktok: pmVal('pmTiktok') || '-', notes: pmVal('pmNotes') || '-', profileCompleted: true }, collectMemberAvatarValues('mand'));
  if (APP_STATE.currentUser) Object.assign(APP_STATE.currentUser, { name: v.fullName, nickname, phone: v.phone });
  saveState();
  await syncStateToCloud();
  if (!ready) {
    // Jangan sampai gangguan teknis mengunci orang di luar aplikasi
    document.getElementById('pmSkip').classList.remove('hidden');
    return fail('Data diri sudah tersimpan. Contact, alamat, dan kontak terdekat belum, karena bagian itu belum terbuka. Buka dulu bagiannya, lalu simpan lagi.');
  }
  try { await pmSavePrivate(memberId, priv.data); } catch (err) {
    if (!['INPUT', 'DUPLICATE', 'CONTACT'].includes(err.code)) document.getElementById('pmSkip').classList.remove('hidden');
    if (err.code === 'LOGIN') { const st = abState(); st.contactsReady = false; st.error = { code: 'LOGIN', message: '', at: Date.now() }; pmFillPrivate(); }
    return fail(err.message);
  }
  const fresh = pmMember(memberId) || m;
  fresh.profileVersion = PM_VERSION;
  // Kontak lama di data tim sudah dipindah ke penyimpanan terkunci
  if (fresh.altContact) fresh.altContact = '-';
  pmRequire('');
  syncAuthUserFromLoadedState();
  saveState();
  pmLock(false);
  closeModal();
  renderAuthHeader();
  renderNavigationMenu();
  renderCurrentView();
  showToast('Profil tersimpan. Terima kasih!');
}

// Login baru: wajib. Sesi yang sudah lama masuk: diingatkan sekali setiap aplikasi dibuka.
// Tanda di perangkat ini, supaya memuat ulang halaman tidak melewati formulir wajib
function pmRequire(email) { try { if (email) localStorage.setItem('RP_PROFILE_REQUIRED', email); else localStorage.removeItem('RP_PROFILE_REQUIRED'); } catch {} }
function pmRequired(m) { try { return localStorage.getItem('RP_PROFILE_REQUIRED') === (m.email || '').toLowerCase(); } catch { return false; } }
function pmAfterLogin(m) { if (!pmIncomplete(m)) return; pmRequire((m.email || '').toLowerCase()); setTimeout(() => openMandatoryProfileModal(pmMember(m.id) || m, { lock: true }), 350); }
function ensureMandatoryWaProfile() {
  if (!APP_STATE.currentUser?.isLoggedIn || window.__waProfilePrompted) return;
  const m = pfMe();
  if (!pmIncomplete(m) || !document.getElementById('appModal')?.classList.contains('hidden')) return;
  window.__waProfilePrompted = true;
  openMandatoryProfileModal(m, { lock: pmRequired(m) });
}

// Aplikasi yang dibiarkan terbuka berjam-jam dianggap masuk lagi, jadi yang belum lengkap ditagih ulang
let pmHiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { pmHiddenAt = Date.now(); return; }
  if (!pmHiddenAt || Date.now() - pmHiddenAt < 4 * 3600e3 || document.getElementById('ezEditor')) return;
  window.__waProfilePrompted = false;
  ensureMandatoryWaProfile();
});

// ----- Rincian di RP TEAM: hanya pemilik dan RPM -----
function pmDetailHtml(memberId) {
  if (!isRPM() && pfMe()?.id !== memberId) return '';
  const p = abState().profiles?.[memberId];
  return `<span class="block mt-3 opacity-60">Alamat</span><strong>${pmText(p?.address) || 'Belum diisi'}</strong><span class="block mt-3 opacity-60">Kontak terdekat</span><strong>${p?.emergencyName ? `${escapeHtml(p.emergencyName)}, ${escapeHtml(p.emergencyPhone || '')}` : 'Belum diisi'}</strong>`;
}
