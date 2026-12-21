// Profil anggota yang lebih lengkap: papan ucapan ulang tahun & catatan, koleksi kudos, badge.
// Data papan diambil dari /api/points?view=profile&id=<memberId> (terlihat semua anggota yang login).
window.__prof = window.__prof || {};
const prIsEn = () => typeof i18nLang === 'string' && i18nLang === 'en';
const prMember = id => (APP_STATE.teamMembers || []).find(m => m.id === id);
const prName = m => (m && (m.nickname || m.fullName)) || 'Anggota';

function prLoad(id, force) {
  const s = window.__prof[id] || (window.__prof[id] = {});
  if (!APP_STATE.currentUser?.isLoggedIn || s.loading || (!force && s.at && Date.now() - s.at < 60000)) return;
  s.loading = true; s.err = '';
  fetch(`/api/points?view=profile&id=${encodeURIComponent(id)}`).then(r => r.json()).then(j => {
    if (!j.success) throw new Error(j.message || '');
    Object.assign(s, { data: j, at: Date.now() });
  }).catch(e => { s.err = e.message || 'Papan profil belum bisa dimuat.'; }).finally(() => { s.loading = false; prRefresh(id); });
}
function prDate(iso) {
  const d = new Date(iso);
  return isNaN(d) ? '' : d.toLocaleDateString(prIsEn() ? 'en-GB' : 'id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}
function prAvatar(id, size = 'w-8 h-8') {
  const m = prMember(id);
  return `<img src="${escapeHtml(getMemberPhotoUrl(m || {}, prName(m)))}" alt="" class="${size} rounded-full object-cover border-rpGold/40 shrink-0 ${/border-2/.test(size) ? '' : 'border'}" onerror="this.src='${escapeHtml(getMemberAvatarFallbackUrl(prName(m)))}'" />`;
}

// ----- Papan: ucapan ulang tahun + catatan, dalam bentuk kartu tempel -----
function prCard(x) {
  const wish = x.kind === 'wish';
  return `<li class="pr-note ${wish ? 'is-wish' : ''}">
    <div class="flex items-center gap-2">${prAvatar(x.from, 'w-7 h-7')}
      <span class="min-w-0 flex-1"><b class="block truncate text-xs" data-no-i18n>${escapeHtml(x.fromName)}</b><small class="opacity-70"><span>${wish ? '🎂 Ucapan ulang tahun' : '📝 Catatan'}</span> • <span>${escapeHtml(prDate(x.at))}</span></small></span>
      ${x.canDelete ? `<button onclick="prDelete('${escapeJsArg(x.id)}')" class="pr-del" aria-label="Hapus" title="Hapus">✕</button>` : ''}</div>
    <p class="mt-1.5 whitespace-pre-wrap text-sm" data-no-i18n>${escapeHtml(x.msg)}</p>
    ${x.scheduled ? '<p class="mt-1 text-[11px] text-rpGold font-semibold">Tampil untuk tim pada hari ulang tahunnya</p>' : ''}
  </li>`;
}
function prBoardHtml(id) {
  const s = window.__prof[id] || {}, d = s.data, m = prMember(id);
  const me = typeof funMe === 'function' ? funMe() : null;
  if (!APP_STATE.currentUser?.isLoggedIn) return '<p class="text-xs opacity-70">Masuk dengan Google untuk melihat papan ucapan & catatan.</p>';
  const bday = typeof funBirthdays === 'function' ? funBirthdays().find(x => x.m.id === id) : null;
  const sentWish = (window.__wish?.data?.sent || []).some(x => x.to === id);
  const compose = me && me.id !== id ? `<div class="pr-compose space-y-2">
      <label for="prNote_${escapeHtml(id)}" class="text-xs font-bold"><span>Tulis catatan untuk</span> <span data-no-i18n>${escapeHtml(prName(m))}</span></label>
      <textarea id="prNote_${escapeHtml(id)}" rows="2" maxlength="300" placeholder="Terima kasih, semangat, atau doa untuknya…" class="w-full px-3.5 py-2 rounded-xl bg-black/25 border border-white/15 text-sm focus:border-rpGold focus:outline-none"></textarea>
      <p id="prErr_${escapeHtml(id)}" class="hidden p-2.5 rounded-xl bg-rose-500/20 text-xs" role="alert"></p>
      <div class="flex flex-wrap items-center justify-end gap-2">
        ${bday && !sentWish ? `<button onclick="openWishModal('${escapeJsArg(id)}', ${bday.days})" class="px-3.5 py-1.5 rounded-full bg-rpGold/15 text-rpGold hover:bg-rpGold/25 text-xs font-bold">🎂 Kirim ucapan ulang tahun</button>` : ''}
        <button id="prSend_${escapeHtml(id)}" onclick="prSendNote('${escapeJsArg(id)}')" class="gold-pill-btn px-4 py-1.5 rounded-full text-xs font-bold">📌 Tempel catatan</button>
      </div></div>` : '';
  if (!d) return `${compose}<p class="text-xs opacity-70">${s.err ? escapeHtml(s.err) : 'Memuat papan…'}</p>`;
  const items = [...d.wishes, ...d.notes].sort((a, b) => String(b.at).localeCompare(String(a.at)));
  return `${compose}
    ${items.length ? `<ul class="pr-board">${items.map(prCard).join('')}</ul>` : '<p class="text-xs opacity-70 text-center py-4">Belum ada ucapan atau catatan. Jadilah yang pertama menyemangati!</p>'}`;
}
function prKudosHtml(id) {
  const s = window.__prof[id] || {}, d = s.data;
  if (!APP_STATE.currentUser?.isLoggedIn) return '<p class="text-xs opacity-70">Masuk dengan Google untuk melihat kudos.</p>';
  if (!d) return `<p class="text-xs opacity-70">${s.err ? escapeHtml(s.err) : 'Memuat kudos…'}</p>`;
  if (!d.kudos.length) return '<p class="text-xs opacity-70 text-center py-4">Belum ada kudos. Kudos diberikan rekan setelah melayani bersama.</p>';
  const sch = new Map((APP_STATE.schedules || []).map(x => [x.id, x]));
  return `<div class="pr-kudos-sum"><b>💛 ${d.counts.kudos}</b> <span>kudos dari</span> <b>${d.counts.givers}</b> <span>rekan</span></div>
    <ul class="space-y-2">${d.kudos.map(k => {
      const sv = sch.get(k.schId);
      return `<li class="kd-item flex gap-2.5">${prAvatar(k.from, 'w-7 h-7')}<div class="min-w-0 flex-1">
        <b data-no-i18n>${escapeHtml(k.fromName)}</b> <span class="opacity-70 text-[11px]">• ${escapeHtml(sv ? `${sv.dateLabel} • ${getBranchShortName(sv.branchId)}` : prDate(k.at))}</span>
        ${k.msg ? `<p class="mt-0.5" data-no-i18n>“${escapeHtml(k.msg)}”</p>` : ''}</div></li>`;
    }).join('')}</ul>`;
}

// ----- Tab di modal profil -----
const PR_TABS = [['profil', 'Profil'], ['board', 'Papan'], ['kudos', 'Kudos'], ['badge', 'Badge']];
function prTabsHtml(id, active) {
  const c = window.__prof[id]?.data?.counts;
  const n = { board: c ? c.wishes + c.notes : 0, kudos: c ? c.kudos : 0 };
  return `<div class="pr-tabs" role="tablist">${PR_TABS.map(([k, label]) => `<button role="tab" data-pr-tab="${k}" aria-selected="${k === active}" onclick="prTab('${escapeJsArg(id)}', '${k}')"><span>${label}</span>${n[k] ? `<span class="pr-count">${n[k]}</span>` : ''}</button>`).join('')}</div>`;
}
function prTab(id, tab) {
  window.__profTab = tab;
  const root = document.querySelector(`[data-pr-root="${CSS.escape(id)}"]`);
  if (!root) return;
  root.querySelectorAll('[data-pr-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.prTab === tab)));
  root.querySelectorAll('[data-pr-panel]').forEach(p => p.classList.toggle('hidden', p.dataset.prPanel !== tab));
  if (tab === 'board' || tab === 'kudos') prLoad(id);
}
function prRefresh(id) {
  const root = document.querySelector(`[data-pr-root="${CSS.escape(id)}"]`);
  if (!root) return;
  const tabs = root.querySelector('.pr-tabs');
  if (tabs) tabs.outerHTML = prTabsHtml(id, window.__profTab || 'profil');
  const draft = document.getElementById(`prNote_${id}`)?.value || '';
  const b = root.querySelector('[data-pr-panel="board"]'), k = root.querySelector('[data-pr-panel="kudos"]');
  if (b) b.innerHTML = prBoardHtml(id);
  if (k) k.innerHTML = prKudosHtml(id);
  const ta = document.getElementById(`prNote_${id}`);
  if (ta && draft) ta.value = draft;
}
async function prSendNote(id) {
  const ta = document.getElementById(`prNote_${id}`), btn = document.getElementById(`prSend_${id}`), err = document.getElementById(`prErr_${id}`);
  const msg = (ta?.value || '').trim();
  const fail = t => { err.textContent = t; err.classList.remove('hidden'); btn.disabled = false; btn.textContent = '📌 Tempel catatan'; };
  if (!msg) return fail('Tulis catatannya dulu.');
  btn.disabled = true; btn.textContent = 'Menempel…';
  try {
    const r = await fetch('/api/points', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'note', to: id, msg }) });
    const j = await r.json().catch(() => ({}));
    if (!j.success) return fail(j.message || 'Catatan belum tersimpan. Coba lagi.');
    ta.value = '';
    Object.assign(window.__prof[id] || (window.__prof[id] = {}), { data: j, at: Date.now() });
    prRefresh(id);
    if (typeof rpCelebrate === 'function') rpCelebrate('📝');
    showToast('Catatan tertempel di papan.');
  } catch { fail('Catatan belum tersimpan. Periksa koneksi lalu coba lagi.'); }
}
async function prDelete(itemId) {
  if (!confirm(prIsEn() ? 'Delete this from the board?' : 'Hapus dari papan?')) return;
  try {
    const r = await fetch('/api/points', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'board-del', id: itemId }) });
    const j = await r.json().catch(() => ({}));
    if (!j.success) return showToast(j.message || 'Belum bisa dihapus.');
    Object.assign(window.__prof[j.member.id] || (window.__prof[j.member.id] = {}), { data: j, at: Date.now() });
    if (window.__wish) window.__wish.at = 0;
    prRefresh(j.member.id);
    showToast('Dihapus dari papan.');
  } catch { showToast('Belum bisa dihapus. Periksa koneksi.'); }
}
// Hero profil: foto, nama, posisi, info ulang tahun
function prHeroHtml(m) {
  const b = typeof funBirthdays === 'function' ? funBirthdays().find(x => x.m.id === m.id) : null;
  return `<div class="pr-hero">${prAvatar(m.id, 'w-16 h-16 sm:w-20 sm:h-20 border-2')}
    <div class="min-w-0 flex-1"><div class="text-lg sm:text-xl font-extrabold truncate" data-no-i18n>${escapeHtml(prName(m))}</div>
      <div class="text-xs opacity-75 truncate" data-no-i18n>${escapeHtml(m.fullName || '')}</div>
      ${b ? `<div class="mt-1 text-xs font-bold text-rpGold">🎂 <span>${b.days === 0 ? 'Berulang tahun hari ini!' : b.days > 0 ? `Ulang tahun ${b.days} hari lagi` : `Ulang tahun ${-b.days} hari lalu`}</span></div>` : ''}
      <div class="flex flex-wrap gap-1.5 mt-1.5">${(m.positions || []).map(p => `<span class="px-2.5 py-0.5 rounded-full bg-rpGold/20 text-rpGold text-[11px] font-bold">${escapeHtml(p)}</span>`).join('')}</div></div></div>`;
}
// Bungkus isi modal profil dengan hero + tab. Panel 'profil' berisi detail yang sudah ada.
function prProfileShell(m, profilHtml, tab) {
  const t = PR_TABS.some(([k]) => k === tab) ? tab : 'profil';
  window.__profTab = t;
  const badge = typeof bdProfileHtml === 'function' ? bdProfileHtml(m.id) : '';
  if (APP_STATE.currentUser?.isLoggedIn) setTimeout(() => prLoad(m.id), 0);
  return `<div class="space-y-3" data-pr-root="${escapeHtml(m.id)}">${prHeroHtml(m)}${prTabsHtml(m.id, t)}
    <div data-pr-panel="profil" class="${t === 'profil' ? '' : 'hidden'}">${profilHtml}</div>
    <div data-pr-panel="board" class="space-y-3 ${t === 'board' ? '' : 'hidden'}">${prBoardHtml(m.id)}</div>
    <div data-pr-panel="kudos" class="space-y-3 ${t === 'kudos' ? '' : 'hidden'}">${prKudosHtml(m.id)}</div>
    <div data-pr-panel="badge" class="space-y-3 ${t === 'badge' ? '' : 'hidden'}">${badge || '<p class="text-xs opacity-70">Belum ada badge.</p>'}</div></div>`;
}

