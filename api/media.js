/**
 * Vercel Serverless Function: /api/media
 * Menyimpan & menyajikan file gambar/media (banner, dresscode, avatar, materi)
 * langsung dari Cloudflare R2 Object Storage agar master JSON tetap ringan (< 200 KB).
 */

import { readSessionEmail } from './_session.js';
import { resolveAccess, WHITELIST_KEY } from './_access.js';

const ALLOWED_FOLDERS = new Set(['banners', 'dresscode', 'avatars', 'edifikasi', 'people', 'general']);
const EXT_TO_MIME = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  pdf: 'application/pdf'
};
const MIME_TO_EXT = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'application/pdf': 'pdf'
};

async function createR2Client() {
  const accountId = (process.env.R2_ACCOUNT_ID || '').trim();
  const accessKeyId = (process.env.R2_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = (process.env.R2_SECRET_ACCESS_KEY || '').trim();
  const bucket = (process.env.R2_BUCKET_NAME || 'rp-mdc-vault').trim();
  if (!accountId || !accessKeyId || !secretAccessKey) {
    return { s3: null, bucket };
  }
  const { S3Client } = await import('@aws-sdk/client-s3');
  const s3 = new S3Client({
    region: 'auto',
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey }
  });
  return { s3, bucket };
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,POST');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  let r2;
  try {
    r2 = await createR2Client();
  } catch (err) {
    return res.status(500).json({ success: false, message: 'R2 init error: ' + err.message });
  }

  if (req.method === 'GET') {
    const key = typeof req.query?.key === 'string' ? req.query.key.trim() : '';
    if (!/^media\/[a-z0-9_-]+\/[a-zA-Z0-9._-]+$/.test(key)) {
      return res.status(400).json({ success: false, message: 'Invalid media key.' });
    }
    if (!r2.s3) {
      return res.status(503).json({ success: false, message: 'R2 storage not configured.' });
    }
    try {
      const { GetObjectCommand } = await import('@aws-sdk/client-s3');
      const obj = await r2.s3.send(new GetObjectCommand({ Bucket: r2.bucket, Key: key }));
      const ext = key.split('.').pop().toLowerCase();
      const contentType = obj.ContentType || EXT_TO_MIME[ext] || 'application/octet-stream';
      const bytes = await obj.Body.transformToByteArray();
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      return res.status(200).send(Buffer.from(bytes));
    } catch (err) {
      return res.status(404).json({ success: false, message: 'Media not found.' });
    }
  }

  if (req.method === 'POST') {
    res.setHeader('Cache-Control', 'no-store');
    const payload = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const dataUrl = typeof payload.dataUrl === 'string' ? payload.dataUrl.trim() : '';
    const folderRaw = typeof payload.folder === 'string' ? payload.folder.trim().toLowerCase() : 'general';
    const folder = ALLOWED_FOLDERS.has(folderRaw) ? folderRaw : 'general';

    if (!dataUrl) {
      return res.status(400).json({ success: false, message: 'dataUrl wajib diisi.' });
    }

    if (!r2.s3) {
      return res.status(200).json({ success: true, cloud: false, url: dataUrl });
    }

    // Hanya anggota terdaftar dengan sesi Google yang diverifikasi yang boleh mengunggah
    const sessionEmail = String(readSessionEmail(req) || '').trim().toLowerCase();
    if (!sessionEmail) {
      return res.status(401).json({ success: false, code: 'LOGIN', message: 'Konfirmasi akun Google dulu supaya gambar bisa diunggah.' });
    }
    const readJson = async Key => {
      try {
        const { GetObjectCommand } = await import('@aws-sdk/client-s3');
        const o = await r2.s3.send(new GetObjectCommand({ Bucket: r2.bucket, Key }));
        return JSON.parse(await o.Body.transformToString());
      } catch { return null; }
    };
    const [core, whitelist] = await Promise.all([readJson('v2/core.json'), readJson(WHITELIST_KEY)]);
    if (!resolveAccess(sessionEmail, core, whitelist).known) {
      return res.status(403).json({ success: false, code: 'ROLE', message: 'Akun ini belum terdaftar di RP TEAM.' });
    }

    const match = /^data:([a-zA-Z0-9.+/-]+);base64,([\s\S]+)$/.exec(dataUrl);
    if (!match) {
      return res.status(400).json({ success: false, message: 'Format dataUrl tidak valid.' });
    }

    const mime = match[1].toLowerCase();
    const ext = MIME_TO_EXT[mime];
    if (!ext) {
      return res.status(400).json({ success: false, message: 'Tipe file tidak didukung (' + mime + ').' });
    }

    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length > 3.8 * 1024 * 1024) {
      return res.status(413).json({ success: false, message: 'Ukuran file melebihi batas 3.8 MB.' });
    }

    const { default: crypto } = await import('crypto');
    const hash = crypto.createHash('sha256').update(buffer).digest('hex').slice(0, 24);
    const key = `media/${folder}/${hash}.${ext}`;
    const publicUrl = `/api/media?key=${encodeURIComponent(key)}`;

    try {
      const { HeadObjectCommand, PutObjectCommand } = await import('@aws-sdk/client-s3');
      let exists = false;
      try {
        await r2.s3.send(new HeadObjectCommand({ Bucket: r2.bucket, Key: key }));
        exists = true;
      } catch {
        exists = false;
      }

      if (!exists) {
        await r2.s3.send(new PutObjectCommand({
          Bucket: r2.bucket,
          Key: key,
          Body: buffer,
          ContentType: mime,
          CacheControl: 'public, max-age=31536000, immutable'
        }));
      }

      return res.status(200).json({
        success: true,
        cloud: true,
        deduped: exists,
        key,
        url: publicUrl,
        size: buffer.length
      });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  return res.status(405).json({ message: 'Method Not Allowed' });
}
