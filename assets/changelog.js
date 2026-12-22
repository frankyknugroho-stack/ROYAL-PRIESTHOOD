// Catatan versi RP HUB (menu ☰ → VERSION). Versi terbaru paling atas.
// Setiap rilis baru: tambahkan satu entri di awal RP_VERSIONS (n = new / baru, u = update / diubah, f = fix / perbaikan).
const RP_VERSIONS = [
  {
    v: '1.3.0', stage: 'release', date: '2026-12-22', title: ['Rundown dua jam ibadah & PIC dari RP TEAM', 'Two-service rundown & PIC from RP TEAM'],
    items: [
      ['n', 'Rundown untuk jadwal dua jam ibadah (mis. 08.00 & 10.30): setiap segmen ibadah menampilkan jam Ibadah 1 dan Ibadah 2 secara otomatis, juga di PDF dan briefing', 'Rundown for two-service schedules (e.g. 08.00 & 10.30): each service segment shows Service 1 and Service 2 times automatically, also in the PDF and briefing'],
      ['n', 'Selaraskan jam ke Ibadah 1, dan pilihan Ulangi di Ibadah 2 per segmen', 'Align times to Service 1, and a per-segment Repeat in Service 2 option'],
      ['u', 'Template dan impor dari Setlist kini mengikuti jam mulai ibadah di jadwal', 'Templates and Setlist import now follow the schedule\'s service start time'],
      ['u', 'Pilih PIC dari Pembicara & Hamba Tuhan di rundown, yang bertugas di jadwal itu, anggota RP TEAM, dan daftar Pembicara & Tim Tambahan, lengkap dengan pencarian', 'Pick the PIC from the rundown\'s speaker & pastors, those on duty, RP TEAM members, and the Speakers & Extra Crew list, with search'],
      ['f', 'Nama Pembicara dan Hamba Tuhan di kolom PIC kini tampil dengan foto', 'Speaker and pastor names in the PIC column now show their photo']
    ]
  },
  {
    v: '1.2.3', stage: 'release', date: '2026-12-22', title: ['APPS GUIDE diperbarui', 'APPS GUIDE updated'],
    items: [
      ['u', 'APPS GUIDE: panduan baru untuk papan profil, Contact, poin/badge/kudos, ayat hari ini & RP Wrapped, rekaman latihan, Pembicara & Tim Tambahan, Unduh PDF rundown, dan menu VERSION', 'APPS GUIDE: new guides for the profile board, Contact, points/badges/kudos, verse of the day & RP Wrapped, rehearsal recordings, Speakers & Additional Team, rundown PDF download and the VERSION menu'],
      ['u', 'Daftar Yang baru dan FAQ diperbarui (gambar dobel di WhatsApp, papan profil, memilih Contact, rekaman Google Drive)', 'What\'s new list and FAQ updated (duplicate WhatsApp images, profile board, choosing a Contact, Google Drive recordings)']
    ]
  },
  {
    v: '1.2.2', stage: 'release', date: '2026-12-22', title: ['Foto anggota di Contact', 'Member photos in Contact'],
    items: [
      ['u', 'Daftar Contact menampilkan foto profil anggota yang ikut, bisa diketuk untuk membuka profilnya (RPM)', 'The Contact list shows profile photos of members who joined, tap to open their profile (RPM)'],
      ['u', 'Daftar Belum ikut Contact juga dengan foto, profil, dan tombol WhatsApp', 'The Not in a Contact yet list also has photos, profiles and a WhatsApp button']
    ]
  },
  {
    v: '1.2.1', stage: 'release', date: '2026-12-22', title: ['Foto pembicara tersimpan', 'Speaker photos save correctly'],
    items: [
      ['f', 'Foto yang diunggah untuk Pembicara, Hamba Tuhan & Tim Tambahan kini ikut tersimpan', 'Photos uploaded for Speakers, Pastors & Additional Team are now saved']
    ]
  },
  {
    v: '1.2.0', stage: 'release', date: '2026-12-22', title: ['Daftar Contact di RP TEAM', 'Contact list in RP TEAM'],
    items: [
      ['n', 'RP TEAM → Contact: daftar kelompok Contact dengan ketua, hari, lokasi, dan jumlah pelayan RP di tiap Contact', 'RP TEAM → Contact: list of Contact groups with leader, day, location and the number of RP servants in each'],
      ['n', 'Ajakan ikut Contact, tombol WA ketua, Saya ikut Contact ini, dan Hubungi CS RP untuk dicarikan Contact yang cocok (lokasi, genre, usia)', 'Invitation to join a Contact, WA leader button, I\'m joining this Contact, and Contact CS RP to find a matching Contact (location, genre, age)'],
      ['n', 'RPM melihat daftar pelayan yang belum ikut Contact', 'RPM sees which servants are not in a Contact yet'],
      ['u', 'Setiap filter daftar menampilkan jumlah, termasuk Lagu Cepat / Lagu Lambat di SONG BANK', 'Every list filter shows a count, including Upbeat / Slow songs in the SONG BANK']
    ]
  },
  {
    v: '1.1.4', stage: 'release', date: '2026-12-21', title: ['Role WL dan MD terpisah', 'Separate WL and MD roles'],
    items: [
      ['u', 'Hak akses Worship Leader (WL) dan Music Director (MD) kini dipilih terpisah; akun lama WL / MD otomatis tampil sesuai posisinya', 'Worship Leader (WL) and Music Director (MD) access are now chosen separately; existing WL / MD accounts show the role matching their position'],
      ['u', 'Fitur ketua tim dihapus; rekap tim dan pencatatan kehadiran di PERFORMANCE dikelola RPM', 'Team leads removed; team summaries and attendance recording in PERFORMANCE are handled by RPM']
    ]
  },
  {
    v: '1.1.3', stage: 'release', date: '2026-12-21', title: ['Perbaikan tampilan Song Bank', 'Song Bank layout fix'],
    items: [
      ['f', 'Song Bank: tombol Thumbnail / List tidak lagi melebar menjadi bilah abu-abu sepanjang layar', 'Song Bank: the Thumbnail / List toggle no longer stretches into a full-width grey bar']
    ]
  },
  {
    v: '1.1.2', stage: 'release', date: '2026-12-21', title: ['Direktori pembicara jadi halaman', 'Speaker directory as a page'],
    items: [
      ['u', 'Pembicara, Hamba Tuhan & Tim Tambahan kini menjadi tab tersendiri di RP TEAM, bukan pop-up', 'Speakers, Pastors & Additional Team is now its own tab in RP TEAM instead of a pop-up']
    ]
  },
  {
    v: '1.1.1', stage: 'release', date: '2026-12-21', title: ['Bagikan gambar tanpa dobel', 'Share images without duplicates'],
    items: [
      ['n', 'Pratinjau gambar (Ayat hari ini & RP Wrapped) dengan tombol Salin gambar, Bagikan, dan Unduh', 'Image preview (Verse of the day & RP Wrapped) with Copy image, Share and Download buttons'],
      ['f', 'Gambar tidak lagi terkirim dua kali saat disalin lalu ditempel di WhatsApp', 'Images are no longer sent twice when copied and pasted into WhatsApp'],
      ['u', 'MY DASHBOARD: Jadwal Tugas Anda tampil langsung setelah sapaan, sebelum pengumuman', 'MY DASHBOARD: Your duties now come right after the greeting, before announcements']
    ]
  },
  {
    v: '1.1.0', stage: 'release', date: '2026-12-21', title: ['Profil lengkap & rekaman latihan', 'Full profiles & rehearsal recordings'],
    items: [
      ['n', 'Profil anggota dengan tab Profil, Papan, Kudos, dan Badge', 'Member profiles with Profile, Board, Kudos and Badge tabs'],
      ['n', 'Papan profil: ucapan ulang tahun dan catatan dari rekan, terlihat seluruh tim; pengirim, pemilik profil, atau RPM bisa menghapus', 'Profile board: birthday wishes and notes from teammates, visible to the whole team; the sender, the profile owner or RPM can delete'],
      ['n', 'Tulis catatan untuk rekan kapan saja, disertai notifikasi', 'Write a note to a teammate any time, with a notification'],
      ['n', 'Koleksi kudos yang diterima tampil di profil', 'Kudos received are collected on the profile'],
      ['n', 'Ulang tahun minggu ini tampil di atas RP TEAM, dengan tombol ucapan dan papan', "This week's birthdays at the top of RP TEAM, with wish and board buttons"],
      ['n', 'Setlist: Rekaman Latihan di bawah YouTube Playlist; link YouTube atau Google Drive bisa diputar langsung', 'Setlist: Rehearsal Recordings below the YouTube Playlist; YouTube or Google Drive links play inline'],
      ['u', 'Ucapan ulang tahun kini tampil di papan profil penerimanya', 'Birthday wishes now appear on the recipient\'s profile board']
    ]
  },
  {
    v: '1.0.0', stage: 'launch', date: '2026-12-21', title: ['Peluncuran resmi', 'Official launch'],
    items: [
      ['n', 'Direktori Pembicara, Hamba Tuhan bertugas (pembuka & penutup ibadah), dan Tim tambahan di luar member; status Internal MDC / Eksternal, catatan teknis, foto', 'Directory of speakers, pastors on duty (opening & closing the service) and additional non-member team; MDC internal / external status, technical notes, photo'],
      ['n', 'Service Rundown: pilih pembicara, pembuka/penutup ibadah dan tim tambahan; kartu pembicara di rundown dan di briefing WA', 'Service Rundown: pick the speaker, opening/closing pastor and extra team; speaker card in the rundown and WA briefings'],
      ['n', 'Unduh Service Rundown sebagai PDF (A4 landscape) dan tombol rundown yang lebih ringkas', 'Download the Service Rundown as PDF (A4 landscape) and a simpler set of rundown buttons'],
      ['n', 'Badge bulanan bergilir (Paling Sering Melayani, Kurator Lagu, Pendoa Setia, SOP Hero, Tepat Waktu, Paling Aktif, Paling Diapresiasi), hitungan kumulatif, Streak 7/30/100, dan Hall of Fame', 'Monthly rotating badges (Served the Most, Song Curator, Faithful Intercessor, SOP Hero, Right on Time, Most Active, Most Appreciated), cumulative counts, 7/30/100-day streaks and the Hall of Fame'],
      ['n', 'Kudos setelah ibadah, bisa ke banyak rekan sekaligus', 'Kudos after services, to many teammates at once'],
      ['n', 'Tantangan bulanan dengan bonus poin', 'Monthly challenges with bonus points'],
      ['n', 'RP Wrapped: rangkuman pelayanan setahun yang bisa dibagikan sebagai gambar', 'RP Wrapped: a shareable yearly service recap image'],
      ['n', 'Ulang tahun minggu ini dan ucapan langsung di RP HUB (bisa dikirim lebih awal, muncul pada hari H)', "This week's birthdays and in-app wishes (can be sent early, shown on the day)"],
      ['n', 'Ayat hari ini yang bisa dibagikan ke WhatsApp atau sebagai gambar', 'Verse of the day, shareable to WhatsApp or as an image'],
      ['n', 'Animasi confetti dan ucapan "Terima kasih sudah melayani" setelah tugas pelayanan', 'Confetti and a "Thank you for serving" card after each duty'],
      ['n', 'Menu VERSION berisi catatan perubahan setiap versi', 'VERSION menu with release notes for every version']
    ]
  },
  {
    v: '0.9.0', stage: 'beta', date: '2026-12-21', title: ['Notifikasi andal & poin keaktifan', 'Reliable notifications & activity points'],
    items: [
      ['n', 'Poin login harian, streak, level, dan peringkat; dashboard pribadi lebih grafis', 'Daily login points, streaks, levels and rankings; a more visual personal dashboard'],
      ['n', 'Komentar dukungan di Dinding Doa', 'Supportive comments on the Prayer Wall'],
      ['n', 'Pengingat SOP & Deadline lewat notifikasi push', 'SOP & Deadline reminders via push notifications'],
      ['n', 'Atur urutan slide banner', 'Reorder banner slides'],
      ['u', 'Riwayat pemakaian lagu diambil dari setlist dan bisa diubah RPM', 'Song usage history now comes from setlists and can be edited by RPM'],
      ['u', 'RP TEAM: jumlah per tab dan tampilan ringkas/lengkap', 'RP TEAM: counts per tab and compact/full view'],
      ['u', 'Rundown ringkas tanpa nuansa/tujuan, cetak landscape otomatis', 'Compact rundown without mood/purpose, prints in landscape'],
      ['u', 'Firman / Outline / Renungan terbuka langsung tanpa pop-up', 'Sermon / Outline / Devotional open inline without a pop-up'],
      ['u', 'No HP, ulang tahun, dan alamat di profil menjadi opsional', 'Phone, birthday and address in the profile are now optional'],
      ['f', 'Notifikasi: langkah sesuai perangkat saat diblokir, panduan Opera/Brave, daftar otomatis setelah izin, dan bantuan saat jendela izin disembunyikan', 'Notifications: device-specific steps when blocked, Opera/Brave guidance, auto-register after permission, help when the prompt is hidden']
    ]
  },
  {
    v: '0.8.0', stage: 'beta', date: '2026-12-21', title: ['Aplikasi terpasang & notifikasi', 'Installable app & notifications'],
    items: [
      ['n', 'RP HUB bisa dipasang di HP seperti aplikasi (PWA)', 'RP HUB can be installed on phones like an app (PWA)'],
      ['n', 'Notifikasi push: pengumuman, undangan event, dan tugas besok', 'Push notifications: announcements, event invitations and tomorrow’s duties'],
      ['n', 'Ketersediaan tugas dalam bentuk kalender, sampai 6 bulan ke depan', 'Duty availability as a calendar, up to 6 months ahead'],
      ['n', 'Pengumuman tim sebagai pop-up di tengah layar; menu pindah ke ☰', 'Team announcements as a centred pop-up; menu moved to ☰'],
      ['n', 'Event online/offline dan jadwal tugas di RP TEAM', 'Online/offline events and duty schedule in RP TEAM'],
      ['u', 'Song Bank multi-kolom dengan pilihan urutan', 'Multi-column Song Bank with sort options'],
      ['u', 'SOP & DEADLINE hanya untuk RPM, Service Coordinator, WL, dan MD', 'SOP & DEADLINE only for RPM, Service Coordinator, WL and MD'],
      ['f', 'Keamanan: penulisan data wajib sesi Google terverifikasi, peran dicek di server, cadangan harian lengkap', 'Security: writes require a verified Google session, roles checked on the server, full daily backups']
    ]
  },
  {
    v: '0.7.0', stage: 'beta', date: '2026-12-18', title: ['Absensi, event & dua bahasa', 'Attendance, events & two languages'],
    items: [
      ['n', 'Tab PRESENCE TRACKING (absensi ibadah) dan kelompok Contact', 'PRESENCE TRACKING tab (service attendance) and Contact groups'],
      ['n', 'Undangan event, jenis event, dan pilih semua anggota', 'Event invitations, event types and select-all members'],
      ['n', 'MY DASHBOARD dan PERFORMANCE pribadi maupun semua tim', 'MY DASHBOARD and PERFORMANCE for yourself and all teams'],
      ['n', 'Dua bahasa: Indonesia dan English', 'Two languages: Indonesian and English'],
      ['n', 'Setlist: Overtone (modulasi), tanda Medley, dan bagian lagu yang dipakai', 'Setlist: overtone (key change), medley markers and partly-used songs'],
      ['n', 'Edifikasi tersambung ke Setlist, isi ayat otomatis, tab Dresscode', 'Edification linked to Setlist, automatic verse text, Dresscode tab'],
      ['n', 'Gambar jadwal bulanan untuk dibagikan ke WhatsApp', 'Monthly schedule image to share on WhatsApp'],
      ['u', 'Profil wajib saat pertama masuk, dengan panduan foto dan selfie', 'Mandatory profile on first sign-in, with photo and selfie guidance'],
      ['u', 'Tombol "Pilih jadwal ibadah" dan Apps Guide diperbarui', '"Choose a service" button and an updated Apps Guide'],
      ['f', 'Mencegah lagu ganda di Song Bank', 'Prevent duplicate songs in the Song Bank']
    ]
  },
  {
    v: '0.6.0', stage: 'beta', date: '2026-12-17', title: ['Setlist & edifikasi baru', 'New setlist & edification'],
    items: [
      ['n', 'Kalender jadwal bulanan/tahunan dan tema per bulan; tanggal tugas saya di kalender', 'Monthly/yearly schedule calendar and per-month themes; my duty dates on the calendar'],
      ['n', 'Edifikasi dalam format majalah dan impor dari Word', 'Magazine-style edification and Word import'],
      ['n', 'Bagikan setlist (lirik saja / lengkap) dan PDF setlist', 'Share setlists (lyrics only / full) and setlist PDF'],
      ['n', 'Pelacakan Super Admin, dashboard efektivitas, dan masukan pengguna', 'Super Admin tracing, effectiveness dashboard and user feedback'],
      ['u', 'Urutkan lagu setlist dan pilih Lead dari Worship Leader', 'Reorder setlist songs and pick the Lead from Worship Leaders'],
      ['u', 'Branding Digital HUB, kolase foto dresscode hingga 10 foto', 'Digital HUB branding, dresscode collage up to 10 photos'],
      ['u', 'Song Bank: pilih versi utama, sampul mengikuti versi', 'Song Bank: choose the main version, cover follows the version'],
      ['f', 'Panduan login Google di iOS dan kontras mode terang', 'Google sign-in guidance on iOS and light-mode contrast']
    ]
  },
  {
    v: '0.5.0', stage: 'beta', date: '2026-12-08', title: ['SOP & Deadline', 'SOP & Deadline'],
    items: [
      ['n', 'Tahapan SOP & Deadline setlist dengan pengingat WhatsApp otomatis', 'Setlist SOP & Deadline stages with automatic WhatsApp reminders'],
      ['n', 'Pokok doa anonim di Dinding Doa', 'Anonymous prayer requests on the Prayer Wall'],
      ['n', 'Dashboard pribadi di beranda', 'Personal home dashboard'],
      ['u', 'Branding baru RP dan favicon', 'New RP branding and favicon'],
      ['f', 'Memperbaiki tanda kutip (&#039;) di judul dan lirik lagu', 'Fix apostrophes (&#039;) in song titles and lyrics']
    ]
  },
  {
    v: '0.4.0', stage: 'beta', date: '2026-12-04', title: ['Song Bank pintar & penyimpanan cloud', 'Smart Song Bank & cloud storage'],
    items: [
      ['n', 'Transpose chord dan notasi angka (Nashville)', 'Chord transpose and Nashville number notation'],
      ['n', 'Impor lagu dari PsalmNote', 'Import songs from PsalmNote'],
      ['n', 'Pemutar YouTube & Spotify langsung di aplikasi', 'Built-in YouTube & Spotify players'],
      ['n', 'Pencarian lirik yang lebih pintar', 'Smarter lyric search'],
      ['n', 'Apps Guide dengan FAQ dan matriks peran', 'Apps Guide with FAQ and role matrix'],
      ['n', 'Unggah foto profil tim', 'Team profile photo upload'],
      ['u', 'Penyimpanan media dan data dipisah per bulan di cloud', 'Media and data stored per month in the cloud'],
      ['f', 'Audit QA: hak akses RPM, konfirmasi hapus, dan sinkronisasi tanpa saling menimpa', 'QA audit: RPM permissions, delete confirmations and conflict-free sync']
    ]
  },
  {
    v: '0.3.0', stage: 'beta', date: '2026-11-30', title: ['Setlist & sinkronisasi', 'Setlist & sync'],
    items: [
      ['n', 'Login tetap tersimpan', 'Stay signed in'],
      ['n', 'Bagikan setlist versi ringkas atau lengkap dengan lirik & chord', 'Share setlists in compact or full form with lyrics & chords'],
      ['n', 'Edit formasi, playlist YouTube, dan ayat terhubung ke YouVersion', 'Edit line-up, YouTube playlist and verses linked to YouVersion'],
      ['n', 'Unggah dresscode dengan seret & lepas', 'Drag & drop dresscode upload'],
      ['f', 'Sinkronisasi cloud lebih aman dengan cadangan otomatis', 'Safer cloud sync with automatic backups']
    ]
  },
  {
    v: '0.2.0', stage: 'beta', date: '2026-11-28', title: ['Pipeline pelayanan', 'Service pipeline'],
    items: [
      ['n', 'Pipeline pelayanan RPM dan briefing WhatsApp (Sound, Multimedia, Tim)', 'RPM service pipeline and WhatsApp briefings (Sound, Multimedia, Team)'],
      ['n', 'Sinkronisasi cloud real-time dan whitelist anggota', 'Real-time cloud sync and member whitelist'],
      ['n', 'Banner slide show 1920×600', '1920×600 banner slideshow'],
      ['n', 'Undangan WhatsApp untuk anggota dan pengumuman tukar jadwal', 'WhatsApp invitations for members and schedule swap announcements'],
      ['n', 'Indikator anggota yang sedang online', 'Online member indicator'],
      ['u', 'Menu dua baris dan nama RP TEAM', 'Two-row menu and the RP TEAM name']
    ]
  },
  {
    v: '0.1.0', stage: 'beta', date: '2026-11-24', title: ['Beta pertama', 'First beta'],
    items: [
      ['n', 'Masuk dengan Google dan mode tamu', 'Google sign-in and guest mode'],
      ['n', 'Menu SCHEDULE, SETLIST, dan Edifikasi', 'SCHEDULE, SETLIST and Edification menus'],
      ['n', 'Service Rundown dengan impor dari setlist dan template liturgi', 'Service Rundown with setlist import and a liturgy template'],
      ['n', 'Song Bank dengan beberapa versi YouTube dan pencarian', 'Song Bank with multiple YouTube versions and search'],
      ['n', 'Tombol WhatsApp CS pelayanan', 'Service CS WhatsApp button']
    ]
  }
];
const RP_APP_VERSION = RP_VERSIONS[0].v;
const vsStage = st => st === 'launch' ? 'Launch' : st === 'beta' ? 'Beta' : 'Release';

