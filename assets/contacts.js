// RP TEAM → bagian Contact: daftar kelompok Contact (cell group), ajakan bergabung, WA ketua, dan bantuan CS RP.
// Data dari /api/absensi (abState); jumlah anggota per Contact dihitung dari memberContacts.
window.__ct = window.__ct || { day: 'all', q: '' };
const ctMe = () => (APP_STATE.teamMembers || []).find(m => (m.email || '').toLowerCase() === (APP_STATE.currentUser?.email || '').toLowerCase()) || null;
const ctNorm = s => String(s || '').toLowerCase();
const ctPeople = () => (APP_STATE.teamMembers || []).filter(m => !/^tim\s/i.test(m.nickname || ''));

function ctLoad() {
  if (!APP_STATE.currentUser?.isLoggedIn || typeof abLoad !== 'function') return;
  abLoad(abState().mk, () => {
    const n = document.getElementById('ctTabCount');
    if (n && ctCount() !== null) n.textContent = ctCount();
    if (APP_STATE.activeTab === 'team' && typeof getTeamSection === 'function' && getTeamSection() === 'contact' && !(typeof isAppModalOpen === 'function' && isAppModalOpen())) renderCurrentView(); });
}
// Anggota per Contact (mengikuti Contact pengganti bila sudah digabung)
function ctMembersByContact() {
  const map = new Map();
  ctPeople().forEach(m => { const c = abContactOf(m.id); if (c) map.set(c.id, [...(map.get(c.id) || []), m]); });
  return map;
}
function ctCount() { return typeof abState === 'function' && abState().contactsReady ? abContactList().length : null; }
function ctCsLink(me) {
  const name = me ? (me.nickname || me.fullName) : '';
  const txt = `Shalom CS RP 🙏\nSaya ${name || '...'} dari RP TEAM, ingin ikut Contact. Mohon dibantu dicarikan Contact yang cocok.\n\nLokasi/domisili: \nHari yang bisa: \nUsia: \nGenre/segmen yang diminati: `;
  return `https://wa.me/${typeof CS_RP_WHATSAPP_NUMBER === 'string' ? CS_RP_WHATSAPP_NUMBER : ''}?text=${encodeURIComponent(txt)}`;
}
function ctLeaderLink(c, me) {
  const wa = typeof normalizeWaNumber === 'function' ? normalizeWaNumber(c.leaderPhone) : '';
  if (!wa) return '';
  const txt = `Shalom Kak ${c.leader} 🙏\nSaya ${me ? (me.nickname || me.fullName) : ''} dari RP TEAM. Saya tertarik ikut Contact ${c.name}. Boleh info pertemuan berikutnya?`;
  return `https://wa.me/${wa}?text=${encodeURIComponent(txt)}`;
}

