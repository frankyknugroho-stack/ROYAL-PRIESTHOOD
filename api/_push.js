/**
 * Notifikasi push (Web Push, RFC 8291 + VAPID RFC 8292) tanpa pustaka tambahan.
 * Bukan endpoint: dipakai oleh /api/push, /api/announce, dan /api/sync.
 *
 * Kunci VAPID diturunkan dari R2_SECRET_ACCESS_KEY, jadi tidak perlu variabel baru di Vercel.
 * Bila VAPID_PRIVATE_KEY (base64url, 32 byte) diset, itu yang dipakai.
 * Mengganti salah satunya membuat semua langganan lama tidak berlaku; anggota cukup mengaktifkan lagi.
 *
 * Penyimpanan:
 *   v2/push/subs.json  { subs: { email: [{ endpoint, p256dh, auth, lang, ua, at }] } }
 *   v2/push/sent.json  { keys: { kunciKiriman: waktu } }  supaya satu kabar tidak terkirim dua kali
 */
import crypto from 'crypto';

export const SUBS_KEY = 'v2/push/subs.json';
export const SENT_KEY = 'v2/push/sent.json';
const APP_URL = 'https://royalpriesthood-phi.vercel.app';
// Hanya layanan push resmi browser; server tidak pernah mengirim ke alamat lain
const PUSH_HOSTS = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]*\.push\.apple\.com|[a-z0-9.-]*\.notify\.windows\.com|[a-z0-9.-]*\.push\.services\.mozilla\.com)$/i;

const b64u = buf => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => Buffer.from(String(s || '').replace(/-/g, '+').replace(/_/g, '/'), 'base64');
const lower = v => String(v || '').trim().toLowerCase();

// ---------- Kunci VAPID ----------
const P256_N = BigInt('0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551');
let vapidCache = null;
export function vapidKeys() {
  const fixed = (process.env.VAPID_PRIVATE_KEY || '').trim();
  const secret = (process.env.R2_SECRET_ACCESS_KEY || '').trim();
  const src = fixed || secret;
  if (!src) return null;
  if (vapidCache?.src === src) return vapidCache;
  let d = fixed ? unb64u(fixed) : null;
  for (let i = 0; !d || d.length !== 32 || BigInt('0x' + d.toString('hex')) >= P256_N || /^0+$/.test(d.toString('hex')); i++) {
    d = crypto.createHmac('sha256', secret || fixed).update(`rp-vapid-p256-v1:${i}`).digest();
  }
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.setPrivateKey(d);
  const pub = ecdh.getPublicKey();
  const key = crypto.createPrivateKey({ key: { kty: 'EC', crv: 'P-256', d: b64u(d), x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)) }, format: 'jwk' });
  vapidCache = { src, publicKey: b64u(pub), key };
  return vapidCache;
}

function vapidAuth(endpoint) {
  const v = vapidKeys();
  const aud = new URL(endpoint).origin;
  const head = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const claims = b64u(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: APP_URL }));
  const sig = crypto.sign('sha256', Buffer.from(`${head}.${claims}`), { key: v.key, dsaEncoding: 'ieee-p1363' });
  return `vapid t=${head}.${claims}.${b64u(sig)}, k=${v.publicKey}`;
}

