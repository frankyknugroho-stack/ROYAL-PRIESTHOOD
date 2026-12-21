// RP TEAM: tautan WhatsApp / Instagram / TikTok dan jadwal tugas bulan berjalan per anggota.
// Jadwal tugas dibaca dari formasi di SCHEDULE (nama panggilan atau nama lengkap yang sama).

const MB_ICONS = {
  wa: '<path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2l-.4-.2Z"/>',
  ig: '<path d="M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm0 8.2a3.2 3.2 0 1 1 0-6.4 3.2 3.2 0 0 1 0 6.4Zm5.2-9.6a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4ZM21.9 8a7.4 7.4 0 0 0-.5-2.4 5 5 0 0 0-2.9-2.9A7.4 7.4 0 0 0 16 2.1C15 2 14.6 2 12 2s-3 0-4 .1a7.4 7.4 0 0 0-2.4.5 5 5 0 0 0-2.9 2.9A7.4 7.4 0 0 0 2.1 8C2 9 2 9.4 2 12s0 3 .1 4a7.4 7.4 0 0 0 .5 2.4 5 5 0 0 0 2.9 2.9 7.4 7.4 0 0 0 2.4.5c1 .1 1.4.1 4 .1s3 0 4-.1a7.4 7.4 0 0 0 2.4-.5 5 5 0 0 0 2.9-2.9 7.4 7.4 0 0 0 .5-2.4c.1-1 .1-1.4.1-4s0-3-.1-4Zm-1.8 7.9a5.6 5.6 0 0 1-.3 1.8 3.2 3.2 0 0 1-1.9 1.9 5.6 5.6 0 0 1-1.8.3c-1 .1-1.3.1-4 .1s-3 0-4-.1a5.6 5.6 0 0 1-1.8-.3 3.2 3.2 0 0 1-1.9-1.9 5.6 5.6 0 0 1-.3-1.8c-.1-1-.1-1.3-.1-4s0-3 .1-4a5.6 5.6 0 0 1 .3-1.8 3.2 3.2 0 0 1 1.9-1.9 5.6 5.6 0 0 1 1.8-.3c1-.1 1.3-.1 4-.1s3 0 4 .1a5.6 5.6 0 0 1 1.8.3 3.2 3.2 0 0 1 1.9 1.9 5.6 5.6 0 0 1 .3 1.8c.1 1 .1 1.3.1 4s0 3-.1 4Z"/>',
  tt: '<path d="M19.6 7.7a5.6 5.6 0 0 1-3.3-1.1 5.6 5.6 0 0 1-2.1-3.5V3h-3.4v12.4a2.9 2.9 0 1 1-2-2.8V9.2a6.3 6.3 0 1 0 5.4 6.2V9.1a9 9 0 0 0 5.4 1.7V7.7Z"/>'
};

const mbIcon = k => `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${MB_ICONS[k]}</svg>`;

// "@nama", "nama", atau link lengkap menjadi nama akun saja
function mbHandle(raw, host) {
  let v = String(raw || '').trim();
  if (!v || v === '-') return '';
  const fromUrl = v.match(new RegExp(`${host}\\.com/@?([^/?#\\s]+)`, 'i'));
  if (fromUrl) v = fromUrl[1];
  v = v.replace(/^@+/, '').replace(/\s+/g, '');
  return /^[A-Za-z0-9._]{1,40}$/.test(v) ? v : '';
}

function mbLinks(m) {
  const out = [];
  const wa = typeof normalizeWaNumber === 'function' ? normalizeWaNumber(m?.phone) : '';
  if (wa) out.push({ k: 'wa', label: 'WhatsApp', url: `https://wa.me/${wa}`, cls: 'bg-[#25D366]/15 text-[#25D366] border-[#25D366]/35 hover:bg-[#25D366]/25' });
  const ig = mbHandle(m?.instagram, 'instagram');
  if (ig) out.push({ k: 'ig', label: 'Instagram', handle: '@' + ig, url: `https://www.instagram.com/${ig}/`, cls: 'bg-pink-500/15 text-pink-300 border-pink-400/35 hover:bg-pink-500/25' });
  const tt = mbHandle(m?.tiktok, 'tiktok');
  if (tt) out.push({ k: 'tt', label: 'TikTok', handle: '@' + tt, url: `https://www.tiktok.com/@${tt}`, cls: 'bg-white/10 border-white/20 hover:bg-white/20' });
  return out;
}

// Ikon bulat untuk kartu, tombol berlabel untuk rincian anggota
function mbLinksHtml(m, compact) {
  const name = m?.nickname || m?.fullName || '';
  return mbLinks(m).map(l => compact
    ? `<a href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()" aria-label="${l.label} ${escapeHtml(name)}" title="${l.label}${l.handle ? ' ' + escapeHtml(l.handle) : ''}" class="w-9 h-9 rounded-full border flex items-center justify-center transition ${l.cls}">${mbIcon(l.k)}</a>`
    : `<a href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-2 px-3.5 py-2 rounded-full border text-xs font-bold transition ${l.cls}">${mbIcon(l.k)}<span>${l.label}</span>${l.handle ? `<span class="font-semibold opacity-80" data-no-i18n>${escapeHtml(l.handle)}</span>` : ''}</a>`
  ).join('');
}

