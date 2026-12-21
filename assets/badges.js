// Badge (bulanan bergilir + kumulatif + pencapaian), kudos setelah ibadah, dan tantangan bulanan.
// Data dari /api/points (?view=badges, ?view=kudos). Badge terlihat oleh semua anggota.
window.__bd = window.__bd || { data: null, at: 0, loading: false };
window.__kd = window.__kd || { data: null, at: 0, loading: false };
const BD_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const bdMonthLabel = mk => `${BD_MONTHS[Number(mk.slice(5, 7)) - 1]} ${mk.slice(0, 4)}`;

function bdRerender(tabs) {
  if (tabs.includes(APP_STATE.activeTab) && !(typeof isAppModalOpen === 'function' && isAppModalOpen())) renderCurrentView();
}
async function bdFetch(query, body) {
  const r = await fetch('/api/points' + (query || ''), body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
  const j = await r.json().catch(() => ({}));
  if (!j.success) throw Object.assign(new Error(j.message || 'Belum bisa dimuat.'), { code: j.code });
  return j;
}
function bdLoad(force) {
  const s = window.__bd;
  if (!APP_STATE.currentUser?.isLoggedIn || s.loading || (!force && s.at && Date.now() - s.at < 300000)) return;
  if (!force && s.failAt && Date.now() - s.failAt < 120000) return;
  s.loading = true;
  bdFetch('?view=badges').then(j => { s.data = j; s.at = Date.now(); bdRerender(['weekly', 'team', 'performance']); })
    .catch(() => { s.failAt = Date.now(); }).finally(() => { s.loading = false; });
}
function kdLoad(force) {
  const s = window.__kd;
  if (!APP_STATE.currentUser?.isLoggedIn || s.loading || (!force && s.at && Date.now() - s.at < 120000)) return;
  if (!force && s.failAt && Date.now() - s.failAt < 120000) return;
  s.loading = true;
  bdFetch('?view=kudos').then(j => { s.data = j; s.at = Date.now(); bdRerender(['weekly']); })
    .catch(() => { s.failAt = Date.now(); }).finally(() => { s.loading = false; });
}

const bdCatalog = () => {
  const c = window.__bd.data?.catalog || { monthly: [], milestones: [] };
  return Object.fromEntries([...c.monthly, ...c.milestones].map(b => [b.id, b]));
};
// Badge milik satu anggota: bulan ini (sementara), pencapaian, dan total kumulatif
function bdOf(memberId) {
  const d = window.__bd.data;
  if (!d || !memberId) return { current: [], milestones: [], cumulative: {} };
  const current = Object.entries(d.current || {}).filter(([, list]) => list.some(x => x.id === memberId)).map(([id]) => id);
  return { current, milestones: d.milestones?.[memberId] || [], cumulative: d.cumulative?.[memberId] || {} };
}
// Ikon kecil untuk kartu RP TEAM
function bdChipsHtml(memberId) {
  bdLoad();
  const b = bdOf(memberId), cat = bdCatalog();
  const streak = ['streak100', 'streak30', 'streak7'].find(id => b.milestones.includes(id));
  const ids = [...b.current, ...(streak ? [streak] : []), ...(b.milestones.includes('challenger') ? ['challenger'] : [])];
  if (!ids.length) return '';
  return `<span class="bd-chips" aria-label="Badge: ${ids.map(id => cat[id]?.title).filter(Boolean).join(', ')}">${ids.slice(0, 4).map(id => `<span class="bd-chip" title="${escapeHtml(cat[id]?.title || '')}">${cat[id]?.icon || '🏅'}</span>`).join('')}</span>`;
}
function bdTile(def, sub, earned = true) {
  return `<div class="bd-tile ${earned ? '' : 'is-locked'}"><span class="bd-ico" aria-hidden="true">${def.icon}</span><span class="min-w-0"><b>${escapeHtml(def.title)}</b><small>${sub}</small></span></div>`;
}
// Bagian badge di profil anggota (dan dashboard pribadi)
function bdProfileHtml(memberId, mine) {
  bdLoad();
  const d = window.__bd.data;
  if (!d) return '';
  const b = bdOf(memberId), cat = bdCatalog();
  const cum = Object.entries(b.cumulative).sort((x, y) => y[1] - x[1]);
  const tiles = [
    ...b.current.map(id => bdTile(cat[id], `Bulan ini • ${bdMonthLabel(d.month)} (sementara)`)),
    ...cum.map(([id, n]) => bdTile(cat[id], `${n}× diraih`)),
    ...b.milestones.map(id => bdTile(cat[id], 'Pencapaian'))
  ];
  if (!tiles.length && !mine) return '';
  return `<section class="bd-section"><div class="flex items-center justify-between gap-2"><h4 class="font-bold text-sm">🏅 Badge</h4><button onclick="openBadgeGuide()" class="text-[11px] font-bold text-rpGold hover:underline">Cara mendapatkan</button></div>
    ${tiles.length ? `<div class="bd-grid">${tiles.join('')}</div>` : '<p class="text-xs opacity-70">Belum ada badge. Badge bulanan bergilir tiap bulan, jadi selalu ada kesempatan.</p>'}</section>`;
}
function openBadgeGuide() {
  const c = window.__bd.data?.catalog;
  if (!c) return;
  openModal('Cara mendapatkan badge', `<div class="space-y-4 text-sm">
    <p class="opacity-80">Badge bulanan bergilir: pemenangnya dihitung ulang setiap bulan dan tercatat di riwayat. Jumlah yang pernah diraih terlihat di profil.</p>
    <div class="bd-grid">${c.monthly.map(b => bdTile(b, escapeHtml(b.desc))).join('')}</div>
    <h4 class="font-bold">Pencapaian permanen</h4>
    <div class="bd-grid">${c.milestones.map(b => bdTile(b, escapeHtml(b.desc))).join('')}</div>
    <h4 class="font-bold">Tantangan bulanan</h4>
    <div class="bd-grid">${c.challenges.map(x => bdTile(x, `${escapeHtml(x.desc)} • +${x.bonus} poin`)).join('')}</div>
  </div>`);
}

// ----- MY DASHBOARD: tantangan, kudos, badge saya -----
function bdChallengesHtml() {
  const me = window.__pt?.data?.me;
  if (!me?.challenges) return '';
  const done = me.challenges.filter(c => c.done).length;
  return `<section class="apple-card p-4 sm:p-5 space-y-3">
    <div class="flex items-center justify-between gap-2"><div><h3 class="font-bold">🎯 Tantangan bulan ini</h3><p class="text-xs opacity-75">Selesaikan untuk bonus poin. Berganti setiap awal bulan.</p></div><span class="text-xs font-bold text-rpGold shrink-0">${done}/${me.challenges.length} selesai</span></div>
    <ul class="bd-ch">${me.challenges.map(c => `<li class="${c.done ? 'is-done' : ''}"><span class="bd-ico" aria-hidden="true">${c.done ? '✅' : c.icon}</span><span class="min-w-0 flex-1"><b>${escapeHtml(c.title)}</b><small>${escapeHtml(c.desc)}</small>
      <span class="bd-track" role="img" aria-label="${c.value} dari ${c.target}"><i style="width:${Math.round(c.value / c.target * 100)}%"></i></span></span><span class="bd-val"><b>${c.value}/${c.target}</b><small>+${c.bonus} poin</small></span></li>`).join('')}</ul>
  </section>`;
}
function kdRecentSchedules() {
  const today = isoDate(new Date()), from = isoDate(new Date(Date.now() - 21 * 864e5));
  const myName = (APP_STATE.currentUser?.nickname || '').toLowerCase();
  return (APP_STATE.schedules || []).filter(s => s.date && s.date <= today && s.date >= from && Object.values(s.assignments || {}).flat().length)
    .map(s => ({ s, mine: Object.values(s.assignments || {}).flat().some(n => String(n).toLowerCase() === myName) }))
    .sort((a, b) => (b.mine - a.mine) || b.s.date.localeCompare(a.s.date)).slice(0, 3).map(x => x.s);
}
window.__kdSel = window.__kdSel || new Set(); // 'idAnggota|idJadwal' yang dipilih
function bdKudosHtml() {
  kdLoad();
  const d = window.__kd.data, meId = d?.me?.id;
  const sent = new Set((d?.sent || []).map(k => `${k.to}|${k.schId}`));
  const recv = (d?.received || []).slice(0, 6);
  const schs = kdRecentSchedules();
  if (!schs.length && !recv.length) return '';
  sent.forEach(k => window.__kdSel.delete(k));
  const sel = window.__kdSel;
  const people = s => [...new Map(Object.values(s.assignments || {}).flat().map(n => findMemberByAssignedName(n)).filter(m => m && m.id !== meId && !/^tim\s/i.test(m.nickname || '') && (m.email || '').toLowerCase() !== (APP_STATE.currentUser?.email || '').toLowerCase()).map(m => [m.id, m])).values()];
  const group = s => {
    const list = people(s);
    if (!list.length) return '';
    const open = list.filter(m => !sent.has(`${m.id}|${s.id}`));
    return `<div data-kd-group="${escapeHtml(s.id)}"><div class="flex items-center justify-between gap-2 mb-1.5"><h4 class="text-xs font-bold opacity-80">${escapeHtml(s.dateLabel)} • ${escapeHtml(getBranchShortName(s.branchId))}${s.time ? ` (${escapeHtml(s.time)})` : ''}</h4>
      ${open.length ? `<button onclick="kdSelectAll('${escapeJsArg(s.id)}')" class="text-[11px] font-bold text-rpGold hover:underline shrink-0">Pilih semua</button>` : '<span class="text-[11px] opacity-60">Semua sudah diberi kudos</span>'}</div>
      <div class="flex flex-wrap gap-1.5">${list.map(m => {
        const k = `${m.id}|${s.id}`;
        if (sent.has(k)) return `<span class="kd-chip is-sent">💛 ${escapeHtml(m.nickname || m.fullName)}</span>`;
        return `<button onclick="kdToggle(this)" data-k="${escapeHtml(k)}" aria-pressed="${sel.has(k)}" class="kd-chip">${sel.has(k) ? '✓' : '🤍'} ${escapeHtml(m.nickname || m.fullName)}</button>`;
      }).join('')}</div></div>`;
  };
  return `<section class="apple-card p-4 sm:p-5 space-y-4">
    <div><h3 class="font-bold">💛 Kudos</h3><p class="text-xs opacity-75">Ucapkan terima kasih kepada rekan yang sudah melayani. Pilih beberapa orang sekaligus, lalu kirim sekali.</p></div>
    ${recv.length ? `<div><h4 class="text-sm font-bold mb-2">Untuk Anda</h4><ul class="space-y-2">${recv.map(k => `<li class="kd-item"><b>${escapeHtml(k.fromName)}</b><span class="opacity-70 text-[11px]"> • ${escapeHtml(new Date(k.at).toLocaleDateString(typeof i18nLang === 'string' && i18nLang === 'en' ? 'en-GB' : 'id-ID', { day: 'numeric', month: 'short' }))}</span>${k.msg ? `<p class="mt-0.5">“${escapeHtml(k.msg)}”</p>` : ''}</li>`).join('')}</ul></div>` : ''}
    ${schs.map(group).join('')}
    <div class="kd-bar ${sel.size ? '' : 'hidden'}" data-kd-bar><span class="text-sm font-bold"><span data-kd-count>${sel.size}</span> <span>dipilih</span></span>
      <span class="flex gap-2"><button onclick="kdClear()" class="px-3.5 py-2 rounded-full bg-white/10 text-xs font-semibold">Batal</button><button onclick="openKudosModal()" class="gold-pill-btn px-4 py-2 rounded-full text-xs font-bold">💛 Kirim kudos</button></span></div>
  </section>`;
}
function kdPaint(btn) {
  const on = window.__kdSel.has(btn.dataset.k);
  btn.setAttribute('aria-pressed', String(on));
  btn.firstChild.textContent = (on ? '✓' : '🤍') + ' ' + btn.firstChild.textContent.replace(/^(✓|🤍)\s*/, '');
}
function kdSyncBar() {
  const bar = document.querySelector('[data-kd-bar]');
  if (!bar) return;
  bar.classList.toggle('hidden', !window.__kdSel.size);
  bar.querySelector('[data-kd-count]').textContent = window.__kdSel.size;
}
function kdToggle(btn) {
  const k = btn.dataset.k, sel = window.__kdSel;
  if (sel.has(k)) sel.delete(k); else sel.add(k);
  kdPaint(btn); kdSyncBar();
}
function kdSelectAll(schId) {
  const btns = [...document.querySelectorAll(`[data-kd-group="${CSS.escape(schId)}"] button[data-k]`)];
  const all = btns.every(b => window.__kdSel.has(b.dataset.k));
  btns.forEach(b => { if (all) window.__kdSel.delete(b.dataset.k); else window.__kdSel.add(b.dataset.k); kdPaint(b); });
  kdSyncBar();
}
function kdClear() { window.__kdSel.clear(); document.querySelectorAll('button[data-k]').forEach(kdPaint); kdSyncBar(); }
function openKudosModal(memberId, schId) {
  if (memberId && schId) { window.__kdSel.clear(); window.__kdSel.add(`${memberId}|${schId}`); }
  const picks = [...window.__kdSel].map(k => { const [to, sid] = k.split('|'); return { to, schId: sid, m: APP_STATE.teamMembers.find(x => x.id === to) }; }).filter(x => x.m);
  if (!picks.length) return showToast('Pilih rekan yang ingin diapresiasi.');
  const names = [...new Set(picks.map(x => x.m.nickname || x.m.fullName))];
  const quick = ['Terima kasih sudah melayani dengan sepenuh hati!', 'Pujiannya memberkati banyak orang 🙏', 'Mantap, kerja timnya rapi!', 'Tuhan Yesus memberkati pelayananmu.'];
  openModal(names.length === 1 ? `Kudos untuk ${names[0]}` : `Kudos untuk ${names.length} rekan`, `<div class="space-y-3 text-sm">
    <div class="flex flex-wrap gap-1.5">${names.map(n => `<span class="kd-chip is-sent" data-no-i18n>💛 ${escapeHtml(n)}</span>`).join('')}</div>
    <p class="text-xs opacity-70">Pesan yang sama dikirim ke semua rekan yang dipilih.</p>
    <div class="flex flex-wrap gap-1.5">${quick.map(q => `<button type="button" onclick="document.getElementById('kdMsg').value=this.textContent" class="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs">${q}</button>`).join('')}</div>
    <textarea id="kdMsg" rows="3" maxlength="160" placeholder="Tulis pesan singkat (opsional)" aria-label="Pesan kudos" class="w-full px-3.5 py-2 rounded-xl bg-black/25 border border-white/15 text-sm focus:border-rpGold focus:outline-none"></textarea>
    <p id="kdErr" class="hidden p-3 rounded-xl bg-rose-500/20 text-sm" role="alert"></p>
    <div class="flex justify-end gap-2"><button onclick="closeModal()" class="px-4 py-2 rounded-full bg-white/10 text-xs font-semibold">Batal</button><button id="kdSend" onclick="sendKudos()" class="gold-pill-btn px-5 py-2 rounded-full text-xs font-bold">💛 Kirim kudos (${picks.length})</button></div>
  </div>`);
}
async function sendKudos() {
  const btn = document.getElementById('kdSend'), err = document.getElementById('kdErr'), label = btn.textContent;
  const items = [...window.__kdSel].map(k => { const [to, schId] = k.split('|'); return { to, schId }; });
  btn.disabled = true; btn.textContent = 'Mengirim…';
  try {
    const j = await bdFetch('', { op: 'kudos', items, msg: document.getElementById('kdMsg').value });
    window.__kd.data = j; window.__kd.at = Date.now();
    window.__kdSel.clear();
    closeModal();
    if (typeof rpCelebrate === 'function') rpCelebrate('💛');
    showToast(items.length > 1 ? `Kudos terkirim ke ${items.length} rekan. Terima kasih sudah saling menguatkan!` : 'Kudos terkirim. Terima kasih sudah saling menguatkan!');
    if (typeof ptLoad === 'function') ptLoad(true);
    renderCurrentView();
  } catch (e) { err.textContent = e.message; err.classList.remove('hidden'); btn.disabled = false; btn.textContent = label; }
}
function bdDashboardHtml() {
  if (!APP_STATE.currentUser?.isLoggedIn) return '';
  const meId = window.__pt?.data?.me?.id || (APP_STATE.teamMembers || []).find(m => (m.email || '').toLowerCase() === (APP_STATE.currentUser.email || '').toLowerCase())?.id;
  const mine = meId ? bdProfileHtml(meId, true) : '';
  return `${bdChallengesHtml()}${bdKudosHtml()}${mine ? `<section class="apple-card p-4 sm:p-5">${mine}</section>` : ''}`;
}

// ----- PERFORMANCE: Hall of Fame -----
function bdHallHtml() {
  if (!APP_STATE.currentUser?.isLoggedIn) return '';
  bdLoad();
  const d = window.__bd.data;
  if (!d) return '';
  const name = id => { const m = (APP_STATE.teamMembers || []).find(x => x.id === id); return m ? (m.nickname || m.fullName) : 'Anggota'; };
  const cat = bdCatalog();
  const months = Object.keys(d.history || {}).sort().reverse();
  window.__bdHallMk = window.__bdHallMk && (window.__bdHallMk === d.month || months.includes(window.__bdHallMk)) ? window.__bdHallMk : d.month;
  const mk = window.__bdHallMk, winners = mk === d.month ? d.current : d.history[mk]?.winners || {};
  const total = {};
  Object.entries(d.cumulative || {}).forEach(([id, map]) => { total[id] = Object.values(map).reduce((a, b) => a + b, 0); });
  const top = Object.entries(total).sort((a, b) => b[1] - a[1]).slice(0, 5);
  return `<section class="apple-card p-4 sm:p-5 space-y-3">
    <div class="flex flex-wrap items-center justify-between gap-2"><div><h3 class="text-lg font-bold">🏆 Hall of Fame</h3><p class="text-sm opacity-75">Badge bulanan bergilir${mk === d.month ? ' • bulan berjalan masih sementara' : ''}.</p></div>
      <div class="flex items-center gap-2"><select onchange="window.__bdHallMk=this.value;renderCurrentView()" aria-label="Bulan badge" class="px-3 py-1.5 rounded-full bg-white/[0.07] border border-white/15 text-xs font-semibold">${[d.month, ...months].map(m => `<option value="${m}" ${m === mk ? 'selected' : ''}>${bdMonthLabel(m)}</option>`).join('')}</select>
      <button onclick="openBadgeGuide()" class="text-xs font-bold text-rpGold hover:underline">Cara mendapatkan</button></div></div>
    <div class="bd-grid">${(d.catalog.monthly || []).map(b => { const w = winners[b.id] || []; return bdTile(b, w.length ? w.map(x => `${escapeHtml(name(x.id))} (${x.score})`).join(', ') : 'Belum ada', !!w.length); }).join('')}</div>
    ${top.length ? `<div><h4 class="text-sm font-bold mb-1.5">Kolektor badge terbanyak</h4><ol class="flex flex-wrap gap-1.5">${top.map(([id, n], i) => `<li class="kd-chip">${['🥇', '🥈', '🥉'][i] || '🏅'} ${escapeHtml(name(id))} • ${n}</li>`).join('')}</ol></div>` : ''}
  </section>`;
}

// Materi edifikasi yang dibuka = progres tantangan "Baca 4 materi"
function ptRead(schId) {
  if (!APP_STATE.currentUser?.isLoggedIn || !schId) return;
  const key = `RP_PT_READ|${(APP_STATE.currentUser.email || '').toLowerCase()}|${isoDate(new Date()).slice(0, 7)}`;
  let list = [];
  try { list = JSON.parse(localStorage.getItem(key) || '[]'); } catch {}
  if (list.includes(schId)) return;
  bdFetch('', { op: 'read', schId }).then(() => {
    try { localStorage.setItem(key, JSON.stringify([...list, schId])); } catch {}
    if (typeof ptLoad === 'function') ptLoad(true);
  }).catch(() => {});
}
