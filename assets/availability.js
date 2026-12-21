// KETERSEDIAAN TUGAS: anggota memberi tahu sebelumnya tanggal mana di bulan depan mereka bisa / tidak bisa bertugas.
// RPM, Service Coordinator, dan ketua tim melihat rekapnya di SCHEDULE dan kalender; saat menyusun formasi,
// anggota yang tidak bisa pada tanggal itu tidak bisa dicentang. Data dari /api/availability.
const AV_BTN = 'px-4 py-2 rounded-full text-xs font-bold';
// Bulan yang bisa diisi: bulan berjalan dan 6 bulan berikutnya (server memakai batas yang sama)
const AV_MONTHS_AHEAD = 6;

function avState() {
  const email = (APP_STATE.currentUser?.email || '').toLowerCase();
  if (!window.__av || window.__av.email !== email) window.__av = { email, months: {}, loading: {}, error: {} };
  return window.__av;
}
const avMonth = mk => avState().months[mk] || null;
const avNextMonth = () => shiftMonthKey(isoDate(new Date()).slice(0, 7), 1);

async function avCall(mk, body) {
  let j;
  try {
    const r = await fetch(body ? '/api/availability' : `/api/availability?month=${mk}`, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ as: avState().email, month: mk, ...body }) } : undefined);
    j = await r.json();
  } catch { throw Object.assign(new Error('Koneksi terputus. Coba lagi.'), { code: 'NET' }); }
  if (!j?.success) throw Object.assign(new Error(j?.message || 'Ketersediaan sedang tidak bisa dibuka. Coba lagi.'), { code: j?.code || 'SERVER' });
  return j;
}
function avApply(j) {
  const st = avState();
  // Sesi milik akun lain di browser yang sama: status tetap dipakai, hak kelola tidak
  const same = !!j.email && j.email === st.email;
  st.months[j.month] = { entries: j.entries || {}, me: same ? j.me : '', manage: same && !!j.manage, coord: same && !!j.coord, at: Date.now() };
}
// Memuat satu bulan; tidak mengulang selama masih baru. then() dipanggil setelah data siap.
function avLoad(mk, force, then) {
  const st = avState(), cur = st.months[mk];
  if (!force && cur && Date.now() - cur.at < 90000) { if (then) then(); return; }
  if (st.loading[mk]) { if (then) (st.waiters = st.waiters || []).push([mk, then]); return; }
  st.loading[mk] = true;
  const before = JSON.stringify(cur?.entries || null);
  avCall(mk).then(avApply).catch(err => { st.error[mk] = { message: err.message, at: Date.now() }; }).finally(() => {
    st.loading[mk] = false;
    if (window.__av !== st) return;
    if (then) then();
    (st.waiters || []).filter(([m]) => m === mk).forEach(([, fn]) => fn());
    st.waiters = (st.waiters || []).filter(([m]) => m !== mk);
    if (before !== JSON.stringify(st.months[mk]?.entries || null) && ['weekly', 'schedule'].includes(APP_STATE.activeTab) && !isAppModalOpen()) {
      if (typeof rerenderScheduleKeepScroll === 'function' && APP_STATE.activeTab === 'schedule') rerenderScheduleKeepScroll(); else renderCurrentView();
    }
  });
}

const avCanManage = () => isRPM() || APP_STATE.currentUser?.role === 'SERVICE_COORD' || !!(pfMe()?.leads || []).length;
const avCanFillOthers = () => isRPM() || APP_STATE.currentUser?.role === 'SERVICE_COORD';
const avTeam = () => (APP_STATE.teamMembers || []).filter(m => m.email);
function avStatus(memberId, date) { return avMonth(date.slice(0, 7))?.entries?.[memberId]?.days?.[date] || ''; }
const avMemberByName = name => typeof findMemberByAssignedName === 'function' ? findMemberByAssignedName(name) : (APP_STATE.teamMembers || []).find(m => m.nickname === name);

