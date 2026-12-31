# Rencana kerja Absensi BKR baru

Disusun 23 Desember 2026. Aturan bisnis yang harus dipertahankan ada di [ATURAN-BISNIS.md](ATURAN-BISNIS.md).

## Yang sudah diputuskan

- Aplikasi web React dengan database Supabase, bisa dipasang di HP sebagai PWA.
- Dua project Supabase paket gratis untuk prod: satu Arcadia, satu MDL. Development memakai Supabase lokal di Docker.
- Satu source code untuk dua cabang. Tiap cabang punya domain, database, dan akun sendiri, jadi tidak ada pilihan cabang di aplikasi.
- Scan QR langsung menyimpan absen, dengan tombol Batalkan. Scan hanya ada di MDL; Arcadia memakai pilih nama.
- Setiap kakak masuk dengan akun Google-nya sendiri, dengan peran Kakak Pembina atau Super Admin. Akun baru perlu disetujui Super Admin. Menghapus anak atau kegiatan, menutup periode, serta mengelola pembina, jadwal, dan akun hanya untuk Super Admin.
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
| 6 | Rekap dan Follow Up | Grafik, unduhan, daftar Follow Up MDL | 30 menit |
| 7 | Pindah data dan rilis | Aplikasi lama digantikan, satu cabang per satu | 30 menit |
| 8 | Pembina dan jadwal | Data pembina, jadwal pelayanan MDL | 30 menit |
| 9 | Cetak kartu | Cetak kartu MDL dari aplikasi | 20 menit |
| 10 | Akun kakak | Login Google, halaman sambutan, peran, Jadwal Saya | 30 menit |
| 11 | Penggembalaan | Khusus MDL: pembagian anak ke kakak, daftar anak setiap kakak, ringkasan Super Admin | 30 menit |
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

Selesai kalau aturan AB, PR, dan PO di database lolos tes, dan tes akses membuktikan Kakak Pembina tidak bisa melakukan pekerjaan Super Admin walaupun memanggil database langsung.

## Fase 2: Desain dan kerangka aplikasi

Dari dua referensi Pinterest, yang dipakai adalah warna cerah, kartu bersudut bulat, ilustrasi, navigasi bawah, dan podium peringkat. Dari gaya Duolingo: tombol tebal yang terasa ditekan, satu tindakan utama per layar, dan animasi singkat saat berhasil. Ilustrasinya memakai aset BKR sendiri (logo tiga anak dan gambar krayon di badge) atau gambar baru. Karakter Duolingo dan gambar dari Pinterest tidak disalin karena milik orang lain.

Pemakai aplikasi ini kakak pembina, jadi tema anak-anak dipakai di warna, ilustrasi, dan momen berhasil. Daftar nama dan angka tetap dibuat polos supaya cepat dibaca.

- Menentukan warna, huruf, tombol, kartu, dan ikon. Setiap cabang punya warna utama sendiri.
- Navigasi bawah di HP dengan tombol Absen di tengah. Di desktop menjadi menu samping, dan daftar menjadi tabel. Susunan menunya ada di bawah.
- PWA: bisa dipasang di layar utama, tetap terbuka saat sinyal putus, dan versi baru dipasang setelah petugas setuju supaya scan tidak terpotong.
- Panduan kata: sapaan "Kak", kalimat pendek, istilah yang sama di semua layar. Semua teks disimpan di satu file agar mudah diperiksa. Judul menu, pintasan, tab, halaman, bagian, dialog, tulisan di tombol, dan nama isian di semua form memakai huruf besar di awal setiap kata, misalnya "Akun dan Peran", "Hapus Anak", dan "Tanggal Lahir". Pilihan, keterangan isian, dan pesan ditulis seperti kalimat biasa. Tes `src/tests/judul.test.tsx` dan `src/tests/peran-tombol.test.ts` menjaganya.
- Mengatur ukuran sentuh, kontras, dan pengurangan animasi supaya nyaman untuk semua orang.

Teks antarmuka ditulis dan diperiksa dengan skill `bahasa-indonesia`, `anti-slop-writing-id`, dan `humanizer`. Pemeriksaan ini diulang di akhir setiap fase.

Selesai kalau Anda menyetujui contoh layar Hari Ini, Absen, dan Profil Anak di ukuran HP dan desktop.

### Susunan menu

Diperiksa ulang 24 Desember 2026. Daftarnya hanya ditulis di satu tempat, `src/config/menu.ts`, jadi menu samping dan halaman Menu di HP selalu sama.

| Kelompok | MDL | Arcadia |
|---|---|---|
| Tanpa judul | Hari Ini, Kegiatan, Rekap | Hari Ini, Kegiatan, Rekap |
| Anak | Daftar Anak, Penggembalaan, Kartu Anak | Daftar Anak, Peringkat |
| Pembina | Jadwal Saya, Jadwal Pelayanan, Daftar Pembina, Akun dan Peran (Super Admin) | Daftar Pembina, Akun dan Peran (Super Admin) |
| Tanpa judul, paling bawah (di desktop, Pengaturan ada di kotak akun) | Pengaturan | Tutup Periode (Super Admin), Pengaturan |

