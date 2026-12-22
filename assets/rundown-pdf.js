// Unduh Service Rundown sebagai PDF (A4 landscape). jsPDF + AutoTable disimpan di assets/vendor dan baru dimuat saat dibutuhkan.
const rdpScripts = {};
function rdpLoad(src) {
  return rdpScripts[src] || (rdpScripts[src] = new Promise((res, rej) => {
    const s = Object.assign(document.createElement('script'), { src, async: true, onload: res, onerror: () => { delete rdpScripts[src]; rej(new Error('load')); } });
    document.head.appendChild(s);
  }));
}
async function rdpLogo() {
  const img = await new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = 'assets/brand/rp-logo-light.png'; });
  if (!img) return null;
  // Diperkecil & dijadikan JPEG berlatar putih supaya ukuran PDF tetap kecil
  const w = 420, h = Math.round(w * img.height / img.width);
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const x = c.getContext('2d');
  x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, w, h); x.drawImage(img, 0, 0, w, h);
  return { data: c.toDataURL('image/jpeg', 0.9), ratio: h / w };
}
// Font standar PDF hanya mendukung huruf Latin: emoji & simbol lain dibuang
const rdpClean = v => String(v ?? '').replace(/<[^>]*>/g, ' ').replace(/[^\u0009\u000A\u0020-\u024F\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026]/g, '').replace(/[ \t]+/g, ' ').trim();
const rdpEn = () => typeof i18nLang === 'string' && i18nLang === 'en';
const rdpL = (id, en) => rdpEn() ? en : id;