// Tanggal ibadah dalam satu bulan (jadwal yang sudah ada + jadwal rutin yang belum dibuat), tanpa event
function avDates(mk) {
  const map = new Map(), skips = APP_STATE.monthlyTheme?.calendarSkips || {};
  const add = (date, branchId, time, kind) => {
    if (!map.has(date)) map.set(date, { labels: new Set(), kinds: new Set() });
    const d = map.get(date);
    d.labels.add(`${getBranchShortName(branchId)} ${String(time || '').replace(/\s*WIB$/, '')}`.trim());
    d.kinds.add(kind);
  };
  (APP_STATE.schedules || []).filter(s => !isGathering(s) && String(s.date || '').startsWith(mk)).forEach(s => add(s.date, s.branchId, s.time, getScheduleKind(s)));
  (typeof getPlannedServices === 'function' ? getPlannedServices(mk) : []).filter(p => !skips[p.key]).forEach(p => {
    const made = (APP_STATE.schedules || []).some(s => s.date === p.date && s.branchId === p.branchId && !isGathering(s));
    if (!made) add(p.date, p.branchId, p.time, getScheduleKind(p));
  });
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, d]) => ({ date, labels: [...d.labels], pray: [...d.kinds].every(k => k === 'pray') }));
}
const avDayLabel = date => `${RP_DAY_NAMES[parseIsoDate(date).getDay()]}, ${getIndonesianDateLabel(date).replace(/\s\d{4}$/, '')}`;

function avSummary(mk, memberId) {
  const e = avMonth(mk)?.entries?.[memberId];
  if (!e) return null;
  const v = Object.values(e.days || {});
  return { yes: v.filter(x => x === 'yes').length, no: v.filter(x => x === 'no').length, note: e.note || '', at: e.at };
}

