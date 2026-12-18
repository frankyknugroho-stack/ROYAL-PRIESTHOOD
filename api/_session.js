/**
 * Sesi login yang diverifikasi server (disiapkan untuk mengunci akses data).
 * Token Google diperiksa ke Google, lalu email pemiliknya disimpan di cookie HttpOnly bertanda tangan.
 */
import crypto from 'crypto';

const GOOGLE_CLIENT_ID = '1050613430857-dnjfkt1fs1ecd51najfqtmon6cgeahlo.apps.googleusercontent.com';
const COOKIE = 'rp_session';
const MAX_AGE = 60 * 60 * 24 * 90;

// Kunci tanda tangan diturunkan dari rahasia R2 yang sudah ada, jadi tidak perlu pengaturan baru
function signingKey() {
  const secret = (process.env.R2_SECRET_ACCESS_KEY || '').trim();
  return secret ? crypto.createHmac('sha256', secret).update('rp-session-v1').digest() : null;
}
const sign = (body, key) => crypto.createHmac('sha256', key).update(body).digest('base64url');

export function buildSessionCookie(email, now = Date.now()) {
  const key = signingKey();
  if (!key) return '';
  const body = Buffer.from(JSON.stringify({ email, exp: Math.floor(now / 1000) + MAX_AGE })).toString('base64url');
  return `${COOKIE}=${body}.${sign(body, key)}; Path=/; Max-Age=${MAX_AGE}; HttpOnly; Secure; SameSite=Lax`;
}
export const CLEAR_COOKIE = `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;

export function readSessionEmail(req, now = Date.now()) {
  const key = signingKey();
  const raw = new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`).exec(req.headers?.cookie || '')?.[1];
  if (!key || !raw) return '';
  const [body, mac] = raw.split('.');
  if (!body || !mac) return '';
  const a = Buffer.from(mac), b = Buffer.from(sign(body, key));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return '';
  try {
    const data = JSON.parse(Buffer.from(body, 'base64url').toString());
    return data.exp > now / 1000 ? String(data.email || '') : '';
  } catch { return ''; }
}

// Sesi diperpanjang selama dipakai, jadi pengguna aktif tidak perlu konfirmasi ulang
export function renewSession(req, res, email) {
  const body = new RegExp(`(?:^|;\\s*)${COOKIE}=([^.;]+)`).exec(req.headers?.cookie || '')?.[1];
  const { exp } = JSON.parse(Buffer.from(body, 'base64url').toString());
  if (exp - Date.now() / 1000 < MAX_AGE - 86400) res.setHeader('Set-Cookie', buildSessionCookie(email));
}

// Token harus diterbitkan untuk app ini (aud), bukan sekadar token Google yang sah
export async function verifyGoogleAccessToken(token) {
  const r = await fetch('https://oauth2.googleapis.com/tokeninfo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ access_token: token })
  });
  if (!r.ok) return '';
  const info = await r.json();
  const ok = info.aud === GOOGLE_CLIENT_ID && String(info.email_verified) === 'true' && Number(info.expires_in) > 0;
  return ok ? String(info.email || '').trim().toLowerCase() : '';
}
