// Dashboard pelayanan: berapa kali tiap anggota melayani, pembagian per tim, dan kehadiran.
// Kehadiran disimpan di jadwalnya (sch.attendance[anggota] = hadir|telat|absen); ketua tim di anggota (member.leads = [id tim]).
const PF_TEAMS = [
  { id: 'wl', name: 'Worship Leader', pos: ['Worship Leader'] },
  { id: 'md', name: 'Music Director', pos: ['Music Director'] },
  { id: 'singers', name: 'Singers', pos: ['Singers'] },
  { id: 'music', name: 'Musik', pos: ['Keyboardist', 'Guitarist', 'Bassist', 'Drummer', 'Saxophonist'] },
  { id: 'mm', name: 'Multimedia', pos: ['Multimedia'] },
  { id: 'sound', name: 'Sound System', pos: ['Sound System'] },
  { id: 'eo', name: 'Event Organizer', pos: ['Event Organizer'] }
];
const PF_STATUS = { hadir: 'Hadir', telat: 'Terlambat', absen: 'Tidak hadir' };

function pfTeams() {
  const known = new Set(PF_TEAMS.flatMap(t => t.pos));
  return [...PF_TEAMS, ...(APP_STATE.servicePositions || []).filter(p => !known.has(p) && p !== 'Service Coordinator').map(p => ({ id: `pos:${p}`, name: p, pos: [p] }))];
}
function pfMe() {
  const u = APP_STATE.currentUser;
  const email = (u?.email || '').toLowerCase();
  return u?.isLoggedIn && email ? (APP_STATE.teamMembers || []).find(m => (m.email || '').toLowerCase() === email) || null : null;
}
const pfLeadTeams = () => isRPM() ? pfTeams() : pfTeams().filter(t => (pfMe()?.leads || []).includes(t.id));
const pfIsPrayer = s => getScheduleKind(s) === 'pray';
// "08.00 & 10.30" adalah dua ibadah
const pfWeight = s => Math.max(1, (String(s.time || '').match(/\d{1,2}[.:]\d{2}/g) || []).length);
const pfPct = (n, total) => total ? `${Math.round(n / total * 100)}%` : '-';

// Status kehadiran tugas: catatan ketua tim, atau absensi yang diisi orangnya sendiri
function pfStatusOf(s, key) {
  if (PF_STATUS[s.attendance?.[key]]) return s.attendance[key];
  const rec = abState().months[getScheduleMonthKey(s)]?.entries[key]?.ibadah?.[s.date];
  if (!rec) return undefined;
  if (!rec.slots.length) return 'absen';
  const times = abTimes(s);
  return rec.slots.some(x => x.b === s.branchId && times.includes(x.t)) ? 'hadir' : undefined;
}

// Orang yang bertugas di satu jadwal, masing-masing sekali walau memegang beberapa posisi
function pfPeople(sch, positions) {
  const map = new Map();
  Object.entries(sch.assignments || {}).forEach(([pos, names]) => {
    if (!Array.isArray(names) || (positions && !positions.includes(pos))) return;
    names.map(n => String(n || '').trim()).filter(n => n && !/^tim\s/i.test(n)).forEach(name => {
      const member = findMemberByAssignedName(name);
      const key = member ? member.id : `nama:${name.toLowerCase()}`;
      if (!map.has(key)) map.set(key, { key, name: member?.nickname || name, member, positions: [] });
      if (!map.get(key).positions.includes(pos)) map.get(key).positions.push(pos);
    });
  });
  return [...map.values()];
}

function pfMonthStats(mk, positions) {
  const list = getServiceSchedules().filter(s => getScheduleMonthKey(s) === mk).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const people = new Map();
  let total = 0, prayerTotal = 0;
  list.forEach(s => {
    const prayer = pfIsPrayer(s), w = pfWeight(s);
    if (prayer) prayerTotal += w; else total += w;
    pfPeople(s, positions).forEach(p => {
      const r = people.get(p.key) || { ...p, positions: new Set(), count: 0, prayer: 0, hadir: 0, telat: 0, absen: 0, duties: [] };
      p.positions.forEach(x => r.positions.add(x));
      if (prayer) r.prayer += w; else r.count += w;
      const st = pfStatusOf(s, p.key);
      if (PF_STATUS[st]) r[st] += w;
      r.duties.push({ s, positions: p.positions, status: st, w });
      people.set(p.key, r);
    });
  });
  const rows = [...people.values()].sort((a, b) => b.count - a.count || b.prayer - a.prayer || a.name.localeCompare(b.name));
  const serving = rows.filter(r => r.count);
  return { list, total, prayerTotal, rows, serving, avg: serving.length ? serving.reduce((t, r) => t + r.count, 0) / serving.length : 0 };
}