// ---- Formulir anggota ----
function avOpenForm(mk, memberId, mode) {
  if (!APP_STATE.currentUser?.isLoggedIn) return showToast('Masuk dengan Google dulu.');
  const cur = isoDate(new Date()).slice(0, 7), last = shiftMonthKey(cur, AV_MONTHS_AHEAD);
  mk = mk || avNextMonth();
  if (mk < cur) mk = cur;
  if (mk > last) mk = last;
  const me = pfMe();
  memberId = memberId || me?.id;
  if (!memberId) return showToast('Akun ini belum ada di RP TEAM. Minta RPM menambahkan email Anda.');
  avLoad(mk, false, () => {
    const e = avMonth(mk)?.entries?.[memberId];
    window.__avDraft = { mk, memberId, days: { ...(e?.days || {}) }, note: e?.note || '', mode: mode || (Object.values(e?.days || {}).includes('yes') ? 'no' : 'yes') };
    avRenderForm();
  });
}
function avRenderForm() {
  const dr = window.__avDraft;
  if (!dr) return;
  const { mk, memberId } = dr, member = (APP_STATE.teamMembers || []).find(m => m.id === memberId);
  const cur = isoDate(new Date()).slice(0, 7), months = Array.from({ length: AV_MONTHS_AHEAD + 1 }, (_, i) => shiftMonthKey(cur, i));
  const dates = avDates(mk), byDate = new Map(dates.map(d => [d.date, d])), today = isoDate(new Date());
  const other = memberId !== pfMe()?.id;
  const mode = dr.mode || 'yes';
  const idx = months.indexOf(mk);

  // Kalender bulan (Minggu di kiri, sama seperti kalender SCHEDULE)
  const first = `${mk}-01`, lead = parseIsoDate(first).getDay();
  const daysIn = new Date(+mk.slice(0, 4), +mk.slice(5, 7), 0).getDate();
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push('<div class="av-cell av-blank" aria-hidden="true"></div>');
  for (let n = 1; n <= daysIn; n++) {
    const date = `${mk}-${String(n).padStart(2, '0')}`, d = byDate.get(date), v = dr.days[date];
    if (!d) { cells.push(`<div class="av-cell av-off" aria-hidden="true"><span class="av-num">${n}</span></div>`); continue; }
    const past = date < today;
    const kind = d.pray ? 'Doa' : 'Ibadah';
    const status = v === 'yes' ? 'Bisa' : v === 'no' ? 'Tidak bisa' : 'belum diisi';
    cells.push(`<button type="button" ${past ? 'disabled' : ''} onclick="avTap('${date}')" title="${escapeHtml(d.labels.join(' • '))}"
      aria-label="${avDayLabel(date)}: ${escapeHtml(d.labels.join(', '))}. ${status}" aria-pressed="${!!v}"
      class="av-cell av-day ${v === 'yes' ? 'is-yes' : v === 'no' ? 'is-no' : ''} ${date === today ? 'is-today' : ''}">
      <span class="av-num">${n}</span>
      <span class="av-mark" aria-hidden="true">${v === 'yes' ? '✓' : v === 'no' ? '✕' : ''}</span>
      <span class="av-kind">${kind}</span>
    </button>`);
  }
  while (cells.length % 7) cells.push('<div class="av-cell av-blank" aria-hidden="true"></div>');

  const filled = dates.filter(d => dr.days[d.date]).length;
  const noDates = dates.filter(d => dr.days[d.date] === 'no').map(d => +d.date.slice(8));
  const modeBtn = (v, label, on) => `<button type="button" onclick="avMode('${v}')" aria-pressed="${mode === v}" class="flex-1 px-3 py-2 rounded-full text-xs font-bold border ${mode === v ? on : 'bg-white/[0.06] border-white/10 hover:bg-white/10'}">${label}</button>`;
  const arrow = (to, dir, label) => `<button type="button" ${to ? `onclick="avSwitchMonth('${to}')"` : 'disabled'} aria-label="${label}" class="w-9 h-9 rounded-full bg-white/[0.06] hover:bg-white/10 disabled:opacity-30 font-bold">${dir}</button>`;

  openModal(other ? `Ketersediaan ${member?.nickname || ''}` : 'Ketersediaan tugas saya', `<div class="space-y-4 text-sm">
    <p class="opacity-80">${other ? 'Isikan sesuai kabar dari anggota ini.' : 'Beri tahu tanggal Anda bisa dan tidak bisa bertugas, supaya RPM bisa menyusun jadwal dengan tepat. Tanggal yang ditandai <b>Tidak bisa</b> tidak akan bisa dipilih untuk Anda saat penyusunan formasi.'}</p>
    <div class="flex items-center justify-between gap-2" role="group" aria-label="Pilih bulan">
      ${arrow(months[idx - 1], '‹', 'Bulan sebelumnya')}
      <select onchange="avSwitchMonth(this.value)" aria-label="Pilih bulan" class="av-month font-extrabold text-base text-center bg-transparent border border-white/15 rounded-full px-4 py-1.5 cursor-pointer">${months.map(m => `<option value="${m}" ${m === mk ? 'selected' : ''}>${escapeHtml(formatMonthKeyLabel(m))}</option>`).join('')}</select>
      ${arrow(months[idx + 1], '›', 'Bulan berikutnya')}
    </div>
    ${dates.length ? `
      <div>
        <div class="text-[11px] font-semibold opacity-70 mb-1.5">Ketuk tanggal untuk menandai:</div>
        <div class="flex gap-2" role="group" aria-label="Tandai sebagai">
          ${modeBtn('yes', '✓ Bisa', 'bg-emerald-500 text-black border-emerald-400')}
          ${modeBtn('no', '✕ Tidak bisa', 'bg-rose-500 text-white border-rose-400')}
        </div>
      </div>
      <div class="av-cal">
        <div class="av-week" aria-hidden="true">${RP_DAY_NAMES.map(d => `<span>${escapeHtml(d.slice(0, 3))}</span>`).join('')}</div>
        <div class="av-grid">${cells.join('')}</div>
      </div>
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] opacity-80">
        <span class="flex items-center gap-1"><i class="av-dot av-dot-open"></i>Ada jadwal</span>
        <span class="flex items-center gap-1"><i class="av-dot av-dot-yes"></i>Bisa</span>
        <span class="flex items-center gap-1"><i class="av-dot av-dot-no"></i>Tidak bisa</span>
        <span class="ml-auto font-semibold">${filled} dari ${dates.length} tanggal diisi</span>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <button type="button" onclick="avSetAll('yes')" class="${AV_BTN} bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200">✓ Semua bisa</button>
        <button type="button" onclick="avSetAll('')" class="${AV_BTN} bg-white/10 hover:bg-white/20">Kosongkan</button>
        ${noDates.length ? `<span class="text-xs text-rose-200">Tidak bisa tanggal ${noDates.join(', ')}</span>` : ''}
      </div>` : `<p class="text-sm opacity-75">Belum ada jadwal ibadah di ${escapeHtml(formatMonthKeyLabel(mk))}.</p>`}
    <div><label for="avNote" class="block text-xs font-semibold mb-1">Catatan untuk RPM (opsional)</label>
      <input id="avNote" maxlength="300" value="${escapeHtml(dr.note)}" oninput="window.__avDraft.note=this.value" placeholder="Contoh: luar kota 10–15, bisa sore saja" class="w-full px-3.5 py-2.5 rounded-xl bg-black/25 border border-white/15">
      <p class="text-[11px] opacity-65 mt-1">Catatan hanya terlihat oleh RPM, Service Coordinator, dan ketua tim.</p></div>
    <p id="avErr" class="text-xs text-rose-300" role="alert"></p>
    <div class="flex justify-end gap-2"><button type="button" onclick="closeModal()" class="${AV_BTN} bg-white/10 hover:bg-white/20">Batal</button><button id="avSaveBtn" type="button" onclick="avSave()" class="gold-pill-btn ${AV_BTN}">Kirim ketersediaan</button></div>
  </div>`);
}
// Ketuk tanggal: tandai sesuai pilihan "Tandai sebagai"; ketuk lagi untuk mengosongkan
function avTap(date) {
  avSet(date, window.__avDraft.mode || 'yes');
  document.querySelector(`#modalBody [onclick="avTap('${date}')"]`)?.focus();
}
function avMode(v) { window.__avDraft.mode = v; avRenderKeep(); }
function avSet(date, v) { const d = window.__avDraft.days; if (d[date] === v) delete d[date]; else d[date] = v; avRenderKeep(); }
function avSetAll(v) {
  const dr = window.__avDraft, today = isoDate(new Date());
  avDates(dr.mk).filter(x => x.date >= today).forEach(({ date }) => { if (v) dr.days[date] = v; else delete dr.days[date]; });
  if (v === 'yes') dr.mode = 'no';
  avRenderKeep();
}
function avSwitchMonth(mk) { const { memberId, mode } = window.__avDraft; avOpenForm(mk, memberId, mode); }
function avRenderKeep() {
  const box = document.querySelector('#modalBody .overflow-y-auto') || document.getElementById('modalBody'), top = box ? box.scrollTop : 0;
  avRenderForm();
  const b = document.querySelector('#modalBody .overflow-y-auto') || document.getElementById('modalBody');
  if (b) b.scrollTop = top;
}
async function avSave() {
  const dr = window.__avDraft, btn = document.getElementById('avSaveBtn'), err = document.getElementById('avErr');
  btn.disabled = true; err.textContent = '';
  try {
    avApply(await avCall(dr.mk, { op: 'save', memberId: dr.memberId, days: dr.days, note: dr.note }));
    closeModal();
    showToast(`Ketersediaan ${formatMonthKeyLabel(dr.mk)} terkirim. Terima kasih!`);
    if (typeof rerenderScheduleKeepScroll === 'function' && APP_STATE.activeTab === 'schedule') rerenderScheduleKeepScroll(); else renderCurrentView();
  } catch (e) {
    btn.disabled = false;
    err.innerHTML = e.code === 'LOGIN'
      ? `Konfirmasi akun Google dulu supaya isian bisa dikirim. <button type="button" onclick="avConfirmThenSave()" class="underline font-bold">Konfirmasi sekarang</button>`
      : escapeHtml(e.message);
  }
}
async function avConfirmThenSave() { if (await abConfirm()) avSave(); }

