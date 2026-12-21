// Aplikasi terpasang (PWA): daftar service worker, tombol pasang, panduan per perangkat,
// dan pengingat di setiap kunjungan sampai aplikasi dipasang.
const PWA_LATER_KEY = 'RP_PWA_INSTALLED_AT';

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); window.__pwaPrompt = e; });
window.addEventListener('appinstalled', () => {
  window.__pwaPrompt = null;
  try { localStorage.setItem(PWA_LATER_KEY, String(Date.now())); } catch {}
  document.getElementById('pwaNotice')?.remove();
  showToast('Aplikasi terpasang. Buka dari ikon RP HUB di layar HP Anda.');
});

const pwaStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
const pwaUA = () => navigator.userAgent || '';
const pwaIsIos = () => typeof isIosDevice === 'function' ? isIosDevice() : /iPhone|iPad|iPod/i.test(pwaUA());
const pwaIsAndroid = () => /Android/i.test(pwaUA());
const pwaIsMobile = () => pwaIsIos() || pwaIsAndroid();
// Browser di dalam WhatsApp, Instagram, dll. tidak bisa memasang aplikasi
const pwaInApp = () => /FBAN|FBAV|Instagram|Line\/|WhatsApp|; wv\)|GSA\//i.test(pwaUA());
function pwaRecentlyConfirmed() {
  try { return Date.now() - Number(localStorage.getItem(PWA_LATER_KEY) || 0) < 30 * 864e5; } catch { return false; }
}

async function pwaInstallNow() {
  const p = window.__pwaPrompt;
  if (!p) return pwaOpenGuide();
  p.prompt();
  const r = await p.userChoice.catch(() => null);
  window.__pwaPrompt = null;
  if (r?.outcome === 'accepted') document.getElementById('pwaNotice')?.remove();
}

function pwaStepsHtml(steps) {
  return `<ol class="space-y-2.5">${steps.map((s, i) => `<li class="flex gap-3"><span class="w-6 h-6 shrink-0 rounded-full bg-rpGold text-[#090C11] text-xs font-extrabold flex items-center justify-center">${i + 1}</span><span class="leading-relaxed">${s}</span></li>`).join('')}</ol>`;
}
const PWA_SHARE_ICON = '<svg class="inline w-4 h-4 -mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v13"/><path d="M7 8l5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>';

function pwaOpenGuide() {
  if (typeof toggleMobileDrawer === 'function' && !document.getElementById('mobileDrawer')?.classList.contains('hidden')) toggleMobileDrawer();
  const ios = pwaIsIos(), android = pwaIsAndroid();
  const iphone = pwaStepsHtml([
    'Buka aplikasi ini di <b>Safari</b>.',
    `Ketuk tombol <b>Bagikan</b> ${PWA_SHARE_ICON} di bawah layar (iPad: di kanan atas).`,
    'Geser ke bawah, pilih <b>Tambah ke Layar Utama (Add to Home Screen)</b>.',
    'Ketuk <b>Tambah</b>. Ikon <b>RP HUB</b> muncul di layar HP.',
    'Buka aplikasi dari ikon itu, lalu masuk dengan Google sekali lagi.',
    'Di aplikasinya, buka menu ☰ lalu <b>🔔 NOTIFICATIONS</b> dan aktifkan notifikasi.'
  ]);
  const androidSteps = pwaStepsHtml([
    'Buka aplikasi ini di <b>Google Chrome</b>.',
    'Ketuk menu <b>⋮</b> di kanan atas.',
    'Pilih <b>Instal aplikasi</b> atau <b>Tambahkan ke layar utama</b>.',
    'Ketuk <b>Instal</b>. Ikon <b>RP HUB</b> muncul di layar HP.',
    'Di aplikasinya, buka menu ☰ lalu <b>🔔 NOTIFICATIONS</b> dan aktifkan notifikasi.'
  ]);
  const desktop = pwaStepsHtml([
    'Buka aplikasi ini di <b>Google Chrome</b> atau <b>Microsoft Edge</b>.',
    'Klik ikon <b>pasang</b> (layar dengan panah) di ujung kanan kolom alamat, atau menu <b>⋮</b> → <b>Instal RP HUB</b>.',
    'Aplikasi terbuka di jendelanya sendiri dan bisa disematkan ke taskbar atau Dock.'
  ]);
  const sec = (title, body, open) => `<details class="apple-card-soft p-4 border border-white/10" ${open ? 'open' : ''}><summary class="cursor-pointer font-bold">${title}</summary><div class="mt-3 text-sm">${body}</div></details>`;
  openModal('Pasang aplikasi RP HUB', `<div class="space-y-4 text-sm">
    ${pwaStandalone() ? `<div class="p-3 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 font-semibold">✓ Anda sedang memakai aplikasi yang sudah terpasang.</div>
      ${typeof pushOpenSettings === 'function' ? '<button onclick="pushOpenSettings()" class="gold-pill-btn w-full px-4 py-3 rounded-full text-sm font-bold">🔔 Atur notifikasi</button>' : ''}` : ''}
    <p class="opacity-85">Setelah dipasang, RP HUB terbuka seperti aplikasi biasa: ada ikonnya di layar HP, layar penuh tanpa kolom alamat, dan lebih cepat dibuka.</p>
    ${pwaInApp() ? `<div class="p-3 rounded-xl bg-amber-500/15 border border-amber-400/30 text-amber-100">Anda membuka dari dalam WhatsApp atau Instagram. Buka dulu di ${ios ? 'Safari' : 'Chrome'} supaya bisa dipasang.
      <button onclick="copyAppUrlForSafari()" class="block mt-2 px-3 py-1.5 rounded-full bg-white/15 text-xs font-bold">Salin link aplikasi</button></div>` : ''}
    ${window.__pwaPrompt ? `<button onclick="closeModal();pwaInstallNow()" class="gold-pill-btn w-full px-4 py-3 rounded-full text-sm font-bold">📲 Pasang sekarang</button>` : ''}
    ${sec('iPhone / iPad', iphone, ios)}
    ${sec('Android', androidSteps, android)}
    ${sec('Laptop / komputer', desktop, !ios && !android)}
    ${pwaStandalone() ? '' : `<button onclick="try{localStorage.setItem('${PWA_LATER_KEY}',String(Date.now()))}catch{};document.getElementById('pwaNotice')?.remove();closeModal();showToast('Baik, pengingat pasang aplikasi disembunyikan.')" class="w-full px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold">Saya sudah memasangnya</button>`}
  </div>`);
}

