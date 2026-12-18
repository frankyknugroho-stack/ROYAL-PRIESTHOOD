/** Vercel Serverless Function: /api/session, membuat dan menghapus sesi login yang diverifikasi Google. */
import { buildSessionCookie, CLEAR_COOKIE, readSessionEmail, verifyGoogleAccessToken } from './_session.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET') return res.status(200).json({ success: true, active: !!readSessionEmail(req) });
  if (req.method === 'DELETE') {
    res.setHeader('Set-Cookie', CLEAR_COOKIE);
    return res.status(200).json({ success: true });
  }
  if (req.method !== 'POST') return res.status(405).json({ success: false, message: 'Method Not Allowed' });
  const token = typeof req.body?.accessToken === 'string' ? req.body.accessToken : '';
  if (!token || token.length > 4096) return res.status(400).json({ success: false, message: 'Token login tidak ada.' });
  try {
    const email = await verifyGoogleAccessToken(token);
    if (!email) return res.status(401).json({ success: false, message: 'Login Google tidak dapat diverifikasi.' });
    const cookie = buildSessionCookie(email);
    if (!cookie) return res.status(503).json({ success: false, message: 'Sesi login belum tersedia di server.' });
    res.setHeader('Set-Cookie', cookie);
    return res.status(200).json({ success: true, email });
  } catch {
    return res.status(502).json({ success: false, message: 'Google tidak dapat dihubungi. Coba lagi.' });
  }
}