// ---- MY DASHBOARD: pengingat mengisi bulan depan ----
function avDashboardHtml() {
  const me = pfMe();
  if (!me) return '';
  const mk = avNextMonth(), m = avMonth(mk);
  avLoad(mk);
  const label = formatMonthKeyLabel(mk), sum = avSummary(mk, me.id);
  const team = avTeam(), filled = m ? team.filter(x => m.entries[x.id]).length : 0;
  const manage = avCanManage();
  return `<section class="apple-card p-4 sm:p-5 border ${m && !sum ? 'border-amber-400/60' : 'border-white/10'} flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div class="flex items-start gap-3">
      <span class="text-2xl" aria-hidden="true">🗓️</span>
      <div>
        <h3 class="font-extrabold">Ketersediaan tugas ${escapeHtml(label)}</h3>
        <p class="text-xs sm:text-sm opacity-80 mt-0.5">${!m ? 'Memuat…' : sum
          ? `Sudah dikirim: bisa ${sum.yes} tanggal, tidak bisa ${sum.no} tanggal.`
          : 'Belum diisi. Beri tahu tanggal Anda bisa dan tidak bisa bertugas supaya RPM bisa menyusun jadwal.'}</p>
        ${manage && m ? `<p class="text-xs opacity-75 mt-1">Tim: ${filled} dari ${team.length} orang sudah mengisi.</p>` : ''}
      </div>
    </div>
    <div class="flex flex-wrap gap-2 shrink-0">
      ${manage ? `<button onclick="avOpenTeam('${mk}')" class="${AV_BTN} bg-white/10 hover:bg-white/20">Lihat tim</button>` : ''}
      <button onclick="avOpenForm('${mk}')" class="${sum ? `${AV_BTN} bg-white/10 hover:bg-white/20` : `gold-pill-btn ${AV_BTN}`}">${sum ? 'Ubah' : 'Isi ketersediaan'}</button>
    </div>
  </section>`;
}

