# Aturan bisnis Absensi BKR

Dokumen ini mencatat aturan yang berlaku di aplikasi Flutter lama dan harus ikut pindah ke aplikasi baru. Tampilan dan alur layar lama tidak dicatat karena akan dirancang ulang.

Sumbernya kode di `../../absensi-bkr-web`, dibaca 23 Desember 2026. Data produksi dibaca 24 Desember 2026 dari hasil ekspor Firestore untuk Fase 7. Aplikasi lama tidak dijalankan, jadi aturan yang hanya hidup di Google Sheets atau kebiasaan petugas belum ada di sini.

Setiap aturan punya nomor. Tes otomatis di aplikasi baru memakai nomor yang sama, sehingga aturan yang belum teruji langsung terlihat.

Arti kolom status:

- **Tetap**: sama dengan aplikasi lama.
- **Berubah**: diputuskan pemilik aplikasi sejak 23 Desember 2026.
- **Usulan**: perbaikan untuk masalah di aplikasi lama, atau hal baru, yang belum disetujui.

## Perbedaan Arcadia dan MDL

| Hal | Arcadia | MDL (Modernland) |
|---|---|---|
| Rentang data | Periode, misalnya `2025-26`, ditutup manual | Tahun kalender, tidak pernah dikunci |
| Poin dan GEMAR | Ada | Tidak ada |
| Grup anak | Champion, Joyful, Love, Warrior | Tidak ada |
| Cara absen | Pilih nama saja | Scan QR dan pilih nama |
| QR dan kartu anak | Tidak ada | Ada |
| Status kelengkapan data dan kartu | Tidak ditampilkan | Ditampilkan |
| Daftar Perlu Perhatian di Rekap (FU-1) | Tidak ada | Ada |
| Nama kegiatan | Ibadah Anak Pagi, Ibadah Anak Sore, Menara Doa, Lainnya | Ibadah Reguler I sampai VI, English Service II dan III, Menara Doa, Lainnya |
| Jam otomatis per kegiatan | Tidak ada | Ada |
| Jadwal pelayanan pembina | Tidak ada | Ada (fitur baru) |
| Penggembalaan | Tidak ada | Ada (fitur baru) |
| Notifikasi ke HP kakak | Tidak ada, karena isinya jadwal pelayanan | Ada (fitur baru) |
| Database dan domain | Sendiri | Sendiri |

## Akun

| No. | Aturan | Cabang | Status |
|---|---|---|---|
| AK-1 | Setiap kakak masuk dengan akun Google-nya sendiri. Perannya salah satu dari dua: Kakak Pembina (bawaan) atau Super Admin. | Semua | Berubah |
| AK-2 | Tidak ada pilihan cabang. Cabang ditentukan domain yang dibuka. | Semua | Berubah |
| AK-3 | Kakak Pembina boleh mengabsen dan membatalkan absen, melihat semua data, serta menambah dan mengubah anak dan kegiatan. Di MDL, juga mencetak kartu dan mencatat laporan kartu hilang atau rusak. | Semua | Berubah |
| AK-4 | Kakak Pembina boleh mengubah poin manual dan GEMAR. | Arcadia | Tetap |
| AK-5 | Hanya Super Admin yang boleh menghapus anak dan kegiatan. | Semua | Berubah |
| AK-6 | Hanya Super Admin yang boleh menutup periode. | Arcadia | Berubah |
| AK-7 | Hanya Super Admin yang boleh mengelola data pembina. Di MDL, termasuk menyusun jadwal pelayanan. | Semua | Berubah |
| AK-8 | Masuk hanya lewat Google. Tidak ada kata sandi di aplikasi ini. | Semua | Berubah |
| AK-9 | Kakak yang baru pertama kali masuk mengisi nama lengkap, nama panggilan, tanggal lahir, dan alamat, lalu menunggu disetujui Super Admin. Selama menunggu, data dirinya masih bisa diperbaiki dan tidak ada data gereja yang terbuka. | Semua | Berubah |
| AK-10 | Super Admin mengatur peran akun lain dan boleh menambah Super Admin. Di MDL, koordinator dan wakil koordinator ibadah juga Super Admin (LI-9). | Semua | Berubah |
| AK-11 | Super Admin bisa menolak pendaftaran, menonaktifkan akun, dan membukanya lagi. Akun yang dibuka lagi mulai dari Kakak Pembina, kecuali kalau masih ditunjuk sebagai koordinator atau wakil koordinator (LI-9). Riwayat yang mencatat namanya tetap ada. | Semua | Berubah |
| AK-12 | Super Admin pertama ditentukan dari email Google yang diisi saat database cabang disiapkan. Akun itu langsung aktif tanpa menunggu persetujuan. | Semua | Berubah |
| AK-13 | Alamat dan email kakak hanya bisa dilihat Super Admin. | Semua | Berubah |
| AK-14 | Super Admin tidak bisa mengubah peran atau menonaktifkan akunnya sendiri, supaya selalu ada minimal satu Super Admin. Super Admin dari jabatan koordinator tidak dihitung, karena jabatannya bisa dicabut kapan saja. | Semua | Berubah |

Aplikasi lama punya batas sesi 12 jam di kode, tetapi batas itu tidak pernah berlaku untuk petugas yang sudah masuk.

## Anak

| No. | Aturan | Cabang | Status |
|---|---|---|---|
| AN-1 | Data anak: nama, tanggal lahir, alamat, nomor HP, orang tua, sekolah. Orang tua dicatat terpisah: Papi, Mami, dan Lainnya, misalnya wali atau oma. Cukup diisi salah satunya. | Semua | Berubah |
| AN-2 | Anak juga punya grup: Champion, Joyful, Love, atau Warrior. | Arcadia | Tetap |
| AN-3 | Hanya nama yang wajib. Kolom lain boleh kosong. | Semua | Tetap |
| AN-4 | Tidak ada kelas. Tampilan, filter, dan rekap memakai umur, yang dihitung dari tanggal lahir pada tanggal hari itu. Anak tanpa tanggal lahir tampil sebagai "Umur belum diisi". | Semua | Berubah |
| AN-5 | Tanggal lahir antara 1 Januari 2000 dan hari ini. | Semua | Tetap |
| AN-6 | Nomor HP hanya angka. | Semua | Tetap |
| AN-7 | ID anak berbentuk empat huruf dan empat angka, misalnya `ABCD-1234`, dan dibuat otomatis saat anak didaftarkan. ID baru tidak pernah sama dengan ID anak yang ada, termasuk kalau dua kakak mendaftarkan anak pada saat yang sama. ID bekas anak yang sudah dihapus atau digabung juga tidak dipakai lagi, karena kartunya mungkin masih beredar. ID tidak bisa diubah. | Semua | Berubah |
| AN-8 | Nama yang sama boleh didaftarkan. Aplikasi baru memberi peringatan kalau nama mirip sudah ada. | Semua | Berubah |
| AN-9 | Menghapus anak ikut menghapus data diri dan poinnya, termasuk di periode yang sudah ditutup. Absennya tetap terhitung di setiap ibadah yang ia ikuti dan di Rekap, dan namanya tetap ada di daftar hadirnya dengan keterangan bahwa datanya sudah dihapus. Yang disimpan hanya nama dan tanggal lahirnya. Absen itu tidak bisa dibatalkan lagi, dan namanya ikut hilang kalau semua kegiatan yang ia ikuti dihapus. | Semua | Berubah |
| AN-10 | Pencarian mencocokkan sebagian nama atau ID tanpa membedakan huruf besar dan kecil. | Semua | Tetap |
| AN-11 | Daftar anak bisa diurutkan menurut nama, ID, umur, tanggal daftar, jumlah hadir, persen hadir, dan kehadiran terakhir, serta disaring menurut data anak dan kehadirannya. | Semua | Berubah |
| AN-12 | Daftar anak juga bisa diurutkan menurut poin, serta disaring menurut grup, poin, dan GEMAR. | Arcadia | Berubah |
| AN-13 | Mengganti periode atau tahun mengubah angka kehadiran dan poin. Anak yang tampil tetap sama. | Semua | Tetap |
| AN-14 | Kelengkapan data: "Lengkap" kalau semua kolom terisi, "Cukup Lengkap" kalau hanya sekolah yang kosong, selain itu "Tidak Lengkap". Isian `-` dianggap kosong. Kelas tidak lagi dihitung. | MDL | Berubah |
| AN-15 | Tidak ada data tamu yang terpisah. Semua anak didaftarkan dan diabsen dengan cara yang sama, termasuk anak yang sesekali datang dari cabang lain. Statusnya dibedakan lewat AN-18. | Semua | Tetap |
| AN-16 | Filter data yang belum diisi hanya tahu kolom mana yang kosong. Nomor HP dan alamat tidak ikut terkirim ke daftar anak. | Semua | Berubah |
| AN-17 | Isian nama di semua form otomatis menjadi Capital Case: nama anak, orang tua, pembina, dan akun, juga nama sekolah, kegiatan, ibadah, tugas, pasukan, dan hari khusus. Di nama sekolah, kegiatan, dan sejenisnya, kata kecil seperti "dan" dan "untuk" tetap kecil, dan singkatan umum seperti SD atau BPK tetap besar. Kalau kakak mengembalikan tulisannya, tulisan itu yang disimpan. Nama yang sudah tersimpan tidak berubah selama isiannya tidak diubah, dan nama dari Firestore dipindahkan apa adanya. | Semua | Berubah |
| AN-18 | Setiap anak berstatus "Anak tetap" atau "Sekali datang". Status dipilih di form, bawaannya "Anak tetap", dan bisa diubah semua kakak. Aplikasi tidak mengubahnya sendiri walaupun anaknya datang lagi. Status bisa disaring di daftar anak dan belum mengubah hitungan apa pun. Anak dari data lama berstatus "Anak tetap". | Semua | Berubah |

