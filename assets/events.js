// Event non-ibadah (gathering, fellowship, meeting): tampil sebagai undangan, tanpa setlist, latihan, atau hitungan pelayanan.
// Disimpan di jadwal biasa dengan sch.isService = false, sch.sessionName (nama acara), dan sch.eventNote.
const EV_TYPES = ['ROYAL PRIESTHOOD GATHERING', 'ROYAL PRIESTHOOD FELLOWSHIP', 'WL MEETING', 'OTHER'];
const EV_SERVICE_TYPES = ['WEEK 1', 'WEEK 2', 'WEEK 3', 'WEEK 4', 'WEEK 5', 'KHUSUS', 'HARI RAYA', 'NATAL', 'DOA MALAM', 'DOA PAGI'];
// EVENT adalah label lama; jadwal lama dengan label ini juga dianggap undangan
const evIsEventType = label => label === 'EVENT' || EV_TYPES.includes(label);
const isGathering = s => !!s && (s.isService === undefined ? evIsEventType(s.weekLabel) : s.isService === false);
const getServiceSchedules = () => (APP_STATE.schedules || []).filter(s => !isGathering(s));

const evInvited = sch => [...new Map(Object.values(sch.assignments || {}).flat().map(n => String(n || '').trim()).filter(Boolean).map(n => [n.toLowerCase(), n])).values()];
const evTypeLabel = sch => ['EVENT', 'OTHER'].includes(sch.weekLabel) || !evIsEventType(sch.weekLabel) || sch.weekLabel === sch.sessionName ? '' : sch.weekLabel;
const evDay = sch => `${RP_DAY_NAMES[parseIsoDate(sch.date).getDay()]}, ${getIndonesianDateLabel(sch.date)}`;
const evPlace = sch => (APP_STATE.branches || []).find(b => b.id === sch.branchId)?.name || getBranchShortName(sch.branchId);

function evCalendarUrl(sch) {
  const [h, m] = (String(sch.time || '').match(/(\d{1,2})[.:](\d{2})/) || [0, 8, 0]).slice(1).map(Number);
  const day = parseIsoDate(sch.date);
  const stamp = hour => { const d = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, m); return `${isoDate(d).replace(/-/g, '')}T${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}00`; };
  return `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: 'TEMPLATE', text: sch.sessionName || 'Event Royal Priesthood', dates: `${stamp(h)}/${stamp(h + 2)}`, ctz: 'Asia/Jakarta', details: sch.eventNote || '', location: evPlace(sch) })}`;
}

// ----- Kartu undangan di beranda -----
function evInviteCardHtml(sch) {
  const names = evInvited(sch), type = evTypeLabel(sch);
  return `<div class="apple-card p-4 sm:p-5 border border-rpGold/30 space-y-3.5">
    <div>
      <div class="text-xs font-bold text-rpGold">UNDANGAN EVENT UNTUK ANDA</div>
      <h4 class="text-xl font-extrabold mt-1" style="overflow-wrap:anywhere">${escapeHtml(sch.sessionName)}</h4>
      ${type ? `<p class="text-sm opacity-80">${escapeHtml(type)}</p>` : ''}
      <p class="text-sm font-bold mt-2">${evDay(sch)}, ${escapeHtml(sch.time || '')}</p>
      <p class="text-sm opacity-80">${escapeHtml(evPlace(sch))}</p>
    </div>
    ${sch.eventNote ? `<p class="text-sm whitespace-pre-line" style="overflow-wrap:anywhere">${escapeHtml(sch.eventNote)}</p>` : ''}
    <details class="text-sm"><summary class="cursor-pointer font-bold">${names.length} orang diundang</summary><p class="opacity-80 mt-1.5" style="overflow-wrap:anywhere">${escapeHtml(names.join(', '))}</p></details>
    <a href="${escapeHtml(evCalendarUrl(sch))}" target="_blank" rel="noopener noreferrer" class="gold-pill-btn block text-center py-2.5 px-3 rounded-full text-xs font-bold">Simpan ke Google Calendar</a>
  </div>`;
}
function evInviteSectionHtml(duties) {
  const today = isoDate(new Date()), list = duties.map(d => d.schedule).filter(s => isGathering(s) && s.date >= today);
  return list.length ? `<section class="space-y-3.5"><div><h3 class="text-lg sm:text-xl font-extrabold tracking-tight">Undangan event (${list.length})</h3><p class="text-xs opacity-75">Pertemuan tim di luar jadwal ibadah</p></div>
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-start">${list.map(evInviteCardHtml).join('')}</div></section>` : '';
}