// ---- Rekap untuk RPM / Service Coordinator / ketua tim ----
function avOpenTeam(mk, focusDate) {
  avLoad(mk, false, () => { window.__avTeamView = { mk, pos: window.__avTeamView?.pos || '', focus: focusDate || '' }; avRenderTeam(); });
}
function avRenderTeam() {
  const { mk, pos, focus } = window.__avTeamView, m = avMonth(mk);
  if (!m) return showToast(avState().error[mk]?.message || 'Ketersediaan belum bisa dimuat.');
  const positions = (APP_STATE.servicePositions || []).filter(p => p !== 'Service Coordinator');
  const team = avTeam().filter(x => !pos || (x.positions || []).includes(pos)).sort((a, b) => String(a.nickname).localeCompare(String(b.nickname)));
  const dates = avDates(mk), notFilled = team.filter(x => !m.entries[x.id]);
  const cell = (x, date) => {
    const v = m.entries[x.id]?.days?.[date];
    return `<td class="px-1 py-1.5 text-center ${date === focus ? 'bg-rpGold/10' : ''}">${v === 'yes' ? '<span class="text-emerald-300 font-bold" title="Bisa">✓</span>' : v === 'no' ? '<span class="text-rose-300 font-bold" title="Tidak bisa">✕</span>' : '<span class="opacity-30">·</span>'}</td>`;
  };
  const remind = x => {
    const wa = normalizeWaNumber(x.phone || '');
    const text = `Shalom ${x.nickname || ''}, mohon isi ketersediaan tugas ${formatMonthKeyLabel(mk)} di aplikasi Royal Priesthood ya (MY DASHBOARD → Isi ketersediaan): ${location.origin}`;
    return wa ? `<a href="https://wa.me/${wa}?text=${encodeURIComponent(text)}" target="_blank" rel="noopener noreferrer" class="px-2.5 py-1 rounded-full wa-green-btn text-[11px] font-bold">Ingatkan via WA</a>` : '';
  };
  const chip = (id, label) => `<button type="button" onclick="window.__avTeamView.pos='${escapeJsArg(id)}';avRenderTeam()" aria-pressed="${pos === id}" class="px-3 py-1.5 rounded-full text-[11px] font-bold ${pos === id ? 'bg-rpGold text-[#090C11]' : 'bg-white/[0.06] hover:bg-white/10'}">${escapeHtml(label)}</button>`;
  const modalBox = document.getElementById('modalBox');
  if (modalBox) { modalBox.classList.remove('max-w-2xl', 'max-w-3xl'); modalBox.classList.add('max-w-4xl'); }
  openModal(`Ketersediaan tim ${formatMonthKeyLabel(mk)}`, `<div class="space-y-4 text-sm">
    <p class="text-xs opacity-80">${avTeam().length - avTeam().filter(x => !m.entries[x.id]).length} dari ${avTeam().length} anggota sudah mengisi. ✓ bisa, ✕ tidak bisa, · belum diisi. Arahkan ke nama untuk melihat catatannya.</p>
    <div class="flex flex-wrap gap-1.5">${chip('', 'Semua posisi')}${positions.map(p => chip(p, p)).join('')}</div>
    ${dates.length && team.length ? `<div class="overflow-x-auto rounded-xl border border-white/10">
      <table class="text-xs border-collapse min-w-full">
        <thead><tr class="bg-white/[0.04]"><th class="sticky left-0 bg-[#121722] text-left px-3 py-2 font-bold">Nama</th>${dates.map(d => `<th class="px-1 py-2 font-semibold whitespace-nowrap ${d.date === focus ? 'bg-rpGold/15 text-rpGold' : ''}" title="${escapeHtml(d.labels.join(' • '))}"><span class="block opacity-70">${RP_DAY_NAMES[parseIsoDate(d.date).getDay()].slice(0, 3)}</span>${Number(d.date.slice(8))}</th>`).join('')}</tr></thead>
        <tbody>${team.map(x => { const note = m.entries[x.id]?.note; return `<tr class="border-t border-white/[0.06]"><td class="sticky left-0 bg-[#121722] px-3 py-1.5 whitespace-nowrap"><span class="font-semibold" data-no-i18n ${note ? `title="${escapeHtml(note)}"` : ''}>${escapeHtml(x.nickname || x.fullName || '')}${note ? ' <span class="text-amber-300">✎</span>' : ''}</span>${avCanFillOthers() ? ` <button type="button" onclick="avOpenForm('${mk}','${escapeJsArg(x.id)}')" class="ml-1 text-[10px] underline opacity-70 hover:opacity-100">isikan</button>` : ''}</td>${dates.map(d => cell(x, d.date)).join('')}</tr>`; }).join('')}
          <tr class="border-t border-white/15 bg-white/[0.03] font-bold"><td class="sticky left-0 bg-[#121722] px-3 py-1.5">Bisa</td>${dates.map(d => `<td class="text-center text-emerald-300">${team.filter(x => m.entries[x.id]?.days?.[d.date] === 'yes').length}</td>`).join('')}</tr>
        </tbody>
      </table></div>` : '<p class="text-sm opacity-75">Belum ada tanggal ibadah atau anggota untuk ditampilkan.</p>'}
    ${team.some(x => m.entries[x.id]?.note) ? `<details><summary class="cursor-pointer text-xs font-bold text-rpGold">Catatan anggota (${team.filter(x => m.entries[x.id]?.note).length})</summary><ul class="mt-2 space-y-1">${team.filter(x => m.entries[x.id]?.note).map(x => `<li class="text-xs"><b data-no-i18n>${escapeHtml(x.nickname || '')}</b>: <span data-no-i18n>${escapeHtml(m.entries[x.id].note)}</span></li>`).join('')}</ul></details>` : ''}
    <details ${notFilled.length && notFilled.length <= 12 ? 'open' : ''}><summary class="cursor-pointer text-xs font-bold text-rpGold">Belum mengisi (${notFilled.length})</summary>
      <ul class="mt-2">${notFilled.map(x => `<li class="flex items-center justify-between gap-2 py-1.5 border-b border-white/[0.06]"><span class="text-xs"><b data-no-i18n>${escapeHtml(x.nickname || '')}</b> <span class="opacity-60">${escapeHtml((x.positions || []).join(', '))}</span></span>${remind(x)}</li>`).join('') || '<li class="text-xs opacity-70 py-1">Semua sudah mengisi.</li>'}</ul></details>
  </div>`);
}

