/**
 * Badge, kudos, dan tantangan bulanan (dipakai oleh /api/points).
 *
 * Badge bulanan bergilir: dihitung dari data bulan itu. Bulan yang sudah lewat dibekukan di
 *   v2/points/badges.json { months: { 'YYYY-MM': { at, winners: { [badgeId]: [{ id, score }] } } } }
 * sehingga riwayat dan hitungan kumulatif tetap walau data asalnya berubah. Bulan berjalan = sementara.
 * Badge pencapaian (streak) bersifat permanen dan dihitung dari riwayat check-in.
 * Kudos: v2/points/kudos.json { items: [{ id, from, to, schId, msg, at }] } (id anggota, bukan email).
 * Menambah badge baru cukup menambah satu entri di MONTHLY_BADGES / MILESTONES.
 */
import { addDaysIso } from './_push.js';

export const BADGES_KEY = 'v2/points/badges.json';
export const KUDOS_KEY = 'v2/points/kudos.json';
const BADGE_START = '2026-11';
const lower = s => String(s || '').trim().toLowerCase();
const ID_MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7, agu: 8, agt: 8, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, des: 12, dec: 12 };
const SOP_OFFSETS = { submit: -8, finalize: -7, publish: -6, media: -4, rehearsal: -3 };

export const monthOf = iso => String(iso || '').slice(0, 7);
export function prevMonth(mk, n = 1) {
  const [y, m] = mk.split('-').map(Number), t = y * 12 + (m - 1) - n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
}
const tsToJakartaIso = ms => new Date(Number(ms) + 7 * 3600e3).toISOString().slice(0, 10);
// "3 Des 2026, 12.22" / "8 Des 2026" → '2026-12-03'
export function parseIdDate(label) {
  const m = String(label || '').match(/(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?\s+(\d{4})/);
  if (!m || !ID_MONTHS[m[2].toLowerCase()]) return '';
  return `${m[3]}-${String(ID_MONTHS[m[2].toLowerCase()]).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}
const idTs = id => { const m = String(id || '').match(/(\d{13})/); return m ? tsToJakartaIso(m[1]) : ''; };

// Akun bersama (mis. "Tim MM", "Tim Sound") bukan perorangan: tidak ikut badge & kudos
export const isGroupAccount = m => /^tim\s/i.test(String(m?.nickname || ''));

export function memberIndex(members) {
  const byName = new Map(), byEmail = new Map();
  (members || []).forEach(m => {
    [m.nickname, m.fullName].filter(Boolean).forEach(n => { if (!byName.has(lower(n))) byName.set(lower(n), m); });
    if (m.email) byEmail.set(lower(m.email), m);
  });
  return { name: n => byName.get(lower(n)) || null, email: e => byEmail.get(lower(e)) || null };
}

// ----- Badge bulanan -----
export const MONTHLY_BADGES = [
  { id: 'servant', icon: '🎤', title: 'Paling Sering Melayani', desc: 'Paling banyak bertugas di jadwal ibadah bulan ini.', min: 1 },
  { id: 'curator', icon: '📚', title: 'Kurator Lagu', desc: 'Paling banyak menambah lagu ke Song Bank bulan ini.', min: 1 },
  { id: 'prayer', icon: '🙏', title: 'Pendoa Setia', desc: 'Paling aktif menulis pokok doa dan kata penguatan di Dinding Doa.', min: 2 },
  { id: 'sop', icon: '✅', title: 'SOP Hero', desc: 'Paling banyak menandai tahap SOP setlist selesai.', min: 2 },
  { id: 'ontime', icon: '⏰', title: 'Tepat Waktu', desc: 'Semua tahap SOP yang ditandai selesai sebelum tenggatnya.', min: 2 },
  { id: 'active', icon: '🌟', title: 'Paling Aktif', desc: 'Paling banyak hari membuka RP HUB bulan ini.', min: 10 },
  { id: 'kudos', icon: '💛', title: 'Paling Diapresiasi', desc: 'Menerima kudos terbanyak dari tim bulan ini.', min: 2 }
];
export const MILESTONES = [
  { id: 'streak7', icon: '🔥', title: 'Streak 7 Hari', desc: 'Membuka RP HUB 7 hari berturut-turut.', need: s => s.best >= 7 },
  { id: 'streak30', icon: '🔥', title: 'Streak 30 Hari', desc: 'Membuka RP HUB 30 hari berturut-turut.', need: s => s.best >= 30 },
  { id: 'streak100', icon: '💎', title: 'Streak 100 Hari', desc: 'Membuka RP HUB 100 hari berturut-turut.', need: s => s.best >= 100 },
  { id: 'challenger', icon: '🏅', title: 'Penakluk Tantangan', desc: 'Menyelesaikan 5 tantangan bulanan.', need: s => s.challenges >= 5 }
];

export function scoreMonth(mk, ctx) {
  const { members, services, nextServices, community, checkins, kudos, today } = ctx;
  const idx = memberIndex(members);
  const score = Object.fromEntries(MONTHLY_BADGES.map(b => [b.id, {}]));
  const add = (badge, m, n = 1) => { if (m?.id && !isGroupAccount(m)) score[badge][m.id] = (score[badge][m.id] || 0) + n; };

  (services?.schedules || []).filter(s => monthOf(s.date) === mk && s.date <= today).forEach(s => {
    const seen = new Set();
    Object.values(s.assignments || {}).flat().forEach(n => { const m = idx.name(n); if (m && !seen.has(m.id)) { seen.add(m.id); add('servant', m); } });
  });
  (ctx.songBank || []).forEach(song => { if (monthOf(parseIdDate(song.addedAt)) === mk) add('curator', idx.name(song.addedBy)); });
  (community?.prayerRequests || []).forEach(pr => {
    if (!pr.anonymous && monthOf(idTs(pr.id) || parseIdDate(pr.date)) === mk) add('prayer', idx.email(pr.authorEmail));
    (pr.comments || []).forEach(c => { if (monthOf(idTs(c.id) || parseIdDate(c.date)) === mk) add('prayer', idx.email(c.authorEmail)); });
  });
  const late = {};
  [services, nextServices].forEach(svc => {
    const schDate = Object.fromEntries((svc?.schedules || []).map(s => [s.id, s.date]));
    Object.entries(svc?.setlists || {}).forEach(([schId, sl]) => {
      Object.entries(sl?.sop || {}).forEach(([key, rec]) => {
        if (!rec?.at || rec.implicit || /^otomatis/.test(rec.by || '')) return;
        const at = tsToJakartaIso(Date.parse(rec.at));
        if (monthOf(at) !== mk) return;
        const m = idx.name(rec.by) || idx.email(rec.by);
        if (!m) return;
        add('sop', m);
        const date = schDate[schId] || sl.scheduleDate;
        if (date && SOP_OFFSETS[key] !== undefined && at <= addDaysIso(date, SOP_OFFSETS[key])) add('ontime', m);
        else late[m.id] = true;
      });
    });
  });
  Object.keys(late).forEach(id => delete score.ontime[id]);
  Object.entries(checkins?.days || {}).forEach(([email, days]) => add('active', idx.email(email), days.filter(d => d.startsWith(mk)).length));
  (kudos?.items || []).forEach(k => { if (monthOf(k.at) === mk) score.kudos[k.to] = (score.kudos[k.to] || 0) + 1; });

  const winners = {};
  MONTHLY_BADGES.forEach(b => {
    const entries = Object.entries(score[b.id]).filter(([, n]) => n >= b.min);
    const top = Math.max(0, ...entries.map(([, n]) => n));
    const list = entries.filter(([, n]) => n === top).map(([id, n]) => ({ id, score: n }));
    if (list.length && list.length <= 5) winners[b.id] = list;   // terlalu banyak seri = tidak istimewa
  });
  return winners;
}

// ----- Tantangan bulanan -----
export const CHALLENGES = [
  { id: 'active20', icon: '🗓️', title: 'Aktif 20 hari', desc: 'Buka RP HUB minimal 20 hari bulan ini.', target: 20, bonus: 5 },
  { id: 'kudos3', icon: '💛', title: 'Kirim 3 kudos', desc: 'Beri apresiasi ke 3 rekan yang melayani.', target: 3, bonus: 3 },
  { id: 'read4', icon: '📖', title: 'Baca 4 materi', desc: 'Buka 4 materi Firman / Outline / Renungan di SETLIST.', target: 4, bonus: 3 },
  { id: 'pray3', icon: '🙏', title: '3 kata penguatan', desc: 'Tulis 3 komentar dukungan di Dinding Doa.', target: 3, bonus: 3 }
];
export function challengeProgress(email, mk, ctx) {
  const me = memberIndex(ctx.members).email(email);
  let pray = 0;
  (ctx.community?.prayerRequests || []).forEach(pr => (pr.comments || []).forEach(c => {
    if (lower(c.authorEmail) === email && monthOf(idTs(c.id) || parseIdDate(c.date)) === mk) pray++;
  }));
  const val = {
    active20: (ctx.checkins?.days?.[email] || []).filter(d => d.startsWith(mk)).length,
    kudos3: (ctx.kudos?.items || []).filter(k => me && k.from === me.id && monthOf(k.at) === mk).length,
    read4: (ctx.checkins?.reads?.[email]?.[mk] || []).length,
    pray3: pray
  };
  return CHALLENGES.map(c => ({ id: c.id, value: Math.min(val[c.id] || 0, c.target), done: (val[c.id] || 0) >= c.target }));
}
// Total bonus semua bulan untuk satu akun (bulan mulai dari check-in / bacaan / kudos pertama)
export function bonusOf(email, ctx, upToMk) {
  const months = new Set((ctx.checkins?.days?.[email] || []).map(monthOf));
  Object.keys(ctx.checkins?.reads?.[email] || {}).forEach(m => months.add(m));
  let total = 0, month = 0, done = 0;
  months.forEach(mk => {
    if (mk > upToMk) return;
    challengeProgress(email, mk, ctx).forEach(p => {
      if (!p.done) return;
      const b = CHALLENGES.find(c => c.id === p.id).bonus;
      total += b; done++;
      if (mk === upToMk) month += b;
    });
  });
  return { total, month, done };
}

export function monthsToFinalize(cache, currentMk) {
  const out = [];
  for (let mk = prevMonth(currentMk); mk >= BADGE_START && out.length < 24; mk = prevMonth(mk)) if (!cache?.months?.[mk]) out.push(mk);
  return out;
}
export function cumulativeOf(months) {
  const cum = {};
  Object.values(months || {}).forEach(({ winners }) => Object.entries(winners || {}).forEach(([b, list]) => list.forEach(({ id }) => {
    (cum[id] = cum[id] || {})[b] = (cum[id][b] || 0) + 1;
  })));
  return cum;
}
export const catalog = () => ({
  monthly: MONTHLY_BADGES.map(({ id, icon, title, desc }) => ({ id, icon, title, desc })),
  milestones: MILESTONES.map(({ id, icon, title, desc }) => ({ id, icon, title, desc })),
  challenges: CHALLENGES
});