## Kegiatan

| No. | Aturan | Cabang | Status |
|---|---|---|---|
| KG-1 | Kegiatan punya nama, tanggal, dan waktu mulai. Ketiganya wajib. | Semua | Tetap |
| KG-2 | Pilihan "Lainnya" memakai nama yang diketik sendiri. | Semua | Tetap |
| KG-3 | Jam terisi otomatis dan masih bisa diubah: Reguler I 07.30; Reguler II dan English II 09.30; Reguler III dan English III 11.30; Reguler IV 13.30; Reguler V 16.30; Reguler VI 18.30. Reguler V dulu 17.00, lalu maju ke 16.30 sejak ada Reguler VI pada akhir Mei 2026. | MDL | Berubah |
| KG-4 | Kegiatan baru masuk ke periode yang sedang aktif, apa pun tanggalnya. | Arcadia | Tetap |
| KG-5 | Tahun kegiatan mengikuti tanggalnya. | MDL | Tetap |
| KG-6 | Tanggal boleh di masa lalu atau masa depan. | Semua | Tetap |
| KG-7 | Nama, tanggal, dan waktu bisa diubah. Riwayat absen ikut menampilkan data terbaru. | Semua | Tetap |
| KG-8 | Menghapus kegiatan ikut menghapus semua absennya. | Semua | Tetap |
| KG-9 | Menghapus kegiatan mengurangi 10 poin dari setiap anak yang hadir. | Arcadia | Tetap |
| KG-10 | Nama, tanggal, dan waktu yang sama persis tidak bisa dibuat dua kali. | Semua | Berubah |
| KG-11 | Kegiatan yang absennya sudah ditutup tetapi tidak semua anaknya tercatat bisa diberi tanda Kehadiran Tidak Lengkap di Ubah Kegiatan. Semua kakak boleh memasang dan melepasnya. Jumlah yang sudah tercatat tetap tersimpan. Di Kegiatan dan Hari Ini, yang belum ada absennya ditulis "Kehadiran tidak lengkap", tanpa "0 anak hadir". Tandanya gugur kalau tanggalnya dipindah ke depan. | MDL | Berubah |
| KG-12 | Daftar Kegiatan dimulai dari hari ini, lalu tanggal terdekat berikutnya, lalu yang sudah lewat per bulan. Tanggal lain yang akan datang dibuka lewat satu tombol. | Semua | Berubah |
| KG-13 | Super Admin bisa menandai kegiatan sebagai Digabung ke kegiatan lain di tanggal yang sama lewat Ubah Kegiatan, dengan dialog konfirmasi. Kegiatan tujuan tidak boleh sedang digabung ke kegiatan lain, dan penggabungan tidak bisa berantai. Kehadiran yang sudah tercatat otomatis pindah ke kegiatan tujuan (yang dobel memakai jam paling awal), lalu absen kegiatan asal ditutup. Di Hari Ini, Kegiatan, dan Absen tertulis kegiatan tujuannya. Laporan ibadah keduanya tetap terpisah. Kalau tanggal kegiatan dipindah ke hari lain, status digabungnya otomatis lepas. | MDL | Berubah |

## Absen

| No. | Aturan | Cabang | Status |
|---|---|---|---|
| AB-1 | Absen dibuka 30 menit sebelum kegiatan mulai dan ditutup 1 jam 45 menit setelahnya. Yang terlewat dicatat lewat Absen Susulan (AB-15). | Semua | Berubah |
| AB-2 | Satu anak hanya bisa absen satu kali di kegiatan yang sama. Database yang menjaganya, jadi dua HP tidak bisa mencatat absen dobel. | Semua | Tetap |
| AB-3 | Anak boleh hadir di beberapa kegiatan pada hari yang sama. | Semua | Tetap |
| AB-4 | Absen lewat pilih nama tersimpan begitu nama disentuh. | Semua | Tetap |
| AB-5 | Absen lewat scan langsung tersimpan begitu QR terbaca, dengan tombol Batalkan selama beberapa detik. | MDL | Berubah |
| AB-6 | Scan QR tidak tersedia. | Arcadia | Berubah |
| AB-7 | Isi QR hanya ID anak, tanpa awalan atau tautan. Huruf besar dan kecil dianggap sama. Kartu yang sudah dicetak harus tetap terbaca. | MDL | Tetap |
| AB-8 | Setiap absen mencatat waktu dan caranya: "Scan QR" atau "Manual". | Semua | Tetap |
| AB-9 | Absen bisa dibatalkan kapan saja, juga setelah waktu absen ditutup, selama periodenya belum dikunci. | Semua | Tetap |
| AB-10 | Daftar Hadir diurutkan dari yang terbaru. | Semua | Tetap |
| AB-11 | Daftar Tidak Hadir berisi semua anak terdaftar yang belum absen di kegiatan itu, diurutkan menurut nama. | Semua | Tetap |
| AB-12 | Anak di daftar Tidak Hadir yang sudah hadir di kegiatan lain pada tanggal yang sama diberi keterangan nama dan jam kegiatan itu, dan jumlahnya dihitung terpisah. | Semua | Tetap |
| AB-13 | Saat anak absen dan datanya masih "Tidak Lengkap" (AN-14), kakak diminta menanyakan kolom yang kosong dan bisa langsung mengisinya di layar absen. Pengingatnya tetap ada sampai datanya diisi. Anak yang hanya kosong nama sekolahnya dan anak yang Sekali Datang (AN-18) tidak diingatkan. Absennya tetap tersimpan walaupun datanya belum diisi. | Semua | Berubah |
| AB-14 | Saat anak absen dan kartunya sudah dicetak tetapi belum diambil, kakak diberi tahu dan bisa langsung menandainya Sudah Diambil. Menscan kartu tidak menandainya otomatis, karena yang dibawa bisa jadi kartu lama. | MDL | Berubah |
| AB-15 | Setelah absen ditutup, anak yang hadir tetapi belum tercatat bisa diabsen lewat tombol Absen Susulan di halaman kegiatannya, selama periodenya belum dikunci. Semua kakak boleh memakainya, sama seperti AB-9. Jam yang tersimpan adalah jam pencatatannya, jadi di daftar ditulis "Dicatat", tanpa jam datang. Di Arcadia poinnya bertambah seperti biasa. | Semua | Berubah |

