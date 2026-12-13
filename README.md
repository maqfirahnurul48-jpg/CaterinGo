# CaterinGo

Aplikasi web pemesanan dan manajemen katering menggunakan Next.js, React, Tailwind CSS, dan Supabase.

## Isi folder

- `src/app/`: halaman utama, layout, dan CSS.
- `src/lib/`: koneksi Supabase, layanan data, dan format rupiah.
- `supabase/schema.sql`: tabel, fungsi, trigger, Row Level Security (RLS), dan data menu contoh.
- `.env.example`: contoh konfigurasi variabel lingkungan.
- `jsconfig.json`: alias import `@/` menuju folder `src/`.

## Persyaratan

- Node.js 18.17 atau lebih baru.
- Akun dan project Supabase.

## Menjalankan di komputer

1. Buka folder `CaterinGo` di Visual Studio Code.
2. Buka terminal pada folder proyek, lalu jalankan:

   ```bash
   npm install
   ```

3. Di Supabase, buka **SQL Editor**, pilih **New Query**, salin seluruh isi `supabase/schema.sql`, lalu jalankan.
4. Buka **Project Settings → API** di Supabase. Salin Project URL dan anon/public key.
5. Salin `.env.example` menjadi `.env.local` pada folder utama proyek. Isi nilainya:

   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://PROJECT-ID-ANDA.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=ANON_PUBLIC_KEY_ANDA
   ```

   Jangan masukkan `service_role` key ke aplikasi browser dan jangan unggah `.env.local` ke GitHub.

6. Jalankan aplikasi untuk pengujian lokal:

   ```bash
   npm run dev
   ```

7. Buka `http://localhost:3000`.

## Membuat akun admin pertama

1. Daftarkan akun melalui halaman CaterinGo.
2. Setelah akun dibuat, buka Supabase **SQL Editor** dan jalankan query berikut dengan email akun yang ingin dijadikan admin:

   ```sql
   UPDATE public.profiles AS p
   SET role = 'admin'
   FROM auth.users AS u
   WHERE p.id = u.id
     AND lower(u.email) = lower('email-admin-anda@example.com');
   ```

3. Keluar dari aplikasi, lalu masuk kembali agar peran admin dimuat ulang.

Jangan memberikan akses admin kepada akun yang tidak dipercaya.

## Build untuk pemeriksaan

```bash
npm run build
```

## Deploy agar bisa diakses online

Proyek ini adalah aplikasi Next.js, bukan PHP Native/XAMPP. Deploy ke layanan yang mendukung Next.js (misalnya Vercel), hubungkan repository Git, lalu masukkan `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_ANON_KEY` pada pengaturan Environment Variables layanan hosting. Setelah deploy, aplikasi dapat diakses melalui URL hosting tanpa menyalakan XAMPP atau menjalankan terminal VS Code di komputer.

## Catatan

- Jalankan `supabase/schema.sql` pada project Supabase yang benar sebelum mencoba login, katalog, pesanan, pembayaran, atau chat.
- Kebijakan RLS membatasi data pesanan dan pembayaran berdasarkan akun pelanggan atau admin.
- File ini menyusun kode yang disediakan dalam dokumen sumber. Lakukan pengujian alur daftar, login, pemesanan, pengelolaan menu, status pesanan, pembayaran, dan chat sebelum digunakan sungguhan.