function ctPageHtml() {
  if (!APP_STATE.currentUser?.isLoggedIn) return '<p class="apple-card p-6 text-center text-xs opacity-75">Masuk dengan Google untuk melihat daftar Contact.</p>';
  const st = abState();
  ctLoad();
  if (!st.contactsReady) return `<p class="apple-card p-6 text-center text-xs opacity-75">${st.error ? escapeHtml(st.error.message) : 'Memuat daftar Contact…'}</p>`;
  const s = window.__ct, me = ctMe(), mine = me ? abContactOf(me.id) : null;
  const list = abContactList(), byContact = ctMembersByContact();
  const people = ctPeople(), joined = people.filter(m => abContactOf(m.id)).length, notYet = people.length - joined;
  const days = AB_DAYS.filter(d => list.some(c => c.day === d));
  const q = ctNorm(s.q);
  const rows = list.filter(c => (s.day === 'all' || c.day === s.day) && (!q || ctNorm([c.name, c.leader, c.location, c.day].join(' ')).includes(q)));
  const chip = (k, label, n) => `<button onclick="window.__ct.day='${k}';renderCurrentView()" aria-pressed="${s.day === k}" class="shrink-0 px-3.5 py-1.5 rounded-full text-xs font-bold transition ${s.day === k ? 'bg-rpGold text-[#090C11]' : 'bg-white/[0.06] hover:bg-white/10'} ${n ? '' : 'opacity-50'}"><span>${label}</span> <span class="opacity-70 font-semibold">${n}</span></button>`;
  const card = c => {
    const ms = byContact.get(c.id) || [], isMine = mine?.id === c.id, wa = ctLeaderLink(c, me);
    return `<article class="ct-card ${isMine ? 'is-mine' : ''}">
      <div class="flex items-start justify-between gap-2"><div class="min-w-0"><h4 class="font-extrabold text-base truncate" data-no-i18n>${escapeHtml(c.name)}</h4>
        <p class="text-xs opacity-80"><span>Ketua</span> <b data-no-i18n>${escapeHtml(c.leader)}</b></p></div>
        <span class="ct-count" title="Pelayan RP di Contact ini">👥 ${ms.length}</span></div>
      <ul class="ct-meta"><li>🗓️ <span>${escapeHtml(c.day)}</span>${c.time ? ` <span data-no-i18n>${escapeHtml(c.time.replace(':', '.'))}</span>` : ''}</li><li>📍 <span data-no-i18n>${escapeHtml(c.location)}</span></li></ul>
      ${isRPM() && ms.length ? `<div class="ct-people">${ms.map(m => { const n = m.nickname || m.fullName || 'RP';
        return `<button onclick="openMemberDetailModal('${escapeJsArg(m.id)}')" class="ct-person" title="${escapeHtml(m.fullName || n)}"><img src="${escapeHtml(getMemberPhotoUrl(m, n))}" alt="" onerror="this.onerror=null;this.src='${escapeHtml(getMemberAvatarFallbackUrl(n))}'" /><span data-no-i18n>${escapeHtml(n)}</span></button>`; }).join('')}</div>` : ''}
      <div class="flex flex-wrap gap-1.5 mt-auto pt-1">
        ${wa ? `<a href="${escapeHtml(wa)}" target="_blank" rel="noopener" class="px-3 py-1.5 rounded-full wa-green-btn text-[11px] font-bold">💬 WA ketua</a>` : ''}
        ${me ? (isMine ? '<span class="px-3 py-1.5 rounded-full bg-rpGold/20 text-rpGold text-[11px] font-bold">✓ Contact saya</span>'
          : `<button onclick="ctJoin('${escapeJsArg(c.id)}', this)" class="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-bold">Saya ikut Contact ini</button>`) : ''}
        ${c.mine || isRPM() ? `<button onclick="abOpenContactEdit('${escapeJsArg(c.id)}','')" class="px-3 py-1.5 rounded-full bg-white/5 hover:bg-white/15 text-[11px] font-semibold">Ubah</button>` : ''}
      </div></article>`;
  };
  const notYetList = isRPM() ? people.filter(m => !abContactOf(m.id)) : [];
  return `<div class="space-y-4">
    <section class="ct-hero">
      <div class="text-3xl" aria-hidden="true">🌱</div>
      <div class="min-w-0 flex-1 space-y-1.5">
        ${mine ? `<h3 class="font-extrabold text-lg"><span>Anda tergabung di Contact</span> <span data-no-i18n>${escapeHtml(mine.name)}</span> 🙌</h3>
          <p class="text-sm opacity-85">Terima kasih sudah bertumbuh bersama. Ajak juga rekan pelayan yang belum punya Contact untuk ikut, karena pelayan yang sehat lahir dari komunitas yang saling menopang.</p>`
        : `<h3 class="font-extrabold text-lg">Yuk, bertumbuh bersama di Contact!</h3>
          <p class="text-sm opacity-85">Pelayanan di atas panggung perlu ditopang oleh hidup yang terhubung. Di Contact kita saling mendoakan, belajar Firman, dan menguatkan satu sama lain. "Sebab di mana dua atau tiga orang berkumpul dalam nama-Ku, di situ Aku ada di tengah-tengah mereka." (Matius 18:20)</p>
          <p class="text-sm opacity-85">Pilih Contact di bawah lalu hubungi ketuanya lewat WhatsApp, atau minta CS RP mencarikan Contact yang cocok dengan lokasi, genre, dan usia Anda.</p>`}
        <div class="flex flex-wrap gap-2 pt-1">
          <a href="${escapeHtml(ctCsLink(me))}" target="_blank" rel="noopener" class="px-4 py-2 rounded-full wa-green-btn text-xs font-bold">💬 Hubungi CS RP</a>
          ${me ? `<button onclick="abOpenContactEdit('','')" class="px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold">+ Tambah Contact</button>` : ''}
        </div>
      </div>
    </section>
    <div class="grid grid-cols-3 gap-2 sm:gap-3">
      <div class="ct-stat"><b>${list.length}</b><span>Contact</span></div>
      <div class="ct-stat"><b>${joined}</b><span>pelayan sudah ikut</span></div>
      <div class="ct-stat"><b>${notYet}</b><span>belum ikut</span></div>
    </div>
    <div class="flex flex-col sm:flex-row sm:items-center gap-2">
      <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5" role="group" aria-label="Saring hari">${chip('all', 'Semua', list.length)}${days.map(d => chip(d, d, list.filter(c => c.day === d).length)).join('')}</div>
      <input value="${escapeHtml(s.q)}" oninput="window.__ct.q=this.value;clearTimeout(window.__ctT);window.__ctT=setTimeout(()=>{renderCurrentView();const i=document.getElementById('ctSearch');if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length)}},250)" id="ctSearch" placeholder="🔍 Cari nama Contact, ketua, lokasi…" aria-label="Cari Contact" class="sm:ml-auto sm:w-72 w-full px-4 py-2 rounded-full bg-white/[0.06] border border-white/15 text-xs focus:border-rpGold focus:outline-none" />
    </div>
    ${rows.length ? `<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">${rows.map(card).join('')}</div>` : `<p class="apple-card p-6 text-center text-xs opacity-75">${list.length ? 'Tidak ada Contact yang cocok.' : 'Daftar Contact masih kosong. Tambahkan yang pertama.'}</p>`}
    ${notYetList.length ? `<details class="apple-card-soft px-4 py-3"><summary class="cursor-pointer text-xs font-bold"><span>Belum ikut Contact</span> <span class="opacity-70">${notYetList.length}</span> <span class="opacity-60 font-normal">(hanya terlihat RPM)</span></summary>
      <p class="text-[11px] opacity-70 mt-2">Ketuk nama untuk membuka profilnya; 💬 untuk mengirim WhatsApp.</p>
      <div class="ct-people mt-2">${notYetList.map(m => { const n = m.nickname || m.fullName || 'RP', wa = normalizeWaNumber(m.phone);
        return `<span class="inline-flex items-center gap-1"><button onclick="openMemberDetailModal('${escapeJsArg(m.id)}')" class="ct-person" title="${escapeHtml(m.fullName || n)}"><img src="${escapeHtml(getMemberPhotoUrl(m, n))}" alt="" onerror="this.onerror=null;this.src='${escapeHtml(getMemberAvatarFallbackUrl(n))}'" /><span data-no-i18n>${escapeHtml(n)}</span></button>${wa ? `<a href="https://wa.me/${wa}" target="_blank" rel="noopener" aria-label="WhatsApp ${escapeHtml(n)}" class="w-7 h-7 grid place-items-center rounded-full wa-green-btn text-[11px]">💬</a>` : ''}</span>`; }).join('')}</div></details>` : ''}
  </div>`;
}
async function ctJoin(contactId, btn) {
  const me = ctMe(), c = abContact(contactId);
  if (!me || !c) return;
  if (!confirm((typeof i18nLang === 'string' && i18nLang === 'en' ? 'Join Contact ' : 'Ikut Contact ') + c.name + '?')) return;
  const ok = await abSend({ op: 'joinContact', memberId: me.id, contactId }, 'Contact tersimpan.', btn);
  if (ok && typeof rpCelebrate === 'function') rpCelebrate('🌱');
}
