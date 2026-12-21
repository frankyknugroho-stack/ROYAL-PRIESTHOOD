// Notifikasi push: pengumuman baru, undangan event, dan pengingat tugas H-1.
// Berlaku per perangkat. Di iPhone/iPad hanya bisa setelah aplikasi dipasang ke Layar Utama (iOS 16.4 ke atas).
const PUSH_LATER_KEY = 'RP_PUSH_LATER_AT';
const PUSH_SYNC_KEY = 'RP_PUSH_SYNC';
// Ditandai saat pengguna sengaja mematikan notifikasi di perangkat ini, supaya tidak dinyalakan ulang otomatis
const PUSH_OFF_KEY = 'RP_PUSH_OFF';
const pushIsOff = () => { try { return localStorage.getItem(PUSH_OFF_KEY) === '1'; } catch { return false; } };
const pushSetOff = on => { try { on ? localStorage.setItem(PUSH_OFF_KEY, '1') : localStorage.removeItem(PUSH_OFF_KEY); } catch {} };

const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const pushNeedsInstall = () => pwaIsIos() && !pwaStandalone();
const pushPermission = () => ('Notification' in window ? Notification.permission : 'unsupported');
const pushEmail = () => String(APP_STATE.currentUser?.email || '').toLowerCase();

async function pushReg() {
  if (!('serviceWorker' in navigator)) return null;
  const reg = await navigator.serviceWorker.getRegistration('/') || await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;
  return reg;
}
async function pushCurrent() {
  try { const reg = await navigator.serviceWorker?.getRegistration('/'); return reg ? await reg.pushManager.getSubscription() : null; } catch { return null; }
}

async function pushCall(body, query = '') {
  let r, j;
  try {
    r = await fetch('/api/push' + query, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ as: pushEmail(), ...body }) } : {});
    j = await r.json();
  } catch { throw Object.assign(new Error('Koneksi terputus. Coba lagi.'), { code: 'NET' }); }
  if (!j?.success) throw Object.assign(new Error(j?.message || 'Notifikasi sedang tidak bisa diatur. Coba lagi.'), { code: j?.code || 'SERVER' });
  return j;
}
const pushKeyBytes = k => Uint8Array.from(atob(k.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - k.length % 4) % 4)), c => c.charCodeAt(0));
const pushDevice = () => pwaIsIos() ? 'iPhone/iPad' : pwaIsAndroid() ? 'Android' : 'Komputer';

async function pushRegister(sub) {
  const j = await pushCall({ op: 'subscribe', sub: sub.toJSON(), lang: typeof i18nLang === 'string' ? i18nLang : 'id', ua: pushDevice() });
  try { localStorage.setItem(PUSH_SYNC_KEY, `${pushEmail()}|${isoDate(new Date())}`); } catch {}
  return j;
}

