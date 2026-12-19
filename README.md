# 🏠 Sistem Absensi WFH & Monitoring HRD

Aplikasi absensi kerja dari rumah (WFH) dengan **dua website terpisah**: portal karyawan untuk check-in dan portal HRD untuk mengelola karyawan serta memantau absensi.

## Fitur Utama

| Fitur | Keterangan |
| --- | --- |
| **Pengelolaan karyawan** | HRD membuat akun, memperbarui profil, dan menonaktifkan karyawan. |
| **Check-in dengan foto** | Karyawan mengunggah bukti WFH; waktu kehadiran dicatat otomatis oleh server. Foto menerima JPEG, PNG, atau WebP, maksimal 5 MiB. |
| **Monitoring absensi** | HRD melihat riwayat dan foto bukti. Catatan absensi hanya dapat dibaca melalui portal HRD. |
| **NIP otomatis** | Nomor karyawan dibuat dengan format EMP + 9 digit, misalnya EMP000000001. |
| **Akses ganda HRD** | Akun HRD juga dapat masuk portal karyawan untuk mencatat absensinya sendiri. |
| **Pembatasan login** | Setelah absen, login baru di portal karyawan harus menunggu 24 jam sejak absensi terakhir. Login portal HRD tetap tersedia. |

Aplikasi berfokus pada WFH: satu absensi per karyawan per hari, menggunakan waktu Asia/Jakarta. Tidak mencakup WFO atau check-out.

## Techstack

| Bagian | Teknologi |
| --- | --- |
| Frontend | React, TypeScript, Vite |
| Backend | NestJS dengan tiga layanan yang berkomunikasi melalui HTTP |
| Database | MySQL 8.4 dan Prisma |
| Menjalankan aplikasi | Docker Compose dan Nginx |

## Arsitektur Singkat

~~~mermaid
flowchart LR
    HRD["Web HRD"] --> Gateway["API Gateway"]
    Employee["Web Karyawan"] --> Gateway
    Gateway --> HR["HR Service: akun dan karyawan"]
    Gateway --> Attendance["Attendance Service: absensi dan foto"]
    HR --> HRDB[("Database HR")]
    Attendance --> AttendanceDB[("Database Absensi")]
~~~

Database HR dan absensi dipisahkan. Foto bukti disimpan privat dan diakses melalui aplikasi sesuai hak pengguna.

## Menjalankan Proyek

**Frontend, backend, dan database dijalankan bersama melalui Docker.** Tidak perlu membuka terminal terpisah untuk masing-masing aplikasi.

### Persiapan

- Instal Docker Desktop dan aktifkan Linux containers.
- Instal Node.js 22+.
- Clone atau unduh proyek, lalu buka terminal di folder utama yang berisi `docker-compose.yml`.

### 1. Siapkan dan jalankan seluruh aplikasi

~~~powershell
node scripts/setup-docker-env.mjs
docker compose up --build -d
docker compose ps
~~~

Perintah tersebut membuat konfigurasi lokal, menyiapkan database dan migrasi, lalu menjalankan backend serta kedua frontend. Build pertama dapat memerlukan beberapa menit. Tunggu hingga enam layanan aplikasi berstatus `healthy`; proses `migrate` yang selesai dengan kode `0` adalah normal.

### 2. Buka website

| Portal | Alamat |
| --- | --- |
| **HRD** | [http://localhost:8080](http://localhost:8080) |
| **Karyawan** | [http://localhost:8081](http://localhost:8081) |

### 3. Gunakan aplikasi

1. Pada website HRD, pilih **Daftar akun HRD**, lalu daftar dan login.
2. Buka **Karyawan → Tambah karyawan** untuk membuat profil serta akun login karyawan.
3. Buka website karyawan dan login menggunakan akun tersebut.
4. Unggah foto bukti dan lakukan check-in.
5. HRD dapat melihat hasilnya pada **Riwayat absensi**.

Jika HRD ingin absen untuk dirinya sendiri, gunakan akun yang sama pada website karyawan dan lengkapi profil diri saat diminta. Karyawan tidak memiliki registrasi mandiri.

### Menghentikan dan menjalankan kembali

~~~powershell
docker compose down
docker compose up -d
~~~

Database dan foto tetap tersimpan. Hindari menambahkan `-v` saat menghentikan Docker jika ingin mempertahankan data.

File `.env` dibuat otomatis dari [.env.example](.env.example), tidak ditimpa jika sudah ada, dan tidak boleh diunggah ke GitHub.

<details>
<summary><strong>Alternatif: development lokal tanpa Docker</strong></summary>

Untuk mesin Windows yang sudah menyiapkan MySQL native, dependency, dan konfigurasi sesuai [panduan backend](backend/README.md#setup-dan-struktur), jalankan dari root:

~~~powershell
npm.cmd run dev
~~~

Shortcut menyalakan database, ketiga backend, dan kedua frontend dalam satu terminal. Portal HRD tersedia di [http://127.0.0.1:5173](http://127.0.0.1:5173), karyawan di [http://127.0.0.1:5174](http://127.0.0.1:5174). Shortcut ini tidak melakukan instalasi atau migrasi awal secara otomatis.

</details>

## Struktur Proyek

~~~text
backend/                 API Gateway, HR Service, dan Attendance Service
frontend/apps/hr/        Website HRD
frontend/apps/employee/  Website karyawan
frontend/packages/       Komponen dan fungsi bersama
scripts/                 Setup dan shortcut menjalankan proyek
docker-compose.yml       Konfigurasi seluruh layanan
~~~

Panduan lebih lanjut: [backend](backend/README.md) · [frontend](frontend/README.md).
