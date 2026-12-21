/**
 * Vercel Serverless Function: /api/sync
 * Modular Sharded Cloud Sync (v2) + Legacy Full-Snapshot Compatibility
 * Shards in Cloudflare R2:
 *   - v2/manifest.json          (daftar bulan aktif & arsip + versi per modul)
 *   - v2/core.json              (monthlyTheme, teamMembers, songBank, servicePositions, branches, rpmEmails, widescreenBanners)
 *   - v2/community.json         (prayerRequests, swapRequests)
 *   - v2/services/YYYY-MM.json  (schedules, setlists, rundowns per bulan)
 */

import { notify, newEventInvites, eventInviteJob, createR2Store } from './_push.js';
import { readSessionEmail, renewSession } from './_session.js';
import { resolveAccess, guardCore, guardSchedules, WHITELIST_KEY } from './_access.js';
import { collectAll } from './_backup.js';

const SUPER_ADMIN_EMAIL = 'franky.k.nugroho@gmail.com';
const LEGACY_KEY = 'rp_master_data.json';
const BACKUP_KEY = 'rp_master_data_backup.json';
const V2_MANIFEST_KEY = 'v2/manifest.json';
const V2_CORE_KEY = 'v2/core.json';
const V2_COMMUNITY_KEY = 'v2/community.json';
const v2ServiceKey = (m) => `v2/services/${m}.json`;

function extractMonthKeyFromSchedule(sch, fallbackMonth) {
  if (!sch || typeof sch !== 'object') return fallbackMonth;
  if (typeof sch.monthKey === 'string' && /^\d{4}-\d{2}$/.test(sch.monthKey)) return sch.monthKey;
  if (typeof sch.date === 'string' && /^\d{4}-\d{2}/.test(sch.date)) return sch.date.slice(0, 7);
  if (typeof sch.weekId === 'string' && /^\d{4}-\d{2}/.test(sch.weekId)) return sch.weekId.slice(0, 7);
  const idMatch = /(20\d{2}-\d{2})/.exec(String(sch.id || ''));
  return idMatch ? idMatch[1] : fallbackMonth;
}

function getEffectiveSetlistIdServer(sch) {
  if (!sch) return '';
  if (sch.linkedSetlistId) return sch.linkedSetlistId;
  const isPutatMorning = sch.branchId === 'putat' && !((sch.time || '').includes('16.30') || (sch.sessionName || '').toLowerCase().includes('sore'));
  if (isPutatMorning) return 'setlist-putat-morning-' + (sch.date || sch.weekId);
  if (sch.branchId === 'cw') return 'setlist-cw-morning-' + (sch.date || sch.weekId);
  return sch.id;
}

function resolveRecordMonth(key, rec, scheduleMonthById, setlistMonthById, fallbackMonth) {
  if (rec && typeof rec.monthKey === 'string' && /^\d{4}-\d{2}$/.test(rec.monthKey)) return rec.monthKey;
  if (scheduleMonthById.has(key)) return scheduleMonthById.get(key);
  if (setlistMonthById.has(key)) return setlistMonthById.get(key);
  if (rec?.scheduleId && scheduleMonthById.has(rec.scheduleId)) return scheduleMonthById.get(rec.scheduleId);
  const match = /(20\d{2}-\d{2})/.exec(String(key || '') + ' ' + String(rec?.scheduleId || ''));
  return match ? match[1] : fallbackMonth;
}