// Browser komputer yang layanan push-nya sering gagal: Opera (gangguan dari Opera sendiri) dan Brave (dimatikan bawaan)
function pushBrowser() {
  const ua = navigator.userAgent || '';
  if (navigator.brave) return 'Brave';
  if (/OPR\/|Opera|OPX\//.test(ua) && !pwaIsMobile()) return 'Opera';
  return '';
}
const PUSH_FAIL_KEY = 'RP_PUSH_FAIL';
function pushFailInfo() { try { return JSON.parse(localStorage.getItem(PUSH_FAIL_KEY) || 'null'); } catch { return null; } }
function pushSetFail(kind, extra) {
  try { kind ? localStorage.setItem(PUSH_FAIL_KEY, JSON.stringify({ kind, at: Date.now(), ...extra })) : localStorage.removeItem(PUSH_FAIL_KEY); } catch {}
}
// Gagal dari ajakan di pojok: tampilkan penjelasan lengkap di jendela Notifikasi, bukan hanya pesan singkat
function pushShowResult() {
  document.getElementById('pushNotice')?.remove();
  if (document.getElementById('pushStatus')) pushRenderSettings(); else pushOpenSettings();
}
function pushBusy(on) {
  document.querySelectorAll('[data-push-on]').forEach(b => {
    b.disabled = on;
    if (on) { b.dataset.label = b.dataset.label || b.innerHTML; b.textContent = 'Memproses…'; }
    else if (b.dataset.label) b.innerHTML = b.dataset.label;
  });
}

async function pushEnable() {
  if (!APP_STATE.currentUser?.isLoggedIn) return showToast('Masuk dengan Google dulu.');
  if (pushNeedsInstall()) { closeModal(); return pwaOpenGuide(); }
  if (!pushSupported()) return showToast('Browser ini belum mendukung notifikasi. Pakai Chrome, Edge, atau Safari terbaru.');
  if (window.__pushSubscribing) return;
  pushSetOff(false);
  pushBusy(true);
  // Izin harus diminta langsung dari ketukan, sebelum menunggu apa pun.
  // Sebagian browser tidak pernah menjawab bila jendela izinnya disembunyikan, jadi dibatasi 20 detik.
  const askedAt = Date.now();
  const perm = await Promise.race([
    Notification.requestPermission().catch(() => Notification.permission),
    new Promise(r => setTimeout(() => r('timeout'), 20000))
  ]);
  if (perm !== 'granted') {
    pushBusy(false);
    // Jawaban 'default' yang datang seketika berarti browser menyembunyikan jendela izinnya
    // (Chrome/Opera/Edge melakukannya setelah jendela izin beberapa kali ditutup)
    const prev = pushFailInfo();
    const hidden = perm === 'default' && (Date.now() - askedAt < 1500 || prev?.kind === 'prompt');
    pushSetFail(perm === 'denied' ? null : 'prompt', { hidden });
    return pushShowResult();
  }
  return pushSubscribeGranted();
}

// Izin sudah diberikan: daftarkan perangkat ini (tidak perlu ketukan, jadi bisa berjalan otomatis)
async function pushSubscribeGranted(auto) {
  if (window.__pushSubscribing) return;
  window.__pushSubscribing = true;
  window.__pushAutoErr = '';
  try {
    const { publicKey } = await pushCall();
    const reg = await pushReg();
    let sub = await reg.pushManager.getSubscription();
    // Kunci server berganti: langganan lama tidak berlaku lagi
    if (sub && sub.options?.applicationServerKey && new Uint8Array(sub.options.applicationServerKey).join() !== pushKeyBytes(publicKey).join()) { await sub.unsubscribe(); sub = null; }
    sub = sub || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: pushKeyBytes(publicKey) });
    try { await pushRegister(sub); }
    catch (err) {
      if (err.code !== 'LOGIN' || auto || typeof abConfirm !== 'function' || !(await abConfirm())) throw err;
      await pushRegister(sub);
    }
    document.getElementById('pushNotice')?.remove();
    pushSetFail(null);
    pushSetOff(false);
    showToast('Notifikasi aktif di perangkat ini.');
  } catch (err) {
    // Layanan push browser menolak (mis. Opera komputer): jelaskan dan tawarkan jalan lain
    const browserFault = (err instanceof DOMException || typeof err.code !== 'string') && /push service|Registration failed|AbortError|NotAllowedError|InvalidStateError/i.test(`${err.name} ${err.message}`);
    if (browserFault) { pushSetFail('service'); if (!auto) pushShowResult(); }
    else if (auto) window.__pushAutoErr = err.message || 'Pendaftaran perangkat gagal.';
    else showToast(err.message || 'Notifikasi belum bisa diaktifkan. Coba lagi.');
  } finally {
    pushBusy(false);
    window.__pushSubscribing = false;
    pushRenderSettings();
  }
}

async function pushDisable() {
  const sub = await pushCurrent();
  try {
    if (sub) { const endpoint = sub.endpoint; await sub.unsubscribe(); await pushCall({ op: 'unsubscribe', endpoint }).catch(() => {}); }
    try { localStorage.removeItem(PUSH_SYNC_KEY); } catch {}
    pushSetOff(true);
    showToast('Notifikasi dimatikan di perangkat ini.');
  } finally { pushRenderSettings(); }
}