function pfMonths(mk) {
  return Array.from({ length: 6 }, (_, i) => shiftMonthKey(mk, i - 5)).filter(m => getServiceSchedules().some(s => getScheduleMonthKey(s) === m));
}

// Bulan terpilih dan lima bulan sebelumnya diambil dari arsip bila perlu
function pfLoadMonths(mk) {
  window.__pfTried = window.__pfTried || new Set();
  const need = Array.from({ length: 6 }, (_, i) => shiftMonthKey(mk, i - 5)).filter(m => isServiceMonthUnloaded(m) && !window.__pfTried.has(m));
  if (!need.length) return;
  need.forEach(m => window.__pfTried.add(m));
  setTimeout(async () => { for (const m of need) await ensureServiceMonthLoaded(m); if (APP_STATE.activeTab === 'performance') renderCurrentView(); }, 0);
}

function pfView() {
  const v = window.__pfView = window.__pfView || { mk: isoDate(new Date()).slice(0, 7), team: '' };
  const allowed = [...(isRPM() ? ['all'] : []), ...pfLeadTeams().map(t => t.id), ...(pfMe() ? ['me'] : [])];
  if (!allowed.includes(v.team)) v.team = allowed[0] || '';
  return v;
}
function pfGo(patch) { Object.assign(pfView(), patch); const y = window.scrollY; renderCurrentView(); window.scrollTo(0, y); }

const pfTile = (label, value, note) => `<div class="apple-card p-4"><div class="text-sm opacity-75">${label}</div><div class="text-3xl font-bold mt-1">${value}</div><div class="text-xs opacity-75 mt-1">${note}</div></div>`;
const pfAttendance = r => { const n = r.hadir + r.telat + r.absen; return n ? { n, pct: pfPct(r.hadir + r.telat, n) } : null; };
const pfDate = iso => `${RP_DAY_NAMES[parseIsoDate(iso).getDay()]}, ${getIndonesianDateLabel(iso).replace(/ \d{4}$/, '')}`;
const pfPlace = s => `${getBranchShortName(s.branchId)} ${s.time || ''}`;

function pfRowHtml(r, max, total, avg, field) {
  const n = r[field], att = pfAttendance(r);
  const heavy = field === 'count' && avg && n >= avg * 2;
  return `
    <button type="button" onclick="openPerformancePerson('${escapeJsArg(r.key)}')" class="pf-row" aria-label="${escapeHtml(r.name)}, ${n} kali melayani, lihat rincian">
      <span class="pf-who">${getMemberAvatarHtml(r.name, 'w-8 h-8 text-xs')}<span class="min-w-0"><b>${escapeHtml(r.name)}</b><small>${escapeHtml([...r.positions].join(', '))}${r.member ? '' : ', belum cocok dengan RP TEAM'}</small></span></span>
      <span class="pf-track" aria-hidden="true"><i style="width:${Math.max(2, n / max * 100)}%"></i></span>
      <span class="pf-num"><b>${n}×</b><small>${pfPct(n, total)} ibadah${att ? `, hadir ${att.pct}` : ''}</small>${heavy ? '<small class="pf-heavy">Jauh di atas rata-rata</small>' : ''}</span>
    </button>`;
}

// Daftar panjang diringkas menjadi 12 nama teratas
function pfListHtml(rows, id, total, avg, field) {
  const max = Math.max(1, ...rows.map(r => r[field])), open = pfView()[id];
  const shown = open ? rows : rows.slice(0, 12);
  return `<div class="mt-3">${shown.map(r => pfRowHtml(r, max, total, avg, field)).join('')}</div>${rows.length > 12 ? `<button onclick="pfGo({${id}:${!open}})" class="mt-3 px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold">${open ? 'Ringkas daftar' : `Tampilkan semua ${rows.length} orang`}</button>` : ''}`;
}

