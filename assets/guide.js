// APPS GUIDE: panduan per fitur dan FAQ. Setiap teks di sini punya padanan Inggris di i18n-en.js.
// Bila nama tombol di aplikasi berubah, ubah juga di sini.
const RP_GUIDE_ROLE_MATRIX = [
  { role: 'RPM Admin', badge: 'bg-rpGold text-[#090C11]', desc: 'Mengelola jadwal, formasi, event, materi edifikasi, anggota, dan akses aplikasi. Bisa mengubah semua bagian.' },
  { role: 'Worship Leader (WL)', badge: 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30', desc: 'Menyusun setlist, mengelola SONG BANK, mengisi materi edifikasi, dan menyiapkan rundown.' },
  { role: 'Music Director (MD)', badge: 'bg-violet-500/20 text-violet-300 border border-violet-400/30', desc: 'Mengatur key dan aransemen di setlist bersama WL, mengelola SONG BANK, dan memimpin tim musik.' },
  { role: 'Service Coordinator', badge: 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/30', desc: 'Menyusun rundown menit per menit, lalu mencetak atau membagikannya ke tim.' },
  { role: 'General Member', badge: 'bg-white/10 border border-white/20', desc: 'Melihat jadwal dan setlist, berlatih lagu, mengisi absensi dan Contact, mengajukan tukar jadwal, serta menulis pokok doa.' }
];

// who: all = semua anggota, wl = WL / MD, rpm = RPM
const RP_GUIDE_SECTIONS = [
  { who: "all", icon: "🔐", title: "Masuk dan melengkapi profil", tab: "team", label: "Buka RP TEAM", steps: [
    ["Masuk dengan Google.", "Pakai akun Gmail yang sudah didaftarkan RPM. Di iPhone, buka link lewat Safari, bukan langsung dari WhatsApp."],
    ["Profil wajib diisi.", "Isi nama panggilan, nama lengkap, nomor WhatsApp, tanggal lahir, posisi, cabang, Contact, alamat, dan kontak terdekat. Selama belum lengkap, aplikasi akan mengingatkan lagi setiap dibuka."],
    ["Nama panggilan itu penting.", "Jadwal dan hitungan pelayanan memakai nama ini. Setelah profil lengkap, hanya RPM yang bisa mengubahnya."],
    ["Pakai foto wajah yang jelas.", "Pilih Upload foto, atau Ambil selfie bila memakai HP."],
    ["Alamat dan kontak terdekat bersifat pribadi.", "Hanya Anda dan RPM yang bisa melihatnya."]
  ] },
  { who: "all", icon: "🏠", title: "MY DASHBOARD: tugas dan undangan Anda", tab: "weekly", label: "Buka MY DASHBOARD", steps: [
    ["Jadwal Tugas Anda", "tampil langsung di bawah sapaan. Tugas terdekat paling atas, lengkap dengan hitungan harinya, tempat, posisi, formasi tim, dan jam latihan. Tugas yang sudah lewat dilipat di bagian bawah."],
    ["Pengumuman yang disematkan", "RPM tampil di bawah jadwal tugas. Pengumuman baru menyapa lewat pop-up saat Anda membuka aplikasi."],
    ["Bagian Perjalanan saya", "merangkum pelayanan, ibadah, dan Contact Anda bulan ini. Pilih tanggal yang belum diisi untuk mengisi absensi."],
    ["Undangan event", "muncul bila Anda diundang ke acara tim di luar ibadah. Acaranya bisa disimpan ke Google Calendar."],
    ["Undangan baru", "langsung diberitahukan saat Anda membuka aplikasi. Untuk acara online, tekan tombol gabung untuk masuk ke meeting."]
  ] },
  { who: "all", icon: "📅", title: "SCHEDULE: jadwal dan tukar jadwal", tab: "schedule", label: "Buka SCHEDULE", steps: [
    ["Lihat tugas Anda.", "Tanggal Anda bertugas ditandai di kalender. Pilih tanggalnya untuk melihat ibadah dan formasinya, atau saring menurut cabang."],
    ["Tukar jadwal.", "Pilih Ajukan tukar jadwal di bagian Tukar jadwal, lalu tentukan pengganti dan alasannya. Pertukaran berlaku setelah disetujui RPM."],
    ["Gambar jadwal", "membuat gambar jadwal satu bulan untuk dibagikan ke WhatsApp. Sunday Service dan ibadah doa dibuat terpisah."],
    ["Bulan lama", "bisa dibuka lewat Arsip bulan di menu Lainnya (untuk RPM: menu Kelola)."]
  ] },
  { who: "all", icon: "🎵", title: "SETLIST: latihan lagu", tab: "setlist", label: "Buka SETLIST", steps: [
    ["Ibadah Anda terbuka otomatis.", "Setlist dan rundown terbuka pada ibadah tempat Anda bertugas dalam dua minggu ke depan. Bila tidak ada, yang terbuka ibadah raya terdekat. Ganti lewat pilihan jadwal di atas."],
    ["Lihat Lirik & Chord", "membuka lirik, chord, dan pemutar YouTube atau Spotify. Anda bisa mengganti kunci, memakai notasi angka, atau membuka Presenter. Perubahan ini hanya untuk tampilan Anda."],
    ["Perhatikan tanda di kartu lagu.", "OVERTONE berarti naik kunci di tengah lagu, MEDLEY berarti disambung dengan lagu di dekatnya, dan HANYA berarti cuma bagian itu yang dinyanyikan."],
    ["Dresscode dan materi edifikasi", "ada di bagian atas halaman. Ayat yang ditampilkan bisa dibuka untuk dibaca lengkap."],
    ["Rekaman Latihan", "ada di bawah YouTube Playlist. Rekaman latihan sebelum ibadah (biasanya Rabu) dari YouTube atau Google Drive bisa diputar langsung di sini."]
  ] },
  { who: "all", icon: "✅", title: "PRESENCE TRACKING dan CONTACT", tab: "absensi", label: "Buka PRESENCE TRACKING", steps: [
    ["Isi sendiri kehadiran Anda.", "Pilih tanggal, lalu Beribadah atau Pelayanan pada ibadah yang Anda hadiri. Bila ibadah di tempat lain, tulis nama tempatnya. Anda juga bisa menandai tidak hadir."],
    ["Tanggal yang belum tiba", "belum bisa diisi. Absensi dibuka mulai hari itu."],
    ["Contact adalah kelompok cell Anda.", "Pilih dari daftar. Bila belum ada, tambahkan nama, ketua, nomor WhatsApp ketua, lokasi, dan hari rutinnya. Semua Contact bisa dilihat di RP TEAM → Contact."],
    ["Siapa yang bisa melihat?", "Anda dan RPM."]
  ] },
  { who: "all", icon: "📊", title: "PERFORMANCE: catatan pelayanan", tab: "performance", label: "Buka PERFORMANCE", steps: [
    ["Setiap anggota", "melihat catatannya sendiri: jumlah pelayanan, kehadiran, Contact, dan perbandingan antarbulan."],
    ["RPM", "melihat semua tim dan mengisi Catat kehadiran setelah ibadah."],
    ["Hall of Fame", "menampilkan pemenang badge bulan ini dan bulan-bulan sebelumnya."],
    ["Cara menghitung:", "angka pelayanan diambil dari formasi di SCHEDULE. Sesi gabungan seperti 08.00 & 10.30 dihitung dua ibadah, dan ibadah doa dihitung terpisah."]
  ] },
  { who: "all", icon: "👥", title: "RP TEAM: mengenal anggota", tab: "team", label: "Buka RP TEAM", steps: [
    ["Tiga bagian:", "Anggota, Pembicara & Tim Tambahan, dan Contact. Angka di setiap tab dan filter menunjukkan jumlah datanya."],
    ["Ulang tahun minggu ini", "tampil di atas daftar anggota. Kirim ucapan atau buka papannya langsung dari kartu tersebut."],
    ["Hubungi langsung", "lewat ikon WhatsApp, Instagram, atau TikTok di kartu anggota."],
    ["Jadwal bulan ini", "tampil di setiap kartu. Kotak emas berarti bertugas, ungu berarti ibadah doa."],
    ["Pilih nama", "di RP TEAM atau di formasi jadwal untuk membuka profilnya: tab Profil, Papan, Kudos, dan Badge."],
    ["Pembicara & Tim Tambahan", "berisi pembicara, Hamba Tuhan bertugas, dan tim di luar member yang dipakai di rundown dan briefing."]
  ] },
  { who: "all", icon: "📌", title: "Papan profil: ucapan, catatan, dan kudos", tab: "team", label: "Buka RP TEAM", steps: [
    ["Tulis catatan", "di tab Papan pada profil rekan, kapan saja: terima kasih, semangat, atau doa. Pemilik profil mendapat notifikasi."],
    ["Ucapan ulang tahun", "bisa dikirim mulai 7 hari sebelum sampai 3 hari sesudah ulang tahunnya. Ucapan yang dikirim lebih awal baru tampil pada hari ulang tahunnya."],
    ["Terlihat seluruh tim.", "Ucapan dan catatan di papan bisa dibaca semua anggota. Pengirim, pemilik profil, atau RPM bisa menghapusnya."],
    ["Tab Kudos", "mengumpulkan semua kudos yang pernah diterima beserta pesannya."]
  ] },
  { who: "all", icon: "🌱", title: "Contact: bertumbuh bersama", tab: "team", label: "Buka RP TEAM", steps: [
    ["Buka RP TEAM, lalu Contact", "untuk melihat semua kelompok Contact: ketua, hari, lokasi, dan jumlah pelayan RP di dalamnya. Saring per hari atau cari nama dan lokasinya."],
    ["Belum ikut Contact?", "Tekan WA ketua untuk berkenalan, lalu Saya ikut Contact ini setelah bergabung."],
    ["Hubungi CS RP", "untuk dicarikan Contact yang cocok dengan lokasi, genre, dan usia Anda."],
    ["Contact belum ada di daftar?", "Tekan + Tambah Contact, lalu isi nama, ketua, nomor WhatsApp ketua, lokasi, dan hari rutinnya."]
  ] },
  { who: "all", icon: "🏅", title: "Poin, badge, dan kudos", tab: "weekly", label: "Buka MY DASHBOARD", steps: [
    ["Poin harian", "bertambah setiap hari Anda membuka aplikasi. Hari berturut-turut membentuk streak."],
    ["Tantangan bulanan", "memberi bonus poin, misalnya aktif 20 hari, memberi kudos, membaca materi edifikasi, dan mendoakan pokok doa."],
    ["Badge bulanan bergilir", "dihitung ulang setiap bulan. Jumlah yang pernah diraih tampil di profil, dan pemenangnya di Hall of Fame (PERFORMANCE)."],
    ["Kudos", "diberikan setelah ibadah untuk rekan yang bertugas. Pilih beberapa orang sekaligus, lalu kirim sekali."]
  ] },
  { who: "all", icon: "📖", title: "Ayat hari ini dan RP Wrapped", tab: "weekly", label: "Buka MY DASHBOARD", steps: [
    ["Ayat hari ini", "berganti setiap hari dan bisa dibagikan lewat WhatsApp atau sebagai gambar."],
    ["Bagikan gambar", "membuka pratinjau dengan pilihan Salin gambar (tempel sekali di WhatsApp), Bagikan, atau Unduh."],
    ["RP Wrapped", "merangkum pelayanan Anda setahun dan bisa dibagikan sebagai gambar. Tersedia di bulan Desember dan Januari."],
    ["Setelah bertugas,", "kartu Terima kasih sudah melayani muncul di MY DASHBOARD untuk mengingatkan memberi kudos dan mengisi absensi."]
  ] },
  { who: "all", icon: "📢", title: "ANNOUNCEMENT dari RPM", tab: "announce", label: "Buka ANNOUNCEMENT", steps: [
    ["Pengumuman baru", "muncul sebagai pop-up di tengah layar saat Anda membuka aplikasi. Semua pengumuman bisa dibuka lagi lewat menu garis tiga (☰), lalu 📢 ANNOUNCEMENT."],
    ["Tekan Sudah saya baca", "setelah membaca, supaya RPM tahu kabarnya sudah sampai. Nanti saja menunda sampai Anda membuka aplikasi lagi."],
    ["Bagikan", "lewat Kirim ke WA atau Salin bila perlu diteruskan."]
  ] },
  { who: "all", icon: "🗓️", title: "Ketersediaan tugas bulan depan", tab: "weekly", label: "Buka MY DASHBOARD", steps: [
    ["Isi ketersediaan", "di MY DASHBOARD, atau lewat menu ☰ lalu 🗓️ AVAILABILITY. Tandai tiap tanggal ✓ Bisa atau ✕ Tidak bisa, lalu tekan Kirim ketersediaan."],
    ["Isi sebelum bulannya mulai", "supaya RPM bisa menyusun jadwal dengan tepat. Bulan ini sampai 6 bulan ke depan bisa diisi, dan isiannya bisa diubah kapan saja."],
    ["Tanggal yang Tidak bisa", "tidak dapat dipilih untuk Anda saat penyusunan formasi, dan tidak bisa dipakai sebagai pengganti saat tukar jadwal."],
    ["Catatan", "seperti luar kota atau hanya bisa sore hanya terlihat oleh RPM dan Service Coordinator."]
  ] },
  { who: "all", icon: "📲", title: "Memasang aplikasi di HP", tab: "", label: "", steps: [
    ["Buka menu ☰, lalu 📲 INSTALL APP", "untuk melihat langkah sesuai perangkat Anda: iPhone lewat Safari, Android lewat Chrome."],
    ["Setelah terpasang,", "RP HUB terbuka dari ikon di layar HP, layar penuh, dan lebih cepat. Masuk dengan Google sekali lagi di aplikasinya."],
    ["Pengingat pasang aplikasi", "muncul setiap kali Anda membuka lewat browser HP. Tekan Saya sudah memasangnya bila aplikasinya sudah ada."]
  ] },
  { who: "all", icon: "🔔", title: "Notifikasi di HP", tab: "", label: "", steps: [
    ["Buka menu ☰, lalu 🔔 NOTIFICATIONS", "dan tekan Aktifkan notifikasi. Di iPhone, pasang aplikasinya dulu dan buka dari ikonnya."],
    ["Yang dikabarkan:", "pengumuman baru dari RPM, undangan event, dan tugas atau undangan untuk besok (sekitar pukul 18.00)."],
    ["Berlaku per perangkat.", "Aktifkan juga di HP atau laptop lain. Kirim notifikasi uji untuk memastikan sudah masuk."]
  ] },
  { who: "all", icon: "🙏", title: "PRAYER WALL: pokok doa", tab: "prayer", label: "Buka PRAYER WALL", steps: [
    ["Ajukan Pokok Doa", "untuk menulis permohonan. Pilih anonim bila tidak ingin nama Anda terlihat."],
    ["Amin, Saya Mendoakan", "memberi tahu bahwa Anda ikut mendoakan. Tandai Terjawab pada doa Anda sendiri bila sudah dijawab."]
  ] },
  { who: "all", icon: "🌐", title: "Bahasa, tampilan, dan bantuan", tab: "", label: "", steps: [
    ["Bahasa:", "pilih ID atau EN di bagian atas, atau di menu ☰ pada HP. Lirik, ayat, dan materi edifikasi tetap dalam bahasa aslinya."],
    ["Tampilan:", "ukuran huruf A- / A+ dan mode terang atau gelap ada di tempat yang sama."],
    ["Butuh bantuan?", "Tombol WhatsApp hijau langsung menghubungi CS, dan bisa digeser bila menutupi sesuatu. Saran dikirim lewat ikon 💡."],
    ["Menu VERSION", "di menu ☰ berisi catatan perubahan setiap versi aplikasi."]
  ] },
  { who: "all", icon: "☁️", title: "Memastikan data tersimpan", tab: "", label: "", steps: [
    ["Cloud Synced (hijau)", "berarti perubahan sudah tersimpan dan terlihat oleh tim."],
    ["Syncing...", "berarti masih menyimpan. Tunggu sampai hijau sebelum menutup aplikasi."],
    ["Pending Sync", "berarti koneksi terganggu. Perubahan tersimpan di perangkat Anda dan dikirim lagi saat online. Ketuk tandanya untuk mencoba sekarang."]
  ] },
  { who: "wl", icon: "🎼", title: "Menyusun setlist", tab: "setlist", label: "Buka SETLIST", steps: [
    ["Cari di Song Bank dulu.", "Pilih + Dari Song Bank. Bila lagunya belum ada, pilih + Tambah Lagu Baru; lagu itu otomatis masuk ke SONG BANK juga."],
    ["Ambil Chord & Data", "mengisi judul, lirik, chord, dan link dari PsalmNote. Cukup tempel link lagunya."],
    ["Overtone, medley, dan bagian lagu", "diatur lewat Edit pada kartu lagu. Medley juga bisa dibuat lewat tombol Sambung medley di antara dua lagu."],
    ["Tujuan, nuansa, dan penekanan", "terisi dari kerangka lagu edifikasi sesuai segmennya, dan boleh disesuaikan."],
    ["Kelola kata", "di bawah pilihan nuansa untuk menambah, mengubah, atau menghapus kata. Perubahannya berlaku untuk seluruh tim."],
    ["Simpan Key", "menetapkan kunci hasil transpose untuk seluruh tim."],
    ["SHARE SETLIST", "mengirim setlist ke WhatsApp."],
    ["Tambah rekaman latihan", "di bagian Rekaman Latihan: isi tanggal, keterangan, dan link YouTube atau file Google Drive. Untuk Drive, atur akses ke Siapa saja yang memiliki link."]
  ] },
  { who: "wl", icon: "📚", title: "SONG BANK dan lagu ganda", tab: "songbank", label: "Buka SONG BANK", steps: [
    ["Cari dengan judul, artis, atau potongan lirik.", "Ejaan yang sedikit berbeda tetap ditemukan."],
    ["Lagu yang sudah ada akan dikenali.", "Saat menambah lagu, pilih Pakai lagu ini untuk melengkapi data lama, atau Simpan sebagai lagu terpisah bila memang berbeda."],
    ["Periksa lagu ganda", "muncul bila ada lagu yang tercatat dua kali. Pilih yang dipertahankan; riwayat dan link lagu satunya ikut dipindahkan. Penggabungan tidak bisa dibatalkan."],
    ["Versi utama (★)", "menentukan cover lagu dan versi yang tampil pertama."],
    ["Thumbnail atau Daftar.", "Pilih Thumbnail untuk kartu bergambar, atau Daftar untuk tampilan ringkas yang nyaman di HP. Pilihan ini tersimpan di perangkat Anda."]
  ] },
  { who: "wl", icon: "📖", title: "Edifikasi dan dresscode", tab: "setlist", label: "Buka SETLIST", steps: [
    ["Materi edifikasi", "dibuka dari bagian atas SETLIST. WL yang bertugas bisa mengisi atau mengubahnya lewat Edit."],
    ["Dresscode", "ada di Formasi & dresscode. Pilih Gambar untuk WhatsApp untuk membagikannya ke tim."]
  ] },
  { who: "wl", icon: "⏱️", title: "SERVICE RUNDOWN", tab: "rundown", label: "Buka SERVICE RUNDOWN", steps: [
    ["Mulai dari setlist.", "Pilih Teruskan ke Service Rundown di SETLIST, atau Impor dari Setlist di halaman rundown."],
    ["Jam bergeser otomatis.", "Saat mengubah jam atau durasi satu segmen, centang pergeseran otomatis supaya segmen berikutnya menyesuaikan."],
    ["Tampilan HP atau desktop.", "Tampilan HP menyusun tiap segmen sebagai kartu; tampilan desktop memakai tabel lengkap. Saat dicetak, rundown selalu memakai tabel."],
    ["Info & Crew", "mengisi pembicara, Hamba Tuhan pembuka dan penutup ibadah, serta tim tambahan dari RP TEAM → Pembicara & Tim Tambahan."],
    ["Dua jam ibadah.", "Untuk jadwal seperti 08.00 & 10.30, tulis jam segmen untuk Ibadah 1. Jam Ibadah 2 dihitung otomatis; segmen sebelum Ibadah 1 dihitung persiapan. Pakai Selaraskan jam ke Ibadah 1 bila jamnya belum pas."],
    ["Memilih PIC", "langsung dari Pembicara dan Hamba Tuhan di rundown, yang bertugas di jadwal itu, anggota RP TEAM, serta daftar Pembicara & Tim Tambahan. Ketik di kolom cari untuk menemukan nama."],
    ["Bagikan ke tim", "lewat Kirim Briefing, atau Unduh PDF (A4 landscape). Print ada di menu Lainnya."]
  ] },
  { who: "wl", icon: "🔔", title: "SOP & DEADLINE setlist", tab: "sop", label: "Buka SOP & DEADLINE", steps: [
    ["Urutan mingguannya:", "WL submit lagu Sabtu (H-8), finalisasi Minggu (H-7), publish Senin (H-6), kirim ke Media Rabu (H-4), dan latihan Kamis (H-3)."],
    ["Reminder", "muncul mulai H-2 sebelum tiap deadline. Pilih Tandai Selesai supaya reminder tahap itu berhenti."]
  ] },
  { who: "rpm", icon: "🛠️", title: "Mengatur jadwal dan event", tab: "schedule", label: "Buka SCHEDULE", steps: [
    ["Plot jadwal rutin otomatis", "di menu Kelola membuat jadwal ibadah satu bulan sekaligus."],
    ["Tambah ibadah khusus / event", "dipakai untuk hari raya, latihan, rapat, atau retreat. Bila bukan ibadah, acaranya menjadi undangan dan Anda memilih siapa yang diundang."],
    ["Online atau offline.", "Untuk acara online, tempel link Zoom atau Google Meet; tombol gabung muncul di undangan. Untuk acara offline, tulis nama tempatnya."],
    ["Bagikan undangan", "lewat Kirim undangan WA atau Salin undangan. Isinya sudah lengkap: waktu, tempat atau link, dan keterangan."],
    ["Edit formasi", "mengatur pelayan di setiap posisi. Permintaan tukar jadwal disetujui di bagian Tukar jadwal."]
  ] },
  { who: "rpm", icon: "🗓️", title: "Menyusun formasi dengan ketersediaan tim", tab: "schedule", label: "Buka SCHEDULE", steps: [
    ["Lihat ketersediaan tim", "di SCHEDULE (bagian Ketersediaan tim), di MY DASHBOARD, atau di menu Kelola. Tabelnya bisa disaring per posisi dan menampilkan catatan anggota."],
    ["Di kalender,", "tanda ✕ dengan angka berarti ada yang tidak bisa pada tanggal itu. Ketuk tanggalnya untuk melihat siapa saja."],
    ["Saat Edit formasi,", "anggota yang tidak bisa tidak dapat dicentang. Bila sudah tercentang sebelumnya, kotaknya diberi tanda merah supaya bisa diganti."],
    ["Belum mengisi?", "Ingatkan lewat WA dari daftar Belum mengisi. RPM dan Service Coordinator juga bisa mengisikan untuk anggota yang mengabari langsung."]
  ] },
  { who: "rpm", icon: "🔒", title: "Keamanan dan cadangan data", tab: "schedule", label: "Buka SCHEDULE", steps: [
    ["Cadangan otomatis", "dibuat setiap hari sekitar pukul 18.00 (seluruh data aplikasi) dan setiap jam saat ada perubahan jadwal atau anggota."],
    ["Unduh cadangan data lengkap", "di menu Kelola pada SCHEDULE. Simpan file-nya di tempat aman, misalnya Google Drive pribadi, karena berisi data pribadi anggota."],
    ["Hak mengubah data", "diperiksa di server: jadwal, formasi, event, posisi, cabang, banner, dan daftar RPM hanya oleh RPM; profil hanya oleh pemiliknya atau RPM."],
    ["Bila muncul Konfirmasi akun Google,", "tekan sekali dan pilih akun yang sama. Perubahan tetap tersimpan di perangkat sampai terkirim."]
  ] },
  { who: "rpm", icon: "📢", title: "Membuat pengumuman", tab: "announce", label: "Buka ANNOUNCEMENT", steps: [
    ["Buat pengumuman", "lewat menu garis tiga (☰), lalu 📢 ANNOUNCEMENT. Tulis judul dan isinya; format WA seperti *tebal* dan link bisa dipakai, gambar boleh ditambahkan."],
    ["Pilih penerimanya.", "Seluruh tim, atau hanya posisi dan cabang tertentu. Tandai Penting, sematkan di MY DASHBOARD, atau atur tanggal berakhirnya."],
    ["Kirim juga ke grup WA", "setelah terbit, supaya yang jarang membuka aplikasi tetap tahu."],
    ["Lihat siapa yang sudah membaca", "lewat tombol Dibaca. Yang belum membaca bisa diingatkan lewat WA."]
  ] },
  { who: "rpm", icon: "📤", title: "Materi edifikasi bulanan", tab: "schedule", label: "Buka SCHEDULE", steps: [
    ["Unggah materi", "menerima file Word (.docx) dan mengisi bagian-bagiannya otomatis. Periksa hasilnya, termasuk baris yang tidak masuk ke bagian mana pun, sebelum disimpan."],
    ["Status tiap minggu", "terlihat di Tema & edifikasi, misalnya Lengkap atau baru sebagian terisi."]
  ] },
  { who: "rpm", icon: "🛡️", title: "Anggota, akses, dan data tim", tab: "team", label: "Buka RP TEAM", steps: [
    ["Beri akses lewat Whitelist.", "Daftarkan Gmail anggota baru lewat ikon 🛡️ supaya bisa masuk."],
    ["Cocokkan nama yang berbeda.", "Nama di formasi harus sama dengan nama panggilan di RP TEAM. Yang tidak cocok muncul di PERFORMANCE."],
    ["Hak akses WL dan MD", "dipilih terpisah di Edit Profil (Hak Akses Sistem) atau Whitelist."],
    ["Pembicara & Tim Tambahan", "dikelola RPM dan Service Coordinator di RP TEAM. Kontaknya hanya terlihat oleh pengelola."],
    ["Belum ikut Contact", "di RP TEAM → Contact menampilkan siapa saja yang belum punya Contact, lengkap dengan tombol WhatsApp."],
    ["Kelola daftar Contact", "di tab PRESENCE TRACKING untuk merapikan kelompok yang tercatat dua kali."],
    ["Reminder WhatsApp otomatis", "diaktifkan di SOP & DEADLINE."]
  ] }
];
const RP_GUIDE_GROUPS = [['all', 'Untuk semua anggota'], ['wl', 'Khusus WL / MD'], ['rpm', 'Khusus RPM']];
const RP_GUIDE_NEWS = [["Rundown untuk dua jam ibadah & PIC dari RP TEAM", "rundown"], ["Profil dengan papan ucapan, catatan, dan kudos", "team"], ["Daftar Contact di RP TEAM", "team"], ["Rekaman latihan di SETLIST", "setlist"], ["Pembicara & Tim Tambahan", "team"], ["Poin, badge, dan kudos", "weekly"], ["Rundown bisa diunduh sebagai PDF", "rundown"], ["Catatan versi di menu VERSION", "version"], ["Notifikasi pengumuman, undangan, dan tugas", "notif"], ["Ketersediaan tugas bulan depan", "weekly"], ["Aplikasi bisa dipasang di HP", ""]];

const RP_APPS_FAQ_ITEMS = [
  {
    id: 'faq-sop-reminder',
    q: 'Apakah reminder deadline SOP setlist terkirim otomatis ke WhatsApp?',
    a: 'Ya. Bila RPM mengaktifkan <strong>🤖 Kirim WA Otomatis (Fonnte)</strong> di tab <strong>SOP &amp; DEADLINE</strong>, setiap pagi ±07.00 WIB server mengirim 1 pesan ringkasan per orang (WL, MD, RPM, Media, EO, tim bertugas) untuk tahap yang jatuh tempo H-2 dan di hari deadline. Tahap yang sudah ditandai selesai tidak diingatkan lagi. Tombol WA sekali klik tetap tersedia sebagai cadangan. Pastikan <strong>Nomor WhatsApp</strong> di profil Anda benar (wajib diisi saat pertama login).'
  },
  {
    id: 'faq-whitelist',
    q: 'Saya sudah Sign in Google, kenapa muncul pesan email belum terdaftar di Whitelist?',
    a: 'Aplikasi ROYAL PRIESTHOOD Digital HUB menggunakan Gatekeeper Cloud Whitelist untuk menjaga privasi data tim dan jadwal pelayanan. Silakan hubungi koordinator RPM melalui tombol CS Pelayanan (ikon WhatsApp hijau compact yang bisa digeser) untuk mendaftarkan alamat Gmail Anda ke Whitelist.'
  },
  {
    id: 'faq-rbac',
    q: "Kenapa beberapa tombol, misalnya menu Kelola atau Tambah Member, tidak ada di akun saya?",
    a: "Tombol itu khusus RPM. WL dan MD melihat tombol untuk mengelola lagu dan rundown. Bila peran Anda belum sesuai, hubungi RPM."
  },
  {
    id: 'faq-psalmnote',
    q: 'Bagaimana cara mengimpor lagu, chord, dan data lengkap dari PsalmNote (psalmnote.com)?',
    a: 'Buka modal <strong>Tambah Lagu Baru</strong> atau <strong>Edit Lagu</strong> (di Setlist atau Song Bank), klik link <em>Cari Lagu di PsalmNote ↗</em> atau salin URL halaman lagu <code>https://www.psalmnote.com/song/...</code>, tempelkan di kotak impor PsalmNote, lalu tekan <strong>⚡ Ambil Chord & Data</strong>. Sistem otomatis mengisi Title, Artist, Album, Cover, Song type, Language, Key, Urutan lagu, Lirik + Chord rapi, serta daftar versi YouTube/Spotify bila tersedia.'
  },
  {
    id: 'faq-transpose',
    q: 'Apakah mengubah Transpose Chord atau Number Notation di Setlist akan mengubah setlist untuk anggota lain?',
    a: 'Tidak langsung berubah untuk tim — tombol <strong>↑ Higher / ↓ Lower</strong>, grid kunci <strong>A–Ab</strong>, <strong>Number notation</strong>, <strong>◫ Split</strong>, dan <strong>🖥️ Presenter</strong> adalah preferensi latihan pribadi agar penyanyi/pemusik bebas mencoba kunci masing-masing. Namun jika Anda berhak edit (WL/MD/RPM) dan ingin menetapkan kunci hasil transpose untuk satu tim, klik tombol hijau <strong>💾 Simpan Key</strong>.'
  },
  {
    id: 'faq-media-inline',
    q: 'Bisakah memutar YouTube dan Spotify langsung di dalam aplikasi tanpa membuka banyak tab browser?',
    a: 'Ya! Di bagian bawah setiap lagu pada tab <strong>SETLIST</strong> maupun modal <strong>Lihat Lirik</strong> di <strong>SONG BANK</strong>, tersedia panel 2 kolom <strong>YouTube</strong> & <strong>Spotify</strong> sesuai daftar versi lagu yang ditambahkan (termasuk hasil impor otomatis dari PsalmNote). Pastikan link yang ditempel adalah URL valid (<code>https://youtu.be/...</code>, <code>youtube.com/live/...</code>, <code>open.spotify.com/track/...</code>), bukan sekadar teks judul video. Cukup klik baris versinya untuk memutar player inline, atau klik <strong>▶ Putar di Sini</strong> untuk playlist Setlist.'
  },
  {
    id: 'faq-song-search',
    q: 'Saya lupa judul lagu tapi ingat sepenggal lirik atau ejaannya sedikit beda (misalnya "sbab" vs "sebab"). Apakah tetap ketemu di Song Bank?',
    a: 'Ya! Pencarian Song Bank dirancang sensitif terhadap lirik: sistem otomatis membersihkan tanda chord di tengah kata/atas lirik, mengabaikan tanda baca/apostrof, menyamakan singkatan lirik ibadah umum (seperti <code>s&#39;bab</code> ↔ <code>sebab</code>, <code>s&#39;perti</code> ↔ <code>seperti</code>, <code>s&#39;lalu</code> ↔ <code>selalu</code>, <code>t&#39;rima</code> ↔ <code>terima</code>), dan langsung menyorot baris lirik yang cocok pada hasil pencarian.'
  },
  {
    id: 'faq-floating-wa',
    q: 'Apakah tombol hijau WhatsApp CS di pojok kanan bawah bisa dipindahkan jika menutupi tombol Edit / Hapus?',
    a: 'Bisa! Tekan dan tahan (klik & seret di laptop atau sentuh & geser di HP) ikon WhatsApp CS ke bagian layar mana pun yang nyaman. Posisi terakhir akan tersimpan otomatis di browser Anda, dan klik singkat tetap membuka chat CS Pelayanan.'
  },
  {
    id: 'faq-profile-photo',
    q: "Bagaimana cara mengganti foto profil?",
    a: "Pilih foto Anda di bagian atas, lalu Ganti Foto &amp; Edit Profil Pelayanan. Di HP ada juga tombol Ambil selfie. Gunakan foto dengan wajah yang terlihat jelas supaya mudah dikenali anggota lain."
  },
  {
    id: 'faq-data-loss',
    q: 'Bagaimana cara memastikan data Setlist, Lagu, atau Jadwal yang saya input sudah benar-benar aman tersimpan?',
    a: 'Setelah klik tombol <strong>Simpan</strong>, perhatikan indikator status di kanan atas header. Pastikan statusnya berubah dari <strong>Syncing...</strong> menjadi <strong>Cloud Synced (titik hijau)</strong> sebelum menutup aplikasi. Aplikasi juga menyimpan perubahan tertunda di browser dan menggabungkannya otomatis bila ada update dari perangkat lain.'
  },
  {
    id: 'faq-concurrent',
    q: 'Bagaimana kalau saya dan WL lain mengisi Setlist atau Prayer Wall di waktu yang bersamaan?',
    a: 'Aman. Sistem modular <code>v2</code> memisahkan penyimpanan untuk <em>Core</em> (Tim & Song Bank), <em>Community</em> (Prayer Wall & Tukar Jadwal), dan <em>Services per Bulan</em>. Bila dua orang menambahkan lagu berbeda pada minggu yang sama, fitur <em>3-Way Merge</em> akan mempertahankan kedua lagu tersebut. Hanya hindari mengedit teks lirik dari 1 lagu yang sama persis di detik yang sama.'
  },
  {
    id: 'faq-shared-setlist',
    q: 'Kenapa Putat Pagi (Raya 1 & 2) atau Ciputra World memakai satu Setlist yang sama?',
    a: 'Ibadah Raya 1 dan Raya 2 di hari Minggu yang sama di cabang yang sama memang berbagi susunan lagu yang identik agar tim pelayan hanya perlu menyusun dan mencetak satu Setlist.'
  },
  {
    id: 'faq-add-song',
    q: "Lagu yang mau dipakai belum ada di Song Bank. Apakah harus diinput dua kali?",
    a: "Tidak. Pilih + Tambah Lagu Baru di SETLIST, dan lagunya otomatis tersimpan di SONG BANK juga. Bila ternyata sudah ada, aplikasi akan memberi tahu."
  },
  {
    id: 'faq-bible-link',
    q: 'Bisakah ayat Alkitab pada Edifikasi dibuka langsung untuk dibaca lengkap?',
    a: 'Ya! Klik langsung pada ayat utama maupun pil-pil ayat pendukung (misalnya <em>Matius 1:18–25</em> atau <em>Roma 3:23</em>) — browser akan langsung mengarahkan Anda ke pasal tersebut di situs/aplikasi <strong>YouVersion Alkitab (Terjemahan Baru)</strong>.'
  },
  {
    id: 'faq-swap',
    q: "Bagaimana cara mengajukan dan membatalkan tukar jadwal?",
    a: "Buka SCHEDULE, lalu pilih Ajukan tukar jadwal di bagian Tukar jadwal. Tentukan pengganti dan alasannya, lalu tunggu persetujuan RPM. Pengajuan Anda sendiri bisa dibatalkan dari kartunya."
  },
  {
    id: 'faq-archive',
    q: "Di mana saya bisa melihat jadwal atau setlist bulan-bulan sebelumnya?",
    a: "Buka SCHEDULE, pilih Arsip bulan di menu Lainnya (untuk RPM: menu Kelola), lalu pilih Muat &amp; Lihat pada bulan yang dicari."
  },
  {
    id: 'faq-images',
    q: 'Apakah upload gambar Banner atau foto Dresscode beresolusi besar akan membuat aplikasi berat atau gagal simpan?',
    a: 'Tidak. Saat diunggah, aplikasi otomatis menjalankan <em>auto-resize</em> dan kompresi cerdas ke format <strong>WebP / JPEG</strong> (untuk slide banner maksimal <code>1440×540 px</code> dengan target ukuran sangat ringan) lalu menyimpannya ke storage file terpisah di Cloudflare R2 (<code>/api/media</code>), sehingga tampilan tetap tajam sekaligus hemat kuota dan cepat dimuat.'
  },
  {
    id: 'faq-prayer-comment',
    q: 'Bisakah saya mengedit/menghapus Pokok Doa yang sudah saya tulis atau menghapus komentar lagu?',
    a: 'Bisa. Pada kartu Prayer Wall yang Anda buat (atau bila Anda RPM), tersedia tombol <strong>Edit</strong>, <strong>Hapus</strong>, dan <strong>✅ Terjawab</strong>. Untuk komentar pada lagu Setlist, penulis komentar atau RPM dapat menghapusnya lewat tombol <strong>✕</strong> di sebelah kanan komentar.'
  },
  {
    id: 'faq-iphone-login',
    q: 'Kenapa saat login Google dari link WhatsApp di iPhone layarnya hanya putih kosong?',
    a: 'Di iPhone, membuka link langsung dari dalam WhatsApp memakai browser internal yang sering membatasi popup login Google. Ketuk menu <strong>⋯ / Share → Buka di Safari</strong> (atau tekan tombol <strong>📋 Salin Link untuk Dibuka di Safari</strong> di popup login lalu tempel di aplikasi Safari), dan pastikan <em>Settings → Safari → Block Pop-ups</em> dalam keadaan <strong>OFF</strong>.'
  },
  {
    id: 'faq-feedback-mobile-desktop',
    q: 'Bagaimana cara mengirim saran, feedback, atau laporan error ke Super Admin dari HP maupun Laptop?',
    a: 'Setelah login: di <strong>Laptop / Desktop</strong> klik ikon <strong>💡</strong> di pojok kanan atas header; di <strong>HP / Mobile</strong> buka menu <strong>☰</strong> di pojok kanan atas lalu pilih <strong>💡 Feedback</strong>. Pilih kategori, beri rating bintang, dan tulis pesan Anda — laporan langsung masuk ke dashboard Super Admin.'
  },
  {
    id: 'faq-display',
    q: 'Layar terasa silau/kurang kontras saat dipakai di tempat terang atau tulisannya terlalu kecil di HP, bagaimana mengaturnya?',
    a: 'Di <strong>Desktop</strong>, klik ikon tema <strong>☀️ / 🌙</strong> atau <strong>A- / A+</strong> di pojok kanan atas header. Di <strong>HP / Mobile</strong>, buka menu <strong>☰</strong> di pojok kanan atas untuk mengatur tema maupun <em>Ukuran Font</em>.'
  },
  { id: "faq-forget-profile", q: "Kenapa formulir profil terus muncul setiap saya membuka aplikasi?", a: "Masih ada data yang kosong. Lihat tulisan \"Masih kurang\" di bagian atas formulir, isi bagian itu, lalu simpan. Setelah lengkap, formulirnya tidak muncul lagi." },
  { id: "faq-absensi-late", q: "Saya lupa mengisi absensi minggu lalu. Masih bisa?", a: "Bisa. Buka tab PRESENCE TRACKING, pilih tanggalnya di kalender, isi, lalu simpan. Tanggal yang belum diisi diberi garis putus-putus." },
  { id: "faq-contact-missing", q: "Contact saya tidak ada di daftar. Bagaimana?", a: "Pilih Tambah Contact baru, lalu isi nama, ketua, nomor WhatsApp ketua, lokasi, dan hari rutinnya. Anggota lain bisa langsung memilihnya. Data Contact bisa diubah oleh orang yang menambahkannya atau RPM." },
  { id: "faq-song-dup", q: "Saya mau menambah lagu, tetapi muncul pesan lagunya sudah ada. Bagaimana?", a: "Bila memang lagu yang sama, pilih Pakai lagu ini. Chord atau link yang Anda isi akan melengkapi data yang masih kosong. Bila judulnya sama tetapi lagunya berbeda, pilih Simpan sebagai lagu terpisah." },
  { id: "faq-wa-double", q: "Gambar yang saya kirim ke WhatsApp muncul dua kali. Kenapa?", a: "Pakai tombol Salin gambar di pratinjau, lalu tempel sekali di WhatsApp. Menu salin bawaan HP atau laptop kadang menyimpan dua salinan gambar sekaligus." },
  { id: "faq-board-visible", q: "Siapa yang bisa membaca ucapan dan catatan di profil saya?", a: "Semua anggota RP TEAM yang masuk. Anda bisa menghapus ucapan atau catatan di papan Anda sendiri." },
  { id: "faq-contact-find", q: "Saya belum punya Contact. Bagaimana memilih yang cocok?", a: "Buka RP TEAM, lalu Contact. Hubungi ketuanya lewat WA ketua, atau tekan Hubungi CS RP supaya dicarikan Contact yang cocok dengan lokasi, genre, dan usia Anda." },
  { id: "faq-rehearsal-drive", q: "Rekaman latihan dari Google Drive tidak bisa diputar. Kenapa?", a: "Pastikan yang ditempel adalah link file, bukan folder, dan aksesnya Siapa saja yang memiliki link. Tombol Buka Tab tetap bisa dipakai." },
  { id: "faq-language", q: "Apakah mengganti bahasa memengaruhi anggota lain?", a: "Tidak. Pilihan bahasa hanya berlaku di perangkat Anda." }
];

window.__guideFaqOpen = window.__guideFaqOpen || {};
window.__guideOpen = window.__guideOpen || {};

function refreshGuideResults() {
  const wrap = document.getElementById('appsGuideResultsWrap');
  if (wrap) wrap.innerHTML = renderAppsGuideResultsHtml();
}

function toggleGuideFaq(id) {
  window.__guideFaqOpen[id] = !window.__guideFaqOpen[id];
  refreshGuideResults();
}

function setGuideSectionFilter(mode) {
  APP_STATE.guideSectionFilter = mode;
  saveState(true);
  renderCurrentView();
}

function onGuideSearchInput(val) {
  APP_STATE.guideSearch = val;
  refreshGuideResults();
}

// Bagian yang tertutup tidak ikut tercetak, jadi semuanya dibuka dulu
function printAppsGuide() {
  window.__guidePrint = true;
  refreshGuideResults();
  setTimeout(() => {
    window.print();
    window.__guidePrint = false;
    refreshGuideResults();
  }, 60);
}

// Pencarian juga mengenali teks Inggris bila bahasa itu yang dipakai
function guideMatches(q, parts) {
  const text = parts.map(p => { const s = String(p).replace(/<[^>]+>/g, '').replace(/&amp;/g, '&'); return s + ' ' + i18n(s); }).join(' ').toLowerCase();
  return q.split(/\s+/).every(w => text.includes(w));
}

function renderGuideSectionHtml(sec, q) {
  const open = !!q || window.__guidePrint || window.__guideOpen[sec.title];
  const button = sec.tab && (sec.tab !== 'sop' || canAccessSopTab());
  return `
    <details class="apple-card-soft border border-white/[0.08] group" ${open ? 'open' : ''}>
      <summary onclick="window.__guideOpen['${escapeJsArg(sec.title)}'] = !this.parentElement.open" class="list-none [&::-webkit-details-marker]:hidden cursor-pointer p-4 flex items-center gap-3">
        <span class="text-xl shrink-0" aria-hidden="true">${sec.icon}</span>
        <span class="flex-1 min-w-0 text-sm sm:text-base font-bold">${escapeHtml(sec.title)}</span>
        <svg class="w-4 h-4 shrink-0 opacity-70 transition group-open:rotate-180" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>
      </summary>
      <div class="px-4 pb-4 space-y-4">
        <ul class="space-y-2.5 text-sm leading-relaxed list-disc pl-5">
          ${sec.steps.map(([head, body]) => `<li><strong>${escapeHtml(head)}</strong> <span class="opacity-85">${escapeHtml(body)}</span></li>`).join('')}
        </ul>
        ${button ? `<button onclick="navigateTo('${sec.tab}')" class="no-print px-4 py-2.5 rounded-full bg-rpGold/20 hover:bg-rpGold/30 text-rpGold text-xs font-bold transition">${escapeHtml(sec.label)}</button>` : ''}
      </div>
    </details>`;
}

function renderAppsGuideResultsHtml() {
  const q = (APP_STATE.guideSearch || '').trim().toLowerCase();
  const mode = APP_STATE.guideSectionFilter || 'all';
  const guides = mode === 'faq' ? [] : RP_GUIDE_SECTIONS.filter(s => !q || guideMatches(q, [s.title, ...s.steps.flat()]));
  const faqs = mode === 'guide' ? [] : RP_APPS_FAQ_ITEMS.filter(f => !q || guideMatches(q, [f.q, f.a]));

  if (!guides.length && !faqs.length) {
    return `
      <div class="apple-card p-8 text-center space-y-2">
        <div class="font-bold text-sm">Panduan atau FAQ tidak ditemukan</div>
        <p class="text-sm opacity-75">Coba kata kunci lain, misalnya absensi, tukar jadwal, medley, atau selfie.</p>
      </div>`;
  }

  const news = mode === 'all' && !q ? `
    <section class="apple-card p-4 sm:p-5 space-y-3">
      <h3 class="text-lg font-bold">Yang baru di aplikasi</h3>
      <div class="flex flex-wrap gap-2">
        ${RP_GUIDE_NEWS.map(([text, tab]) => `<button onclick="${tab === 'notif' ? 'pushOpenSettings()' : tab ? `navigateTo('${tab}')` : 'pwaOpenGuide()'}" class="px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs font-semibold text-left">${escapeHtml(text)}</button>`).join('')}
      </div>
    </section>` : '';

  const guideHtml = guides.length ? `
    <section class="space-y-5">
      <h3 class="text-lg font-bold text-rpGold">Panduan langkah demi langkah</h3>
      ${RP_GUIDE_GROUPS.map(([who, label]) => {
        const list = guides.filter(s => s.who === who);
        return list.length ? `
          <div class="space-y-2.5">
            <h4 class="text-sm font-bold opacity-80">${label}</h4>
            <div class="grid grid-cols-1 lg:grid-cols-2 gap-2.5 items-start">${list.map(s => renderGuideSectionHtml(s, q)).join('')}</div>
          </div>` : '';
      }).join('')}
    </section>` : '';

  const faqHtml = faqs.length ? `
    <section class="space-y-3">
      <h3 class="text-lg font-bold text-rpGold">FAQ — Pertanyaan yang Sering Diajukan (${faqs.length})</h3>
      <div class="space-y-2.5">
        ${faqs.map(item => {
          const open = !!q || window.__guidePrint || !!window.__guideFaqOpen[item.id];
          return `
            <div class="apple-card-soft border border-white/[0.08] overflow-hidden">
              <button onclick="toggleGuideFaq('${escapeJsArg(item.id)}')" aria-expanded="${open}" class="w-full text-left p-4 flex items-center justify-between gap-3 hover:bg-white/[0.04] transition">
                <span class="font-bold text-sm">${escapeHtml(item.q)}</span>
                <span class="text-rpGold font-bold text-sm shrink-0" aria-hidden="true">${open ? '−' : '+'}</span>
              </button>
              ${open ? `<div class="px-4 pb-4 pt-1 border-t border-white/[0.07] text-sm opacity-85 leading-relaxed">${item.a}</div>` : ''}
            </div>`;
        }).join('')}
      </div>
    </section>` : '';

  const reference = mode !== 'faq' && !q ? `
    <details class="apple-card" ${window.__guidePrint || window.__guideOpen.ref ? 'open' : ''}>
      <summary onclick="window.__guideOpen.ref = !this.parentElement.open" class="cursor-pointer p-4 sm:p-5 text-base font-bold">Siklus setlist mingguan dan pembagian peran</summary>
      <div class="px-4 sm:px-5 pb-5 space-y-6">
        <div class="space-y-3">
          <h3 class="text-lg font-bold">Siklus Setlist Mingguan – RP</h3>
          <p class="text-xs opacity-75">Contoh: WL bertugas Minggu, 20 Desember 2026. Reminder WA muncul H-2 sebelum tiap deadline dan di hari deadline.</p>
          ${renderSopTimelineHtml(new Date(2026, 11, 20, 12))}
        </div>
        <div class="space-y-3">
          <h3 class="text-lg font-bold">Pembagian Peran di ROYAL PRIESTHOOD Digital HUB</h3>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            ${RP_GUIDE_ROLE_MATRIX.map(r => `
              <div class="apple-card-soft p-4 space-y-2 border border-white/10">
                <span class="inline-block px-3 py-1 rounded-full text-xs font-extrabold ${r.badge}">${escapeHtml(r.role)}</span>
                <p class="text-sm opacity-85 leading-relaxed">${escapeHtml(r.desc)}</p>
              </div>`).join('')}
          </div>
        </div>
      </div>
    </details>` : '';

  return `${news}${guideHtml}${faqHtml}${reference}`;
}

function renderAppsGuideTab() {
  const mode = APP_STATE.guideSectionFilter || 'all';
  const tab = (id, label) => `<button onclick="setGuideSectionFilter('${id}')" aria-pressed="${mode === id}" class="px-4 py-2 rounded-full text-xs font-bold transition ${mode === id ? 'bg-rpGold text-[#090C11]' : 'bg-white/[0.06] hover:bg-white/10'}">${label}</button>`;
  return `
    <div class="space-y-6">
      <div class="apple-card p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 class="text-xl sm:text-2xl font-bold">Panduan Pemakaian & FAQ ROYAL PRIESTHOOD Digital HUB</h2>
          <p class="text-sm opacity-75 mt-1">Petunjuk singkat per fitur, sesuai peran Anda, dan jawaban untuk pertanyaan yang sering muncul.</p>
        </div>
        <div class="no-print flex flex-wrap items-center gap-2 shrink-0">
          <button onclick="printAppsGuide()" class="px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold border border-white/15">🖨️ Print / Simpan PDF</button>
          <a href="https://wa.me/6281340538536?text=Halo%20CS%20Royal%20Priesthood%2C%20saya%20butuh%20bantuan%20mengenai%20penggunaan%20aplikasi." target="_blank" rel="noopener noreferrer" class="px-4 py-2 rounded-full wa-green-btn text-xs font-bold">💬 Hubungi CS RP</a>
        </div>
      </div>
      <div class="no-print flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-2">
          ${tab('all', 'Semua')}
          ${tab('guide', `📖 Panduan Pemakaian (${RP_GUIDE_SECTIONS.length})`)}
          ${tab('faq', `❓ FAQ (${RP_APPS_FAQ_ITEMS.length})`)}
        </div>
        <div class="relative sm:w-80">
          <input type="text" id="guideSearchInput" value="${escapeHtml(APP_STATE.guideSearch || '')}" oninput="onGuideSearchInput(this.value)" placeholder="🔍 Cari panduan, tombol, atau FAQ..." class="w-full pl-4 pr-4 py-2 rounded-full bg-white/[0.06] border border-white/15 text-xs focus:border-rpGold focus:outline-none transition" />
        </div>
      </div>
      <div id="appsGuideResultsWrap" class="space-y-6">${renderAppsGuideResultsHtml()}</div>
    </div>`;
}
