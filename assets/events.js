// Event non-ibadah (gathering, fellowship, meeting): tampil sebagai undangan, tanpa setlist, latihan, atau hitungan pelayanan.
// Disimpan di jadwal biasa dengan sch.isService = false, sch.sessionName (nama acara), dan sch.eventNote.
// Bentuk acara: sch.eventMode = 'online' (sch.meetingLink) atau 'offline' (sch.eventPlace; kosong = nama cabang).
const EV_TYPES = ['ROYAL PRIESTHOOD GATHERING', 'ROYAL PRIESTHOOD FELLOWSHIP', 'WL MEETING', 'OTHER'];
const EV_SERVICE_TYPES = ['WEEK 1', 'WEEK 2', 'WEEK 3', 'WEEK 4', 'WEEK 5', 'KHUSUS', 'HARI RAYA', 'NATAL', 'DOA MALAM', 'DOA PAGI'];
// EVENT adalah label lama; jadwal lama dengan label ini juga dianggap undangan
const evIsEventType = label => label === 'EVENT' || EV_TYPES.includes(label);
const isGathering = s => !!s && (s.isService === undefined ? evIsEventType(s.weekLabel) : s.isService === false);
const getServiceSchedules = () => (APP_STATE.schedules || []).filter(s => !isGathering(s));

const evInvited = sch => [...new Map(Object.values(sch.assignments || {}).flat().map(n => String(n || '').trim()).filter(Boolean).map(n => [n.toLowerCase(), n])).values()];
const evTypeLabel = sch => ['EVENT', 'OTHER'].includes(sch.weekLabel) || !evIsEventType(sch.weekLabel) || sch.weekLabel === sch.sessionName ? '' : sch.weekLabel;
const evDay = sch => `${RP_DAY_NAMES[parseIsoDate(sch.date).getDay()]}, ${getIndonesianDateLabel(sch.date)}`;
const evBranchName = sch => (APP_STATE.branches || []).find(b => b.id === sch.branchId)?.name || getBranchShortName(sch.branchId);
const evOnline = sch => sch.eventMode === 'online' && !!sch.meetingLink;
function evMeetingApp(url) {
  const u = String(url || '').toLowerCase();
  if (u.includes('zoom.')) return 'Zoom';
  if (u.includes('meet.google.')) return 'Google Meet';
  if (u.includes('teams.')) return 'Microsoft Teams';
  return 'meeting online';
}
const evPlace = sch => evOnline(sch) ? `Online lewat ${evMeetingApp(sch.meetingLink)}` : (sch.eventPlace || evBranchName(sch));
const evJoinLabel = sch => `Gabung ${evMeetingApp(sch.meetingLink)}`;
const evJoinHtml = (sch, cls) => evOnline(sch) ? `<a href="${escapeHtml(sch.meetingLink)}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()" class="${cls}">${evJoinLabel(sch)}</a>` : '';

// Keterangan ditulis dengan format WhatsApp (*tebal*, _miring_, ~coret~); di aplikasi tampil sama, link bisa diklik
function evRichText(text) {
  const fmt = t => escapeHtml(t)
    .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/g, '$1<strong>$2</strong>')
    .replace(/(^|[\s(])_([^_\n]+)_(?=[\s).,!?:;]|$)/g, '$1<em>$2</em>')
    .replace(/(^|[\s(])~([^~\n]+)~(?=[\s).,!?:;]|$)/g, '$1<s>$2</s>');
  return String(text || '').split(/(https?:\/\/[^\s<>"']+)/g).map((part, i) => i % 2
    ? `<a href="${escapeHtml(part)}" target="_blank" rel="noopener noreferrer" class="underline font-semibold break-all">${escapeHtml(part)}</a>`
    : fmt(part)).join('');
}
const evNoteHtml = sch => sch.eventNote ? `<div data-no-i18n class="text-sm whitespace-pre-line leading-relaxed" style="overflow-wrap:anywhere">${evRichText(sch.eventNote)}</div>` : '';

function evCalendarUrl(sch) {
  const [h, m] = (String(sch.time || '').match(/(\d{1,2})[.:](\d{2})/) || [0, 8, 0]).slice(1).map(Number);
  const day = parseIsoDate(sch.date);
  const stamp = hour => { const d = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, m); return `${isoDate(d).replace(/-/g, '')}T${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}00`; };
  const details = [evOnline(sch) ? `Link ${evMeetingApp(sch.meetingLink)}: ${sch.meetingLink}` : '', sch.eventNote || ''].filter(Boolean).join('\n\n');
  return `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: 'TEMPLATE', text: sch.sessionName || 'Event Royal Priesthood', dates: `${stamp(h)}/${stamp(h + 2)}`, ctz: 'Asia/Jakarta', details, location: evOnline(sch) ? sch.meetingLink : evPlace(sch) })}`;
}

