// Poster jadwal bulanan (gambar) dari formasi di Schedule, untuk dibagikan ke WhatsApp.
// Dua gambar terpisah: Sunday Service (termasuk ibadah khusus) dan ibadah doa.
const SP_MUSIC = ['Keyboardist', 'Guitarist', 'Bassist', 'Drummer'];
const SP_CORE = ['Worship Leader', 'Music Director', 'Singers', ...SP_MUSIC];
const SP_OFFSTAGE = ['Multimedia', 'Sound System', 'Event Organizer', 'Service Coordinator'];
const SP_LABEL = { 'Worship Leader': 'WL', 'Music Director': 'MD', Keyboardist: 'Keyboard', Guitarist: 'Guitar', Bassist: 'Bass', Drummer: 'Drum', Saxophonist: 'Sax' };
const SP = { bg: '#070A0F', card: '#131A26', line: 'rgba(255,255,255,.12)', text: '#F5F7FA', mute: '#A3AEC0', gold: '#E5B567', soft: '#F5D499', W: 1200, M: 48, GAP: 16, PAD: 20 };
const spFont = (size, weight = 500) => `${weight} ${size}px "Plus Jakarta Sans", Arial, sans-serif`;
const spSerif = size => `700 ${size}px "Cormorant Garamond", Georgia, serif`;
const spNames = (sch, pos) => (Array.isArray(sch.assignments?.[pos]) ? sch.assignments[pos] : []).map(n => String(n).trim()).filter(Boolean);
const spTime = t => { const all = String(t || '').match(/\d{1,2}[.:]\d{2}/g); return all ? `${all.join(' & ')} WIB` : String(t || ''); };
const spFilled = sch => Object.keys(sch.assignments || {}).some(p => !SP_OFFSTAGE.includes(p) && spNames(sch, p).length);
const spDay = iso => `${RP_DAY_NAMES[parseIsoDate(iso).getDay()]}, ${getIndonesianDateLabel(iso).replace(/ \d{4}$/, '')}`;
const spBranch = id => getScheduleBranches().find(b => b.id === id)?.name || id;

// kind 'sunday': satu baris per Minggu, satu kolom per ibadah rutin; ibadah di luar pola itu (mis. Natal) menjadi kartu lebar.
// kind 'prayer': satu kolom per jenis doa, berurutan tanggal.
function buildMonthPosterData(mk, kind) {
  const all = (APP_STATE.schedules || []).filter(s => getScheduleMonthKey(s) === mk && s.date && (getScheduleKind(s) === 'pray') === (kind === 'prayer'));
  const order = getScheduleBranches().map(b => b.id);
  all.sort((a, b) => order.indexOf(a.branchId) - order.indexOf(b.branchId) || spTime(a.time).localeCompare(spTime(b.time)) || a.date.localeCompare(b.date));
  const groups = new Map();
  const inGrid = s => kind === 'prayer' || parseIsoDate(s.date).getDay() === 0;
  all.filter(inGrid).forEach(s => { const k = `${s.branchId}|${spTime(s.time)}`; groups.set(k, [...(groups.get(k) || []), s]); });
  const dates = [...new Set(all.filter(inGrid).map(s => s.date))].sort();
  const columns = [...groups.values()].filter(list => kind === 'prayer' || dates.length < 3 || new Set(list.map(s => s.date)).size > 1)
    .map(list => ({ title: kind === 'prayer' ? getBranchShortName(list[0].branchId) : spBranch(list[0].branchId), time: spTime(list[0].time), branchId: list[0].branchId, list }));
  const base = { mk, kind, columns, notes: [...new Set(columns.flatMap(c => c.list.map(s => String(s.rehearsalNote || '').trim())).filter(Boolean))] };
  const missingOf = list => list.map(s => ({ s, pos: SP_CORE.filter(p => !spNames(s, p).length) })).filter(x => x.pos.length);
  if (kind === 'prayer') return { ...base, rows: all, missing: missingOf(all) };
  const used = new Set();
  const rows = dates.map(date => ({ date, cells: columns.map(c => { const s = c.list.find(x => x.date === date); if (s) used.add(s.id); return s || null; }) })).filter(r => r.cells.some(Boolean));
  all.filter(s => !used.has(s.id)).forEach(s => rows.push({ date: s.date, special: s }));
  rows.sort((a, b) => a.date.localeCompare(b.date) || (a.special ? 1 : 0) - (b.special ? 1 : 0));
  return { ...base, rows, missing: missingOf(all) };
}

