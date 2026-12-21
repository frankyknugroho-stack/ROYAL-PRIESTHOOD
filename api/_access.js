/**
 * Hak tulis di server, mengikuti aturan yang sama dengan tampilan aplikasi.
 * Identitas penulis selalu dari sesi Google yang diverifikasi (cookie rp_session), bukan dari isi permintaan.
 *
 * - RPM (Super Admin, rpmEmails, peran RPM di anggota atau whitelist): boleh mengubah semua.
 * - Anggota lain yang terdaftar: setlist, rundown, edifikasi, Song Bank, doa, tukar jadwal, kehadiran,
 *   dan profilnya sendiri. Jadwal, formasi, event, posisi, cabang, banner, daftar RPM, dan profil orang lain
 *   dikembalikan ke isi server bila ikut berubah.
 */
export const SUPER_ADMIN_EMAIL = 'franky.k.nugroho@gmail.com';
export const WHITELIST_KEY = 'cdm_vault_whitelist.json';
const lower = v => String(v || '').trim().toLowerCase();

export function resolveAccess(email, core, whitelist) {
  email = lower(email);
  if (!email) return { email: '', known: false, rpm: false, role: '' };
  const member = (core?.teamMembers || []).find(m => lower(m.email) === email) || null;
  const listed = (Array.isArray(whitelist) ? whitelist : []).find(w => lower(w.email) === email) || null;
  const rpm = email === SUPER_ADMIN_EMAIL || (core?.rpmEmails || []).some(e => lower(e) === email)
    || member?.role === 'RPM' || ['RPM', 'SUPER_ADMIN'].includes(listed?.role);
  return { email, member, rpm, known: rpm || !!member || !!listed, role: rpm ? 'RPM' : (listed?.role || member?.role || 'GENERAL') };
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// Menyalin nilai server untuk kolom tertentu, termasuk menghapus kolom yang di server memang tidak ada
function keepFields(target, source, fields) {
  for (const k of fields) {
    if (source && Object.prototype.hasOwnProperty.call(source, k)) target[k] = source[k];
    else delete target[k];
  }
  return target;
}

// Kolom inti yang hanya boleh diubah RPM
const CORE_RPM_ONLY = ['rpmEmails', 'servicePositions', 'branches', 'widescreenBanners'];
const MEMBER_LOCKED = ['id', 'email', 'role', 'leads'];

function guardMembers(cur, next, access) {
  if (!Array.isArray(next)) return cur;
  const byId = new Map(next.filter(m => m && m.id).map(m => [m.id, m]));
  const out = (cur || []).map(o => {
    if (lower(o.email) !== access.email) return o;
    const n = byId.get(o.id);
    return n ? keepFields({ ...n }, o, MEMBER_LOCKED) : o;
  });
  // Anggota baru boleh membuat data dirinya sendiri saat pertama masuk
  if (!out.some(o => lower(o.email) === access.email)) {
    const mine = next.find(n => n && lower(n.email) === access.email && !(cur || []).some(c => c.id === n.id));
    if (mine) {
      const rec = { ...mine, email: access.email, role: ['WL', 'MD', 'WL_MD', 'SERVICE_COORD', 'GENERAL', 'GUEST'].includes(access.role) ? access.role : 'GENERAL' };
      delete rec.leads;
      out.push(rec);
    }
  }
  return out;
}

// Mengembalikan { value, adjusted } untuk modul inti (core) yang akan ditulis
export function guardCore(cur, next, access) {
  if (access.rpm || !next) return { value: next, adjusted: false };
  const value = { ...next };
  for (const k of CORE_RPM_ONLY) keepFields(value, cur || {}, [k]);
  value.teamMembers = guardMembers(cur?.teamMembers || [], next.teamMembers, access);
  if (!Array.isArray(next.teamMembers)) value.teamMembers = cur?.teamMembers || [];
  const adjusted = CORE_RPM_ONLY.some(k => !same(value[k], next[k])) || !same(value.teamMembers, next.teamMembers);
  return { value, adjusted };
}

// Kolom jadwal yang membentuk jadwal, formasi, dan undangan
const SCHEDULE_RPM_ONLY = ['date', 'dateLabel', 'weekId', 'weekLabel', 'time', 'sessionName', 'branchId', 'category', 'isService',
  'assignments', 'eventMode', 'meetingLink', 'eventPlace', 'eventNote'];

export function guardSchedules(oldList, nextList, access) {
  if (access.rpm || !Array.isArray(nextList)) return { value: nextList, adjusted: false };
  const byId = new Map(nextList.filter(s => s && s.id).map(s => [s.id, s]));
  // Jadwal tidak bisa ditambah atau dihapus selain oleh RPM; kolom lain (setlist, kehadiran, dll.) tetap boleh
  const value = (oldList || []).map(o => { const n = byId.get(o.id); return n ? keepFields({ ...n }, o, SCHEDULE_RPM_ONLY) : o; });
  return { value, adjusted: !same(value, nextList) };
}
