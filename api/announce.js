/**
 * Vercel Serverless Function: /api/announce
 * Pengumuman RPM untuk tim, disimpan di v2/announce.json:
 *   { items: [{ id, title, body, imageUrl, audience: { positions: [], branches: [] }, pinned, important, expires, createdAt, createdBy, updatedAt }],
 *     reads: { [idPengumuman]: { [idAnggota]: waktuBaca } } }
 * GET terbuka seperti data jadwal (isi pengumuman). Daftar siapa yang sudah membaca hanya untuk RPM;
 * anggota hanya menerima tanda baca miliknya sendiri. Menulis wajib sesi Google yang diverifikasi:
 * RPM membuat, mengubah, menghapus; tiap anggota hanya menandai pengumuman yang sudah ia baca.
 */
import crypto from 'crypto';
import { readSessionEmail, renewSession } from './_session.js';
import { notify, announceJobs } from './_push.js';
import { handle as pushHandle } from './_push-api.js';
import { handle as pointsHandle } from './_points.js';
import { handle as peopleHandle } from './_people.js';

const SUPER_ADMIN_EMAIL = 'franky.k.nugroho@gmail.com';
const KEY = 'v2/announce.json';
const EMPTY = { items: [], reads: {} };

class Fail extends Error { constructor(status, code, message) { super(message); Object.assign(this, { status, code }); } }
const lower = v => String(v || '').trim().toLowerCase();
const line = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const para = (v, max) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{4,}/g, '\n\n\n').trim().slice(0, max);
const list = (v, max) => Array.isArray(v) ? [...new Set(v.map(x => line(x, 60)).filter(Boolean))].slice(0, max) : [];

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
    throw new Fail(503, 'BUSY', 'Sedang banyak yang membuka pengumuman. Coba lagi.');
  }
  return { read, update };
}

function accessFor(email, core) {
  if (!email) return { me: null, rpm: false };
  const me = (core?.teamMembers || []).find(m => lower(m.email) === email) || null;
  const rpm = email === lower(SUPER_ADMIN_EMAIL) || me?.role === 'RPM' || (core?.rpmEmails || []).some(e => lower(e) === email);
  return { me, rpm };
}

function cleanItem(body, prev, email, at) {
  const title = line(body.title, 120), text = para(body.body, 3000);
  if (!title || !text) throw new Fail(400, 'INPUT', 'Isi judul dan isi pengumuman.');
  const imageUrl = line(body.imageUrl, 600);
  if (imageUrl && !/^https:\/\/\S+$/i.test(imageUrl)) throw new Fail(400, 'INPUT', 'Gambar pengumuman tidak valid.');
  const expires = /^\d{4}-\d{2}-\d{2}$/.test(body.expires || '') ? body.expires : '';
  const audience = { positions: list(body.audience?.positions, 30), branches: list(body.audience?.branches, 20) };
  return {
    ...(prev || { id: `an-${crypto.randomBytes(6).toString('hex')}`, createdAt: at, createdBy: email, createdByName: line(body.byName, 60) }),
    title, body: text, imageUrl, audience, expires, pinned: !!body.pinned, important: !!body.important, updatedAt: at
  };
}

async function run(body, access, email, store, core) {
  const at = new Date().toISOString();
  if (!email) throw new Fail(401, 'LOGIN', 'Masuk dengan Google dulu.');
  if (body.op === 'read') {
    if (!access.me) return;
    const ids = list(body.ids, 50);
    if (!ids.length) return;
    await store.update(KEY, EMPTY, d => {
      const known = new Set(d.items.map(x => x.id));
      ids.filter(id => known.has(id)).forEach(id => { const r = d.reads[id] = d.reads[id] || {}; if (!r[access.me.id]) r[access.me.id] = at; });
    });
    return;
  }
  if (!access.rpm) throw new Fail(403, 'ROLE', 'Hanya RPM yang bisa membuat atau mengubah pengumuman.');
  if (body.op === 'save') {
    let fresh = null;
    await store.update(KEY, EMPTY, d => {
      const prev = body.id ? d.items.find(x => x.id === body.id) : null;
      if (body.id && !prev) throw new Fail(404, 'GONE', 'Pengumuman ini sudah dihapus. Muat ulang halaman.');
      const item = cleanItem(body, prev, email, at);
      if (prev) Object.assign(prev, item);
      else {
        if (d.items.length >= 300) d.items.splice(0, d.items.length - 299).forEach(x => delete d.reads[x.id]);
        d.items.push(item);
      }
      // Pengumuman yang diubah isinya dianggap baru lagi bila RPM memintanya; penulisnya selalu dihitung sudah membaca
      if (prev && body.resetReads) delete d.reads[prev.id];
      if (access.me && (!prev || body.resetReads)) d.reads[item.id] = { ...(d.reads[item.id] || {}), [access.me.id]: at };
      fresh = !prev || body.resetReads ? structuredClone(item) : null;
    });
    // Kabar ke HP anggota yang dituju; gagal kirim tidak membatalkan pengumuman
    if (fresh) await pushQuietly(store, announceJobs(fresh, core?.teamMembers || [], email));
    return;
  }
  if (body.op === 'remove') {
    await store.update(KEY, EMPTY, d => {
      d.items = d.items.filter(x => x.id !== body.id);
      delete d.reads[body.id];
    });
    return;
  }
  throw new Fail(400, 'INPUT', 'Permintaan tidak dikenal.');
}

async function pushQuietly(store, jobs) {
  try { await Promise.race([notify(store, jobs), new Promise(r => setTimeout(r, 8000))]); }
  catch (err) { console.error('Announce push error', err?.message); }
}

export async function handle(req, res, store) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method !== 'GET' && req.method !== 'POST') throw new Fail(405, 'METHOD', 'Method Not Allowed');
    const email = lower(readSessionEmail(req));
    if (email) renewSession(req, res, email);
    const body = req.method === 'POST' ? (typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}) : {};
    if (body.as && lower(body.as) !== email) throw new Fail(401, 'LOGIN', 'Masuk dengan Google dulu.');
    store = store || await createStore();
    const { data: core } = await store.read('v2/core.json');
    const access = accessFor(email, core);
    if (req.method === 'POST') await run(body, access, email, store, core);
    const d = (await store.read(KEY)).data || EMPTY;
    const myId = access.me?.id || '';
    return res.status(200).json({
      success: true, email, me: myId, rpm: access.rpm,
      items: access.rpm ? d.items : d.items.map(({ createdBy, ...x }) => x),
      myReads: myId ? d.items.filter(x => d.reads[x.id]?.[myId]).map(x => x.id) : [],
      reads: access.rpm ? d.reads : undefined
    });
  } catch (err) {
    if (err instanceof Fail) return res.status(err.status).json({ success: false, code: err.code, message: err.message });
    console.error('Announce error', err?.name, err?.message);
    return res.status(502).json({ success: false, code: 'SERVER', message: 'Pengumuman sedang tidak bisa dibuka. Coba lagi.' });
  }
}

// /api/push dan /api/points memakai fungsi ini juga (rewrite di vercel.json menambahkan ?svc=)
export default function handler(req, res) {
  const svc = req.query?.svc;
  if (svc === 'people') return peopleHandle(req, res);
  return svc === 'push' ? pushHandle(req, res) : svc === 'points' ? pointsHandle(req, res) : handle(req, res);
}