// Memecah daftar nama ke beberapa baris; nama yang lebih lebar dari kolom dipecah per huruf, tidak dipotong
function spWrap(g, text, width) {
  const lines = [];
  let line = '';
  for (const word of String(text).split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (g.measureText(next).width <= width) { line = next; continue; }
    if (line) lines.push(line);
    line = '';
    for (const ch of word) {
      if (line && g.measureText(line + ch).width > width) { lines.push(line); line = ''; }
      line += ch;
    }
  }
  if (line) lines.push(line);
  return lines;
}

// Daftar "posisi  nama"; mengembalikan y berikutnya. draw=false hanya mengukur
function spPairs(g, sch, positions, x, y, w, draw) {
  const LAB = 98;
  positions.forEach(pos => {
    const lead = pos === 'Worship Leader', names = spNames(sch, pos);
    const size = lead ? 23 : 19, lh = lead ? 31 : 27;
    g.font = spFont(size, lead ? 700 : 500);
    const lines = spWrap(g, names.join(', ') || '-', w - LAB);
    if (draw) {
      g.fillStyle = !names.length ? SP.mute : lead ? SP.soft : SP.text;
      lines.forEach((l, i) => g.fillText(l, x + LAB, y + i * lh));
      g.font = spFont(16, 500); g.fillStyle = SP.mute; g.fillText(SP_LABEL[pos] || pos, x, y + (lead ? 5 : 2));
    }
    y += lines.length * lh;
  });
  return y;
}

function spCard(g, sch, x, y, w, draw, title) {
  const { PAD } = SP, vocal = ['Worship Leader', 'Music Director', 'Singers'];
  const band = [...SP_MUSIC, ...Object.keys(sch.assignments || {}).filter(p => !SP_CORE.includes(p) && !SP_OFFSTAGE.includes(p) && spNames(sch, p).length)];
  let top = y + PAD;
  if (title) { g.font = spFont(20, 700); if (draw) { g.fillStyle = SP.text; g.fillText(title, x + PAD, top); } top += 34; }
  if (!spFilled(sch)) { if (draw) { g.font = spFont(18); g.fillStyle = SP.mute; g.fillText('Tim belum diisi', x + PAD, top); } return top + 24 + PAD - y; }
  if (w > 800) {
    const half = (w - PAD * 2 - 32) / 2;
    return Math.max(spPairs(g, sch, vocal, x + PAD, top, half, draw), spPairs(g, sch, band, x + PAD + half + 32, top, half, draw)) + PAD - 4 - y;
  }
  const mid = spPairs(g, sch, vocal, x + PAD, top, w - PAD * 2, draw) + 8;
  if (draw) { g.fillStyle = SP.line; g.fillRect(x + PAD, mid, w - PAD * 2, 1); }
  return spPairs(g, sch, band, x + PAD, mid + 13, w - PAD * 2, draw) + PAD - 4 - y;
}

function spBox(g, x, y, w, h) {
  g.fillStyle = SP.card; g.beginPath();
  if (g.roundRect) g.roundRect(x, y, w, h, 14); else g.rect(x, y, w, h);
  g.fill();
}

function spFit(g, text, font, size, min, width) {
  g.font = font(size);
  while (size > min && g.measureText(text).width > width) g.font = font(--size);
  let out = text;
  while (out.length > 1 && g.measureText(out).width > width) out = `${out.replace(/…$/, '').slice(0, -1).trimEnd()}…`;
  return out;
}

function spImage(src) {
  return new Promise(resolve => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => resolve(null); i.src = src; });
}

