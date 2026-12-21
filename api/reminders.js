/**
 * Vercel Serverless Function: /api/reminders
 * Reminder otomatis SOP Siklus Setlist Mingguan via WhatsApp (Fonnte).
 *
 * - GET  (Vercel Cron, tiap pagi)      → kirim reminder hari ini (bila diaktifkan RPM di app)
 * - GET  ?action=status                → status konfigurasi & ringkasan kiriman terakhir
 * - POST { action: 'preview' | 'send' | 'test', requesterEmail }  → dipanggil dari tab SOP (khusus RPM)
 *
 * Env vars:
 *   FONNTE_TOKEN   token device Fonnte (wajib untuk kirim)
 *   CRON_SECRET    (disarankan) Vercel otomatis mengirim "Authorization: Bearer <CRON_SECRET>" saat cron jalan
 *   APP_URL        (opsional) link app di dalam pesan, default dari host request
 *   R2_*           sama dengan /api/sync
 *
 * Logika tahap & tanggal HARUS sama dengan RP_SOP_STAGES di index.html.
 */

import { readSessionEmail } from './_session.js';
import { notify, createR2Store, vapidKeys } from './_push.js';
import { sendScheduledWishes } from './_points.js';

const SUPER_ADMIN_EMAIL = 'franky.k.nugroho@gmail.com';
const LEGACY_KEY = 'rp_master_data.json';
const V2_MANIFEST_KEY = 'v2/manifest.json';
const V2_CORE_KEY = 'v2/core.json';
const v2ServiceKey = (m) => `v2/services/${m}.json`;
const logKey = (m) => `v2/reminders/log-${m}.json`;
const LAST_RUN_KEY = 'v2/reminders/last-run.json';

const SOP_STAGES = [
  { key: 'submit', offset: -8, day: 'SABTU', code: 'H-8', icon: '🎤', title: 'WL Submit Songs',
    action: 'Mohon bantuannya untuk kirim daftar lagu ke WA Group diskusi WL & MD dan isi lagunya di menu SETLIST RP Digital Hub ya.',
    recipients: ['WL'] },
  { key: 'finalize', offset: -7, day: 'MINGGU', code: 'H-7', icon: '🤝', title: 'Coordination & Finalization',
    action: 'Mohon WL & MD bisa koordinasi dan memfinalisasi setlist (urutan, key, dan aransemen) hari ini ya.',
    recipients: ['WL', 'MD'] },
  { key: 'publish', offset: -6, day: 'SENIN', code: 'H-6', icon: '📢', title: 'Setlist Published (Release Day)',
    action: 'Setlist ibadah sudah siap dipublikasikan di RP Digital Hub sebagai acuan latihan dan persiapan seluruh tim.',
    recipients: ['RPM', 'MEDIA', 'EO', 'WL', 'MD'] },
  { key: 'media', offset: -4, day: 'RABU', code: 'H-4', icon: '🎬', title: 'Submit Setlist ke Media',
    action: 'Mohon setlist finalnya dikirimkan ke tim Media & EO ya (lirik, slide, dan kebutuhan teknis ibadah).',
    recipients: ['RPM', 'MEDIA', 'EO', 'WL', 'MD'] },
  { key: 'rehearsal', offset: -3, day: 'KAMIS', code: 'H-3', icon: '🎹', title: 'Latihan Persiapan',
    action: 'Mohon seluruh tim yang bertugas bisa hadir tepat waktu dan mempersiapkan bagiannya masing-masing ya.',
    recipients: ['WL', 'MD', 'TEAM'] }
];
const REMIND_DAYS_BEFORE = 2;