- Desktop: menu berkelompok, lalu satu kotak akun di bawah berisi nama kakak, tombol Pengaturan, dan tombol Keluar. Absen tidak ada di sini, karena dibuka dari Hari Ini atau Kegiatan.
- HP: Hari Ini, Anak, Absen, Kegiatan, Menu. Di MDL, halaman Kegiatan punya dua tab: Semua Kegiatan dan Jadwal Saya (`src/screens/ServicePage.tsx`). Di desktop keduanya menu terpisah. Halaman yang tidak ada di navigasi bawah dibuka dari Menu.
- Hari Ini di HP punya empat pintasan. MDL: Tambah Anak, Anak Saya, Jadwal Pelayanan, Rekap. Arcadia: Tambah Anak, Tambah Kegiatan, Peringkat, Rekap.
- Hari Ini di MDL juga menampilkan tugas pelayanan terdekat kakak yang sedang masuk, dengan nama setiap tugasnya.
- Kegiatan hari ini tampil paling atas sebagai satu garis waktu lurus: jam di kiri, lalu titik dan nama ibadahnya. Yang sudah selesai dilipat menjadi satu selama masih ada kegiatan lain hari itu. Di hari tanpa kegiatan, yang tampil jadwal berikutnya dan kegiatan terakhir.

### Aturan susunan layar

Ditetapkan sebagai tampilan utama pada 28 Desember 2026. Layar baru mengikuti aturan yang sama.

- Setiap halaman terdiri dari dua bagian (`src/components/Frame.tsx`): kepalanya (judul dan tindakan utama) dan isinya. Di HP kepalanya berada di atas latar polos yang hampir putih, lalu isinya di lembar putih yang sudut atasnya membulat. Di laptop keduanya berada di satu panel putih membulat di samping menu. Latarnya tanpa gambar, bentuk, atau coretan. Warna cabang (biru untuk MDL, jingga untuk Arcadia) hanya dipakai di tombol, pilihan yang aktif, dan tautan. Di HP, menu bawah melayang di atas isi halaman.
- Kepala Hari Ini hanya berisi tanggal, sapaan, dan satu hal di kanan: akun di HP, tombol Tambah Anak di laptop.
- Menu samping di laptop: logo kecil, lalu setiap menu dengan ikon di kotak kecil berwarna sama seperti kotaknya di halaman Menu. Yang sedang dibuka berlatar putih. Di layar absen, yang menyala Kegiatan. Akun ada di kotak paling bawah.
- Isian berwarna putih di atas latar dan berwarna muda di atas lembar. Keduanya diatur lewat `--field` di `src/index.css`, jadi komponennya sama.
- Panel memakai satu warna muda tanpa garis tepi dan tanpa bayangan. Pintasan di Hari Ini (HP) putih bergaris tepi seperti tombol, supaya tidak tertukar dengan kartu kegiatan.
- Daftar utama langsung di atas lembar dengan garis tipis di antara barisnya (`src/components/rows.tsx`). Tidak ada kotak di dalam kotak, kecuali daftar tugas di kartu ibadah pada kedua halaman jadwal.
- Kegiatan tampil sebagai kotak berwarna dengan bonekanya sendiri per jenis (`src/components/serviceLook.ts`), sama di Hari Ini dan di Kegiatan.
- Di Hari Ini, hanya kegiatan yang absennya sedang dibuka yang berwarna dan bertombol. Yang belum mulai bergaris putus-putus, bonekanya abu-abu, dan tidak bisa ditekan. Yang selesai juga abu-abu dengan tanda centang, dan membuka daftar hadirnya.
- Jadwal Saya dan Jadwal Pelayanan memakai kartu ibadah yang sama (`src/components/ServicePanel.tsx`): warna dan bonekanya sama seperti di Kegiatan, tugasnya di kotak putih. Di Jadwal Saya, tanggal terdekat warnanya paling kuat.
- Kartu tugas memakai ikon flanel menurut tugasnya (mik untuk WL, tangan berdoa untuk doa). Boneka ibadah dipakai di layar yang membandingkan ibadah.
- Kartu menu, pintasan, pilihan tampilan, dan menu samping memakai ikon flanel (`felt` di `src/config/menu.ts`), satu ikon untuk setiap menu. Ikon garis hanya untuk bagian bawah layar HP dan tombol, karena di sana ikonnya kecil dan berubah warna.
- Tulisan di dalam kartu kecil berjarak minimal 8px dari tepi kiri dan kanannya. Kalau tidak muat, kolomnya dikurangi. Pilihan ibadah di Jadwal Pelayanan tampil semua tanpa digulir.
- Anak dan kakak memakai inisial nama. Di daftar absen setiap anak punya kotak sendiri, dan yang sudah hadir menampilkan jam serta caranya.
- Daftar Pembina menampilkan pasukan dan statusnya di kanan nama, misalnya Koordinator Pasukan 1. Menunjuk koordinator juga di sini, tanpa halaman sendiri. Daftar dan profil pembina tidak punya tombol WhatsApp.
- Rekap memakai panel berwarna. Bentuk grafiknya diganti langsung di panelnya, urutan dan bagian yang tampil diatur lewat Atur Tampilan. Warna grafik ada di `--chart-*` dan sudah diperiksa untuk buta warna.
- Setiap isian punya hint di dalam kotaknya. Isian ketik: "Contoh: ..." dengan nama karangan, dari `text.examples` di `src/text/id.ts`. Isian pilihan: "Pilih ...". Hurufnya tipis dan harus muat di HP 360 px. `src/tests/isian.test.ts` menjaganya.
- Form satu halaman memakai `EntryForm` di `src/components/form.tsx`:
  - Isian dikelompokkan dalam kotak berwarna (`Section`) yang diberi centang begitu lengkap. Form anak: Data Anak dan Orang Tua & Domisili. Form kegiatan: Nama Kegiatan dan Waktu. Form pembina: Data Diri dan Pelayanan. Tidak ada kotak boneka atau pratinjau kartu.
  - Yang harus diisi diberi tulisan Wajib. Waktu disimpan, layar pindah ke isian pertama yang salah, dan pesannya hanya ada di isian itu.
  - Enter pindah ke isian berikutnya, tidak menyimpan. Keluar sebelum disimpan ditanyakan dulu.
  - Tombol Simpan selebar layar di HP, dan di kanan bawah di laptop.
  - Di samping Tanggal Lahir ada umurnya. Nomor HP di luar 10 sampai 13 angka diberi tahu, tetapi tetap bisa disimpan.