// ----- Kartu undangan di beranda -----
function evInviteCardHtml(sch) {
  const names = evInvited(sch), type = evTypeLabel(sch), fresh = evUnseen().some(x => x.id === sch.id);
  return `<div id="ev-${escapeHtml(sch.id)}" class="apple-card p-4 sm:p-5 border border-rpGold/30 space-y-3.5">
    <div>
      <div class="flex items-center gap-2 text-xs font-bold text-rpGold"><span>UNDANGAN EVENT UNTUK ANDA</span>${fresh ? '<span class="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px]">BARU</span>' : ''}</div>
      <h4 class="text-xl font-extrabold mt-1" style="overflow-wrap:anywhere">${escapeHtml(sch.sessionName)}</h4>
      ${type ? `<p class="text-sm opacity-80">${escapeHtml(type)}</p>` : ''}
      <p class="text-sm font-bold mt-2">${evDay(sch)}, ${escapeHtml(sch.time || '')}</p>
      <p class="text-sm opacity-80">${escapeHtml(evPlace(sch))}</p>
    </div>
    ${evNoteHtml(sch)}
    <details class="text-sm"><summary class="cursor-pointer font-bold">${names.length} orang diundang</summary><p class="opacity-80 mt-1.5" style="overflow-wrap:anywhere">${escapeHtml(names.join(', '))}</p></details>
    <div class="grid gap-2">
      ${evJoinHtml(sch, 'wa-green-btn block text-center py-2.5 px-3 rounded-full text-xs font-bold')}
      <a href="${escapeHtml(evCalendarUrl(sch))}" target="_blank" rel="noopener noreferrer" class="${evOnline(sch) ? 'bg-white/10 hover:bg-white/20' : 'gold-pill-btn'} block text-center py-2.5 px-3 rounded-full text-xs font-bold">Simpan ke Google Calendar</a>
    </div>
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
    ${evJoinHtml(sch, 'wa-green-btn inline-flex px-4 py-2 rounded-full text-xs font-bold')}
    ${evNoteHtml(sch)}
    <div><div class="text-xs opacity-75 mb-1.5">Diundang (${names.length})</div><div class="flex flex-wrap gap-1 text-xs">${names.length ? renderMembersWithAvatars(names) : 'Belum ada yang diundang.'}</div></div>
    <div class="flex flex-wrap gap-1.5">
      <button onclick="evShare('${id}')" class="${cls} wa-green-btn">Kirim undangan WA</button>
      <button onclick="evCopy('${id}')" class="${cls} bg-white/10 hover:bg-white/20">Salin undangan</button>
      <a href="${escapeHtml(evCalendarUrl(sch))}" target="_blank" rel="noopener noreferrer" class="${cls} bg-white/10 hover:bg-white/20">Google Calendar</a>
      ${rpm ? `<button onclick="openEditScheduleModal('${id}')" class="${cls} bg-white/10 hover:bg-white/20">Edit event</button><button onclick="confirmDeleteScheduleSession('${id}')" class="${cls} bg-rose-500/20 hover:bg-rose-500/35 text-rose-300">Hapus</button>` : ''}
    </div></div>`;
}
function evShareText(sch) {
  const names = evInvited(sch);
  const where = evOnline(sch) ? `💻 Online lewat ${evMeetingApp(sch.meetingLink)}\n🔗 ${sch.meetingLink}` : `📍 ${evPlace(sch)}`;
  return [
    '*UNDANGAN EVENT ROYAL PRIESTHOOD*',
    '',
    `*${sch.sessionName}*${evTypeLabel(sch) ? `\n${evTypeLabel(sch)}` : ''}`,
    '',
    `🗓 ${evDay(sch)}\n🕖 ${sch.time || '-'}\n${where}`,
    ...(sch.eventNote ? ['', sch.eventNote.trim()] : []),
    ...(names.length ? ['', `Diundang: ${names.length > 40 ? `${names.length} anggota tim` : names.join(', ')}`] : []),
    '',
    `Detail di aplikasi: ${location.origin}`
  ].join('\n');
}
const evFind = id => (APP_STATE.schedules || []).find(s => s.id === id);
function evShare(id) {
  const sch = evFind(id);
  if (sch) window.open(`https://wa.me/?text=${encodeURIComponent(evShareText(sch))}`, '_blank', 'noopener,noreferrer');
}
async function evCopy(id) {
  const sch = evFind(id);
  if (!sch) return;
  const text = evShareText(sch);
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const t = Object.assign(document.createElement('textarea'), { value: text });
    t.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(t);
    t.select();
    document.execCommand('copy');
    t.remove();
  }
  showToast('Undangan disalin. Tempel di WhatsApp atau aplikasi lain.');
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
const evFormMode = () => document.querySelector('input[name=evMode]:checked')?.value || 'offline';
function evApplyMode() {
  const service = evFormIsService(), mode = evFormMode();
  document.querySelectorAll('#modalBody [data-for]').forEach(el => { el.hidden = (el.dataset.for === 'service') !== service; });
  document.querySelectorAll('#modalBody [data-mode]').forEach(el => { el.hidden = el.dataset.mode !== mode; });
}
const evBoth = (service, event) => `<span data-for="service">${service}</span><span data-for="event">${event}</span>`;