async function downloadRundownPdf(schId) {
  const sch = (APP_STATE.schedules || []).find(s => s.id === schId);
  if (!sch) return;
  const btn = document.querySelector('[data-rd-pdf]');
  const label = btn?.innerHTML;
  if (btn) { btn.disabled = true; btn.textContent = rdpL('Menyiapkan PDF…', 'Preparing PDF…'); }
  try {
    await rdpLoad('assets/vendor/jspdf.umd.min.js');
    await rdpLoad('assets/vendor/jspdf.plugin.autotable.min.js');
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 12;
    const rd = ensureRundownRecord(schId), crew = rd.crewSummary || {};
    const gold = [185, 131, 48], ink = [17, 26, 43], mute = [100, 110, 125];

    // Kepala: logo, judul, jadwal
    const logo = await rdpLogo();
    let x = M;
    if (logo) { const lw = 40; doc.addImage(logo.data, 'JPEG', M, M - 2, lw, lw * logo.ratio); x = M + lw + 8; }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(...gold);
    doc.text('SERVICE RUNDOWN', x, M + 2);
    doc.setFontSize(17); doc.setTextColor(...ink);
    doc.text(rdpClean(`${sch.dateLabel} • ${getBranchFullName(sch.branchId)}${sch.time ? ` (${sch.time})` : ''}`), x, M + 10);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(...mute);
    const theme = typeof getThemeTitleForSchedule === 'function' ? getThemeTitleForSchedule(sch) : '';
    if (theme) doc.text(rdpClean(`${rdpL('Tema', 'Theme')}: ${theme}`), x, M + 16);
    doc.setDrawColor(...gold); doc.setLineWidth(0.6); doc.line(M, M + 21, W - M, M + 21);

    // Info liturgi (2 kolom) dan crew
    const sp = typeof pplFind === 'function' ? (pplFind(rd.preacherId) || (typeof pplByLabel === 'function' ? pplByLabel(rd.preacher, 'speaker') : null)) : null;
    const extra = (rd.extraCrewIds || []).map(id => typeof pplFind === 'function' ? pplFind(id) : null).filter(Boolean).map(p => p.name + (p.position ? ` (${p.position})` : ''));
    const info = [
      [rdpL('Koordinator Liturgi', 'Liturgy Coordinator'), rd.coordinator],
      [rdpL('Pembicara', 'Speaker'), (rd.preacher || '') + (sp?.church ? ` — ${sp.church}${sp.city ? ', ' + sp.city : ''}` : '')],
      [rdpL('Topik / Bacaan', 'Topic / Reading'), rd.sermonTopic],
      [rdpL('Membuka ibadah', 'Opens the service'), rd.opening],
      [rdpL('Menutup ibadah', 'Closes the service'), rd.closing],
      [rdpL('Tim tambahan', 'Additional team'), extra.join(', ')],
      [rdpL('Catatan teknis pembicara', "Speaker's technical notes"), sp?.techNotes],
      [rdpL('Persiapan & catatan', 'Preparation & notes'), rd.prepNote]
    ].filter(([, v]) => rdpClean(v));
    const asg = pos => (sch.assignments?.[pos] || []).join(', ');
    const crewRows = [
      ['Multimedia', crew.media || asg('Multimedia')], [rdpL('Sound & Lighting', 'Sound & Lighting'), crew.soundLight || asg('Sound System')],
      ['Event Organizer', crew.eo || asg('Event Organizer')], ['Stage Manager', crew.sm || asg('Music Director')], ['Usher', crew.usher],
      ['Worship Leader', asg('Worship Leader')], ['Music Director', asg('Music Director')]
    ].filter(([, v]) => rdpClean(v));
    const half = Math.ceil(info.length / 2);
    const pairRows = Array.from({ length: Math.max(half, 1) }, (_, i) => [...(info[i] || ['', '']), ...(info[i + half] || ['', ''])].map(rdpClean));
    const kv = { fontStyle: 'bold', textColor: mute, cellWidth: 38 };
    if (info.length) doc.autoTable({
      startY: M + 25, body: pairRows, theme: 'plain', margin: { left: M, right: M },
      styles: { fontSize: 9, cellPadding: { top: 1, bottom: 1, left: 0, right: 3 }, textColor: ink, overflow: 'linebreak' },
      columnStyles: { 0: kv, 1: { cellWidth: (W - 2 * M) / 2 - 38 }, 2: kv, 3: {} }
    });
    let y = info.length ? doc.lastAutoTable.finalY + 2 : M + 26;
    if (crewRows.length) {
      doc.autoTable({
        startY: y, margin: { left: M, right: M }, theme: 'plain',
        head: [crewRows.map(([k]) => k)], body: [crewRows.map(([, v]) => rdpClean(v))],
        styles: { fontSize: 8.2, cellPadding: { top: 1.2, bottom: 1.6, left: 2.5, right: 2.5 }, textColor: ink, fillColor: [248, 243, 233], overflow: 'linebreak' },
        headStyles: { textColor: gold, fontStyle: 'bold', fontSize: 7.6 }
      });
      y = doc.lastAutoTable.finalY + 4;
    }
    // Tabel segmen
    const pic = v => rdpClean(v).split(/\s*[,;]\s*/).filter(x => x && x !== '-').join(', ');
    // Ibadah dua jam: tampilkan jam setiap ibadah dalam satu sel
    const dual = typeof rdServiceStarts === 'function' && rdServiceStarts(sch).length > 1;
    const sessL = l => l === 'Persiapan' ? rdpL('Persiapan', 'Prep') : l.replace('Ibadah', rdpL('Ibadah', 'Service'));
    const timeOf = r => dual ? rdRowTimes(r, sch).map(t => `${sessL(t.label)}: ${t.time}`).join('\n') : r.time;
    const rows = (rd.items || []).map(r => [timeOf(r), r.duration, r.segment, String(r.detail || '').replace(/\s*•\s*(?:Nuansa|Tujuan):[^•]*/g, ''), pic(r.pic), r.equipment, r.location || 'Main Hall', r.tech].map(v => { const t = rdpClean(v); return t === '-' ? '' : t; }));
    doc.autoTable({
      startY: y, margin: { left: M, right: M, bottom: 14 },
      head: [[rdpL('Waktu', 'Time'), rdpL('Durasi', 'Duration'), rdpL('Segmen', 'Segment'), 'Detail', 'PIC', 'Equipment', rdpL('Lokasi', 'Location'), rdpL('Multimedia / Cue', 'Multimedia / Cue')]],
      body: rows.length ? rows : [[{ content: rdpL('Belum ada segmen.', 'No segments yet.'), colSpan: 8, styles: { halign: 'center', textColor: mute } }]],
      styles: { fontSize: 8.4, cellPadding: 1.8, textColor: ink, lineColor: [226, 220, 208], lineWidth: 0.15, valign: 'top', overflow: 'linebreak' },
      headStyles: { fillColor: ink, textColor: [245, 217, 168], fontStyle: 'bold', fontSize: 8.4 },
      alternateRowStyles: { fillColor: [250, 247, 241] },
      columnStyles: { 0: { cellWidth: dual ? 33 : 20, fontStyle: 'bold', textColor: gold }, 1: { cellWidth: 15 }, 2: { cellWidth: 36, fontStyle: 'bold' }, 3: { cellWidth: 'auto' }, 4: { cellWidth: 34 }, 5: { cellWidth: 30 }, 6: { cellWidth: 24 }, 7: { cellWidth: 40 } }
    });

    // Kaki halaman
    const pages = doc.internal.getNumberOfPages();
    const printed = new Date().toLocaleString(rdpEn() ? 'en-GB' : 'id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    for (let i = 1; i <= pages; i++) {
      doc.setPage(i); doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(...mute);
      doc.text(rdpClean(`ROYAL PRIESTHOOD Digital HUB • ${rdpL('Diunduh', 'Downloaded')} ${printed}`), M, H - 6);
      doc.text(`${i} / ${pages}`, W - M, H - 6, { align: 'right' });
    }
    const slug = v => rdpClean(v).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    doc.save(`rundown-${sch.date || 'ibadah'}-${slug(getBranchShortName(sch.branchId)) || 'mdc'}.pdf`);
    if (typeof trackAuditEvent === 'function') trackAuditEvent('rundown', 'Unduh PDF rundown', sch.dateLabel);
  } catch (err) {
    console.error(err);
    showToast(rdpL('PDF belum bisa dibuat. Periksa koneksi lalu coba lagi.', 'The PDF could not be created. Check your connection and try again.'));
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = label; }
  }
}

// Menu "Lainnya" di Service Rundown: tutup saat klik di luar atau memilih item
document.addEventListener('click', e => {
  document.querySelectorAll('details.rd-more[open]').forEach(d => { if (!d.contains(e.target) || e.target.closest('.rd-more-menu button')) d.removeAttribute('open'); });
});
