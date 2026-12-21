// Fitur ringan supaya RP HUB lebih seru: confetti, ucapan setelah tugas pelayanan, ulang tahun,
// ayat hari ini (bisa dibagikan), dan RP Wrapped (rangkuman pelayanan setahun, bisa dibagikan sebagai gambar).
const FUN_GOLD = ['#E5B567', '#F5D9A8', '#C9973F', '#FFFFFF', '#FDE68A', '#A7F3D0'];
const funLs = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
const funEmail = () => (APP_STATE.currentUser?.email || '').toLowerCase();
const funMe = () => (APP_STATE.teamMembers || []).find(m => (m.email || '').toLowerCase() === funEmail()) || null;
const funIsEn = () => typeof i18nLang === 'string' && i18nLang === 'en';
const funL = (id, en) => funIsEn() ? en : id; // teks di gambar (canvas) tidak ikut diterjemahkan otomatis

// ----- Confetti -----
function rpCelebrate(emoji) {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || document.hidden) return;
  const cv = document.createElement('canvas');
  cv.setAttribute('aria-hidden', 'true');
  cv.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:10000';
  document.body.appendChild(cv);
  const dpr = Math.min(2, window.devicePixelRatio || 1), W = innerWidth, H = innerHeight;
  cv.width = W * dpr; cv.height = H * dpr;
  const ctx = cv.getContext('2d');
  ctx.scale(dpr, dpr);
  const parts = Array.from({ length: W < 600 ? 90 : 150 }, (_, i) => ({
    x: W / 2 + (Math.random() - 0.5) * W * 0.3, y: H * 0.35 + (Math.random() - 0.5) * 60,
    vx: (Math.random() - 0.5) * 14, vy: -Math.random() * 13 - 4, r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.3,
    w: 6 + Math.random() * 6, h: 8 + Math.random() * 8, c: FUN_GOLD[i % FUN_GOLD.length], e: emoji && i % 9 === 0
  }));
  const t0 = performance.now();
  (function frame(t) {
    const k = (t - t0) / 2200;
    ctx.clearRect(0, 0, W, H);
    parts.forEach(p => {
      p.vy += 0.35; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      ctx.save(); ctx.globalAlpha = Math.max(0, 1 - k * k); ctx.translate(p.x, p.y); ctx.rotate(p.r);
      if (p.e) { ctx.font = '22px system-ui'; ctx.fillText(emoji, -11, 8); } else { ctx.fillStyle = p.c; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); }
      ctx.restore();
    });
    if (k < 1) requestAnimationFrame(frame); else cv.remove();
  })(t0);
}

// ----- Bagikan gambar (canvas → file) -----
async function funShareCanvas(canvas, fileName, text) {
  const blob = await new Promise(r => canvas.toBlob(r, 'image/png'));
  if (!blob) return showToast('Gambar belum bisa dibuat.');
  const file = new File([blob], fileName, { type: 'image/png' });
  try {
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text }); return; }
  } catch (e) { if (e?.name === 'AbortError') return; }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: fileName });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  showToast('Gambar tersimpan. Bagikan dari galeri atau folder unduhan.');
}
function funWrap(ctx, text, maxW) {
  const lines = [];
  String(text).split('\n').forEach(par => {
    let line = '';
    par.split(' ').forEach(w => { const t = line ? `${line} ${w}` : w; if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; });
    lines.push(line);
  });
  return lines;
}
function funCanvasBase(w, h) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#1A1408'); g.addColorStop(0.5, '#0B0F17'); g.addColorStop(1, '#090C11');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  const r = ctx.createRadialGradient(w * 0.15, h * 0.08, 10, w * 0.15, h * 0.08, w * 0.9);
  r.addColorStop(0, 'rgba(229,181,103,.35)'); r.addColorStop(1, 'rgba(229,181,103,0)');
  ctx.fillStyle = r; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(229,181,103,.5)'; ctx.lineWidth = 4; ctx.strokeRect(36, 36, w - 72, h - 72);
  return { cv, ctx };
}
const FUN_FONT = '"Plus Jakarta Sans", system-ui, sans-serif';