function pfTrendHtml(mk, positions, key) {
  const months = pfMonths(mk);
  if (!months.length) return '';
  const data = months.map(m => { const s = pfMonthStats(m, positions); const me = key && s.rows.find(r => r.key === key); return { m, s, v: key ? me?.count || 0 : Math.round(s.avg * 10) / 10 }; });
  const max = Math.max(1, ...data.map(d => d.v));
  return `
    <section class="apple-card p-4 sm:p-5">
      <h3 class="text-lg font-bold">Perbandingan antarbulan</h3>
      <p class="text-sm opacity-75">${key ? 'Jumlah pelayanan Minggu dan hari raya.' : 'Rata-rata pelayanan per orang yang bertugas.'}${months.length < 2 ? ' Baru ada satu bulan data, jadi belum ada pembanding.' : ''}</p>
      <div class="mt-3">${data.map(d => `
        <button type="button" class="pf-row pf-month" onclick="pfGo({mk:'${d.m}'})" aria-current="${d.m === mk}">
          <span class="pf-who"><b>${formatMonthKeyLabel(d.m)}</b></span>
          <span class="pf-track" aria-hidden="true"><i style="width:${d.v ? Math.max(2, d.v / max * 100) : 0}%"></i></span>
          <span class="pf-num"><b>${String(d.v).replace('.', ',')}×</b><small>${key ? `${pfPct(d.v, d.s.total)} ibadah` : `${d.s.serving.length} orang, ${d.s.total} ibadah`}</small></span>
        </button>`).join('')}</div>
    </section>`;
}

function pfDutyListHtml(duties, mine) {
  return `<ul class="pf-duties">${duties.map(d => `<li><span><b>${pfDate(d.s.date)}</b><small>${escapeHtml(pfPlace(d.s))}${d.w > 1 ? ` (${d.w} ibadah)` : ''}</small></span><span>${escapeHtml(d.positions.join(', '))}<small>${PF_STATUS[d.status] || (d.s.date > isoDate(new Date()) ? 'Akan datang' : mine ? 'Belum absen' : 'Kehadiran belum dicatat')}</small></span>${mine && !d.status && d.s.date <= isoDate(new Date()) ? `<button onclick="abOpenDate('${d.s.date}')" class="px-3.5 py-2 rounded-full bg-rpGold text-[#090C11] text-xs font-bold shrink-0">Isi absen</button>` : ''}</li>`).join('')}</ul>`;
}

function pfPendingAttendance(mk) {
  const today = isoDate(new Date());
  const positions = pfLeadTeams().flatMap(t => t.pos);
  return getServiceSchedules().filter(s => getScheduleMonthKey(s) === mk && s.date <= today)
    .map(s => { const people = pfPeople(s, positions); return { s, n: people.length, open: people.filter(p => !pfStatusOf(s, p.key)).length }; })
    .filter(x => x.n).sort((a, b) => b.s.date.localeCompare(a.s.date) || String(a.s.time).localeCompare(String(b.s.time)));
}