## Hari Ini

| No. | Aturan | Cabang | Status |
|---|---|---|---|
| HI-1 | Menampilkan kegiatan pada tanggal hari ini, urut dari jam paling awal di setiap kelompok HI-2. | Semua | Tetap |
| HI-2 | Kegiatan dibagi menjadi tiga kelompok: Absen Dibuka, Belum Mulai, dan Selesai, dengan urutan itu. Batasnya sama dengan AB-1. | Semua | Tetap |
| HI-3 | Hanya menampilkan kegiatan dari periode aktif. | Arcadia | Tetap |
| HI-4 | "Hari ini" memakai waktu Jakarta, bukan jam HP. | Semua | Berubah |
| HI-5 | Hari Ini menampilkan tugas pelayanan terdekat kakak yang sedang masuk. Semua tugasnya ditulis beserta penjelasannya, jam ibadah, jam doa persiapan, dan dress code. Ibadah yang absennya sudah ditutup dilewati. | MDL | Berubah |
| HI-6 | Kalau jadwal pelayanan untuk 7 hari ke depan belum dibuat, Hari Ini mengingatkan Super Admin untuk membuatnya, karena tanpa jadwal tidak ada kegiatan untuk absen (JD-12). | MDL | Berubah |

## Periode

| No. | Aturan | Cabang | Status |
|---|---|---|---|
| PR-1 | Selalu ada tepat satu periode aktif. | Arcadia | Tetap |
| PR-2 | Menutup periode membuka periode berikutnya: `2025-26` menjadi `2026-27`. | Arcadia | Tetap |
| PR-3 | Periode baru mulai dari nol. Data periode lama tetap bisa dilihat. | Arcadia | Tetap |
| PR-4 | Di periode yang sudah ditutup, absen, kegiatan, poin, dan GEMAR tidak bisa diubah. | Arcadia | Tetap |
| PR-5 | Profil anak tetap bisa diubah walaupun periode sudah ditutup. | Arcadia | Tetap |
| PR-6 | Menutup periode tidak mengubah data anak. Umur bertambah sendiri dari tanggal lahir. | Arcadia | Berubah |
| PR-7 | Tahun baru muncul otomatis di pilihan tahun dan menjadi pilihan awal. | MDL | Berubah |
| PR-8 | Periode tidak bisa ditutup selama masih ada absen yang dibuka. | Arcadia | Berubah |
| PR-9 | Kegiatan yang absennya belum dibuka saat periode ditutup pindah ke periode baru. Di aplikasi lama kegiatan itu ikut terkunci dan tidak bisa dipakai. | Arcadia | Berubah |

## Poin (Arcadia)

| No. | Aturan | Status |
|---|---|---|
| PO-1 | Poin dicatat per anak dan per periode dalam enam kategori: Kehadiran, Hafalan, Jiwa Baru, Aktivitas, Menara Doa, GEMAR. | Tetap |
| PO-2 | Absen menambah 10 poin. Kalau nama kegiatan memuat "Menara Doa", poinnya masuk Menara Doa. Selain itu masuk Kehadiran. | Tetap |
| PO-3 | Membatalkan absen mengurangi 10 poin dari kategori yang sama. | Tetap |
| PO-4 | Mengubah nama kegiatan menjadi atau dari "Menara Doa" memindahkan 10 poin setiap anak yang hadir. | Tetap |
| PO-5 | Kehadiran, Hafalan, Jiwa Baru, Aktivitas, dan Menara Doa bisa ditambah atau dikurangi manual, 10 poin setiap kali. | Tetap |
| PO-6 | Nilai setiap kategori tidak pernah di bawah 0. | Tetap |
| PO-7 | GEMAR dipilih, bukan ditambah: Sangat Rajin 360, Rajin 300, Kadang 150, Jarang 100, Tidak pernah 0. | Tetap |
| PO-8 | "Belum dinilai" berbeda dari "Tidak pernah", walaupun keduanya bernilai 0. | Tetap |
| PO-9 | Total poin adalah jumlah keenam kategori pada periode itu. | Tetap |
| PO-10 | Setiap perubahan poin di luar absen biasa dicatat: peran, waktu, jumlah, dan sebabnya. Kakak Pembina dan Super Admin bisa membacanya di profil anak, lengkap dengan nama panggilan yang mengubah. | Berubah |
| PO-11 | Peringkat diurutkan dari total poin tertinggi. Poin yang sama mendapat peringkat yang sama, lalu peringkat berikutnya dilewati. Anak tanpa poin tidak diberi peringkat. | Berubah |

## Kartu dan rekap

