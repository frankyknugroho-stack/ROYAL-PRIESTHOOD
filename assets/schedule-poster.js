// Poster jadwal bulanan (gambar) dari formasi di Schedule, untuk dibagikan ke WhatsApp.
const SP_MONTHS_EN = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
const SP_MUSIC = ['Keyboardist', 'Guitarist', 'Bassist', 'Drummer'];
const SP_CORE = ['Worship Leader', 'Music Director', 'Singers', ...SP_MUSIC];
const SP_OFFSTAGE = ['Multimedia', 'Sound System', 'Event Organizer', 'Service Coordinator'];
const SP_BLUE = '#8FB4E3', SP_TITLE = '#3F82D6', SP_INK = '#111827';
const spFont = (size, weight = 500) => `${weight} ${size}px "Plus Jakarta Sans", Arial, sans-serif`;
const spNames = (sch, pos) => (Array.isArray(sch.assignments?.[pos]) ? sch.assignments[pos] : []).map(n => String(n).trim()).filter(Boolean);
const spTime = t => { const all = String(t || '').match(/\d{1,2}[.:]\d{2}/g); return all ? all.map(x => `${x} WIB`).join(' | ') : String(t || ''); };
const spFilled = sch => Object.keys(sch.assignments || {}).some(p => !SP_OFFSTAGE.includes(p) && spNames(sch, p).length);

// Satu baris per hari Minggu, satu kolom per ibadah rutin. Ibadah di luar pola itu menjadi baris penuh.
function buildMonthPosterData(mk) {
  const all = (APP_STATE.schedules || []).filter(s => getScheduleMonthKey(s) === mk && s.date);
  const order = getScheduleBranches().map(b => b.id);
  const isSunday = s => parseIsoDate(s.date).getDay() === 0;
  const keyOf = s => `${s.branchId}|${spTime(s.time)}`;
  const sort = (a, b) => order.indexOf(a.branchId) - order.indexOf(b.branchId) || spTime(a.time).localeCompare(spTime(b.time));
  const sundays = [...new Set(all.filter(isSunday).map(s => s.date))].sort();
  const groups = new Map();
  all.filter(isSunday).sort(sort).forEach(s => groups.set(keyOf(s), [...(groups.get(keyOf(s)) || []), s]));
  const regular = [...groups].filter(([, list]) => sundays.length < 3 || new Set(list.map(s => s.date)).size > 1);
  const columns = regular.map(([key, list]) => {
    const br = getScheduleBranches().find(b => b.id === list[0].branchId);
    return { key, branchId: list[0].branchId, title: `${br?.name || list[0].branchId}  ${spTime(list[0].time)}`, notes: [...new Set(list.map(s => String(s.rehearsalNote || '').trim()).filter(Boolean))] };
  });
  const used = new Set();
  const rows = sundays.map((date, i) => {
    const cells = columns.map(c => { const s = groups.get(c.key).find(x => x.date === date); if (s) used.add(s.id); return s || null; });
    return { date, label: `WEEK ${i + 1}`, cells };
  }).filter(r => r.cells.some(Boolean));
  all.filter(s => !used.has(s.id) && spFilled(s)).forEach(s => rows.push({ date: s.date, label: RP_DAY_NAMES[parseIsoDate(s.date).getDay()].toUpperCase(), special: s }));
  rows.sort((a, b) => a.date.localeCompare(b.date) || (a.special ? 1 : 0) - (b.special ? 1 : 0));
  const missing = rows.flatMap(r => r.special ? [r.special] : r.cells.filter(Boolean)).map(s => ({ s, pos: SP_CORE.filter(p => !spNames(s, p).length) })).filter(x => x.pos.length);
  return { mk, columns, rows, missing };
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

const SP_LINE = 21;
// Menggambar satu formasi dan mengembalikan tingginya; draw=false hanya mengukur
function spCell(g, sch, x, y, w, draw, heading) {
  const pad = 18, gap = 14;
  const inner = Math.min(w - pad * 2, 620);
  const put = (text, tx, ty, bold) => { g.font = spFont(15, bold ? 800 : 500); if (draw) { g.fillStyle = SP_INK; g.fillText(text, tx, ty); } };
  let top = y + 16;
  if (heading) { if (draw) { g.font = spFont(16, 800); g.fillStyle = SP_TITLE; g.fillText(heading, x + pad, top); } top += 27; }
  const pairs = (list, px, pw, labelW) => {
    let ty = top;
    list.forEach(([label, names]) => {
      put(label, px, ty, true); put(':', px + labelW, ty);
      const lines = spWrap(g, names.join(', ') || '-', pw - labelW - 10);
      lines.forEach((l, i) => put(l, px + labelW + 10, ty + i * SP_LINE));
      ty += Math.max(1, lines.length) * SP_LINE;
    });
    return ty;
  };
  const a = inner * 0.28, b = inner * 0.26, c = inner - a - b - gap * 2;
  const left = pairs([['WL', spNames(sch, 'Worship Leader')], ['MD', spNames(sch, 'Music Director')]], x + pad, a, 32);
  const sx = x + pad + a + gap;
  put('Singers:', sx, top, true);
  g.font = spFont(15);
  const singers = spWrap(g, spNames(sch, 'Singers').join(', ') || '-', b);
  singers.forEach((l, i) => put(l, sx, top + (i + 1) * SP_LINE));
  const extra = Object.keys(sch.assignments || {}).filter(p => !SP_CORE.includes(p) && !SP_OFFSTAGE.includes(p) && spNames(sch, p).length);
  const music = pairs([...SP_MUSIC, ...extra].map(p => [p, spNames(sch, p)]), sx + b + gap, c, 98);
  return Math.max(left, top + (singers.length + 1) * SP_LINE, music) - y + 10;
}

function spImage(src) {
  return new Promise(resolve => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => resolve(null); i.src = src; });
}