async function pushTest() {
  const btn = document.getElementById('pushTestBtn');
  if (btn) btn.disabled = true;
  try { await pushCall({ op: 'test' }); showToast('Notifikasi uji dikirim. Biasanya muncul dalam beberapa detik.'); }
  catch (err) {
    if (err.code === 'LOGIN' && typeof abConfirm === 'function' && await abConfirm()) return pushTest();
    showToast(err.message);
  } finally { if (btn) btn.disabled = false; }
}

// ---- Pengaturan (menu ☰ → NOTIFICATIONS) ----
function pushOpenSettings() {
  if (typeof toggleMobileDrawer === 'function' && !document.getElementById('mobileDrawer')?.classList.contains('hidden')) toggleMobileDrawer();
  openModal('Notifikasi', `<div class="space-y-4 text-sm">
    <p class="opacity-85">Kabar penting langsung muncul di HP atau komputer Anda, walaupun aplikasinya sedang tertutup:</p>
    <ul class="space-y-2">
      <li class="flex gap-3"><span aria-hidden="true">📢</span><span><b>Pengumuman baru</b> dari RPM untuk Anda.</span></li>
      <li class="flex gap-3"><span aria-hidden="true">📩</span><span><b>Undangan event</b> saat Anda diundang ke acara tim.</span></li>
      <li class="flex gap-3"><span aria-hidden="true">⏰</span><span><b>Pengingat tugas</b> sehari sebelumnya, sekitar pukul 18.00.</span></li>
    </ul>
    <div id="pushStatus" aria-live="polite" class="space-y-3"><p class="opacity-70">Memuat…</p></div>
    <p class="text-xs opacity-60">Notifikasi berlaku per perangkat. Aktifkan juga di HP atau laptop lain yang Anda pakai.</p>
  </div>`);
  pushRenderSettings();
}

