/**
 * Vercel Serverless Function: /api/absensi
 * Kehadiran ibadah dan Contact. Disimpan terpisah dari /api/sync:
 *   - v2/absensi/contacts.json  { contacts: [], memberContacts: { [idAnggota]: idContact } }
 *   - v2/absensi/profiles.json  { profiles: { [idAnggota]: { address, emergencyName, emergencyPhone, noContact } } }, hanya untuk pemiliknya dan RPM
 *   - v2/absensi/YYYY-MM.json   { entries: { [idAnggota]: { ibadah: { [tanggal]: {slots, note} }, contact: { [tanggal]: {...} } } } }
 * Tiap permintaan mengubah satu isian saja dan ditulis bersyarat (ETag), jadi isian bersamaan tidak saling menimpa.
 * Wajib sesi yang diverifikasi Google. Mengisi hanya untuk diri sendiri; ketua tim membaca timnya, RPM membaca semua.
 */
import crypto from 'crypto';
import { readSessionEmail, renewSession } from './_session.js';

const SUPER_ADMIN_EMAIL = 'franky.k.nugroho@gmail.com';
const CONTACTS_KEY = 'v2/absensi/contacts.json';
const PROFILES_KEY = 'v2/absensi/profiles.json';
const phoneText = (v, msg) => {
  const t = text(v, 20);
  if (t && !/^\+?[\d\s-]{8,20}$/.test(t)) throw new Fail(400, 'INPUT', msg);
  return t;
};
const monthKeyPath = mk => `v2/absensi/${mk}.json`;
const DAYS = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
// Sama dengan PF_TEAMS di assets/performance.js
const TEAM_POS = {
  wl: ['Worship Leader'], md: ['Music Director'], singers: ['Singers'],
  music: ['Keyboardist', 'Guitarist', 'Bassist', 'Drummer', 'Saxophonist'],
  mm: ['Multimedia'], sound: ['Sound System'], eo: ['Event Organizer']
};

class Fail extends Error { constructor(status, code, message) { super(message); Object.assign(this, { status, code }); } }
const text = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const lower = v => String(v || '').trim().toLowerCase();
const contactSlug = name => lower(name).replace(/^contact\s+/, '').replace(/[^\p{L}\p{N}]/gu, '');
const todayJakarta = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);

