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
| Follow Up | Tidak ada | Ada |
| Nama kegiatan | Ibadah Anak Pagi, Ibadah Anak Sore, Menara Doa, Lainnya | Ibadah Reguler I sampai VI, English Service II dan III, Menara Doa, Lainnya |
| Jam otomatis per kegiatan | Tidak ada | Ada |
| Jadwal pelayanan pembina | Tidak ada | Ada (fitur baru) |
| Penggembalaan | Tidak ada | Ada (fitur baru) |
| Notifikasi ke HP kakak | Tidak ada, karena isinya jadwal pelayanan | Ada (fitur baru) |
| Database dan domain | Sendiri | Sendiri |

## Akun

| No. | Aturan | Cabang | Status |
|---|---|---|---|
| AK-1 | Setiap kakak masuk dengan akun Google-nya sendiri. Perannya salah satu dari dua: Kakak Pembina (bawaan) atau Superadmin. | Semua | Berubah |
| AK-2 | Tidak ada pilihan cabang. Cabang ditentukan domain yang dibuka. | Semua | Berubah |
| AK-3 | Kakak Pembina boleh mengabsen dan membatalkan absen, melihat semua data, serta menambah dan mengubah anak dan kegiatan. Di MDL, juga mencetak kartu dan mencatat laporan kartu hilang atau rusak. | Semua | Berubah |
| AK-4 | Kakak Pembina boleh mengubah poin manual dan GEMAR. | Arcadia | Tetap |
| AK-5 | Hanya superadmin yang boleh menghapus anak dan kegiatan. | Semua | Berubah |
| AK-6 | Hanya superadmin yang boleh menutup periode. | Arcadia | Berubah |
| AK-7 | Hanya superadmin yang boleh mengelola data pembina. Di MDL, termasuk menyusun jadwal pelayanan. | Semua | Berubah |
| AK-8 | Masuk hanya lewat Google. Tidak ada kata sandi di aplikasi ini. | Semua | Berubah |
| AK-9 | Kakak yang baru pertama kali masuk mengisi nama lengkap, nama panggilan, tanggal lahir, dan alamat, lalu menunggu disetujui superadmin. Selama menunggu, data dirinya masih bisa diperbaiki dan tidak ada data gereja yang terbuka. | Semua | Berubah |
| AK-10 | Superadmin mengatur peran akun lain dan boleh menambah superadmin. | Semua | Berubah |
| AK-11 | Superadmin bisa menolak pendaftaran, menonaktifkan akun, dan membukanya lagi. Akun yang dibuka lagi mulai dari Kakak Pembina. Riwayat yang mencatat namanya tetap ada. | Semua | Berubah |
| AK-12 | Superadmin pertama ditentukan dari email Google yang diisi saat database cabang disiapkan. Akun itu langsung aktif tanpa menunggu persetujuan. | Semua | Berubah |
| AK-13 | Alamat dan email kakak hanya bisa dilihat superadmin. | Semua | Berubah |
| AK-14 | Superadmin tidak bisa mengubah peran atau menonaktifkan akunnya sendiri, supaya selalu ada minimal satu superadmin. | Semua | Berubah |

Aplikasi lama punya batas sesi 12 jam di kode, tetapi batas itu tidak pernah berlaku untuk petugas yang sudah masuk.

## Anak