// Satu kali jalan dengan draw=false untuk mengukur tinggi, lalu sekali lagi untuk menggambar
function spPaint(g, data, logos, draw) {
  const { W, M, GAP } = SP, inner = W - M * 2;
  const theme = getThemeForMonth(data.mk);
  const text = (t, x, y, font, color) => { if (!draw) return; g.font = font; g.fillStyle = color; g.fillText(t, x, y); };
  let y = M;
  if (draw) {
    const [mdc, rp] = logos;
    if (mdc) { const h = 76; g.drawImage(mdc, M, y, h * mdc.naturalWidth / mdc.naturalHeight, h); }
    if (rp) { const h = 84, w = h * rp.naturalWidth / rp.naturalHeight; g.drawImage(rp, W - M - w, y - 4, w, h); }
  }
  y += 124;
  text(data.kind === 'prayer' ? 'Jadwal Ibadah Doa' : 'Jadwal Sunday Service', M, y, spFont(26, 600), SP.text);
  y += 34;
  text(formatMonthKeyLabel(data.mk), M - 3, y, spSerif(96), SP.text);
  y += 106;
  if (theme?.title) {
    g.font = spFont(24, 600);
    spWrap(g, theme.title, inner).forEach(l => { text(l, M, y, spFont(24, 600), SP.gold); y += 33; });
  }
  y += 22;
  const n = Math.max(1, data.columns.length), colW = (inner - GAP * (n - 1)) / n;
  const colX = i => M + i * (colW + GAP);
  if (data.columns.length) {
    if (draw) { g.fillStyle = SP.line; g.fillRect(M, y, inner, 1); }
    y += 20;
    data.columns.forEach((c, i) => { if (!draw) return; const t = spFit(g, c.title, z => spFont(z, 700), 21, 13, colW - 8); g.fillStyle = SP.text; g.fillText(t, colX(i), y); text(c.time, colX(i), y + 30, spFont(19, 600), SP.gold); });
    y += 68;
  }
  if (data.kind === 'prayer') {
    y += 4;
    const ends = data.columns.map((c, i) => {
      let cy = y;
      c.list.forEach(s => { const h = spCard(g, s, 0, 0, colW, false, spDay(s.date)); if (draw) { spBox(g, colX(i), cy, colW, h); spCard(g, s, colX(i), cy, colW, true, spDay(s.date)); } cy += h + 12; });
      return cy;
    });
    y = Math.max(y, ...ends);
  } else data.rows.forEach(r => {
    y += 8;
    const head = spDay(r.date);
    text(head, M, y, spSerif(36), SP.text);
    const sub = r.special ? `${getBranchShortName(r.special.branchId)}: ${r.special.sessionName || spTime(r.special.time)}` : getThemeSlideForDate(theme, r.date)?.subtheme || '';
    if (draw && sub && sub !== theme?.title) {
      g.font = spSerif(36); const used = g.measureText(head).width + 32;
      const t = spFit(g, sub, z => spFont(z, 500), 19, 14, inner - used);
      g.fillStyle = SP.mute; g.fillText(t, W - M - g.measureText(t).width, y + 14);
    }
    y += 50;
    const cells = r.special ? [r.special] : r.cells, cw = r.special ? inner : colW;
    const h = Math.max(...cells.map(s => s ? spCard(g, s, 0, 0, cw, false) : 0));
    cells.forEach((s, i) => { const x = r.special ? M : colX(i); if (draw && s) { spBox(g, x, y, cw, h); spCard(g, s, x, y, cw, true); } });
    y += h + 18;
  });
  if (data.notes.length) {
    y += 10;
    if (draw) { g.fillStyle = SP.line; g.fillRect(M, y, inner, 1); }
    y += 22;
    text(data.kind === 'prayer' ? 'Persiapan' : 'Latihan', M, y, spFont(20, 700), SP.gold);
    y += 34;
    data.notes.forEach(t => { g.font = spFont(19); spWrap(g, t, inner).forEach(l => { text(l, M, y, spFont(19), SP.text); y += 29; }); });
  }
  return y + M - 10;
}

async function drawMonthPoster(data) {
  await Promise.all([spFont(19), spFont(19, 600), spFont(19, 700), spSerif(36)].map(f => document.fonts.load(f).catch(() => {})));
  const logos = await Promise.all([spImage('assets/brand/mdc-logo.png'), spImage('assets/brand/rp-logo.png')]);
  const canvas = document.createElement('canvas');
  let g = canvas.getContext('2d');
  g.textBaseline = 'top';
  const H = Math.ceil(spPaint(g, data, logos, false)), scale = 2;
  canvas.width = SP.W * scale; canvas.height = H * scale;
  g = canvas.getContext('2d');
  g.scale(scale, scale);
  g.textBaseline = 'top';
  g.fillStyle = SP.bg; g.fillRect(0, 0, SP.W, H);
  const glow = g.createRadialGradient(SP.W * 0.82, 250, 0, SP.W * 0.82, 250, 620);
  glow.addColorStop(0, 'rgba(166,120,56,.42)'); glow.addColorStop(1, 'rgba(166,120,56,0)');
  g.fillStyle = glow; g.fillRect(0, 0, SP.W, 900);
  spPaint(g, data, logos, true);
  return canvas;
}

