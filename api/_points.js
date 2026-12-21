/**
 * Poin keaktifan: setiap hari membuka aplikasi (dengan akun Google yang terverifikasi) = 1 poin.
 * Dipanggil lewat /api/points (rewrite ke /api/announce?svc=points).
 *
 * - POST { op: 'checkin' }  → catat hari ini (zona Asia/Jakarta) untuk akun di sesi; sekali per hari
 * - GET                     → statistik saya + peringkat (bulan ini & sepanjang waktu), tanpa email
 *
 * Penyimpanan: v2/points/checkins.json { days: { [email]: ['YYYY-MM-DD', ...] } }
 */
import { readSessionEmail, renewSession } from './_session.js';
import { createR2Store, jakartaToday, addDaysIso } from './_push.js';

export const POINTS_KEY = 'v2/points/checkins.json';
const lower = s => String(s || '').trim().toLowerCase();
class Fail extends Error { constructor(status, code, message) { super(message); Object.assign(this, { status, code }); } }

export function streakOf(days, today) {
  const set = new Set(days);
  let d = set.has(today) ? today : addDaysIso(today, -1), n = 0;
  while (set.has(d)) { n++; d = addDaysIso(d, -1); }
  return n;
}

export function statsOf(days, today) {
  const month = today.slice(0, 7);
  return {
    points: days.length,
    month: days.filter(d => d.startsWith(month)).length,
    streak: streakOf(days, today),
    best: bestStreak(days),
    checkedToday: days.includes(today)
  };
}

function bestStreak(days) {
  const sorted = [...new Set(days)].sort();
  let best = 0, run = 0, prev = '';
  for (const d of sorted) { run = prev && addDaysIso(prev, 1) === d ? run + 1 : 1; best = Math.max(best, run); prev = d; }
  return best;
}

export function leaderboard(allDays, members, today) {
  const byEmail = new Map((members || []).filter(m => m.email).map(m => [lower(m.email), m]));
  return Object.entries(allDays || {})
    .map(([email, days]) => ({ m: byEmail.get(email), s: statsOf(days, today) }))
    .filter(x => x.m && x.s.points > 0)
    .map(({ m, s }) => ({ id: m.id, name: m.nickname || m.fullName || 'Anggota', points: s.points, month: s.month, streak: s.streak }));
}

export async function handle(req, res, store) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method !== 'GET' && req.method !== 'POST') throw new Fail(405, 'METHOD', 'Method Not Allowed');
    store = store || await createR2Store();
    const email = lower(readSessionEmail(req));
    if (!email) throw new Fail(401, 'LOGIN', 'Masuk dengan Google dulu.');
    renewSession(req, res, email);
    const { data: core } = await store.read('v2/core.json');
    const members = core?.teamMembers || [];
    if (!members.some(m => lower(m.email) === email)) throw new Fail(403, 'MEMBER', 'Akun ini belum ada di RP TEAM.');
    const today = jakartaToday();

    let all;
    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
      if (body.op !== 'checkin') throw new Fail(400, 'INPUT', 'Aksi tidak dikenal.');
      all = (await store.update(POINTS_KEY, { days: {} }, d => {
        const list = d.days[email] || (d.days[email] = []);
        if (!list.includes(today)) list.push(today);
      })).days;
    } else {
      all = (await store.read(POINTS_KEY)).data?.days || {};
    }

    const mine = all[email] || [];
    const since = addDaysIso(today, -41);
    const board = leaderboard(all, members, today);
    const me = members.find(m => lower(m.email) === email);
    return res.status(200).json({
      success: true, today,
      me: { id: me?.id, ...statsOf(mine, today), recent: mine.filter(d => d >= since).sort() },
      board: {
        all: [...board].sort((a, b) => b.points - a.points || b.streak - a.streak || a.name.localeCompare(b.name)).slice(0, 50),
        month: board.filter(x => x.month).sort((a, b) => b.month - a.month || b.streak - a.streak || a.name.localeCompare(b.name)).slice(0, 50)
      }
    });
  } catch (err) {
    if (err instanceof Fail) return res.status(err.status).json({ success: false, code: err.code, message: err.message });
    if (err?.code === 'BUSY') return res.status(503).json({ success: false, code: 'BUSY', message: err.message });
    console.error('points error', err?.message);
    return res.status(502).json({ success: false, code: 'SERVER', message: 'Poin sedang tidak bisa dimuat.' });
  }
}
