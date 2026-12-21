/**
 * Poin keaktifan: setiap hari membuka aplikasi (dengan akun Google yang terverifikasi) = 1 poin.
 * Dipanggil lewat /api/points (rewrite ke /api/announce?svc=points).
 *
 * - POST { op: 'checkin' }  → catat hari ini (zona Asia/Jakarta) untuk akun di sesi; sekali per hari
 * - GET                     → statistik saya + peringkat (bulan ini & sepanjang waktu), tanpa email
 *
 * - POST { op: 'read', schId }               → catat materi edifikasi yang dibuka (tantangan bulanan)
 * - POST { op: 'kudos', items: [{to, schId}], msg } → apresiasi untuk satu atau banyak anggota yang bertugas
 * - GET ?view=badges                         → badge bulan ini (sementara), riwayat per bulan, kumulatif, pencapaian
 * - GET ?view=kudos                          → kudos yang saya terima & kirim
 * - POST { op: 'wish', to, msg }            → ucapan ulang tahun (7 hari sebelum s.d. 3 hari sesudah). Yang dikirim lebih awal
 *                                              baru terlihat & dinotifikasikan pada hari H (lihat sendScheduledWishes)
 * - GET ?view=wishes                         → ucapan yang saya terima & kirim, jumlah ucapan per anggota
 * - POST { op: 'note', to, msg }            → catatan/pesan untuk rekan (papan profil), kapan saja
 * - POST { op: 'board-del', id }            → hapus ucapan/catatan (pengirim, penerima, atau RPM/SC)
 * - GET ?view=profile&id=<memberId>         → papan profil yang terlihat semua anggota: ucapan ulang tahun (sejak hari H),
 *                                              catatan, dan kudos yang diterima
 *
 * Penyimpanan: v2/points/checkins.json { days: { [email]: ['YYYY-MM-DD', ...] }, reads: { [email]: { 'YYYY-MM': [schId] } } }
 * Poin = hari aktif + bonus tantangan bulanan yang selesai (lihat _badges.js).
 */
import { readSessionEmail, renewSession } from './_session.js';
import { createR2Store, jakartaToday, addDaysIso, notify } from './_push.js';
import { KUDOS_KEY, BADGES_KEY, scoreMonth, challengeProgress, bonusOf, monthsToFinalize, cumulativeOf, catalog, MILESTONES, CHALLENGES, memberIndex, monthOf, prevMonth, isGroupAccount } from './_badges.js';

export const POINTS_KEY = 'v2/points/checkins.json';
export const WISHES_KEY = 'v2/points/wishes.json';
export const NOTES_KEY = 'v2/points/notes.json';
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

export function leaderboard(allDays, members, today, bonus = () => ({ total: 0, month: 0 })) {
  const byEmail = new Map((members || []).filter(m => m.email).map(m => [lower(m.email), m]));
  return Object.entries(allDays || {})
    .map(([email, days]) => ({ m: byEmail.get(email), s: statsOf(days, today), b: bonus(email) }))
    .filter(x => x.m && x.s.points > 0)
    .map(({ m, s, b }) => ({ id: m.id, name: m.nickname || m.fullName || 'Anggota', points: s.points + b.total, month: s.month + b.month, streak: s.streak }));
}

const svcKey = mk => `v2/services/${mk}.json`;
let badgeMemo = null; // { mk, at, winners } bulan berjalan, 3 menit per instance

async function badgesView(store, ctx, today) {
  const mk = monthOf(today);
  let cache = (await store.read(BADGES_KEY)).data || { months: {} };
  const todo = monthsToFinalize(cache, mk);
  if (todo.length) {
    const frozen = {};
    for (const m of todo) {
      const [services, nextServices] = await Promise.all([store.read(svcKey(m)), store.read(svcKey(prevMonth(m, -1)))]);
      frozen[m] = { at: new Date().toISOString(), winners: scoreMonth(m, { ...ctx, services: services.data, nextServices: nextServices.data, today: addDaysIso(`${prevMonth(m, -1)}-01`, -1) }) };
    }
    cache = await store.update(BADGES_KEY, { months: {} }, d => { d.months = d.months || {}; Object.entries(frozen).forEach(([m, v]) => { if (!d.months[m]) d.months[m] = v; }); });
  }
  if (!badgeMemo || badgeMemo.mk !== mk || Date.now() - badgeMemo.at > 180000) {
    const [services, nextServices] = await Promise.all([store.read(svcKey(mk)), store.read(svcKey(prevMonth(mk, -1)))]);
    badgeMemo = { mk, at: Date.now(), winners: scoreMonth(mk, { ...ctx, services: services.data, nextServices: nextServices.data, today }) };
  }
  const idx = memberIndex(ctx.members);
  const milestones = {};
  Object.entries(ctx.checkins?.days || {}).forEach(([email, days]) => {
    const m = idx.email(email);
    if (!m) return;
    const s = { best: statsOf(days, today).best, challenges: bonusOf(email, ctx, mk).done };
    const got = MILESTONES.filter(x => x.need(s)).map(x => x.id);
    if (got.length) milestones[m.id] = got;
  });
  return { month: mk, current: badgeMemo.winners, history: cache.months || {}, cumulative: cumulativeOf(cache.months), milestones, catalog: catalog() };
}