// ---------- Tanggal (selalu zona Asia/Jakarta, dihitung sebagai tanggal UTC murni) ----------
function jakartaTodayIso() {
  return new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
}
function isoToDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null;
}
function addDays(d, n) { return new Date(d.getTime() + n * 86400000); }
function dayDiff(a, b) { return Math.round((a.getTime() - b.getTime()) / 86400000); }
function fmtDate(d, long = true) {
  return d.toLocaleDateString('id-ID', long
    ? { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }
    : { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

function normalizeWa(raw) {
  let d = String(raw || '').replace(/[^\d]/g, '');
  if (!d) return '';
  if (d.startsWith('0')) d = '62' + d.slice(1);
  else if (d.startsWith('8')) d = '62' + d;
  return /^62\d{8,13}$/.test(d) ? d : '';
}

function getEffectiveSetlistId(sch) {
  if (!sch) return '';
  if (sch.linkedSetlistId) return sch.linkedSetlistId;
  const isPutatMorning = sch.branchId === 'putat' && !((sch.time || '').includes('16.30') || (sch.sessionName || '').toLowerCase().includes('sore'));
  if (isPutatMorning) return 'setlist-putat-morning-' + (sch.date || sch.weekId);
  if (sch.branchId === 'cw') return 'setlist-cw-morning-' + (sch.date || sch.weekId);
  return sch.id;
}

// ---------- Perhitungan reminder hari ini ----------
function computeDailyDigests(state, todayIso, appUrl) {
  const today = isoToDate(todayIso);
  const core = state;
  const settings = core.monthlyTheme?.sopSettings || {};
  const members = Array.isArray(core.teamMembers) ? core.teamMembers : [];
  const rpmEmails = (core.rpmEmails || []).map(e => String(e).toLowerCase());
  const findMember = (name) => {
    const n = String(name || '').trim().toLowerCase();
    return members.find(m => (m.nickname && m.nickname.toLowerCase() === n) || (m.fullName && m.fullName.toLowerCase() === n)) || null;
  };

  // Kelompokkan jadwal Minggu dalam jendela H-12..H menjadi unit setlist
  const units = new Map();
  // Event non-ibadah tidak punya setlist; aturannya sama dengan isGathering di assets/events.js
  const isGathering = s => s.isService === undefined ? ['EVENT', 'ROYAL PRIESTHOOD GATHERING', 'ROYAL PRIESTHOOD FELLOWSHIP', 'WL MEETING', 'OTHER'].includes(s.weekLabel) : s.isService === false;
  (state.schedules || []).forEach(sch => {
    const d = isoToDate(sch.date);
    if (isGathering(sch)) return;
    if (!d || d.getUTCDay() !== 0) return;
    const diff = dayDiff(today, d);
    if (diff < -12 || diff > 0) return;
    const slId = getEffectiveSetlistId(sch);
    const key = sch.date + '|' + slId;
    if (!units.has(key)) units.set(key, { date: d, setlistId: slId, schedules: [] });
    units.get(key).schedules.push(sch);
  });

  const digests = new Map(); // wa -> { name, wa, roles:Set, items:[] }
  const pushes = new Map();  // email anggota -> { name, items:[{ title, when, unit }] }
  const missing = [];        // penerima tanpa nomor WA valid

  for (const u of units.values()) {
    const pick = role => Array.from(new Set(u.schedules.flatMap(s => s.assignments?.[role] || [])));
    const wl = pick('Worship Leader');
    const md = pick('Music Director');
    const team = Array.from(new Set(u.schedules.flatMap(s => Object.values(s.assignments || {}).flat()).filter(Boolean)));
    const br = (core.branches || []).find(b => b.id === u.schedules[0].branchId);
    const label = `${br ? (br.shortName || br.name) : u.schedules[0].branchId} • ${u.schedules.map(s => s.time).filter(Boolean).join(' & ')}`;
    const sop = (state.setlists?.[u.setlistId]?.sop) || {};

    SOP_STAGES.forEach((stage, i) => {
      const doneSelfOrLater = SOP_STAGES.slice(i).some(s => sop[s.key] && sop[s.key].at);
      if (doneSelfOrLater) return;
      const deadline = addDays(u.date, stage.offset);
      const diff = dayDiff(deadline, today);
      if (diff > REMIND_DAYS_BEFORE) return;
      if (diff < 0) {
        const next = SOP_STAGES[i + 1];
        const nextDeadline = next ? addDays(u.date, next.offset) : u.date;
        if (dayDiff(nextDeadline, today) < 0) return;
      }

      const recips = [];
      const add = (name, phone, role, member) => { if (name) recips.push({ name, phone, role, email: String(member?.email || '').toLowerCase() }); };
      stage.recipients.forEach(role => {
        if (role === 'WL') wl.forEach(n => add(n, findMember(n)?.phone, 'WL', findMember(n)));
        if (role === 'MD') md.forEach(n => add(n, findMember(n)?.phone, 'MD', findMember(n)));
        if (role === 'TEAM') team.forEach(n => add(n, findMember(n)?.phone, 'Tim', findMember(n)));
        if (role === 'RPM') members.filter(m => m.role === 'RPM' || (m.email && rpmEmails.includes(m.email.toLowerCase())))
          .forEach(m => add(m.nickname || m.fullName, m.phone, 'RPM', m));
        if (role === 'MEDIA') (settings.mediaContacts || []).forEach(c => add(c.name, c.phone, 'Media'));
        if (role === 'EO') (settings.eoContacts || []).forEach(c => add(c.name, c.phone, 'EO'));
      });

      const when = diff < 0
        ? `🙏 Belum tercatat selesai (jadwal: ${fmtDate(deadline)})`
        : diff === 0
          ? (stage.key === 'rehearsal' ? `⏰ *Hari ini* — ${fmtDate(deadline)}` : `⏰ *Batas waktu hari ini* — ${fmtDate(deadline)}`)
          : `🗓️ *${diff} hari lagi* — ${fmtDate(deadline)}`;
      const item = {
        stageKey: stage.key,
        text: `${stage.icon} *${stage.title}*\n   ${when}\n   📅 Ibadah: ${fmtDate(u.date)} • 📍 ${label}\n   🎤 WL: ${wl.join(', ') || '-'} | 🎹 MD: ${md.join(', ') || '-'}\n   → ${stage.action}`
      };

      // Notifikasi push ke HP anggota (tidak butuh nomor WA)
      const pushItem = { key: `${stage.key}|${u.setlistId}`, title: stage.title, icon: stage.icon, diff, unit: `${fmtDate(u.date, false)} • ${label}` };
      recips.forEach(r => {
        if (!r.email) return;
        if (!pushes.has(r.email)) pushes.set(r.email, { name: r.name, items: [] });
        const pg = pushes.get(r.email);
        if (!pg.items.some(x => x.key === pushItem.key)) pg.items.push(pushItem);
      });

      recips.forEach(r => {
        const wa = normalizeWa(r.phone);
        if (!wa) { missing.push({ name: r.name, role: r.role, stage: stage.title }); return; }
        if (!digests.has(wa)) digests.set(wa, { name: r.name, wa, roles: new Set(), items: [] });
        const dg = digests.get(wa);
        dg.roles.add(r.role);
        if (!dg.items.some(x => x.text === item.text)) dg.items.push(item);
      });
    });
  }

  const messages = Array.from(digests.values()).map(dg => ({
    name: dg.name,
    wa: dg.wa,
    roles: Array.from(dg.roles),
    itemCount: dg.items.length,
    message: [
      `Shalom ${dg.name} 🙏`,
      '',
      `Mengingatkan untuk persiapan pelayanan kita${dg.items.length > 1 ? ` (${dg.items.length} hal)` : ''}:`,
      '',
      dg.items.map((it, i) => `${i + 1}. ${it.text}`).join('\n\n'),
      '',
      `Selengkapnya cek di RP Digital Hub:`,
      appUrl,
      'Tuhan Yesus memberkati 🙏'
    ].join('\n')
  }));

  // Hapus duplikat laporan "missing"
  const missUniq = [];
  const seen = new Set();
  missing.forEach(m => { const k = m.name + '|' + m.role; if (!seen.has(k)) { seen.add(k); missUniq.push(m); } });
  const when = (d, lang) => d < 0 ? (lang === 'en' ? 'overdue' : 'belum selesai') : d === 0 ? (lang === 'en' ? 'today' : 'hari ini') : (lang === 'en' ? `in ${d} days` : `${d} hari lagi`);
  const pushJobs = [...pushes.entries()].map(([email, pg]) => ({
    email, key: `sop:${todayIso}:${email}`, ttl: 43200,
    payload: lang => {
      const first = pg.items[0];
      return {
        title: pg.items.length > 1
          ? (lang === 'en' ? `📋 Setlist SOP: ${pg.items.length} reminders` : `📋 SOP Setlist: ${pg.items.length} pengingat`)
          : `${first.icon} ${first.title} (${when(first.diff, lang)})`,
        body: pg.items.map(it => pg.items.length > 1 ? `${it.icon} ${it.title} (${when(it.diff, lang)}) • ${it.unit}` : `${lang === 'en' ? 'Service' : 'Ibadah'} ${it.unit}`).join('\n').slice(0, 300),
        url: '/?open=sop', tag: `sop-${todayIso}`
      };
    }
  }));
  return { messages, missing: missUniq, unitCount: units.size, pushJobs };
}

async function sendViaFonnte(token, wa, message) {
  try {
    const resp = await fetch('https://api.fonnte.com/send', {
      method: 'POST',
      headers: { Authorization: token },
      body: new URLSearchParams({ target: wa, message, countryCode: '62' })
    });
    const json = await resp.json().catch(() => ({}));
    return { ok: json.status === true, detail: json.detail || json.reason || `HTTP ${resp.status}` };
  } catch (err) {
    return { ok: false, detail: err.message };
  }
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const FONNTE_TOKEN = (process.env.FONNTE_TOKEN || '').trim();
  const CRON_SECRET = (process.env.CRON_SECRET || '').trim();
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'royalpriesthood-phi.vercel.app';
  const APP_URL = (process.env.APP_URL || `https://${host}`).trim();

  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY } = process.env;
  const BUCKET = (process.env.R2_BUCKET_NAME || 'rp-mdc-vault').trim();
  let s3 = null;
  if (R2_ACCOUNT_ID && R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY) {
    const { S3Client } = await import('@aws-sdk/client-s3');
    s3 = new S3Client({
      region: 'auto',
      endpoint: `https://${R2_ACCOUNT_ID.trim()}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: R2_ACCESS_KEY_ID.trim(), secretAccessKey: R2_SECRET_ACCESS_KEY.trim() }
    });
  }
  async function readJson(key) {
    if (!s3) return null;
    try {
      const { GetObjectCommand } = await import('@aws-sdk/client-s3');
      const data = await s3.send(new GetObjectCommand({ Bucket: BUCKET, Key: key }));
      return JSON.parse(await data.Body.transformToString());
    } catch { return null; }
  }
  async function writeJson(key, obj) {
    if (!s3) return;
    const { PutObjectCommand } = await import('@aws-sdk/client-s3');
    await s3.send(new PutObjectCommand({ Bucket: BUCKET, Key: key, Body: JSON.stringify(obj, null, 2), ContentType: 'application/json' }));
  }

  // Muat data: core + bulan yang mencakup H-12..H+12 dari hari ini
  async function loadState(todayIso) {
    const today = isoToDate(todayIso);
    const months = Array.from(new Set([-1, 0, 12].map(n => addDays(today, n).toISOString().slice(0, 7))));
    const manifest = await readJson(V2_MANIFEST_KEY);
    if (manifest) {
      const core = (await readJson(V2_CORE_KEY)) || {};
      const state = { ...core, schedules: [], setlists: {} };
      for (const m of months) {
        const svc = await readJson(v2ServiceKey(m));
        if (!svc) continue;
        if (Array.isArray(svc.schedules)) state.schedules.push(...svc.schedules);
        if (svc.setlists) Object.assign(state.setlists, svc.setlists);
      }
      return state;
    }
    return (await readJson(LEGACY_KEY)) || null;
  }

  const todayIso = jakartaTodayIso();
  const monthKey = todayIso.slice(0, 7);

  async function runSend(state, { force = false } = {}) {
    const { messages, missing, unitCount } = computeDailyDigests(state, todayIso, APP_URL);
    const log = (await readJson(logKey(monthKey))) || { sent: {} };
    const results = [];
    for (const msg of messages) {
      const k = `${todayIso}|${msg.wa}`;
      if (!force && log.sent[k]?.ok) { results.push({ name: msg.name, wa: msg.wa, ok: true, skipped: 'sudah terkirim hari ini' }); continue; }
      const r = await sendViaFonnte(FONNTE_TOKEN, msg.wa, msg.message);
      log.sent[k] = { at: new Date().toISOString(), ok: r.ok, detail: r.detail, items: msg.itemCount };
      results.push({ name: msg.name, wa: msg.wa, ok: r.ok, detail: r.detail });
    }
    await writeJson(logKey(monthKey), log);
    const summary = {
      at: new Date().toISOString(), date: todayIso, unitCount,
      sent: results.filter(r => r.ok && !r.skipped).length,
      skipped: results.filter(r => r.skipped).length,
      failed: results.filter(r => !r.ok).length,
      missing, results
    };
    await writeJson(LAST_RUN_KEY, summary);
    return summary;
  }

  try {
    // ----- STATUS -----
    if (req.method === 'GET' && req.query?.action === 'status') {
      const last = await readJson(LAST_RUN_KEY);
      const log = (await readJson(logKey(monthKey))) || { sent: {} };
      const sentThisMonth = Object.values(log.sent).filter(x => x.ok).length;
      return res.status(200).json({
        success: true, fonnteConfigured: !!FONNTE_TOKEN, cronSecretSet: !!CRON_SECRET, r2: !!s3,
        today: todayIso, sentThisMonth, lastRun: last ? { ...last, results: undefined } : null
      });
    }

    // ----- CRON (GET) -----
    if (req.method === 'GET') {
      if (CRON_SECRET && req.headers.authorization !== `Bearer ${CRON_SECRET}`) {
        return res.status(401).json({ success: false, message: 'Unauthorized' });
      }
      const state = await loadState(todayIso);
      if (!state) return res.status(200).json({ success: false, message: 'Data belum tersedia.' });
      const settings = state.monthlyTheme?.sopSettings || {};
      // 1) Notifikasi push ke HP (selalu, kecuali dimatikan RPM). Kunci harian mencegah kiriman ganda.
      let push = { skipped: true };
      if (settings.pushEnabled !== false && vapidKeys()) {
        try { push = await notify(await createR2Store(), computeDailyDigests(state, todayIso, APP_URL).pushJobs); }
        catch (err) { push = { error: err.message }; }
      }
      // Ucapan ulang tahun yang dikirim lebih awal: kabari yang berulang tahun hari ini
      if (vapidKeys()) {
        try { push = { ...push, wishes: await sendScheduledWishes(await createR2Store(), todayIso) }; }
        catch (err) { console.error('wishes cron', err?.message); }
      }
      // 2) WhatsApp lewat Fonnte (bila token ada dan diaktifkan RPM)
      if (!FONNTE_TOKEN) return res.status(200).json({ success: true, push, whatsapp: 'FONNTE_TOKEN belum diset.' });
      if (!settings.autoSendEnabled) return res.status(200).json({ success: true, push, whatsapp: 'Kirim otomatis WA nonaktif (aktifkan di tab SOP & DEADLINE).' });
      const summary = await runSend(state);
      return res.status(200).json({ success: true, push, ...summary });
    }

    // ----- POST dari app (khusus RPM) -----
    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
      // Identitas dari sesi Google yang diverifikasi, bukan dari isi permintaan
      const requester = String(readSessionEmail(req) || '').trim().toLowerCase();
      if (!requester) return res.status(401).json({ success: false, code: 'LOGIN', message: 'Konfirmasi akun Google dulu.' });
      const state = await loadState(todayIso);
      if (!state) return res.status(200).json({ success: false, message: 'Data belum tersedia di Cloud.' });
      const rpmList = (state.rpmEmails || []).map(e => String(e).toLowerCase());
      if (!(requester === SUPER_ADMIN_EMAIL || rpmList.includes(requester))) {
        return res.status(403).json({ success: false, message: 'Hanya RPM yang dapat menjalankan aksi ini.' });
      }

      if (body.action === 'preview') {
        const { messages, missing, unitCount, pushJobs } = computeDailyDigests(state, todayIso, APP_URL);
        return res.status(200).json({ success: true, today: todayIso, unitCount, messages, missing, push: pushJobs.map(j => ({ email: j.email, ...j.payload('id') })) });
      }

      if (!FONNTE_TOKEN) return res.status(200).json({ success: false, message: 'FONNTE_TOKEN belum diset di Vercel.' });

      if (body.action === 'test') {
        // Tes hanya ke nomor WA milik RPM yang meminta (mencegah penyalahgunaan)
        const me = (state.teamMembers || []).find(m => (m.email || '').toLowerCase() === requester);
        const wa = normalizeWa(me?.phone);
        if (!wa) return res.status(200).json({ success: false, message: 'Nomor WA di profil Anda belum diisi / tidak valid.' });
        const r = await sendViaFonnte(FONNTE_TOKEN, wa, `✅ Tes Reminder RP Digital Hub berhasil!\nShalom ${me.nickname || ''}, sistem reminder WhatsApp otomatis sudah tersambung.\n${APP_URL}`);
        return res.status(200).json({ success: r.ok, message: r.ok ? `Pesan tes dikirim ke ${wa}.` : `Gagal: ${r.detail}` });
      }

      if (body.action === 'send') {
        const summary = await runSend(state);
        return res.status(200).json({ success: true, ...summary });
      }
      return res.status(400).json({ success: false, message: 'Aksi tidak dikenal.' });
    }

    return res.status(405).json({ success: false, message: 'Method not allowed' });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

export { computeDailyDigests, normalizeWa, jakartaTodayIso };