- Form kegiatan menulis jam dan "Sudah ada" di pilihan namanya, jadi kegiatan ganda ketahuan sebelum disimpan (KG-10). Di HP, pilihan Modernland berderet ke bawah, satu ibadah satu baris: jam, nama, lalu keterangannya. Jam yang terisi otomatis tidak terbawa ke kegiatan yang jamnya tidak tetap.
- Anak yang belum terdaftar bisa didaftarkan dari Cari Nama di layar absen lewat Tambah Anak Baru. Namanya sudah terisi, dan tombolnya Simpan dan Absen.
- Di Jadwal Pelayanan urutannya dari luar ke dalam: bulan, tanggal, keterangan hari itu, ibadah, lalu tugasnya. Tugas yang bisa diubah punya tombol pensil, yang kosong punya tombol Isi. Di laptop ada tampilan Satu Bulan untuk membandingkan tanggal; tampilan itu hanya untuk dibaca, jadi tidak ada kolom yang bisa ditekan. Status terbit yang tidak perlu ditindaklanjuti ada di bawah jadwal.
- Dress code digambar sebagai baju dengan warna yang ditulis (`src/domain/dress.ts`). Namanya tetap ditulis. Yang bukan nama warna, misalnya "Bebas rapi", memakai baju ungu muda, dan yang belum diisi hanya garis tepinya.
- Karakternya boneka tangan 3D (`src/components/Puppet.tsx`): satu untuk setiap ibadah.
- Boneka muncul dari balik tepi kartu, baris, atau kotaknya. Kepala, tangan, dan dadanya terlihat utuh, hanya sisi bawahnya yang terpotong (`src/puppets/puppets.css`). Setiap boneka punya pose dan gerakan sendiri, dan tidak ada yang bersembunyi lalu muncul lagi. Yang bergerak hanya yang sedang jadi perhatian, dan semuanya diam kalau perangkatnya meminta gerakan dikurangi.
- Gambar boneka ada di `src/puppets` dan dibuat ulang dengan `node scripts/puppets/render.mjs`, atau sebagian saja dengan `node scripts/puppets/render.mjs buns,mic`.
- Semua yang gagal (halaman galat, data yang tidak termuat, tidak ada internet) memakai `src/components/Trouble.tsx`: panggung boneka dengan satu boneka yang benang rajutnya kusut. Wajahnya cemas, tanpa air mata dan kelopak layu. Gelembung flanel menyebut apa yang terjadi, lalu tepi panggung memuat satu baris sebabnya dan tombolnya. Teks galat tidak ditampilkan; React menulisnya ke konsol. Tekstur flanelnya dibuat dengan `node scripts/puppets/felt.mjs`.
- Layar pembuka digambar oleh `index.html` dengan gayanya sendiri, karena gaya aplikasi baru datang sesudah kodenya selesai diunduh. `Opening` di `src/components/Notice.tsx` meneruskannya dengan isi yang sama. Keduanya dijaga `src/tests/pembuka.test.tsx`.
- Boneka mengintip dari balik lembar di halaman masuk, pendaftaran, dan tunggu.
- Judul dan tombol dialog diam di tempat, isinya yang bergulir di antaranya. Batang gulirnya tipis dan ada di dalam dialog.
- Setiap peran punya bentuk dan warnanya sendiri, supaya tombol utama langsung ketahuan. Gayanya ada di `src/components/ui.tsx` dan `src/index.css`, jadi layar baru tidak menulis warna tombolnya sendiri:
  - Tombol utama: warna penuh cabang, tebal di bawah. Satu per layar, kecuali tombol Absen kalau dua ibadah dibuka bersamaan. Di Jadwal Pelayanan tombol utamanya Buat jadwal atau Terbitkan, lalu Bagikan setelah tidak ada yang perlu diterbitkan.
  - Tombol lain: putih, bergaris tepi, tebal di bawah. Ikonnya sewarna dengan tulisannya. Yang menghapus atau tidak bisa dibatalkan merah.
  - Batal dan Tutup (`Dismiss`): tulisan saja, tanpa kotak, supaya tidak terbaca sebagai pilihan. Lembar tanpa Batal memakai tanda silang di kanan judul. Di laptop semua lembar dan dialog terbuka di tengah, di HP naik dari bawah.
  - Pilihan (tanggal, ibadah, bagian Rekap, jawaban, tema): rata, selalu putih bergaris tepi. Yang terpilih garis tepinya tebal dan tulisannya sewarna, latarnya tetap putih. Warna pastel hanya untuk kotak isi, supaya pilihan dan isinya tidak tertukar. Kecuali pilihan ibadah di Jadwal Pelayanan: berwarna, sama dengan kartu tugas di bawahnya.
  - Tab dan bentuk grafik: alas abu-abu, yang dibuka putih dan terangkat.
  - Filter: tombolnya seperti isian, ikonnya sewarna dengan tulisannya. Garis tepi dan tulisan ungu hanya untuk filter yang sedang dipakai.
  - Isian, pencarian, dan dropdown: putih, bersudut, bergaris tepi. Panah kembali dan panah bulan: bulat tanpa warna.
  - Tanda yang tidak bisa ditekan, misalnya Hari Ini: abu-abu tanpa garis tepi.
