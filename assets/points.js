// Poin keaktifan: setiap hari membuka RP HUB = 1 poin (dicatat di server, /api/points).
// Tampil di MY DASHBOARD (kartu poin, streak, level, aktivitas 6 minggu) dan PERFORMANCE (peringkat).
const PT_LEVELS = [
  [0, 'Pendatang'], [7, 'Setia'], [21, 'Tekun'], [50, 'Rajin'], [100, 'Teladan'], [180, 'Pilar'], [365, 'Legenda']
];
const PT_DAY_KEY = 'RP_PT_DAY';
window.__pt = window.__pt || { data: null, at: 0, loading: false, board: 'month' };

function ptLevel(points) {
  let i = 0;
  while (i + 1 < PT_LEVELS.length && points >= PT_LEVELS[i + 1][0]) i++;
  const [from, name] = PT_LEVELS[i], next = PT_LEVELS[i + 1];
  return { n: i + 1, name, from, next: next ? next[0] : null, nextName: next ? next[1] : '', progress: next ? (points - from) / (next[0] - from) : 1 };
}

async function ptCall(method) {
  const r = await fetch('/api/points', method === 'POST'
    ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'checkin' }) } : {});
  const j = await r.json().catch(() => ({}));
  if (!j.success) throw Object.assign(new Error(j.message || 'Poin belum bisa dimuat.'), { code: j.code });
  return j;
}
function ptApply(j) {
  window.__pt.data = j;
  window.__pt.at = Date.now();
  if (['weekly', 'performance'].includes(APP_STATE.activeTab) && !(typeof isAppModalOpen === 'function' && isAppModalOpen())) renderCurrentView();
}

// Sekali sehari per akun: catat kunjungan hari ini
async function ptCheckin() {
  const email = (APP_STATE.currentUser?.email || '').toLowerCase();
  if (!email || !APP_STATE.currentUser?.isLoggedIn || !window.__hasLoadedCloudData || window.__ptChecking) return;
  if (Date.now() - (window.__ptFailAt || 0) < 300000) return;
  const mark = `${email}|${isoDate(new Date())}`;
  try { if (localStorage.getItem(PT_DAY_KEY) === mark) return; } catch {}
  window.__ptChecking = true;
  try {
    const j = await ptCall('POST');
    try { localStorage.setItem(PT_DAY_KEY, mark); } catch {}
    const first = !window.__pt.data?.me?.checkedToday;
    ptApply(j);
    if (first && j.me?.streak > 1) showToast(`🔥 ${j.me.streak} hari berturut-turut! +1 poin hari ini.`);
    else if (first) showToast('⭐ +1 poin keaktifan hari ini.');
  } catch { window.__ptFailAt = Date.now(); /* belum masuk / belum anggota: coba lagi 5 menit lagi */ }
  finally { window.__ptChecking = false; }
}
function ptLoad(force) {
  const p = window.__pt;
  if (!APP_STATE.currentUser?.isLoggedIn || p.loading || (!force && p.data && Date.now() - p.at < 60000)) return;
  p.loading = true;
  ptCall('GET').then(ptApply).catch(err => { p.error = err.code || 'ERR'; }).finally(() => { p.loading = false; });
}