// ----- RP TEAM: strip ulang tahun di bagian atas -----
function prTeamBirthdaysHtml() {
  const list = typeof funBirthdays === 'function' ? funBirthdays() : [];
  if (!list.length) return '';
  if (typeof funWishLoad === 'function') funWishLoad();
  const me = typeof funMe === 'function' ? funMe() : null, w = window.__wish?.data;
  const sent = new Set((w?.sent || []).map(x => x.to));
  const logged = !!APP_STATE.currentUser?.isLoggedIn;
  const lang = prIsEn() ? 'en-GB' : 'id-ID';
  const card = ({ m, days, next }) => {
    const when = days === 0 ? 'Hari ini' : days === 1 ? 'Besok' : days === -1 ? 'Kemarin' : days < 0 ? `${-days} hari lalu` : next.toLocaleDateString(lang, { weekday: 'short', day: 'numeric', month: 'short' });
    const count = w?.counts?.[m.id] || 0;
    return `<div class="pr-bday ${days === 0 ? 'is-today' : ''}">
      <button onclick="openMemberDetailModal('${escapeJsArg(m.id)}', 'board')" class="flex items-center gap-2.5 min-w-0 text-left w-full" aria-label="Buka papan ${escapeHtml(prName(m))}">
        ${prAvatar(m.id, 'w-11 h-11 border-2')}
        <span class="min-w-0"><b class="block truncate text-sm" data-no-i18n>${escapeHtml(prName(m))}</b><small class="opacity-80">${days === 0 ? '<span aria-hidden="true">🎂 </span>' : ''}<span>${escapeHtml(when)}</span></small>${count ? `<small class="block text-rpGold font-semibold"><span>💌 ${count} ucapan</span></small>` : ''}</span></button>
      <div class="flex gap-1.5 mt-2.5">
        ${logged && m.id !== me?.id ? (sent.has(m.id) ? '<span class="flex-1 text-center px-2 py-1.5 rounded-full bg-rpGold/15 text-rpGold text-[11px] font-bold">💌 Terkirim</span>'
          : `<button onclick="openWishModal('${escapeJsArg(m.id)}', ${days})" class="flex-1 gold-pill-btn px-2 py-1.5 rounded-full text-[11px] font-bold">💌 Ucapan</button>`) : ''}
        <button onclick="openMemberDetailModal('${escapeJsArg(m.id)}', 'board')" class="flex-1 px-2 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-bold">📌 Papan</button>
      </div></div>`;
  };
  return `<section class="apple-card p-4 sm:p-5 space-y-3"><div class="flex flex-wrap items-center justify-between gap-2"><h3 class="font-bold">🎂 Ulang tahun minggu ini</h3><span class="text-[11px] opacity-70">Ucapan tampil di papan profilnya</span></div>
    <div class="pr-bday-row">${list.map(card).join('')}</div></section>`;
}