// ---- Kalender: jumlah yang tidak bisa per tanggal & rincian di panel hari ----
function avCalBadge(iso) {
  if (!avCanManage()) return '';
  const m = avMonth(iso.slice(0, 7));
  if (!m) return '';
  const n = Object.values(m.entries).filter(e => e.days?.[iso] === 'no').length;
  return n ? `<span class="av-cal-badge" title="${n} orang tidak bisa">✕${n}</span>` : '';
}
function avDayPanelHtml(iso) {
  const me = pfMe(), manage = avCanManage(), mk = iso.slice(0, 7);
  if (!me && !manage) return '';
  if (!avDates(mk).some(d => d.date === iso)) return '';
  avLoad(mk);
  const m = avMonth(mk);
  if (!m) return '';
  const mine = me ? m.entries[me.id]?.days?.[iso] : '';
  const no = avTeam().filter(x => m.entries[x.id]?.days?.[iso] === 'no');
  const yes = avTeam().filter(x => m.entries[x.id]?.days?.[iso] === 'yes');
  const names = list => list.map(x => `<span data-no-i18n>${escapeHtml(x.nickname || '')}</span>`).join(', ');
  return `<div class="p-3 rounded-xl bg-white/[0.04] border border-white/10 text-xs space-y-1.5">
    <div class="font-bold text-[11px] uppercase tracking-wider text-rpGold">Ketersediaan</div>
    ${me ? `<div>Anda: ${mine === 'yes' ? '<b class="text-emerald-300">✓ Bisa</b>' : mine === 'no' ? '<b class="text-rose-300">✕ Tidak bisa</b>' : '<span class="opacity-70">belum diisi</span>'} <button onclick="avOpenForm('${mk}')" class="underline font-semibold ml-1">${mine ? 'ubah' : 'isi'}</button></div>` : ''}
    ${manage ? `<div><b class="text-rose-300">✕ Tidak bisa (${no.length})</b>${no.length ? ': ' + names(no) : ''}</div>
      <div><b class="text-emerald-300">✓ Bisa (${yes.length})</b></div>
      <button onclick="avOpenTeam('${mk}','${iso}')" class="underline font-semibold">Lihat per posisi</button>` : ''}
  </div>`;
}
function avScheduleFoldHtml(mk) {
  if (!avCanManage()) return '';
  avLoad(mk);
  const m = avMonth(mk), team = avTeam(), filled = m ? team.filter(x => m.entries[x.id]).length : 0;
  return renderScheduleFoldHtml('sched:avail', `Ketersediaan tim ${formatMonthKeyLabel(mk)}`, m ? `${filled} dari ${team.length} sudah mengisi` : 'Memuat…', `
    <div class="space-y-3 text-sm">
      <p class="opacity-80">Anggota mengisi tanggal bisa dan tidak bisa bertugas dari MY DASHBOARD. Di kalender, angka <span class="av-cal-badge">✕2</span> berarti ada yang tidak bisa pada tanggal itu. Saat Edit formasi, anggota yang tidak bisa tidak dapat dicentang.</p>
      <div class="flex flex-wrap gap-2"><button onclick="avOpenTeam('${mk}')" class="gold-pill-btn ${AV_BTN}">Lihat ketersediaan tim</button>${avCanFillOthers() ? '' : ''}<button onclick="avOpenForm('${mk}')" class="${AV_BTN} bg-white/10 hover:bg-white/20">Isi ketersediaan saya</button></div>
    </div>`);
}