function renderPerformanceTab() {
  const v = pfView();
  if (!v.team) {
    return `<section class="apple-card p-6 text-center space-y-2"><h2 class="text-xl font-bold">Performance pelayanan</h2><p class="text-sm opacity-80">${APP_STATE.currentUser?.isLoggedIn ? 'Akun Anda belum terhubung ke data RP TEAM. Minta RPM menambahkan email Anda.' : 'Masuk dengan Google untuk melihat catatan pelayanan Anda.'}</p></section>`;
  }
  pfLoadMonths(v.mk);
  const label = formatMonthKeyLabel(v.mk);
  const mine = v.team === 'me';
  const me = pfMe();
  const team = pfTeams().find(t => t.id === v.team);
  const st = pfMonthStats(v.mk, team?.pos);
  const tabs = [...(isRPM() ? [['all', 'Semua tim']] : []), ...(me ? [['me', 'Saya']] : []), ...pfLeadTeams().map(t => [t.id, t.name])];
  const nav = (d, aria, path) => `<button onclick="pfGo({mk:'${shiftMonthKey(v.mk, d)}'})" aria-label="${aria}" class="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"><svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg></button>`;
  const head = `
    <section class="apple-card p-4 sm:p-5 space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div><h2 class="text-2xl sm:text-3xl font-extrabold tracking-tight">Performance pelayanan</h2><p class="text-sm opacity-75 mt-1">${label}, dihitung dari formasi di Schedule</p></div>
        <div class="flex flex-wrap items-center gap-2">${nav(-1, 'Bulan sebelumnya', 'M15 18l-6-6 6-6')}<span class="text-sm font-bold min-w-[8.5rem] text-center">${label}</span>${nav(1, 'Bulan berikutnya', 'M9 18l6-6-6-6')}
          ${isRPM() ? '<button onclick="openTeamLeadsModal()" class="h-9 px-4 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold">Atur ketua tim</button>' : ''}</div>
      </div>
      ${tabs.length > 1 ? `<div class="flex gap-1.5 overflow-x-auto no-scrollbar" role="group" aria-label="Pilih tim">${tabs.map(([id, name]) => `<button onclick="pfGo({team:'${escapeJsArg(id)}'})" aria-pressed="${v.team === id}" class="shrink-0 px-4 py-2 rounded-full text-xs font-bold ${v.team === id ? 'bg-rpGold text-[#090C11]' : 'bg-white/10 hover:bg-white/20'}">${escapeHtml(name)}</button>`).join('')}</div>` : ''}
    </section>`;
  const note = '<p class="text-xs opacity-75 px-1">Sesi gabungan seperti 08.00 & 10.30 dihitung dua ibadah. Persentase dihitung dari semua ibadah Minggu dan hari raya bulan itu. Ibadah doa dihitung terpisah.</p>';

  if (mine) {
    const r = st.rows.find(x => x.key === me.id) || { count: 0, prayer: 0, hadir: 0, telat: 0, absen: 0, positions: new Set(), duties: [] };
    const ready = !!abState().months[v.mk], days = ready ? abPerson(me.id, v.mk).days.filter(d => d.main || d.slots.length) : [];
    return `<div class="pf space-y-4">${head}${abMySummaryHtml(v.mk)}
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <section class="apple-card p-4 sm:p-5 min-w-0"><h3 class="text-lg font-bold">Jadwal pelayanan</h3>${r.duties.length ? pfDutyListHtml(r.duties, true) : '<p class="text-sm opacity-75 mt-2">Anda belum dijadwalkan bulan ini.</p>'}</section>
        ${ready ? `<section class="apple-card p-4 sm:p-5 min-w-0"><h3 class="text-lg font-bold">Kehadiran di gereja</h3>${days.length ? `<ul class="pf-duties">${days.map(d => abDayHtml(d, true)).join('')}</ul>` : '<p class="text-sm opacity-75 mt-2">Belum ada ibadah yang berjalan bulan ini.</p>'}</section>
        <section class="apple-card p-4 sm:p-5 min-w-0"><h3 class="text-lg font-bold">Contact</h3>${abMyContactHtml(me, abContactOf(me.id), abPerson(me.id, v.mk), true)}</section>` : ''}
        ${pfTrendHtml(v.mk, null, me.id)}
        ${typeof ptBoardHtml === 'function' ? ptBoardHtml() : ''}
        ${typeof bdHallHtml === 'function' ? bdHallHtml() : ''}
      </div>${note}</div>`;
  }

  const sum = st.rows.reduce((t, r) => ({ hadir: t.hadir + r.hadir, telat: t.telat + r.telat, absen: t.absen + r.absen }), { hadir: 0, telat: 0, absen: 0 });
  const att = pfAttendance(sum);
  const max = Math.max(1, ...st.serving.map(r => r.count));
  const prayer = st.rows.filter(r => r.prayer).sort((a, b) => b.prayer - a.prayer || a.name.localeCompare(b.name));
  const pool = (APP_STATE.teamMembers || []).filter(m => !/^tim\s/i.test(m.nickname || '') && (team ? (m.positions || []).some(p => team.pos.includes(p)) : (m.positions || []).some(p => p !== 'Service Coordinator')));
  const idle = pool.filter(m => !st.rows.some(r => r.key === m.id)).sort((a, b) => String(a.nickname).localeCompare(String(b.nickname)));
  const unknown = st.rows.filter(r => !r.member);
  const pending = pfPendingAttendance(v.mk);
  return `<div class="pf space-y-4">${head}
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
      ${pfTile('Ibadah Minggu & hari raya', st.total, `ditambah ${st.prayerTotal} ibadah doa`)}
      ${pfTile('Orang melayani', st.serving.length, `${idle.length} anggota belum terjadwal`)}
      ${pfTile('Rata-rata per orang', `${st.avg.toFixed(1).replace('.', ',')}×`, st.serving.length ? `terbanyak ${max}×` : 'Belum ada formasi')}
      ${pfTile('Kehadiran', att ? att.pct : '-', att ? `${sum.telat} terlambat, ${sum.absen} tidak hadir` : 'Belum ada catatan')}
    </div>
    <div class="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-4 items-start">
      <div class="space-y-4 min-w-0">
        <section class="apple-card p-4 sm:p-5"><h3 class="text-lg font-bold">Berapa kali melayani</h3><p class="text-sm opacity-75">Pilih nama untuk melihat tanggal dan posisinya.</p>
          ${st.serving.length ? pfListHtml(st.serving, 'allCount', st.total, st.avg, 'count') : `<p class="text-sm opacity-75 mt-3">Formasi ${label} belum diisi untuk tim ini.</p>`}</section>
        ${prayer.length ? `<section class="apple-card p-4 sm:p-5"><h3 class="text-lg font-bold">Ibadah doa</h3><p class="text-sm opacity-75">Persentase dari ${st.prayerTotal} ibadah doa bulan ini.</p>${pfListHtml(prayer, 'allPrayer', st.prayerTotal, 0, 'prayer')}</section>` : ''}
        ${abPerformanceHtml(v.mk, team?.pos)}
        ${pfTrendHtml(v.mk, team?.pos)}
        ${typeof ptBoardHtml === 'function' ? ptBoardHtml() : ''}
        ${typeof bdHallHtml === 'function' ? bdHallHtml() : ''}
      </div>
      <div class="space-y-4 min-w-0">
        <section class="apple-card p-4 sm:p-5"><h3 class="text-lg font-bold">Catat kehadiran</h3>
          ${pending.length ? `<ul class="pf-duties">${pending.map(x => `<li><span><b>${pfDate(x.s.date)}</b><small>${escapeHtml(pfPlace(x.s))}</small><small>${x.open ? `${x.open} dari ${x.n} belum dicatat` : 'Sudah lengkap'}</small></span><button onclick="openAttendanceModal('${escapeJsArg(x.s.id)}')" class="px-3.5 py-2 rounded-full text-xs font-bold shrink-0 ${x.open ? 'bg-rpGold text-[#090C11]' : 'bg-white/10 hover:bg-white/20'}">${x.open ? 'Isi' : 'Ubah'}</button></li>`).join('')}</ul>` : '<p class="text-sm opacity-75 mt-2">Kehadiran bisa diisi mulai hari ibadahnya.</p>'}</section>
        ${idle.length ? `<section class="apple-card p-4 sm:p-5"><h3 class="text-lg font-bold">Belum terjadwal</h3><p class="text-sm opacity-75">${idle.length} anggota tanpa tugas di ${label}.</p><div class="flex flex-wrap gap-1.5 mt-3">${idle.map(m => `<span class="px-3 py-1.5 rounded-full bg-white/10 text-xs font-semibold" style="overflow-wrap:anywhere">${escapeHtml(m.nickname || m.fullName)}</span>`).join('')}</div></section>` : ''}
        ${unknown.length && isRPM() ? `<section class="apple-card p-4 sm:p-5"><h3 class="text-lg font-bold">Nama perlu dicocokkan</h3><p class="text-sm opacity-75">Nama ini ada di formasi, tetapi tidak sama dengan nama panggilan di RP TEAM. Hitungannya bisa terpecah.</p><ul class="pf-duties">${unknown.map(r => `<li><span><b>${escapeHtml(r.name)}</b><small>${r.duties.map(d => escapeHtml(`${getIndonesianDateLabel(d.s.date).replace(/ \d{4}$/, '')} ${getBranchShortName(d.s.branchId)}`)).join(', ')}</small></span><button onclick="openMatchNameModal('${escapeJsArg(r.name)}')" class="px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold shrink-0">Cocokkan</button></li>`).join('')}</ul></section>` : ''}
      </div>
    </div>${note}</div>`;
}