function evNameAndNoteHtml(sch, part) {
  const cls = 'w-full px-3.5 py-2 rounded-xl bg-black/25 border border-white/15';
  if (part === 'name') return `<div><label for="sessName" class="block text-xs font-semibold mb-1">${evBoth('Nama Sesi / Ibadah', 'Nama acara')}</label><input id="sessName" type="text" maxlength="120" value="${escapeHtml(sch.sessionName || '')}" placeholder="Contoh: Ibadah Raya 1 atau WL Meeting Januari" class="${cls}" /></div>`;
  return `<div data-for="service"><label for="sessRehearsal" class="block text-xs font-semibold mb-1">Catatan Jadwal Latihan (Rehearsal)</label><input id="sessRehearsal" type="text" value="${escapeHtml(sch.rehearsalNote || '')}" placeholder="Contoh: Kamis 19.00 WIB di Ruang Ibadah Putat" class="${cls}" /></div>
    <div data-for="event" class="space-y-3">
      <fieldset><legend class="block text-xs font-semibold mb-1">Bentuk acara</legend><div class="pf pf-opts">${[['offline', 'Offline (tatap muka)'], ['online', 'Online']].map(([v, t]) => `<label><input type="radio" name="evMode" value="${v}" ${(sch.eventMode === 'online') === (v === 'online') ? 'checked' : ''} onchange="evApplyMode()" /><span>${t}</span></label>`).join('')}</div></fieldset>
      <div data-mode="online"><label for="evLink" class="block text-xs font-semibold mb-1">Link meeting (Zoom / Google Meet)</label><input id="evLink" type="url" inputmode="url" value="${escapeHtml(sch.meetingLink || '')}" placeholder="https://zoom.us/j/... atau https://meet.google.com/..." class="${cls}" /></div>
      <div data-mode="offline"><label for="evPlace" class="block text-xs font-semibold mb-1">Nama tempat</label><input id="evPlace" type="text" maxlength="120" value="${escapeHtml(sch.eventPlace || '')}" placeholder="Contoh: Ruang 106, Graha Pemulihan Putat" class="${cls}" /><p class="text-[11px] opacity-70 mt-1">Bila kosong, dipakai nama cabang. Jamnya diisi di kolom jam di atas.</p></div>
    </div>
    <div data-for="event"><label for="sessNote" class="block text-xs font-semibold mb-1">Keterangan undangan (boleh kosong)</label><textarea id="sessNote" rows="5" maxlength="1500" placeholder="Contoh: agenda atau yang perlu dibawa. Bisa memakai *tebal* dan _miring_ seperti di WhatsApp." class="${cls}">${escapeHtml(sch.eventNote || '')}</textarea></div>`;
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
  const eventMode = isService ? '' : evFormMode(), meetingLink = eventMode === 'online' ? document.getElementById('evLink').value.trim() : '';
  if (eventMode === 'online' && !/^https:\/\/[^\s.]+\.[^\s]+$/i.test(meetingLink)) { showToast('Tempel link meeting lengkap, diawali https://'); document.getElementById('evLink').focus(); return null; }
  return { isService, sessionName, assignments, weekLabel: document.getElementById('sessWeek').value, rehearsalNote: isService ? document.getElementById('sessRehearsal').value.trim() : '', eventNote: isService ? '' : document.getElementById('sessNote').value.trim(),
    eventMode, meetingLink, eventPlace: eventMode === 'offline' ? document.getElementById('evPlace').value.trim() : '' };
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

// ----- Notifikasi undangan baru: muncul saat anggota membuka aplikasi -----
// Undangan yang sudah dilihat dicatat per akun di perangkat ini
const evSeenKey = () => `RP_EV_SEEN:${String(APP_STATE.currentUser?.email || '').toLowerCase()}`;
function evSeen() { try { return new Set(JSON.parse(localStorage.getItem(evSeenKey()) || '[]')); } catch { return new Set(); } }
function evMarkSeen(ids) {
  const seen = evSeen();
  ids.forEach(id => seen.add(id));
  try { localStorage.setItem(evSeenKey(), JSON.stringify([...seen].slice(-300))); } catch {}
}
function evUnseen() {
  if (!APP_STATE.currentUser?.isLoggedIn) return [];
  const today = isoDate(new Date()), seen = evSeen();
  return (APP_STATE.schedules || []).filter(s => isGathering(s) && s.date >= today && !seen.has(s.id) && getMyPositions(s).length)
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}
function evNoticeClose(markSeen) {
  const box = document.getElementById('evNotice');
  if (!box) return;
  if (markSeen) evMarkSeen(box.dataset.ids.split(','));
  else window.__evNoticeLater = box.dataset.ids;
  box.remove();
}
function evNoticeOpen() {
  const first = document.getElementById('evNotice')?.dataset.ids.split(',')[0];
  evNoticeClose(true);
  navigateTo('weekly');
  setTimeout(() => document.getElementById(`ev-${first}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 350);
}
function evCheckNotice() {
  const modalOpen = !document.getElementById('appModal')?.classList.contains('hidden');
  if (!window.__hasLoadedCloudData || modalOpen || document.getElementById('evNotice') || document.getElementById('anPopup')) return;
  const list = evUnseen(), ids = list.map(s => s.id).join(',');
  if (!list.length || window.__evNoticeLater === ids) return;
  document.getElementById('pwaNotice')?.remove(); window.__pwaNoticeShown = false; document.getElementById('pushNotice')?.remove(); window.__pushNoticeShown = false;
  document.body.insertAdjacentHTML('beforeend', `<div id="evNotice" data-ids="${escapeHtml(ids)}" role="status" class="no-print fixed left-3 right-3 sm:left-5 sm:right-auto bottom-5 z-[45] sm:w-[380px] apple-card p-4 shadow-2xl border border-rpGold/50 space-y-3">
    <div class="flex items-start gap-3">
      <span class="text-2xl" aria-hidden="true">🔔</span>
      <div class="min-w-0 flex-1"><div class="font-bold">Undangan baru untuk Anda (${list.length})</div>
        <ul class="text-sm mt-1 space-y-1">${list.slice(0, 3).map(s => `<li><b data-no-i18n>${escapeHtml(s.sessionName)}</b><span class="block text-xs opacity-80">${evDay(s)}, ${escapeHtml(s.time || '')}${evOnline(s) ? ' • Online' : ''}</span></li>`).join('')}</ul>
        ${list.length > 3 ? `<div class="text-xs opacity-75 mt-1">dan ${list.length - 3} lainnya</div>` : ''}</div>
      <button onclick="evNoticeClose(false)" aria-label="Tutup" class="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 shrink-0 text-sm font-bold">✕</button>
    </div>
    <div class="flex gap-2"><button onclick="evNoticeOpen()" class="gold-pill-btn flex-1 px-4 py-2.5 rounded-full text-xs font-bold">Lihat undangan</button><button onclick="evNoticeClose(true)" class="px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold">Tandai sudah dibaca</button></div>
  </div>`);
}
setInterval(evCheckNotice, 3000);