- Dialog membagikan memperlihatkan isinya dulu, lalu satu tombol yang menyebut tindakannya. Namanya mengikuti yang terjadi: di HP Bagikan, di laptop Simpan atau Salin.
- Hanya tombol yang punya tepi timbul. Tindakan yang jarang dipakai cukup berupa tautan teks.
- Lebar dan jarak tepi semua halaman sama. Isi yang pendek disusun dua kolom di desktop, bukan dipersempit. Hanya formulir yang kolomnya tidak selebar halaman, tetap rata kiri.
- Waktu mencari, potongan nama yang cocok ditandai kuning (`src/components/Highlight.tsx`). Berlaku di semua daftar yang bisa dicari, termasuk pilihan di dalam dropdown.
- Layar dibuat lapang. Jarak dari pencarian ke daftar sekitar 24px, tinggi baris daftar minimal 80px, jarak antarkartu 20px, dan jarak antarbagian 40px ke atas. Nama dan keterangannya tidak menempel. Kalau satu baris memuat lebih dari tiga keterangan, namanya dipisah dari keterangannya.
- Jarak antarkelompok jelas lebih besar daripada jarak di dalamnya, dan judul kelompok menempel ke isinya. Di menu samping, jarak antarkelompok (beserta judulnya) sekitar satu baris menu.
- Kepala halaman selalu berisi judul dan satu tindakan utama. Kalau ada dua tombol bertulisan, seperti di Kartu Anak, di HP keduanya sama lebar di bawah judul (`pair` di `src/components/Page.tsx`). Keterangan isi daftar ikut di baris jumlahnya (`note` di `ListCount`), jadi tidak memakai baris sendiri. Keterangan sehari penuh di Jadwal Pelayanan (dress code dan izin) cukup satu baris tanpa kotak (`DayLine`). Kalau yang izin lebih dari dua, namanya mendapat baris sendiri dan berjajar dalam kolom. Tanpa gambar pemandangan, termasuk di halaman masuk dan pendaftaran. Di atas daftar ada paling banyak satu baris pilihan cepat; sisanya di lembar Filter.
- Layar absen di laptop: daftar yang sudah hadir ada di panel hijau di kanan, jamnya di depan nama, dan tetap terlihat waktu daftar kiri digulir.
- Kotak di Kegiatan: jam dan nama di atas, angka hadir paling besar, dan status laporan ibadah berupa tombol putih di bawah (LI-14).
- Tanda "Data belum lengkap" dan "Kartu belum diambil" berbeda warna dan ikon di semua daftar. Syarat kartu yang belum terpenuhi ditulis di profil sebagai daftar "Supaya Bisa Dicetak".
- Kartu Anak di profil menampilkan tiga langkah: masuk batch, dicetak, diambil. Langkah yang sedang berjalan ditandai, dan yang harus dibereskan ditulis di bawahnya bersama tombolnya.
- Halaman yang isinya beberapa bagian memakai tab (`Tabs` di `src/components/ui.tsx`), misalnya Rekap dan Kartu Anak.
- Di profil anak, satu bintang berarti satu ibadah. Hadir dua kali dalam sehari mendapat dua bintang di tanggal itu dan tulisan "2 kali". Persen hadir tetap dihitung per hari (LP-3). Bintangnya bisa disentuh untuk melihat nama ibadah, jam mulainya, serta jam dan cara absennya. Di Arcadia hanya jamnya, karena semuanya manual (AB-6). Absen lama yang baru dicatat setelah hari ibadahnya menyebut tanggal pencatatannya, karena jamnya tidak menunjukkan kapan anaknya datang. Di Arcadia ada 1.517 dari 2.054 absen seperti itu, di Modernland tidak ada.
- Angka dan keterangan yang sama tidak ditulis dua kali. Kalimat penjelas hanya dipakai kalau aturannya tidak terlihat dari layar, dan cukup satu baris.
- Informasi penting tetap ditulis lengkap, misalnya nama setiap tugas pelayanan.

## Fase 3: Anak dan kegiatan

- Daftar anak dengan pencarian langsung, urutan, dan filter sesuai cabang.
- Tambah, ubah, dan lihat profil anak, termasuk riwayat absen.
- Status "Anak tetap" atau "Sekali datang" di form, profil, dan filter daftar anak (AN-18). Untuk anak yang sekali datang, Data Anak sudah dianggap lengkap dengan nama dan tanggal lahir.
- Kelengkapan data dan status kartu untuk MDL. Status cetak diatur lewat batch di Fase 9, menggantikan script yang sekarang dipakai.
- Daftar kegiatan, tambah, ubah, dan layar Hari Ini.
- Hapus anak dan kegiatan khusus Super Admin. Layar konfirmasi menyebut akibatnya. Menghapus kegiatan ikut menghapus absennya, sedangkan absen anak yang dihapus tetap terhitung di ibadahnya (AN-9).
- Gabung data anak dobel khusus Super Admin, dengan pratinjau. Aturannya mengikuti script `merge-kids` yang ada.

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
- Saat anak absen, layar mengingatkan data yang belum lengkap (AB-13) dan, di MDL, kartu yang belum diambil (AB-14). Keduanya bisa dibereskan di tempat tanpa meninggalkan absen.
- Setelah absen ditutup, yang terlewat dicatat lewat Absen Susulan (AB-15).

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

Keadaan sambungan dinilai dari permintaan yang benar-benar dikirim (`src/lib/connection.ts`), karena browser hanya tahu ada tidaknya jaringan. Setiap permintaan yang gagal, atau belum dijawab setelah 6 detik, membuat situs dan databasenya ditanya sekali lagi sebelum aplikasi menyebutnya putus:

| Keadaan | Yang tertulis |
|---|---|
| Wi-Fi dan data seluler mati | Tidak ada internet |
| Ada jaringan, tetapi tidak ada yang menjawab | Tidak bisa tersambung |
| Situsnya menjawab, databasenya tidak | Server sedang gangguan |
| Permintaan lebih dari 8 detik | Lebih lama dari biasanya |
| Baru tersambung lagi | Tersambung lagi, atau banyaknya absen yang baru terkirim |

