/**
 * Vercel Serverless Function: /api/dresscode
 * Membuat satu foto contoh dresscode (model fiktif) dengan Gemini, lalu menyimpannya di R2.
 * Hanya Super Admin dengan sesi terverifikasi, dan dibatasi per hari, karena tiap foto berbayar.
 */
import crypto from 'crypto';
import { readSessionEmail, SUPER_ADMIN_EMAIL } from './_session.js';

const DAILY_LIMIT = 48;
const LOOKS = {
  pria: [
    'a crew-neck knit sweater over a collared shirt with tailored trousers and clean sneakers',
    'a short-sleeve knit polo with straight-leg chinos and loafers',
    'a light overshirt jacket over a plain t-shirt with relaxed trousers and white sneakers',
    'a long-sleeve button-up shirt with slim trousers, a leather belt and leather shoes',
    'a V-neck sweater with dark trousers and minimalist sneakers',
    'an unstructured blazer over a plain knit top with tailored trousers and loafers'
  ],
  wanita: [
    'a fine-knit sweater with a collared shirt underneath and an A-line midi skirt with flats',
    'a blazer over a plain high-neck top with wide-leg trousers and loafers',
    'a loose blouse with long sleeves and high-waisted wide-leg trousers with low heels',
    'a light jacket over a plain top with a long pleated skirt and ankle boots',
    'a short-sleeve knit top with a long flowing midi skirt and a small handbag',
    'a tailored vest over a long-sleeve blouse with straight trousers and flats'
  ]
};
const SCENES = [
  'a quiet city street with classic stone buildings', 'the entrance of a modern office building', 'a plain warm-grey studio wall',
  'a cafe terrace with green plants', 'a bright pavement beside a glass facade', 'a minimalist beige wall with soft shadows'
];
const clean = (v, max) => String(v || '').replace(/[\s"]+/g, ' ').trim().slice(0, max);

export function buildPrompt({ gender, variant, palette, style, note }) {
  const man = gender === 'pria', n = Math.abs(Math.trunc(Number(variant) || 0));
  return [
    `Photorealistic full-body street-style fashion photo of one fictional Indonesian adult ${man ? 'man' : 'woman'}, about 30 years old, standing and facing the camera naturally.`,
    `Outfit: ${LOOKS[gender][n % 6]}.`,
    `Use only these outfit colours, combining two or three of them: "${palette}".`,
    note ? `Colour notes from the team: "${note}".` : '',
    `Style: ${style || 'semi-formal, neat and simple'}. Modest clothing suitable for serving at a church service: not tight, not see-through, no low neckline, skirts below the knee.`,
    `Background: ${SCENES[(n + (man ? 0 : 3)) % 6]}, soft natural daylight. The whole body from head to shoes is in the frame.`,
    'The person must not resemble any real or famous person. No text, logos, brand marks or watermarks.'
  ].filter(Boolean).join(' ');
}

async function createStore() {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME } = process.env;
  const { S3Client, GetObjectCommand, PutObjectCommand } = await import('@aws-sdk/client-s3');
  const s3 = new S3Client({ region: 'auto', endpoint: `https://${(R2_ACCOUNT_ID || '').trim()}.r2.cloudflarestorage.com`, credentials: { accessKeyId: (R2_ACCESS_KEY_ID || '').trim(), secretAccessKey: (R2_SECRET_ACCESS_KEY || '').trim() } });
  const Bucket = (R2_BUCKET_NAME || 'rp-mdc-vault').trim();
  return {
    put: (Key, Body, ContentType, CacheControl) => s3.send(new PutObjectCommand({ Bucket, Key, Body, ContentType, CacheControl })),
    async count(Key) {
      try { return JSON.parse(await (await s3.send(new GetObjectCommand({ Bucket, Key }))).Body.transformToString()).count || 0; } catch (err) {
        if (err?.name === 'NoSuchKey' || err?.$metadata?.httpStatusCode === 404) return 0;
        throw err;
      }
    }
  };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const fail = (status, code, message) => res.status(status).json({ success: false, code, message });
  if (req.method !== 'POST') return fail(405, 'METHOD', 'Method Not Allowed');
  const email = readSessionEmail(req);
  if (!email) return fail(401, 'LOGIN', 'Masuk ulang dengan Google dulu supaya akun Anda terverifikasi.');
  if (email !== SUPER_ADMIN_EMAIL) return fail(403, 'ROLE', 'Pembuatan foto hanya untuk Super Admin.');
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return fail(503, 'KEY', 'GEMINI_API_KEY belum diisi di Vercel.');

  const body = req.body || {};
  const gender = body.gender === 'pria' || body.gender === 'wanita' ? body.gender : '';
  const palette = clean(body.palette, 200);
  if (!gender || !palette) return fail(400, 'INPUT', 'Isi palet warna dulu.');
  try {
    const store = await createStore();
    const usageKey = `usage/dresscode-${new Date().toISOString().slice(0, 10)}.json`;
    const used = await store.count(usageKey);
    if (used >= DAILY_LIMIT) return fail(429, 'LIMIT', `Batas ${DAILY_LIMIT} foto per hari sudah tercapai. Coba lagi besok.`);
    await store.put(usageKey, JSON.stringify({ count: used + 1 }), 'application/json');

    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method: 'POST',
      headers: { 'x-goog-api-key': apiKey, 'Content-Type': 'application/json', 'Api-Revision': '2026-05-20' },
      body: JSON.stringify({
        model: (process.env.GEMINI_IMAGE_MODEL || 'gemini-nano-banana-3').trim(),
        input: buildPrompt({ gender, variant: body.variant, palette, style: clean(body.style, 120), note: clean(body.note, 300) }),
        response_format: { type: 'image', mime_type: 'image/jpeg', aspect_ratio: '3:4', image_size: '1K' }
      }),
      signal: AbortSignal.timeout(55000)
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      console.error('Gemini error', r.status, data?.error?.message);
      if (r.status === 402) return fail(502, 'BILLING', 'Saldo Gemini habis. Isi ulang di Google AI Studio.');
      if (r.status === 429) return fail(502, 'BUSY', 'Gemini sedang penuh atau batas belanja tercapai. Coba lagi nanti.');
      if ([400, 401, 403].includes(r.status)) return fail(502, 'GEMINI', `Gemini menolak permintaan: ${clean(data?.error?.message, 200) || 'periksa API key dan penagihan'}`);
      return fail(502, 'GEMINI', 'Gemini gagal membuat foto. Coba lagi.');
    }
    const image = (data.steps || []).filter(s => s.type === 'model_output').flatMap(s => s.content || []).find(c => c.type === 'image' && c.data);
    if (!image) return fail(502, 'EMPTY', 'Gemini tidak mengirim foto. Coba buat ulang.');
    const bytes = Buffer.from(image.data, 'base64');
    const png = bytes[0] === 0x89;
    const key = `media/dresscode/${crypto.createHash('sha256').update(bytes).digest('hex').slice(0, 24)}.${png ? 'png' : 'jpg'}`;
    await store.put(key, bytes, png ? 'image/png' : 'image/jpeg', 'public, max-age=31536000, immutable');
    return res.status(200).json({ success: true, url: `/api/media?key=${encodeURIComponent(key)}`, left: DAILY_LIMIT - used - 1 });
  } catch (err) {
    console.error('Dresscode error', err?.message);
    return fail(502, 'SERVER', err?.name === 'TimeoutError' ? 'Gemini terlalu lama menjawab. Coba lagi.' : 'Foto gagal dibuat. Coba lagi.');
  }
}