| No. | Aturan | Cabang | Status |
|---|---|---|---|
| KR-1 | Kartu punya dua status: sudah atau belum dicetak, dan sudah atau belum diambil. | MDL | Tetap |
| KR-2 | Status pengambilan hanya bisa diubah kalau kartu sudah dicetak. | MDL | Tetap |
| KR-3 | Kartu dicetak per batch dengan nomor berurutan, satu batch dalam satu waktu. Batch berikutnya baru bisa dicetak setelah batch sebelumnya selesai. | MDL | Berubah |
| KR-4 | Kartu yang hilang, rusak, atau salah nama bisa dilaporkan dari profil anak, lalu masuk batch berikutnya. | MDL | Berubah |
| KR-5 | Anak yang belum punya kartu masuk batch berikutnya secara otomatis kalau memenuhi tiga syarat: hadir minimal 4 kali dalam 2 bulan terakhir, belum 11 tahun pada 1 Juli tahun ajaran ini, dan tanggal lahir, orang tua, nomor HP, dan alamatnya sudah diisi. Orang tua cukup salah satu dari Papi, Mami, atau Lainnya. Sekolah boleh kosong. Anak yang belum memenuhi syarat tampil di Belum Dicetak dengan alasannya. Batas umur dipakai karena kelas tidak dicatat, dan anak yang sudah 11 tahun di awal tahun ajaran umumnya kelas 6 SD atau lebih. Begitu cetak dimulai, isi batch dikunci. Anak yang memenuhi syarat sesudahnya masuk batch berikutnya. | MDL | Berubah |
| KR-6 | Selama masa tunggu cetak, status anak belum berubah. Setelah batch ditandai selesai dicetak, semua anak di dalamnya otomatis tercatat sudah dicetak dan belum diambil. Kartu yang gagal bisa dikeluarkan dulu dari batch, dan batch bisa dibatalkan. Kalau masih memenuhi KR-5 atau sudah dilaporkan, anaknya kembali ke daftar tunggu. | MDL | Berubah |
| KR-7 | Cetak ulang karena hilang atau rusak dikenai biaya Rp20.000. Laporannya berisi sebab (hilang atau rusak), tanggal bayar, dan cara bayar (cash atau transfer). Setelah kartu barunya dicetak, statusnya kembali menjadi belum diambil. | MDL | Berubah |
| KR-8 | Kartu diunduh sekaligus untuk semua anak di satu batch: satu file ZIP berisi satu gambar PNG per anak, dengan nama file `ID - Nama.png`. Desain, ukuran, letak nama, QR, dan tulisan ID-nya sama dengan `generate_badge.py` yang dipakai mencetak batch 1 sampai 6. Ukuran cetaknya 75 x 110 mm. Nama ditulis besar, paling banyak dua baris, jadi biasanya hanya dua kata pertama. Kata yang terlalu panjang dikecilkan supaya tidak mengenai gambar di tepi kartu. Huruf beraksen dicetak tanpa aksen karena font kartunya tidak punya huruf itu. | MDL | Berubah |
| KR-9 | Setiap anak punya riwayat kartu: kapan dicetak dan di batch berapa, diambil, dilaporkan hilang, rusak, atau salah nama beserta pembayarannya, dan dicetak ulang. Catatannya tidak bisa diubah, dan ikut pindah saat data dobel digabung. | MDL | Berubah |
| KR-10 | Hitungan 4 kali di KR-5 memakai jumlah hari. Dua kegiatan di hari yang sama dihitung sekali, sama seperti LP-4. | MDL | Berubah |
| KR-11 | Laporan hilang atau rusak hanya bisa dikirim kalau biayanya sudah dibayar. Laporan yang keliru bisa dibatalkan sebelum kartunya mulai dicetak, dan catatan pembayarannya tetap ada di riwayat. | MDL | Berubah |
| KR-12 | Kartu yang salah nama dicetak ulang gratis, jadi laporannya tanpa tanggal dan cara bayar. Kartu barunya memakai nama di data anak saat dicetak. | MDL | Berubah |
| KR-13 | Uang cetak ulang direkap per batch, dipisah cash dan transfer. Pembayaran masuk ke batch tempat kartu barunya dicetak, dan yang belum dicetak masuk ke batch berikutnya. Pembayaran yang laporannya dibatalkan tetap terlihat di bagian Tidak Masuk Batch, tetapi tidak dihitung. Uang yang sudah diterima tetap dihitung walaupun data anaknya dihapus. Semua kakak yang bisa membuka Kartu Anak bisa melihatnya. | MDL | Berubah |
| KR-14 | Anak yang sudah 11 tahun pada 1 Juli tetapi belum kelas 6 bisa tetap dicetak kartunya lewat Tetap Cetak Kartu di profilnya. Kehadiran dan datanya tetap harus memenuhi KR-5. Tandanya berlaku sampai tahun ajaran itu selesai. Cetak ulang (KR-4) tidak memakai syarat umur dan kelengkapan data. | MDL | Berubah |
| FU-1 | Rekap berisi jumlah dan daftar anak yang belum pernah hadir, anak yang pernah hadir tetapi kehadirannya di bawah 50%, dan kartu yang belum diambil. Dua yang pertama ada di halaman Anak, bagian Perlu Perhatian. Kartu ada di Kartu Anak. Isinya hanya informasi, dan tidak ada menu Follow Up sendiri. | MDL | Berubah |
| FU-2 | Daftar kehadiran rendah disebut dengan persentasenya, "Hadir di bawah 50%", dan setiap anak ditulis persen hadirnya dengan satu angka di belakang koma. Kehadiran tepat 50% tidak masuk. Anak yang pertama kali hadir hari ini langsung keluar dari daftar "belum pernah hadir". | MDL | Berubah |
| FU-3 | Kehadiran di FU-1 dihitung per tahun. Anak yang tahun ini belum hadir masuk "belum pernah hadir" walaupun tahun lalu pernah hadir, dan tanggal hadir terakhirnya ditulis. | MDL | Berubah |
| FU-4 | Di profil anak dan Penggembalaan, nomor HP dibuka di WhatsApp tanpa pesan yang diisi otomatis, jadi nama anak tidak ikut terkirim. Nomor yang kosong atau salah diarahkan ke isian data anak. | MDL | Berubah |
| LP-1 | Rekap mencakup demografi anak, statistik ibadah, dan kartu absensi, serta bisa diunduh sebagai PDF. | Semua | Tetap |
| LP-2 | Satu tanggal dihitung setelah absen semua kegiatan di tanggal itu ditutup. Berlaku juga untuk FU-1. | Semua | Berubah |
| LP-3 | Persen hadir seorang anak adalah jumlah hari ia hadir dibagi jumlah hari kegiatan sejak ia terdaftar. Hari sebelum terdaftar hanya dihitung kalau ia hadir. | Semua | Berubah |
| LP-4 | Anak yang hadir di dua kegiatan dihitung sekali per hari dan sekali per minggu. Minggu dimulai hari Senin. Jumlah per kegiatan tetap menghitung setiap absen. | Semua | Berubah |
| LP-5 | PDF tidak memuat nama anak. Excel juga berisi nama dan kehadiran setiap anak, tanpa alamat, nomor HP, dan nama orang tua. Nama kakak yang melayani ada di keduanya. | Semua | Berubah |
| LP-6 | Rekap bisa dibatasi dengan rentang tanggal dan nama kegiatan sekaligus, kecuali Kartu Anak dan Poin yang berisi keadaan hari ini atau seluruh periode. Di halaman Anak, bagian umur, kelengkapan data, dan grup tetap menghitung semua anak terdaftar, dan itu ditulis di bagiannya. Unduhan mengikuti pilihan yang sedang tampil. | Semua | Berubah |
| LP-7 | Bentuk grafik, urutan, dan bagian yang disembunyikan hanya mengubah layar di perangkat itu. PDF dan Excel tetap berisi semua bagian. | Semua | Usulan |
| LP-8 | Rekap kehadiran bisa dilihat untuk semua ibadah, satu ibadah, atau ibadah khusus. Ibadah khusus adalah kegiatan yang namanya diketik sendiri lewat pilihan "Lainnya" (KG-2). Menara Doa termasuk ibadah rutin. Per Ibadah dan Ibadah Khusus hanya mengunduh bagiannya sendiri. Dari halaman lain yang diunduh adalah rekap lengkap. | Semua | Berubah |
| LP-9 | Kali hadir menghitung setiap absen, jadi dua ibadah di hari yang sama dihitung dua kali, sama seperti "Kali hadir" di Daftar Anak. Dipakai untuk rentang kehadiran dan anak yang paling sering hadir. "0 kali" berisi anak yang sudah terdaftar sampai tanggal terakhir yang dihitung dan belum pernah hadir di rentang itu. Rata-rata kali hadir per anak adalah total kehadiran dibagi anak yang pernah hadir. | Semua | Berubah |
| LP-10 | Rata-rata umur di Rekap memakai umur hari ini dalam tahun penuh, tanpa anak yang tanggal lahirnya kosong. Untuk satu ibadah, setiap anak yang pernah hadir di situ dihitung sekali. | Semua | Berubah |
| LP-11 | Kali melayani menghitung ibadah, jadi dua tugas di satu ibadah dihitung sekali. Sumbernya laporan ibadah yang sudah ditandatangani. Kalau belum ada, dipakai jadwal yang sudah terbit. Nama yang ditulis bebas tanpa data pembina tidak ikut dihitung. | MDL | Berubah |
| LP-12 | Daftar "Anak Paling Sering Hadir" dan "Kakak Paling Sering Melayani" memakai peringkat, dengan medali untuk tiga teratas. Yang sama banyak mendapat peringkat yang sama, lalu peringkat berikutnya dilewati, sama seperti PO-11. | Semua | Berubah |
| LP-13 | Setiap garis tren di Rekap dan PDF menyebut naik atau turun berapa persen, yaitu selisih ujung garis dengan awalnya dibagi awalnya, di tanggal yang sedang dilihat. Yang dihitung garis trennya, bukan angka minggu pertama dan terakhir. Di bawah setengah persen ditulis "Tetap". Kalau garisnya mulai di bawah satu anak, yang ditulis angka awalnya. | Semua | Berubah |
| LP-14 | Kakak Pembina di Rekap menghitung semua ibadah di rentang yang dipilih, dengan hitungan LP-11. "0 kali" dan "Kakak belum melayani" berisi pembina aktif yang belum tercatat melayani di rentang itu. Rata-rata kali melayani dihitung dari kakak yang pernah melayani. | MDL | Berubah |
| LP-15 | Rekap Per Ibadah menyebut jam mulainya. Kalau jamnya pernah pindah, ditulis sejak kapan dan jam sebelumnya. Jam baru dianggap tetap setelah dipakai empat kali. Selingan satu sampai tiga kali tidak dihitung sebagai pindah jam. Tanggal yang jamnya berbeda 30 menit atau lebih dari biasanya menyebut jamnya sendiri. Ibadah tetap dihitung menurut namanya. | Semua | Berubah |
| LP-16 | Ibadah bertanda KG-11 tidak dihitung di rata-rata, tertinggi, terendah, dan grafik per tanggal, dan disebut satu per satu di keterangan Rekap. Anak yang sudah tercatat tetap dihitung di total kehadiran dan kali hadirnya. Hari yang semua ibadahnya bertanda tidak dihitung sebagai hari anak tidak hadir (LP-3, FU-1). | MDL | Berubah |
| LP-17 | Ibadah Reguler IV dihitung mulai 31 Mei 2026. Sebelum itu jam ibadahnya masih berbeda, jadi angkanya tidak dibandingkan dengan yang sekarang. Ini berlaku di grafik, rata-rata, total, kali diadakan, anak dan kakak yang paling sering, dan unduhan untuk ibadah itu, juga saat ibadahnya dipilih di Filter. Kehadiran sebelum tanggal itu tetap tersimpan, dan tetap masuk angka gabungan semua ibadah, profil anak, dan persen hadirnya (LP-3). Rekap menyebutkan tanggal mulainya. | MDL | Berubah |
| LP-18 | Kegiatan yang berstatus Digabung (KG-13) tidak dihitung di kali diadakan, rata-rata kehadiran, nilai tertinggi dan terendah, maupun grafik tren, dan disebut satu per satu beserta kegiatan tujuannya di keterangan Rekap. Laporan ibadah dan rekap pelayan tetap menghitung laporannya secara terpisah. | MDL | Berubah |