function openPerformancePerson(key) {
  const v = pfView();
  const positions = isRPM() ? null : pfLeadTeams().flatMap(t => t.pos);
  if (!isRPM() && !positions.length && key !== pfMe()?.id) return;
  const st = pfMonthStats(v.mk, positions);
  const r = st.rows.find(x => x.key === key);
  if (!r) return;
  const att = pfAttendance(r);
  const months = pfMonths(v.mk).map(m => { const s = pfMonthStats(m, positions); return `${formatMonthKeyLabel(m)}: ${s.rows.find(x => x.key === key)?.count || 0}×`; });
  openModal(`${r.name}, ${formatMonthKeyLabel(v.mk)}`, `<div class="pf space-y-3 text-sm">
    <p><b>${r.count}×</b> melayani (${pfPct(r.count, st.total)} dari ${st.total} ibadah)${r.prayer ? ` dan <b>${r.prayer}×</b> di ibadah doa` : ''}.${att ? ` Kehadiran ${att.pct}, ${r.telat} kali terlambat, ${r.absen} kali tidak hadir.` : ''}</p>
    ${pfDutyListHtml(r.duties)}${months.length > 1 ? `<p class="opacity-75">${months.join(' · ')}</p>` : ''}${r.member ? abPersonHtml(r.member.id, v.mk) : ''}</div>`);
}

