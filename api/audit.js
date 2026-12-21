/**
 * Vercel Serverless Function: /api/audit
 * Tracing aktivitas user, riwayat masuk, efektivitas penggunaan, dan feedback untuk Super Admin.
 */

import { readSessionEmail } from './_session.js';

const SUPER_ADMIN_EMAIL = 'franky.k.nugroho@gmail.com';
const MAX_EVENTS_PER_MONTH = 2500;
const MAX_FEEDBACK_ITEMS = 1000;

if (!globalThis.__rpAuditMemStore) {
  globalThis.__rpAuditMemStore = { eventsByMonth: {}, feedback: [] };
}

function parseBodySafe(rawBody) {
  if (!rawBody) return {};
  if (typeof rawBody === 'object') return rawBody;
  if (typeof rawBody === 'string') {
    try {
      return JSON.parse(rawBody);
    } catch {
      return {};
    }
  }
  return {};
}

function getMonthKey(date = new Date()) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function isSuperAdminEmail(email) {
  return String(email || '').trim().toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase();
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,POST');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');

  if (req.method === 'OPTIONS') return res.status(200).end();

  const R2_ACCOUNT_ID = (process.env.R2_ACCOUNT_ID || '').trim();
  const R2_ACCESS_KEY_ID = (process.env.R2_ACCESS_KEY_ID || '').trim();
  const R2_SECRET_ACCESS_KEY = (process.env.R2_SECRET_ACCESS_KEY || '').trim();
  const BUCKET = (process.env.R2_BUCKET_NAME || 'rp-mdc-vault').trim() || 'rp-mdc-vault';

  let s3 = null;
  if (R2_ACCOUNT_ID && R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY) {
    try {
      const { S3Client } = await import('@aws-sdk/client-s3');
      s3 = new S3Client({
        region: 'auto',
        endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
        credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY }
      });
    } catch (err) {
      console.warn('Audit S3 init fallback to memory:', err.message);
    }
  }

  async function readJson(key, fallback) {
    if (!s3) return fallback;
    try {
      const { GetObjectCommand } = await import('@aws-sdk/client-s3');
      const data = await s3.send(new GetObjectCommand({ Bucket: BUCKET, Key: key }));
      const str = await data.Body.transformToString();
      return JSON.parse(str);
    } catch {
      return fallback;
    }
  }

  async function writeJson(key, value) {
    if (!s3) return false;
    try {
      const { PutObjectCommand } = await import('@aws-sdk/client-s3');
      await s3.send(new PutObjectCommand({
        Bucket: BUCKET,
        Key: key,
        Body: JSON.stringify(value),
        ContentType: 'application/json'
      }));
      return true;
    } catch (err) {
      console.warn('Audit R2 write warning:', err.message);
      return false;
    }
  }

  if (req.method === 'GET') {
    // Hanya sesi Google Super Admin yang diverifikasi; email di alamat permintaan tidak dipercaya
    const requesterEmail = String(readSessionEmail(req) || '').trim().toLowerCase();
    if (!isSuperAdminEmail(requesterEmail)) {
      return res.status(requesterEmail ? 403 : 401).json({
        success: false, code: requesterEmail ? 'ROLE' : 'LOGIN',
        message: 'Akses ditolak: Hanya Super Admin yang dapat melihat tracing & dashboard penggunaan.'
      });
    }

    const reqMonth = /^\d{4}-\d{2}$/.test(String(req.query?.month || ''))
      ? String(req.query.month)
      : getMonthKey();

    const eventsKey = `v2/audit/events-${reqMonth}.json`;
    const feedbackKey = 'v2/audit/feedback.json';

    const memEvents = globalThis.__rpAuditMemStore.eventsByMonth[reqMonth] || [];
    const memFeedback = globalThis.__rpAuditMemStore.feedback || [];

    const [eventsRaw, feedbackRaw] = await Promise.all([
      readJson(eventsKey, memEvents),
      readJson(feedbackKey, memFeedback)
    ]);

    const events = Array.isArray(eventsRaw) ? eventsRaw : [];
    const feedback = Array.isArray(feedbackRaw) ? feedbackRaw : [];

    return res.status(200).json({
      success: true,
      cloud: !!s3,
      month: reqMonth,
      events,
      feedback,
      serverTime: Date.now()
    });
  }

  if (req.method === 'POST') {
    const body = parseBodySafe(req.body);
    const mode = String(body.action || 'event').toLowerCase();
    const email = String(body.email || '').trim().toLowerCase();

    if (mode === 'feedback') {
      const message = String(body.message || '').trim();
      if (!email || !message) {
        return res.status(400).json({ success: false, message: 'Email dan pesan feedback wajib diisi.' });
      }
      const feedbackKey = 'v2/audit/feedback.json';
      const existing = await readJson(feedbackKey, globalThis.__rpAuditMemStore.feedback || []);
      const list = Array.isArray(existing) ? existing : [];
      const item = {
        id: `fb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        at: new Date().toISOString(),
        email,
        name: String(body.name || email.split('@')[0]).slice(0, 80),
        nickname: String(body.nickname || body.name || email.split('@')[0]).slice(0, 40),
        role: String(body.role || 'GENERAL').slice(0, 24),
        category: String(body.category || 'Saran / Ide Fitur').slice(0, 48),
        rating: Math.min(5, Math.max(1, Number(body.rating) || 5)),
        message: message.slice(0, 1500),
        page: String(body.page || 'schedule').slice(0, 32),
        device: String(body.device || 'Desktop').slice(0, 24),
        status: 'open',
        adminNote: '',
        updatedAt: ''
      };
      const next = [item, ...list].slice(0, MAX_FEEDBACK_ITEMS);
      globalThis.__rpAuditMemStore.feedback = next;
      const saved = await writeJson(feedbackKey, next);
      return res.status(200).json({ success: true, cloud: saved, item });
    }

    if (mode === 'feedback_status') {
      const sessionEmail = String(readSessionEmail(req) || '').trim().toLowerCase();
      if (!isSuperAdminEmail(sessionEmail)) {
        return res.status(sessionEmail ? 403 : 401).json({ success: false, code: sessionEmail ? 'ROLE' : 'LOGIN', message: 'Hanya Super Admin yang dapat memperbarui status feedback.' });
      }
      const id = String(body.id || '').trim();
      const status = ['open', 'reviewed', 'resolved', 'delete'].includes(String(body.status))
        ? String(body.status)
        : 'reviewed';
      const feedbackKey = 'v2/audit/feedback.json';
      const existing = await readJson(feedbackKey, globalThis.__rpAuditMemStore.feedback || []);
      let list = Array.isArray(existing) ? existing : [];
      if (status === 'delete') {
        list = list.filter(x => x && x.id !== id);
      } else {
        list = list.map(x => (x && x.id === id)
          ? { ...x, status, adminNote: String(body.adminNote ?? x.adminNote ?? '').slice(0, 400), updatedAt: new Date().toISOString() }
          : x);
      }
      globalThis.__rpAuditMemStore.feedback = list;
      const saved = await writeJson(feedbackKey, list);
      return res.status(200).json({ success: true, cloud: saved, feedback: list });
    }

    // Default: log user activity / login event
    if (!email) {
      return res.status(400).json({ success: false, message: 'Email wajib diisi untuk pencatatan aktivitas.' });
    }

    const monthKey = getMonthKey();
    const eventsKey = `v2/audit/events-${monthKey}.json`;
    const existing = await readJson(eventsKey, globalThis.__rpAuditMemStore.eventsByMonth[monthKey] || []);
    const list = Array.isArray(existing) ? existing : [];

    const ev = {
      id: `ev_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      at: new Date().toISOString(),
      email,
      name: String(body.name || email.split('@')[0]).slice(0, 80),
      nickname: String(body.nickname || body.name || email.split('@')[0]).slice(0, 40),
      role: String(body.role || 'GENERAL').slice(0, 24),
      type: String(body.type || 'other').slice(0, 32),
      detail: String(body.detail || '').slice(0, 200),
      target: String(body.target || '').slice(0, 120),
      tab: String(body.tab || 'schedule').slice(0, 32),
      device: String(body.device || 'Desktop').slice(0, 24)
    };

    const next = [ev, ...list].slice(0, MAX_EVENTS_PER_MONTH);
    globalThis.__rpAuditMemStore.eventsByMonth[monthKey] = next;
    const saved = await writeJson(eventsKey, next);

    return res.status(200).json({ success: true, cloud: saved });
  }

  return res.status(405).json({ success: false, message: 'Method Not Allowed' });
}