| No. | Aturan | Cabang | Status |
|---|---|---|---|
| AN-1 | Data anak: nama, tanggal lahir, alamat, nomor HP, nama orang tua, sekolah. | Semua | Berubah |
| AN-2 | Anak juga punya grup: Champion, Joyful, Love, atau Warrior. | Arcadia | Tetap |
| AN-3 | Hanya nama yang wajib. Kolom lain boleh kosong. | Semua | Tetap |
| AN-4 | Tidak ada kelas. Tampilan, filter, dan laporan memakai umur, yang dihitung dari tanggal lahir pada tanggal hari itu. Anak tanpa tanggal lahir tampil sebagai "Umur belum diisi". | Semua | Berubah |
| AN-5 | Tanggal lahir antara 1 Januari 2000 dan hari ini. | Semua | Tetap |
| AN-6 | Nomor HP hanya angka. | Semua | Tetap |
| AN-7 | ID anak berbentuk empat huruf dan empat angka, misalnya `ABCD-1234`. ID tidak bisa diubah. | Semua | Tetap |
| AN-8 | Nama yang sama boleh didaftarkan. Aplikasi baru memberi peringatan kalau nama mirip sudah ada. | Semua | Berubah |
| AN-9 | Menghapus anak ikut menghapus poin dan seluruh riwayat absennya, termasuk di periode yang sudah ditutup. | Semua | Tetap |
| AN-10 | Pencarian mencocokkan sebagian nama atau ID tanpa membedakan huruf besar dan kecil. | Semua | Tetap |
| AN-11 | Daftar anak bisa diurutkan menurut nama, ID, umur, tanggal daftar, jumlah hadir, persen hadir, dan kehadiran terakhir, serta disaring menurut data anak dan kehadirannya. | Semua | Berubah |
| AN-12 | Daftar anak juga bisa diurutkan menurut poin, serta disaring menurut grup, poin, dan GEMAR. | Arcadia | Berubah |
| AN-13 | Mengganti periode atau tahun mengubah angka kehadiran dan poin. Anak yang tampil tetap sama. | Semua | Tetap |
| AN-14 | Kelengkapan data: "Lengkap" kalau semua kolom terisi, "Cukup Lengkap" kalau hanya sekolah yang kosong, selain itu "Tidak Lengkap". Isian `-` dianggap kosong. Kelas tidak lagi dihitung. | MDL | Berubah |
| AN-15 | Tidak ada tamu. Semua anak yang terdaftar diperlakukan sama, termasuk anak yang sesekali datang dari cabang lain. | Semua | Tetap |
| AN-16 | Filter data yang belum diisi hanya tahu kolom mana yang kosong. Nomor HP dan alamat tidak ikut terkirim ke daftar anak. | Semua | Berubah |
| AN-17 | Isian nama di semua form otomatis menjadi Capital Case: nama anak, orang tua, pembina, dan akun, juga nama sekolah, kegiatan, ibadah, tugas, pasukan, dan hari khusus. Di nama sekolah, kegiatan, dan sejenisnya, kata kecil seperti "dan" dan "untuk" tetap kecil, dan singkatan umum seperti SD atau BPK tetap besar. Kalau kakak mengembalikan tulisannya, tulisan itu yang disimpan. Nama yang sudah tersimpan tidak berubah selama isiannya tidak diubah, dan nama dari Firestore dipindahkan apa adanya. | Semua | Berubah |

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

## Absen

| No. | Aturan | Cabang | Status |
|---|---|---|---|
| AB-1 | Absen dibuka 30 menit sebelum kegiatan mulai dan ditutup 1 jam 45 menit setelahnya. | Semua | Tetap |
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

## Hari Ini

| No. | Aturan | Cabang | Status |
|---|---|---|---|
| HI-1 | Menampilkan kegiatan pada tanggal hari ini, urut dari jam paling awal. | Semua | Tetap |
| HI-2 | Kegiatan dibagi menjadi sedang berlangsung, akan datang, dan sudah berakhir. Batasnya sama dengan AB-1. | Semua | Tetap |
| HI-3 | Hanya menampilkan kegiatan dari periode aktif. | Arcadia | Tetap |
| HI-4 | "Hari ini" memakai waktu Jakarta, bukan jam HP. | Semua | Berubah |
| HI-5 | Hari Ini menampilkan tugas pelayanan terdekat kakak yang sedang masuk. Semua tugasnya ditulis beserta penjelasannya, jam ibadah, jam doa persiapan, dan dress code. Ibadah yang absennya sudah ditutup dilewati. | MDL | Berubah |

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
| PO-10 | Setiap perubahan poin di luar absen biasa dicatat: peran, waktu, jumlah, dan sebabnya. Kakak Pembina dan superadmin bisa membacanya di profil anak, lengkap dengan nama panggilan yang mengubah. | Berubah |
| PO-11 | Peringkat diurutkan dari total poin tertinggi. Poin yang sama mendapat peringkat yang sama, lalu peringkat berikutnya dilewati. Anak tanpa poin tidak diberi peringkat. | Berubah |