async function pushRenderSettings() {
  const box = document.getElementById('pushStatus');
  if (!box) return;
  window.__pushShownPerm = pushPermission();
  const BTN = 'px-4 py-2.5 rounded-full text-xs font-bold';
  const note = (cls, text) => `<div class="p-3 rounded-xl ${cls}">${text}</div>`;
  let html;
  if (pushNeedsInstall()) {
    html = note('bg-amber-500/15 border border-amber-400/30 text-amber-100', 'Di iPhone dan iPad, notifikasi hanya bisa setelah aplikasi dipasang ke Layar Utama. Pasang dulu, buka dari ikonnya, lalu aktifkan di sini.')
      + `<button onclick="closeModal();pwaOpenGuide()" class="gold-pill-btn w-full ${BTN}">📲 Lihat cara pasang</button>`;
  } else if (!pushSupported()) {
    html = note('bg-white/[0.06] border border-white/10', 'Browser ini belum mendukung notifikasi. Pakai Chrome, Edge, atau Safari terbaru.');
  } else if (pushPermission() === 'denied') {
    html = pushBlockedHtml(BTN);
  } else if (pushPermission() !== 'granted' && pushFailInfo()?.kind === 'prompt') {
    html = pushPromptHtml(BTN);
  } else if (pushFailInfo()?.kind === 'service' && !(await pushCurrent())) {
    html = pushServiceHtml(BTN);
  } else {
    const perm = pushPermission();
    let sub = perm === 'granted' ? await pushCurrent() : null;
    // Izin sudah diberikan tetapi perangkat belum terdaftar: daftarkan otomatis (kecuali sengaja dimatikan)
    if (perm === 'granted' && !sub && !pushIsOff() && !window.__pushSubscribing && !window.__pushAutoTried) {
      window.__pushAutoTried = true;
      box.innerHTML = note('bg-white/[0.06] border border-white/10', '⏳ Izin sudah diberikan. Mendaftarkan perangkat ini…');
      return pushSubscribeGranted(true);
    }
    // Sudah berlangganan di HP: pastikan server juga mengenal perangkat ini
    let onServer = null;
    if (sub) {
      try { const j = await pushCall(null, `?endpoint=${encodeURIComponent(sub.endpoint)}`); onServer = j.email ? !!j.subscribed : null; } catch { onServer = null; }
      if (onServer === false) { try { await pushRegister(sub); onServer = true; } catch { onServer = false; } }
    }
    const row = (ok, label, value) => `<li class="flex items-center justify-between gap-3 py-1.5"><span>${label}</span><span class="font-bold ${ok === true ? 'text-emerald-300' : ok === false ? 'text-rose-300' : 'opacity-70'}">${value}</span></li>`;
    const checklist = `<ul class="p-3 rounded-xl bg-white/[0.04] border border-white/10 text-xs divide-y divide-white/10">
        ${row(perm === 'granted', 'Izin notifikasi di perangkat', perm === 'granted' ? '✓ Diizinkan' : 'Belum diizinkan')}
        ${row(!!sub && onServer !== false, 'Perangkat terdaftar', sub ? (onServer === false ? '✕ Gagal terhubung' : '✓ Terdaftar') : 'Belum')}
      </ul>`;
    html = sub
      ? note('bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 font-semibold', '✓ Notifikasi aktif di perangkat ini.')
        + checklist
        + '<p class="text-xs opacity-75">Ingin memastikan? Tekan <b>Kirim notifikasi uji</b>. Bila dalam 1 menit tidak muncul di HP, periksa juga mode Jangan Ganggu dan penghemat baterai.</p>'
        + `<div class="flex flex-wrap gap-2"><button id="pushTestBtn" onclick="pushTest()" class="gold-pill-btn ${BTN}">Kirim notifikasi uji</button><button onclick="pushDisable()" class="${BTN} bg-white/10 hover:bg-white/20">Matikan di perangkat ini</button></div>`
      : note('bg-white/[0.06] border border-white/10', perm === 'granted'
          ? (pushIsOff() ? 'Notifikasi sedang Anda matikan di perangkat ini.' : `Izin sudah diberikan, tetapi perangkat belum terdaftar.${window.__pushAutoErr ? ' ' + escapeHtml(window.__pushAutoErr) : ''} Tekan tombol di bawah.`)
          : 'Notifikasi belum aktif di perangkat ini.')
        + (perm === 'granted' ? checklist : '')
        + `<button id="pushOnBtn" data-push-on onclick="pushEnable()" class="gold-pill-btn w-full ${BTN}">🔔 Aktifkan notifikasi</button>`;
  }
  if (document.getElementById('pushStatus') === box) box.innerHTML = html;
}