// ----- Ucapan setelah tugas pelayanan -----
function funThanksHtml(pastDuties) {
  const done = new Set(funLs.get('RP_THANKS', []));
  const from = isoDate(new Date(Date.now() - 7 * 864e5));
  const d = (pastDuties || []).find(x => x.schedule.date >= from && !done.has(x.schedule.id));
  if (!d) return '';
  const s = d.schedule;
  const seen = funLs.get('RP_THANKS_SEEN', []);
  if (!seen.includes(s.id)) { funLs.set('RP_THANKS_SEEN', [...seen, s.id].slice(-40)); setTimeout(() => rpCelebrate('🎉'), 500); }
  return `<section class="fun-thanks apple-card p-4 sm:p-5" aria-live="polite">
    <div class="fun-thanks-ico" aria-hidden="true">🎉</div>
    <div class="min-w-0 flex-1"><h3 class="font-extrabold text-base sm:text-lg">Terima kasih sudah melayani!</h3>
      <p class="text-sm opacity-85">${escapeHtml(s.dateLabel)} • ${escapeHtml(getBranchShortName(s.branchId))} — ${escapeHtml(d.positions.join(', '))}</p>
      <p class="text-xs opacity-70 mt-1">Setiap pelayanan Anda berarti. Jangan lupa beri kudos untuk rekan satu tim dan isi absensi.</p>
      <div class="flex flex-wrap gap-2 mt-3">
        <button onclick="document.querySelector('.kd-chip')?.closest('section')?.scrollIntoView({behavior:'smooth',block:'center'})" class="gold-pill-btn px-4 py-2 rounded-full text-xs font-bold">💛 Beri kudos</button>
        ${typeof abOpenDate === 'function' ? `<button onclick="abOpenDate('${escapeJsArg(s.date)}')" class="px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold">📝 Isi absensi</button>` : ''}
        <button onclick="funThanksDone('${escapeJsArg(s.id)}')" class="px-4 py-2 rounded-full bg-white/5 hover:bg-white/15 text-xs font-semibold">Tutup</button>
      </div></div>
  </section>`;
}
function funThanksDone(id) { funLs.set('RP_THANKS', [...funLs.get('RP_THANKS', []), id].slice(-60)); renderCurrentView(); }