Rumus FU-1 dan LP-1 di aplikasi lama ada di Google Sheets, tidak di kode. Rumus baru di LP-2 sampai LP-4 dan FU-2 sampai FU-3 disetujui 24 Desember 2026, tetapi angkanya belum dicocokkan dengan Sheets itu. Batch dan cetak ulang (KR-3, KR-4) di aplikasi lama juga hanya tercatat di sana, dan status cetaknya diubah lewat script `tools/bulk-kids`.

ID anak tidak berubah saat kartunya dicetak ulang, karena itu kartu lama yang hilang tetap terbaca kalau ditemukan orang lain. Ukuran di KR-8 diambil dari file desain badge, belum dari kartu yang beredar.

## Pembina

Fitur baru. Tidak ada padanannya di aplikasi lama.

| No. | Aturan | Cabang | Status |
|---|---|---|---|
| PB-1 | Data pembina berisi nama, nama panggilan, nomor HP, tanggal lahir, dan status aktif. Pembina bisa dicari dengan nama atau nama panggilannya. Di jadwal yang tertulis tetap namanya. Di MDL ditambah pasukannya (PB-7). Tugas tidak dicatat per orang, karena semua kakak bisa mengisi tugas apa pun. Kakak Pembina bisa melihatnya, hanya Super Admin yang mengubah (AK-7). | Semua | Berubah |
| PB-2 | Dua pembina tidak boleh memakai nama yang sama persis, karena di jadwal hanya nama yang terlihat. | Semua | Berubah |
| PB-3 | Pembina yang tidak aktif tidak bisa ditambahkan ke jadwal. Jadwal yang sudah mencatat namanya tidak berubah. | Semua | Berubah |
| PB-4 | Pembina yang pernah dijadwalkan tidak bisa dihapus, hanya dimatikan status aktifnya. | MDL | Berubah |
| PB-5 | Ulang tahun pembina tidak ditampilkan tersendiri di Daftar Pembina. Yang mencarinya memakai filter Bulan Ulang Tahun. | Semua | Berubah |
| PB-6 | Saat menyetujui atau menghubungkan akun (pembina maupun Super Admin) ke data pembina yang sudah ada, Super Admin dapat memilih per kolom (Nama, Nama Panggilan, Tanggal Lahir) mana yang diperbarui dari isian akun ke Daftar Pembina. Kolom yang masih kosong otomatis terpilih; kolom yang sudah terisi berbeda hanya berubah kalau dicentang. Satu data pembina hanya untuk satu akun. | Semua | Berubah |
| PB-7 | Setiap pasukan melayani satu ibadah menurut format jadwal, misalnya Pasukan 1 di Ibadah Reguler I. Seorang kakak boleh ada di beberapa pasukan. Statusnya di pasukan itu adalah anggota, koordinator, wakil koordinator, atau Penggerak, sama dengan pengurus ibadahnya (LI-9). Super Admin mengaturnya di Daftar Pembina: di data kakaknya, atau sekaligus untuk satu pasukan. Yang ditunjuk otomatis menjadi anggota pasukan itu, dan yang keluar dari pasukannya kehilangan statusnya. Ibadah Reguler VI dilayani Pasukan 6. Ibadah yang belum punya pasukan disebut dengan namanya sendiri, dan pasukannya dipilih di format jadwal. | MDL | Berubah |
| PB-8 | Data pembina juga berisi status pelayanan (Pembina, Asisten, atau Aktivis), KOM terakhir, baptisan, dan COOL. Status pelayanan terlihat semua kakak, juga di Daftar Pembina. KOM, baptisan, dan COOL hanya bisa dilihat dan diubah Super Admin. Semuanya boleh kosong, dan kosong berbeda dari belum ikut. | MDL | Berubah |

## Penggembalaan (MDL)

Fitur baru, diminta 24 Desember 2026. Arcadia tidak memakainya.

| No. | Aturan | Cabang | Status |
|---|---|---|---|
| GB-1 | Satu anak digembalakan satu kakak. Memilih anak yang sudah punya gembala berarti memindahkannya. Jumlah anak setiap kakak boleh berbeda. | MDL | Berubah |
| GB-2 | Hanya Super Admin yang membagi anak, dari menu Penggembalaan atau dari profil anak. Setiap perubahan tercatat (GB-8). | MDL | Berubah |
| GB-3 | Setiap kakak, termasuk Super Admin, punya menu Penggembalaan berisi anaknya sendiri. Pembagian semua kakak hanya bisa dilihat Super Admin. | MDL | Berubah |
| GB-4 | Super Admin melihat angka setiap kakak: jumlah anak, rata-rata umur, rata-rata jam ibadah, ibadah yang paling sering dihadiri, rata-rata berapa kali ikut ibadah dalam sehari, dan persen kehadiran. | MDL | Berubah |
| GB-5 | Penggembalaan tidak mengikuti periode atau tahun. Semua ibadah sejak anak terdaftar ikut dihitung, dengan hitungan hari seperti rekap (LP-2 sampai LP-4). Rata-rata jam ibadah adalah rata-rata jam mulai semua ibadah yang dihadiri anak-anaknya. Rata-rata umur memakai umur dalam tahun penuh, tanpa anak yang tanggal lahirnya kosong. Rata-rata ikut ibadah dalam sehari adalah jumlah absen dibagi jumlah hari hadir. | MDL | Berubah |
| GB-6 | Kakak yang tidak aktif tetap bisa diberi anak. Pembina yang masih menggembalakan tidak bisa dihapus. | MDL | Berubah |
| GB-7 | Saat data dobel digabung, gembala data yang dipakai tidak berubah. Kalau belum punya, ikut gembala data yang dihapus. | MDL | Berubah |
| GB-8 | Setiap anak yang mulai digembalakan, pindah, atau dilepas tercatat beserta waktu dan akun yang mengubah, termasuk karena data dobel digabung atau data anaknya dihapus. Riwayatnya hanya bisa dilihat Super Admin. | MDL | Berubah |