function renderVersionTab() {
  const en = typeof i18nLang === 'string' && i18nLang === 'en';
  const L = pair => escapeHtml(en ? pair[1] : pair[0]);
  const date = iso => parseIsoDate(iso).toLocaleDateString(en ? 'en-GB' : 'id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  const kinds = [['n', en ? 'New' : 'Baru', 'vs-n'], ['u', en ? 'Improved' : 'Diperbarui', 'vs-u'], ['f', en ? 'Fixed' : 'Perbaikan', 'vs-f']];
  const latest = RP_VERSIONS[0];
  const card = (r, i) => {
    const body = kinds.map(([k, label, cls]) => {
      const list = r.items.filter(x => x[0] === k);
      return list.length ? `<div class="vs-group"><span class="vs-kind ${cls}">${label}</span><ul>${list.map(x => `<li>${escapeHtml(en ? x[2] : x[1])}</li>`).join('')}</ul></div>` : '';
    }).join('');
    const head = `<span class="vs-tag ${r.stage !== 'beta' ? 'is-launch' : ''}">v${r.v}</span>
      <span class="min-w-0 flex-1"><b class="block">${L(r.title)}</b><small>${date(r.date)} • ${vsStage(r.stage)} • ${r.items.length} ${en ? 'changes' : 'perubahan'}</small></span>`;
    return i < 2
      ? `<article class="vs-card apple-card p-4 sm:p-5"><div class="vs-head">${head}</div>${body}</article>`
      : `<details class="vs-card apple-card p-4 sm:p-5"><summary class="vs-head">${head}<span class="vs-chev" aria-hidden="true">▾</span></summary>${body}</details>`;
  };
  return `<div class="space-y-4 max-w-3xl mx-auto" data-no-i18n>
    <section class="apple-card p-5 sm:p-6 vs-hero">
      <div class="text-xs font-bold uppercase tracking-widest text-rpGold">${en ? 'App version' : 'Versi aplikasi'}</div>
      <h2 class="text-3xl sm:text-4xl font-extrabold tracking-tight mt-1">v${latest.v} <span class="vs-tag is-launch align-middle">${vsStage(latest.stage)}</span></h2>
      <p class="text-sm opacity-80 mt-2">${en ? 'Released' : 'Dirilis'} ${date(latest.date)}. ${en ? `From the first beta on ${date('2026-11-24')} until launch: ${RP_VERSIONS.length} versions and ${RP_VERSIONS.reduce((a, r) => a + r.items.length, 0)} recorded changes.` : `Sejak beta pertama ${date('2026-11-24')} hingga peluncuran: ${RP_VERSIONS.length} versi dan ${RP_VERSIONS.reduce((a, r) => a + r.items.length, 0)} perubahan tercatat.`}</p>
    </section>
    <div class="vs-timeline">${RP_VERSIONS.map(card).join('')}</div>
  </div>`;
}
document.addEventListener('DOMContentLoaded', () => document.querySelectorAll('[data-app-version]').forEach(el => { el.textContent = 'v' + RP_APP_VERSION; }));