// ----- Kehadiran -----
function canRecordAttendance(sch) {
  return !!sch && !isGathering(sch) && sch.date <= isoDate(new Date()) && pfPeople(sch, pfLeadTeams().flatMap(t => t.pos)).length > 0;
}

function openAttendanceModal(schId) {
  const sch = (APP_STATE.schedules || []).find(s => s.id === schId);
  if (!canRecordAttendance(sch)) return showToast('Kehadiran diisi oleh RPM atau ketua tim, mulai hari ibadahnya.');
  const people = pfPeople(sch, pfLeadTeams().flatMap(t => t.pos));
  openModal('Catat kehadiran', `<div class="pf space-y-3 text-sm">
    <div class="flex flex-wrap items-center justify-between gap-2"><p><b>${pfDate(sch.date)}</b>, ${escapeHtml(pfPlace(sch))}</p>
      <button type="button" onclick="document.querySelectorAll('.pf-att').forEach(f=>{if(!f.querySelector(':checked'))f.querySelector('[value=hadir]').checked=true})" class="px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold">Sisanya hadir</button></div>
    <div>${people.map((p, i) => `<fieldset class="pf-att" data-key="${escapeHtml(p.key)}"><legend class="sr-only">Kehadiran ${escapeHtml(p.name)}</legend><span class="pf-who">${getMemberAvatarHtml(p.name, 'w-8 h-8 text-xs')}<span class="min-w-0"><b>${escapeHtml(p.name)}</b><small>${escapeHtml(p.positions.join(', '))}</small></span></span>
      <span class="pf-opts">${Object.entries(PF_STATUS).map(([k, t]) => `<label><input type="radio" name="att${i}" value="${k}" ${pfStatusOf(sch, p.key) === k ? 'checked' : ''} /><span>${t}</span></label>`).join('')}</span></fieldset>`).join('')}</div>
    <div class="flex justify-end gap-2 pt-3 border-t border-white/10"><button onclick="closeModal()" class="px-4 py-2 rounded-full bg-white/10 text-xs font-semibold">Batal</button><button onclick="saveAttendance('${escapeJsArg(schId)}')" class="gold-pill-btn px-5 py-2.5 rounded-full text-xs font-bold">Simpan kehadiran</button></div></div>`);
}

function saveAttendance(schId) {
  const sch = (APP_STATE.schedules || []).find(s => s.id === schId);
  if (!canRecordAttendance(sch)) return;
  const next = { ...(sch.attendance || {}) };
  document.querySelectorAll('.pf-att').forEach(f => { const c = f.querySelector(':checked'); if (c) next[f.dataset.key] = c.value; });
  sch.attendance = next;
  saveState();
  closeModal();
  renderCurrentView();
  showToast('Kehadiran tersimpan.');
}

