/**
 * Vercel Serverless Function: /api/bible?ref=MAT.4:17
 * Mengambil isi ayat Alkitab Terjemahan Baru (LAI) dari SABDA untuk ditampilkan di materi edifikasi.
 * ref = KODE_KITAB.pasal[:ayat], contoh MAT.2:1-12, JHN.3:16,18, MAT.5:47-6:2, PSA.117
 */
const BOOKS = [
  ['GEN', 'Kejadian'], ['EXO', 'Keluaran'], ['LEV', 'Imamat'], ['NUM', 'Bilangan'], ['DEU', 'Ulangan'], ['JOS', 'Yosua'], ['JDG', 'Hakim-hakim'], ['RUT', 'Rut'],
  ['1SA', '1 Samuel'], ['2SA', '2 Samuel'], ['1KI', '1 Raja-raja'], ['2KI', '2 Raja-raja'], ['1CH', '1 Tawarikh'], ['2CH', '2 Tawarikh'], ['EZR', 'Ezra'], ['NEH', 'Nehemia'],
  ['EST', 'Ester'], ['JOB', 'Ayub'], ['PSA', 'Mazmur'], ['PRO', 'Amsal'], ['ECC', 'Pengkhotbah'], ['SNG', 'Kidung Agung'], ['ISA', 'Yesaya'], ['JER', 'Yeremia'],
  ['LAM', 'Ratapan'], ['EZK', 'Yehezkiel'], ['DAN', 'Daniel'], ['HOS', 'Hosea'], ['JOL', 'Yoel'], ['AMO', 'Amos'], ['OBA', 'Obaja'], ['JON', 'Yunus'], ['MIC', 'Mikha'],
  ['NAM', 'Nahum'], ['HAB', 'Habakuk'], ['ZEP', 'Zefanya'], ['HAG', 'Hagai'], ['ZEC', 'Zakharia'], ['MAL', 'Maleakhi'],
  ['MAT', 'Matius'], ['MRK', 'Markus'], ['LUK', 'Lukas'], ['JHN', 'Yohanes'], ['ACT', 'Kisah Para Rasul'], ['ROM', 'Roma'], ['1CO', '1 Korintus'], ['2CO', '2 Korintus'],
  ['GAL', 'Galatia'], ['EPH', 'Efesus'], ['PHP', 'Filipi'], ['COL', 'Kolose'], ['1TH', '1 Tesalonika'], ['2TH', '2 Tesalonika'], ['1TI', '1 Timotius'], ['2TI', '2 Timotius'],
  ['TIT', 'Titus'], ['PHM', 'Filemon'], ['HEB', 'Ibrani'], ['JAS', 'Yakobus'], ['1PE', '1 Petrus'], ['2PE', '2 Petrus'], ['1JN', '1 Yohanes'], ['2JN', '2 Yohanes'],
  ['3JN', '3 Yohanes'], ['JUD', 'Yudas'], ['REV', 'Wahyu']
];

const decodeXml = s => String(s).replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d)).replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

export function parsePassageXml(xml, bookId, firstChapter) {
  const verses = [];
  for (const block of String(xml).match(/<book [\s\S]*?<\/book>/g) || []) {
    // SABDA membalas Kejadian 1:1 bila rujukan tidak dikenal; kitab yang tidak cocok tidak boleh tampil
    if (Number((/<book_id>(\d+)<\/book_id>/.exec(block) || [])[1]) !== bookId) return [];
    for (const ch of block.match(/<chapter>[\s\S]*?<\/chapter>/g) || []) {
      const chapter = Number((/<chap>(\d+)<\/chap>/.exec(ch) || [])[1]);
      for (const v of ch.match(/<verse>[\s\S]*?<\/verse>/g) || []) {
        const n = Number((/<number>(\d+)<\/number>/.exec(v) || [])[1]);
        const text = decodeXml((/<text>([\s\S]*?)<\/text>/.exec(v) || [])[1] || '');
        if (n && text) verses.push({ c: chapter, n, text });
      }
    }
  }
  return verses.length && verses[0].c === firstChapter ? verses : [];
}

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ success: false, message: 'Method Not Allowed' });
  const m = /^([1-3A-Z][A-Z]{2})\.(\d{1,3}(?::\d{1,3}(?:-\d{1,3}(?::\d{1,3})?)?(?:,\d{1,3}(?::\d{1,3})?(?:-\d{1,3})?)*)?)$/.exec(String(req.query?.ref || ''));
  const idx = m ? BOOKS.findIndex(b => b[0] === m[1]) : -1;
  if (idx < 0) return res.status(400).json({ success: false, message: 'Rujukan ayat tidak valid.' });
  try {
    const upstream = await fetch(`https://alkitab.sabda.org/api/passage.php?passage=${encodeURIComponent(`${BOOKS[idx][1]} ${m[2]}`)}&ver=tb`, { signal: AbortSignal.timeout(8000) });
    if (!upstream.ok) throw new Error(`HTTP ${upstream.status}`);
    const verses = parsePassageXml(await upstream.text(), idx + 1, parseInt(m[2], 10));
    if (!verses.length) return res.status(404).json({ success: false, message: 'Ayat tidak ditemukan.' });
    res.setHeader('Cache-Control', 'public, max-age=604800, s-maxage=2592000, stale-while-revalidate=2592000');
    return res.status(200).json({ success: true, verses });
  } catch (err) {
    return res.status(502).json({ success: false, message: 'Sumber ayat sedang tidak bisa dihubungi.' });
  }
}