async function drawMonthPoster(data) {
  await Promise.all([500, 800].map(w => document.fonts.load(spFont(15, w)).catch(() => {})));
  await document.fonts.load('italic 800 15px "Plus Jakarta Sans"').catch(() => {});
  const logo = await spImage('assets/brand/rp-logo-light.png');
  const M = 14, GAP = 8, DAY = 92, n = Math.max(1, data.columns.length);
  const colW = n === 1 ? 900 : 610, W = M * 2 + DAY + n * (colW + GAP);
  const canvas = document.createElement('canvas');
  let g = canvas.getContext('2d');
  g.textBaseline = 'top';
  const heading = s => `${getBranchShortName(s.branchId)}: ${s.sessionName || spTime(s.time)}`;
  const bodyW = n * (colW + GAP) - GAP;
  const heights = data.rows.map(r => Math.max(112, r.special ? spCell(g, r.special, 0, 0, bodyW, false, heading(r.special)) : Math.max(...r.cells.map(s => s ? spCell(g, s, 0, 0, colW, false) : 0))));
  const branches = [...new Set(data.columns.map(c => c.branchId))].map(id => ({ name: getScheduleBranches().find(b => b.id === id)?.name || id, notes: [...new Set(data.columns.filter(c => c.branchId === id).flatMap(c => c.notes))] })).filter(b => b.notes.length);
  const LOGO = 150, boxW = branches.length ? (W - M * 2 - LOGO - GAP * 2 * branches.length) / branches.length : 0;
  g.font = spFont(15);
  const noteLines = branches.map(b => b.notes.flatMap(t => spWrap(g, t, boxW - 40)));
  const footH = Math.max(84, ...noteLines.map(l => 54 + l.length * SP_LINE));
  const titleH = 70, headH = 40;
  const H = M + titleH + headH + heights.reduce((t, h) => t + h + GAP, 0) + footH + 8 + M;
  const scale = 2;
  canvas.width = W * scale; canvas.height = H * scale;
  g = canvas.getContext('2d');
  g.scale(scale, scale);
  g.textBaseline = 'top';
  g.fillStyle = SP_BLUE; g.fillRect(0, 0, W, H);
  g.fillStyle = '#fff'; g.fillRect(M, M, W - M * 2, titleH);
  const [year, month] = data.mk.split('-').map(Number);
  const center = (text, x, y) => { g.textAlign = 'center'; g.fillText(text, x, y); g.textAlign = 'left'; };
  const title = `PRAISE AND WORSHIP SCHEDULE "${SP_MONTHS_EN[month - 1]} ${year}"`;
  let ts = 34; g.font = spFont(ts, 800);
  while (ts > 16 && g.measureText(title).width > W - M * 2 - 40) g.font = spFont(--ts, 800);
  g.fillStyle = SP_TITLE; center(title, W / 2, M + (titleH - ts) / 2 + 2);
  let y = M + titleH;
  g.fillStyle = SP_INK;
  data.columns.forEach((c, i) => {
    let s = 18; const font = () => { g.font = `italic ${spFont(s, 800)}`; };
    font(); while (s > 11 && g.measureText(c.title).width > colW - 16) { s--; font(); }
    center(c.title, M + DAY + GAP + i * (colW + GAP) + colW / 2, y + (headH - s) / 2 - 1);
  });
  y += headH;
  const right = M + DAY + GAP;
  data.rows.forEach((r, i) => {
    const h = heights[i];
    g.fillStyle = '#fff'; g.fillRect(M, y, DAY, h - 24);
    g.fillStyle = SP_INK; g.font = spFont(36, 800); center(String(Number(r.date.slice(8))), M + DAY / 2, y + (h - 24) / 2 - 20);
    g.fillStyle = '#fff'; g.font = spFont(13, 800); center(r.label, M + DAY / 2, y + h - 18);
    if (r.special) {
      g.fillStyle = '#fff'; g.fillRect(right, y, W - M - right, h);
      spCell(g, r.special, right, y, bodyW, true, heading(r.special));
    } else r.cells.forEach((s, j) => {
      const x = right + j * (colW + GAP), w = j === n - 1 ? W - M - x : colW;
      g.fillStyle = '#fff'; g.fillRect(x, y, w, h);
      if (s) spCell(g, s, x, y, colW, true);
    });
    y += h + GAP;
  });
  y += 4;
  branches.forEach((b, i) => {
    const x = M + i * (boxW + GAP * 2);
    g.fillStyle = '#fff'; g.beginPath(); if (g.roundRect) g.roundRect(x, y, boxW, footH, 14); else g.rect(x, y, boxW, footH); g.fill();
    g.fillStyle = SP_INK; g.font = `italic ${spFont(15, 800)}`; center(`REHEARSAL: ${b.name.toUpperCase()}`, x + boxW / 2, y + 14);
    g.font = spFont(15); noteLines[i].forEach((l, k) => center(l, x + boxW / 2, y + 42 + k * SP_LINE));
  });
  if (logo) {
    const c = document.createElement('canvas'); c.width = logo.naturalWidth; c.height = logo.naturalHeight;
    const p = c.getContext('2d'); p.drawImage(logo, 0, 0); p.globalCompositeOperation = 'source-in'; p.fillStyle = '#fff'; p.fillRect(0, 0, c.width, c.height);
    const lh = LOGO * c.height / c.width; g.drawImage(c, W - M - LOGO, y + (footH - lh) / 2, LOGO, lh);
  }
  return canvas;
}

