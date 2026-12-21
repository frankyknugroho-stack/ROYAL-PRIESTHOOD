/**
 * Vercel Serverless Function: /api/availability
 * Ketersediaan tugas per bulan, diajukan anggota sebelum jadwal diplot. Disimpan di v2/availability/YYYY-MM.json:
 *   { monthKey, entries: { [idAnggota]: { days: { 'YYYY-MM-DD': 'yes' | 'no' }, note, at, by } } }
 * GET terbuka (status bisa/tidak bisa dipakai saat menyusun formasi); catatan alasan hanya untuk RPM,
 * Service Coordinator, ketua tim, dan pemiliknya. Menulis wajib sesi Google yang diverifikasi: anggota mengisi
 * miliknya sendiri; RPM dan Service Coordinator boleh mengisikan untuk anggota lain.
 */
import { readSessionEmail, renewSession } from './_session.js';

const SUPER_ADMIN_EMAIL = 'franky.k.nugroho@gmail.com';
const path = mk => `v2/availability/${mk}.json`;

class Fail extends Error { constructor(status, code, message) { super(message); Object.assign(this, { status, code }); } }
const lower = v => String(v || '').trim().toLowerCase();
const nowJakarta = () => new Date(Date.now() + 7 * 3600e3).toISOString();

async function createStore() {
  const env = k => (process.env[k] || '').trim();
  const { S3Client, GetObjectCommand, PutObjectCommand } = await import('@aws-sdk/client-s3');
  const s3 = new S3Client({ region: 'auto', endpoint: `https://${env('R2_ACCOUNT_ID')}.r2.cloudflarestorage.com`, credentials: { accessKeyId: env('R2_ACCESS_KEY_ID'), secretAccessKey: env('R2_SECRET_ACCESS_KEY') } });
  const Bucket = env('R2_BUCKET_NAME') || 'rp-mdc-vault';
  // Hanya "tidak ditemukan" yang dianggap kosong; gangguan lain harus gagal supaya data tidak tertimpa
  async function read(Key) {
    try {
      const r = await s3.send(new GetObjectCommand({ Bucket, Key }));
      return { etag: r.ETag, data: JSON.parse(await r.Body.transformToString()) };
    } catch (err) {
      if (err?.name === 'NoSuchKey' || err?.$metadata?.httpStatusCode === 404) return { etag: null, data: null };
      throw err;
    }
  }
  async function update(Key, empty, change) {
    for (let i = 0; i < 10; i++) {
      const cur = await read(Key);
      const data = cur.data || structuredClone(empty);
      change(data);
      try {
        await s3.send(new PutObjectCommand({ Bucket, Key, Body: JSON.stringify(data), ContentType: 'application/json', ...(cur.etag ? { IfMatch: cur.etag } : { IfNoneMatch: '*' }) }));
        return data;
      } catch (err) {
        const code = err?.$metadata?.httpStatusCode;
        if (code !== 412 && code !== 409 && err?.name !== 'PreconditionFailed') throw err;
        await new Promise(r => setTimeout(r, 40 + Math.random() * 120 * (i + 1)));
      }
    }
    throw new Fail(503, 'BUSY', 'Sedang banyak yang mengisi. Coba simpan lagi.');
  }
  return { read, update };
}

function accessFor(email, core) {
  const members = Array.isArray(core?.teamMembers) ? core.teamMembers : [];
  const me = email ? members.find(m => lower(m.email) === email) || null : null;
  const rpm = !!email && (email === lower(SUPER_ADMIN_EMAIL) || me?.role === 'RPM' || (core?.rpmEmails || []).some(e => lower(e) === email));
  const coord = rpm || me?.role === 'SERVICE_COORD';
  const lead = coord || !!(me?.leads || []).length;
  return { members, me, rpm, coord, lead };
}