// ----- Kalender -----
function evSessionBody(sch) {
  const id = escapeJsArg(sch.id), names = evInvited(sch), rpm = isRPM();
  const cls = 'px-3 py-1.5 rounded-full text-xs font-bold';
  return `<div class="space-y-3 pt-1 text-sm">
    ${evTypeLabel(sch) ? `<p class="opacity-80">${escapeHtml(evTypeLabel(sch))}</p>` : ''}
    ${sch.eventNote ? `<p class="whitespace-pre-line" style="overflow-wrap:anywhere">${escapeHtml(sch.eventNote)}</p>` : ''}
    <div><div class="text-xs opacity-75 mb-1.5">Diundang (${names.length})</div><div class="flex flex-wrap gap-1 text-xs">${names.length ? renderMembersWithAvatars(names) : 'Belum ada yang diundang.'}</div></div>
    <div class="flex flex-wrap gap-1.5">
      <button onclick="evShare('${id}')" class="${cls} wa-green-btn">Kirim undangan WA</button>
      <a href="${escapeHtml(evCalendarUrl(sch))}" target="_blank" rel="noopener noreferrer" class="${cls} bg-white/10 hover:bg-white/20">Google Calendar</a>
      ${rpm ? `<button onclick="openEditScheduleModal('${id}')" class="${cls} bg-white/10 hover:bg-white/20">Edit event</button><button onclick="confirmDeleteScheduleSession('${id}')" class="${cls} bg-rose-500/20 hover:bg-rose-500/35 text-rose-300">Hapus</button>` : ''}
    </div></div>`;
}
function evShareText(sch) {
  const names = evInvited(sch);
  return `*UNDANGAN EVENT ROYAL PRIESTHOOD*\n\n*${sch.sessionName}*\n${evTypeLabel(sch) ? `${evTypeLabel(sch)}\n` : ''}\n🗓 ${evDay(sch)}\n🕖 ${sch.time || '-'}\n📍 ${evPlace(sch)}\n${sch.eventNote ? `\n${sch.eventNote}\n` : ''}${names.length ? `\nDiundang: ${names.length > 40 ? `${names.length} anggota tim` : names.join(', ')}\n` : ''}`;
}
function evShare(id) {
  const sch = (APP_STATE.schedules || []).find(s => s.id === id);
  if (sch) window.open(`https://wa.me/?text=${encodeURIComponent(evShareText(sch))}`, '_blank', 'noopener,noreferrer');
}

// ----- Formulir jadwal: jenis dan pilihan ibadah atau bukan -----
function evTypeFieldsHtml(label, service) {
  const opt = w => `<option value="${escapeHtml(w)}" ${w === label ? 'selected' : ''}>${escapeHtml(w)}</option>`;
  const extra = label && !EV_TYPES.includes(label) && !EV_SERVICE_TYPES.includes(label) ? [label] : [];
  return `<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
    <div><label for="sessWeek" class="block text-xs font-semibold mb-1">Jenis / Label</label>
      <select id="sessWeek" onchange="evSetMode(!evIsEventType(this.value))" class="w-full px-3.5 py-2 rounded-xl bg-black/25 border border-white/15"><optgroup label="Ibadah">${[...EV_SERVICE_TYPES, ...extra.filter(x => !evIsEventType(x))].map(opt).join('')}</optgroup><optgroup label="Event">${[...extra.filter(evIsEventType), ...EV_TYPES].map(opt).join('')}</optgroup></select></div>
    <fieldset><legend class="block text-xs font-semibold mb-1">Apakah ini ibadah?</legend><div class="pf pf-opts">${[['1', 'Ibadah'], ['0', 'Bukan ibadah']].map(([v, t]) => `<label><input type="radio" name="sessMode" value="${v}" ${(v === '1') === service ? 'checked' : ''} onchange="evApplyMode()" /><span>${t}</span></label>`).join('')}</div></fieldset>
  </div>`;
}
const evFormIsService = () => document.querySelector('input[name=sessMode]:checked')?.value !== '0';
function evSetMode(service) {
  document.querySelector(`input[name=sessMode][value="${service ? 1 : 0}"]`).checked = true;
  evApplyMode();
}
function evApplyMode() {
  const service = evFormIsService();
  document.querySelectorAll('#modalBody [data-for]').forEach(el => { el.hidden = (el.dataset.for === 'service') !== service; });
}
const evBoth = (service, event) => `<span data-for="service">${service}</span><span data-for="event">${event}</span>`;

