/**
 * Cadangan lengkap seluruh data aplikasi (bukan hanya jadwal & anggota):
 * semua berkas JSON di bucket kecuali salinan cadangan itu sendiri, cermin data lama, status online, dan langganan notifikasi.
 * Gambar (banner, foto, dresscode) tidak ikut karena tidak pernah diubah setelah diunggah.
 *
 * - runDailyBackup(): dipanggil cron harian; menulis backups/full/YYYY-MM-DD.json sekali per hari.
 * - collectAll(): isi cadangan saat ini, juga dipakai untuk tombol "Unduh cadangan" (khusus RPM).
 */
const SKIP = [/^backups\//, /^rp_master_data(_backup)?\.json$/, /^rp_online_presence\.json$/, /^v2\/push\//];

export async function r2Client() {
  const env = k => (process.env[k] || '').trim();
  if (!env('R2_ACCOUNT_ID') || !env('R2_ACCESS_KEY_ID') || !env('R2_SECRET_ACCESS_KEY')) return null;
  const { S3Client } = await import('@aws-sdk/client-s3');
  const s3 = new S3Client({ region: 'auto', endpoint: `https://${env('R2_ACCOUNT_ID')}.r2.cloudflarestorage.com`, credentials: { accessKeyId: env('R2_ACCESS_KEY_ID'), secretAccessKey: env('R2_SECRET_ACCESS_KEY') } });
  return { s3, bucket: env('R2_BUCKET_NAME') || 'rp-mdc-vault' };
}

export async function collectAll({ s3, bucket }) {
  const { ListObjectsV2Command, GetObjectCommand } = await import('@aws-sdk/client-s3');
  const keys = [];
  let token;
  do {
    const r = await s3.send(new ListObjectsV2Command({ Bucket: bucket, ContinuationToken: token }));
    for (const o of r.Contents || []) if (o.Key.endsWith('.json') && !SKIP.some(re => re.test(o.Key))) keys.push(o.Key);
    token = r.IsTruncated ? r.NextContinuationToken : undefined;
  } while (token);
  const files = {};
  for (let i = 0; i < keys.length; i += 8) {
    await Promise.all(keys.slice(i, i + 8).map(async Key => {
      const o = await s3.send(new GetObjectCommand({ Bucket: bucket, Key }));
      const text = await o.Body.transformToString();
      try { files[Key] = JSON.parse(text); } catch { files[Key] = text; }
    }));
  }
  return { app: 'ROYAL PRIESTHOOD Digital HUB', createdAt: new Date().toISOString(), fileCount: keys.length, files };
}

export async function runDailyBackup(client) {
  client = client || await r2Client();
  if (!client) return { skipped: 'R2' };
  const { HeadObjectCommand, PutObjectCommand } = await import('@aws-sdk/client-s3');
  const day = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
  const Key = `backups/full/${day}.json`;
  try { await client.s3.send(new HeadObjectCommand({ Bucket: client.bucket, Key })); return { key: Key, existed: true }; } catch {}
  const all = await collectAll(client);
  await client.s3.send(new PutObjectCommand({ Bucket: client.bucket, Key, Body: JSON.stringify(all), ContentType: 'application/json' }));
  return { key: Key, files: all.fileCount };
}