## Kartu, Follow Up, dan laporan

| No. | Aturan | Cabang | Status |
|---|---|---|---|
| KR-1 | Kartu punya dua status: sudah atau belum dicetak, dan sudah atau belum diambil. | MDL | Tetap |
| KR-2 | Status pengambilan hanya bisa diubah kalau kartu sudah dicetak. | MDL | Tetap |
| KR-3 | Kartu dicetak per batch dengan nomor berurutan, satu batch dalam satu waktu. Batch berikutnya baru bisa dicetak setelah batch sebelumnya selesai. | MDL | Berubah |
| KR-4 | Kartu yang hilang, rusak, atau salah nama bisa dilaporkan dari profil anak, lalu masuk batch berikutnya. | MDL | Berubah |
| KR-5 | Anak yang belum punya kartu masuk batch berikutnya secara otomatis kalau hadir minimal 4 kali dalam 2 bulan terakhir. Begitu cetak dimulai, isi batch dikunci. Anak yang memenuhi syarat sesudahnya masuk batch berikutnya. | MDL | Berubah |
| KR-6 | Selama masa tunggu cetak, status anak belum berubah. Setelah batch ditandai selesai dicetak, semua anak di dalamnya otomatis tercatat sudah dicetak dan belum diambil. Kartu yang gagal bisa dikeluarkan dulu dari batch, dan batch bisa dibatalkan. Kalau masih memenuhi KR-5 atau sudah dilaporkan, anaknya kembali ke daftar tunggu. | MDL | Berubah |
| KR-7 | Cetak ulang karena hilang atau rusak dikenai biaya Rp20.000. Laporannya berisi sebab (hilang atau rusak), tanggal bayar, dan cara bayar (cash atau transfer). Setelah kartu barunya dicetak, statusnya kembali menjadi belum diambil. | MDL | Berubah |
| KR-8 | Ukuran kartu 75 x 110 mm dengan desain badge yang sekarang. Nama yang panjang dikecilkan dan dibagi sampai tiga baris, tidak dipotong. Huruf beraksen dicetak tanpa aksen karena font kartunya tidak punya huruf itu. | MDL | Berubah |
| KR-9 | Setiap anak punya riwayat kartu: kapan dicetak dan di batch berapa, diambil, dilaporkan hilang, rusak, atau salah nama beserta pembayarannya, dan dicetak ulang. Catatannya tidak bisa diubah, dan ikut pindah saat data dobel digabung. | MDL | Berubah |
| KR-10 | Hitungan 4 kali di KR-5 memakai jumlah hari. Dua kegiatan di hari yang sama dihitung sekali, sama seperti LP-4. | MDL | Berubah |
| KR-11 | Laporan hilang atau rusak hanya bisa dikirim kalau biayanya sudah dibayar. Laporan yang keliru bisa dibatalkan sebelum kartunya mulai dicetak, dan catatan pembayarannya tetap ada di riwayat. | MDL | Berubah |
| KR-12 | Kartu yang salah nama dicetak ulang gratis, jadi laporannya tanpa tanggal dan cara bayar. Kartu barunya memakai nama di data anak saat dicetak. | MDL | Berubah |
| KR-13 | Uang cetak ulang direkap per batch, dipisah cash dan transfer. Pembayaran masuk ke batch tempat kartu barunya dicetak, dan yang belum dicetak masuk ke batch berikutnya. Pembayaran yang laporannya dibatalkan tetap terlihat di bagian Tidak Masuk Batch, tetapi tidak dihitung. Uang yang sudah diterima tetap dihitung walaupun data anaknya dihapus. Semua kakak yang bisa membuka Kartu Anak bisa melihatnya. | MDL | Berubah |
| FU-1 | Follow Up mencakup anak yang belum pernah hadir, anak yang pernah hadir tetapi kehadirannya di bawah 50%, dan kartu yang belum diambil. | MDL | Tetap |
| FU-2 | Daftar kehadiran rendah disebut dengan persentasenya, "Hadir di bawah 50%", dan setiap anak ditulis persen hadirnya dengan satu angka di belakang koma. Kehadiran tepat 50% tidak masuk. Anak yang pertama kali hadir hari ini langsung keluar dari daftar "belum pernah hadir". | MDL | Berubah |
| FU-3 | Follow Up dihitung per tahun. Anak yang tahun ini belum hadir masuk "belum pernah hadir" walaupun tahun lalu pernah hadir, dan tanggal hadir terakhirnya ditulis. | MDL | Berubah |
| FU-4 | Nomor HP dibuka di WhatsApp tanpa pesan yang diisi otomatis, jadi nama anak tidak ikut terkirim. Nomor yang kosong atau salah diarahkan ke isian data anak. | MDL | Berubah |
| LP-1 | Laporan mencakup demografi anak, statistik ibadah, dan kartu absensi, serta bisa diunduh sebagai PDF. | Semua | Tetap |
| LP-2 | Satu tanggal dihitung setelah absen semua kegiatan di tanggal itu ditutup. Berlaku juga untuk Follow Up. | Semua | Berubah |
| LP-3 | Persen hadir seorang anak adalah jumlah hari ia hadir dibagi jumlah hari kegiatan sejak ia terdaftar. Hari sebelum terdaftar hanya dihitung kalau ia hadir. | Semua | Berubah |
| LP-4 | Anak yang hadir di dua kegiatan dihitung sekali per hari dan sekali per minggu. Minggu dimulai hari Senin. Jumlah per kegiatan tetap menghitung setiap absen. | Semua | Berubah |
| LP-5 | PDF hanya berisi jumlah. Excel juga berisi nama dan kehadiran setiap anak, tanpa alamat, nomor HP, dan nama orang tua. | Semua | Berubah |
| LP-6 | Laporan bisa dibatasi dengan rentang tanggal dan nama kegiatan sekaligus. Unduhan mengikuti pilihan yang sedang tampil. | Semua | Berubah |