function evNameAndNoteHtml(sch, part) {
  const cls = 'w-full px-3.5 py-2 rounded-xl bg-black/25 border border-white/15';
  if (part === 'name') return `<div><label for="sessName" class="block text-xs font-semibold mb-1">${evBoth('Nama Sesi / Ibadah', 'Nama acara')}</label><input id="sessName" type="text" maxlength="120" value="${escapeHtml(sch.sessionName || '')}" placeholder="Contoh: Ibadah Raya 1 atau WL Meeting Januari" class="${cls}" /></div>`;
  return `<div data-for="service"><label for="sessRehearsal" class="block text-xs font-semibold mb-1">Catatan Jadwal Latihan (Rehearsal)</label><input id="sessRehearsal" type="text" value="${escapeHtml(sch.rehearsalNote || '')}" placeholder="Contoh: Kamis 19.00 WIB di Ruang Ibadah Putat" class="${cls}" /></div>
    <div data-for="event"><label for="sessNote" class="block text-xs font-semibold mb-1">Keterangan undangan (boleh kosong)</label><textarea id="sessNote" rows="3" maxlength="600" placeholder="Contoh: ruangan, agenda, atau yang perlu dibawa" class="${cls}">${escapeHtml(sch.eventNote || '')}</textarea></div>`;
}
function evTeamHeadHtml() {
  return `<div class="flex flex-wrap items-center justify-between gap-2 mb-1.5"><span class="text-xs font-semibold">${evBoth('Tim yang bertugas', 'Siapa yang diundang')}</span><button type="button" data-for="event" onclick="evPickEveryone(this)" class="px-3.5 py-2 rounded-full bg-rpGold text-[#090C11] text-xs font-bold">Undang seluruh tim</button></div>`;
}
// Anggota yang posisinya tidak ada di daftar formasi (misalnya Service Coordinator) tetap bisa diundang ke event
function evOthersRowHtml(assignments) {
  const shown = new Set((APP_STATE.servicePositions || []).filter(p => p !== 'Service Coordinator'));
  const list = (APP_STATE.teamMembers || []).filter(m => m.nickname && !(m.positions || []).some(p => shown.has(p)));
  const picked = new Set(Object.values(assignments || {}).flat());
  return list.length ? `<div class="apple-card-soft p-3 space-y-1.5" data-pos="Lainnya" data-for="event">${evPosHeadHtml('Lainnya')}<div class="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">${list.map(m => `<label class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs cursor-pointer"><input type="checkbox" name="pos_lainnya" value="${escapeHtml(m.nickname)}" ${picked.has(m.nickname) ? 'checked' : ''} class="accent-amber-400 rounded" /><span>${escapeHtml(m.nickname)}</span></label>`).join('')}</div></div>` : '';
}
function evFormAssignments() {
  const others = evFormIsService() ? [] : [...document.querySelectorAll('input[name=pos_lainnya]:checked')].map(b => b.value);
  return { ...collectPositionMultiSelectRows(), ...(others.length ? { Lainnya: others } : {}) };
}
// Nilai formulir yang sama untuk buat baru dan edit; null bila belum lengkap
function evReadForm() {
  const isService = evFormIsService(), sessionName = document.getElementById('sessName').value.trim(), assignments = evFormAssignments();
  if (!isService && !sessionName) { showToast('Tulis nama acaranya.'); document.getElementById('sessName').focus(); return null; }
  if (!isService && !Object.values(assignments).some(a => a.length)) { showToast('Pilih siapa yang diundang.'); return null; }
  return { isService, sessionName, assignments, weekLabel: document.getElementById('sessWeek').value, rehearsalNote: isService ? document.getElementById('sessRehearsal').value.trim() : '', eventNote: isService ? '' : document.getElementById('sessNote').value.trim() };
}

// ----- Pilih semua per kategori -----
function evPosHeadHtml(pos) {
  return `<div class="flex items-center justify-between gap-2"><span class="text-xs font-bold text-rpGold">${escapeHtml(pos)} <span data-count class="opacity-80 font-semibold"></span></span><button type="button" data-all onclick="evToggleAll(this)" class="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold"></button></div>`;
}
function evSyncPos(card) {
  const boxes = [...card.querySelectorAll('input[type=checkbox]')], n = boxes.filter(b => b.checked).length, all = boxes.length > 0 && n === boxes.length;
  card.querySelector('[data-count]').textContent = n ? `(${n} dipilih)` : '';
  const btn = card.querySelector('[data-all]');
  btn.textContent = all ? 'Batal semua' : 'Pilih semua';
  btn.setAttribute('aria-label', `${btn.textContent} ${card.dataset.pos}`);
}
function evToggleAll(btn) {
  const card = btn.closest('[data-pos]'), boxes = [...card.querySelectorAll('input[type=checkbox]')], on = boxes.some(b => !b.checked);
  boxes.forEach(b => { b.checked = on; });
  evSyncPos(card);
}
function evPickEveryone() {
  document.querySelectorAll('#modalBody [data-pos]').forEach(card => { card.querySelectorAll('input[type=checkbox]').forEach(b => { b.checked = true; }); evSyncPos(card); });
  showToast(`${evInvited({ assignments: evFormAssignments() }).length} orang dipilih.`);
}
// Dipanggil setelah formulir terpasang di modal
function evInitForm() {
  evApplyMode();
  document.querySelectorAll('#modalBody [data-pos]').forEach(card => { evSyncPos(card); card.addEventListener('change', () => evSyncPos(card)); });
}