// Halaman pengaturan HP tidak bisa dibuka langsung dari aplikasi web, jadi langkahnya ditunjukkan sesuai perangkat.
// Begitu izin dinyalakan dan pengguna kembali ke aplikasi, notifikasi aktif sendiri (pushWatchPermission).
function pushBlockedSteps() {
  const host = location.host, ua = navigator.userAgent || '';
  const b = t => `<b>${t}</b>`;
  if (pwaIsIos()) return { title: 'iPhone / iPad', steps: [
    `Buka aplikasi ${b('Pengaturan')} (Settings) di iPhone.`,
    `Ketuk ${b('Notifikasi')}, lalu cari dan ketuk ${b('RP HUB')}.`,
    `Nyalakan ${b('Izinkan Notifikasi')}.`,
    'Kembali ke RP HUB. Notifikasi langsung aktif.'] };
  if (pwaIsAndroid() && pwaStandalone()) return { title: 'Android (aplikasi terpasang)', steps: [
    `Tekan lama ikon ${b('RP HUB')} di layar HP, lalu ketuk ${b('ⓘ Info aplikasi')}.`,
    `Ketuk ${b('Notifikasi')}, lalu nyalakan ${b('Izinkan notifikasi')}.`,
    'Kembali ke RP HUB. Notifikasi langsung aktif.'], extra:
    `Masih diblokir? Buka ${b('Chrome')} → ${b('⋮')} → ${b('Setelan')} → ${b('Setelan situs')} → ${b('Notifikasi')}, cari ${b(host)}, lalu pilih ${b('Izinkan')}.` };
  if (pwaIsAndroid()) return { title: /SamsungBrowser/i.test(ua) ? 'Samsung Internet' : 'Android (Chrome)', steps: [
    `Ketuk ikon di ${b('kiri alamat situs')} di bagian atas layar (gembok atau ikon pengaturan).`,
    `Ketuk ${b('Izin')} atau ${b('Notifikasi')}, lalu pilih ${b('Izinkan')}. Bila ada ${b('Reset izin')}, ketuk itu.`,
    'Tutup jendela kecil itu. Notifikasi langsung aktif, atau tekan Aktifkan sekali lagi.'] };
  return { title: 'Laptop / komputer', steps: [
    `Klik ikon di ${b('kiri alamat situs')} (gembok atau ikon pengaturan).`,
    `Pada ${b('Notifikasi')}, pilih ${b('Izinkan')}, atau klik ${b('Reset izin')}.`,
    'Kembali ke halaman ini. Notifikasi langsung aktif, atau tekan Aktifkan sekali lagi.'] };
}
function pushBlockedHtml(BTN) {
  const g = pushBlockedSteps();
  return `<div class="p-4 rounded-2xl bg-amber-500/10 border border-amber-400/40 space-y-3">
      <div class="font-bold text-amber-100">🔕 Notifikasi masih dimatikan di perangkat ini</div>
      <p class="text-xs opacity-85">Izinnya perlu dinyalakan sekali di pengaturan. Ikuti langkah untuk ${escapeHtml(g.title)}:</p>
      ${typeof pwaStepsHtml === 'function' ? pwaStepsHtml(g.steps) : `<ol>${g.steps.map(x => `<li>${x}</li>`).join('')}</ol>`}
      ${g.extra ? `<p class="text-[11px] opacity-75">${g.extra}</p>` : ''}
    </div>
    <button onclick="pushRecheck(true)" class="gold-pill-btn w-full ${BTN}">Saya sudah mengizinkan, cek lagi</button>`;
}
// Jendela izin tertutup tanpa pilihan, atau tidak muncul sama sekali
function pushPromptHtml(BTN) {
  const b = t => `<b>${t}</b>`, br = pushBrowser();
  const hidden = !!pushFailInfo()?.hidden;
  const ua = navigator.userAgent || '';
  const page = br === 'Opera' ? 'opera://settings/content/notifications' : br === 'Brave' ? 'brave://settings/content/notifications'
    : /Edg\//.test(ua) ? 'edge://settings/content/notifications' : /Chrome\//.test(ua) && !/Firefox|FxiOS|SamsungBrowser/.test(ua) ? 'chrome://settings/content/notifications' : '';
  let steps;
  if (pwaIsMobile()) steps = hidden
    ? [`Ketuk ikon di ${b('kiri alamat situs')} (gembok atau ikon pengaturan).`, `Ketuk ${b('Izin')} atau ${b('Notifikasi')}, lalu pilih ${b('Izinkan')}.`, 'Kembali ke RP HUB. Notifikasi langsung aktif.']
    : [`Tekan ${b('Aktifkan notifikasi')} di bawah.`, `Saat muncul pertanyaan izin, pilih ${b('Izinkan')}.`, `Bila pertanyaan itu tidak muncul, ketuk ikon di ${b('kiri alamat situs')}, lalu izinkan ${b('Notifikasi')}.`];
  else steps = hidden
    ? [`Klik ikon di ${b('kiri alamat situs')} (gembok atau ikon pengaturan), di sebelah kiri ${b(escapeHtml(location.host))}.`,
       `Pada ${b('Notifikasi')}, pilih ${b('Izinkan')}. Bila tidak ada, klik ${b('Setelan situs')} lalu ubah ${b('Notifikasi')} menjadi ${b('Izinkan')}.`,
       'Kembali ke halaman ini. Notifikasi langsung aktif.']
    : [`Klik ${b('Aktifkan notifikasi')} di bawah.`, `Jendela izin muncul di dekat alamat situs (kiri atas). Pilih ${b('Izinkan')}.`, `Bila jendela itu tidak muncul, klik ikon ${b('lonceng')} atau ${b('gembok')} di alamat situs, lalu izinkan ${b('Notifikasi')}.`];
  return `<div class="p-4 rounded-2xl bg-amber-500/10 border border-amber-400/40 space-y-3">
      <div class="font-bold text-amber-100">${hidden ? '🙈 Browser menyembunyikan jendela izin' : '⏳ Izin notifikasi belum dipilih'}</div>
      <p class="text-xs opacity-85">${hidden
        ? 'Jendela izin sudah beberapa kali ditutup, jadi browser berhenti menampilkannya. Izinkan secara manual sekali saja:'
        : 'Jendela izinnya tertutup atau tidak terlihat. Coba sekali lagi:'}</p>
      ${pwaStepsHtml(steps)}
      ${hidden && page ? `<p class="text-[11px] opacity-75">Masih belum bisa? Salin ${b(page)} ke kolom alamat, lalu pada ${b('Diizinkan (Allowed)')} tambahkan ${b(escapeHtml(location.origin))}.</p>` : ''}
    </div>
    ${br === 'Opera' ? `<p class="text-xs p-3 rounded-xl bg-white/[0.05] border border-white/10">⚠️ Catatan: Opera di komputer sering gagal mengirim notifikasi walaupun izinnya sudah diberikan (gangguan dari Opera). Paling andal: aktifkan di ${b('HP')}, atau buka RP HUB di ${b('Chrome')} / ${b('Edge')}.</p>` : ''}
    <div class="flex flex-wrap gap-2">
      <button id="pushOnBtn" data-push-on onclick="${hidden ? 'pushRecheck(true)' : 'pushEnable()'}" class="gold-pill-btn flex-1 ${BTN}">${hidden ? 'Saya sudah mengizinkan, cek lagi' : '🔔 Aktifkan notifikasi'}</button>
      ${br === 'Opera' ? `<button onclick="pushCopyLink()" class="flex-1 ${BTN} bg-white/10 hover:bg-white/20">🔗 Salin tautan RP HUB</button>` : ''}
    </div>`;
}
// Izin sudah ada tetapi layanan push browser menolak mendaftar
function pushServiceHtml(BTN) {
  const br = pushBrowser(), b = t => `<b>${t}</b>`;
  let body;
  if (br === 'Brave') body = `<p class="text-xs opacity-85">Brave mematikan layanan notifikasi secara bawaan. Nyalakan sekali:</p>
      ${pwaStepsHtml([`Buka ${b('brave://settings/privacy')} di kolom alamat.`, `Nyalakan ${b('Use Google services for push messaging')}, lalu tutup dan buka lagi Brave.`, `Kembali ke sini dan tekan ${b('Coba lagi')}.`])}`;
  else body = `<p class="text-xs opacity-85">${br === 'Opera'
      ? 'Opera di komputer sedang bermasalah dengan notifikasi. Gangguannya ada di browser Opera, bukan di RP HUB.'
      : 'Browser ini menolak mendaftarkan notifikasi.'} Supaya tetap dapat kabar:</p>
      ${pwaStepsHtml([`Buka RP HUB di ${b('Google Chrome')} atau ${b('Microsoft Edge')}, lalu aktifkan notifikasi di sana.`, `Atau aktifkan di ${b('HP')}: pasang aplikasinya ke Layar Utama, lalu buka menu Notifikasi.`, 'Pengumuman dan undangan tetap muncul di dalam aplikasi walaupun notifikasi tidak aktif.'])}`;
  return `<div class="p-4 rounded-2xl bg-amber-500/10 border border-amber-400/40 space-y-3">
      <div class="font-bold text-amber-100">⚠️ Notifikasi belum bisa aktif di ${escapeHtml(br || 'browser ini')}</div>
      ${body}
    </div>
    <div class="flex flex-wrap gap-2">
      <button onclick="pushCopyLink()" class="gold-pill-btn flex-1 ${BTN}">🔗 Salin tautan RP HUB</button>
      <button id="pushOnBtn" data-push-on onclick="pushEnable()" class="flex-1 ${BTN} bg-white/10 hover:bg-white/20">Coba lagi</button>
    </div>`;
}
async function pushCopyLink() {
  const url = location.origin + '/';
  try { await navigator.clipboard.writeText(url); showToast('Tautan disalin. Tempel di Chrome atau Edge.'); }
  catch { prompt('Salin tautan ini lalu buka di Chrome atau Edge:', url); }
}
async function pushRecheck(manual) {
  const perm = pushPermission();
  // Izin diberikan (mis. dari pengaturan HP): aktif otomatis, kecuali yang sengaja dimatikan
  if (perm === 'granted' && (manual || !pushIsOff())) {
    if (!(await pushCurrent())) { if (!manual && window.__pushSubscribing) return; return pushSubscribeGranted(!manual); }
    return pushRenderSettings();
  }
  if (perm === window.__pushShownPerm && !manual) return;
  pushRenderSettings();
  if (manual) showToast(perm === 'default' ? (pushFailInfo()?.hidden ? 'Notifikasi belum diizinkan. Ikuti langkah di layar, lalu cek lagi.' : 'Izin sudah dibuka. Tekan Aktifkan notifikasi.') : 'Notifikasi masih diblokir. Ikuti langkah di layar, lalu kembali ke sini.');
}
// Mengawasi perubahan izin: saat pengguna kembali dari pengaturan, notifikasi diaktifkan otomatis
(function pushWatchPermission() {
  const check = () => { if (document.getElementById('pushStatus') && APP_STATE.currentUser?.isLoggedIn) pushRecheck(false); };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
  window.addEventListener('focus', check);
  try { navigator.permissions?.query({ name: 'notifications' }).then(st => { st.onchange = check; }).catch(() => {}); } catch {}
})();