- Selama data lama masih ada, sebabnya tertulis di garis atas bersama jam datanya, atau tanggalnya kalau datanya dari hari lain. Halaman yang belum punya data memakai panggung boneka.
- Selama putus, sambungan diperiksa setiap 10 detik. Begitu tersambung, halaman yang gagal terisi sendiri dan antrean absen langsung dikirim.
- Aplikasinya terpasang di HP sejak kunjungan pertama, termasuk sebelum masuk. HP yang belum pernah membukanya menampilkan halaman dari browsernya.

Selesai kalau aturan AB lolos tes, dua HP yang memindai anak yang sama hanya menghasilkan satu absen, dan Anda sudah mencoba dengan kartu yang beredar sekarang.

## Fase 5: Periode dan poin Arcadia

- Poin per kategori di profil anak, tombol tambah dan kurang 10, serta pilihan GEMAR. Angkanya langsung berubah saat disentuh, lalu dikirim satu per satu.
- Peringkat poin dengan podium untuk tiga teratas, bisa disaring per grup dan dilihat per periode.
- Tutup periode khusus Super Admin. Petugas mengetik nama periode untuk memastikan, dan ringkasan ditampilkan dulu.
- Catatan perubahan poin di profil anak. Sejak Fase 10, catatan ini menampilkan nama panggilan yang mengubah.

Yang perlu diketahui:

- Mengubah poin butuh internet. Kalau jawabannya hilang di jalan, perubahan itu tidak dikirim ulang supaya poin tidak masuk dua kali, dan petugas diminta mengecek angkanya.
- Periode tidak bisa ditutup selama masih ada absen yang dibuka, atau selama HP yang dipakai menutup masih menyimpan absen yang belum terkirim. Antrean di HP lain tidak bisa diperiksa dari sini, jadi layarnya hanya mengingatkan. Absen yang terlambat terkirim akan ditolak dan tetap terlihat di HP pengirimnya.
- Periode yang sudah ditutup tidak bisa dibuka lagi dari aplikasi.

Selesai kalau aturan PO dan PR lolos tes, termasuk ubah nama kegiatan Menara Doa dan perubahan poin dari dua HP bersamaan. Perubahan bersamaan sudah lolos tes di Supabase lokal.

## Fase 6: Rekap dan Follow Up

Sejak 27 Desember 2026 halaman laporan data disebut Rekap, supaya tidak tertukar dengan Laporan Ibadah. Sejak 28 Desember 2026 menu Follow Up dihapus, dan isinya masuk ke Rekap.

Sejak 29 Desember 2026 Rekap dibagi menurut hal yang mau dilihat, dengan satu kartu untuk setiap hal:

- Anak: hadir per minggu, Perlu Perhatian, rentang kehadiran, anak yang paling sering hadir, cara absen, dan anak baru. Di bawahnya data semua anak terdaftar: umur, kelompok umur, serta kelengkapan data (MDL) atau grup (Arcadia).
- Ibadah: Semua Ibadah, Per Ibadah, Ibadah Khusus, dan Laporan Ibadah.
- Kakak Pembina (MDL): kakak yang paling sering melayani, kakak per tugas, rentang melayani, dan pergantian pelayan (LP-14).
- Kartu Anak (MDL): kartu yang sudah dan belum diambil, sudah dan belum dicetak, isi setiap batch, dan uang cetak ulang per batch.
- Poin (Arcadia): poin per kategori, per grup, dan penilaian GEMAR.

Cara kerjanya:

- Rekap per periode atau tahun, bisa dipersempit ke satu bulan: kehadiran per minggu, rata-rata hadir per kegiatan, dan anak baru per bulan.
- Sebaran umur di dua cabang. Arcadia: grup, poin per kategori dan per grup, serta penilaian GEMAR. MDL: status kartu. Angka sebaran bisa disentuh untuk membuka daftar anaknya.
- Follow Up MDL: belum pernah hadir, kehadiran di bawah 50%, dan kartu belum diambil. Setiap jumlahnya membuka daftar anaknya di dialog, dengan filter lengkap.
- Unduh PDF dan Excel. Isinya disusun dari data yang sama dengan layar.
- Kehadiran, poin, dan Follow Up dihitung di database. Sebaran umur, grup, dan kartu memakai daftar anak yang memang sudah ada di HP.

Yang perlu diketahui:

- Rekap dan Follow Up butuh internet. Isinya sengaja tidak disimpan di HP.
- Tanggal daftar anak menentukan persen hadirnya. Saat data dipindahkan di Fase 7, tanggal daftar yang kosong atau salah harus dibereskan dulu.
- Pembuatan PDF dan Excel sudah diperiksa di browser desktop dan lewat tes. Mengunduhnya di HP belum dicoba.

Sejak 28 Desember 2026 isinya mengikuti dashboard Excel yang selama ini dipakai:

- Setiap garis tren menyebut naik atau turun berapa persen di ujungnya (LP-13), di layar dan di PDF.
- Semua Ibadah: rata-rata dan total setiap ibadah, dan tren setiap ibadah.
- Per Ibadah: tren, umur anaknya, anak yang paling sering hadir, kakak yang paling sering melayani, dan rentang kehadiran satu ibadah.
- Ibadah Khusus: isinya sama, untuk kegiatan di luar ibadah rutin (LP-8).
- Data semua anak: umur per tahun, kelompok umur, dan kelengkapan data. Sebaran kelas di Excel diganti kelompok umur, karena kelas sudah tidak dipakai.
- Rentang kehadiran bisa disentuh untuk melihat nama anaknya, lalu rentangnya diubah bebas, misalnya 1 sampai 10.
- Kesembilan belas migrasi baru, dari `20261227000100_laporan_ibadah.sql` sampai `20261231001200_nama_panggilan_pembina.sql`, sudah dipasang di Supabase prod Modernland pada 31 Desember 2026 dan isinya cocok dengan database lokal. Arcadia belum.