function splitMonolithIntoV2(data, timestamp, updatedBy) {
  const ts = data.lastUpdated || timestamp || new Date().toISOString();
  const by = data.updatedBy || updatedBy || 'RPM';
  const fallbackMonth = new Date().toISOString().slice(0, 7);

  const core = {
    monthlyTheme: data.monthlyTheme || null,
    teamMembers: Array.isArray(data.teamMembers) ? data.teamMembers : [],
    songBank: Array.isArray(data.songBank) ? data.songBank : [],
    servicePositions: Array.isArray(data.servicePositions) ? data.servicePositions : [],
    branches: Array.isArray(data.branches) ? data.branches : [],
    rpmEmails: Array.isArray(data.rpmEmails) ? data.rpmEmails : [],
    widescreenBanners: Array.isArray(data.widescreenBanners) ? data.widescreenBanners : [],
    updatedAt: ts,
    updatedBy: by
  };

  const community = {
    prayerRequests: Array.isArray(data.prayerRequests) ? data.prayerRequests : [],
    swapRequests: Array.isArray(data.swapRequests) ? data.swapRequests : [],
    updatedAt: ts,
    updatedBy: by
  };

  const scheduleMonthById = new Map();
  const setlistMonthById = new Map();
  const services = {};

  function ensureMonthBucket(mk) {
    if (!services[mk]) {
      services[mk] = { monthKey: mk, schedules: [], setlists: {}, rundowns: {}, updatedAt: ts, updatedBy: by };
    }
    return services[mk];
  }

  (Array.isArray(data.schedules) ? data.schedules : []).forEach(sch => {
    const mk = extractMonthKeyFromSchedule(sch, fallbackMonth);
    scheduleMonthById.set(sch.id, mk);
    const effId = getEffectiveSetlistIdServer(sch);
    if (effId) setlistMonthById.set(effId, mk);
    ensureMonthBucket(mk).schedules.push(sch);
  });

  const activeFallbackMonth = Object.keys(services).sort().pop() || fallbackMonth;

  Object.entries(data.setlists || {}).forEach(([k, sl]) => {
    const mk = resolveRecordMonth(k, sl, scheduleMonthById, setlistMonthById, activeFallbackMonth);
    ensureMonthBucket(mk).setlists[k] = sl;
  });

  Object.entries(data.rundowns || {}).forEach(([k, rd]) => {
    const mk = resolveRecordMonth(k, rd, scheduleMonthById, setlistMonthById, activeFallbackMonth);
    ensureMonthBucket(mk).rundowns[k] = rd;
  });

  const months = Object.keys(services).sort();
  const serviceVersions = {};
  months.forEach(m => { serviceVersions[m] = ts; });

  const manifest = {
    version: 2,
    months,
    archivedMonths: [],
    versions: {
      core: ts,
      community: ts,
      services: serviceVersions
    },
    lastUpdated: ts,
    updatedBy: by
  };

  return { manifest, core, community, services };
}

function assembleStateFromV2(manifest, core, community, loadedServicesMap) {
  const schedules = [];
  const setlists = {};
  const rundowns = {};

  const sortedMonths = Object.keys(loadedServicesMap || {}).sort();
  sortedMonths.forEach(mk => {
    const svc = loadedServicesMap[mk];
    if (!svc) return;
    if (Array.isArray(svc.schedules)) schedules.push(...svc.schedules);
    if (svc.setlists && typeof svc.setlists === 'object') Object.assign(setlists, svc.setlists);
    if (svc.rundowns && typeof svc.rundowns === 'object') Object.assign(rundowns, svc.rundowns);
  });

  return {
    monthlyTheme: core?.monthlyTheme || null,
    schedules,
    setlists,
    rundowns,
    songBank: Array.isArray(core?.songBank) ? core.songBank : [],
    teamMembers: Array.isArray(core?.teamMembers) ? core.teamMembers : [],
    prayerRequests: Array.isArray(community?.prayerRequests) ? community.prayerRequests : [],
    swapRequests: Array.isArray(community?.swapRequests) ? community.swapRequests : [],
    servicePositions: Array.isArray(core?.servicePositions) ? core.servicePositions : [],
    branches: Array.isArray(core?.branches) ? core.branches : [],
    rpmEmails: Array.isArray(core?.rpmEmails) ? core.rpmEmails : [],
    widescreenBanners: Array.isArray(core?.widescreenBanners) ? core.widescreenBanners : [],
    lastUpdated: manifest?.lastUpdated || core?.updatedAt || new Date().toISOString(),
    updatedBy: manifest?.updatedBy || core?.updatedBy || 'RPM'
  };
}

