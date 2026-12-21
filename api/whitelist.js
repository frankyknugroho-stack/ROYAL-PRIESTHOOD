/**
 * Vercel Serverless Function: /api/whitelist
 * Terhubung ke Cloudflare R2 Bucket / KV Store untuk Whitelist Gatekeeper
 */

// Super Admin yang berhak memodifikasi whitelist
import { readSessionEmail, renewSession } from './_session.js';
import { resolveAccess } from './_access.js';

const SUPER_ADMIN_EMAIL = 'franky.k.nugroho@gmail.com';

// Default master fallback whitelist jika Cloudflare R2 belum disetup
const DEFAULT_WHITELIST = [
  { email: 'franky.k.nugroho@gmail.com', name: 'Franky K. Nugroho', role: 'RPM', addedAt: '2026-11-01' },
  { email: 'agie@mdcsurabaya.org', name: 'Agie', role: 'WL_MD', addedAt: '2026-11-01' },
  { email: 'ronald@mdcsurabaya.org', name: 'Ronald', role: 'WL_MD', addedAt: '2026-11-01' },
  { email: 'cindy@mdcsurabaya.org', name: 'Cindy', role: 'GENERAL', addedAt: '2026-11-01' }
];

export default async function handler(req, res) {
  // CORS & Anti-Cache Headers
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  // Cek apakah kredensial Cloudflare R2 tersedia di environment variables
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME } = process.env;

  let s3 = null;
  if (R2_ACCOUNT_ID && R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY) {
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
      console.warn('AWS SDK S3 Client not initialized:', err.message);
    }
  }

  const BUCKET = R2_BUCKET_NAME || 'rp-mdc-vault';
  const KEY = 'cdm_vault_whitelist.json';

  // Helper untuk membaca dari Cloudflare R2. Daftar bawaan hanya dipakai bila berkasnya memang belum ada;
  // gangguan baca lain harus gagal supaya whitelist yang tersimpan tidak tertimpa daftar bawaan.
  async function readJson(Key) {
    const { GetObjectCommand } = await import('@aws-sdk/client-s3');
    try {
      const data = await s3.send(new GetObjectCommand({ Bucket: BUCKET, Key }));
      return JSON.parse(await data.Body.transformToString());
    } catch (err) {
      if (err?.name === 'NoSuchKey' || err?.$metadata?.httpStatusCode === 404) return null;
      throw err;
    }
  }
  async function getWhitelistData() {
    if (!s3) return DEFAULT_WHITELIST;
    const list = await readJson(KEY);
    return Array.isArray(list) ? list : DEFAULT_WHITELIST;
  }

  // Helper untuk menulis ke Cloudflare R2
  async function saveWhitelistData(list) {
    if (!s3) return false;
    try {
      const { PutObjectCommand } = await import('@aws-sdk/client-s3');
      await s3.send(new PutObjectCommand({
        Bucket: BUCKET,
        Key: KEY,
        Body: JSON.stringify(list, null, 2),
        ContentType: 'application/json',
      }));
      return true;
    } catch (err) {
      console.error('R2 write error:', err.message);
      return false;
    }
  }

  // Identitas dari sesi Google yang diverifikasi. RPM melihat seluruh daftar; anggota hanya datanya sendiri.
  const sessionEmail = String(readSessionEmail(req) || '').trim().toLowerCase();
  if (sessionEmail) renewSession(req, res, sessionEmail);
  let list, core = null;
  try {
    list = await getWhitelistData();
    if (s3 && sessionEmail) core = await readJson('v2/core.json');
  } catch (err) {
    console.error('Whitelist read error:', err?.name, err?.message);
    return res.status(503).json({ success: false, message: 'Whitelist sedang tidak bisa dibuka. Coba lagi.' });
  }
  const access = resolveAccess(sessionEmail, core, list);

  if (req.method === 'GET') {
    const visible = access.rpm ? list : list.filter(x => sessionEmail && String(x.email || '').toLowerCase() === sessionEmail);
    return res.status(200).json({ success: true, count: visible.length, whitelist: visible, full: access.rpm });
  }

  if (req.method === 'POST') {
    const { action, email, name, role } = req.body || {};
    if (!sessionEmail) {
      return res.status(401).json({ success: false, code: 'LOGIN', message: 'Konfirmasi akun Google dulu.' });
    }
    if (!access.rpm) {
      return res.status(403).json({ success: false, code: 'ROLE', message: 'Hanya Super Admin atau RPM yang berhak mengelola whitelist.' });
    }
    if (role && !['RPM', 'WL', 'MD', 'WL_MD', 'SERVICE_COORD', 'GENERAL', 'GUEST'].concat(sessionEmail === SUPER_ADMIN_EMAIL ? ['SUPER_ADMIN'] : []).includes(role)) {
      return res.status(400).json({ success: false, message: 'Peran tidak valid.' });
    }

    if (action === 'add') {
      if (!email) return res.status(400).json({ success: false, message: 'Email wajib diisi.' });
      const { nickname, positions, branches } = req.body || {};
      const lower = email.trim().toLowerCase();
      const existing = list.find(x => x.email.toLowerCase() === lower);
      if (existing) {
        if (name) existing.name = name.trim();
        if (nickname) existing.nickname = nickname.trim();
        if (role) existing.role = role;
        if (positions) existing.positions = Array.isArray(positions) ? positions : [positions];
        if (branches) existing.branches = Array.isArray(branches) ? branches : [branches];
      } else {
        list.push({
          email: lower,
          name: name ? name.trim() : lower.split('@')[0],
          nickname: nickname ? nickname.trim() : (name ? name.trim().split(' ')[0] : lower.split('@')[0]),
          role: role || 'GENERAL',
          positions: Array.isArray(positions) ? positions : (positions ? [positions] : ['Singers']),
          branches: Array.isArray(branches) ? branches : (branches ? [branches] : ['putat', 'cw']),
          addedAt: new Date().toISOString()
        });
      }
      await saveWhitelistData(list);
      return res.status(200).json({ success: true, message: `Email ${lower} berhasil ditambahkan ke Cloud Whitelist.`, whitelist: list });
    }

    if (action === 'remove') {
      if (!email) return res.status(400).json({ success: false, message: 'Email wajib diisi.' });
      const lower = email.trim().toLowerCase();
      if (lower === SUPER_ADMIN_EMAIL.toLowerCase()) {
        return res.status(400).json({ success: false, message: 'Super Admin tidak dapat dihapus.' });
      }
      list = list.filter(x => x.email.toLowerCase() !== lower);
      await saveWhitelistData(list);
      return res.status(200).json({ success: true, message: `Email ${lower} berhasil dihapus.`, whitelist: list });
    }

    return res.status(400).json({ success: false, message: 'Action tidak valid.' });
  }

  return res.status(405).json({ message: 'Method Not Allowed' });
}