Rumus FU-1 dan LP-1 di aplikasi lama ada di Google Sheets, tidak di kode. Rumus baru di LP-2 sampai LP-4 dan FU-2 sampai FU-3 disetujui 24 Desember 2026, tetapi angkanya belum dicocokkan dengan Sheets itu. Batch dan cetak ulang (KR-3, KR-4) di aplikasi lama juga hanya tercatat di sana, dan status cetaknya diubah lewat script `tools/bulk-kids`.

ID anak tidak berubah saat kartunya dicetak ulang, karena itu kartu lama yang hilang tetap terbaca kalau ditemukan orang lain. Ukuran di KR-8 diambil dari file desain badge, belum dari kartu yang beredar.

## Pembina

Fitur baru. Tidak ada padanannya di aplikasi lama.

| No. | Aturan | Cabang | Status |
|---|---|---|---|
| PB-1 | Data pembina berisi nama, nomor HP, tanggal lahir, dan status aktif. Di MDL ditambah pasukan dan tugas yang bisa diisi, karena dipakai untuk menyusun jadwal. Kakak Pembina bisa melihatnya, hanya superadmin yang mengubah (AK-7). | Semua | Berubah |
| PB-2 | Dua pembina tidak boleh memakai nama yang sama persis, karena di jadwal hanya nama yang terlihat. | Semua | Berubah |
| PB-3 | Pembina yang tidak aktif tidak bisa ditambahkan ke jadwal. Jadwal yang sudah mencatat namanya tidak berubah. | Semua | Berubah |
| PB-4 | Pembina yang pernah dijadwalkan tidak bisa dihapus, hanya dimatikan status aktifnya. | MDL | Berubah |
| PB-5 | Pembina aktif yang berulang tahun di bulan berjalan tampil di atas daftar. | Semua | Berubah |
| PB-6 | Saat menyetujui akun, superadmin menghubungkannya ke data pembina yang sudah ada atau membuat yang baru. Satu data pembina hanya untuk satu akun. Tanggal lahir dari pendaftaran mengisi data pembina yang masih kosong. | Semua | Berubah |

