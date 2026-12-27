# Absensi BKR

Aplikasi absensi Banten Kids Revival untuk cabang Arcadia dan Modernland (MDL). Satu source code, dua hasil build.

- [Rencana per fase](docs/RENCANA.md)
- [Aturan bisnis](docs/ATURAN-BISNIS.md)

## Menjalankan

```sh
npm install
npm run dev:mdl       # http://localhost:5173
npm run dev:arcadia   # http://localhost:5174
```

Selama alamat Supabase belum diisi, server dev menjalankan file migrasi yang asli di Postgres kecil (PGlite) dan mengisinya dengan data karangan. Tombol Masuk dengan Google membuka halaman Akun contoh sebagai pengganti Google. Di sana ada empat akun: Kakak Pembina, Superadmin, akun baru untuk mencoba halaman sambutan, dan akun yang menunggu disetujui.

- Perubahan data hilang setiap server dev dinyalakan ulang.
- Jam database contoh mulai dari Minggu, 27 Desember 2026 pukul 09.20 dan kembali ke situ setiap 90 menit, jadi selalu ada absen yang sedang buka.
- Database, akun, dan data contoh tidak ikut ke hasil build. Build tanpa alamat database hanya menampilkan pesan "Database belum disambungkan".

### Memakai Supabase di Docker

Login, izin, dan fungsinya sama seperti di prod. Buka Docker Desktop dulu, lalu jalankan salah satu:

```sh
npm run docker:mdl
npm run docker:arcadia
```

Database lokal dikosongkan dan diisi ulang setiap kali perintah ini dijalankan, dan hanya memuat satu cabang. Setelah itu server dev menyala di alamat yang sama seperti di atas, dengan halaman Akun contoh yang sama. Tambahan yang tersedia:

- `npm run docker:mdl -- --besar` menambah data karangan seukuran cabang aslinya (MDL sekitar 1.400 anak).
- `npm run docker:mdl -- --isi-saja` mengisi database tanpa menyalakan server dev.
- `npm run docker:beban` meniru 20 HP yang mengabsen bersamaan selama 40 detik, termasuk jawaban yang hilang di jalan, lalu memeriksa tidak ada absen atau poin yang hilang dan dobel. Isi datanya dengan `--besar` dulu.

Notifikasi hanya bisa dicoba di `npm run dev:mdl`, karena pengirimnya tidak ikut dijalankan di sini. Matikan Supabase dengan `npx supabase stop`.

### Mencoba tutup periode

Periode tidak bisa ditutup selama masih ada absen yang dibuka, dan data contoh selalu punya satu. Ubah dulu jam mulai Ibadah Anak Pagi hari ini menjadi 07.00, lalu buka Menu, Tutup Periode sebagai superadmin.

### Mencoba kamera

Browser hanya mengizinkan kamera di `localhost` atau alamat https.

- **Laptop:** buka http://localhost:5173 dan pakai webcam. Kartu asli terbaca, tetapi hasilnya "Kartu ini tidak terdaftar" karena ID-nya tidak ada di data contoh.
- **Android:** sambungkan HP ke laptop dengan kabel USB, buka `chrome://inspect` di laptop, lalu teruskan port 5173 lewat Port forwarding. Setelah itu buka http://localhost:5173 di HP.
- **iPhone:** butuh alamat https, jadi baru bisa dicoba setelah aplikasi dipasang di hosting.

Server dev juga punya tombol "Coba tanpa kamera" di bawah gambar kamera.

## Menyambungkan ke Supabase

Alamat database prod setiap cabang ada di `src/config/branch.ts`. Salin `.env.example` menjadi `.env.mdl.local` dan `.env.arcadia.local`, lalu isi kunci publishable project-nya. Kunci itu dipakai `npm run build:mdl` dan `npm run build:arcadia`. Build berhenti kalau yang diisi kunci rahasia.

Server dev tidak pernah tersambung ke prod, walaupun kuncinya sudah diisi.

Database baru disiapkan dengan menjalankan semua file di `supabase/migrations`, lalu satu perintah sesuai cabangnya:

```sql
-- Isian terakhir: email Google superadmin pertama.
select private.setup_branch('mdl', null, 'superadmin@contoh.test');
select private.setup_branch('arcadia', '2025-26', 'superadmin@contoh.test'); -- 2025-26: periode yang sedang aktif
```

Pemilik email itu langsung menjadi superadmin setelah masuk dan mengisi data dirinya. Akun berikutnya disetujui dari menu Akun dan Peran.

### Menyalakan login Google

1. Di Google Cloud Console, isi OAuth consent screen (jenis External, lalu Publish) dan buat OAuth client ID jenis Web application.
2. Isi Authorized redirect URIs dengan `https://<ref-project>.supabase.co/auth/v1/callback`, satu baris untuk setiap cabang. Untuk Supabase lokal, tambahkan `http://127.0.0.1:54321/auth/v1/callback`.
3. Di dashboard Supabase, buka Authentication, Providers. Nyalakan Google dengan client ID dan secret tadi, lalu matikan Email.
4. Di Authentication, URL Configuration, isi Site URL dengan alamat aplikasi dan Redirect URLs dengan `https://<domain>/**`.

