// Dresscode: palet yang berlaku dan gambar panduan untuk WhatsApp.

// Palet yang berlaku untuk sebuah jadwal: edifikasi yang sudah diisi, baru catatan lama di jadwal
function getScheduleDresscodePalette(sch) {
  const ed = APP_STATE.setlists?.[getEffectiveSetlistId(sch.id)]?.edifikasi;
  return (ed?.edited && ed.dresscode?.palette) || sch.dresscodePalette || '';
}

// ----- Gambar panduan -----
// Foto disusun berbaris dengan rasio asli, tinggi tiap baris menyesuaikan lebar
function dcRows(images, width, gap) {
  const ratio = list => list.reduce((t, i) => t + i.naturalWidth / i.naturalHeight, 0);
  const rowHeight = list => Math.min(1300, (width - gap * (list.length - 1)) / ratio(list));
  let best = null;
  for (let n = 1; n <= images.length; n++) {
    const rows = Array.from({ length: n }, (_, i) => images.slice(Math.round(i * images.length / n), Math.round((i + 1) * images.length / n)));
    const miss = rows.reduce((t, r) => t + Math.abs(Math.log(rowHeight(r) / 400)), 0) / n;
    if (!best || miss < best.miss) best = { miss, rows: rows.map(list => ({ list, h: rowHeight(list) })) };
  }
  return best?.rows || [];
}

function dcPaint(g, data, logos, draw) {
  const { W, M } = SP, inner = W - M * 2, gap = 12;
  const block = (text, font, color, lh) => { g.font = font; String(text || '').split('\n').filter(t => t.trim()).forEach(p => spWrap(g, p.trim(), inner).forEach(l => { if (draw) { g.font = font; g.fillStyle = color; g.fillText(l, M, y); } y += lh; })); };
  let y = M;
  if (draw) {
    const [mdc, rp] = logos;
    if (mdc) g.drawImage(mdc, M, y, 76 * mdc.naturalWidth / mdc.naturalHeight, 76);
    if (rp) { const w = 84 * rp.naturalWidth / rp.naturalHeight; g.drawImage(rp, W - M - w, y - 4, w, 84); }
  }
  y += 124;
  block('Panduan Dresscode', spFont(26, 600), SP.text, 34);
  block(data.date, spSerif(80), SP.text, 94);
  block(data.palette, spFont(30, 700), SP.gold, 41);
  y += 4;
  block([data.style, data.note].filter(Boolean).join('\n'), spFont(20), SP.mute, 30);
  y += 24;
  dcRows(data.images, inner, gap).forEach(({ list, h }) => {
    let x = M;
    list.forEach(img => {
      const w = h * img.naturalWidth / img.naturalHeight;
      if (draw) { g.save(); g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, 12); else g.rect(x, y, w, h); g.clip(); g.drawImage(img, x, y, w, h); g.restore(); }
      x += w + gap;
    });
    y += h + gap;
  });
  return y + M - gap;
}

async function openDresscodePoster(schId) {
  const sch = (APP_STATE.schedules || []).find(s => s.id === schId);
  if (!sch) return;
  const dc = getEdifikasiForView(schId).dresscode || {};
  const palette = getScheduleDresscodePalette(sch) || dc.palette;
  if (!palette) return showToast('Isi palet dresscode dulu.');
  showToast('Menyiapkan gambar…');
  await Promise.all([spFont(20), spFont(20, 600), spFont(20, 700), spSerif(80)].map(f => document.fonts.load(f).catch(() => {})));
  const [logos, loaded] = await Promise.all([
    Promise.all([spImage('assets/brand/mdc-logo.png'), spImage('assets/brand/rp-logo.png')]),
    Promise.all(getDresscodeImages(dc).map(spImage))
  ]);
  const images = loaded.filter(Boolean);
  const data = { date: spDay(sch.date), palette, style: dc.style, note: /bukan ketentuan dari General Outline/i.test(dc.note || '') ? '' : dc.note, images };
  let blob = null;
  try {
    const canvas = document.createElement('canvas');
    let g = canvas.getContext('2d');
    g.textBaseline = 'top';
    const H = Math.ceil(dcPaint(g, data, logos, false));
    canvas.width = SP.W * 2; canvas.height = H * 2;
    g = canvas.getContext('2d');
    g.scale(2, 2); g.textBaseline = 'top'; g.imageSmoothingQuality = 'high';
    g.fillStyle = SP.bg; g.fillRect(0, 0, SP.W, H);
    const glow = g.createRadialGradient(SP.W * 0.82, 220, 0, SP.W * 0.82, 220, 560);
    glow.addColorStop(0, 'rgba(166,120,56,.42)'); glow.addColorStop(1, 'rgba(166,120,56,0)');
    g.fillStyle = glow; g.fillRect(0, 0, SP.W, Math.min(H, 800));
    dcPaint(g, data, logos, true);
    blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  } catch (err) { console.error(err); }
  if (!blob) return showToast('Gambar dresscode gagal dibuat. Coba lagi.');
  if (window.__spPoster) URL.revokeObjectURL(window.__spPoster.url);
  const name = `Dresscode ${getIndonesianDateLabel(sch.date)}`, url = URL.createObjectURL(blob);
  window.__spPoster = { file: new File([blob], `${name}.png`, { type: 'image/png' }), url, label: name };
  const btn = 'px-5 py-2.5 rounded-full text-xs font-bold';
  openModal(name, `<div class="space-y-4 text-sm">
    <a href="${url}" target="_blank" rel="noopener" aria-label="Buka gambar ukuran penuh" class="block"><img src="${url}" alt="${escapeHtml(name)}" class="w-full rounded-xl border border-white/10" /></a>
    ${images.length ? '' : '<p>Belum ada foto contoh untuk ibadah ini, jadi gambarnya hanya berisi palet warna.</p>'}
    ${loaded.length > images.length ? `<p>${loaded.length - images.length} foto tidak bisa dimuat dan tidak ikut di gambar.</p>` : ''}
    <div class="sticky bottom-0 flex flex-wrap justify-end gap-2 py-3 border-t border-white/10" style="background:var(--bg-card)">
      ${navigator.clipboard?.write && window.ClipboardItem ? `<button onclick="copyMonthPoster()" class="${btn} bg-white/10 hover:bg-white/20">Salin gambar</button>` : ''}
      <button onclick="downloadMonthPoster()" class="${btn} bg-white/10 hover:bg-white/20">Unduh gambar</button>
      <button onclick="shareMonthPoster()" class="${btn} gold-pill-btn">Bagikan ke WhatsApp</button>
    </div></div>`);
}