Rata-rata jam bisa jatuh di antara dua ibadah. Kalau separuh hadir jam 07.30 dan separuh jam 11.30, rata-ratanya 09.30. Karena itu ibadah yang paling sering dihadiri tampil di sebelahnya.

Anak dibagi ke data pembina, jadi kakak yang belum punya akun sudah bisa diberi anak. Daftarnya muncul setelah akunnya dihubungkan (PB-6).

## Jadwal pelayanan (MDL)

Bentuknya mengikuti spreadsheet jadwal bulanan yang dipakai sekarang.

| No. | Aturan | Cabang | Status |
|---|---|---|---|
| JD-1 | Jadwal disusun per hari Minggu. Setiap ibadah punya jam, pasukan, dan daftar tugas. Format awalnya delapan ibadah dan 134 tugas dari lembar Januari 2027. Jadwal menentukan ibadah apa saja yang ada di tanggal itu dan jamnya, jadi kegiatan untuk absen dibuat dari sini (JD-12). | MDL | Berubah |
| JD-2 | Satu tugas bisa diisi beberapa orang, termasuk nama di luar daftar pembina, misalnya anak yang ikut melayani. | MDL | Berubah |
| JD-3 | Pembina yang dijadwalkan di dua ibadah yang jam mulainya berselisih kurang dari 90 menit diberi peringatan. Jadwalnya tetap bisa disimpan. Beberapa tugas di ibadah yang sama tidak diberi peringatan. | MDL | Berubah |
| JD-4 | Saat memilih nama, urutannya: pasukan ibadah itu, yang tidak izin atau bertabrakan, lalu yang paling jarang melayani bulan itu. Melayani dihitung sekali per ibadah. | MDL | Berubah |
| JD-5 | Menyalin jadwal hanya mengisi tugas yang masih kosong. Pembina yang izin atau tidak aktif dilewati. | MDL | Berubah |
| JD-6 | Hari khusus seperti Natal punya jadwal sendiri yang menggantikan jadwal biasa di tanggal itu. Isinya mulai dari salinan format mingguan, dan nama yang sudah diisi ikut pindah. Kegiatannya ikut berganti (JD-12). | MDL | Berubah |
| JD-7 | Setiap tanggal punya dress code dan daftar izin. Izin bisa berlaku sehari penuh atau hanya untuk ibadah tertentu di tanggal itu. | MDL | Berubah |
| JD-8 | Menghapus tugas atau ibadah dari format ikut menghapus jadwalnya mulai hari ini. Jadwal yang sudah lewat tetap tersimpan. Kegiatannya mengikuti JD-12. | MDL | Berubah |
| JD-9 | Jadwal yang dibagikan hanya berisi nama, tanpa nomor HP. | MDL | Berubah |
| JD-10 | Setiap kakak, termasuk Super Admin, punya Jadwal Saya: tugasnya sendiri mulai hari ini, dengan jam ibadah, dress code, dan izinnya. | MDL | Berubah |
| JD-11 | Bulan yang belum dibuat tampil kosong sampai Super Admin menekan Buat Jadwal. Bulan yang sudah lewat tidak bisa dibuat lagi. Jadwal diterbitkan Super Admin per bulan. Sebelum terbit, hanya Super Admin yang bisa melihatnya. Bulan yang masih kosong atau sudah lewat tidak bisa diterbitkan. Perubahan setelah terbit langsung terlihat semua kakak. | MDL | Berubah |
| JD-12 | Buat Jadwal membuat jadwal sebulan dan semua kegiatannya sekaligus, jadi ibadah mingguan tidak perlu ditambah satu per satu. Kegiatannya ada sejak jadwal dibuat, walaupun belum terbit. Sesudah itu kegiatan mengikuti jadwalnya: ibadah yang ditambah, dihapus, atau berganti jam di jadwal ikut berubah di Kegiatan. Yang mengikuti hanya kegiatan yang absennya belum dibuka dan belum punya laporan. Kegiatan bernama sama yang sudah ada di tanggal itu dipakai, tidak dibuat dua kali. Ibadah tambahan tetap bisa dibuat lewat Tambah Kegiatan. | MDL | Berubah |
| JD-13 | Jam setiap ibadah mengikuti jam biasanya. Di satu tanggal, jamnya bisa diganti atau ibadahnya ditiadakan, baik sebelum jadwal dibuat maupun sesudahnya, tanpa mengubah minggu lain. Ibadah yang sudah mulai, sudah punya absen, atau sudah punya laporan tidak bisa diubah dari jadwal. | MDL | Berubah |
| JD-14 | Mengubah jam, memindahkan, atau menghapus kegiatan yang berasal dari jadwal ikut mengubah jadwal tanggal itu, jadi keduanya selalu sama. | MDL | Berubah |

Nama kelas seperti Batita, Pratama, dan Madya hanya dipakai sebagai nama tugas mengajar. Data anak tetap tanpa kelas.

## Notifikasi (MDL)

Fitur baru, diminta 24 Desember 2026. Doa persiapan mulai 30 menit sebelum ibadah.

| No. | Aturan | Cabang | Status |
|---|---|---|---|
| NT-1 | Waktu jadwal terbit, semua kakak yang punya tugas di bulan itu dikabari. Kalau jadwal berubah setelah terbit, Super Admin menekan Kabari, dan yang dikabari hanya kakak yang tugasnya berubah atau dicabut. Jam ibadah yang berubah termasuk perubahan. | MDL | Berubah |
| NT-2 | Sehari sebelum bertugas, kakak menerima satu notifikasi berisi semua tugasnya besok: ibadah, jam, dan nama tugasnya. Dikirim mulai pukul 18.00 WIB. | MDL | Berubah |
| NT-3 | Lima menit sebelum doa persiapan, kakak diingatkan untuk ibadah itu. Ibadah 09.30 diingatkan pukul 08.55. Kalau jam ibadah di tanggal itu berbeda (JD-13), pengingatnya mengikuti jam itu. Kakak yang melayani di dua ibadah diingatkan dua kali. | MDL | Berubah |
| NT-4 | Kakak yang izin di tanggal itu tidak diingatkan. Begitu juga kalau jadwalnya belum terbit atau akunnya tidak aktif. Satu pengingat hanya dikirim sekali. | MDL | Berubah |
| NT-5 | Setiap kakak menyalakan notifikasi di HP-nya sendiri dan bisa mematikan jenis yang tidak ia perlukan. | MDL | Berubah |
| NT-6 | Satu HP hanya menerima notifikasi untuk akun yang terakhir masuk di sana. Keluar dari akun menghentikan notifikasinya. | MDL | Berubah |
| NT-7 | Notifikasi yang gagal terkirim dicoba lagi setelah 2 menit, paling banyak 5 kali. Pengingat doa persiapan tidak dikirim lagi setelah lewat 5 menit dari jam doanya. | MDL | Berubah |

Kakak yang belum menyalakan notifikasi atau belum punya akun disebut namanya di layar Terbitkan, supaya bisa dikabari lewat WhatsApp.

## Laporan ibadah (MDL)

Fitur baru, diminta 27 Desember 2026, menggantikan tiga form kertas: Laporan Ibadah Anak 07.30, Laporan Ibadah Anak 09.30, dan Laporan Pengajuan Persembahan Kasih.