Client secret hanya diisi di dashboard Supabase, atau di `supabase/.env` untuk Supabase lokal. Jangan ditaruh di `.env.mdl.local`, karena isi file itu ikut ke aplikasi.

### Menyalakan notifikasi (MDL)

Arcadia tidak memakai langkah ini.

1. Jalankan `npm run kunci-notifikasi`. Taruh `VITE_VAPID_PUBLIC_KEY` di `.env.mdl.local` dan di pengaturan build hosting.
2. Di dashboard Supabase, buka Edge Functions, Secrets, lalu isi `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, dan `VAPID_SUBJECT` (`mailto:` diikuti email pengurus). Kunci privat hanya disimpan di sana.
3. Pasang pengirimnya:

   ```sh
   npx supabase functions deploy kirim-notifikasi --project-ref <ref-project> --no-verify-jwt
   ```

   Database memanggil fungsi ini tanpa token. Fungsinya tidak menerima masukan dan hanya mengirim yang sudah waktunya.
4. Jalankan di SQL Editor. Perintah ini memasang `pg_net` dan `pg_cron`, lalu memeriksa pengingat setiap menit. Aman diulang.

   ```sql
   select private.setup_push('https://<ref-project>.supabase.co/functions/v1/kirim-notifikasi');
   ```

5. Buka Pengaturan di aplikasi, nyalakan notifikasi, lalu tekan Kirim contoh.

Mengganti kunci membuat semua kakak perlu menyalakan ulang notifikasinya. Server dev membuat kunci sementara sendiri, jadi notifikasi bisa langsung dicoba di laptop.

## Memindahkan data lama

Sumbernya ekspor Firestore dengan susunan `Arcadia/*.json` dan `Modernland/*.json`. Isinya data pribadi anak, jadi simpan foldernya di luar repo dan hapus setelah selesai. Contoh di bawah memakai `C:/data-collection`.

Latihan di database sementara:

```sh
node supabase/import/run.ts --cabang mdl --data C:/data-collection
```

Laporannya ditulis ke folder ekspor sebagai `laporan-pindah-mdl.xlsx`. Kolom "berbeda" harus 0, kecuali di MDL: 5 nomor HP yang kolomnya berisi dua nomor (PD-4) dan 6 kegiatan yang jamnya dibetulkan (PD-8).

Untuk Supabase, tulis `DATABASE_URL` di `.env.pindah-mdl.local`. File itu tidak ikut Git. Alamat prod harus memakai `sslmode=verify-full` dan `sslrootcert` berisi path sertifikat yang diunduh dari dashboard Supabase.

```sh
node --env-file=.env.pindah-mdl.local supabase/import/run.ts --cabang mdl --data C:/data-collection --database --superadmin <email>
```

Perintah itu membatalkan semua perubahannya di akhir. Tambahkan `--simpan` untuk menyimpan sungguhan. Hasil pencocokan tampil dulu, lalu nama cabang harus diketik sebelum datanya disimpan. Database yang sudah berisi anak atau kegiatan ditolak.

### Melihat data asli di server dev

Tulis `DATA_ASLI=C:/data-collection` di `.env.local`, lalu nyalakan ulang server dev. Data asli menggantikan data karangan, jamnya memakai jam sungguhan, dan perubahannya hilang saat server dimatikan. Hapus baris itu untuk kembali ke data contoh.

## Memeriksa

```sh
npm run typecheck
npm test              # setiap tes jalan untuk Arcadia dan MDL, termasuk tes database
npm run test:postgres # tes yang sama di Postgres milik Supabase, butuh Docker
npm run build:mdl     # hasil di dist/mdl
npm run build:arcadia # hasil di dist/arcadia
```

Kecepatan setiap fungsi baca diukur dengan `node scripts/measure-database.ts mdl 4` di database kosong yang ditunjuk `DATABASE_URL`. Angka 4 berarti data karangan sebanyak empat tahun.

## Susunan folder

| Folder | Isi |
|---|---|
| `supabase/migrations` | Tabel, aturan bisnis, dan aturan akses di database |
| `supabase/tests` | Tes database, tidak butuh Docker |
| `supabase/local` | Database, akun, dan data contoh untuk tes dan server dev |
| `supabase/import` | Pemindahan data dari aplikasi lama dan laporannya |
| `supabase/functions` | Pengirim notifikasi |
| `scripts` | Menjalankan di Docker, uji beban, pengukuran, dan alat bantu lain |
| `src/auth` | Login, halaman sambutan, dan peran |
| `src/config` | Perbedaan fitur kedua cabang |
| `src/domain` | Aturan bisnis, tanpa tampilan. Tesnya memakai nomor dari ATURAN-BISNIS.md |
| `src/text` | Semua teks antarmuka |
| `src/screens` | Layar |
| `src/components` | Tombol, kartu, formulir, navigasi, ilustrasi |
| `src/report` | Isi laporan, PDF, Excel, gambar jadwal, dan kartu anak |
| `src/assets` | Latar dan font kartu anak. Latarnya dibuat dengan `node scripts/make-card.mjs <badge.png>`, badge-nya ada di aplikasi lama |
| `src/data` | Semua panggilan ke database dan data yang disimpan di HP |
| `src/lib` | Suara, getar, tema, dan langganan notifikasi di HP |
| `src/tests` | Tes layar di atas database contoh |
