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
// Gambar yang sudah jadi tampil di pratinjau dengan pilihan Salin / Bagikan / Unduh.
// Salin hanya menaruh SATU gambar PNG di clipboard (menu "Copy" bawaan HP/Mac bisa menaruh dua salinan
// sehingga WhatsApp mengirim gambar dobel). Bagikan hanya mengirim file, tanpa teks tambahan.
async function funShareCanvas(canvas, fileName) {
  const blob = await new Promise(r => canvas.toBlob(r, 'image/png'));
  if (!blob) return showToast('Gambar belum bisa dibuat.');
  funShareSheet(blob, fileName);
}
function funShareSheetClose() {
  const el = document.getElementById('funSheet');
  if (!el) return;
  URL.revokeObjectURL(el.dataset.url);
  el.remove();
  document.removeEventListener('keydown', funShareSheetKey);
}
function funShareSheetKey(e) { if (e.key === 'Escape') funShareSheetClose(); }
function funShareSheet(blob, fileName) {
  funShareSheetClose();
  const url = URL.createObjectURL(blob), file = new File([blob], fileName, { type: 'image/png' });
  const canCopy = !!(navigator.clipboard?.write && window.ClipboardItem);
  let canShare = false;
  try { canShare = !!navigator.canShare?.({ files: [file] }); } catch {}
  const el = document.createElement('div');
  el.id = 'funSheet'; el.className = 'fun-sheet'; el.dataset.url = url;
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Bagikan gambar');
  el.innerHTML = `<div class="fun-sheet-card">
    <img src="${url}" alt="Pratinjau gambar" class="fun-sheet-img" />
    <p class="text-xs opacity-75 text-center">Salin lalu tempel sekali di WhatsApp, atau bagikan langsung.</p>
    <div class="grid gap-2 ${canCopy && canShare ? 'grid-cols-3' : canCopy || canShare ? 'grid-cols-2' : 'grid-cols-1'}">
      ${canCopy ? '<button data-act="copy" class="gold-pill-btn px-2 py-2.5 rounded-full text-xs font-bold whitespace-nowrap">📋 Salin gambar</button>' : ''}
      ${canShare ? '<button data-act="share" class="px-2 py-2.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold whitespace-nowrap">📤 Bagikan</button>' : ''}
      <button data-act="save" class="px-2 py-2.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold whitespace-nowrap">⬇ Unduh</button>
    </div>
    <button data-act="close" class="w-full px-3 py-2 rounded-full text-xs font-semibold opacity-80 hover:opacity-100">Tutup</button>
  </div>`;
  el.addEventListener('click', async e => {
    if (e.target === el) return funShareSheetClose();
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'close') return funShareSheetClose();
    if (act === 'copy') {
      try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); showToast('Gambar tersalin. Tempel (paste) sekali di WhatsApp.'); funShareSheetClose(); }
      catch { showToast('Gambar belum bisa disalin. Pakai Bagikan atau Unduh.'); }
    } else if (act === 'share') {
      try { await navigator.share({ files: [file] }); funShareSheetClose(); } catch (err) { if (err?.name !== 'AbortError') showToast('Belum bisa membagikan. Pakai Unduh.'); }
    } else if (act === 'save') {
      const a = Object.assign(document.createElement('a'), { href: url, download: fileName });
      document.body.appendChild(a); a.click(); a.remove();
      showToast('Gambar tersimpan. Bagikan dari galeri atau folder unduhan.');
    }
  });
  document.body.appendChild(el);
  document.addEventListener('keydown', funShareSheetKey);
  el.querySelector('[data-act]')?.focus();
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
const FUN_FONT = '"Plus Jakarta Sans", system-ui, sans-serif';
const funImgCache = {};
const funImg = src => funImgCache[src] || (funImgCache[src] = new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; }));
async function funFontsReady() {
  try { await Promise.all(['800 60px "Plus Jakarta Sans"', '600 40px "Plus Jakarta Sans"', 'italic 500 40px "Plus Jakarta Sans"'].map(f => document.fonts.load(f))); } catch {}
}
function funRR(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function funGold(ctx, y0, y1) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, '#FBE7BC'); g.addColorStop(0.5, '#E5B567'); g.addColorStop(1, '#B98330');
  return g;
}
function funText(ctx, s, x, y, font, color = '#FFFFFF', align = 'left') {
  ctx.font = `${font} ${FUN_FONT}`; ctx.fillStyle = color; ctx.textAlign = align; ctx.fillText(s, x, y); ctx.textAlign = 'left';
}
function funFit(ctx, s, font, maxW) {
  ctx.font = `${font} ${FUN_FONT}`;
  let t = String(s);
  while (ctx.measureText(t).width > maxW && t.length > 2) t = t.slice(0, -2) + '…';
  return t;
}
function funPill(ctx, s, cx, y, font = '800 30px') {
  ctx.font = `${font} ${FUN_FONT}`;
  const w = ctx.measureText(s).width + 64, h = 62;
  funRR(ctx, cx - w / 2, y, w, h, h / 2);
  ctx.fillStyle = 'rgba(229,181,103,.16)'; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(229,181,103,.7)'; ctx.stroke();
  funText(ctx, s, cx, y + 42, font, '#F5D9A8', 'center');
}
function funCard(ctx, x, y, w, h) {
  funRR(ctx, x, y, w, h, 34);
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, 'rgba(255,255,255,.075)'); g.addColorStop(1, 'rgba(255,255,255,.03)');
  ctx.fillStyle = g; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(229,181,103,.32)'; ctx.stroke();
}
// Latar: biru tua → hitam, cahaya emas dari atas, berkas cahaya, bintik berkilau, bingkai emas, logo RP
async function funCanvasBase(w, h, logoW = 440) {
  await funFontsReady();
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#111A2B'); bg.addColorStop(0.45, '#0A0F1A'); bg.addColorStop(1, '#06080D');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  const glow = ctx.createRadialGradient(w / 2, 40, 10, w / 2, 40, w * 0.95);
  glow.addColorStop(0, 'rgba(229,181,103,.42)'); glow.addColorStop(0.45, 'rgba(229,181,103,.1)'); glow.addColorStop(1, 'rgba(229,181,103,0)');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, w, h);
  const low = ctx.createRadialGradient(w * 0.1, h * 0.95, 10, w * 0.1, h * 0.95, w * 0.7);
  low.addColorStop(0, 'rgba(229,181,103,.14)'); low.addColorStop(1, 'rgba(229,181,103,0)');
  ctx.fillStyle = low; ctx.fillRect(0, 0, w, h);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  [-0.5, -0.22, 0.05, 0.3, 0.55].forEach((a, i) => {
    ctx.save(); ctx.translate(w / 2, -40); ctx.rotate(a);
    const r = ctx.createLinearGradient(0, 0, 0, h * 0.75);
    r.addColorStop(0, `rgba(245,217,168,${0.09 - i * 0.008})`); r.addColorStop(1, 'rgba(245,217,168,0)');
    ctx.fillStyle = r; ctx.beginPath(); ctx.moveTo(-18, 0); ctx.lineTo(18, 0); ctx.lineTo(120, h * 0.75); ctx.lineTo(-120, h * 0.75); ctx.fill();
    ctx.restore();
  });
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 70; i++) { ctx.fillStyle = `rgba(245,217,168,${0.15 + rnd() * 0.45})`; ctx.beginPath(); ctx.arc(rnd() * w, rnd() * h, 0.8 + rnd() * 2.2, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
  const fg = ctx.createLinearGradient(0, 0, w, h);
  fg.addColorStop(0, 'rgba(251,231,188,.9)'); fg.addColorStop(0.5, 'rgba(229,181,103,.45)'); fg.addColorStop(1, 'rgba(185,131,48,.85)');
  funRR(ctx, 36, 36, w - 72, h - 72, 44); ctx.lineWidth = 3; ctx.strokeStyle = fg; ctx.stroke();
  funRR(ctx, 50, 50, w - 100, h - 100, 34); ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(229,181,103,.22)'; ctx.stroke();
  const logo = await funImg('assets/brand/rp-logo.png');
  const logoH = logo ? Math.round(logoW * logo.height / logo.width) : 0;
  if (logo) { ctx.save(); ctx.shadowColor = 'rgba(229,181,103,.55)'; ctx.shadowBlur = 40; ctx.drawImage(logo, (w - logoW) / 2, 92, logoW, logoH); ctx.restore(); }
  else funText(ctx, 'ROYAL PRIESTHOOD', w / 2, 160, '800 54px', '#F5D9A8', 'center');
  return { cv, ctx, top: 92 + (logoH || 90) };
}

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
    if (['weekly', 'team'].includes(APP_STATE.activeTab) && !(typeof isAppModalOpen === 'function' && isAppModalOpen())) renderCurrentView();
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
    const canWish = m.id !== me?.id;
    return `<li class="flex items-center gap-3 ${days <= 0 ? 'fun-bday-today' : ''}">
      <button onclick="openMemberDetailModal('${escapeJsArg(m.id)}')" class="fun-bday-who" aria-label="Lihat profil ${escapeHtml(m.nickname || m.fullName)}">
      <img src="${escapeHtml(getMemberPhotoUrl(m, m.nickname || 'RP'))}" alt="" class="w-9 h-9 rounded-full object-cover border border-rpGold/40 shrink-0" onerror="this.src='${escapeHtml(getMemberAvatarFallbackUrl(m.nickname || 'RP'))}'" />
      <span class="min-w-0 flex-1 text-left"><b class="block truncate" data-no-i18n>${escapeHtml(m.nickname || m.fullName)}</b><small class="opacity-75">${days <= 0 ? '<span aria-hidden="true">🎂 </span>' : ''}<span>${escapeHtml(when)}</span>${count ? ` <span>• 💌 ${count} ucapan</span>` : ''}</small></span></button>
      ${canWish ? `<span class="flex items-center gap-1.5 shrink-0">${sent.has(m.id)
        ? '<span class="px-3 py-1.5 rounded-full bg-rpGold/15 text-rpGold text-[11px] font-bold">💌 Terkirim</span>'
        : `<button onclick="openWishModal('${escapeJsArg(m.id)}', ${days})" class="${days <= 0 ? 'gold-pill-btn' : 'bg-rpGold/15 text-rpGold hover:bg-rpGold/25'} px-3 py-1.5 rounded-full text-[11px] font-bold">💌 ${days <= 0 ? 'Kirim ucapan' : 'Ucapan'}</button>`}
        ${wa ? `<a href="https://wa.me/${wa}?text=${encodeURIComponent(funWishText(m))}" target="_blank" rel="noopener" aria-label="Kirim lewat WhatsApp" title="Kirim lewat WhatsApp" class="w-8 h-8 grid place-items-center rounded-full wa-green-btn text-[11px] font-bold">WA</a>` : ''}</span>` : ''}
    </li>`;
  };
  return `<section class="apple-card p-4 sm:p-5 space-y-3">
    ${mine ? `<div class="fun-bday-me"><b>🎉 Selamat ulang tahun, <span data-no-i18n>${escapeHtml(me.nickname || '')}</span>!</b><p class="text-xs opacity-85 mt-0.5">Kiranya Tuhan memberkati tahun yang baru ini dengan sukacita dan kesehatan.</p></div>` : ''}
    ${received.length ? `<div><h4 class="font-bold text-sm mb-2">💌 Ucapan untuk Anda (${received.length})</h4><ul class="space-y-2 max-h-72 overflow-y-auto pr-1">${received.map(x => `<li class="kd-item"><b data-no-i18n>${escapeHtml(x.fromName)}</b><p class="mt-0.5 whitespace-pre-wrap" data-no-i18n>${escapeHtml(x.msg)}</p></li>`).join('')}</ul></div>` : ''}
    ${list.length ? `<h3 class="font-bold">🎂 Ulang tahun minggu ini</h3><ul class="space-y-2.5">${list.map(row).join('')}</ul>` : ''}
  </section>`;
}
// Di modal profil anggota: tombol ucapan bila ulang tahunnya dalam 7 hari ke depan / 3 hari lalu
function funProfileWishHtml(m) {
  if (!APP_STATE.currentUser?.isLoggedIn || !m || m.id === funMe()?.id) return '';
  const b = funBirthdays().find(x => x.m.id === m.id);
  if (!b) return '';
  const when = b.days === 0 ? 'hari ini' : b.days === 1 ? 'besok' : b.days < 0 ? `${-b.days} hari lalu` : `${b.days} hari lagi`;
  const wa = typeof normalizeWaNumber === 'function' ? normalizeWaNumber(m.phone) : '';
  const sent = (window.__wish.data?.sent || []).some(x => x.to === m.id);
  funWishLoad();
  return `<div class="fun-bday-me flex flex-wrap items-center justify-between gap-2"><span><b>🎂 Ulang tahun <span>${when}</span></b></span>
    <span class="flex gap-1.5">${sent ? '<span class="px-3 py-1.5 rounded-full bg-rpGold/15 text-rpGold text-[11px] font-bold">💌 Terkirim</span>' : `<button onclick="openWishModal('${escapeJsArg(m.id)}', ${b.days})" class="gold-pill-btn px-3 py-1.5 rounded-full text-[11px] font-bold">💌 Kirim ucapan</button>`}
    ${wa ? `<a href="https://wa.me/${wa}?text=${encodeURIComponent(funWishText(m))}" target="_blank" rel="noopener" class="px-3 py-1.5 rounded-full wa-green-btn text-[11px] font-bold">WhatsApp</a>` : ''}</span></div>`;
}
function openWishModal(memberId, days = 0) {
  const m = (APP_STATE.teamMembers || []).find(x => x.id === memberId);
  if (!m) return;
  const quick = [funWishText(m), 'Selamat ulang tahun! Kiranya kasih karunia Tuhan selalu menyertai langkahmu 🙏', 'Happy birthday! Tetap semangat melayani, God bless you 🎉'];
  openModal(`Ucapan untuk ${m.nickname || m.fullName}`, `<div class="space-y-3 text-sm">
    <p class="opacity-75">${days > 0 ? `Ucapan disimpan dan baru muncul di papan profil ${escapeHtml(m.nickname || m.fullName)} pada hari ulang tahunnya, disertai notifikasi pagi hari.` : `Ucapan dikirim lewat RP HUB dan muncul di papan profil ${escapeHtml(m.nickname || m.fullName)}, disertai notifikasi bila notifikasinya aktif.`}</p>
    <p class="text-xs opacity-70">Papan profil bisa dibaca seluruh tim.</p>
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
    if (window.__prof?.[memberId]) window.__prof[memberId].at = 0;
    closeModal();
    rpCelebrate('🎂');
    showToast(j.sent?.find(x => x.to === memberId) && (funBirthdays().find(x => x.m.id === memberId)?.days || 0) > 0 ? 'Ucapan tersimpan dan akan muncul pada hari ulang tahunnya.' : 'Ucapan terkirim. Terima kasih sudah memberkati!');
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
async function funShareVerseImage() {
  const [, label] = funVerseToday(), text = window.__verse.text;
  if (!text) return;
  const W = 1080, H = 1350;
  const { cv, ctx, top } = await funCanvasBase(W, H, 360);
  funPill(ctx, funL('AYAT HARI INI', 'VERSE OF THE DAY'), W / 2, top + 36, '800 28px');
  funText(ctx, new Date().toLocaleDateString(funIsEn() ? 'en-GB' : 'id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), W / 2, top + 150, '600 28px', 'rgba(255,255,255,.65)', 'center');
  const boxTop = top + 200, boxBottom = H - 290, maxW = 840;
  let size = 60, lines;
  do { ctx.font = `600 ${size}px ${FUN_FONT}`; lines = funWrap(ctx, text, maxW); size -= 2; } while (lines.length * (size + 2) * 1.45 > boxBottom - boxTop && size > 28);
  const lh = (size + 2) * 1.45, y0 = boxTop + (boxBottom - boxTop - lines.length * lh) / 2 + size;
  lines.forEach((l, i) => funText(ctx, l, W / 2, y0 + i * lh, `600 ${size + 2}px`, '#FFFFFF', 'center'));
  ctx.fillStyle = funGold(ctx, 0, 1); ctx.fillRect(W / 2 - 60, H - 250, 120, 4);
  ctx.save(); ctx.font = `800 50px ${FUN_FONT}`; ctx.fillStyle = funGold(ctx, H - 220, H - 170); ctx.textAlign = 'center'; ctx.fillText(`${funIsEn() ? label.replace(/^1 Petrus/, '1 Peter') : label}`, W / 2, H - 172); ctx.restore();
  funText(ctx, 'Terjemahan Baru (TB) • ROYAL PRIESTHOOD Digital HUB', W / 2, H - 112, '600 24px', 'rgba(255,255,255,.55)', 'center');
  funShareCanvas(cv, `ayat-${isoDate(new Date())}.png`);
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
     <button onclick="funShareWrapped()" data-wrap-share class="gold-pill-btn px-5 py-2.5 rounded-full text-sm font-bold mt-4">📤 Bagikan RP Wrapped</button>`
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
async function funShareWrapped() {
  const w = window.__wrap?.w;
  if (!w) return;
  const btn = document.querySelector('[data-wrap-share]');
  if (btn) { btn.disabled = true; btn.dataset.label = btn.textContent; btn.textContent = funL('Menyiapkan gambar…', 'Preparing image…'); }
  try {
    const W = 1080, H = 1920, X = 90, CW = W - 180;
    const { cv, ctx, top } = await funCanvasBase(W, H, 380);
    funPill(ctx, `WRAPPED ${w.year}`, W / 2, top + 34);
    funText(ctx, funFit(ctx, w.nick, '800 96px', CW), W / 2, top + 210, '800 96px', '#FFFFFF', 'center');
    funText(ctx, funL('Perjalanan pelayanan setahun', 'A year of serving'), W / 2, top + 262, '600 32px', 'rgba(255,255,255,.7)', 'center');
    // Angka utama
    let y = top + 310;
    funCard(ctx, X, y, CW, 250);
    ctx.save(); ctx.font = `800 160px ${FUN_FONT}`; ctx.fillStyle = funGold(ctx, y + 40, y + 175); ctx.textAlign = 'center'; ctx.shadowColor = 'rgba(229,181,103,.45)'; ctx.shadowBlur = 30; ctx.fillText(String(w.services), W / 2, y + 172); ctx.restore();
    funText(ctx, funL('kali melayani di ibadah', 'services served'), W / 2, y + 222, '700 34px', '#F5D9A8', 'center');
    // Daftar dalam kartu
    const list = (title, rows, x, yy, cw, ch, n = 5) => {
      funCard(ctx, x, yy, cw, ch);
      funText(ctx, title, x + 36, yy + 62, '800 26px', '#E5B567');
      if (!rows.length) return funText(ctx, '—', x + 36, yy + 130, '600 32px', 'rgba(255,255,255,.5)');
      rows.slice(0, n).forEach(([k, v], i) => {
        const ry = yy + 122 + i * 56;
        funText(ctx, String(i + 1), x + 36, ry, '800 30px', i === 0 ? '#E5B567' : 'rgba(255,255,255,.45)');
        funText(ctx, funFit(ctx, k, '600 32px', cw - 190), x + 76, ry, '600 32px', '#FFFFFF');
        funText(ctx, `${v}×`, x + cw - 36, ry, '700 28px', 'rgba(245,217,168,.85)', 'right');
      });
    };
    y += 275;
    const half = (CW - 24) / 2;
    list(funL('POSISI', 'POSITIONS'), w.positions, X, y, half, 380);
    list(funL('REKAN TERDEKAT', 'CLOSEST TEAMMATES'), w.mates, X + half + 24, y, half, 380);
    y += 405;
    if (w.songs.length) { list(funL('LAGU FAVORIT', 'TOP SONGS'), w.songs, X, y, CW, 380); y += 405; }
    else {
      funCard(ctx, X, y, CW, 300);
      funText(ctx, funL('“Tetapi kamulah bangsa yang terpilih,', '“But you are a chosen people,'), W / 2, y + 120, 'italic 500 38px', '#FFFFFF', 'center');
      funText(ctx, funL('imamat yang rajani…”', 'a royal priesthood…”'), W / 2, y + 172, 'italic 500 38px', '#FFFFFF', 'center');
      funText(ctx, funL('1 Petrus 2:9', '1 Peter 2:9'), W / 2, y + 240, '800 30px', '#E5B567', 'center');
      y += 325;
    }
    // Statistik
    const stats = [[w.activeDays, funL('hari aktif', 'active days')], [w.best, funL('streak terbaik', 'best streak')], [w.badgeCount, 'badge'], [w.kudos, 'kudos']];
    const sw = (CW - 3 * 20) / 4;
    stats.forEach(([n, l], i) => {
      const sx = X + i * (sw + 20);
      funCard(ctx, sx, y, sw, 140);
      ctx.save(); ctx.font = `800 60px ${FUN_FONT}`; ctx.fillStyle = funGold(ctx, y + 28, y + 84); ctx.textAlign = 'center'; ctx.fillText(String(n), sx + sw / 2, y + 80); ctx.restore();
      funText(ctx, l, sx + sw / 2, y + 118, '600 24px', 'rgba(255,255,255,.75)', 'center');
    });
    funText(ctx, `ROYAL PRIESTHOOD Digital HUB • ${funL('1 Petrus 2:9', '1 Peter 2:9')}`, W / 2, H - 92, '600 26px', 'rgba(255,255,255,.55)', 'center');
    await funShareCanvas(cv, `rp-wrapped-${w.year}.png`);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = btn.dataset.label; }
  }
}

// ----- MY DASHBOARD -----
function funTopHtml(pastDuties) {
  if (!APP_STATE.currentUser?.isLoggedIn) return '';
  const side = [funWrappedCardHtml(), funBirthdayHtml()].filter(Boolean).join('');
  return `${funThanksHtml(pastDuties)}<div class="fun-grid ${side ? '' : 'is-single'}">${funVerseHtml()}${side ? `<div class="space-y-4">${side}</div>` : ''}</div>`;
}