| No. | Aturan | Cabang | Status |
|---|---|---|---|
| LI-1 | Setiap ibadah di MDL punya satu laporan yang siap diisi. Menara Doa tidak punya laporan. Arcadia tidak memakai laporan ini. Tanggal, minggu ke berapa, jam, dan nama ibadahnya terisi sendiri. English Service punya laporan sendiri, terpisah dari Reguler di jam yang sama. | MDL | Tetap |
| LI-2 | Daftar yang melayani terisi dari jadwal yang sudah terbit. Nama di setiap tugas bisa diganti atau dikosongkan. Tugas tambahan dan nama di luar daftar pembina boleh ditulis (JD-2). Jadwal aslinya tidak berubah, jadi pergantiannya tetap terlihat. | MDL | Tetap |
| LI-3 | Jumlah anak dihitung manual per kelas, beserta pengajaran dan aktivitasnya. Kelasnya mengikuti jadwal ibadah itu, karena istilah di setiap jam ibadah ada yang sama dan ada yang berbeda. Kelas bisa ditambah atau dihapus di laporan. Data anak tetap tanpa kelas (AN-4). | MDL | Tetap |
| LI-4 | Total Anak adalah jumlah semua kelas. Anak di ibadah raya dicatat terpisah dan tidak ikut dijumlahkan. Tidak ada anak di Zoom, jadi kolomnya dihapus. Total Pembina dihitung dari daftar yang melayani, satu orang sekali. Total Pengantar diketik. | MDL | Tetap |
| LI-5 | Hitungan manual selalu tampil bersama jumlah absen di aplikasi dan selisihnya. Selisih tidak menghalangi laporan dikirim. Persen hadir setiap anak tetap memakai absen (LP-3). | MDL | Tetap |
| LI-6 | Persembahan dicatat satu jumlah per ibadah. Nama kakak yang menghitung wajib diisi dan awalnya terisi dari tugas Hitung Persembahan di jadwal. Nama yang menerima uangnya boleh dikosongkan. | MDL | Tetap |
| LI-7 | Yang mengisi laporan adalah koordinator, wakil koordinator, atau Penggerak ibadah itu, kakak yang dijadwalkan sebagai Pencatat Laporan di tanggal itu, dan Super Admin. Isiannya dibagi lima langkah: Jumlah Anak, Pengajaran dan Aktivitas, Yang Melayani, Persembahan, lalu Periksa dan Kirim. Laporan yang dibuka lagi melanjutkan dari langkah yang belum diisi. Isian tersimpan otomatis. Kalau dua HP mengisi laporan yang sama, yang menyimpan belakangan diberi tahu dan tidak menimpa isian yang pertama. | MDL | Tetap |
| LI-8 | Status laporan: Belum Dilengkapi, Menunggu Tanda Tangan, Masih Perlu Penyesuaian, dan Sudah Ditandatangani. Yang meminta penyesuaian menulis alasannya. | MDL | Tetap |
| LI-9 | Super Admin menunjuk koordinator, wakil koordinator, dan Penggerak untuk setiap ibadah, karena koordinatornya berbeda di setiap ibadah. Setiap jabatan boleh diisi lebih dari satu kakak, dan satu kakak boleh memegang beberapa ibadah. Koordinator dan wakil koordinator otomatis memegang semua hak Super Admin selama menjabat, dan haknya hilang begitu jabatannya dicabut. Penggerak tetap Kakak Pembina. | MDL | Tetap |
| LI-10 | Laporan ditandatangani koordinator. Kalau berhalangan, wakil koordinator, Penggerak, atau Super Admin bisa menandatangani atas namanya sendiri. Yang mengisi dan juga berhak menandatangani bisa langsung menandatanganinya tanpa mengirim dulu. Tanda tangan digambar sekali di HP, lalu dipakai lagi dengan satu tombol. Nama, jabatan, dan waktunya ikut tercatat. Tanda tangan hanya bisa dipakai pemiliknya. | MDL | Tetap |
| LI-11 | Laporan yang sudah ditandatangani terkunci. Yang berhak menandatangani bisa membukanya lagi dengan alasan. Tanda tangannya gugur, isi lamanya tetap tersimpan, dan laporannya harus ditandatangani ulang. | MDL | Tetap |
| LI-12 | Jumlah persembahan hanya terlihat Super Admin, termasuk koordinator dan wakil koordinator (LI-9). Penggerak dan Pencatat Laporan bisa mengetik jumlahnya. Setelah halamannya ditutup, yang tampil bagi mereka hanya keterangan sudah diisi, dan jumlahnya bisa diketik ulang. Begitu juga di lembar yang diunduh. Angka lainnya terlihat semua kakak setelah laporannya ditandatangani. | MDL | Tetap |
| LI-13 | Lembar Laporan Ibadah Anak dan lembar Persembahan Kasih dibuat otomatis dari laporannya. Lembar Persembahan Kasih berisi semua ibadah di satu tanggal. Pelayan tidak tanda tangan, jadi kedua lembar hanya memuat tanda tangan koordinator atau penggantinya. | MDL | Tetap |
| LI-14 | Laporan yang belum ditandatangani setelah absennya ditutup (AB-1) tetap menggantung dan diberi tanda di Hari Ini, Kegiatan, dan Rekap. Koordinator dan wakilnya hanya diingatkan soal ibadahnya sendiri, sedangkan Super Admin lain melihat semuanya. Ibadah yang batal dihapus dari Kegiatan oleh Super Admin, jadi laporannya tidak ditagih dan tidak ikut hitungan hadir. | MDL | Tetap |
| LI-15 | Kegiatan yang laporannya sudah ditandatangani tidak bisa dihapus dan tidak bisa diganti nama, tanggal, atau jamnya. | MDL | Tetap |
| LI-16 | Kalau laporannya belum dikirim saat absen ditutup, Pencatat Laporan di jadwal diingatkan. Kalau tidak ada yang dijadwalkan, yang diingatkan adalah koordinator, wakil koordinator, dan Penggerak. | MDL | Tetap |
| LI-17 | Koordinator dikabari begitu laporan dikirim. Kalau tidak ada koordinator yang punya akun, wakil koordinator dan Penggerak yang dikabari. Kalau besoknya pukul 18.00 belum ditandatangani, ketiganya diingatkan. Pengisi laporan dikabari kalau laporannya masih perlu penyesuaian. | MDL | Tetap |
| LI-18 | Menu Rekap di MDL ditambah: persembahan, hitungan manual dan selisihnya dengan absen, pengantar, ibadah raya, jumlah kakak yang melayani, pergantian pelayan, serta laporan yang belum dilengkapi atau belum ditandatangani. Angkanya diambil dari laporan yang sudah ditandatangani. Rupiah mengikuti LI-12. | MDL | Tetap |

Ketiga form memakai nama kelas yang berbeda. Form 07.30: Batita/Balita, Pratama, Madya. Form 09.30: Batita, Balita, Kelas 1 sampai 6. Form persembahan kasih: Batita 1-2, Balita 1-2, Pratama 1-3, Madya 1-3. Jadwal di aplikasi memakai nama yang berbeda lagi, misalnya Kelas Kecil dan Madya 3-4. LI-3 menyamakan semuanya ke jadwal.

## Pindah data dari aplikasi lama

Dipakai sekali, saat rilis. Semua data yang diubah, digabung, atau meragukan ditulis di laporan pemindahan.