// ---- Ajakan mengaktifkan, sekali per kunjungan sampai aktif (atau ditunda 7 hari) ----
function pushRecentlyDeferred() {
  try { return Date.now() - Number(localStorage.getItem(PUSH_LATER_KEY) || 0) < 7 * 864e5; } catch { return false; }
}
function pushLater() {
  try { localStorage.setItem(PUSH_LATER_KEY, String(Date.now())); } catch {}
  document.getElementById('pushNotice')?.remove();
}
function pushCheckNotice() {
  if (window.__pushNoticeShown || !APP_STATE.currentUser?.isLoggedIn || !window.__hasLoadedCloudData) return;
  if (!pushSupported() || pushNeedsInstall() || pushPermission() !== 'default' || pushRecentlyDeferred() || pushFailInfo()?.kind === 'service') return;
  // Di HP yang belum memasang aplikasi, ajakan memasang didahulukan
  if (pwaIsMobile() && !pwaStandalone()) return;
  const modalOpen = !document.getElementById('appModal')?.classList.contains('hidden');
  if (modalOpen || document.getElementById('anPopup') || document.getElementById('evNotice') || document.getElementById('pwaNotice')) return;
  window.__pushNoticeShown = true;
  document.body.insertAdjacentHTML('beforeend', `<div id="pushNotice" role="status" class="no-print fixed left-3 right-3 sm:left-5 sm:right-auto bottom-5 z-[44] sm:w-[380px] apple-card p-4 shadow-2xl border border-rpGold/50 space-y-3">
    <div class="flex items-start gap-3">
      <span class="w-11 h-11 rounded-xl shrink-0 bg-rpGold/15 flex items-center justify-center text-2xl" aria-hidden="true">🔔</span>
      <div class="min-w-0 flex-1"><div class="font-bold">Aktifkan notifikasi</div>
        <p class="text-xs opacity-80 mt-0.5">Dapat kabar pengumuman, undangan event, dan pengingat tugas sehari sebelumnya.</p></div>
      <button onclick="document.getElementById('pushNotice').remove()" aria-label="Tutup" class="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 shrink-0 text-sm font-bold">✕</button>
    </div>
    <div class="flex gap-2">
      <button data-push-on onclick="pushEnable()" class="gold-pill-btn flex-1 px-4 py-2.5 rounded-full text-xs font-bold">Aktifkan</button>
      <button onclick="pushLater()" class="px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold">Nanti</button>
    </div>
  </div>`);
}

