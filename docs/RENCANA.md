# Rencana kerja Absensi BKR baru

Disusun 23 Desember 2026. Aturan bisnis yang harus dipertahankan ada di [ATURAN-BISNIS.md](ATURAN-BISNIS.md).

## Yang sudah diputuskan

- Aplikasi web React dengan database Supabase, bisa dipasang di HP sebagai PWA.
- Dua project Supabase paket gratis untuk prod: satu Arcadia, satu MDL. Development memakai Supabase lokal di Docker.
- Satu source code untuk dua cabang. Tiap cabang punya domain, database, dan akun sendiri, jadi tidak ada pilihan cabang di aplikasi.
- Scan QR langsung menyimpan absen, dengan tombol Batalkan. Scan hanya ada di MDL; Arcadia memakai pilih nama.
- Setiap kakak masuk dengan akun Google-nya sendiri, dengan peran Kakak Pembina atau Superadmin. Akun baru perlu disetujui superadmin. Menghapus anak atau kegiatan, menutup periode, serta mengelola pembina, jadwal, dan akun hanya untuk superadmin.
- Kelas dihapus. Semua pengelompokan anak memakai umur dari tanggal lahir.
- Tampilan dirancang ulang untuk HP lebih dulu, bertema anak-anak, dan tetap nyaman di desktop.

## Urutan fase

| Fase | Isi | Hasil | Perkiraan kerja saya |
|---|---|---|---|
| 0 | Persiapan | Docker jalan, bahan terkumpul | Tergantung instalasi Docker |
| 1 | Fondasi dan database | Database lokal, login dua peran, tes aturan akses | 30 menit |
| 2 | Desain dan kerangka aplikasi | Tampilan dasar disetujui, PWA bisa dipasang | 30 menit |
| 3 | Anak dan kegiatan | Kelola anak, kegiatan, dan Hari Ini | 45 menit |
| 4 | Absen | Scan QR MDL, pilih nama di dua cabang | 45 menit |
| 5 | Periode dan poin | Poin, GEMAR, dan tutup periode Arcadia | 20 menit |
| 6 | Laporan dan Follow Up | Grafik, unduhan, daftar Follow Up MDL | 30 menit |
| 7 | Pindah data dan rilis | Aplikasi lama digantikan, satu cabang per satu | 30 menit |
| 8 | Pembina dan jadwal | Data pembina, jadwal pelayanan MDL | 30 menit |
| 9 | Cetak kartu | Cetak kartu MDL dari aplikasi | 20 menit |
| 10 | Akun kakak | Login Google, halaman sambutan, peran, Jadwal Saya | 30 menit |
| 11 | Penggembalaan | Khusus MDL: pembagian anak ke kakak, daftar anak setiap kakak, ringkasan superadmin | 30 menit |
| 12 | Notifikasi, filter, dan pengaturan | Jadwal terbit dan pengingat MDL, filter detail, tema gelap, pengaturan suara | 60 menit |
| 13 | Kecepatan dan keandalan | Dites dengan data dan jumlah HP seukuran aslinya di Supabase lokal | 60 menit |
| 14 | Pelengkap kartu dan penggembalaan | Rekap uang cetak ulang, cetak ulang gratis untuk salah nama, riwayat gembala | 30 menit |
| 15 | Laporan ibadah digital | Khusus MDL: isi laporan di HP, tanda tangan koordinator, dua lembar PDF, laporan persembahan | 60 menit |

Angka di kolom terakhir perkiraan kasar untuk menulis kode dan menjalankan tes. Waktu Anda memeriksa tiap fase, menyiapkan bahan, dan mencoba di HP belum termasuk, dan kemungkinan bagian itu yang paling lama.

Fase 2 tidak butuh database, jadi bisa dikerjakan lebih dulu kalau Docker belum siap.

**Urutan sekarang (27 Desember 2026):** rilis masih ditunda, tetapi database prod kedua cabang sudah disiapkan dan masih kosong. Fitur, kecepatan, dan keandalan tetap diselesaikan dulu di Supabase lokal.

**Status 26 Desember 2026:** Fase 2 dan Fase 3 selesai. Kode Fase 4 sudah jadi, tetapi belum dicoba di HP dan dengan kartu asli. Fase 5 selesai dan aturan barunya sudah disetujui. Kode Fase 6 sudah jadi, dan aturan hitungnya sudah disetujui. Angkanya belum dicocokkan dengan Google Sheets. Kode Fase 8 sudah jadi dan aturan barunya sudah disetujui. Kode Fase 9 sudah jadi, dan aturannya sudah disetujui, tetapi kartunya belum pernah dicetak. Kode Fase 10 sudah jadi dan aturannya sudah disetujui, tetapi login Google yang sungguhan belum bisa dicoba. Kode Fase 11 sudah jadi dan aturannya sudah disetujui. Kode Fase 12 sudah jadi dan aturannya sudah disetujui, tetapi notifikasinya belum dicoba di HP. Fase 7 sedang berjalan: latihan pindah data pertama cocok semua. Aturan database Fase 3 sampai 6 dan Fase 8 sampai 12 sudah lolos tes di Postgres milik Supabase, dan sejak Fase 13 layarnya juga sudah dibuka di Supabase lokal. Fase 0 selesai: Docker jalan dan semua migrasi masuk ke Supabase lokal. Sisa Fase 1 tercantum di bawah.