| No. | Aturan | Cabang | Status |
|---|---|---|---|
| PD-1 | Aplikasi lama mencatat absen di data anak dan di kegiatannya. Kalau salah satunya hilang, absennya tetap dipindahkan. | Semua | Berubah |
| PD-2 | Absen anak yang sama di kegiatan yang sama menjadi satu, dengan waktu paling awal. | Semua | Berubah |
| PD-3 | Poin dipindahkan apa adanya, tidak dihitung ulang dari absen. Selisihnya dari absen hanya ada di laporan, tidak ditulis di riwayat poin. | Arcadia | Berubah |
| PD-4 | Kalau satu kolom berisi dua nomor HP, nomor pertama yang dipakai. Nomor kedua hanya ada di laporan. Nomor yang terlalu pendek atau panjang dipindahkan apa adanya. | Semua | Berubah |
| PD-5 | Kelas lama tidak dipindahkan. Untuk anak tanpa tanggal lahir, kelasnya ditulis di laporan. Akun lama juga tidak dipindahkan karena semua kakak masuk dengan Google. | Semua | Berubah |
| PD-6 | Tanggal daftar yang kosong diisi tanggal pertama kali hadir. | Semua | Berubah |
| PD-7 | Anak yang mungkin dobel tidak digabung otomatis, kecuali yang sudah diputuskan (PD-9). Kegiatan tanpa absen atau dengan jam yang tidak biasa tetap dipindahkan. Keduanya dibereskan petugas di aplikasi baru. | Semua | Berubah |
| PD-8 | Enam ibadah Reguler V yang tercatat 17.00 dipindahkan sebagai 16.30: 24 Mei (Pentakosta), 14 Juni, 21 Juni, 5 Juli, 12 Juli, dan 6 September 2026. | MDL | Berubah |
| PD-9 | Anak dobel yang sudah diputuskan ditulis di `gabung-anak.json` dan digabung saat dipindahkan. Absennya pindah semua, dan yang di kegiatan yang sama dihitung satu (PD-2). Isiannya dilengkapi sesuai yang disetujui per anak. Kartu lamanya hanya masuk riwayat (KR-9). Data yang kartunya sudah dicetak tidak bisa digabung ke data yang belum punya kartu. | Semua | Berubah |
| PD-10 | Penulisan nama, orang tua, alamat, dan sekolah yang sudah diperiksa ditulis di `rapikan-anak.json` dan dirapikan saat dipindahkan, setelah data dobel digabung (PD-9). Isian yang di ekspornya sudah berbeda dari yang diperiksa tidak ditimpa. Nomor HP, tanggal lahir, dan absen tidak disentuh. | Semua | Berubah |
| PD-11 | Satu isian orang tua dari aplikasi lama dibagi menjadi Papi, Mami, dan Lainnya menurut `orang-tua.json`, setelah dirapikan (PD-10). Yang tidak diketahui papi atau mami masuk Lainnya. Pemindahan berhenti kalau ada nama yang hilang karena pembagian ini. | Semua | Berubah |
| PD-12 | Anak yang sudah diputuskan tidak dipakai lagi ditulis di `hapus-anak.json` dan dihapus di langkah terakhir pemindahan. Anak yang ternyata pernah hadir, kartunya sudah dicetak, punya poin, atau namanya sudah berbeda dari yang diperiksa tetap dipindahkan dan masuk laporan. ID-nya tercatat supaya tidak dipakai anak lain (AN-7). | Semua | Berubah |
| PD-13 | Kegiatan yang sudah diputuskan kehadirannya tidak lengkap ditulis di `kehadiran-tidak-lengkap.json` dan ditandai saat dipindahkan (KG-11). Kalau nama, tanggal, atau jamnya sudah berbeda dari yang diperiksa, kegiatannya tidak ditandai dan masuk laporan. | MDL | Berubah |
| PD-14 | Pembina tidak ada di aplikasi lama, jadi nama, nama panggilan, tanggal lahir, pasukan, dan isian PB-8 ditulis di `pembina.json` dan dimasukkan saat dipindahkan. Pembina yang sudah ada di aplikasi baru hanya dilengkapi isiannya yang kosong. Pasukan yang tidak ada di format jadwal menghentikan pemindahan. | Semua | Berubah |
| PD-15 | Kegiatan yang sudah diputuskan digabung ke kegiatan lain di tanggal yang sama ditulis di `kegiatan-digabung.json` dan ditandai saat dipindahkan (KG-13). Kalau nama, tanggal, atau jamnya sudah berbeda dari yang diperiksa, kegiatannya tidak digabung dan masuk laporan. | MDL | Berubah |

Pemindahan berhenti tanpa menyimpan apa pun kalau ada dua kegiatan yang sama persis, periode yang tidak dikenal, database yang sudah berisi, atau database milik cabang lain.

## Masalah di aplikasi lama dan usulan penanganannya

Bagian ini perlu persetujuan karena perilakunya akan berbeda dari aplikasi lama.

| No. | Yang terjadi sekarang | Cabang | Usulan di aplikasi baru |
|---|---|---|---|
| X-1 | Dua HP bisa mencatat absen anak yang sama dua kali. | MDL | Ditolak database (AB-2). |
| X-2 | Membuat kegiatan dengan jenis, tanggal, dan jam yang sama menimpa kegiatan lama beserta daftar absennya. Nama "Lainnya" dengan tiga huruf awal yang sama juga saling menimpa. Ibadah Anak Pagi dan Sore tidak tertimpa, tetapi bisa tercatat dobel. | Semua | Ditolak dengan pesan (KG-10). Di data MDL ada 61 absen yang hilang dari daftar kegiatannya, kemungkinan besar karena ini. Semuanya bisa dipulihkan (PD-1). |
| X-3 | Waktu absen dan kunci periode hanya dijaga tampilan. | Semua | Dijaga database juga. |
| X-4 | Pilihan tahun ditulis tetap 2026. | MDL | Dihitung otomatis (PR-7). |
| X-5 | Absen dari scan di HP masuk ke periode `2026`, bukan `2025-26`. | Arcadia | Tidak terulang karena periode mengikuti kegiatan. Di ekspor 24 Desember 2026 tidak ada absen seperti ini. |
| X-6 | Jumlah kehadiran dihitung dengan tiga cara yang hasilnya bisa berbeda. | Semua | Satu cara: jumlah absen pada periode atau tahun kegiatan. |
| X-7 | Poin bisa hilang kalau dua petugas mengubahnya bersamaan. | Arcadia | Perubahan poin diproses satu per satu oleh database dan dicatat. |
| X-8 | Pembatalan absen terdiri dari beberapa langkah. Kalau terputus, datanya tidak cocok. | Semua | Satu transaksi. |
| X-9 | Pesan "berhasil dihapus" muncul tanpa mengecek hasilnya. | Semua | Pesan muncul setelah database menjawab. |
| X-10 | Mengubah profil bisa menghapus grup lama yang tidak ada di pilihan. | Semua | Nilai lama dipertahankan sampai petugas menggantinya. |
| X-11 | Badge "berakhir" di daftar kegiatan muncul di menit ke-90, padahal absen masih dibuka sampai menit ke-105. | Semua | Disamakan dengan AB-1. |
| X-12 | ID anak yang kebetulan sama menimpa anak lama. | Semua | ID dijamin unik. |
| X-13 | Menyaring grup atau bulan yang kosong membuat tombol filter tidak bisa dipakai lagi. | Arcadia | Filter selalu bisa diubah. |

## Letak aturan di kode lama

| Topik | File |
|---|---|
| Transaksi absen dan poin | [attendance_transaction_service.dart](../../absensi-bkr-web/lib/service/attendance_transaction_service.dart) |
| Data anak, poin, GEMAR | [kids_service.dart](../../absensi-bkr-web/lib/service/kids_service.dart), [kid_model.dart](../../absensi-bkr-web/lib/model/kid_model.dart) |
| Kegiatan, hapus, dan ubah nama | [services_service.dart](../../absensi-bkr-web/lib/service/services_service.dart) |
| Periode | [config_service.dart](../../absensi-bkr-web/lib/service/config_service.dart) |
| Waktu absen, Hadir, Tidak Hadir | [kegiatan_detail_submenu.dart](../../absensi-bkr-web/lib/submenu/kegiatan_detail_submenu.dart) |
| Kelengkapan data dan status kartu | [anak_detail_submenu.dart](../../absensi-bkr-web/lib/submenu/anak_detail_submenu.dart) |
| Desain dan QR kartu | [anak_qr_popup.dart](../../absensi-bkr-web/lib/popup/anak_qr_popup.dart) |
| Nama dan jam kegiatan | [kegiatan_tambah_data_submenu.dart](../../absensi-bkr-web/lib/submenu/kegiatan_tambah_data_submenu.dart) |
| Perbedaan cabang | [env_feature_config.dart](../../absensi-bkr-web/lib/helper/env_feature_config.dart) |