// Notifikasi ke HP anggota yang baru diundang ke event. Tidak pernah membuat sinkron gagal.
async function pushNewInvites(oldByMonth, services, members) {
  try {
    const found = Object.keys(oldByMonth).flatMap(mk => newEventInvites(oldByMonth[mk], services?.[mk]?.schedules, members || []));
    if (!found.length) return;
    const store = await createR2Store();
    await Promise.race([notify(store, found.map(eventInviteJob)), new Promise(r => setTimeout(r, 8000))]);
  } catch (err) {
    console.error('Invite push error', err?.message);
  }
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,POST');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const R2_ACCOUNT_ID = (process.env.R2_ACCOUNT_ID || '').trim();
  const R2_ACCESS_KEY_ID = (process.env.R2_ACCESS_KEY_ID || '').trim();
  const R2_SECRET_ACCESS_KEY = (process.env.R2_SECRET_ACCESS_KEY || '').trim();
  const BUCKET = (process.env.R2_BUCKET_NAME || 'rp-mdc-vault').trim();

  const missingKeys = [];
  if (!R2_ACCOUNT_ID) missingKeys.push('R2_ACCOUNT_ID');
  if (!R2_ACCESS_KEY_ID) missingKeys.push('R2_ACCESS_KEY_ID');
  if (!R2_SECRET_ACCESS_KEY) missingKeys.push('R2_SECRET_ACCESS_KEY');

  let s3 = null;
  let initError = null;
  if (missingKeys.length === 0) {
    try {
      const { S3Client } = await import('@aws-sdk/client-s3');
      s3 = new S3Client({
        region: 'auto',
        endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
        credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY }
      });
    } catch (err) {
      initError = err.message;
      console.warn('AWS SDK S3 Client not initialized:', err.message);
    }
  }

  async function readJsonFromR2(key) {
    if (!s3) return null;
    try {
      const { GetObjectCommand } = await import('@aws-sdk/client-s3');
      const data = await s3.send(new GetObjectCommand({ Bucket: BUCKET, Key: key }));
      const str = await data.Body.transformToString();
      return JSON.parse(str);
    } catch {
      return null;
    }
  }

  async function writeJsonToR2(key, obj) {
    const { PutObjectCommand } = await import('@aws-sdk/client-s3');
    await s3.send(new PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      Body: JSON.stringify(obj, null, 2),
      ContentType: 'application/json'
    }));
  }

  async function writeSafetyBackups(snapshotObj) {
    if (!s3 || !snapshotObj) return;
    try {
      const { HeadObjectCommand, PutObjectCommand } = await import('@aws-sdk/client-s3');
      const bodyStr = JSON.stringify(snapshotObj, null, 2);
      await s3.send(new PutObjectCommand({ Bucket: BUCKET, Key: BACKUP_KEY, Body: bodyStr, ContentType: 'application/json' }));

      const dateTag = new Date().toISOString().slice(0, 10);
      const dailyKey = `backups/rp_master_data_${dateTag}.json`;
      let dailyExists = false;
      try { await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: dailyKey })); dailyExists = true; } catch { dailyExists = false; }
      if (!dailyExists) {
        await s3.send(new PutObjectCommand({ Bucket: BUCKET, Key: dailyKey, Body: bodyStr, ContentType: 'application/json' }));
      }

      const hourTag = new Date().toISOString().slice(0, 13).replace(/:/g, '');
      const hourlyKey = `backups/rp_master_data_${hourTag}.json`;
      let hourlyExists = false;
      try { await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: hourlyKey })); hourlyExists = true; } catch { hourlyExists = false; }
      if (!hourlyExists) {
        await s3.send(new PutObjectCommand({ Bucket: BUCKET, Key: hourlyKey, Body: bodyStr, ContentType: 'application/json' }));
      }
    } catch (bkErr) {
      console.warn('Backup warning (non-fatal):', bkErr.message);
    }
  }

  async function loadV2Bundle(includeMonths = []) {
    let manifest = await readJsonFromR2(V2_MANIFEST_KEY);
    if (!manifest) {
      const legacy = await readJsonFromR2(LEGACY_KEY);
      if (!legacy) return null;
      const split = splitMonolithIntoV2(legacy);
      return { manifest: split.manifest, core: split.core, community: split.community, services: split.services, isLegacyOrigin: true };
    }

    const archivedSet = new Set(Array.isArray(manifest.archivedMonths) ? manifest.archivedMonths : []);
    const extraSet = new Set((includeMonths || []).filter(m => /^\d{4}-\d{2}$/.test(m)));
    const targetMonths = (manifest.months || []).filter(m => !archivedSet.has(m) || extraSet.has(m));

    const [core, community, ...svcList] = await Promise.all([
      readJsonFromR2(V2_CORE_KEY),
      readJsonFromR2(V2_COMMUNITY_KEY),
      ...targetMonths.map(m => readJsonFromR2(v2ServiceKey(m)))
    ]);

    const services = {};
    targetMonths.forEach((m, idx) => {
      if (svcList[idx]) services[m] = svcList[idx];
    });
    return { manifest, core, community, services, isLegacyOrigin: false };
  }

  async function persistV2Split(split) {
    const writes = [
      writeJsonToR2(V2_CORE_KEY, split.core),
      writeJsonToR2(V2_COMMUNITY_KEY, split.community),
      ...Object.entries(split.services || {}).map(([mk, svc]) => writeJsonToR2(v2ServiceKey(mk), svc)),
      writeJsonToR2(V2_MANIFEST_KEY, split.manifest)
    ];
    await Promise.all(writes);
  }

  if (req.method === 'GET') {
    if (!s3) {
      return res.status(200).json({
        success: true,
        cloud: false,
        missingKeys,
        initError,
        message: missingKeys.length > 0
          ? `Running in Local Storage / Offline mode. Missing: ${missingKeys.join(', ')}`
          : `S3 init error: ${initError}`
      });
    }

    // Unduh cadangan lengkap (berisi data pribadi anggota): khusus RPM dengan sesi Google yang diverifikasi
    if (req.query?.action === 'export') {
      const email = String(readSessionEmail(req) || '').trim().toLowerCase();
      if (!email) return res.status(401).json({ success: false, code: 'LOGIN', message: 'Konfirmasi akun Google dulu.' });
      const [core, whitelist] = await Promise.all([readJsonFromR2(V2_CORE_KEY), readJsonFromR2(WHITELIST_KEY)]);
      if (!resolveAccess(email, core, whitelist).rpm) return res.status(403).json({ success: false, code: 'ROLE', message: 'Hanya RPM yang bisa mengunduh cadangan.' });
      try {
        const all = await collectAll({ s3, bucket: BUCKET });
        const day = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="rp-hub-cadangan-${day}.json"`);
        return res.status(200).send(JSON.stringify({ ...all, exportedBy: email }));
      } catch (err) {
        console.error('Export error', err?.message);
        return res.status(502).json({ success: false, message: 'Cadangan belum bisa dibuat. Coba lagi.' });
      }
    }

    const action = req.query?.action || '';
    const reqBackupKey = typeof req.query?.backupKey === 'string' ? req.query.backupKey.trim() : '';
    const reqMonth = typeof req.query?.month === 'string' ? req.query.month.trim() : '';

    if (action === 'listBackups') {
      try {
        const { ListObjectsV2Command } = await import('@aws-sdk/client-s3');
        const listRes = await s3.send(new ListObjectsV2Command({ Bucket: BUCKET, Prefix: 'backups/' }));
        const files = (listRes.Contents || [])
          .map(o => ({ key: o.Key, size: o.Size, lastModified: o.LastModified }))
          .sort((a, b) => new Date(b.lastModified || 0) - new Date(a.lastModified || 0));
        return res.status(200).json({ success: true, cloud: true, files });
      } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
      }
    }

    if (action === 'listShards') {
      try {
        const { ListObjectsV2Command } = await import('@aws-sdk/client-s3');
        const listRes = await s3.send(new ListObjectsV2Command({ Bucket: BUCKET, Prefix: 'v2/' }));
        const shards = (listRes.Contents || []).map(o => ({ key: o.Key, size: o.Size, lastModified: o.LastModified }));
        const manifest = await readJsonFromR2(V2_MANIFEST_KEY);
        return res.status(200).json({ success: true, cloud: true, manifest, shards });
      } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
      }
    }

    if (reqBackupKey || req.query?.backup === '1') {
      const targetKey = req.query?.backup === '1' ? BACKUP_KEY : reqBackupKey;
      const isAllowedKey = targetKey === LEGACY_KEY || targetKey === BACKUP_KEY || /^backups\/rp_master_data_[A-Za-z0-9_-]+\.json$/.test(targetKey);
      if (!isAllowedKey) {
        return res.status(400).json({ success: false, message: 'Invalid backupKey parameter.' });
      }
      const bakData = await readJsonFromR2(targetKey);
      if (!bakData) return res.status(404).json({ success: false, cloud: true, hasData: false, key: targetKey });
      return res.status(200).json({ success: true, cloud: true, hasData: true, key: targetKey, data: bakData });
    }

    if (reqMonth) {
      if (!/^\d{4}-\d{2}$/.test(reqMonth)) {
        return res.status(400).json({ success: false, message: 'Format month harus YYYY-MM.' });
      }
      let svcData = await readJsonFromR2(v2ServiceKey(reqMonth));
      if (!svcData) {
        const legacy = await readJsonFromR2(LEGACY_KEY);
        if (legacy) {
          const split = splitMonolithIntoV2(legacy);
          svcData = split.services[reqMonth] || null;
        }
      }
      if (!svcData) {
        return res.status(404).json({ success: false, cloud: true, hasData: false, monthKey: reqMonth });
      }
      return res.status(200).json({ success: true, cloud: true, hasData: true, monthKey: reqMonth, serviceData: svcData });
    }

    try {
      const includeMonths = typeof req.query?.includeMonths === 'string'
        ? req.query.includeMonths.split(',').map(s => s.trim()).filter(Boolean)
        : [];
      const bundle = await loadV2Bundle(includeMonths);
      if (!bundle) {
        return res.status(200).json({ success: true, cloud: true, hasData: false, message: 'Bucket connected. Initial file pending.' });
      }
      if (bundle.isLegacyOrigin && action === 'migrateV2') {
        await persistV2Split(bundle);
      }
      const assembled = assembleStateFromV2(bundle.manifest, bundle.core, bundle.community, bundle.services);
      return res.status(200).json({
        success: true,
        cloud: true,
        hasData: true,
        mode: 'v2',
        v2Meta: {
          months: bundle.manifest.months || [],
          archivedMonths: bundle.manifest.archivedMonths || [],
          versions: bundle.manifest.versions || {},
          loadedMonths: Object.keys(bundle.services || {}).sort()
        },
        data: assembled
      });
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  if (req.method === 'POST') {
    if (!s3) {
      return res.status(200).json({ success: true, cloud: false, message: 'Saved locally in browser only (R2 credentials not configured)' });
    }

    try {
      const rawPayload = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
      if (!rawPayload || typeof rawPayload !== 'object') {
        return res.status(400).json({ success: false, message: 'Payload tidak valid.' });
      }

      // Semua penulisan wajib sesi Google yang diverifikasi; identitas tidak diambil dari isi permintaan
      const sessionEmail = String(readSessionEmail(req) || '').trim().toLowerCase();
      if (!sessionEmail) {
        return res.status(401).json({ success: false, code: 'LOGIN', message: 'Konfirmasi akun Google dulu supaya perubahan bisa disimpan.' });
      }
      renewSession(req, res, sessionEmail);
      const whitelist = await readJsonFromR2(WHITELIST_KEY);
      const denied = () => res.status(403).json({ success: false, code: 'ROLE', message: 'Akun ini tidak berhak menyimpan perubahan ini.' });

      // Action 1: Migrate legacy monolith into v2 shards idempotently
      if (rawPayload.action === 'migrateV2') {
        let existingManifest = await readJsonFromR2(V2_MANIFEST_KEY);
        if (existingManifest) {
          return res.status(200).json({ success: true, cloud: true, alreadyMigrated: true, manifest: existingManifest });
        }
        const legacy = await readJsonFromR2(LEGACY_KEY);
        if (!legacy) {
          return res.status(404).json({ success: false, message: 'Tidak ada data master untuk dimigrasi.' });
        }
        if (!resolveAccess(sessionEmail, legacy, whitelist).rpm) return denied();
        const split = splitMonolithIntoV2(legacy);
        await persistV2Split(split);
        return res.status(200).json({ success: true, cloud: true, migrated: true, manifest: split.manifest });
      }

      // Action 2: Archive or Unarchive a service month (RPM authorization verified)
      if (rawPayload.action === 'archiveMonth' || rawPayload.action === 'unarchiveMonth') {
        const monthKey = typeof rawPayload.monthKey === 'string' ? rawPayload.monthKey.trim() : '';
        const requesterEmail = sessionEmail;
        if (!/^\d{4}-\d{2}$/.test(monthKey)) {
          return res.status(400).json({ success: false, message: 'Format monthKey harus YYYY-MM.' });
        }
        const bundle = await loadV2Bundle([monthKey]);
        if (!bundle) {
          return res.status(404).json({ success: false, message: 'Manifest data Cloud belum ditemukan.' });
        }
        if (bundle.isLegacyOrigin) {
          await persistV2Split(bundle);
        }
        const rpmList = (bundle.core?.rpmEmails || []).map(e => String(e).toLowerCase());
        const isAllowed = requesterEmail === SUPER_ADMIN_EMAIL.toLowerCase() || rpmList.includes(requesterEmail) || resolveAccess(requesterEmail, bundle.core, whitelist).rpm;
        if (!isAllowed) {
          return res.status(403).json({ success: false, message: 'Hanya RPM Admin yang dapat mengarsipkan atau memulihkan bulan.' });
        }

        const archived = new Set(Array.isArray(bundle.manifest.archivedMonths) ? bundle.manifest.archivedMonths : []);
        if (rawPayload.action === 'archiveMonth') archived.add(monthKey);
        else archived.delete(monthKey);

        bundle.manifest.archivedMonths = Array.from(archived).sort();
        bundle.manifest.lastUpdated = new Date().toISOString();
        bundle.manifest.updatedBy = requesterEmail;
        await writeJsonToR2(V2_MANIFEST_KEY, bundle.manifest);
        return res.status(200).json({
          success: true,
          cloud: true,
          archivedMonths: bundle.manifest.archivedMonths,
          months: bundle.manifest.months || []
        });
      }

      // Path A: Granular Modular Delta Sync (v2_delta)
      if (rawPayload.mode === 'v2_delta') {
        const { changes = {}, baseVersions = {}, forceOverwrite = false, includeMonths = [] } = rawPayload;
        const updatedBy = sessionEmail;
        const bundle = await loadV2Bundle(includeMonths);
        const nowIso = new Date().toISOString();
        const access = resolveAccess(sessionEmail, bundle?.core, whitelist);
        if (!access.known || (!bundle && !access.rpm) || (forceOverwrite && !access.rpm)) return denied();

        if (!bundle) {
          // Initialize from delta if brand new bucket
          const initialMonolith = {
            ...(changes.core || {}),
            ...(changes.community || {}),
            schedules: [],
            setlists: {},
            rundowns: {},
            lastUpdated: nowIso,
            updatedBy
          };
          Object.values(changes.services || {}).forEach(svc => {
            if (Array.isArray(svc.schedules)) initialMonolith.schedules.push(...svc.schedules);
            if (svc.setlists) Object.assign(initialMonolith.setlists, svc.setlists);
            if (svc.rundowns) Object.assign(initialMonolith.rundowns, svc.rundowns);
          });
          const split = splitMonolithIntoV2(initialMonolith, nowIso, updatedBy);
          await persistV2Split(split);
          await writeJsonToR2(LEGACY_KEY, initialMonolith);
          return res.status(200).json({
            success: true,
            cloud: true,
            mode: 'v2_delta',
            lastUpdated: nowIso,
            v2Meta: {
              months: split.manifest.months,
              archivedMonths: split.manifest.archivedMonths,
              versions: split.manifest.versions,
              loadedMonths: split.manifest.months
            }
          });
        }

        if (bundle.isLegacyOrigin) {
          await persistV2Split(bundle);
        }

        const manifest = bundle.manifest;
        manifest.versions = manifest.versions || { core: manifest.lastUpdated, community: manifest.lastUpdated, services: {} };
        manifest.versions.services = manifest.versions.services || {};

        // Check optimistic concurrency ONLY per changed module
        const conflictedModules = [];
        if (!forceOverwrite) {
          if (changes.core && manifest.versions.core && String(baseVersions.core || '') !== String(manifest.versions.core)) {
            conflictedModules.push('core');
          }
          if (changes.community && manifest.versions.community && String(baseVersions.community || '') !== String(manifest.versions.community)) {
            conflictedModules.push('community');
          }
          if (changes.services && typeof changes.services === 'object') {
            for (const mk of Object.keys(changes.services)) {
              const serverVer = manifest.versions.services[mk];
              const clientVer = baseVersions.services?.[mk];
              if (serverVer && String(clientVer || '') !== String(serverVer)) {
                conflictedModules.push('services:' + mk);
              }
            }
          }
        }

        if (conflictedModules.length > 0) {
          const extraNeed = Object.keys(changes.services || {});
          const freshBundle = await loadV2Bundle([...includeMonths, ...extraNeed]);
          const assembled = assembleStateFromV2(freshBundle.manifest, freshBundle.core, freshBundle.community, freshBundle.services);
          return res.status(409).json({
            success: false,
            code: 'VERSION_CONFLICT',
            conflictedModules,
            message: 'Ada pembaruan tim pada modul yang sama (' + conflictedModules.join(', ') + ').',
            latestData: assembled,
            v2Meta: {
              months: freshBundle.manifest.months || [],
              archivedMonths: freshBundle.manifest.archivedMonths || [],
              versions: freshBundle.manifest.versions || {},
              loadedMonths: Object.keys(freshBundle.services || {}).sort()
            }
          });
        }

        // Jadwal lama tiap bulan yang berubah: untuk batas hak tulis dan untuk mencari undangan event yang baru
        const oldSchedulesByMonth = {};
        if (changes.services && typeof changes.services === 'object') {
          for (const mk of Object.keys(changes.services)) {
            if (!/^\d{4}-\d{2}$/.test(mk)) continue;
            const prev = bundle.services?.[mk] || await readJsonFromR2(v2ServiceKey(mk));
            oldSchedulesByMonth[mk] = Array.isArray(prev?.schedules) ? prev.schedules : [];
          }
        }

        // Bagian yang bukan haknya dikembalikan ke isi server (bukan ditolak), supaya perubahan lain tetap tersimpan
        let adjusted = false;
        if (changes.core) {
          const g = guardCore(bundle.core, changes.core, access);
          changes.core = g.value;
          adjusted = adjusted || g.adjusted;
        }
        for (const mk of Object.keys(oldSchedulesByMonth)) {
          const svc = changes.services[mk];
          if (!svc || typeof svc !== 'object') continue;
          const g = guardSchedules(oldSchedulesByMonth[mk], svc.schedules, access);
          changes.services[mk] = { ...svc, schedules: g.value };
          adjusted = adjusted || g.adjusted;
        }

        // Empty-wipe guard on core
        if (changes.core && bundle.core && !forceOverwrite) {
          const hadMembers = Array.isArray(bundle.core.teamMembers) && bundle.core.teamMembers.length > 0;
          if (hadMembers && (!Array.isArray(changes.core.teamMembers) || changes.core.teamMembers.length === 0)) {
            return res.status(400).json({ success: false, code: 'EMPTY_PAYLOAD_BLOCKED', message: 'Penyimpanan diblokir karena data anggota kosong.' });
          }
        }

        const prevSnapshot = assembleStateFromV2(manifest, bundle.core, bundle.community, bundle.services);
        await writeSafetyBackups(prevSnapshot);

        const writes = [];
        if (changes.core) {
          const nextCore = { ...changes.core, updatedAt: nowIso, updatedBy };
          bundle.core = nextCore;
          manifest.versions.core = nowIso;
          writes.push(writeJsonToR2(V2_CORE_KEY, nextCore));
        }
        if (changes.community) {
          const nextComm = { ...changes.community, updatedAt: nowIso, updatedBy };
          bundle.community = nextComm;
          manifest.versions.community = nowIso;
          writes.push(writeJsonToR2(V2_COMMUNITY_KEY, nextComm));
        }
        if (changes.services && typeof changes.services === 'object') {
          const knownMonths = new Set(Array.isArray(manifest.months) ? manifest.months : []);
          const archivedSet = new Set(Array.isArray(manifest.archivedMonths) ? manifest.archivedMonths : []);
          for (const [mk, svcPayload] of Object.entries(changes.services)) {
            if (!/^\d{4}-\d{2}$/.test(mk)) continue;
            const nextSvc = {
              monthKey: mk,
              schedules: Array.isArray(svcPayload.schedules) ? svcPayload.schedules : [],
              setlists: svcPayload.setlists && typeof svcPayload.setlists === 'object' ? svcPayload.setlists : {},
              rundowns: svcPayload.rundowns && typeof svcPayload.rundowns === 'object' ? svcPayload.rundowns : {},
              updatedAt: nowIso,
              updatedBy
            };
            bundle.services[mk] = nextSvc;
            knownMonths.add(mk);
            // Unarchive automatically if someone actively edits an archived month
            if (archivedSet.has(mk) && (nextSvc.schedules.length > 0 || Object.keys(nextSvc.setlists).length > 0)) {
              archivedSet.delete(mk);
            }
            manifest.versions.services[mk] = nowIso;
            writes.push(writeJsonToR2(v2ServiceKey(mk), nextSvc));
          }
          manifest.months = Array.from(knownMonths).sort();
          manifest.archivedMonths = Array.from(archivedSet).sort();
        }

        manifest.lastUpdated = nowIso;
        manifest.updatedBy = updatedBy;
        writes.push(writeJsonToR2(V2_MANIFEST_KEY, manifest));

        // Keep legacy key mirrored with active assembled state so legacy callers stay consistent
        const nextAssembled = assembleStateFromV2(manifest, bundle.core, bundle.community, bundle.services);
        writes.push(writeJsonToR2(LEGACY_KEY, nextAssembled));

        await Promise.all(writes);
        await pushNewInvites(oldSchedulesByMonth, changes.services, bundle.core?.teamMembers);
        return res.status(200).json({
          success: true,
          cloud: true,
          mode: 'v2_delta',
          lastUpdated: nowIso,
          adjusted,
          v2Meta: {
            months: manifest.months || [],
            archivedMonths: manifest.archivedMonths || [],
            versions: manifest.versions || {},
            loadedMonths: Object.keys(bundle.services || {}).sort()
          },
          message: 'Changed module(s) synced to Cloudflare R2 successfully'
        });
      }

      // Path B: Legacy Full-Snapshot POST (for older clients / recovery tools)
      const { baseUpdatedAt, forceOverwrite, ...rawClean } = rawPayload;
      const existingBundle = await loadV2Bundle();
      const existingData = existingBundle
        ? assembleStateFromV2(existingBundle.manifest, existingBundle.core, existingBundle.community, existingBundle.services)
        : await readJsonFromR2(LEGACY_KEY);
      const fullAccess = resolveAccess(sessionEmail, existingData, whitelist);
      if (!fullAccess.known || (!existingData && !fullAccess.rpm) || (forceOverwrite && !fullAccess.rpm)) return denied();
      let cleanPayload = { ...rawClean, updatedBy: sessionEmail };
      if (existingData) {
        cleanPayload = guardCore(existingData, cleanPayload, fullAccess).value;
        cleanPayload.schedules = guardSchedules(existingData.schedules || [], cleanPayload.schedules, fullAccess).value;
      }

      if (existingData && existingData.lastUpdated && !forceOverwrite) {
        if (!baseUpdatedAt) {
          return res.status(409).json({
            success: false,
            code: 'STALE_CLIENT',
            message: 'Browser belum memuat versi Cloud terbaru sebelum menulis.',
            latestData: existingData
          });
        }
        if (String(baseUpdatedAt) !== String(existingData.lastUpdated)) {
          return res.status(409).json({
            success: false,
            code: 'VERSION_CONFLICT',
            message: 'Ada pembaruan data lebih baru di Cloud.',
            latestData: existingData
          });
        }
      }

      if (existingData && !forceOverwrite) {
        const hadSchedules = Array.isArray(existingData.schedules) && existingData.schedules.length > 0;
        const hadMembers = Array.isArray(existingData.teamMembers) && existingData.teamMembers.length > 0;
        if ((hadSchedules && (!Array.isArray(cleanPayload.schedules) || cleanPayload.schedules.length === 0)) ||
            (hadMembers && (!Array.isArray(cleanPayload.teamMembers) || cleanPayload.teamMembers.length === 0))) {
          return res.status(400).json({
            success: false,
            code: 'EMPTY_PAYLOAD_BLOCKED',
            message: 'Penyimpanan diblokir karena data jadwal/anggota kosong.',
            latestData: existingData
          });
        }
      }

      const newLastUpdated = cleanPayload.lastUpdated || new Date().toISOString();
      cleanPayload.lastUpdated = newLastUpdated;

      if (existingData) {
        await writeSafetyBackups(existingData);
      }

      const split = splitMonolithIntoV2(cleanPayload, newLastUpdated, cleanPayload.updatedBy || 'RPM');
      if (existingBundle?.manifest?.archivedMonths) {
        split.manifest.archivedMonths = existingBundle.manifest.archivedMonths.filter(m => !split.services[m]);
      }
      await Promise.all([
        persistV2Split(split),
        writeJsonToR2(LEGACY_KEY, cleanPayload)
      ]);

      return res.status(200).json({
        success: true,
        cloud: true,
        mode: 'v2',
        lastUpdated: newLastUpdated,
        v2Meta: {
          months: split.manifest.months,
          archivedMonths: split.manifest.archivedMonths,
          versions: split.manifest.versions,
          loadedMonths: split.manifest.months
        },
        message: 'Data synced to Cloudflare R2 successfully'
      });
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  return res.status(405).json({ message: 'Method Not Allowed' });
}