// ----- Ketua tim (RPM) -----
function openTeamLeadsModal() {
  if (!isRPM()) return;
  const members = (APP_STATE.teamMembers || []).filter(m => !/^tim\s/i.test(m.nickname || '')).sort((a, b) => String(a.nickname).localeCompare(String(b.nickname)));
  openModal('Atur ketua tim', `<div class="pf space-y-3 text-sm"><p class="opacity-80">Ketua tim melihat rekap timnya dan mengisi kehadiran. Anggota lain hanya melihat catatannya sendiri.</p>
    <div class="space-y-2">${pfTeams().map(t => {
      const leads = members.filter(m => (m.leads || []).includes(t.id));
      return `<div class="p-3 rounded-xl bg-white/[0.06]"><div class="flex flex-wrap items-center justify-between gap-2"><b>${escapeHtml(t.name)}</b><select aria-label="Tambah ketua ${escapeHtml(t.name)}" onchange="setTeamLead(this.value,'${escapeJsArg(t.id)}',true)" class="px-3 py-2 rounded-xl bg-black/25 border border-white/15 text-xs max-w-full"><option value="">Tambah ketua</option>${members.filter(m => !leads.includes(m)).map(m => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.nickname || m.fullName)}</option>`).join('')}</select></div>
        <div class="flex flex-wrap gap-1.5 mt-2">${leads.map(m => `<button onclick="setTeamLead('${escapeJsArg(m.id)}','${escapeJsArg(t.id)}',false)" aria-label="Hapus ${escapeHtml(m.nickname)} dari ketua ${escapeHtml(t.name)}" class="px-3 py-1.5 rounded-full bg-rpGold text-[#090C11] text-xs font-bold">${escapeHtml(m.nickname || m.fullName)} ✕</button>`).join('') || '<span class="text-xs opacity-75">Belum ada ketua</span>'}</div></div>`;
    }).join('')}</div></div>`);
}

function setTeamLead(memberId, teamId, on) {
  const m = isRPM() && (APP_STATE.teamMembers || []).find(x => x.id === memberId);
  if (!m) return;
  m.leads = [...(m.leads || []).filter(x => x !== teamId), ...(on ? [teamId] : [])];
  saveState();
  renderCurrentView();
  openTeamLeadsModal();
}

// ----- Mencocokkan nama di formasi dengan RP TEAM (RPM) -----
function openMatchNameModal(name) {
  if (!isRPM()) return;
  const members = (APP_STATE.teamMembers || []).slice().sort((a, b) => String(a.nickname).localeCompare(String(b.nickname)));
  openModal(`Cocokkan "${name}"`, `<div class="space-y-3 text-sm"><label class="block"><span class="block font-bold mb-1.5">Anggota yang dimaksud</span><select id="pfMatch" class="w-full px-3.5 py-2.5 rounded-xl bg-black/25 border border-white/15"><option value="">Pilih anggota</option>${members.map(m => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.nickname)} (${escapeHtml(m.fullName || '')})</option>`).join('')}</select></label>
    <p class="opacity-80">Nama "${escapeHtml(name)}" di semua formasi yang sedang dimuat akan diganti dengan nama panggilan anggota ini.</p>
    <div class="flex justify-end gap-2 pt-3 border-t border-white/10"><button onclick="closeModal()" class="px-4 py-2 rounded-full bg-white/10 text-xs font-semibold">Batal</button><button onclick="applyMatchName('${escapeJsArg(name)}')" class="gold-pill-btn px-5 py-2.5 rounded-full text-xs font-bold">Ganti nama</button></div></div>`);
}

function applyMatchName(name) {
  const m = isRPM() && (APP_STATE.teamMembers || []).find(x => x.id === document.getElementById('pfMatch').value);
  if (!m?.nickname) return showToast('Pilih anggotanya dulu.');
  const old = name.trim().toLowerCase(), oldKey = `nama:${old}`;
  (APP_STATE.schedules || []).forEach(s => {
    Object.entries(s.assignments || {}).forEach(([pos, names]) => {
      if (Array.isArray(names) && names.some(n => String(n).trim().toLowerCase() === old)) s.assignments[pos] = [...new Set(names.map(n => String(n).trim().toLowerCase() === old ? m.nickname : n))];
    });
    if (s.attendance?.[oldKey]) { s.attendance = { [m.id]: s.attendance[oldKey], ...s.attendance }; delete s.attendance[oldKey]; }
  });
  saveState();
  closeModal();
  renderCurrentView();
  showToast(`"${name}" diganti menjadi ${m.nickname}.`);
}