## Penggembalaan (MDL)

Fitur baru, diminta 24 Desember 2026. Arcadia tidak memakainya.

| No. | Aturan | Cabang | Status |
|---|---|---|---|
| GB-1 | Satu anak digembalakan satu kakak. Memilih anak yang sudah punya gembala berarti memindahkannya. Jumlah anak setiap kakak boleh berbeda. | MDL | Berubah |
| GB-2 | Hanya superadmin yang membagi anak, dari menu Penggembalaan atau dari profil anak. Setiap perubahan tercatat (GB-8). | MDL | Berubah |
| GB-3 | Setiap kakak, termasuk superadmin, punya menu Penggembalaan berisi anaknya sendiri. Pembagian semua kakak hanya bisa dilihat superadmin. | MDL | Berubah |
| GB-4 | Superadmin melihat angka setiap kakak: jumlah anak, rata-rata umur, rata-rata jam ibadah, ibadah yang paling sering dihadiri, rata-rata berapa kali ikut ibadah dalam sehari, dan persen kehadiran. | MDL | Berubah |
| GB-5 | Penggembalaan tidak mengikuti periode atau tahun. Semua ibadah sejak anak terdaftar ikut dihitung, dengan hitungan hari seperti laporan (LP-2 sampai LP-4). Rata-rata jam ibadah adalah rata-rata jam mulai semua ibadah yang dihadiri anak-anaknya. Rata-rata umur memakai umur dalam tahun penuh, tanpa anak yang tanggal lahirnya kosong. Rata-rata ikut ibadah dalam sehari adalah jumlah absen dibagi jumlah hari hadir. | MDL | Berubah |
| GB-6 | Kakak yang tidak aktif tetap bisa diberi anak. Pembina yang masih menggembalakan tidak bisa dihapus. | MDL | Berubah |
| GB-7 | Saat data dobel digabung, gembala data yang dipakai tidak berubah. Kalau belum punya, ikut gembala data yang dihapus. | MDL | Berubah |
| GB-8 | Setiap anak yang mulai digembalakan, pindah, atau dilepas tercatat beserta waktu dan akun yang mengubah, termasuk karena data dobel digabung atau data anaknya dihapus. Riwayatnya hanya bisa dilihat superadmin. | MDL | Berubah |

Rata-rata jam bisa jatuh di antara dua ibadah. Kalau separuh hadir jam 07.30 dan separuh jam 11.30, rata-ratanya 09.30. Karena itu ibadah yang paling sering dihadiri tampil di sebelahnya.

Anak dibagi ke data pembina, jadi kakak yang belum punya akun sudah bisa diberi anak. Daftarnya muncul setelah akunnya dihubungkan (PB-6).

## Jadwal pelayanan (MDL)

Bentuknya mengikuti spreadsheet jadwal bulanan yang dipakai sekarang.