// Tanggal ulang tahun terdekat dalam jendela ucapan (3 hari lalu s.d. 7 hari lagi), atau '' bila di luar jendela
export function birthdayInWindow(birthday, today) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(birthday || ''))) return '';
  for (let i = -3; i <= 7; i++) { const d = addDaysIso(today, i); if (d.slice(5) === birthday.slice(5)) return d; }
  return '';
}
function wishesView(wishes, members, me, today) {
  const name = new Map(members.map(m => [m.id, m.nickname || m.fullName || 'Anggota']));
  const since = addDaysIso(today, -14), items = (wishes?.items || []).filter(w => (w.bday || w.at.slice(0, 10)) >= since);
  const counts = {};
  items.forEach(w => { counts[w.to] = (counts[w.to] || 0) + 1; });
  // Ucapan yang dikirim lebih awal baru terlihat oleh penerimanya pada hari ulang tahunnya
  const visible = w => w.to !== me.id || !w.bday || w.bday <= today;
  const view = w => ({ id: w.id, from: w.from, fromName: name.get(w.from) || 'Anggota', to: w.to, toName: name.get(w.to) || 'Anggota', msg: w.msg, at: w.at });
  return { received: items.filter(w => w.to === me.id && visible(w)).reverse().map(view), sent: items.filter(w => w.from === me.id).map(view), counts };
}
async function saveWish(store, members, me, body, today) {
  const to = members.find(m => m.id === String(body.to || ''));
  if (!to || to.id === me.id || isGroupAccount(to)) throw new Fail(400, 'INPUT', 'Pilih rekan yang berulang tahun.');
  const bday = birthdayInWindow(to.birthday, today);
  if (!bday) throw new Fail(400, 'BIRTHDAY', 'Ucapan bisa dikirim mulai 7 hari sebelum sampai 3 hari sesudah ulang tahun.');
  const msg = String(body.msg || '').replace(/[ \t]+/g, ' ').trim().slice(0, 300);
  if (!msg) throw new Fail(400, 'INPUT', 'Tulis ucapannya dulu.');
  const year = bday.slice(0, 4);
  const item = { id: 'wh-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), from: me.id, to: to.id, year, bday, msg, at: new Date().toISOString() };
  const data = await store.update(WISHES_KEY, { items: [] }, d => {
    d.items = d.items || [];
    if (d.items.some(w => w.from === me.id && w.to === to.id && w.year === year)) throw new Fail(409, 'DUPLICATE', 'Anda sudah mengirim ucapan untuk rekan ini.');
    d.items.push(item);
    if (d.items.length > 5000) d.items = d.items.slice(-5000);
  });
  if (bday > today) return data; // notifikasi dikirim pada hari H oleh cron pagi
  const from = me.nickname || me.fullName || 'Rekan RP';
  const job = { email: to.email, key: `wish:${item.id}`, ttl: 86400, payload: lang => lang === 'en'
    ? { title: `🎂 Birthday wishes from ${from}`, body: msg.slice(0, 140), url: '/?open=weekly', tag: 'rp-wish' }
    : { title: `🎂 Ucapan ulang tahun dari ${from}`, body: msg.slice(0, 140), url: '/?open=weekly', tag: 'rp-wish' } };
  try { await Promise.race([notify(store, [job]), new Promise(r => setTimeout(r, 6000))]); } catch (err) { console.error('wish push', err?.message); }
  return data;
}

// Cron pagi (/api/reminders): kabari yang berulang tahun hari ini tentang ucapan yang dikirim lebih awal
export async function sendScheduledWishes(store, today) {
  const { data } = await store.read(WISHES_KEY);
  const due = (data?.items || []).filter(w => w.bday === today && w.at.slice(0, 10) < today);
  if (!due.length) return { people: 0 };
  const members = (await store.read('v2/core.json')).data?.teamMembers || [];
  const byTo = new Map();
  due.forEach(w => byTo.set(w.to, (byTo.get(w.to) || 0) + 1));
  const jobs = [...byTo].map(([id, n]) => ({ m: members.find(x => x.id === id), n })).filter(x => x.m?.email).map(({ m, n }) => ({
    email: m.email, key: `wishday:${m.id}:${today}`, ttl: 43200, payload: lang => lang === 'en'
      ? { title: '🎂 Happy birthday!', body: `${n} birthday wish${n > 1 ? 'es are' : ' is'} waiting for you on RP HUB.`, url: '/?open=weekly', tag: 'rp-wish' }
      : { title: '🎂 Selamat ulang tahun!', body: `${n} ucapan ulang tahun menunggu Anda di RP HUB.`, url: '/?open=weekly', tag: 'rp-wish' } }));
  return { people: jobs.length, ...(await notify(store, jobs)) };
}

// ----- Papan profil: ucapan ulang tahun, catatan, dan kudos yang terlihat semua anggota -----
const isManager = m => !!m && (m.role === 'RPM' || m.role === 'SERVICE_COORD' || (m.positions || []).includes('Service Coordinator'));
function profileView({ members, wishes, notes, kudos }, id, me, today) {
  const target = members.find(m => m.id === id);
  if (!target || isGroupAccount(target)) throw new Fail(404, 'MEMBER', 'Anggota tidak ditemukan.');
  const name = new Map(members.map(m => [m.id, m.nickname || m.fullName || 'Anggota']));
  const mod = me.id === id || isManager(me);
  const row = (x, kind) => ({ id: x.id, kind, from: x.from, fromName: name.get(x.from) || 'Anggota', msg: x.msg || '', at: x.at,
    ...(kind === 'wish' ? { year: x.year, bday: x.bday } : {}), ...(kind === 'kudos' ? { schId: x.schId } : {}),
    ...(kind !== 'kudos' ? { canDelete: mod || x.from === me.id } : {}) });
  // Ucapan yang dikirim lebih awal tetap tersembunyi sampai hari H, kecuali bagi pengirimnya
  const w = (wishes?.items || []).filter(x => x.to === id && (!x.bday || x.bday <= today || x.from === me.id))
    .map(x => ({ ...row(x, 'wish'), scheduled: !!x.bday && x.bday > today }));
  const n = (notes?.items || []).filter(x => x.to === id).map(x => row(x, 'note'));
  const k = (kudos?.items || []).filter(x => x.to === id).map(x => row(x, 'kudos'));
  const desc = (a, b) => String(b.at).localeCompare(String(a.at));
  return { member: { id }, wishes: w.sort(desc).slice(0, 300), notes: n.sort(desc).slice(0, 300), kudos: k.sort(desc).slice(0, 300),
    counts: { wishes: w.length, notes: n.length, kudos: k.length, givers: new Set(k.map(x => x.from)).size } };
}
async function saveNote(store, members, me, body) {
  const to = members.find(m => m.id === String(body.to || ''));
  if (!to || to.id === me.id || isGroupAccount(to)) throw new Fail(400, 'INPUT', 'Pilih rekan yang ingin diberi catatan.');
  const msg = String(body.msg || '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, 300);
  if (!msg) throw new Fail(400, 'INPUT', 'Tulis catatannya dulu.');
  const at = new Date().toISOString(), day = at.slice(0, 10);
  const item = { id: 'nt-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), from: me.id, to: to.id, msg, at };
  const data = await store.update(NOTES_KEY, { items: [] }, d => {
    d.items = d.items || [];
    const todayMine = d.items.filter(x => x.from === me.id && String(x.at).slice(0, 10) === day);
    if (todayMine.length >= 30) throw new Fail(429, 'LIMIT', 'Batas catatan hari ini tercapai.');
    if (todayMine.filter(x => x.to === to.id).length >= 3) throw new Fail(429, 'LIMIT', 'Anda sudah menulis 3 catatan untuk rekan ini hari ini.');
    d.items.push(item);
    if (d.items.length > 5000) d.items = d.items.slice(-5000);
  });
  const from = me.nickname || me.fullName || 'Rekan RP';
  const job = { email: to.email, key: `note:${item.id}`, ttl: 86400, payload: lang => lang === 'en'
    ? { title: `📝 A note from ${from}`, body: msg.slice(0, 140), url: '/?open=profile', tag: 'rp-note' }
    : { title: `📝 Catatan dari ${from}`, body: msg.slice(0, 140), url: '/?open=profile', tag: 'rp-note' } };
  try { await Promise.race([notify(store, [job]), new Promise(r => setTimeout(r, 6000))]); } catch (err) { console.error('note push', err?.message); }
  return { data, to: to.id };
}
async function deleteBoardItem(store, me, body) {
  const id = String(body.id || '');
  const key = id.startsWith('wh-') ? WISHES_KEY : id.startsWith('nt-') ? NOTES_KEY : '';
  if (!key) throw new Fail(400, 'INPUT', 'Item tidak dikenal.');
  let to = '';
  await store.update(key, { items: [] }, d => {
    d.items = d.items || [];
    const i = d.items.findIndex(x => x.id === id);
    if (i < 0) throw new Fail(404, 'GONE', 'Item sudah dihapus.');
    const x = d.items[i];
    if (x.from !== me.id && x.to !== me.id && !isManager(me)) throw new Fail(403, 'FORBIDDEN', 'Hanya pengirim, penerima, atau RPM yang bisa menghapus.');
    to = x.to;
    d.items.splice(i, 1);
  });
  return to;
}
async function readBoard(store) {
  const [wishes, notes, kudos] = await Promise.all([WISHES_KEY, NOTES_KEY, KUDOS_KEY].map(k => store.read(k).then(r => r.data || { items: [] })));
  return { wishes, notes, kudos };
}

function kudosView(ctx, me) {
  const idx = new Map(ctx.members.map(m => [m.id, m.nickname || m.fullName || 'Anggota']));
  const items = (ctx.kudos?.items || []).filter(k => k.to === me.id || k.from === me.id).slice(-200).reverse()
    .map(k => ({ id: k.id, from: k.from, fromName: idx.get(k.from) || 'Anggota', to: k.to, toName: idx.get(k.to) || 'Anggota', schId: k.schId, msg: k.msg, at: k.at }));
  return { received: items.filter(k => k.to === me.id), sent: items.filter(k => k.from === me.id) };
}

// Satu kali kirim bisa untuk banyak rekan: body.items = [{ to, schId }] (atau to + schId untuk satu orang)
async function saveKudos(store, ctx, me, body, today) {
  const raw = Array.isArray(body.items) ? body.items : [{ to: body.to, schId: body.schId }];
  if (!raw.length || raw.length > 60) throw new Fail(400, 'INPUT', 'Pilih rekan yang ingin diapresiasi.');
  const msg = String(body.msg || '').replace(/\s+/g, ' ').trim().slice(0, 160);
  const schedules = new Map();
  for (const mk of [monthOf(today), prevMonth(monthOf(today))]) ((await store.read(svcKey(mk))).data?.schedules || []).forEach(s => schedules.set(s.id, s));
  const idx = memberIndex(ctx.members);
  const seen = new Set(), wanted = [];
  for (const it of raw) {
    const to = ctx.members.find(m => m.id === String(it?.to || '')), schId = String(it?.schId || '').slice(0, 80);
    if (!to || to.id === me.id || isGroupAccount(to)) throw new Fail(400, 'INPUT', 'Pilih rekan yang ingin diapresiasi.');
    const sch = schedules.get(schId);
    if (!sch || sch.date > today || sch.date < addDaysIso(today, -21)) throw new Fail(400, 'SCHEDULE', 'Kudos bisa diberikan sampai 3 minggu setelah ibadah.');
    if (!Object.values(sch.assignments || {}).flat().some(n => idx.name(n)?.id === to.id)) throw new Fail(400, 'SCHEDULE', 'Rekan ini tidak bertugas di ibadah tersebut.');
    if (!seen.has(`${to.id}|${schId}`)) { seen.add(`${to.id}|${schId}`); wanted.push({ to: to.id, schId }); }
  }
  const nowIso = new Date().toISOString();
  return store.update(KUDOS_KEY, { items: [] }, d => {
    d.items = d.items || [];
    const fresh = wanted.filter(w => !d.items.some(k => k.from === me.id && k.to === w.to && k.schId === w.schId));
    if (!fresh.length) throw new Fail(409, 'DUPLICATE', 'Anda sudah memberi kudos untuk rekan ini di ibadah tersebut.');
    if (d.items.filter(k => k.from === me.id && String(k.at).slice(0, 10) === nowIso.slice(0, 10)).length + fresh.length > 100) throw new Fail(429, 'LIMIT', 'Batas kudos hari ini tercapai.');
    fresh.forEach(w => d.items.push({ id: 'kd-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), from: me.id, to: w.to, schId: w.schId, msg, at: nowIso }));
    if (d.items.length > 5000) d.items = d.items.slice(-5000);
  });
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
    const today = jakartaToday(), mk = monthOf(today);
    const me = members.find(m => lower(m.email) === email);
    const body = req.method === 'POST' ? (typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {}) : {};
    const view = req.method === 'GET' ? String(req.query?.view || '') : '';

    let checkins, kudos = null;
    if (req.method === 'POST' && body.op === 'checkin') {
      checkins = await store.update(POINTS_KEY, { days: {} }, d => {
        const list = d.days[email] || (d.days[email] = []);
        if (!list.includes(today)) list.push(today);
      });
    } else if (req.method === 'POST' && body.op === 'read') {
      const schId = String(body.schId || '').slice(0, 80);
      if (!schId) throw new Fail(400, 'INPUT', 'Materi tidak dikenal.');
      checkins = await store.update(POINTS_KEY, { days: {} }, d => {
        const r = ((d.reads = d.reads || {})[email] = d.reads[email] || {});
        const list = r[mk] || (r[mk] = []);
        if (!list.includes(schId) && list.length < 60) list.push(schId);
      });
    } else if (req.method === 'POST' && body.op === 'wish') {
      const wishes = await saveWish(store, members, me, body, today);
      return res.status(200).json({ success: true, today, me: { id: me?.id }, ...wishesView(wishes, members, me, today) });
    } else if (view === 'wishes') {
      const wishes = (await store.read(WISHES_KEY)).data || { items: [] };
      return res.status(200).json({ success: true, today, me: { id: me?.id }, ...wishesView(wishes, members, me, today) });
    } else if (view === 'profile' || (req.method === 'POST' && (body.op === 'note' || body.op === 'board-del'))) {
      let id = String(req.query?.id || '');
      if (body.op === 'note') id = (await saveNote(store, members, me, body)).to;
      if (body.op === 'board-del') id = await deleteBoardItem(store, me, body);
      return res.status(200).json({ success: true, today, me: { id: me?.id }, ...profileView({ members, ...(await readBoard(store)) }, id, me, today) });
    } else if (req.method === 'POST' && body.op !== 'kudos') {
      throw new Fail(400, 'INPUT', 'Aksi tidak dikenal.');
    } else {
      checkins = (await store.read(POINTS_KEY)).data || { days: {} };
    }
    const community = (await store.read('v2/community.json')).data || {};
    const ctx = { members, songBank: core?.songBank || [], community, checkins };
    if (req.method === 'POST' && body.op === 'kudos') kudos = await saveKudos(store, ctx, me, body, today);
    ctx.kudos = kudos || (await store.read(KUDOS_KEY)).data || { items: [] };

    if (view === 'badges') return res.status(200).json({ success: true, today, me: { id: me?.id }, ...(await badgesView(store, ctx, today)) });
    if (view === 'kudos' || body.op === 'kudos') return res.status(200).json({ success: true, today, me: { id: me?.id }, ...kudosView(ctx, me) });

    const all = checkins.days || {};
    const mine = all[email] || [];
    const since = addDaysIso(today, -41);
    const bonusMemo = new Map();
    const bonus = e => bonusMemo.get(e) || bonusMemo.set(e, bonusOf(e, ctx, mk)).get(e);
    const board = leaderboard(all, members, today, bonus);
    const base = statsOf(mine, today), myBonus = bonus(email);
    const progress = challengeProgress(email, mk, ctx);
    return res.status(200).json({
      success: true, today,
      me: { id: me?.id, ...base, points: base.points + myBonus.total, days: base.points, bonus: myBonus.total, recent: mine.filter(d => d >= since).sort(),
        challenges: CHALLENGES.map(c => ({ ...c, ...progress.find(p => p.id === c.id) })),
        receivedKudos: (ctx.kudos.items || []).filter(k => k.to === me?.id && monthOf(k.at) === mk).length },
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