Laporan dikerjakan sebelum rilis karena laporan dan Follow Up sekarang bergantung pada Google Sheets. Cara data masuk ke Sheets belum diketahui. Kalau sumbernya Firestore, Sheets akan berhenti diperbarui begitu petugas pindah ke aplikasi baru.

## Fase 0: Persiapan

Selesai 24 Desember 2026. WSL di laptop ini rusak, jadi yang dipakai adalah Docker VMM, dengan fitur Windows Hypervisor Platform dan Virtual Machine Platform dinyalakan.

Buka Docker Desktop dari Start Menu atau Terminal. Kalau dinyalakan oleh perintah di dalam aplikasi Claude, Docker berhenti di status "starting".

1. Restart laptop.
2. Jalankan installer Docker Desktop dengan pilihan Per-user installation dan [Docker VMM](https://docs.docker.com/desktop/features/vmm/). Setelah terbuka, tambahkan folder project ini di Settings > Resources > File sharing. Kalau tidak diizinkan, Rancher Desktop dan Podman juga [didukung Supabase](https://supabase.com/docs/guides/local-development/cli/getting-started).
3. Buat repo Git untuk folder ini. (Sudah ada di [GitHub](https://github.com/abrahamaditya/bkr-management-system) sejak 27 Desember 2026. Repo-nya publik, jadi data anak dan backup tidak boleh ditaruh di sana, termasuk sebagai hasil GitHub Actions.)
4. Kumpulkan bahan dari Anda, tercantum di bagian [Yang saya butuhkan](#yang-saya-butuhkan-dari-anda).

Selesai kalau `docker info` berhasil dan Supabase lokal bisa menyala.

## Fase 1: Fondasi dan database

- Menyiapkan project dengan React, TypeScript, Vite, dan Tailwind, beserta pemeriksaan otomatis setiap kali kode dikirim ke GitHub.
- Membuat tabel anak, kegiatan, absen, periode, poin, akun, dan catatan perubahan lewat file migrasi. Kedua cabang memakai file yang sama.
- Menaruh aturan penting di database: satu absen per anak per kegiatan, waktu absen, kunci periode, dan poin. Absen dan poinnya tersimpan atau batal bersama-sama.
- Memasang aturan akses per peran. Tanpa login, tidak ada data yang bisa dibaca.
- Membuat login, dua peran, dan data contoh berisi nama fiktif.
- Mengunci pasangan aplikasi dan database: aplikasi Arcadia menolak jalan kalau tersambung ke database MDL, dan sebaliknya.

Sudah jadi dan lolos tes tanpa Docker: tabel, aturan bisnis, aturan akses, login, dan kunci pasangan cabang. Database dites dengan PGlite, yaitu Postgres yang jalan di dalam Node, memakai file migrasi yang sama. Login dan semua layar dites lewat tiruan API Supabase di atas database itu.

Sudah dicoba di Supabase lokal (Postgres 17) pada 24 Desember 2026:

- Semua migrasi masuk. Satu query laporan mingguan sempat ditolak karena PGlite memakai Postgres 19 yang lebih longgar, dan sudah diperbaiki.
- Semua tes database lolos untuk kedua cabang, begitu juga tes akses lewat API.
- 20 petugas mengabsen anak yang sama, mengubah poin, menutup periode, dan memulai batch kartu pada saat bersamaan. Tidak ada data dobel dan poinnya cocok. Skrip tes ini belum masuk project.

Belum:

- Masuk dengan akun Google sungguhan. Client ID-nya belum ada.
- Menyamakan versi Postgres di tes dengan Supabase, supaya perbedaan seperti tadi langsung ketahuan.
- Memasukkan akun dan data contoh, yang sekarang sudah ada di `supabase/local`, ke Supabase lokal.

Selesai kalau aturan AB, PR, dan PO di database lolos tes, dan tes akses membuktikan Kakak Pembina tidak bisa melakukan pekerjaan superadmin walaupun memanggil database langsung.

## Fase 2: Desain dan kerangka aplikasi

Dari dua referensi Pinterest, yang dipakai adalah warna cerah, kartu bersudut bulat, ilustrasi, navigasi bawah, dan podium peringkat. Dari gaya Duolingo: tombol tebal yang terasa ditekan, satu tindakan utama per layar, dan animasi singkat saat berhasil. Ilustrasinya memakai aset BKR sendiri (logo tiga anak dan gambar krayon di badge) atau gambar baru. Karakter Duolingo dan gambar dari Pinterest tidak disalin karena milik orang lain.

Pemakai aplikasi ini kakak pembina, jadi tema anak-anak dipakai di warna, ilustrasi, dan momen berhasil. Daftar nama dan angka tetap dibuat polos supaya cepat dibaca.

- Menentukan warna, huruf, tombol, kartu, dan ikon. Setiap cabang punya warna utama sendiri.
- Navigasi bawah di HP dengan tombol Absen di tengah. Di desktop menjadi menu samping, dan daftar menjadi tabel. Susunan menunya ada di bawah.
- PWA: bisa dipasang di layar utama, tetap terbuka saat sinyal putus, dan versi baru dipasang setelah petugas setuju supaya scan tidak terpotong.
- Panduan kata: sapaan "Kak", kalimat pendek, istilah yang sama di semua layar. Semua teks disimpan di satu file agar mudah diperiksa. Judul menu, pintasan, tab, halaman, bagian, dan dialog memakai huruf besar di awal setiap kata, misalnya "Akun dan Peran". Tombol, kolom isian, dan pesan ditulis seperti kalimat biasa. Tes `src/tests/judul.test.tsx` menjaganya.
- Mengatur ukuran sentuh, kontras, dan pengurangan animasi supaya nyaman untuk semua orang.

Teks antarmuka ditulis dan diperiksa dengan skill `bahasa-indonesia`, `anti-slop-writing-id`, dan `humanizer`. Pemeriksaan ini diulang di akhir setiap fase.

Selesai kalau Anda menyetujui contoh layar Hari Ini, Absen, dan Profil Anak di ukuran HP dan desktop.

### Susunan menu

Diperiksa ulang 24 Desember 2026. Daftarnya hanya ditulis di satu tempat, `src/config/menu.ts`, jadi menu samping dan halaman Menu di HP selalu sama.

| Kelompok | MDL | Arcadia |
|---|---|---|
| Tanpa judul | Hari Ini, Kegiatan, Laporan | Hari Ini, Kegiatan, Laporan |
| Anak | Daftar Anak, Penggembalaan, Follow Up, Kartu Anak | Daftar Anak, Peringkat |
| Pembina | Jadwal Saya, Jadwal Pelayanan, Daftar Pembina, Akun dan Peran (superadmin) | Daftar Pembina, Akun dan Peran (superadmin) |
| Tanpa judul, paling bawah | Pengaturan | Tutup Periode (superadmin), Pengaturan |

- Desktop: tombol Absen di atas, menu berkelompok di tengah, nama kakak dan tombol Keluar di bawah.
- HP: Hari Ini, Anak, Absen, Kegiatan, Menu. Halaman yang tidak ada di navigasi bawah dibuka dari Menu.
- Hari Ini di HP punya empat pintasan. MDL: Tambah Anak, Anak Saya, Follow Up, Jadwal. Arcadia: Tambah Anak, Tambah Kegiatan, Peringkat, Laporan.
- Hari Ini di MDL juga menampilkan tugas pelayanan terdekat kakak yang sedang masuk, dengan nama setiap tugasnya.
- Kegiatan yang sudah selesai dilipat menjadi satu selama masih ada kegiatan lain hari itu. Di hari tanpa kegiatan, yang tampil jadwal berikutnya dan kegiatan terakhir.

## Fase 3: Anak dan kegiatan

- Daftar anak dengan pencarian langsung, urutan, dan filter sesuai cabang.
- Tambah, ubah, dan lihat profil anak, termasuk riwayat absen.
- Kelengkapan data dan status kartu untuk MDL. Status cetak diatur lewat batch di Fase 9, menggantikan script yang sekarang dipakai.
- Daftar kegiatan, tambah, ubah, dan layar Hari Ini.
- Hapus anak dan kegiatan khusus superadmin. Layar konfirmasi menyebut berapa absen dan poin yang ikut terhapus.
- Gabung data anak dobel khusus superadmin, dengan pratinjau. Aturannya mengikuti script `merge-kids` yang ada.

Selesai kalau aturan AN, KG, dan HI lolos tes di konfigurasi kedua cabang.

Semua layar sekarang membaca dan menulis lewat database, termasuk Absen. Daftar nama, umur, jadwal, dan kehadiran terakhir disimpan di HP supaya tetap terbuka tanpa sinyal, lalu dihapus saat petugas keluar. Alamat, nomor HP, dan nama orang tua tidak disimpan di HP.

Belum diputuskan: data dobel yang dihapus tidak boleh punya poin, sesuai aturan script lama. Di Arcadia setiap absen memberi poin, jadi hampir semua data dobel di sana belum bisa digabung.

## Fase 4: Absen

Alur scan MDL: buka kegiatan yang sedang berlangsung, kamera menyala, QR terbaca, lalu nama anak muncul bersama bunyi dan getar. Kamera tidak pernah menutup di antara dua anak.

- Daftar anak disimpan di HP saat layar dibuka, jadi nama muncul tanpa menunggu internet.
- Absen dikirim di belakang layar. Kalau sinyal putus, absen masuk antrean dan terkirim saat tersambung lagi. Jumlah yang belum terkirim selalu terlihat.
- Pesannya dibedakan untuk empat keadaan: berhasil, sudah absen (beserta jamnya), QR tidak dikenal, dan belum terkirim.
- Semua HP memakai pembaca QR yang sama ([zxing-wasm](https://github.com/Sec-ant/zxing-wasm)), yang ikut dipasang bersama aplikasi. Pembaca bawaan browser tidak dipakai karena [belum ada di Safari iPhone](https://caniuse.com/mdn-api_barcodedetector), sehingga Android dan iPhone harus dites terpisah.
- Pilih nama untuk kedua cabang: ketik beberapa huruf, sentuh nama, tersimpan. Di Arcadia daftar bisa disaring per grup.
- Jumlah hadir di semua HP yang membuka kegiatan yang sama diperbarui setiap 5 detik. Supabase Realtime bisa membuatnya langsung, tetapi belum dites.
- Daftar Hadir dan Tidak Hadir, termasuk keterangan hadir di kegiatan lain.

Target yang akan diukur di HP Android kelas menengah dan iPhone: jeda dari QR terbaca sampai nama muncul di bawah 0,3 detik, dan 20 kartu berturut-turut terbaca tanpa menyentuh layar.

Yang sudah diukur di laptop, dengan video tiruan:

- 20 kartu berturut-turut terbaca tanpa menyentuh layar. Nama muncul 0,08 sampai 0,19 detik setelah kartu tampil.
- Aplikasi hasil build tetap terbuka saat server dimatikan. 20 kartu masuk antrean dan semuanya terkirim setelah server menyala lagi, juga dengan CPU yang diperlambat 6 kali.

Angka di HP dan dengan kartu asli belum ada.

Cara kerja antrean:

- Absen disimpan di HP dulu, baru dikirim. Yang disimpan hanya ID anak, ID kegiatan, jam, dan cara absen, tanpa nama.
- Jam yang dicatat adalah jam saat anak diabsen, walaupun baru terkirim kemudian. Batasnya 7 hari.
- Antrean tidak ikut terhapus saat petugas keluar, dan terkirim setelah ada yang masuk lagi di HP itu.
- Absen yang ditolak database, misalnya karena kegiatannya sudah dihapus, tetap terlihat sampai petugas membacanya.
- Membatalkan absen yang sudah sampai ke database butuh internet.

Selesai kalau aturan AB lolos tes, dua HP yang memindai anak yang sama hanya menghasilkan satu absen, dan Anda sudah mencoba dengan kartu yang beredar sekarang.

## Fase 5: Periode dan poin Arcadia

- Poin per kategori di profil anak, tombol tambah dan kurang 10, serta pilihan GEMAR. Angkanya langsung berubah saat disentuh, lalu dikirim satu per satu.
- Peringkat poin dengan podium untuk tiga teratas, bisa disaring per grup dan dilihat per periode.
- Tutup periode khusus superadmin. Petugas mengetik nama periode untuk memastikan, dan ringkasan ditampilkan dulu.
- Catatan perubahan poin di profil anak. Sejak Fase 10, catatan ini menampilkan nama panggilan yang mengubah.

Yang perlu diketahui:

- Mengubah poin butuh internet. Kalau jawabannya hilang di jalan, perubahan itu tidak dikirim ulang supaya poin tidak masuk dua kali, dan petugas diminta mengecek angkanya.
- Periode tidak bisa ditutup selama masih ada absen yang dibuka, atau selama HP yang dipakai menutup masih menyimpan absen yang belum terkirim. Antrean di HP lain tidak bisa diperiksa dari sini, jadi layarnya hanya mengingatkan. Absen yang terlambat terkirim akan ditolak dan tetap terlihat di HP pengirimnya.
- Periode yang sudah ditutup tidak bisa dibuka lagi dari aplikasi.

Selesai kalau aturan PO dan PR lolos tes, termasuk ubah nama kegiatan Menara Doa dan perubahan poin dari dua HP bersamaan. Perubahan bersamaan sudah lolos tes di Supabase lokal.

## Fase 6: Laporan dan Follow Up

- Laporan per periode atau tahun, bisa dipersempit ke satu bulan: kehadiran per minggu, rata-rata hadir per kegiatan, dan anak baru per bulan.
- Sebaran umur di dua cabang. Arcadia: grup, poin per kategori dan per grup, serta penilaian GEMAR. MDL: status kartu. Angka sebaran bisa disentuh untuk membuka daftar anaknya.
- Follow Up MDL: belum pernah hadir, kehadiran di bawah 50%, dan kartu belum diambil. Nomor HP bisa langsung dibuka di WhatsApp.
- Unduh PDF dan Excel. Isinya disusun dari data yang sama dengan layar.
- Kehadiran, poin, dan Follow Up dihitung di database. Sebaran umur, grup, dan kartu memakai daftar anak yang memang sudah ada di HP.

Yang perlu diketahui:

- Laporan dan Follow Up butuh internet. Isinya sengaja tidak disimpan di HP.
- Tanggal daftar anak menentukan persen hadirnya. Saat data dipindahkan di Fase 7, tanggal daftar yang kosong atau salah harus dibereskan dulu.
- Pembuatan PDF dan Excel sudah diperiksa di browser desktop dan lewat tes. Mengunduhnya di HP belum dicoba.

Daftar grafik ini usulan. Isinya disesuaikan setelah saya melihat laporan yang sekarang dipakai.

Selesai kalau angka di aplikasi baru sama dengan Google Sheets untuk rentang tanggal yang sama, atau setiap selisihnya bisa dijelaskan.

## Fase 7: Pindah data dan rilis

Cabang dipindahkan satu per satu. Saya sarankan Arcadia lebih dulu: tidak ada scan QR, kartu, atau Follow Up, jadi risikonya lebih kecil pada ibadah pertama.

1. Script membaca Firestore tanpa mengubahnya, lalu mengisi database lokal.
2. Laporan pemeriksaan mencocokkan jumlah anak, kegiatan, absen, dan poin. Data yang tidak cocok ditulis satu per satu untuk Anda putuskan: absen dobel, anak dobel, periode salah, tanggal rusak, dan anak tanpa tanggal lahir. Kelas lama ikut ditulis di daftar terakhir supaya umurnya lebih mudah ditelusuri, lalu tidak dipindahkan.
3. Latihan diulang sampai hasilnya bersih.
4. Project prod dibuat, disertai panggilan harian supaya tidak ter-pause dan backup mingguan terenkripsi. Pemulihan backup dicoba sekali sebelum rilis.
5. Pada hari tanpa ibadah, aplikasi lama dikunci, data disalin terakhir kali, dicocokkan, lalu domain diarahkan ke aplikasi baru.
6. Firestore dibiarkan utuh minimal satu bulan sebagai cadangan.

**Status 24 Desember 2026:** langkah 1 dan 2 selesai, dan latihan pertama sudah jalan dengan ekspor Firestore. Script membaca file ekspor, jadi tidak menyentuh Firestore. Aturan PD-1 sampai PD-8 sudah disetujui. Hasil latihan di database contoh dan Supabase lokal (Postgres 17) sama, dan semua jumlahnya cocok:

| | Arcadia | MDL |
|---|---|---|
| Anak | 192 | 1.435 |
| Kegiatan | 87 | 388 |
| Absen | 2.054 | 14.550 |
| Absen yang hanya tercatat di satu tempat (PD-1) | 0 | 62 |
| Absen dobel yang disatukan (PD-2) | 0 | 188 |
| Total poin 2025-26 dan 2026-27 | 32.920 dan 15.730 | tidak ada |
| Tanggal lahir kosong | 90 | 189 |
| Pasangan anak yang mungkin dobel | 2 | 29 |
| Tanpa grup | 28 | tidak ada |
| Nomor HP perlu dicek | 0 | 14 |
| Jam kegiatan yang dibetulkan (PD-8) | 0 | 6 |
| Kegiatan perlu dicek | 0 | 15 |

Daftarnya ada di `laporan-pindah-arcadia.xlsx` dan `laporan-pindah-mdl.xlsx`, di folder ekspor. Cara menjalankan ulang ada di README.

Yang belum:

- Daftar di laporan belum dibereskan. Perbaikan sebelum rilis dilakukan di aplikasi lama, supaya ikut terbawa di penyalinan terakhir. Setelah rilis, dilakukan di aplikasi baru.
- Riwayat kartu MDL. Status 772 kartu yang sudah dicetak ikut pindah, tetapi nomor batch-nya tidak ada di Firestore. Tanpa daftar batch lama, batch berikutnya bernomor 1.
- Kedua project Supabase prod sudah berisi tabel, aturan, dan izin akses sejak 27 Desember 2026, dan isinya sudah dicocokkan dengan database lokal. Login lewat email sudah dimatikan. Datanya belum dipindahkan, dan superadmin pertamanya belum diisi.
- Langkah 4 sampai 6 masih menunggu email superadmin pertama, login Google, domain, hosting, dan tempat backup.

Kalau domainnya tetap sama, cache aplikasi Flutter di HP petugas harus dibersihkan oleh aplikasi baru. Tanpa langkah ini, sebagian HP bisa terus membuka versi lama.

Selesai kalau satu ibadah berjalan penuh di aplikasi baru dan jumlah hadirnya cocok dengan hitungan petugas. Cabang kedua menyusul setelah itu.

## Fase 8: Pembina dan jadwal pelayanan

- Data pembina di kedua cabang, dikelola superadmin. Arcadia tidak memakai jadwal pelayanan, jadi pasukan dan tugas pembina hanya ada di MDL.
- MDL: menyusun jadwal per ibadah dan per tugas, menyalin jadwal minggu sebelumnya, dan memberi peringatan kalau satu orang dijadwalkan di dua ibadah di jam yang sama.
- MDL: membagikan jadwal sebagai gambar atau teks ke grup WhatsApp.

Kodenya selesai 24 Desember 2026, mengikuti spreadsheet jadwal bulanan MDL. Formatnya (ibadah, bagian, tugas, dan hari khusus) bisa diubah superadmin dari aplikasi. Di HP jadwal dibuka per tanggal dan per ibadah, sedangkan di laptop satu ibadah tampil sebulan penuh. Aturan barunya PB-1 sampai PB-5 dan JD-1 sampai JD-9 di dokumen aturan.

Yang belum:

- Jadwal bulan nyata belum disusun. Data contohnya memakai nama karangan.
- Membagikan gambar dan teks belum dicoba dari HP ke WhatsApp.
- Daftar nama dan pasukan di spreadsheet bisa dimasukkan sekaligus saat project prod disiapkan. Nomor HP, tanggal lahir, dan tugas yang bisa diisi tidak ada di sana, jadi perlu dilengkapi di aplikasi.

Selesai kalau jadwal satu bulan nyata bisa disusun dan dibagikan dari aplikasi.

## Fase 9: Cetak kartu MDL

- Batch terisi otomatis dari anak yang hadir minimal 4 kali dalam 2 bulan terakhir, ditambah kartu hilang atau rusak yang dilaporkan.
- PDF siap cetak dengan desain badge BKR, masa tunggu cetak, lalu status semua anak di batch itu berubah sekaligus.
- Laporan kartu hilang atau rusak dengan biaya Rp20.000, tanggal bayar, dan cara bayar.
- Riwayat kartu setiap anak, menggantikan Google Sheets.

Kodenya selesai 24 Desember 2026. PDF tersedia untuk A4 (isi 4), A3+ (isi 16), dan satu kartu per halaman 75 x 110 mm untuk percetakan. Lembar A4 dan A3+ punya garis potong dan garis 100 mm untuk memeriksa ukuran hasil cetak. Aturannya KR-1 sampai KR-11 di dokumen aturan, disetujui 24 Desember 2026.

PDF-nya sudah diperiksa di laptop: kartu selebar 75 mm, garis pemeriksa 100 mm, dan semua QR di halaman pertama setiap ukuran kertas terbaca.

Yang belum:

- Belum ada kartu yang dicetak. Ukuran 75 x 110 mm berasal dari file desain dan perlu dicocokkan dengan kartu yang beredar.
- Kartu di A4 dan A3+ saling menempel tanpa sisa warna di tepi, jadi potongan yang meleset sedikit akan memperlihatkan kartu sebelahnya.
- Batch 1 sampai 5 yang sudah tercatat di Google Sheets belum dimasukkan. Tanpa itu, batch pertama di aplikasi baru bernomor 1.
- Font nama di kartu (NeatChalk) diambil dari aplikasi lama. Izin pakainya belum diperiksa.

Selesai kalau satu lembar percobaan tercetak dengan ukuran tepat dan QR-nya terbaca oleh layar scan.

## Fase 10: Akun kakak dan Jadwal Saya

Ditambahkan 24 Desember 2026, menggantikan rencana dua akun bersama per cabang.

- Masuk dengan Google. Kakak yang baru pertama kali masuk menjawab empat pertanyaan, memeriksa ringkasannya, lalu menunggu disetujui.
- Halaman tunggu terbuka sendiri setelah disetujui, disambung satu halaman sambutan sebelum masuk ke aplikasi. Halaman sambutan muncul sekali untuk setiap akun.
- Menu Akun dan Peran untuk superadmin: menyetujui, menolak, mengatur peran, menonaktifkan, dan menghubungkan akun ke data pembina.
- Menu Jadwal Saya di MDL untuk semua kakak.
- Riwayat poin dan kartu menampilkan nama kakak yang mengerjakan.

Kodenya selesai 24 Desember 2026. Aturannya AK-1, AK-3, AK-8 sampai AK-14, PB-6, dan JD-10 di dokumen aturan, disetujui 24 Desember 2026.

Yang belum:

- Login Google yang sungguhan belum dicoba. Server percobaan memakai halaman pilihan akun contoh sebagai pengganti Google.
- Login dari aplikasi yang sudah dipasang di layar utama iPhone perlu dicoba khusus, karena halamannya pindah ke Google lalu kembali.
- Kakak yang sudah aktif belum bisa mengubah data dirinya sendiri dari aplikasi.
- Absen yang belum terkirim di HP yang dipakai bergantian akan tercatat atas nama kakak yang masuk berikutnya. Kehadiran anaknya tetap benar, dan nama pencatat absen belum ditampilkan di layar mana pun.

Selesai kalau satu superadmin dan satu kakak pembina di setiap cabang berhasil masuk dengan akun Google mereka di HP masing-masing.

## Fase 11: Penggembalaan

Ditambahkan 24 Desember 2026, khusus MDL.

- Menu Penggembalaan untuk semua kakak: anak yang ia gembalakan, umurnya, persen hadir, kapan terakhir hadir, ibadah yang paling sering, dan tombol WhatsApp ke orang tua.
- Tampilan Semua Kakak untuk superadmin: angka setiap kakak dari semua ibadah sejak anak terdaftar, tanpa pilihan tahun, dan daftar anak yang belum punya gembala.
- Layar Atur Anak: memilih beberapa anak sekaligus, dengan pencarian dan saringan umur. Gembala satu anak juga bisa diganti dari profilnya.

Kodenya selesai 24 Desember 2026. Aturannya GB-1 sampai GB-7 di dokumen aturan, disetujui 24 Desember 2026 dengan koreksi di GB-5, GB-6, dan cabangnya.

Yang belum:

- Pembagian anak yang sebenarnya perlu diisi superadmin setelah data anak dipindahkan di Fase 7.

Selesai kalau semua anak yang perlu digembalakan sudah dibagi, dan beberapa kakak memeriksa daftarnya di HP masing-masing.

## Fase 12: Notifikasi, filter, dan pengaturan

Ditambahkan 24 Desember 2026.

- Superadmin menerbitkan jadwal per bulan. Sebelum terbit, layar menyebut berapa tugas yang masih kosong dan siapa yang perlu dikabari sendiri.
- Notifikasi ke HP kakak pembina di MDL: jadwal terbit atau berubah, H-1, dan 5 menit sebelum doa persiapan.
- Halaman Pengaturan: notifikasi dan jenisnya, tema (ikuti perangkat, terang, gelap), suara absen (nyala, volume, tiga jenis suara), dan getar.
- Filter dan urutan di semua daftar, dengan jumlah hasil sebelum filternya dipakai.
- Dropdown, pemilih tanggal, dan pemilih jam buatan sendiri menggantikan bawaan browser.
- Daftar Kegiatan dikelompokkan per bulan dan tanggal, dengan ikon dan jumlah hadir.

Aturannya JD-11, NT-1 sampai NT-7, AN-11, AN-12, AN-16, HI-5, dan LP-6 di dokumen aturan. Semuanya sudah disetujui, yang terakhir AN-16 dan LP-6 pada 26 Desember 2026.

Yang belum:

- Pengiriman sungguhan baru dicoba ke Microsoft Edge di laptop. Android, iPhone, dan Chrome belum.
- Edge Function belum pernah dijalankan di Supabase. Isinya sudah dites, dan penjadwal database sudah dicoba di Postgres milik Supabase sampai memanggil alamat pengirim.
- Di iPhone, notifikasi hanya bisa dinyalakan setelah aplikasi dipasang ke layar utama (iOS 16.4 ke atas).
- Kunci notifikasi MDL dan pemasangannya di Supabase. Langkahnya ada di README.

Selesai kalau satu kakak dengan Android dan satu dengan iPhone menerima ketiga jenis notifikasi pada jam yang benar.

## Fase 13: Kecepatan dan keandalan

Ditambahkan 26 Desember 2026, atas permintaan untuk mendahulukan fitur, kecepatan, dan keandalan sebelum rilis. Aturan bisnisnya tidak berubah: isi setiap laporan dan daftar dibandingkan sebelum dan sesudah, hasilnya sama persis.

Database diukur di Postgres 17 dengan 1 CPU dan memori 1 GB:

| Yang dibuka | Sebelum | Sesudah |
|---|---|---|
| Daftar anak MDL, 1.435 anak | 600 ms | 70 ms |
| Daftar kegiatan MDL | 126 ms | 32 ms |
| Laporan kehadiran MDL | 342 ms | 220 ms |
| Follow Up | 199 ms | 121 ms |
| Laporan kehadiran Arcadia, perkiraan data 4 tahun | 1.623 ms | 178 ms |

Layarnya diukur di Chromium dengan CPU diperlambat 4 kali dan internet 1,6 Mbps, dengan 1.455 anak:

| Yang dilakukan | Sebelum | Sesudah |
|---|---|---|
| Layar berhenti menanggapi saat Daftar Anak dibuka | 3 detik | 0,3 detik |
| Menekan nama di layar absen sampai tercentang | 0,5 sampai 0,8 detik | 0,1 sampai 0,2 detik |
| Tampilan pertama saat aplikasi pertama kali dibuka | 2,2 detik | 0,6 detik |
| Tampilan pertama saat aplikasi dibuka lagi | 1 detik | 0,1 detik |

- Daftar panjang digambar bertahap saat digulir, dan setiap ketukan hanya menggambar ulang baris yang berubah.
- Daftar yang belum berubah tidak diunduh lagi. Aplikasi hanya menanyakan sidik jarinya.
- Halaman yang galat menampilkan tombol Muat ulang, dan menunya tetap bisa dipakai. Sebelumnya satu galat mengosongkan seluruh layar. Absen yang belum terkirim tidak ikut terhapus.
- Permintaan yang tidak dijawab dihentikan setelah 20 detik. Pendaftaran anak yang jawabannya hilang di jalan tidak membuat anaknya tercatat dua kali.
- Simulasi 20 HP dan 60 HP mengabsen bersamaan di satu ibadah, dengan seperenam jawabannya dihilangkan: tidak ada absen yang hilang atau dobel, dan poin Arcadia cocok. Untuk 20 HP, 95% absen tercatat dalam 14 ms. Angka itu di laptop, jadi waktu tempuh internet belum termasuk.
- Internet diputus di browser sungguhan, 5 anak diabsen, lalu aplikasinya dibuka lagi. Semuanya masuk ke database begitu tersambung.
- `npm run docker:mdl` dan `npm run docker:arcadia` menjalankan aplikasi di atas Supabase lokal, dengan login dan izin yang sama seperti di prod.

Yang belum: semua pengukuran di atas dilakukan di laptop. HP sungguhan, jaringan gereja, dan Supabase di cloud belum dicoba.

## Fase 14: Pelengkap kartu dan penggembalaan

Ditambahkan 26 Desember 2026. Khusus MDL, kecuali isian nama yang berlaku di kedua cabang.

- Uang Cetak Ulang, dibuka dari menu Kartu Anak: total, cash, dan transfer per batch, dengan daftar pembayarannya, pencarian, dan filter.
- Pilihan "Nama di kartu salah" di laporan kartu. Gratis, dan nama yang akan dicetak ditampilkan dulu supaya bisa dibetulkan.
- Riwayat Gembala, dibuka superadmin dari Penggembalaan di tampilan Semua Kakak. Riwayat satu anak ada di profilnya.
- Ringkasan Semua Kakak dipercepat dari 454 ms menjadi 235 ms, diukur dengan perkiraan data 4 tahun dan semua anak punya gembala.
- Isian nama di semua form otomatis menjadi Capital Case (AN-17).
- Jadwal baru bisa diterbitkan setelah daftar kakak yang perlu dikabari sendiri selesai dimuat. Sebelumnya, dengan internet lambat, jadwal bisa terbit sebelum daftarnya terlihat.

Kodenya selesai 26 Desember 2026. KR-12, KR-13, dan GB-8 sudah disetujui. KR-13 semula per bulan, lalu diubah menjadi per batch karena waktu cetak setiap batch bebas.

## Fase 15: Laporan ibadah digital (MDL)

Diminta dan disetujui 27 Desember 2026. Aturannya LI-1 sampai LI-18 di dokumen aturan.

1. Selesai ibadah, koordinator, wakilnya, atau Penggerak mengisi laporannya di HP. Nama yang melayani sudah terisi dari jadwal, tinggal mengganti yang berhalangan.
2. Laporan dikirim, lalu koordinator ibadah itu dikabari.
3. Koordinator memeriksa, lalu menandatangani atau menulis apa yang masih perlu disesuaikan.
4. PDF Laporan Ibadah Anak langsung bisa diunduh, dengan tanda tangan koordinator.
5. Lembar Persembahan Kasih hari itu terisi sendiri dari semua laporan ibadahnya.
6. Angkanya masuk ke menu Laporan.

Yang sudah ada dan dipakai lagi: tugas Pencatat Laporan dan Hitung Persembahan di jadwal, daftar pembina, akun kakak, notifikasi, pembuat PDF, dan jumlah absen setiap kegiatan.

Yang ditambah: koordinator, wakil koordinator, dan Penggerak setiap ibadah, serta tugas Pencatat Laporan dan Hitung Persembahan untuk Reguler VI.

**Status 27 Desember 2026:** kodenya sudah jadi dan lolos tes, termasuk tes database di Postgres 17. Yang belum:

- Superadmin menunjuk koordinator, wakil koordinator, dan Penggerak setiap ibadah di menu Koordinator Ibadah. Mereka perlu punya akun supaya bisa menandatangani. Koordinator dan wakilnya otomatis menjadi superadmin.
- Dicoba di HP asli: menggambar tanda tangan, notifikasi, dan mengunduh PDF.
- Form kertas jam 11.30 sampai 18.30 belum pernah dilihat. Kelas dan tugasnya sekarang mengikuti jadwal.
- Migrasi `20261227000100_laporan_ibadah.sql` dan fungsi `kirim-notifikasi` yang baru belum dipasang di Supabase prod. Keduanya dipasang bersamaan sebelum versi ini dirilis.

Selesai kalau satu hari Minggu penuh dilaporkan dari aplikasi, dan kedua lembarnya cocok dengan versi kertas.

## Cara menjaga logika bisnis

- Setiap nomor di ATURAN-BISNIS.md punya tes. Fase tidak dianggap selesai kalau ada aturan di lingkupnya yang belum dites.
- Tes dijalankan dua kali, dengan konfigurasi Arcadia dan MDL.
- Perilaku yang berbeda dari aplikasi lama harus tercatat di dokumen aturan dan Anda setujui.

## Yang saya butuhkan dari Anda

| Kebutuhan | Sebelum fase |
|---|---|
| Persetujuan atau koreksi untuk status "Usulan" dan daftar X-1 sampai X-13 di dokumen aturan | 1 |
| Logo dan ilustrasi BKR dalam kualitas asli, kalau ada | 2 |
| Rentang umur untuk filter dan laporan, misalnya 0-3, 4-6, 7-9, 10-12, 13 ke atas. Apa yang terjadi saat anak melewati umur tertinggi? | 3 |
| Kartu QR yang beredar untuk uji coba, dan jenis HP yang biasa dipakai petugas | 4 |
| Akses lihat ke Google Sheets laporan dan Follow Up, termasuk rumus 50% dan cara datanya masuk | 6 |
| Nama domain kedua cabang dan tempat hosting | 7 |
| Tempat menyimpan backup, di luar repo GitHub yang publik | 7 |
| Nomor HP dan tanggal lahir setiap pembina, ditambah tugas yang bisa diisi untuk MDL | 8 |
| Ukuran satu kartu yang beredar, serta kertas dan printer yang dipakai | 9 |
| Daftar batch 1 sampai 5 dari Google Sheets (nomor batch dan ID anak) | 7 |
| Client ID dan client secret Google OAuth dari Google Cloud Console, dibuat dari akun Google milik gereja. Langkahnya ada di README | 7 |
| Email Google superadmin pertama untuk setiap cabang | 7 |

## Risiko yang perlu diingat

- **Docker di laptop kantor.** Kalau IT tidak mengizinkannya, development lokal perlu laptop lain. Jatah dua project gratis sudah habis untuk prod.
- **Paket gratis Supabase.** Project [di-pause](https://supabase.com/docs/guides/platform/free-project-pausing) kalau sepi selama seminggu dan [tidak punya backup otomatis](https://supabase.com/docs/guides/platform/backups). Dokumentasinya tidak menyebut apakah panggilan otomatis dihitung sebagai aktivitas, jadi email peringatannya tetap harus dipantau.
- **Halaman Google menampilkan alamat Supabase.** Di paket gratis, halaman pilih akun Google [menampilkan alamat project](https://supabase.com/docs/guides/auth/social-login/auth-google) seperti `abcd.supabase.co`, bukan domain aplikasi. Mengganti alamat itu butuh paket berbayar. Beri tahu para kakak lebih dulu supaya tidak dikira penipuan.
- **Data anak.** Latihan migrasi menaruh data asli di laptop. Datanya dihapus setelah selesai dan tidak pernah masuk Git.
- **Filter tahun MDL di aplikasi lama.** Mulai 1 Januari 2027, kegiatan baru tidak muncul di daftar Kegiatan. Aplikasi baru belum siap pada tanggal itu, jadi aplikasi lama perlu diperbaiki sendiri.