// Perangkat yang sudah aktif didaftarkan ulang sekali sehari (akun berganti, alamat push diperbarui browser)
async function pushSyncQuiet() {
  if (window.__pushSyncing || !APP_STATE.currentUser?.isLoggedIn || !window.__hasLoadedCloudData || pushPermission() !== 'granted') return;
  let mark = '';
  try { mark = localStorage.getItem(PUSH_SYNC_KEY) || ''; } catch {}
  if (mark === `${pushEmail()}|${isoDate(new Date())}`) return;
  window.__pushSyncing = true;
  try {
    const sub = await pushCurrent();
    if (sub) await pushRegister(sub);
    // Izin diberikan dari pengaturan HP tetapi belum terdaftar: daftarkan sendiri
    else if (!pushIsOff() && !pushFailInfo() && !window.__pushQuietTried) { window.__pushQuietTried = true; window.__pushSyncing = false; return pushSubscribeGranted(true); }
  } catch {} finally { window.__pushSyncing = false; }
}

// ---- Membuka bagian yang dituju notifikasi (?open=announce | weekly | sop | profile | schedule&date=YYYY-MM-DD) ----
function pushOpenTarget(href) {
  let u;
  try { u = new URL(href, location.origin); } catch { return false; }
  const open = u.searchParams.get('open'), date = u.searchParams.get('date') || '';
  if (!['announce', 'weekly', 'schedule', 'sop', 'profile'].includes(open)) return false;
  // Catatan/ucapan baru: buka papan di profil saya sendiri
  if (open === 'profile') {
    const me = typeof funMe === 'function' ? funMe() : null;
    if (typeof isAppModalOpen === 'function' && isAppModalOpen()) closeModal();
    navigateTo('team');
    if (me) setTimeout(() => openMemberDetailModal(me.id, 'board'), 50);
    return true;
  }
  if (open === 'schedule' && /^\d{4}-\d{2}-\d{2}$/.test(date) && typeof goToCalendarMonth === 'function') goToCalendarMonth(date.slice(0, 7), date);
  if (typeof isAppModalOpen === 'function' && isAppModalOpen()) closeModal();
  // Pengingat SOP: yang tidak punya menu SOP diarahkan ke Setlist
  navigateTo(open === 'sop' && !(typeof canAccessSopTab === 'function' && canAccessSopTab()) ? 'setlist' : open);
  return true;
}
(function pushHandleLaunch() {
  const params = new URLSearchParams(location.search);
  if (params.get('open')) {
    const href = location.href;
    const tick = setInterval(() => {
      if (!window.__hasLoadedCloudData || typeof navigateTo !== 'function') return;
      clearInterval(tick);
      pushOpenTarget(href);
      params.delete('open'); params.delete('date');
      history.replaceState(null, '', location.pathname + (params.toString() ? `?${params}` : '') + location.hash);
    }, 300);
    setTimeout(() => clearInterval(tick), 30000);
  }
  navigator.serviceWorker?.addEventListener('message', e => { if (e.data?.type === 'rp-open') pushOpenTarget(e.data.url); });
})();

setTimeout(() => setInterval(() => { pushCheckNotice(); pushSyncQuiet(); }, 3000), 8000);
