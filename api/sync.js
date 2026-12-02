/**
 * Vercel Serverless Function: /api/sync
 * Sinkronisasi Master Data Royal Priesthood (Schedules, Setlists, Edifikasi, Team Members, SwapRequests, dll.)
 * ke Cloudflare R2 Storage dengan proteksi anti-cache, anti-overwrite stale client, dan backup otomatis.
 */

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
  const R2_BUCKET_NAME = (process.env.R2_BUCKET_NAME || 'rp-mdc-vault').trim();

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
        credentials: {
          accessKeyId: R2_ACCESS_KEY_ID,
          secretAccessKey: R2_SECRET_ACCESS_KEY,
        },
      });
    } catch (err) {
      initError = err.message;
      console.warn('AWS SDK S3 Client not initialized:', err.message);
    }
  }

  const BUCKET = R2_BUCKET_NAME || 'rp-mdc-vault';
  const KEY = 'rp_master_data.json';
  const BACKUP_KEY = 'rp_master_data_backup.json';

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
    const action = req.query?.action || '';
    const reqBackupKey = typeof req.query?.backupKey === 'string' ? req.query.backupKey.trim() : '';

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

    let targetKey = req.query?.backup === '1' ? BACKUP_KEY : KEY;
    if (reqBackupKey) {
      const isAllowedKey = reqBackupKey === KEY || reqBackupKey === BACKUP_KEY || /^backups\/rp_master_data_[A-Za-z0-9_-]+\.json$/.test(reqBackupKey);
      if (!isAllowedKey) {
        return res.status(400).json({ success: false, message: 'Invalid backupKey parameter.' });
      }
      targetKey = reqBackupKey;
    }

    try {
      const { GetObjectCommand } = await import('@aws-sdk/client-s3');
      const data = await s3.send(new GetObjectCommand({ Bucket: BUCKET, Key: targetKey }));
      const str = await data.Body.transformToString();
      return res.status(200).json({ success: true, cloud: true, hasData: true, key: targetKey, data: JSON.parse(str) });
    } catch (err) {
      return res.status(200).json({ success: true, cloud: true, hasData: false, key: targetKey, message: 'Bucket connected. Initial file pending.', error: err.message });
    }
  }

  if (req.method === 'POST') {
    if (!s3) {
      return res.status(200).json({ success: true, cloud: false, message: 'Saved locally in browser only (R2 credentials not configured)' });
    }
    try {
      const rawPayload = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
      const { baseUpdatedAt, forceOverwrite, ...cleanPayload } = rawPayload;

      if (!cleanPayload || typeof cleanPayload !== 'object') {
        return res.status(400).json({ success: false, message: 'Payload tidak valid.' });
      }

      const existingData = await readJsonFromR2(KEY);

      // Guard 1: Prevent stale/unloaded client from blindly overwriting existing cloud data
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

      // Guard 2: Prevent wiping core arrays with empty payload accidentally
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

      const { PutObjectCommand, HeadObjectCommand } = await import('@aws-sdk/client-s3');

      // Rolling backup of previous cloud state before overwriting
      if (existingData) {
        try {
          await s3.send(new PutObjectCommand({
            Bucket: BUCKET,
            Key: BACKUP_KEY,
            Body: JSON.stringify(existingData, null, 2),
            ContentType: 'application/json',
          }));
          const dateTag = new Date().toISOString().slice(0, 10);
          const dailyKey = `backups/rp_master_data_${dateTag}.json`;
          let dailyExists = false;
          try {
            await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: dailyKey }));
            dailyExists = true;
          } catch {
            dailyExists = false;
          }
          if (!dailyExists) {
            await s3.send(new PutObjectCommand({
              Bucket: BUCKET,
              Key: dailyKey,
              Body: JSON.stringify(existingData, null, 2),
              ContentType: 'application/json',
            }));
          }
          // Hourly rolling safety snapshot (max 1 write per hour)
          const hourTag = new Date().toISOString().slice(0, 13).replace(/:/g, '');
          const hourlyKey = `backups/rp_master_data_${hourTag}.json`;
          let hourlyExists = false;
          try {
            await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: hourlyKey }));
            hourlyExists = true;
          } catch {
            hourlyExists = false;
          }
          if (!hourlyExists) {
            await s3.send(new PutObjectCommand({
              Bucket: BUCKET,
              Key: hourlyKey,
              Body: JSON.stringify(existingData, null, 2),
              ContentType: 'application/json',
            }));
          }
        } catch (bkErr) {
          console.warn('Backup warning (non-fatal):', bkErr.message);
        }
      }

      await s3.send(new PutObjectCommand({
        Bucket: BUCKET,
        Key: KEY,
        Body: JSON.stringify(cleanPayload, null, 2),
        ContentType: 'application/json',
      }));
      return res.status(200).json({
        success: true,
        cloud: true,
        lastUpdated: newLastUpdated,
        message: 'Data synced to Cloudflare R2 successfully'
      });
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  return res.status(405).json({ message: 'Method Not Allowed' });
}