async function openMonthPosterModal(mk, kind = 'sunday') {
  mk = /^\d{4}-\d{2}$/.test(mk || '') ? mk : getCalendarView().month;
  if (!await ensureServiceMonthLoaded(mk)) return;
  const label = formatMonthKeyLabel(mk);
  const has = { sunday: buildMonthPosterData(mk, 'sunday'), prayer: buildMonthPosterData(mk, 'prayer') };
  if (!has[kind].rows.length) kind = kind === 'sunday' ? 'prayer' : 'sunday';
  const data = has[kind];
  if (!data.rows.length) return showToast(`Belum ada jadwal resmi untuk ${label}.`);
  let blob = null;
  try {
    const canvas = await drawMonthPoster(data);
    blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  } catch (err) { console.error(err); }
  if (!blob) return showToast('Gambar jadwal gagal dibuat. Coba lagi.');
  if (window.__spPoster) URL.revokeObjectURL(window.__spPoster.url);
  const name = kind === 'prayer' ? `Jadwal Ibadah Doa ${label}` : `Jadwal Sunday Service ${label}`;
  const file = new File([blob], `${name}.png`, { type: 'image/png' });
  const url = URL.createObjectURL(blob);
  window.__spPoster = { file, url, label: name };
  const btn = 'px-5 py-2.5 rounded-full text-xs font-bold';
  const gaps = data.missing.map(({ s, pos }) => `<li>${escapeHtml(spDay(s.date))}, ${escapeHtml(getBranchShortName(s.branchId))} ${escapeHtml(s.time || '')}: ${escapeHtml(pos.length === SP_CORE.length ? 'semua posisi' : pos.join(', '))}</li>`).join('');
  openModal(`Gambar jadwal ${label}`, `
    <div class="space-y-4 text-sm">
      ${has.sunday.rows.length && has.prayer.rows.length ? `<div class="flex gap-1.5" role="group" aria-label="Jenis jadwal">${[['sunday', 'Sunday Service'], ['prayer', 'Ibadah doa']].map(([k, t]) => `<button onclick="openMonthPosterModal('${mk}','${k}')" aria-pressed="${k === kind}" class="px-4 py-2 rounded-full text-xs font-bold ${k === kind ? 'bg-rpGold text-[#090C11]' : 'bg-white/10 hover:bg-white/20'}">${t}</button>`).join('')}</div>` : ''}
      <a href="${url}" target="_blank" rel="noopener" aria-label="Buka gambar ukuran penuh" class="block"><img src="${url}" alt="${escapeHtml(name)}" class="w-full rounded-xl border border-white/10" /></a>
      ${gaps ? `<details class="px-3 py-2.5 rounded-xl bg-white/[0.06]"><summary class="cursor-pointer font-bold">${data.missing.length} ibadah formasinya belum lengkap</summary><ul class="mt-2 space-y-1 list-disc pl-5">${gaps}</ul></details>` : ''}
      <div class="sticky bottom-0 flex flex-wrap justify-end gap-2 py-3 border-t border-white/10" style="background:var(--bg-card)">
        ${navigator.clipboard?.write && window.ClipboardItem ? `<button onclick="copyMonthPoster()" class="${btn} bg-white/10 hover:bg-white/20">Salin gambar</button>` : ''}
        <button onclick="downloadMonthPoster()" class="${btn} bg-white/10 hover:bg-white/20">Unduh gambar</button>
        <button onclick="shareMonthPoster()" class="${btn} gold-pill-btn">Bagikan ke WhatsApp</button>
      </div>
    </div>`);
}

function downloadMonthPoster() {
  const { file, url } = window.__spPoster;
  const a = document.createElement('a');
  a.href = url; a.download = file.name;
  document.body.append(a); a.click(); a.remove();
}

async function copyMonthPoster() {
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': window.__spPoster.file })]);
    showToast('Gambar tersalin. Tempel di chat WhatsApp.');
  } catch { showToast('Gambar tidak bisa disalin di browser ini. Pakai Unduh gambar.'); }
}

// HP: menu berbagi bawaan (pilih WhatsApp). Perangkat tanpa fitur itu: gambar diunduh lalu dilampirkan sendiri.
async function shareMonthPoster() {
  const { file, label } = window.__spPoster;
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: label }); return; } catch (err) { if (err.name === 'AbortError') return; }
  }
  downloadMonthPoster();
  showToast('Gambar terunduh. Lampirkan di chat WhatsApp.');
}