// ---- Formasi: yang tidak bisa tidak dapat dicentang ----
function avDecorateFormation(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return;
  window.__avFormDate = date;
  avLoad(date.slice(0, 7), false, () => {
    if (window.__avFormDate !== date) return;
    document.querySelectorAll('#modalBody input[type=checkbox][name^="pos_"]').forEach(box => {
      const label = box.closest('label');
      // Mencabut centang orang yang tidak bisa langsung mengunci kotaknya
      if (!box.dataset.avBound) { box.dataset.avBound = '1'; box.addEventListener('change', () => avDecorateFormation(window.__avFormDate)); }
      label?.querySelector('.av-tag')?.remove();
      label?.classList.remove('opacity-40', 'border-rose-400/60');
      if (label) label.removeAttribute('title');
      if (box.dataset.avLocked) { box.disabled = false; delete box.dataset.avLocked; }
      const mem = avMemberByName(box.value), v = mem ? avStatus(mem.id, date) : '';
      if (!label || !v) return;
      if (v === 'yes') { label.insertAdjacentHTML('beforeend', '<span class="av-tag text-emerald-300 text-[10px] font-bold" title="Bisa pada tanggal ini">✓</span>'); return; }
      const note = avMonth(date.slice(0, 7))?.entries?.[mem.id]?.note;
      if (box.checked) {
        label.classList.add('border-rose-400/60');
        label.insertAdjacentHTML('beforeend', `<span class="av-tag text-rose-300 text-[10px] font-bold" title="${escapeHtml(note || '')}">✕ tidak bisa</span>`);
      } else {
        box.disabled = true; box.dataset.avLocked = '1';
        label.classList.add('opacity-40');
        label.title = `Tidak bisa bertugas pada tanggal ini${note ? ': ' + note : ''}`;
        label.insertAdjacentHTML('beforeend', '<span class="av-tag text-rose-300 text-[10px] font-bold">✕ tidak bisa</span>');
      }
    });
  });
}
