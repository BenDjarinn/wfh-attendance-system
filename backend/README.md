# Backend Absensi WFH

Tiga aplikasi NestJS: REST gateway, HR & akun, dan absensi. Docker Compose menjalankan satu MySQL dengan dua database dan menyimpan bukti foto dalam volume privat.

## Setup dan struktur

Compose lengkap berada di root: lihat [panduan Docker](../README.md#menjalankan-proyek). Tidak ada lagi Compose backend terpisah. Dockerfile multistage masing-masing aplikasi berada di `apps/<service>/Dockerfile`.

Domain berada di `src/modules/`, Prisma/foto/HTTP upstream di `src/infrastructure/`, guard/filter di `src/common/`, dan kontrak DTO lintas layanan di `libs/contracts/`. Gateway hanya meneruskan API; HR tidak membaca database Attendance secara langsung.

Untuk instalasi native baru: `npm ci`, salin `.env.example` ke `.env` dan isi koneksi dua database/user MySQL terpisah serta secret acak. Jalankan `npm run generate`, `npm run db:migrate`, dan `npm run build`. MySQL memakai UTC untuk timestamp; tanggal bisnis dihitung sebagai Asia/Jakarta. `joinDate`/`attendanceDate` memakai `DATE`, timestamp memakai `DATETIME(3)`.

## Menjalankan langsung melalui terminal

Mesin development ini sudah memakai **MySQL 8.4 di 127.0.0.1:3307**, dengan database `wfh_hr` dan `wfh_attendance`. Dari root jalankan `powershell -File scripts/start-local-mysql.ps1` bila belum aktif. MariaDB XAMPP port 3306 dipertahankan untuk rollback historis dan tidak lagi dipakai aplikasi. Jangan menyalin ulang data lama setelah aplikasi menulis data baru tanpa rekonsiliasi.

Pastikan `backend/.env` memuat dua database URL, `JWT_SECRET` dan `INTERNAL_API_KEY` berbeda, masing-masing minimal 32 byte. Secret JWT akun lama dipertahankan saat migrasi. Environment terminal dapat mengungguli `.env`; jangan mencetak konfigurasi rahasia.

`PHOTO_DIR` lokal ditetapkan ke path absolut folder foto yang sudah dipakai layanan, sehingga menjalankan shortcut dari `backend/` tidak memindahkan lokasi baca/tulis foto dari direktori lama. Jangan mengganti direktori ini sebelum memastikan lokasi file yang sudah dirujuk database. Compose memakai konfigurasi storage container tersendiri.

Setelah backend dibuild, buka tiga terminal dari direktori `backend/`, lalu jalankan masing-masing:

```powershell
# Terminal 1
npm.cmd run start:hr
```

```powershell
# Terminal 2
npm.cmd run start:attendance
```

```powershell
# Terminal 3
npm.cmd run start:gateway
```

Shortcut membaca `.env` dan menjalankan hasil build yang sudah ada; tidak menjalankan build/watch atau migrasi otomatis. Jika hasil build belum tersedia, jalankan `npm.cmd run build` lebih dahulu. Jalankan HR, Attendance, lalu Gateway; setelah BE siap, jalankan FE HR/karyawan melalui script dev masing-masing. Jika port sudah dipakai service yang berjalan, tidak perlu menjalankan salinan kedua.

## Panel database Prisma Studio

Dari **root proyek**, kedua Studio dapat dijalankan sekaligus dengan `npm run studio`. MySQL native dinyalakan bila perlu; Studio HR di5555 dan Attendance di5556. Gunakan Ctrl+C atau q+Enter untuk menutup keduanya tanpa menghentikan aplikasi/MySQL. Shortcut terpisah dari `npm run dev`.

Pastikan MySQL native 3307 aktif dan koneksi database pada `.env` tersedia. Dari direktori `backend/`, jalankan masing-masing di terminal terpisah:

```powershell
npm.cmd run studio:hr
```

Buka `http://127.0.0.1:5555` untuk database HR.

```powershell
npm.cmd run studio:attendance
```

Buka `http://127.0.0.1:5556` untuk database absensi. Kedua Studio hanya bind ke `127.0.0.1` dan tidak membuka browser otomatis. Hentikan dengan `Ctrl+C` di terminal terkait.

## Pendaftaran HRD melalui web (demo)

`POST /hr/register` menerima JSON `email`, `password`, dan `confirmPassword` tanpa token (frontend memanggil `/api/hr/register` melalui proxy). Konfirmasi harus sama persis; password 12–128 karakter dan bukan hanya spasi. Sukses HTTP 201 mengembalikan ID, email, role, dan status, tanpa password/hash/token; pengguna kemudian login seperti biasa. Email terdaftar menghasilkan HTTP 409, input invalid HTTP 400, dan pembatasan HTTP 429 dengan `Retry-After`.

Backend memakai service provisioning yang sama dengan CLI: hanya `create`, role tetap `HR_ADMIN`, hash scrypt, penolakan semua email existing termasuk yang nonaktif, serta penanganan konflik unique constraint. Tidak ada update/reaktivasi/promosi akun lama. HRD tetap membuat akun karyawan melalui `POST /employees` yang dilindungi autentikasi dan otorisasi HRD.

**Asumsi demo:** siapa pun dapat mendaftar sebagai HRD tanpa verifikasi jabatan/email. Tidak ada OTP/undangan/persetujuan. Lihat [README root](../README.md#menjalankan-proyek); jangan menganggap alur ini sebagai pemeriksaan identitas HRD produksi.

## Membuat akun HR oleh administrator (CLI opsional)

Hanya operator yang berwenang mengakses terminal deployment dan koneksi database HR yang menjalankan perintah CLI ini. Login sebagai `HR_ADMIN` pada aplikasi bukan izin untuk mengakses terminal host. Alur web demo di atas tersedia tanpa CLI.

Setelah Prisma Client tersedia dan backend dibuild, dari root proyek:

```powershell
npm.cmd --prefix backend run hr:create -- --email hr.baru@example.test --dry-run
npm.cmd --prefix backend run hr:create -- --email hr.baru@example.test
```

CLI membaca `HR_DATABASE_URL` dari environment proses atau `backend/.env`, dengan environment proses yang sudah ada tetap diutamakan. CLI tidak membutuhkan JWT secret, tidak membuka port, dan tidak membangun ulang backend saat dijalankan. Bila entry CLI belum tersedia, jalankan build terlebih dahulu; identifikasi service pemilik lock sebelum menghentikannya jika build terkunci.

`--dry-run` hanya memvalidasi email dan memeriksa ketersediaannya. Pembuatan nyata memerlukan terminal interaktif: ketik password 12–128 karakter dua kali; input tidak ditampilkan dan tidak dimasukkan ke history readline. Password tidak diterima melalui argumen, pipe, atau variabel password khusus. Password disimpan di database hanya sebagai hash scrypt dengan salt acak.

Email dinormalisasi ke huruf kecil dan spasi di tepinya dibuang. Semua email yang sudah terdaftar ditolak, termasuk HR/karyawan nonaktif. Tidak ada update, reset password, promosi role, atau aktivasi ulang akun lama; konflik unik akibat dua operator bersamaan juga ditolak. Konfirmasi yang tidak cocok, Ctrl+C, dan EOF membatalkan sebelum penulisan. Error CLI tidak menampilkan password, hash, token, atau connection string.

Di dalam deployment Compose yang sudah berjalan dan dimigrasi, administrator dapat memakai terminal interaktif:

```bash
docker compose exec hr npm run hr:create -- --email hr.baru@example.test --dry-run
docker compose exec hr npm run hr:create -- --email hr.baru@example.test
```

Jalankan perintah Compose dari root proyek. Panduan penyerahan akun, batasan, dan bukti tes ada di [alur provisioning HR](../docs/operations/hr-account-provisioning.md).

## Mencoba API

1. `POST /login` dengan JSON `email` dan `password` admin. Simpan `accessToken`.
2. `GET /departments` dengan bearer token HR untuk katalog HR, IT, Finance, Operations, Sales, Marketing, QA. `POST /employees` dengan bearer token HR serta JSON `email`, `password` (12–128 karakter, bukan hanya spasi), `fullName`, `department` (salah satu katalog), `jobTitle`, dan `joinDate` (tanggal kalender valid `YYYY-MM-DD`, tahun 0001–9999). Opsional `phoneNumber`: 8–15 digit, boleh diawali `+`, tanpa spasi/tanda baca. `PATCH /employees/:id` memperbarui profil atau status boolean `active`; nilai departemen yang tidak berubah dapat dihilangkan untuk mempertahankan data historis. Nilai profil historis dipertahankan saat migrasi ke MySQL.
3. Login sebagai karyawan. `POST /attendances` dengan bearer token karyawan dan multipart `photo` (JPEG/PNG/WebP, maksimal 5 MiB). Signature dan decode Sharp divalidasi terpisah dari MIME yang dikirim browser. Submit ulang pada tanggal bisnis yang sama menghasilkan HTTP 409.
4. Sebagai HR, gunakan `GET /attendances` dan `GET /attendances/:id/photo`. Gunakan `?before=<nextCursor>` untuk halaman berikutnya. HR tidak dapat submit atau mengubah absensi.

Gunakan data dan foto sintetis untuk demo.

## Menjalankan tes backend

Dari folder `backend/`, jalankan `npm test` (Node.js 22.18+). Perintah ini menjalankan build ulang, lalu semua tes `test/*.test.mjs`. Jika Prisma Client belum dibuat, jalankan `npm run generate` terlebih dahulu. Tes ini tidak membutuhkan Docker atau database yang sedang berjalan.

Suite juga menjalankan server HTTP fixture di localhost/port acak untuk menguji controller, verifikasi JWT, rate limiter, proxy, serta parser multipart asli. Pastikan lingkungan eksekusi mengizinkan bind/fetch localhost. Data akun/database dan penyimpanan foto fixture sepenuhnya sintetis dalam memori.

## Pembatasan login dan regresi keamanan

`POST /login` dan `POST /hr/register` masing-masing dibatasi 10 request per IP per 60 detik di Gateway dan 5 request per email per 60 detik di HR, dengan budget terpisah per endpoint. Batas berlaku juga untuk request berhasil; email berbagi budget tanpa membedakan huruf besar/kecil. Saat melampaui batas, respons HTTP 429 menyertakan `Retry-After` dalam detik; Gateway meneruskan header tersebut dari HR. Endpoint fitur lain tidak terkena limiter ini.

Gateway tidak mempercayai header IP klien secara otomatis. Pengguna di balik Vite/reverse proxy dapat berbagi budget IP; konfigurasi proxy terpercaya harus ditentukan pada deployment produksi. Penghitung sekarang di memori per proses, sehingga deployment beberapa instance memerlukan storage limiter bersama.

Suite memeriksa validasi/edit karyawan/katalog departemen, registrasi HRD, otorisasi negatif, pembatasan login per portal, cooldown, NIP otomatis, dan regresi multipart pada kedua controller.

### Mengganti password database lokal

MySQL membuat akun layanan hanya saat volume kosong. Mengubah `.env` saja tidak mengubah password akun yang sudah ada. Untuk mempertahankan data, ubah password akun terkait di MySQL terlebih dahulu, sinkronkan `.env`, lalu buat ulang container yang membaca nilai tersebut. `docker compose down` biasa tidak menghapus volume.

### Daftar karyawan dan akses lokal

`GET /employees` memerlukan token HR. Respons berisi `items` (maksimal 50 karyawan, ID terbesar dulu) dan `nextCursor`. Jika cursor bukan `null`, ambil halaman berikutnya dengan `GET /employees?before=<nextCursor>`. Panel HR bisa mencocokkan `items[].id` dengan `Attendance.employeeId`.

Saat dijalankan langsung, HR dan Attendance bind ke `127.0.0.1` secara default. Compose mengatur `BIND_HOST=0.0.0.0` untuk kedua layanan agar gateway bisa menghubungi mereka di jaringan internal, tanpa memublikasikan port mereka ke host.

## Cooldown login dan seed

`POST /login` tetap menerima email/password dengan kontrak sukses yang sama. Setelah kredensial valid, HR memeriksa absensi karyawan melalui `GET /internal/employees/:id/login-window` milik Attendance dengan `x-internal-api-key`. Endpoint internal tidak dipublikasikan Gateway. Sesi portal HR tidak memanggil pemeriksaan ini; akun HR di portal karyawan tetap diperiksa.

Sebelum 24 jam berlalu: HTTP 429 dengan `code: EMPLOYEE_LOGIN_COOLDOWN`, `retryAt` ISO UTC, dan header `Retry-After` dalam detik. Tepat pada batas 24 jam login diizinkan. Tidak reset pada tengah malam. Kegagalan pemeriksaan tidak mengizinkan login karyawan: HR merespons 503, Gateway mempertahankan kontrak upstream-failure 502. HR tetap dapat login melalui portal HR. Token existing tidak dicabut; unique constraint absensi harian tetap terpisah.

`npm run db:seed` memerlukan `DEMO_SEED_ENABLED=true` serta password demo pada `.env`. Seed membuat HRD dan satu profil karyawan sintetis secara transaksional, tanpa mengubah hash/status/profil existing. Konflik email-role menggagalkan transaksi; NIP baru diperoleh dari counter transaksional. Tidak ada absensi palsu otomatis. Seeder menggunakan client hasil build; jalankan generate/build sebelumnya.

## Patch dependency keamanan

Prisma/client **6.19.3** dan Sharp **0.35.6** dipin di manifest/lockfile. Override khusus @prisma/config menetapkan deepmerge-ts8.0.2 dan effect3.22.6 untuk menutup advisory transitif. Jangan menghapus override sebelum versi pengganti diperiksa. Prisma6 sudah melewati dukungan upstream; migrasi major perlu direncanakan terpisah.

## Login berdasarkan portal

Frontend mengirim `portal: "hr"` atau `"employee"` pada POST /login. PortalHR hanya menerima akunHR_ADMIN dan bebas limiter/cooldown login; portalemployee menerima HR maupun employee, menerapkan limiter dan cooldown24jam. Role response/identity adalah role sesi: HR di portalemployee mendapatEMPLOYEE dengan JWT portalemployee, tanpa perubahan role database. Token sesiHR tidak dapat submit absensi; token sesiemployee tidak dapat mengelola master atau membaca monitoring/fotoHR.

HR tanpa profil karyawan akan mendapat needsEmployeeProfile=true dan melengkapi profilnya pada portalemployee. POST /me/employee-profile mengambil identitas dari token dan hanya membuat profilHR sendiri, tanpa overwrite User/Employee existing. Tidak menerima email/password/role/userId. Client lama tanpa portal tetap kompatibel dengan pemilihan berdasarkan role database dan limiter default. RegistrasiHR tetap dibatasi.

## NIP otomatis

POST /employees dan POST /me/employee-profile tidak menerima nip. Backend mengalokasikan EMP +9digit dalam transaksi database yang sama dengan create Employee, melalui counter EmployeeNipSequence. PATCH /employees/:id juga menolak nip; identitas yang sudah disimpan tetap, termasuk NIP historis. NIP kolom database tetap varchar30 untuk kompatibilitas data lama. Migrasi baru hanya membuat/inisialisasi tabel counter, tanpa mengganti akun atau NIP existing.

Seeder memakai allocator yang sama. Konflik create me-roll back counter dan record bersama-sama; format dibatasi hingga EMP999999999. Jangan mengubah counter dari Studio.
