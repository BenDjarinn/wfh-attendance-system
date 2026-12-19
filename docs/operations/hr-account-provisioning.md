# Pembuatan akun HR oleh administrator (CLI opsional)

Keputusan terbaru 17 Desember 2026: pengguna memilih registrasi HRD lewat web untuk menyederhanakan demo take-home. Halaman **Daftar akun HRD** dan `POST /hr/register` kini tersedia secara publik tanpa verifikasi jabatan/email; asumsi dan alurnya ada di [README](../../README.md#menjalankan-proyek). Ini menggantikan keputusan sebelumnya yang membatasi pembuatan HR pada administrator. CLI di bawah tetap tersedia sebagai opsi operator host. Role `HR_ADMIN` tetap mengelola karyawan dan hanya membaca absensi.

## Alur operasional

1. Administrator memastikan penerima memang berhak memperoleh akses HR dan memilih email yang belum pernah terdaftar. Akun lama, termasuk yang nonaktif, tidak digunakan kembali oleh CLI ini.
2. Gunakan terminal pada host deployment yang dipercaya, dengan `HR_DATABASE_URL` untuk database tujuan. Pastikan target database benar sebelum menjalankan perintah; CLI lokal tidak menggantikan kontrol akses host/database.
3. Pastikan build backend sudah memuat entry CLI dan Prisma Client tersedia. CLI memakai provider database NestJS yang sama tanpa memulai HTTP server atau membutuhkan JWT secret.
4. Dari root proyek, jalankan pemeriksaan tanpa penulisan:

   ```powershell
   npm.cmd --prefix backend run hr:create -- --email hr.baru@example.test --dry-run
   ```

5. Jika tersedia, jalankan pembuatan eksplisit:

   ```powershell
   npm.cmd --prefix backend run hr:create -- --email hr.baru@example.test
   ```

6. Ketik password 12–128 karakter dua kali. Gunakan password unik dan jangan menaruhnya pada command line, file konfigurasi, log, atau chat. CLI menyembunyikan input dan mematikan history readline. Konfirmasi tidak cocok, Ctrl+C, atau EOF membatalkan; input melalui pipe/non-TTY ditolak. Password tidak di-trim diam-diam.
7. Setelah berhasil, CLI hanya menampilkan ID akun baru. Serahkan kredensial kepada penerima melalui kanal privat yang disepakati. Penerima masuk melalui aplikasi HR; CLI ini tidak membuat sesi/token login. Belum ada fitur reset atau kewajiban ganti password pada login pertama; jangan menjanjikan fitur tersebut.

`--dry-run` tidak memesan email: bila operator lain membuat akun dengan email yang sama sebelum submit, operasi create ditolak oleh unique constraint. Kegagalan koneksi sesudah submit dapat membuat hasil belum pasti; periksa ketersediaan email sebelum mencoba lagi. Tidak ada fallback yang memperbarui akun lama.

## Perilaku terhadap akun lama

- Email dinormalisasi `trim().toLowerCase()` dan divalidasi sesuai format email, maksimal 150 karakter.
- Semua email terdaftar menghasilkan exit code 1, baik role HR maupun karyawan dan baik aktif maupun nonaktif.
- CLI hanya menjalankan pembacaan dan `user.create` dengan role tetap `HR_ADMIN`. Tidak ada `update`, `upsert`, delete, perubahan role, reset password, atau reaktivasi.
- Database menyimpan hash scrypt dengan salt acak melalui helper password proyek yang sudah dipakai oleh login/karyawan.
- Jalur seed `HR_ADMIN_EMAIL`/`HR_ADMIN_PASSWORD` saat startup dihapus. Deployment lama tetap memakai akun yang sudah tersimpan; dua variabel lama itu tidak lagi membuat atau memperbarui akun. File `.env` lokal pengguna tidak diedit oleh implementasi ini.
- Compose dan `.env.example` tidak lagi meminta password HR saat service mulai. Administrator tetap harus menjalankan provisioning setelah deployment baru dan migrasi siap. Docker/Compose belum dieksekusi pada langkah ini.

## Batas akses dan lifecycle

CLI berada di `backend/apps/hr-service/src/cli/` dan menggunakan modul provisioning khusus. Modul CLI tidak diimpor oleh modul HTTP; keduanya memakai `HrAccountProvisioningService` yang sama. Akses CLI dikendalikan oleh akses host/container dan kredensial database. Jalur web demo terbuka, dengan role tetap dari backend dan tanpa pilihan role dalam request.

Koneksi database ditutup lewat lifecycle NestJS pada jalur sukses, dry-run, duplikat, serta pembatalan input setelah context siap. Logger context CLI dimatikan dan error yang tidak dikenal diganti pesan umum agar error Prisma tidak membocorkan konfigurasi atau password/hash. Command yang membawa `--password` ditolak tanpa mengulang nilai argumen.

## Bukti verifikasi

Pada 17 Desember 2026:

- TypeScript backend lulus.
- `npm.cmd --prefix backend test`: build penuh dan 20/20 tes lulus (8 tes existing, 12 tes provisioning/CLI), exit code 0.
- Tes provisioning memeriksa hash password yang persis diketik, role tetap, empat kombinasi role/status akun lama, konflik unik bersamaan, input invalid sebelum akses database, dry-run tanpa write, larangan argumen password, input tersembunyi, konfirmasi mismatch, Ctrl+C, EOF, pemulihan mode terminal, dan sanitasi output.
- Integrasi CLI ke database lokal dilakukan hanya dengan dry-run: email sintetis yang belum dipakai menghasilkan exit code 0; email HR sintetis lama dengan huruf besar menghasilkan exit code 1. Perbandingan seluruh field semua akun sebelum/sesudah identik. Tidak ada akun sungguhan baru yang dibuat oleh pekerjaan ini.
- Pembuatan berhasil diuji dengan database double terisolasi, sehingga tidak mengaktifkan kembali akun HR sintetis yang sebelumnya dinonaktifkan.
- HR dan Attendance pemilik Prisma DLL diidentifikasi sebelum penghentian terkontrol untuk build penuh, lalu dipulihkan dengan konfigurasi runtime yang dipertahankan. Health diperiksa kembali setelah tes.

Pengujian input tersembunyi memakai stream terminal terisolasi; provisioning interaktif melalui terminal administrator pada deployment produksi belum dijalankan.