| No. | Aturan | Cabang | Status |
|---|---|---|---|
| JD-1 | Jadwal disusun per hari Minggu. Setiap ibadah punya jam, pasukan, dan daftar tugas. Format awalnya delapan ibadah dan 134 tugas dari lembar Januari 2027. Jadwal ini berdiri sendiri: mengubahnya tidak memengaruhi kegiatan dan absen anak. | MDL | Berubah |
| JD-2 | Satu tugas bisa diisi beberapa orang, termasuk nama di luar daftar pembina, misalnya anak yang ikut melayani. | MDL | Berubah |
| JD-3 | Pembina yang dijadwalkan di dua ibadah yang jam mulainya berselisih kurang dari 90 menit diberi peringatan. Jadwalnya tetap bisa disimpan. Beberapa tugas di ibadah yang sama tidak diberi peringatan. | MDL | Berubah |
| JD-4 | Saat memilih nama, urutannya: yang bisa mengisi tugas itu, yang tidak izin atau bertabrakan, yang satu pasukan, lalu yang paling jarang melayani bulan itu. Melayani dihitung sekali per ibadah. | MDL | Berubah |
| JD-5 | Menyalin jadwal hanya mengisi tugas yang masih kosong. Pembina yang izin atau tidak aktif dilewati. | MDL | Berubah |
| JD-6 | Hari khusus seperti Natal punya jadwal sendiri yang menggantikan jadwal biasa di tanggal itu. Isinya mulai dari salinan format mingguan, dan nama yang sudah diisi ikut pindah. | MDL | Berubah |
| JD-7 | Setiap tanggal punya dress code, catatan, dan daftar izin. Izin berlaku sehari penuh. Di spreadsheet, izin ditulis per ibadah. | MDL | Berubah |
| JD-8 | Menghapus tugas atau ibadah dari format ikut menghapus jadwalnya mulai hari ini. Jadwal yang sudah lewat tetap tersimpan. | MDL | Berubah |
| JD-9 | Jadwal yang dibagikan hanya berisi nama, tanpa nomor HP. | MDL | Berubah |
| JD-10 | Setiap kakak, termasuk superadmin, punya Jadwal Saya: tugasnya sendiri mulai hari ini, dengan jam ibadah, dress code, catatan, dan izinnya. | MDL | Berubah |
| JD-11 | Jadwal diterbitkan superadmin per bulan. Sebelum terbit, hanya superadmin yang bisa melihatnya. Bulan yang masih kosong atau sudah lewat tidak bisa diterbitkan. Perubahan setelah terbit langsung terlihat semua kakak. | MDL | Berubah |

Nama kelas seperti Batita, Pratama, dan Madya hanya dipakai sebagai nama tugas mengajar. Data anak tetap tanpa kelas.

## Notifikasi (MDL)

Fitur baru, diminta 24 Desember 2026. Doa persiapan mulai 30 menit sebelum ibadah.

| No. | Aturan | Cabang | Status |
|---|---|---|---|
| NT-1 | Waktu jadwal terbit, semua kakak yang punya tugas di bulan itu dikabari. Kalau jadwal berubah setelah terbit, superadmin menekan Kabari, dan yang dikabari hanya kakak yang tugasnya berubah atau dicabut. | MDL | Berubah |
| NT-2 | Sehari sebelum bertugas, kakak menerima satu notifikasi berisi semua tugasnya besok: ibadah, jam, dan nama tugasnya. Dikirim mulai pukul 18.00 WIB. | MDL | Berubah |
| NT-3 | Lima menit sebelum doa persiapan, kakak diingatkan untuk ibadah itu. Ibadah 09.30 diingatkan pukul 08.55. Kakak yang melayani di dua ibadah diingatkan dua kali. | MDL | Berubah |
| NT-4 | Kakak yang izin di tanggal itu tidak diingatkan. Begitu juga kalau jadwalnya belum terbit atau akunnya tidak aktif. Satu pengingat hanya dikirim sekali. | MDL | Berubah |
| NT-5 | Setiap kakak menyalakan notifikasi di HP-nya sendiri dan bisa mematikan jenis yang tidak ia perlukan. | MDL | Berubah |
| NT-6 | Satu HP hanya menerima notifikasi untuk akun yang terakhir masuk di sana. Keluar dari akun menghentikan notifikasinya. | MDL | Berubah |
| NT-7 | Notifikasi yang gagal terkirim dicoba lagi setelah 2 menit, paling banyak 5 kali. Pengingat doa persiapan tidak dikirim lagi setelah lewat 5 menit dari jam doanya. | MDL | Berubah |

Kakak yang belum menyalakan notifikasi atau belum punya akun disebut namanya di layar Terbitkan, supaya bisa dikabari lewat WhatsApp.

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
| PD-7 | Anak yang mungkin dobel tidak digabung otomatis. Kegiatan tanpa absen atau dengan jam yang tidak biasa tetap dipindahkan. Keduanya dibereskan petugas di aplikasi baru. | Semua | Berubah |
| PD-8 | Enam ibadah Reguler V yang tercatat 17.00 dipindahkan sebagai 16.30: 24 Mei (Pentakosta), 14 Juni, 21 Juni, 5 Juli, 12 Juli, dan 6 September 2026. | MDL | Berubah |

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