function cleanDays(days, mk) {
  if (!days || typeof days !== 'object' || Array.isArray(days)) throw new Fail(400, 'INPUT', 'Isian tanggal tidak valid.');
  const out = {};
  for (const [d, v] of Object.entries(days)) {
    const t = new Date(`${d}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || isNaN(t) || t.toISOString().slice(0, 10) !== d || !d.startsWith(mk)) throw new Fail(400, 'INPUT', 'Tanggal tidak valid.');
    if (v === 'yes' || v === 'no') out[d] = v;
  }
  if (Object.keys(out).length > 31) throw new Fail(400, 'INPUT', 'Isian tanggal tidak valid.');
  return out;
}

async function run(body, access, email, store, mk) {
  if (!email) throw new Fail(401, 'LOGIN', 'Masuk dengan Google dulu.');
  if (body.op !== 'save') throw new Fail(400, 'INPUT', 'Permintaan tidak dikenal.');
  // Bulan yang sudah lewat tidak bisa diubah lagi
  if (mk < nowJakarta().slice(0, 7)) throw new Fail(400, 'PAST', 'Bulan ini sudah lewat.');
  // Bulan berjalan dan 6 bulan berikutnya, sama seperti pilihan di aplikasi
  const [y, m] = nowJakarta().slice(0, 7).split('-').map(Number), lastM = y * 12 + m - 1 + 6;
  if (mk > `${Math.floor(lastM / 12)}-${String(lastM % 12 + 1).padStart(2, '0')}`) throw new Fail(400, 'FUTURE', 'Ketersediaan baru bisa diisi sampai 6 bulan ke depan.');
  let id = access.me?.id;
  if (body.memberId && body.memberId !== id) {
    if (!access.coord) throw new Fail(403, 'ROLE', 'Ketersediaan hanya bisa diisi untuk diri sendiri.');
    if (!access.members.some(m => m.id === body.memberId)) throw new Fail(404, 'MEMBER', 'Anggota tidak ditemukan.');
    id = body.memberId;
  }
  if (!id) throw new Fail(403, 'MEMBER', 'Akun ini belum ada di RP TEAM. Minta RPM menambahkan email Anda.');
  const days = cleanDays(body.days, mk), note = String(body.note ?? '').replace(/\s+/g, ' ').trim().slice(0, 300);
  await store.update(path(mk), { monthKey: mk, entries: {} }, d => {
    if (!Object.keys(days).length && !note) delete d.entries[id];
    else d.entries[id] = { days, note, at: new Date().toISOString(), by: email };
  });
}

export async function handle(req, res, store) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method !== 'GET' && req.method !== 'POST') throw new Fail(405, 'METHOD', 'Method Not Allowed');
    const email = lower(readSessionEmail(req));
    if (email) renewSession(req, res, email);
    const body = req.method === 'POST' ? (typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}) : {};
    if (body.as && lower(body.as) !== email) throw new Fail(401, 'LOGIN', 'Masuk dengan Google dulu.');
    const mk = String((req.method === 'GET' ? req.query?.month : body.month) || '');
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mk)) throw new Fail(400, 'INPUT', 'Bulan tidak valid.');
    store = store || await createStore();
    const { data: core } = await store.read('v2/core.json');
    const access = accessFor(email, core);
    if (req.method === 'POST') await run(body, access, email, store, mk);
    const d = (await store.read(path(mk))).data || { entries: {} };
    const myId = access.me?.id || '';
    const entries = Object.fromEntries(Object.entries(d.entries || {}).map(([id, e]) => [id, {
      days: e.days || {}, at: e.at || '',
      ...(access.lead || id === myId ? { note: e.note || '' } : {})
    }]));
    return res.status(200).json({ success: true, email, month: mk, me: myId, manage: access.coord || access.lead, coord: access.coord, entries });
  } catch (err) {
    if (err instanceof Fail) return res.status(err.status).json({ success: false, code: err.code, message: err.message });
    console.error('Availability error', err?.name, err?.message);
    return res.status(502).json({ success: false, code: 'SERVER', message: 'Ketersediaan sedang tidak bisa dibuka. Coba lagi.' });
  }
}

export default function handler(req, res) { return handle(req, res); }