// ----- Ulang tahun: ucapan langsung lewat aplikasi (/api/points op 'wish') -----
window.__wish = window.__wish || { data: null, at: 0, loading: false };
function funBirthdays() {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return (APP_STATE.teamMembers || []).filter(m => /^\d{4}-\d{2}-\d{2}$/.test(m.birthday || '') && !/^tim\s/i.test(m.nickname || '')).map(m => {
    const [, mo, da] = m.birthday.split('-').map(Number);
    let date = new Date(today.getFullYear(), mo - 1, da);
    let days = Math.round((date - today) / 864e5);
    if (days < -3) { date = new Date(today.getFullYear() + 1, mo - 1, da); days = Math.round((date - today) / 864e5); }
    if (days > 360) { date = new Date(today.getFullYear() - 1, mo - 1, da); days = Math.round((date - today) / 864e5); }
    return { m, days, next: date };
  }).filter(x => x.days >= -3 && x.days <= 7).sort((a, b) => a.days - b.days);
}
function funWishLoad(force) {
  const s = window.__wish;
  if (!APP_STATE.currentUser?.isLoggedIn || s.loading || (!force && s.at && Date.now() - s.at < 120000)) return;
  if (!force && s.failAt && Date.now() - s.failAt < 120000) return;
  s.loading = true;
  fetch('/api/points?view=wishes').then(r => r.json()).then(j => {
    if (!j.success) throw 0;
    Object.assign(s, { data: j, at: Date.now() });
    if (APP_STATE.activeTab === 'weekly' && !(typeof isAppModalOpen === 'function' && isAppModalOpen())) renderCurrentView();
  }).catch(() => { s.failAt = Date.now(); }).finally(() => { s.loading = false; });
}
const funWishText = m => `Selamat ulang tahun, ${m.nickname || m.fullName}! 🎂 Tuhan Yesus memberkati, memberi kesehatan, sukacita, dan semakin dipakai dalam pelayanan-Nya.`;
function funBirthdayHtml() {
  const list = funBirthdays(), me = funMe();
  const w = window.__wish.data;
  const received = w?.received || [];
  if (!list.length && !received.length) return '';
  funWishLoad();
  const mine = list.find(x => x.days <= 0 && x.m.id === me?.id);
  if (mine && mine.days === 0) {
    const k = `RP_BDAY_${isoDate(new Date())}`;
    if (!funLs.get(k, false)) { funLs.set(k, true); setTimeout(() => rpCelebrate('🎂'), 600); }
  }
  const sent = new Set((w?.sent || []).map(x => x.to));
  const lang = funIsEn() ? 'en-GB' : 'id-ID';
  const row = ({ m, days, next }) => {
    const wa = typeof normalizeWaNumber === 'function' ? normalizeWaNumber(m.phone) : '';
    const when = days === 0 ? 'Hari ini' : days === 1 ? 'Besok' : days === -1 ? 'Kemarin' : days < 0 ? `${-days} hari lalu` : next.toLocaleDateString(lang, { weekday: 'long', day: 'numeric', month: 'short' });
    const count = w?.counts?.[m.id] || 0;
    const canWish = days <= 0 && m.id !== me?.id;
    return `<li class="flex items-center gap-3 ${days <= 0 ? 'fun-bday-today' : ''}">
      <img src="${escapeHtml(getMemberPhotoUrl(m, m.nickname || 'RP'))}" alt="" class="w-9 h-9 rounded-full object-cover border border-rpGold/40 shrink-0" onerror="this.src='${escapeHtml(getMemberAvatarFallbackUrl(m.nickname || 'RP'))}'" />
      <span class="min-w-0 flex-1"><b class="block truncate" data-no-i18n>${escapeHtml(m.nickname || m.fullName)}</b><small class="opacity-75">${days <= 0 ? '<span aria-hidden="true">🎂 </span>' : ''}<span>${escapeHtml(when)}</span>${count ? ` <span>• 💌 ${count} ucapan</span>` : ''}</small></span>
      ${canWish ? `<span class="flex items-center gap-1.5 shrink-0">${sent.has(m.id)
        ? '<span class="px-3 py-1.5 rounded-full bg-rpGold/15 text-rpGold text-[11px] font-bold">💌 Terkirim</span>'
        : `<button onclick="openWishModal('${escapeJsArg(m.id)}')" class="gold-pill-btn px-3 py-1.5 rounded-full text-[11px] font-bold">💌 Kirim ucapan</button>`}
        ${wa ? `<a href="https://wa.me/${wa}?text=${encodeURIComponent(funWishText(m))}" target="_blank" rel="noopener" aria-label="Kirim lewat WhatsApp" title="Kirim lewat WhatsApp" class="w-8 h-8 grid place-items-center rounded-full wa-green-btn text-[11px] font-bold">WA</a>` : ''}</span>` : ''}
    </li>`;
  };
  return `<section class="apple-card p-4 sm:p-5 space-y-3">
    ${mine ? `<div class="fun-bday-me"><b>🎉 Selamat ulang tahun, <span data-no-i18n>${escapeHtml(me.nickname || '')}</span>!</b><p class="text-xs opacity-85 mt-0.5">Kiranya Tuhan memberkati tahun yang baru ini dengan sukacita dan kesehatan.</p></div>` : ''}
    ${received.length ? `<div><h4 class="font-bold text-sm mb-2">💌 Ucapan untuk Anda (${received.length})</h4><ul class="space-y-2 max-h-72 overflow-y-auto pr-1">${received.map(x => `<li class="kd-item"><b data-no-i18n>${escapeHtml(x.fromName)}</b><p class="mt-0.5 whitespace-pre-wrap" data-no-i18n>${escapeHtml(x.msg)}</p></li>`).join('')}</ul></div>` : ''}
    ${list.length ? `<h3 class="font-bold">🎂 Ulang tahun minggu ini</h3><ul class="space-y-2.5">${list.map(row).join('')}</ul>` : ''}
  </section>`;
}
function openWishModal(memberId) {
  const m = (APP_STATE.teamMembers || []).find(x => x.id === memberId);
  if (!m) return;
  const quick = [funWishText(m), 'Selamat ulang tahun! Kiranya kasih karunia Tuhan selalu menyertai langkahmu 🙏', 'Happy birthday! Tetap semangat melayani, God bless you 🎉'];
  openModal(`Ucapan untuk ${m.nickname || m.fullName}`, `<div class="space-y-3 text-sm">
    <p class="opacity-75">Ucapan dikirim lewat RP HUB dan muncul di dashboard ${escapeHtml(m.nickname || m.fullName)}, disertai notifikasi bila notifikasinya aktif.</p>
    <div class="flex flex-col gap-1.5">${quick.map(q => `<button type="button" onclick="document.getElementById('whMsg').value=this.textContent" class="text-left px-3 py-2 rounded-xl bg-white/[0.07] hover:bg-white/15 text-xs">${escapeHtml(q)}</button>`).join('')}</div>
    <textarea id="whMsg" rows="4" maxlength="300" placeholder="Tulis ucapan Anda" aria-label="Ucapan ulang tahun" class="w-full px-3.5 py-2 rounded-xl bg-black/25 border border-white/15 text-sm focus:border-rpGold focus:outline-none"></textarea>
    <p id="whErr" class="hidden p-3 rounded-xl bg-rose-500/20 text-sm" role="alert"></p>
    <div class="flex justify-end gap-2"><button onclick="closeModal()" class="px-4 py-2 rounded-full bg-white/10 text-xs font-semibold">Batal</button><button id="whSend" onclick="sendWish('${escapeJsArg(memberId)}')" class="gold-pill-btn px-5 py-2 rounded-full text-xs font-bold">💌 Kirim ucapan</button></div>
  </div>`);
}
async function sendWish(memberId) {
  const btn = document.getElementById('whSend'), err = document.getElementById('whErr'), msg = document.getElementById('whMsg').value.trim();
  const fail = m => { err.textContent = m; err.classList.remove('hidden'); btn.disabled = false; btn.textContent = '💌 Kirim ucapan'; };
  if (!msg) return fail('Tulis ucapannya dulu.');
  btn.disabled = true; btn.textContent = 'Mengirim…';
  try {
    const r = await fetch('/api/points', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'wish', to: memberId, msg }) });
    const j = await r.json().catch(() => ({}));
    if (!j.success) return fail(j.message || 'Ucapan belum terkirim. Coba lagi.');
    Object.assign(window.__wish, { data: j, at: Date.now() });
    closeModal();
    rpCelebrate('🎂');
    showToast('Ucapan terkirim. Terima kasih sudah memberkati!');
    renderCurrentView();
  } catch { fail('Ucapan belum terkirim. Periksa koneksi lalu coba lagi.'); }
}

