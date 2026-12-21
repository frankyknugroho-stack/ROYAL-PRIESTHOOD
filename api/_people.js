/**
 * Direktori orang di luar RP TEAM: pembicara, hamba Tuhan / fulltimer yang bertugas (membuka & menutup ibadah),
 * dan tim tambahan untuk rundown. Dipanggil lewat /api/people (rewrite ke /api/announce?svc=people).
 *
 * - GET                          → daftar (anggota RP TEAM). Kontak hanya untuk RPM & Service Coordinator.
 * - POST { op:'save', person }   → tambah / ubah (RPM & Service Coordinator)
 * - POST { op:'delete', id }     → hapus (RPM & Service Coordinator)
 *
 * Penyimpanan: v2/people/list.json { people: [...] }
 */
import { readSessionEmail, renewSession } from './_session.js';
import { createR2Store } from './_push.js';
import { SUPER_ADMIN_EMAIL } from './_access.js';

export const PEOPLE_KEY = 'v2/people/list.json';
const ROLES = ['speaker', 'pastor', 'crew'];
const lower = s => String(s || '').trim().toLowerCase();
const text = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const para = (v, max) => String(v ?? '').replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
class Fail extends Error { constructor(status, code, message) { super(message); Object.assign(this, { status, code }); } }

export function canManagePeople(email, core) {
  if (!email) return false;
  if (email === SUPER_ADMIN_EMAIL || (core?.rpmEmails || []).some(e => lower(e) === email)) return true;
  const m = (core?.teamMembers || []).find(x => lower(x.email) === email);
  return !!m && (m.role === 'RPM' || m.role === 'SERVICE_COORD' || (m.positions || []).includes('Service Coordinator'));
}

// Foto: https://…, aset aplikasi, atau hasil unggahan ke R2 lewat /api/media (alamat relatif /api/media?key=media%2F…)
const httpUrl = v => { const s = text(v, 500); return /^https:\/\//i.test(s) || /^assets\//.test(s) || /^\/api\/media\?key=media(%2F|\/)[A-Za-z0-9%._\-/]+$/.test(s) ? s : ''; };
export function cleanPerson(p, by) {
  const roles = [...new Set((Array.isArray(p?.roles) ? p.roles : []).filter(r => ROLES.includes(r)))];
  const name = text(p?.name, 80);
  if (!name) throw new Fail(400, 'INPUT', 'Nama wajib diisi.');
  if (!roles.length) throw new Fail(400, 'INPUT', 'Pilih minimal satu peran.');
  const id = /^ppl-[a-z0-9-]{4,40}$/.test(String(p?.id || '')) ? p.id : `ppl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  return {
    id, roles, name,
    title: text(p.title, 20),
    photo: httpUrl(p.photo),
    status: p.status === 'internal' ? 'internal' : 'external',
    church: text(p.church, 100), city: text(p.city, 60),
    position: text(p.position, 100),
    bio: para(p.bio, 800), topics: text(p.topics, 200), languages: text(p.languages, 80),
    techNotes: para(p.techNotes, 500),
    contact: { wa: text(p.contact?.wa, 25), email: text(p.contact?.email, 100), ig: text(p.contact?.ig, 60) },
    updatedAt: new Date().toISOString(), updatedBy: by
  };
}

export async function handle(req, res, store) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method !== 'GET' && req.method !== 'POST') throw new Fail(405, 'METHOD', 'Method Not Allowed');
    store = store || await createR2Store();
    const email = lower(readSessionEmail(req));
    if (!email) throw new Fail(401, 'LOGIN', 'Masuk dengan Google dulu.');
    renewSession(req, res, email);
    const { data: core } = await store.read('v2/core.json');
    const manage = canManagePeople(email, core);
    if (!manage && !(core?.teamMembers || []).some(m => lower(m.email) === email)) throw new Fail(403, 'MEMBER', 'Akun ini belum ada di RP TEAM.');

    let list;
    if (req.method === 'POST') {
      if (!manage) throw new Fail(403, 'ROLE', 'Hanya RPM dan Service Coordinator yang dapat mengubah daftar ini.');
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
      if (body.op === 'save') {
        const person = cleanPerson(body.person, email);
        list = (await store.update(PEOPLE_KEY, { people: [] }, d => {
          const i = d.people.findIndex(x => x.id === person.id);
          if (i >= 0) d.people[i] = { ...d.people[i], ...person };
          else d.people.push({ ...person, createdAt: person.updatedAt, createdBy: email });
        })).people;
      } else if (body.op === 'delete') {
        const id = String(body.id || '');
        list = (await store.update(PEOPLE_KEY, { people: [] }, d => { d.people = d.people.filter(x => x.id !== id); })).people;
      } else throw new Fail(400, 'INPUT', 'Aksi tidak dikenal.');
    } else {
      list = (await store.read(PEOPLE_KEY)).data?.people || [];
    }
    const people = list.map(p => manage ? p : { ...p, contact: undefined, updatedBy: undefined, createdBy: undefined })
      .sort((a, b) => a.name.localeCompare(b.name));
    return res.status(200).json({ success: true, manage, people });
  } catch (err) {
    if (err instanceof Fail) return res.status(err.status).json({ success: false, code: err.code, message: err.message });
    if (err?.code === 'BUSY') return res.status(503).json({ success: false, code: 'BUSY', message: err.message });
    console.error('people error', err?.message);
    return res.status(502).json({ success: false, code: 'SERVER', message: 'Daftar sedang tidak bisa dimuat.' });
  }
}