Selesai kalau angka di aplikasi baru sama dengan Google Sheets untuk rentang tanggal yang sama, atau setiap selisihnya bisa dijelaskan.

## Fase 7: Pindah data dan rilis

Cabang dipindahkan satu per satu, Modernland lebih dulu (diputuskan 31 Desember 2026). Cabang ini memakai scan, jadwal, dan notifikasi, jadi ketiganya dicoba di HP petugas dengan data prod sebelum ibadah pertama.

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
- Data anak MDL: 82 anak dobel (87 ID) sudah digabung lewat `gabung-anak.json` (PD-9), lalu penulisan nama, orang tua, alamat, dan sekolah 533 anak dirapikan lewat `rapikan-anak.json` (PD-10), 31 Desember 2026. Orang tua 1.129 anak dibagi menjadi Papi dan Mami lewat `orang-tua.json` (PD-11) dan sudah dicek. Hanya satu yang ada di Lainnya. Setelah itu 126 anak yang belum pernah hadir dan tidak punya kartu dihapus lewat `hapus-anak.json` (PD-12). Satu ibadah yang kehadirannya tidak lengkap, Reguler V 11 Oktober 2026, ditandai lewat `kehadiran-tidak-lengkap.json` (PD-13). 60 pembina MDL dimasukkan lewat `pembina.json` (PD-14), lengkap dengan nama panggilan, status pelayanan, KOM, baptisan, dan COOL (PB-8). Semua berkas ini dan `batch-kartu.json` ada di folder ekspor, jadi harus ikut disalin kalau ekspornya diambil ulang saat rilis. 18 kelompok yang mungkin dobel belum diputuskan. Arcadia tidak dirapikan, dan semua orang tuanya masih di Lainnya.
- Uang cetak ulang MDL dari batch lama. Batch 1 sampai 5 sudah ikut pindah lewat `batch-kartu.json` (31 Desember 2026, 731 kartu), tetapi tanggal dan cara bayarnya tidak tercatat di Google Sheets, jadi pembayarannya belum dimasukkan.
- Kedua project Supabase prod sudah berisi tabel, aturan, dan izin akses sejak 27 Desember 2026, dan isinya sudah dicocokkan dengan database lokal. Login lewat email sudah dimatikan. Datanya belum dipindahkan, dan Super Admin pertamanya belum diisi.
- Langkah 4 sampai 6 masih menunggu email Super Admin pertama, login Google, domain, dan tempat backup. Hostingnya Vercel, satu project untuk setiap cabang (diputuskan 31 Desember 2026). Pengaturannya ada di `vercel.json`, dan caranya ada di README, bagian Deploying to Vercel.

Domainnya tetap sama. Aplikasi lama mengambil halaman awalnya dari internet lebih dulu, jadi HP petugas pindah sendiri ke aplikasi baru (dicek 31 Desember 2026). Hosting lama tidak mengatur masa simpan halaman itu, sehingga browser boleh menyimpannya sekitar 11 hari. Pada hari rilis, setiap HP perlu memuat ulang halamannya sekali. Aplikasi lama tetap harus dikunci supaya HP yang belum pindah tidak mencatat absen di tempat lama.

Urutan rilis Modernland:

1. Login Google, email Super Admin pertama, dan tempat backup disiapkan.
2. Migrasi yang tertinggal, fungsi `kirim-notifikasi`, dan kunci notifikasi dipasang di prod.
3. Semua perubahan masuk ke GitHub, lalu aplikasi baru dibuka di alamat `.vercel.app`. Aplikasi lama tetap jalan di alamatnya.
4. Sesudah ibadah terakhir di aplikasi lama, aplikasi lama dikunci dan data diekspor ulang. Berkas perbaikan di folder ekspor ikut disalin, lalu data dimasukkan dan dicocokkan.
5. Kakak login dan disetujui, lalu scan kartu, absen tanpa internet, dan notifikasi dicoba di HP petugas.
6. Subdomain Arcadia diberi alamat sendiri di DNS, lalu domain utama diarahkan ke Vercel pada hari tanpa ibadah.
7. Ibadah pertama di aplikasi baru.

Selesai kalau satu ibadah berjalan penuh di aplikasi baru dan jumlah hadirnya cocok dengan hitungan petugas. Cabang kedua menyusul setelah itu.

## Fase 8: Pembina dan jadwal pelayanan

- Data pembina di kedua cabang, dikelola Super Admin. Arcadia tidak memakai jadwal pelayanan, jadi pasukan dan tugas pembina hanya ada di MDL.
- MDL: menyusun jadwal per ibadah dan per tugas, menyalin jadwal minggu sebelumnya, dan memberi peringatan kalau satu orang dijadwalkan di dua ibadah di jam yang sama.
- MDL: membagikan jadwal sebagai gambar atau teks ke grup WhatsApp.

Kodenya selesai 24 Desember 2026, mengikuti spreadsheet jadwal bulanan MDL. Formatnya (ibadah, bagian, tugas, dan hari khusus) bisa diubah Super Admin dari aplikasi. Di HP jadwal dibuka per tanggal dan per ibadah, sedangkan di laptop satu ibadah tampil sebulan penuh. Aturan barunya PB-1 sampai PB-5 dan JD-1 sampai JD-9 di dokumen aturan.