function checkDate(v) {
  const d = String(v || '');
  const t = new Date(`${d}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || isNaN(t) || t.toISOString().slice(0, 10) !== d) throw new Fail(400, 'DATE', 'Tanggal tidak valid.');
  if (d > todayJakarta()) throw new Fail(400, 'DATE', 'Kehadiran baru bisa diisi mulai hari ibadahnya.');
  return d;
}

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
      const result = change(data);
      try {
        await s3.send(new PutObjectCommand({ Bucket, Key, Body: JSON.stringify(data), ContentType: 'application/json', ...(cur.etag ? { IfMatch: cur.etag } : { IfNoneMatch: '*' }) }));
        return { data, result };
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
  const me = members.find(m => lower(m.email) === email) || null;
  const rpm = email === SUPER_ADMIN_EMAIL || me?.role === 'RPM' || (core?.rpmEmails || []).some(e => lower(e) === email);
  if (!me && !rpm) throw new Fail(403, 'MEMBER', 'Akun ini belum ada di RP TEAM. Minta RPM menambahkan email Anda.');
  const leadPos = (me?.leads || []).flatMap(id => TEAM_POS[id] || (String(id).startsWith('pos:') ? [String(id).slice(4)] : []));
  const can = m => rpm || m.id === me?.id || (m.positions || []).some(p => leadPos.includes(p));
  return { me, rpm, ids: new Set(members.filter(can).map(m => m.id)) };
}

// Contact yang sudah digabung menunjuk ke Contact penggantinya
function resolveContact(store, id) {
  let c = store.contacts.find(x => x.id === id);
  for (let i = 0; c?.mergedInto && i < 20; i++) c = store.contacts.find(x => x.id === c.mergedInto);
  return c && !c.removed && !c.mergedInto ? c : null;
}

function cleanSlots(list) {
  if (!Array.isArray(list) || list.length > 12) throw new Fail(400, 'INPUT', 'Pilihan ibadah tidak valid.');
  const seen = new Map();
  list.forEach(s => {
    const slot = { b: text(s?.b, 40), t: text(s?.t, 12), m: s?.m === 'tugas' ? 'tugas' : 'ibadah' };
    if (!slot.b) throw new Fail(400, 'INPUT', 'Pilihan ibadah tidak valid.');
    if (slot.b === 'lain') { slot.p = text(s.p, 80); if (!slot.p) throw new Fail(400, 'INPUT', 'Tulis tempat ibadahnya.'); }
    seen.set(`${slot.b}|${slot.t}|${slot.p || ''}`, slot);
  });
  return [...seen.values()];
}

const EMPTY_CONTACTS = { contacts: [], memberContacts: {} };

async function run(body, access, email, store) {
  const { op } = body;
  const at = new Date().toISOString();
  // Profil (Contact, alamat) boleh dibantu RPM; absensi hanya oleh orangnya sendiri
  const target = rpmToo => {
    if (rpmToo && access.rpm && body.memberId && access.ids.has(body.memberId)) return body.memberId;
    if (!access.me) throw new Fail(403, 'MEMBER', 'Akun ini belum ada di RP TEAM. Minta RPM menambahkan email Anda.');
    if (body.memberId && body.memberId !== access.me.id) throw new Fail(403, 'ROLE', 'Absensi hanya bisa diisi untuk diri sendiri.');
    return access.me.id;
  };

  // Satu tanggal sekaligus. slots / contact: null mengosongkan isian, tidak dikirim berarti tidak diubah
  if (op === 'hari') {
    const id = target(), date = checkDate(body.date), next = {};
    if (body.slots !== undefined) next.ibadah = body.slots && { slots: cleanSlots(body.slots), by: email, at };
    if (body.contact === null) next.contact = null;
    else if (body.contact !== undefined) {
      const { status, note } = body.contact;
      if (!['hadir', 'absen'].includes(status)) throw new Fail(400, 'INPUT', 'Pilih hadir atau tidak hadir.');
      const { data } = await store.read(CONTACTS_KEY);
      const c = data && resolveContact(data, data.memberContacts?.[id]);
      if (!c) throw new Fail(400, 'CONTACT', 'Pilih Contact-nya dulu.');
      next.contact = { c: c.id, status, note: text(note, 200), by: email, at };
    }
    if (!Object.keys(next).length) throw new Fail(400, 'INPUT', 'Belum ada yang diisi.');
    const mk = date.slice(0, 7);
    await store.update(monthKeyPath(mk), { monthKey: mk, entries: {} }, d => {
      const e = d.entries[id] = d.entries[id] || {};
      Object.entries(next).forEach(([kind, rec]) => {
        const box = e[kind] = e[kind] || {};
        if (rec) box[date] = rec; else delete box[date];
      });
    });
    return;
  }

  if (op === 'profil') {
    const id = target(true), phone = phoneText(body.emergencyPhone, 'Nomor kontak terdekat tidak valid.');
    if (body.newContact) await run({ ...body.newContact, op: 'saveContact', id: '', join: true, memberId: id }, access, email, store);
    else if (body.contactId) await run({ op: 'joinContact', contactId: body.contactId, leaderPhone: body.leaderPhone, memberId: id }, access, email, store);
    else if (body.noContact) await store.update(CONTACTS_KEY, EMPTY_CONTACTS, d => { delete d.memberContacts[id]; });
    await store.update(PROFILES_KEY, { profiles: {} }, d => {
      d.profiles[id] = { address: text(body.address, 250), emergencyName: text(body.emergencyName, 80), emergencyPhone: phone, noContact: !!body.noContact, by: email, at };
    });
    return;
  }

  if (op === 'joinContact') {
    const id = target(true), leaderPhone = phoneText(body.leaderPhone, 'Nomor ketua Contact tidak valid.');
    await store.update(CONTACTS_KEY, EMPTY_CONTACTS, d => {
      const c = resolveContact(d, String(body.contactId || ''));
      if (!c) throw new Fail(404, 'CONTACT', 'Contact tidak ditemukan. Muat ulang halaman.');
      d.memberContacts[id] = c.id;
      // Anggota boleh melengkapi nomor yang masih kosong; menggantinya lewat saveContact
      if (leaderPhone && !c.leaderPhone) Object.assign(c, { leaderPhone, updatedAt: at });
    });
    return;
  }

  if (op === 'saveContact') {
    const c = { name: text(body.name, 60), leader: text(body.leader, 60), location: text(body.location, 160), day: DAYS.includes(body.day) ? body.day : '', time: /^\d{2}:\d{2}$/.test(body.time || '') ? body.time : '' };
    if (body.leaderPhone !== undefined) c.leaderPhone = phoneText(body.leaderPhone, 'Nomor ketua Contact tidak valid.');
    if (!contactSlug(c.name) || !c.leader || !c.location || !c.day) throw new Fail(400, 'INPUT', 'Isi nama, ketua, lokasi, dan hari Contact.');
    const joinId = body.join ? target(true) : '';
    await store.update(CONTACTS_KEY, EMPTY_CONTACTS, d => {
      const same = d.contacts.find(x => !x.removed && !x.mergedInto && x.id !== body.id && contactSlug(x.name) === contactSlug(c.name));
      if (same) throw new Fail(409, 'DUPLICATE', `Contact "${same.name}" (ketua ${same.leader}) sudah ada di daftar. Pilih dari daftar, atau bedakan namanya.`);
      let cur = body.id ? d.contacts.find(x => x.id === body.id && !x.removed && !x.mergedInto) : null;
      if (body.id && !cur) throw new Fail(404, 'CONTACT', 'Contact tidak ditemukan. Muat ulang halaman.');
      if (cur && !access.rpm && cur.createdBy !== email) throw new Fail(403, 'ROLE', 'Contact ini hanya bisa diubah oleh RPM atau orang yang menambahkannya.');
      if (!cur) {
        if (d.contacts.length >= 500) throw new Fail(400, 'LIMIT', 'Daftar Contact sudah penuh.');
        cur = { id: `c-${crypto.randomBytes(6).toString('hex')}`, createdBy: email, createdAt: at };
        d.contacts.push(cur);
      }
      Object.assign(cur, c, { updatedAt: at });
      if (joinId) d.memberContacts[joinId] = cur.id;
    });
    return;
  }

  if (op === 'removeContact') {
    if (!access.rpm) throw new Fail(403, 'ROLE', 'Hanya RPM yang bisa merapikan daftar Contact.');
    await store.update(CONTACTS_KEY, EMPTY_CONTACTS, d => {
      const c = d.contacts.find(x => x.id === body.id && !x.removed && !x.mergedInto);
      if (!c) throw new Fail(404, 'CONTACT', 'Contact tidak ditemukan. Muat ulang halaman.');
      const into = body.into ? resolveContact(d, body.into) : null;
      if (body.into && (!into || into.id === c.id)) throw new Fail(400, 'INPUT', 'Pilih Contact tujuan.');
      const users = Object.keys(d.memberContacts).filter(k => d.memberContacts[k] === c.id);
      if (users.length && !into) throw new Fail(400, 'INUSE', 'Contact ini masih punya anggota. Gabungkan ke Contact lain.');
      users.forEach(k => { d.memberContacts[k] = into.id; });
      if (into) c.mergedInto = into.id; else c.removed = true;
    });
    return;
  }
  throw new Fail(400, 'INPUT', 'Permintaan tidak dikenal.');
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method !== 'GET' && req.method !== 'POST') throw new Fail(405, 'METHOD', 'Method Not Allowed');
    const email = lower(readSessionEmail(req));
    if (!email) throw new Fail(401, 'LOGIN', 'Masuk dengan Google dulu untuk membuka absensi.');
    renewSession(req, res, email);
    const body = req.method === 'POST' ? (typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}) : {};
    if (body.as && lower(body.as) !== email) throw new Fail(401, 'LOGIN', 'Masuk dengan Google dulu untuk membuka absensi.');
    const month = String((req.method === 'GET' ? req.query?.month : body.month) || '');
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Fail(400, 'INPUT', 'Bulan tidak valid.');
    const store = await createStore();
    const { data: core } = await store.read('v2/core.json');
    if (!core) throw new Fail(503, 'CORE', 'Data RP TEAM belum tersedia.');
    const access = accessFor(email, core);
    if (req.method === 'POST') await run(body, access, email, store);

    const [c, m, p] = await Promise.all([store.read(CONTACTS_KEY), store.read(monthKeyPath(month)), store.read(PROFILES_KEY)]);
    const contacts = c.data || EMPTY_CONTACTS;
    return res.status(200).json({
      success: true, email, month, me: access.me?.id || '',
      contacts: contacts.contacts.map(({ createdBy, createdAt, updatedAt, ...x }) => ({ ...x, mine: createdBy === email })),
      memberContacts: contacts.memberContacts,
      profiles: Object.fromEntries(Object.entries(p.data?.profiles || {}).filter(([id]) => access.rpm || id === access.me?.id)),
      entries: Object.fromEntries(Object.entries(m.data?.entries || {}).filter(([id]) => access.ids.has(id)))
    });
  } catch (err) {
    if (err instanceof Fail) return res.status(err.status).json({ success: false, code: err.code, message: err.message });
    console.error('Absensi error', err?.name, err?.message);
    return res.status(502).json({ success: false, code: 'SERVER', message: 'Absensi sedang tidak bisa dibuka. Coba lagi.' });
  }
}