// ----- Ayat hari ini -----
const FUN_VERSES = [
  ['1PE.2:9', '1 Petrus 2:9'], ['PSA.23:1', 'Mazmur 23:1'], ['PHP.4:13', 'Filipi 4:13'], ['JER.29:11', 'Yeremia 29:11'], ['ISA.40:31', 'Yesaya 40:31'],
  ['PRO.3:5-6', 'Amsal 3:5-6'], ['ROM.8:28', 'Roma 8:28'], ['JHN.3:16', 'Yohanes 3:16'], ['PSA.100:4', 'Mazmur 100:4'], ['COL.3:23', 'Kolose 3:23'],
  ['PSA.95:6', 'Mazmur 95:6'], ['JOS.1:9', 'Yosua 1:9'], ['MAT.6:33', 'Matius 6:33'], ['2CO.5:17', '2 Korintus 5:17'], ['GAL.6:9', 'Galatia 6:9'],
  ['PSA.46:2', 'Mazmur 46:2'], ['ISA.41:10', 'Yesaya 41:10'], ['LAM.3:22-23', 'Ratapan 3:22-23'], ['PHP.4:6-7', 'Filipi 4:6-7'], ['HEB.12:2', 'Ibrani 12:2'],
  ['PSA.150:6', 'Mazmur 150:6'], ['ROM.12:1', 'Roma 12:1'], ['EPH.2:10', 'Efesus 2:10'], ['1CO.15:58', '1 Korintus 15:58'], ['PSA.34:2', 'Mazmur 34:2'],
  ['JHN.4:24', 'Yohanes 4:24'], ['MIC.6:8', 'Mikha 6:8'], ['PSA.27:1', 'Mazmur 27:1'], ['1TH.5:16-18', '1 Tesalonika 5:16-18'], ['HEB.13:15', 'Ibrani 13:15'],
  ['PSA.121:1-2', 'Mazmur 121:1-2'], ['ZEP.3:17', 'Zefanya 3:17'], ['JAS.1:17', 'Yakobus 1:17'], ['PSA.37:5', 'Mazmur 37:5'], ['MAT.11:28', 'Matius 11:28'],
  ['ROM.15:13', 'Roma 15:13'], ['PSA.16:11', 'Mazmur 16:11'], ['ISA.43:2', 'Yesaya 43:2'], ['NUM.6:24-26', 'Bilangan 6:24-26'], ['PSA.96:1-2', 'Mazmur 96:1-2'],
  ['1PE.4:10', '1 Petrus 4:10'], ['COL.3:16', 'Kolose 3:16'], ['PSA.118:24', 'Mazmur 118:24'], ['2TI.1:7', '2 Timotius 1:7'], ['JHN.15:5', 'Yohanes 15:5'],
  ['PSA.139:14', 'Mazmur 139:14'], ['DEU.31:8', 'Ulangan 31:8'], ['ROM.5:8', 'Roma 5:8'], ['PSA.103:1-2', 'Mazmur 103:1-2'], ['HAB.3:17-18', 'Habakuk 3:17-18']
];
window.__verse = window.__verse || {};
function funVerseToday() {
  const d = new Date(), start = new Date(d.getFullYear(), 0, 0);
  const n = Math.floor((d - start) / 864e5) + d.getFullYear();
  return FUN_VERSES[n % FUN_VERSES.length];
}
function funVerseHtml() {
  const [ref, label] = funVerseToday(), st = window.__verse;
  if (st.ref !== ref) {
    Object.assign(st, { ref, text: '', failed: false });
    fetch(`/api/bible?ref=${encodeURIComponent(ref)}`).then(r => r.json()).then(j => {
      if (!j.success) throw 0;
      st.text = j.verses.map(v => v.text).join(' ');
    }).catch(() => { st.failed = true; }).finally(() => {
      const el = document.querySelector('[data-fun-verse]');
      if (el) el.outerHTML = funVerseHtml();
    });
  }
  return `<section class="fun-verse apple-card p-4 sm:p-5 space-y-3" data-fun-verse>
    <div class="flex items-center justify-between gap-2"><h3 class="font-bold">📖 Ayat hari ini</h3><small class="opacity-60" title="Terjemahan Baru (LAI)">TB</small></div>
    ${st.text ? `<blockquote class="fun-verse-text" data-no-i18n>“${escapeHtml(st.text)}”</blockquote>` : st.failed ? '<p class="text-sm opacity-70">Isi ayat belum bisa dimuat.</p>' : '<p class="text-sm opacity-70">Memuat ayat…</p>'}
    <div class="flex flex-wrap items-center justify-between gap-2"><b class="text-rpGold text-sm" data-no-i18n>${escapeHtml(label)}</b>
      ${st.text ? `<div class="flex gap-1.5"><button onclick="funShareVerseImage()" class="px-3 py-1.5 rounded-full bg-rpGold/20 text-rpGold text-[11px] font-bold">🖼 Bagikan gambar</button><a href="https://wa.me/?text=${encodeURIComponent(`📖 ${label}\n“${st.text}”\n\n— Ayat hari ini, ROYAL PRIESTHOOD Digital HUB`)}" target="_blank" rel="noopener" class="px-3 py-1.5 rounded-full wa-green-btn text-[11px] font-bold">WhatsApp</a></div>` : ''}</div>
  </section>`;
}
function funShareVerseImage() {
  const [, label] = funVerseToday(), text = window.__verse.text;
  if (!text) return;
  const { cv, ctx } = funCanvasBase(1080, 1350);
  ctx.fillStyle = '#E5B567'; ctx.font = `800 34px ${FUN_FONT}`; ctx.fillText(funL('AYAT HARI INI', 'VERSE OF THE DAY'), 100, 170);
  let size = 58, lines;
  do { ctx.font = `600 ${size}px ${FUN_FONT}`; lines = funWrap(ctx, `“${text}”`, 880); size -= 4; } while (lines.length * size * 1.4 > 760 && size > 30);
  ctx.fillStyle = '#FFFFFF';
  const lh = (size + 4) * 1.4, top = 260 + (760 - lines.length * lh) / 2;
  lines.forEach((l, i) => ctx.fillText(l, 100, top + i * lh));
  ctx.fillStyle = '#E5B567'; ctx.font = `800 46px ${FUN_FONT}`; ctx.fillText(label + ' (TB)', 100, 1130);
  ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.font = `600 28px ${FUN_FONT}`; ctx.fillText('ROYAL PRIESTHOOD Digital HUB', 100, 1220);
  funShareCanvas(cv, `ayat-${isoDate(new Date())}.png`, `📖 ${label}`);
}

