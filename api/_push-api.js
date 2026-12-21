/**
 * /api/push (diarahkan ke fungsi /api/announce lewat vercel.json, karena paket Vercel membatasi jumlah fungsi)
 * - GET                      → kunci publik VAPID dan apakah perangkat ini (?endpoint=) sudah terdaftar
 * - GET ?cron=duty           → Vercel Cron 18.00 WIB: pengingat tugas dan undangan untuk besok
 * - POST { op: 'subscribe', as, sub, lang }   → daftarkan perangkat ini untuk akun yang masuk
 * - POST { op: 'unsubscribe', as, endpoint }
 * - POST { op: 'test', as }                    → kirim kabar uji ke perangkat milik sendiri
 * Menulis wajib sesi Google yang diverifikasi (cookie rp_session), sama seperti /api/absensi.
 */
import { readSessionEmail, renewSession } from './_session.js';
import { runDailyBackup } from './_backup.js';
import { SUBS_KEY, vapidKeys, validSubscription, notify, createR2Store, dutyJobs, jakartaToday, addDaysIso } from './_push.js';

class Fail extends Error { constructor(status, code, message) { super(message); Object.assign(this, { status, code }); } }
const lower = v => String(v || '').trim().toLowerCase();
const EMPTY = { subs: {} };

async function runCron(req, store) {
  const secret = (process.env.CRON_SECRET || '').trim();
  if (secret && req.headers?.authorization !== `Bearer ${secret}`) throw new Fail(401, 'AUTH', 'Unauthorized');
  const date = addDaysIso(jakartaToday(), 1);
  const [{ data: core }, { data: svc }] = await Promise.all([store.read('v2/core.json'), store.read(`v2/services/${date.slice(0, 7)}.json`)]);
  const jobs = dutyJobs(svc?.schedules || [], core?.teamMembers || [], date);
  // Cadangan lengkap harian ikut cron ini; gagalnya salah satu tidak menghentikan yang lain
  const [push, backup] = await Promise.allSettled([notify(store, jobs), runDailyBackup()]);
  if (backup.status === 'rejected') console.error('Daily backup error', backup.reason?.message);
  if (push.status === 'rejected') throw push.reason;
  return { date, people: jobs.length, ...push.value, backup: backup.status === 'fulfilled' ? backup.value : { error: true } };
}

export async function handle(req, res, store) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method !== 'GET' && req.method !== 'POST') throw new Fail(405, 'METHOD', 'Method Not Allowed');
    const v = vapidKeys();
    if (!v) throw new Fail(503, 'CONFIG', 'Notifikasi belum siap di server.');
    store = store || await createR2Store();
    const q = req.query || Object.fromEntries(new URL(req.url, 'http://x').searchParams);
    if (req.method === 'GET' && q.cron === 'duty') return res.status(200).json({ success: true, ...(await runCron(req, store)) });

    const email = lower(readSessionEmail(req));
    if (email) renewSession(req, res, email);
    if (req.method === 'GET') {
      const mine = email ? (await store.read(SUBS_KEY)).data?.subs?.[email] || [] : [];
      return res.status(200).json({ success: true, publicKey: v.publicKey, email, devices: mine.length, subscribed: !!q.endpoint && mine.some(s => s.endpoint === q.endpoint) });
    }

    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    if (!email || (body.as && lower(body.as) !== email)) throw new Fail(401, 'LOGIN', 'Masuk dengan Google dulu.');
    const { data: core } = await store.read('v2/core.json');
    if (!(core?.teamMembers || []).some(m => lower(m.email) === email)) throw new Fail(403, 'MEMBER', 'Akun ini belum ada di RP TEAM. Minta RPM menambahkan email Anda.');

    if (body.op === 'subscribe') {
      const sub = validSubscription(body.sub);
      if (!sub) throw new Fail(400, 'INPUT', 'Perangkat ini tidak bisa menerima notifikasi.');
      const rec = { ...sub, lang: body.lang === 'en' ? 'en' : 'id', ua: String(body.ua || '').slice(0, 40), at: new Date().toISOString() };
      await store.update(SUBS_KEY, EMPTY, d => {
        // Satu perangkat hanya untuk satu akun: akun yang terakhir masuk di perangkat itu
        for (const [e, list] of Object.entries(d.subs)) {
          d.subs[e] = list.filter(s => s.endpoint !== sub.endpoint);
          if (!d.subs[e].length) delete d.subs[e];
        }
        d.subs[email] = [...(d.subs[email] || []), rec].slice(-8);
      });
    } else if (body.op === 'unsubscribe') {
      const endpoint = String(body.endpoint || '');
      await store.update(SUBS_KEY, EMPTY, d => {
        if (!d.subs[email]) return;
        d.subs[email] = d.subs[email].filter(s => s.endpoint !== endpoint);
        if (!d.subs[email].length) delete d.subs[email];
      });
    } else if (body.op === 'test') {
      const r = await notify(store, [{ email, payload: lang => lang === 'en'
        ? { title: '🔔 Notifications are on', body: 'You will be notified about announcements, event invitations, and your duties the day before.', url: '/?open=weekly', tag: 'rp-test' }
        : { title: '🔔 Notifikasi aktif', body: 'Anda akan dikabari soal pengumuman, undangan event, dan tugas sehari sebelumnya.', url: '/?open=weekly', tag: 'rp-test' } }]);
      if (!r.devices) throw new Fail(502, 'SEND', 'Notifikasi uji belum terkirim. Coba matikan lalu aktifkan lagi.');
    } else throw new Fail(400, 'INPUT', 'Permintaan tidak dikenal.');

    const mine = (await store.read(SUBS_KEY)).data?.subs?.[email] || [];
    return res.status(200).json({ success: true, publicKey: v.publicKey, email, devices: mine.length, subscribed: body.op === 'subscribe' || (body.op === 'test' && mine.length > 0) });
  } catch (err) {
    if (err instanceof Fail) return res.status(err.status).json({ success: false, code: err.code, message: err.message });
    if (err?.code === 'BUSY') return res.status(503).json({ success: false, code: 'BUSY', message: err.message });
    console.error('Push error', err?.name, err?.message);
    return res.status(502).json({ success: false, code: 'SERVER', message: 'Notifikasi sedang tidak bisa diatur. Coba lagi.' });
  }
}