// Pengingat di setiap kunjungan selama aplikasi belum dipasang (HP, atau browser yang bisa memasang)
function pwaCheckNotice() {
  if (window.__pwaNoticeShown || pwaStandalone() || pwaRecentlyConfirmed()) return;
  if (!APP_STATE.currentUser?.isLoggedIn || !window.__hasLoadedCloudData) return;
  if (!pwaIsMobile() && !window.__pwaPrompt) return;
  const modalOpen = !document.getElementById('appModal')?.classList.contains('hidden');
  if (modalOpen || document.getElementById('anPopup') || document.getElementById('evNotice')) return;
  window.__pwaNoticeShown = true;
  document.body.insertAdjacentHTML('beforeend', `<div id="pwaNotice" role="status" class="no-print fixed left-3 right-3 sm:left-5 sm:right-auto bottom-5 z-[44] sm:w-[380px] apple-card p-4 shadow-2xl border border-rpGold/50 space-y-3">
    <div class="flex items-start gap-3">
      <img src="assets/brand/rp-icon-64.png?v=2" alt="" class="w-11 h-11 rounded-xl shrink-0">
      <div class="min-w-0 flex-1"><div class="font-bold">Pasang RP HUB di HP Anda</div>
        <p class="text-xs opacity-80 mt-0.5">Buka lebih cepat dari ikon di layar HP, tanpa mencari link lagi.</p></div>
      <button onclick="document.getElementById('pwaNotice').remove()" aria-label="Tutup" class="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 shrink-0 text-sm font-bold">✕</button>
    </div>
    <div class="flex gap-2">
      ${window.__pwaPrompt ? `<button onclick="pwaInstallNow()" class="gold-pill-btn flex-1 px-4 py-2.5 rounded-full text-xs font-bold">Pasang sekarang</button><button onclick="pwaOpenGuide()" class="px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold">Caranya</button>`
        : `<button onclick="pwaOpenGuide()" class="gold-pill-btn flex-1 px-4 py-2.5 rounded-full text-xs font-bold">Lihat cara pasang</button>`}
      <button onclick="document.getElementById('pwaNotice').remove()" class="px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold">Nanti</button>
    </div>
  </div>`);
}
// Diberi jeda supaya pop-up pengumuman dan undangan tampil lebih dulu
setTimeout(() => setInterval(pwaCheckNotice, 3000), 6000);