// ----- Jadwal tugas bulan berjalan -----
const mbMonthKey = () => isoDate(new Date()).slice(0, 7);

// Semua ibadah bulan itu, dikelompokkan per tanggal (event di luar ibadah tidak dihitung)
function mbMonthDays(mk) {
  const days = new Map();
  getServiceSchedules().filter(s => getScheduleMonthKey(s) === mk).forEach(s => {
    if (!days.has(s.date)) days.set(s.date, []);
    days.get(s.date).push(s);
  });
  return [...days.entries()].sort(([a], [b]) => a.localeCompare(b));
}

function mbDutiesOn(list, m) {
  const names = [m?.nickname, m?.fullName].map(n => String(n || '').trim().toLowerCase()).filter(Boolean);
  return list.map(s => ({ s, pos: Object.entries(s.assignments || {}).filter(([, arr]) => Array.isArray(arr) && arr.some(n => names.includes(String(n || '').trim().toLowerCase()))).map(([p]) => p) }))
    .filter(x => x.pos.length)
    .sort((a, b) => String(a.s.time || '').localeCompare(String(b.s.time || '')));
}

function mbMonthDuties(m, mk = mbMonthKey()) {
  return mbMonthDays(mk).flatMap(([, list]) => mbDutiesOn(list, m));
}

// Satu kotak per tanggal ibadah: emas = melayani, ungu = melayani di ibadah doa, abu = tidak bertugas
function mbStripHtml(m, mk = mbMonthKey(), days = mbMonthDays(mk)) {
  const today = isoDate(new Date());
  const cells = days.map(([date, list]) => {
    const mine = mbDutiesOn(list, m);
    const pray = mine.length && mine.every(x => getScheduleKind(x.s) === 'pray');
    const d = parseIsoDate(date);
    const day = `${RP_DAY_NAMES[d.getDay()]}, ${getIndonesianDateLabel(date)}`;
    const tip = mine.length ? `Bertugas ${day}: ${[...new Set(mine.flatMap(x => x.pos))].join(', ')}` : day;
    return `<span title="${escapeHtml(tip)}" class="mb-day ${mine.length ? (pray ? 'is-pray' : 'is-on') : ''} ${date < today ? 'is-past' : ''} ${date === today ? 'is-today' : ''}"><small>${RP_DAY_NAMES[d.getDay()].slice(0, 3)}</small>${d.getDate()}</span>`;
  });
  return cells.length ? `<div class="mb-strip" role="img" aria-label="${escapeHtml(`Jadwal tugas ${formatMonthKeyLabel(mk)}: ${mbMonthDuties(m, mk).length} ibadah`)}">${cells.join('')}</div>` : '';
}

function mbCountLabel(n, mk) {
  const month = formatMonthKeyLabel(mk).split(' ')[0];
  return n ? `${n}× bertugas di ${month}` : `Belum ada tugas di ${month}`;
}

// Bagian kecil di kartu RP TEAM
function mbCardMonthHtml(m, days, mk) {
  const n = days.reduce((t, [, list]) => t + mbDutiesOn(list, m).length, 0);
  return `<div class="space-y-1.5">
    <div class="text-[11px] font-bold ${n ? 'text-rpGold' : 'opacity-70'}">${mbCountLabel(n, mk)}</div>
    ${mbStripHtml(m, mk, days)}
  </div>`;
}

// Bagian di rincian anggota (dibuka dari RP TEAM maupun dari nama di formasi)
function mbDetailMonthHtml(m) {
  const mk = mbMonthKey(), duties = mbMonthDuties(m, mk), today = isoDate(new Date());
  return `<section class="mb-scope apple-card-soft p-4 space-y-3">
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <h4 class="text-sm font-bold">Jadwal tugas ${formatMonthKeyLabel(mk)}</h4>
      <span class="text-xs font-bold ${duties.length ? 'text-rpGold' : 'opacity-70'}">${mbCountLabel(duties.length, mk)}</span>
    </div>
    ${mbStripHtml(m, mk)}
    ${duties.length ? `<ul class="space-y-1.5">${duties.map(({ s, pos }) => `
      <li><button type="button" onclick="mbOpenDay('${escapeJsArg(s.date)}')" class="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-left ${s.date < today ? 'opacity-60' : ''}">
        <span class="rp-bar rp-ev-${getScheduleKind(s)}"></span>
        <span class="min-w-0 flex-1 text-sm"><b class="block">${pfDate(s.date)}</b><span class="block text-xs opacity-80">${escapeHtml(pfPlace(s))}</span></span>
        <span class="text-xs font-bold text-rpGold text-right shrink-0">${escapeHtml(pos.join(', '))}</span>
      </button></li>`).join('')}</ul>` : ''}
  </section>`;
}

function mbOpenDay(date) {
  closeModal();
  goToCalendarMonth(date.slice(0, 7), date);
  navigateTo('schedule');
}