// ----- MY DASHBOARD -----
function ptCardHtml() {
  if (!APP_STATE.currentUser?.isLoggedIn) return '';
  ptLoad();
  const d = window.__pt.data;
  if (!d) return `<section class="pt-card apple-card p-4 sm:p-6"><p class="text-sm opacity-70">${window.__pt.error === 'LOGIN' ? 'Konfirmasi akun Google untuk melihat poin keaktifan Anda.' : 'Memuat poin keaktifan…'}</p></section>`;
  const me = d.me, lv = ptLevel(me.points);
  const rank = d.board.month.findIndex(x => x.id === me.id);
  const days = new Set(me.recent || []);
  // 6 minggu terakhir, Senin-Minggu
  const today = parseIsoDate(d.today), start = new Date(today);
  start.setDate(start.getDate() - ((today.getDay() + 6) % 7) - 35);
  const cells = Array.from({ length: 42 }, (_, i) => { const x = new Date(start); x.setDate(start.getDate() + i); return isoDate(x); });
  return `<section class="pt-card apple-card p-4 sm:p-6">
    <div class="pt-top">
      <div class="pt-badge" aria-hidden="true"><span>${lv.n}</span></div>
      <div class="min-w-0 flex-1">
        <div class="text-xs font-bold uppercase tracking-widest text-rpGold">Level ${lv.n} • ${escapeHtml(lv.name)}</div>
        <div class="pt-points"><b>${me.points}</b> poin keaktifan</div>
        <div class="pt-bar" role="img" aria-label="${lv.next ? `${me.points} dari ${lv.next} poin menuju level ${lv.nextName}` : 'Level tertinggi'}"><i style="width:${Math.round(lv.progress * 100)}%"></i></div>
        <small>${lv.next ? `${lv.next - me.points} poin lagi menuju <b>${escapeHtml(lv.nextName)}</b>` : 'Level tertinggi tercapai. Luar biasa!'}</small>
      </div>
    </div>
    <div class="pt-stats">
      <div><span aria-hidden="true">🔥</span><b>${me.streak}</b><small>hari berturut-turut</small></div>
      <div><span aria-hidden="true">📅</span><b>${me.month}</b><small>hari aktif bulan ini</small></div>
      <div><span aria-hidden="true">🏆</span><b>${rank >= 0 ? `#${rank + 1}` : '-'}</b><small>peringkat bulan ini</small></div>
      <div><span aria-hidden="true">⚡</span><b>${me.best}</b><small>streak terbaik</small></div>
    </div>
    <div>
      <div class="flex items-center justify-between gap-2 mb-2"><h4 class="text-sm font-bold">Aktivitas 6 minggu terakhir</h4><button onclick="window.__pfView={mk:'${d.today.slice(0, 7)}',team:'me'};navigateTo('performance')" class="text-xs font-bold text-rpGold hover:underline">Lihat peringkat →</button></div>
      <div class="pt-heat" role="img" aria-label="${me.recent.length} hari aktif dalam 6 minggu terakhir">${(typeof i18nLang === 'string' && i18nLang === 'en' ? ['M', 'T', 'W', 'T', 'F', 'S', 'S'] : ['S', 'S', 'R', 'K', 'J', 'S', 'M']).map(x => `<span class="pt-dow" data-no-i18n>${x}</span>`).join('')}${cells.map(c => `<i class="${days.has(c) ? 'on' : ''} ${c === d.today ? 'today' : ''} ${c > d.today ? 'future' : ''}" title="${c}"></i>`).join('')}</div>
      <small class="mt-2">Buka RP HUB setiap hari untuk menambah 1 poin dan menjaga streak.</small>
    </div>
  </section>`;
}

// ----- PERFORMANCE: peringkat -----
function ptBoardHtml() {
  if (!APP_STATE.currentUser?.isLoggedIn) return '';
  ptLoad();
  const d = window.__pt.data;
  if (!d) return '';
  const mode = window.__pt.board === 'all' ? 'all' : 'month';
  const list = d.board[mode], key = mode === 'all' ? 'points' : 'month';
  const mine = list.findIndex(x => x.id === d.me.id);
  const top = list.slice(0, 10);
  const max = Math.max(1, ...top.map(x => x[key]));
  const medal = i => ['🥇', '🥈', '🥉'][i] || `<span class="pt-rank">${i + 1}</span>`;
  const row = (x, i) => `<li class="${x.id === d.me.id ? 'is-me' : ''}"><span class="pt-medal">${medal(i)}</span><span class="min-w-0 flex-1"><b>${escapeHtml(x.name)}</b>${x.id === d.me.id ? ' <em>Anda</em>' : ''}<span class="pt-track"><i style="width:${Math.max(4, Math.round(x[key] / max * 100))}%"></i></span></span><span class="pt-val"><b>${x[key]}</b><small>${x.streak ? `🔥 ${x.streak}` : ''}</small></span></li>`;
  return `<section class="pt-board apple-card p-4 sm:p-5">
    <div class="flex flex-wrap items-center justify-between gap-2"><div><h3 class="text-lg font-bold">Paling rajin buka RP HUB</h3><p class="text-sm opacity-75">1 poin per hari aktif + bonus tantangan bulanan.</p></div>
      <div class="flex p-0.5 rounded-full bg-white/[0.06] border border-white/10" role="group" aria-label="Periode peringkat">${[['month', 'Bulan ini'], ['all', 'Sepanjang waktu']].map(([id, label]) => `<button onclick="window.__pt.board='${id}';renderCurrentView()" aria-pressed="${mode === id}" class="px-3 py-1.5 rounded-full text-xs font-bold ${mode === id ? 'bg-rpGold text-[#090C11]' : ''}">${label}</button>`).join('')}</div></div>
    ${top.length ? `<ol class="pt-list">${top.map(row).join('')}</ol>` : '<p class="text-sm opacity-75 mt-3">Belum ada poin di periode ini.</p>'}
    ${mine >= 10 ? `<ol class="pt-list pt-mine">${row(list[mine], mine)}</ol>` : ''}
  </section>`;
}

setTimeout(() => setInterval(ptCheckin, 4000), 6000);