Sejak 31 Desember 2026 kegiatan mingguan dibuat dari jadwal (JD-12 sampai JD-14). Begitu Super Admin menekan Buat Jadwal, semua ibadah bulan itu ada di Kegiatan dan siap dipakai absen. Jam satu tanggal bisa diganti, satu ibadah bisa ditiadakan, dan hari khusus bisa ditambah atau dihapus. Semuanya di satu lembar: tanggal dipilih di atas, jam semua ibadahnya langsung terlihat dan diubah di bawahnya, dan tanggal yang berbeda bertulisan Diubah. Perubahannya tersimpan waktu Buat Jadwal ditekan. Setelah rilis, bulan yang sedang berjalan perlu dibuat jadwalnya dulu supaya kegiatannya ada.

Yang belum:

- Jadwal bulan nyata belum disusun. Data contohnya memakai nama karangan.
- Membagikan gambar dan teks belum dicoba dari HP ke WhatsApp.
- Daftar nama dan pasukan di spreadsheet bisa dimasukkan sekaligus saat project prod disiapkan. Nomor HP dan tanggal lahir tidak ada di sana, jadi perlu dilengkapi di aplikasi.

Selesai kalau jadwal satu bulan nyata bisa disusun dan dibagikan dari aplikasi.

## Fase 9: Cetak kartu MDL

- Batch terisi otomatis dari anak yang hadir minimal 4 kali dalam 2 bulan terakhir, belum 11 tahun pada 1 Juli tahun ajaran ini, dan datanya lengkap (KR-5), ditambah kartu hilang atau rusak yang dilaporkan.
- Gambar siap cetak dengan desain badge BKR, masa tunggu cetak, lalu status semua anak di batch itu berubah sekaligus.
- Laporan kartu hilang atau rusak dengan biaya Rp20.000, tanggal bayar, dan cara bayar.
- Riwayat kartu setiap anak, menggantikan Google Sheets.

Kodenya selesai 24 Desember 2026. Aturannya KR-1 sampai KR-11 di dokumen aturan, disetujui 24 Desember 2026.

Sejak 31 Desember 2026, kartunya diunduh sebagai satu file ZIP berisi satu gambar PNG per anak, menggantikan lembar PDF. Hasilnya dibandingkan dengan 57 kartu batch 6 buatan `generate_badge.py`: latar, QR, dan nama filenya sama persis, dan letak tulisannya berbeda paling jauh 2 piksel (0,05 mm). Menyiapkan 57 kartu butuh sekitar 12 detik di laptop, dan filenya 124 MB. Desain kartu disiapkan ulang dengan `node scripts/make-card.mjs <badge_template.png>`.

Yang belum:

- Belum ada kartu dari aplikasi yang dicetak.
- Font nama di kartu (NeatChalk) diambil dari proses lama. Izin pakainya belum diperiksa.

Selesai kalau satu kartu percobaan tercetak dengan ukuran tepat dan QR-nya terbaca oleh layar scan.

## Fase 10: Akun kakak dan Jadwal Saya

Ditambahkan 24 Desember 2026, menggantikan rencana dua akun bersama per cabang.

- Masuk dengan Google. Kakak yang baru pertama kali masuk menjawab empat pertanyaan, memeriksa ringkasannya, lalu menunggu disetujui.
- Halaman tunggu terbuka sendiri setelah disetujui, disambung satu halaman sambutan sebelum masuk ke aplikasi. Halaman sambutan muncul sekali untuk setiap akun.
- Menu Akun dan Peran untuk Super Admin: menyetujui, menolak, mengatur peran, menonaktifkan, dan menghubungkan akun ke data pembina.
- Menu Jadwal Saya di MDL untuk semua kakak.
- Riwayat poin dan kartu menampilkan nama kakak yang mengerjakan.

Kodenya selesai 24 Desember 2026. Aturannya AK-1, AK-3, AK-8 sampai AK-14, PB-6, dan JD-10 di dokumen aturan, disetujui 24 Desember 2026.

Yang belum:

- Login Google yang sungguhan belum dicoba. Server percobaan memakai halaman pilihan akun contoh sebagai pengganti Google.
- Login dari aplikasi yang sudah dipasang di layar utama iPhone perlu dicoba khusus, karena halamannya pindah ke Google lalu kembali.
- Kakak yang sudah aktif belum bisa mengubah data dirinya sendiri dari aplikasi.
- Absen yang belum terkirim di HP yang dipakai bergantian akan tercatat atas nama kakak yang masuk berikutnya. Kehadiran anaknya tetap benar, dan nama pencatat absen belum ditampilkan di layar mana pun.

Selesai kalau satu Super Admin dan satu kakak pembina di setiap cabang berhasil masuk dengan akun Google mereka di HP masing-masing.

## Fase 11: Penggembalaan

Ditambahkan 24 Desember 2026, khusus MDL.

- Menu Penggembalaan untuk semua kakak: anak yang ia gembalakan, umurnya, persen hadir, kapan terakhir hadir, ibadah yang paling sering, dan tombol WhatsApp ke orang tua.
- Tampilan Semua Kakak untuk Super Admin: angka setiap kakak dari semua ibadah sejak anak terdaftar, tanpa pilihan tahun, dan daftar anak yang belum punya gembala.
- Layar Atur Anak: memilih beberapa anak sekaligus, dengan pencarian dan saringan umur. Gembala satu anak juga bisa diganti dari profilnya.

Kodenya selesai 24 Desember 2026. Aturannya GB-1 sampai GB-7 di dokumen aturan, disetujui 24 Desember 2026 dengan koreksi di GB-5, GB-6, dan cabangnya.

Yang belum:

- Pembagian anak yang sebenarnya perlu diisi Super Admin setelah data anak dipindahkan di Fase 7.

Selesai kalau semua anak yang perlu digembalakan sudah dibagi, dan beberapa kakak memeriksa daftarnya di HP masing-masing.

## Fase 12: Notifikasi, filter, dan pengaturan

Ditambahkan 24 Desember 2026.