// ----- RP Wrapped -----
function funWrappedYear() {
  const d = new Date();
  return d.getMonth() === 11 ? d.getFullYear() : d.getMonth() === 0 ? d.getFullYear() - 1 : null;
}
function funWrappedCardHtml() {
  const y = funWrappedYear();
  if (!y) return '';
  return `<button onclick="openWrapped(${y})" class="fun-wrapped-card apple-card p-4 sm:p-5 text-left">
    <span class="text-3xl" aria-hidden="true">🎁</span>
    <span class="min-w-0"><b class="block text-base sm:text-lg">RP Wrapped ${y}</b><small class="block opacity-80">Lihat perjalanan pelayanan Anda setahun ini, lalu bagikan.</small></span>
    <span class="ml-auto text-rpGold font-bold text-sm shrink-0">Buka →</span>
  </button>`;
}
async function funWrappedStats(year) {
  const today = isoDate(new Date()), y = String(year);
  const months = Array.from({ length: 12 }, (_, i) => `${y}-${String(i + 1).padStart(2, '0')}`).filter(mk => mk <= today.slice(0, 7));
  for (const mk of months) if (typeof isServiceMonthUnloaded === 'function' && isServiceMonthUnloaded(mk)) await loadArchivedServiceMonth(mk, { silent: true }).catch(() => {});
  const me = funMe(), names = new Set([me?.nickname, me?.fullName, APP_STATE.currentUser?.nickname].filter(Boolean).map(s => s.toLowerCase()));
  const mine = (APP_STATE.schedules || []).filter(s => (s.date || '').startsWith(y) && s.date <= today)
    .map(s => ({ s, pos: Object.entries(s.assignments || {}).filter(([, list]) => (list || []).some(n => names.has(String(n).toLowerCase()))).map(([p]) => p) }))
    .filter(x => x.pos.length).sort((a, b) => a.s.date.localeCompare(b.s.date));
  const count = (arr) => { const m = new Map(); arr.forEach(k => m.set(k, (m.get(k) || 0) + 1)); return [...m.entries()].sort((a, b) => b[1] - a[1]); };
  const positions = count(mine.flatMap(x => x.pos));
  const branches = count(mine.map(x => getBranchShortName(x.s.branchId)));
  const mates = count(mine.flatMap(x => [...new Set(Object.values(x.s.assignments || {}).flat())].filter(n => n && !names.has(String(n).toLowerCase()) && !/^tim\s/i.test(n))));
  const songs = count(mine.flatMap(x => (APP_STATE.setlists?.[x.s.id]?.songs || []).map(s => s.title).filter(Boolean)));
  const pt = window.__pt?.data?.me, bd = typeof bdOf === 'function' && me ? bdOf(me.id) : null;
  const badgeCount = bd ? Object.values(bd.cumulative).reduce((a, b) => a + b, 0) + bd.current.length + bd.milestones.length : 0;
  const kudos = (window.__kd?.data?.received || []).filter(k => String(k.at).startsWith(y)).length;
  return { year, nick: me?.nickname || APP_STATE.currentUser?.nickname || 'Pelayan', services: mine.length, positions, branches, mates, songs, distinctSongs: songs.length,
    first: mine[0]?.s, last: mine[mine.length - 1]?.s, activeDays: pt?.days ?? 0, best: pt?.best ?? 0, points: pt?.points ?? 0, badgeCount, kudos };
}
async function openWrapped(year) {
  openModal(`RP Wrapped ${year}`, '<div class="py-10 text-center text-sm opacity-80">Menyiapkan rangkuman pelayanan Anda…</div>');
  if (typeof ptLoad === 'function') ptLoad();
  if (typeof kdLoad === 'function') kdLoad();
  if (typeof bdLoad === 'function') bdLoad();
  const w = await funWrappedStats(year);
  window.__wrap = { w, i: 0 };
  funWrapRender();
  setTimeout(() => rpCelebrate('✨'), 300);
}
function funWrapSlides(w) {
  const top = (list, n) => list.slice(0, n).map(([k, v], i) => `<li><span>${i + 1}</span><b data-no-i18n>${escapeHtml(k)}</b><em>${v}×</em></li>`).join('');
  return [
    `<div class="fun-w-big">🎁</div><h3>RP Wrapped ${w.year}</h3><p data-no-i18n class="fun-w-name">${escapeHtml(w.nick)}</p><p class="opacity-80">Mari lihat kembali perjalanan pelayanan Anda tahun ini.</p>`,
    `<p class="opacity-80">Tahun ini Anda melayani</p><div class="fun-w-num">${w.services}</div><p class="opacity-80">kali di ibadah</p>${w.positions.length ? `<ol class="fun-w-list">${top(w.positions, 4)}</ol>` : ''}${w.first ? `<p class="text-xs opacity-70 mt-3">Pertama: ${escapeHtml(w.first.dateLabel)} • Terakhir: ${escapeHtml(w.last.dateLabel)}</p>` : ''}`,
    w.songs.length ? `<p class="opacity-80">Lagu yang paling sering Anda layani</p><div class="fun-w-num">${w.distinctSongs}</div><p class="opacity-80">lagu berbeda</p><ol class="fun-w-list">${top(w.songs, 5)}</ol>`
      : `<p class="opacity-80">Lagu yang paling sering Anda layani</p><p class="mt-4">Belum ada setlist yang tercatat tahun ini.</p>`,
    w.mates.length ? `<p class="opacity-80">Rekan pelayanan paling sering bersama Anda</p><ol class="fun-w-list mt-4">${top(w.mates, 5)}</ol>${w.branches.length ? `<p class="text-xs opacity-70 mt-3">Cabang: ${w.branches.map(([b, n]) => `${escapeHtml(b)} (${n})`).join(', ')}</p>` : ''}`
      : `<p class="opacity-80">Rekan pelayanan paling sering bersama Anda</p><p class="mt-4">Belum ada data tim tahun ini.</p>`,
    `<p class="opacity-80">Keaktifan di RP HUB</p><div class="fun-w-grid"><div><b>${w.activeDays}</b><small>hari aktif</small></div><div><b>${w.best}</b><small>streak terbaik</small></div><div><b>${w.badgeCount}</b><small>badge</small></div><div><b>${w.kudos}</b><small>kudos diterima</small></div></div>`,
    `<div class="fun-w-big">👑</div><p class="fun-w-quote">“Tetapi kamulah bangsa yang terpilih, imamat yang rajani…”</p><p class="text-rpGold font-bold">1 Petrus 2:9</p><p class="opacity-80 mt-3">Terima kasih sudah setia melayani tahun ini!</p>
     <button onclick="funShareWrapped()" class="gold-pill-btn px-5 py-2.5 rounded-full text-sm font-bold mt-4">📤 Bagikan RP Wrapped</button>`
  ];
}
function funWrapRender() {
  const { w, i } = window.__wrap, slides = funWrapSlides(w);
  document.getElementById('modalBody').innerHTML = `<div class="fun-wrap">
    <div class="fun-w-dots" role="tablist" aria-label="Halaman">${slides.map((_, k) => `<button role="tab" aria-selected="${k === i}" aria-label="${k + 1}" onclick="window.__wrap.i=${k};funWrapRender()" class="${k === i ? 'on' : ''} ${k < i ? 'done' : ''}"></button>`).join('')}</div>
    <div class="fun-w-slide" aria-live="polite">${slides[i]}</div>
    <div class="flex justify-between gap-2"><button onclick="window.__wrap.i=Math.max(0,window.__wrap.i-1);funWrapRender()" ${i === 0 ? 'disabled' : ''} class="px-4 py-2 rounded-full bg-white/10 text-xs font-bold disabled:opacity-30">← Sebelumnya</button>
      ${i < slides.length - 1 ? `<button onclick="window.__wrap.i++;funWrapRender()" class="gold-pill-btn px-5 py-2 rounded-full text-xs font-bold">Lanjut →</button>` : `<button onclick="closeModal()" class="px-4 py-2 rounded-full bg-white/10 text-xs font-bold">Selesai</button>`}</div>
  </div>`;
}
function funShareWrapped() {
  const w = window.__wrap?.w;
  if (!w) return;
  const { cv, ctx } = funCanvasBase(1080, 1920);
  const t = (s, x, y, font, color = '#FFFFFF') => { ctx.font = `${font} ${FUN_FONT}`; ctx.fillStyle = color; ctx.fillText(s, x, y); };
  t('RP WRAPPED ' + w.year, 100, 190, '800 40px', '#E5B567');
  t(w.nick, 100, 290, '800 84px');
  t(`${w.services}`, 100, 500, '800 200px', '#E5B567');
  t(funL('kali melayani di ibadah', 'services served'), 100, 570, '600 40px');
  const col = (title, list, x, y) => {
    t(title, x, y, '800 32px', '#E5B567');
    list.slice(0, 5).forEach(([k, v], i) => {
      ctx.font = `600 36px ${FUN_FONT}`;
      let s = `${i + 1}. ${k}`;
      while (ctx.measureText(s).width > 330 && s.length > 4) s = s.slice(0, -2) + '…';
      t(s, x, y + 64 + i * 58, '600 36px'); t(`${v}×`, x + 350, y + 64 + i * 58, '600 30px', 'rgba(255,255,255,.6)');
    });
  };
  col(funL('POSISI', 'POSITIONS'), w.positions, 100, 700);
  col(funL('REKAN TERDEKAT', 'CLOSEST TEAMMATES'), w.mates, 560, 700);
  if (w.songs.length) col(funL('LAGU FAVORIT', 'TOP SONGS'), w.songs, 100, 1120);
  const stats = [[w.activeDays, funL('hari aktif', 'active days')], [w.best, funL('streak terbaik', 'best streak')], [w.badgeCount, 'badge'], [w.kudos, 'kudos']];
  stats.forEach(([n, l], i) => { const x = 100 + i * 230; t(String(n), x, 1600, '800 72px', '#E5B567'); t(l, x, 1650, '600 28px', 'rgba(255,255,255,.75)'); });
  t(funL('1 Petrus 2:9', '1 Peter 2:9') + ' • ROYAL PRIESTHOOD Digital HUB', 100, 1800, '600 30px', 'rgba(255,255,255,.7)');
  funShareCanvas(cv, `rp-wrapped-${w.year}.png`, `🎁 RP Wrapped ${w.year}`);
}

// ----- MY DASHBOARD -----
function funTopHtml(pastDuties) {
  if (!APP_STATE.currentUser?.isLoggedIn) return '';
  const side = [funWrappedCardHtml(), funBirthdayHtml()].filter(Boolean).join('');
  return `${funThanksHtml(pastDuties)}<div class="fun-grid ${side ? '' : 'is-single'}">${funVerseHtml()}${side ? `<div class="space-y-4">${side}</div>` : ''}</div>`;
}