async function openMonthPosterModal(mk) {
  mk = /^\d{4}-\d{2}$/.test(mk || '') ? mk : getCalendarView().month;
  if (!await ensureServiceMonthLoaded(mk)) return;
  const label = formatMonthKeyLabel(mk);
  const data = buildMonthPosterData(mk);
  if (!data.rows.length) return showToast(`Belum ada jadwal resmi untuk ${label}.`);
  let blob = null;
  try {
    const canvas = await drawMonthPoster(data);
    blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  } catch (err) { console.error(err); }
  if (!blob) return showToast('Gambar jadwal gagal dibuat. Coba lagi.');
  if (window.__spPoster) URL.revokeObjectURL(window.__spPoster.url);
  const file = new File([blob], `Jadwal Pelayanan ${label}.png`, { type: 'image/png' });
  const url = URL.createObjectURL(blob);
  window.__spPoster = { file, url, label };
  const btn = 'px-5 py-2.5 rounded-full text-xs font-bold';
  const gaps = data.missing.map(({ s, pos }) => `<li>${escapeHtml(getIndonesianDateLabel(s.date).replace(/ \d{4}$/, ''))}, ${escapeHtml(getBranchShortName(s.branchId))} ${escapeHtml(s.time || '')}: ${escapeHtml(pos.length === SP_CORE.length ? 'semua posisi' : pos.join(', '))}</li>`).join('');
  openModal(`Jadwal lengkap ${label}`, `
    <div class="space-y-4 text-sm">
      <a href="${url}" target="_blank" rel="noopener" aria-label="Buka gambar ukuran penuh" class="block"><img src="${url}" alt="Jadwal pelayanan ${escapeHtml(label)}" class="w-full rounded-xl" /></a>
      <p class="text-xs opacity-75">Ketuk gambar untuk memperbesar. Isinya mengikuti formasi di Schedule saat ini.</p>
      ${gaps ? `<details class="px-3 py-2.5 rounded-xl bg-white/[0.06]"><summary class="cursor-pointer font-bold">${data.missing.length} ibadah formasinya belum lengkap</summary><ul class="mt-2 space-y-1 list-disc pl-5">${gaps}</ul></details>` : ''}
      <div class="flex flex-wrap justify-end gap-2 pt-3 border-t border-white/10">
        ${navigator.clipboard?.write && window.ClipboardItem ? `<button onclick="copyMonthPoster()" class="${btn} bg-white/10 hover:bg-white/20">Salin gambar</button>` : ''}
        <button onclick="downloadMonthPoster()" class="${btn} bg-white/10 hover:bg-white/20">Unduh gambar</button>
        <button onclick="shareMonthPoster()" class="${btn} gold-pill-btn">Bagikan ke WhatsApp</button>
      </div>
    </div>`);
  const box = document.getElementById('modalBox');
  box.classList.remove('max-w-2xl');
  box.classList.add('max-w-4xl');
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
    try { await navigator.share({ files: [file], title: `Jadwal Pelayanan ${label}` }); return; } catch (err) { if (err.name === 'AbortError') return; }
  }
  downloadMonthPoster();
  showToast('Gambar terunduh. Lampirkan di chat WhatsApp.');
}