// ---------- Enkripsi isi pesan (aes128gcm) ----------
const hkdf = (salt, ikm, info, len) => Buffer.from(crypto.hkdfSync('sha256', ikm, salt, info, len));
export function encryptPayload(p256dh, auth, text) {
  const uaPub = unb64u(p256dh), authSecret = unb64u(auth);
  const eph = crypto.createECDH('prime256v1');
  eph.generateKeys();
  const asPub = eph.getPublicKey();
  const shared = eph.computeSecret(uaPub);
  const ikm = hkdf(authSecret, shared, Buffer.concat([Buffer.from('WebPush: info\0'), uaPub, asPub]), 32);
  const salt = crypto.randomBytes(16);
  const cek = hkdf(salt, ikm, Buffer.from('Content-Encoding: aes128gcm\0'), 16);
  const nonce = hkdf(salt, ikm, Buffer.from('Content-Encoding: nonce\0'), 12);
  const c = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const body = Buffer.concat([c.update(Buffer.concat([Buffer.from(text, 'utf8'), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const head = Buffer.alloc(21);
  salt.copy(head, 0);
  head.writeUInt32BE(4096, 16);
  head.writeUInt8(65, 20);
  return Buffer.concat([head, asPub, body]);
}

export function validSubscription(sub) {
  const endpoint = String(sub?.endpoint || '');
  let url;
  try { url = new URL(endpoint); } catch { return null; }
  if (url.protocol !== 'https:' || !PUSH_HOSTS.test(url.hostname) || endpoint.length > 1000) return null;
  const p256dh = String(sub?.keys?.p256dh || sub?.p256dh || ''), auth = String(sub?.keys?.auth || sub?.auth || '');
  if (unb64u(p256dh).length !== 65 || unb64u(auth).length !== 16) return null;
  return { endpoint, p256dh, auth };
}

// Mengirim ke satu perangkat. 'gone' berarti langganannya sudah dicabut dan boleh dihapus.
async function sendOne(sub, message) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 6000);
  try {
    const r = await fetch(sub.endpoint, {
      method: 'POST', signal: ctl.signal,
      headers: { TTL: String(message.ttl || 86400), Urgency: 'normal', 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', Authorization: vapidAuth(sub.endpoint), ...(message.topic ? { Topic: message.topic } : {}) },
      body: encryptPayload(sub.p256dh, sub.auth, JSON.stringify(message.payload))
    });
    if (r.status === 404 || r.status === 410) return 'gone';
    return r.ok ? 'ok' : 'fail';
  } catch { return 'fail'; } finally { clearTimeout(timer); }
}

/**
 * Mengirim kabar ke beberapa anggota.
 * jobs: [{ email, key?, payload: (lang) => ({ title, body, url, tag }) }]
 * key (opsional) mencegah kiriman ganda untuk anggota dan kabar yang sama.
 */
export async function notify(store, jobs) {
  if (!vapidKeys() || !jobs.length) return { sent: 0, devices: 0 };
  const subs = (await store.read(SUBS_KEY)).data?.subs || {};
  let todo = jobs.map(j => ({ ...j, email: lower(j.email) })).filter(j => j.email && subs[j.email]?.length);
  if (!todo.length) return { sent: 0, devices: 0 };
  const keyed = todo.filter(j => j.key);
  if (keyed.length) {
    const fresh = new Set();
    await store.update(SENT_KEY, { keys: {} }, d => {
      const cut = Date.now() - 90 * 864e5, now = new Date().toISOString();
      for (const [k, at] of Object.entries(d.keys)) if (Date.parse(at) < cut) delete d.keys[k];
      for (const j of keyed) if (!d.keys[j.key]) { d.keys[j.key] = now; fresh.add(j.key); }
    });
    todo = todo.filter(j => !j.key || fresh.has(j.key));
  }
  const gone = new Set();
  let sent = 0, devices = 0;
  await Promise.all(todo.map(async j => {
    let ok = false;
    for (const s of subs[j.email]) {
      const p = j.payload(s.lang === 'en' ? 'en' : 'id');
      const r = await sendOne(s, { payload: { icon: '/assets/brand/rp-icon-192.png', ...p }, ttl: j.ttl, topic: j.topic });
      if (r === 'gone') gone.add(s.endpoint); else if (r === 'ok') { ok = true; devices++; }
    }
    if (ok) sent++;
  }));
  if (gone.size) {
    await store.update(SUBS_KEY, { subs: {} }, d => {
      for (const [e, list] of Object.entries(d.subs)) {
        d.subs[e] = list.filter(s => !gone.has(s.endpoint));
        if (!d.subs[e].length) delete d.subs[e];
      }
    });
  }
  return { sent, devices };
}

// ---------- Penyimpanan R2 untuk API yang belum punya store bersyarat (sync) ----------
export async function createR2Store() {
  const env = k => (process.env[k] || '').trim();
  const { S3Client, GetObjectCommand, PutObjectCommand } = await import('@aws-sdk/client-s3');
  const s3 = new S3Client({ region: 'auto', endpoint: `https://${env('R2_ACCOUNT_ID')}.r2.cloudflarestorage.com`, credentials: { accessKeyId: env('R2_ACCESS_KEY_ID'), secretAccessKey: env('R2_SECRET_ACCESS_KEY') } });
  const Bucket = env('R2_BUCKET_NAME') || 'rp-mdc-vault';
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
    throw Object.assign(new Error('Sedang sibuk. Coba lagi.'), { status: 503, code: 'BUSY' });
  }
  return { read, update };
}

// ---------- Isi kabar ----------
const DAYS = { id: ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'], en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] };
const MONTHS = { id: ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'], en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] };
export function dayLabel(iso, lang = 'id') {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  if (!m) return '';
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return `${DAYS[lang][d.getUTCDay()]}, ${+m[3]} ${MONTHS[lang][+m[2] - 1]}`;
}
export const jakartaToday = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
export const addDaysIso = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const clip = (s, n) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };

const isEventType = l => ['EVENT', 'ROYAL PRIESTHOOD GATHERING', 'ROYAL PRIESTHOOD FELLOWSHIP', 'WL MEETING', 'OTHER'].includes(l);
export const isEvent = s => !!s && (s.isService === undefined ? isEventType(s.weekLabel) : s.isService === false);
const namesOf = s => Object.values(s.assignments || {}).flat().map(n => lower(n)).filter(Boolean);
export function memberByName(members, name) {
  const n = lower(name);
  return n ? members.find(m => lower(m.nickname) === n || lower(m.fullName) === n) || null : null;
}

// Anggota yang baru diundang ke event mendatang: [{ schedule, member }]
export function newEventInvites(oldSchedules, newSchedules, members, today = jakartaToday()) {
  const before = new Map((oldSchedules || []).map(s => [s.id, new Set(isEvent(s) ? namesOf(s) : [])]));
  const out = [];
  for (const s of newSchedules || []) {
    if (!isEvent(s) || !s.date || s.date < today) continue;
    const had = before.get(s.id) || new Set();
    for (const n of new Set(namesOf(s))) {
      if (had.has(n)) continue;
      const m = memberByName(members, n);
      if (m?.email) out.push({ schedule: s, member: m });
    }
  }
  return out;
}

export function eventInviteJob({ schedule: s, member: m }) {
  const place = s.eventMode === 'online' && s.meetingLink ? 'Online' : (s.eventPlace || '');
  return {
    email: m.email, key: `ev:${s.id}:${m.id || lower(m.email)}`,
    payload: lang => ({
      title: (lang === 'en' ? '📩 Invitation: ' : '📩 Undangan: ') + clip(s.sessionName || s.weekLabel || 'Event', 80),
      body: [dayLabel(s.date, lang), clip(s.time, 30), clip(place, 60)].filter(Boolean).join(' • '),
      url: `/?open=schedule&date=${s.date}`, tag: `ev-${s.id}`
    })
  };
}

export function announceJobs(item, members, authorEmail) {
  const pos = item.audience?.positions || [], br = item.audience?.branches || [];
  return members.filter(m => m.email && lower(m.email) !== lower(authorEmail)
      && (!pos.length || (m.positions || []).some(p => pos.includes(p)))
      && (!br.length || (m.branches || []).some(b => br.includes(b))))
    .map(m => ({
      email: m.email, key: `an:${item.id}:${item.updatedAt}:${m.id || lower(m.email)}`,
      payload: lang => ({ title: `${item.important ? '❗ ' : '📢 '}${clip(item.title.replace(/[*_~]/g, ''), 90)}`, body: clip(item.body.replace(/[*_~]/g, ''), 160) || (lang === 'en' ? 'New announcement' : 'Pengumuman baru'), url: '/?open=announce', tag: `an-${item.id}` })
    }));
}

// Pengingat H-1: semua yang bertugas atau diundang besok, satu kabar per anggota
export function dutyJobs(schedules, members, date) {
  const per = new Map();
  for (const s of schedules || []) {
    if (s.date !== date) continue;
    for (const [pos, names] of Object.entries(s.assignments || {})) {
      for (const n of names || []) {
        const m = memberByName(members, n);
        if (!m?.email) continue;
        const rec = per.get(m.email) || { member: m, items: new Map() };
        const it = rec.items.get(s.id) || { s, pos: new Set() };
        if (!isEvent(s)) it.pos.add(pos);
        rec.items.set(s.id, it);
        per.set(m.email, rec);
      }
    }
  }
  return [...per.values()].map(({ member: m, items }) => {
    const list = [...items.values()].sort((a, b) => String(a.s.time || '').localeCompare(String(b.s.time || '')));
    return {
      email: m.email, key: `duty:${date}:${m.id || lower(m.email)}`, ttl: 43200,
      payload: lang => ({
        title: lang === 'en' ? `⏰ Tomorrow, ${dayLabel(date, 'en')}` : `⏰ Besok, ${dayLabel(date, 'id')}`,
        body: list.map(({ s, pos }) => isEvent(s)
          ? `${lang === 'en' ? 'Invitation' : 'Undangan'}: ${clip(s.sessionName, 60)}${s.time ? ` (${clip(s.time, 20)})` : ''}`
          : `${clip(s.sessionName || s.weekLabel || (lang === 'en' ? 'Service' : 'Ibadah'), 70)}${pos.size ? ` • ${[...pos].join(', ')}` : ''}`).join('\n'),
        url: '/?open=weekly', tag: `duty-${date}`
      })
    };
  });
}