- Super Admin menerbitkan jadwal per bulan. Sebelum terbit, layar menyebut berapa tugas yang masih kosong dan siapa yang perlu dikabari sendiri.
- Notifikasi ke HP kakak pembina di MDL: jadwal terbit atau berubah, H-1, dan 5 menit sebelum doa persiapan.
- Halaman Pengaturan: notifikasi dan jenisnya, tema (terang sebagai bawaan, gelap, atau ikuti perangkat), suara absen (nyala, volume, tiga jenis suara), dan getar.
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
- Halaman yang galat menampilkan tombol Muat Ulang, dan menunya tetap bisa dipakai. Sebelumnya satu galat mengosongkan seluruh layar. Absen yang belum terkirim tidak ikut terhapus.
- Permintaan yang tidak dijawab dihentikan setelah 20 detik. Pendaftaran anak yang jawabannya hilang di jalan tidak membuat anaknya tercatat dua kali.
- Simulasi 20 HP dan 60 HP mengabsen bersamaan di satu ibadah, dengan seperenam jawabannya dihilangkan: tidak ada absen yang hilang atau dobel, dan poin Arcadia cocok. Untuk 20 HP, 95% absen tercatat dalam 14 ms. Angka itu di laptop, jadi waktu tempuh internet belum termasuk.
- Internet diputus di browser sungguhan, 5 anak diabsen, lalu aplikasinya dibuka lagi. Semuanya masuk ke database begitu tersambung.
- `npm run docker:mdl` dan `npm run docker:arcadia` menjalankan aplikasi di atas Supabase lokal, dengan login dan izin yang sama seperti di prod.

Yang belum: semua pengukuran di atas dilakukan di laptop. HP sungguhan, jaringan gereja, dan Supabase di cloud belum dicoba.

## Fase 14: Pelengkap kartu dan penggembalaan

Ditambahkan 26 Desember 2026. Khusus MDL, kecuali isian nama yang berlaku di kedua cabang.

- Uang Cetak Ulang, dibuka dari menu Kartu Anak: total, cash, dan transfer per batch, dengan daftar pembayarannya, pencarian, dan filter.
- Pilihan "Nama di kartu salah" di laporan kartu. Gratis, dan nama yang akan dicetak ditampilkan dulu supaya bisa dibetulkan.
- Riwayat Gembala, dibuka Super Admin dari Penggembalaan di tampilan Semua Kakak. Riwayat satu anak ada di profilnya.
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
6. Angkanya masuk ke menu Rekap.

Yang sudah ada dan dipakai lagi: tugas Pencatat Laporan dan Hitung Persembahan di jadwal, daftar pembina, akun kakak, notifikasi, pembuat PDF, dan jumlah absen setiap kegiatan.

Yang ditambah: koordinator, wakil koordinator, dan Penggerak setiap ibadah, serta tugas Pencatat Laporan dan Hitung Persembahan untuk Reguler VI.

**Status 27 Desember 2026:** kodenya sudah jadi dan lolos tes, termasuk tes database di Postgres 17. Yang belum:

- Super Admin menunjuk koordinator, wakil koordinator, dan Penggerak setiap ibadah di Daftar Pembina. Mereka perlu punya akun supaya bisa menandatangani. Koordinator dan wakilnya otomatis menjadi Super Admin.
- Dicoba di HP asli: menggambar tanda tangan, notifikasi, dan mengunduh PDF.
- Form kertas jam 11.30 sampai 18.30 belum pernah dilihat. Kelas dan tugasnya sekarang mengikuti jadwal.
- Migrasi `20261227000100_laporan_ibadah.sql` sudah dipasang di prod Modernland. Fungsi `kirim-notifikasi` yang baru belum, dan harus dipasang sebelum notifikasi dinyalakan.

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
| Nama domain kedua cabang | 7 |
| Tempat menyimpan backup, di luar repo GitHub yang publik | 7 |
| Nomor HP dan tanggal lahir setiap pembina, ditambah pasukannya untuk MDL | 8 |
| Ukuran satu kartu yang beredar, serta kertas dan printer yang dipakai | 9 |
| Tanggal dan cara bayar 11 cetak ulang di Batch 3 dan 5 | 7 |
| Client ID dan client secret Google OAuth dari Google Cloud Console, dibuat dari akun Google milik gereja. Langkahnya ada di README | 7 |
| Email Google Super Admin pertama untuk setiap cabang | 7 |

## Risiko yang perlu diingat

- **Docker di laptop kantor.** Kalau IT tidak mengizinkannya, development lokal perlu laptop lain. Jatah dua project gratis sudah habis untuk prod.
- **Paket gratis Supabase.** Project [di-pause](https://supabase.com/docs/guides/platform/free-project-pausing) kalau sepi selama seminggu dan [tidak punya backup otomatis](https://supabase.com/docs/guides/platform/backups). Dokumentasinya tidak menyebut apakah panggilan otomatis dihitung sebagai aktivitas, jadi email peringatannya tetap harus dipantau.
- **Halaman Google menampilkan alamat Supabase.** Di paket gratis, halaman pilih akun Google [menampilkan alamat project](https://supabase.com/docs/guides/auth/social-login/auth-google) seperti `abcd.supabase.co`, bukan domain aplikasi. Mengganti alamat itu butuh paket berbayar. Beri tahu para kakak lebih dulu supaya tidak dikira penipuan.
- **Data anak.** Latihan migrasi menaruh data asli di laptop. Datanya dihapus setelah selesai dan tidak pernah masuk Git.
- **Filter tahun MDL di aplikasi lama.** Mulai 1 Januari 2027, kegiatan baru tidak muncul di daftar Kegiatan. Aplikasi baru belum siap pada tanggal itu, jadi aplikasi lama perlu diperbaiki sendiri.
