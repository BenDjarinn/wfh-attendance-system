# Absensi WFH — Frontend

Dua aplikasi React terpisah: HR untuk pengelolaan karyawan dan riwayat, serta karyawan untuk mengirim absensi.

## Struktur workspace

- `apps/hr/`: entry HTML, konfigurasi Vite/TypeScript, dan source aplikasi HR.
- `apps/employee/`: entry HTML, konfigurasi Vite/TypeScript, dan source aplikasi karyawan.
- `packages/api/`: transport HTTP bersama (timeout, cancellation, header bearer) melalui `@absensi/api`.
- `packages/auth-ui/`: paket login bersama yang diimpor melalui `@absensi/auth-ui`.
- `packages/ui/`: token CSS, kontrol, status/error, branding portal, dan hook title bersama (`@absensi/ui`).
- `packages/forms/`: schema Zod untuk login, daftar HRD, dan upload (`@absensi/forms`). Schema profil HR tetap di `apps/hr/src/schemas/employee.schema.ts`.

Masing-masing aplikasi memisahkan `pages/`, `components/`, `hooks/`, dan `api/`. HR memiliki `schemas/`, `types/`, serta `utils/` sesuai kebutuhan; schema login/upload tetap di paket forms. Hook mengelola state/request, komponen menampilkan field, dan API tidak menyimpan sesi.

Jalankan script workspace di bawah dari direktori `frontend/`. Hasil build berada di `apps/hr/dist/` dan `apps/employee/dist/`. Entry/config aplikasi tunggal serta hasil build `dist/` di root frontend telah dibersihkan; root frontend hanya mengelola workspace dan konfigurasi lint bersama.

## Menjalankan

```bash
npm ci
npm run dev:hr       # http://127.0.0.1:5173
npm run dev:employee # http://127.0.0.1:5174, jalankan di terminal lain
```

Gunakan akun HR yang sudah ada atau pilih **Daftar akun HRD** pada halaman login HR. Isi email, kata sandi 12–128 karakter, dan konfirmasinya, lalu login setelah berhasil. HR membuat akun karyawan melalui aplikasi HR. Halaman login kedua aplikasi tidak memiliki tautan silang; buka alamat aplikasi yang sesuai dengan akun. Sesi dipulihkan dari `sessionStorage` saat refresh; logout satu aplikasi tidak mengeluarkan sesi aplikasi lain. Jangan menyimpan token di localStorage/log/URL atau menyimpan kata sandi di storage browser.

Paket `auth-ui` memiliki helper penyimpanan sesi bersama. Key `wfh.session.hr.v1` dan `wfh.session.employee.v1` menyimpan versi, portal, role sesi, JWT, dan flag kelengkapan profil. Penyimpanan mengikuti origin dan tab browser; reload mempertahankan token yang sama, tanpa login ulang atau memperpanjang expiry. Penutupan tab biasanya mengakhiri sesi storage; pemulihan/duplikasi tab mengikuti perilaku browser. Logout, 401 sesi aktif, dan expiry membersihkan key portal sendiri; request 401 lama tetap diikat ke identitas sesi pembuat request. Cache rusak/role salah/portal salah/kedaluwarsa dibuang. Saat storage diblokir, aplikasi tetap bisa login di memori. Penyimpanan frontend tidak menjadi sumber izin: backend tetap memeriksa signature, scope portal, dan status akun. Setelah profil diri HRD berhasil dibuat, flag tersimpan ikut diperbarui agar form profil tidak muncul lagi saat reload.

Pada portal karyawan, sesi juga menyimpan `attendanceStatus` (`recorded` / `already-recorded`) sesudah respons submit sukses atau konflik duplikat 409. Setelah refresh, pesan selesai, title, dan tombol **Absensi tercatat** yang disabled dipulihkan tanpa upload ulang. File/binary/nama foto tidak masuk sessionStorage; foto bukti tetap privat di server. Error upload tidak ditandai selesai. Status terikat pada sesi aktif: logout/401/expiry menghapusnya dan login baru tidak mewarisinya. Ini hanya cache tampilan; validasi/unique harian/cooldown backend tetap berlaku.

Pendaftaran HRD sengaja terbuka untuk demo tanpa verifikasi jabatan/email; lihat [alur penggunaan](../README.md#menjalankan-proyek). Email terdaftar ditolak tanpa mengubah akun lama. Aplikasi karyawan tetap hanya menyediakan login. [CLI backend](../docs/operations/hr-account-provisioning.md) masih tersedia sebagai opsi administrator.

Konfigurasi `VITE_EMPLOYEE_URL` dan `VITE_HR_URL` sudah tidak digunakan setelah tautan silang dihapus. Vite meneruskan `/api` ke gateway lokal pada `http://127.0.0.1:3000`. Proxy dev/preview bukan konfigurasi produksi: produksi harus meneruskan `/api` ke gateway melalui reverse proxy. CORS diperlukan hanya bila deployment memanggil gateway lintas origin secara langsung. Preview HR dan karyawan memakai port 4173 dan 4174.

## Alur HR

- **Karyawan** menampilkan daftar dengan cursor pagination.
- **Tambah karyawan** membuat profil dan akun login awal. Tombol tambah pada header disembunyikan selama form tambah/ubah terbuka. Kata sandi dikirim hanya dalam body request pembuatan akun dan dikosongkan ketika formulir selesai atau dibatalkan. Gunakan HTTPS pada deployment produksi.
- **Ubah** memperbarui email kerja, profil, tanggal mulai kerja, nomor telepon, dan Status Karyawan. Email/NIP tetap harus unik; perubahan email mengganti alamat login dengan password yang sama. Tidak tersedia reset kata sandi atau penghapusan. Menonaktifkan akun memblokir akses tanpa menghapus riwayat.
- **Riwayat absensi** hanya membaca catatan dan foto bukti.

Tab aktif Karyawan/Riwayat absensi disimpan di `sessionStorage` dengan key `wfh.hr.active-tab.v1`. Refresh membuka tab terakhir beserta title halaman yang sesuai; cache kosong/tidak valid memakai Karyawan. Logout, 401 sesi aktif, dan sesi kedaluwarsa menghapus preferensi tab ini, sehingga login berikutnya kembali ke Karyawan. Ini juga berlaku saat token tersimpan sudah habis/rusak ketika halaman dibuka. Respons 401 lama tidak menghapus tab sesi baru. Data form, filter, pagination, dan foto terbuka tidak disimpan. Navigasi dan logout tetap bekerja di memori jika storage diblokir.

Validasi panjang dan format mengikuti DTO backend. Request memiliki batas waktu, dapat dibatalkan saat komponen dilepas, dan menampilkan pesan khusus ketika sesi berakhir.

## Validasi form karyawan

| Kolom | Aturan |
| --- | --- |
| NIP | Otomatis dari backend: EMP + 9 digit, tepat 12 karakter. Read-only; nilai legacy tetap ditampilkan tanpa diganti. Tidak dikirim pada create/PATCH/profil diri. |
| Nama lengkap | 1–150 karakter, diawali huruf; huruf Unicode, spasi, titik, apostrof, dan tanda hubung didukung. |
| Departemen | Dropdown dari `GET /api/departments`: HR, IT, Finance, Operations, Sales, Marketing, QA. |
| Jabatan | 1–100 karakter, bukan hanya spasi; karakter kontrol ditolak. |
| Nomor telepon | Opsional; 8–15 digit, boleh diawali `+`, tanpa spasi/tanda baca. Kosong dikirim sebagai omission saat create atau `null` saat edit. |
| Tanggal mulai kerja | Tanggal kalender valid, tahun 0001–9999. Tidak melarang tanggal masa depan. |
| Email kerja | Format email valid, maksimal 150 karakter, unik; dapat diedit HR dan menjadi email login karyawan. |
| Kata sandi awal | 12–128 karakter dan bukan hanya spasi; hanya saat membuat akun. |
| Status Karyawan | Aktif/Nonaktif; hanya pada form ubah. |

Form menampilkan kesalahan per kolom dan memfokuskan kolom salah pertama. Backend memvalidasi kembali pada Gateway dan HR. Daftar departemen dilindungi akses HR; kegagalan memuat menyediakan tombol coba lagi dan menahan penyimpanan sampai daftar tersedia. Request dibatalkan ketika form ditutup.

Nilai departemen historis di luar katalog tampil sebagai **(tersimpan)** ketika mengedit. Jika nilainya tidak diubah, field departemen tidak dikirim pada PATCH sehingga data lama tetap utuh. Akun baru dan pergantian departemen harus memakai katalog. NIP historis tidak diubah otomatis. Tombol **Ubah** pada tabel memakai teks satu baris.

NIP pada form tambah/ubah read-only. Format baru EMP000000001; akun lama mempertahankan nilai aslinya. Email tetap dapat diedit dan diperiksa keunikannya di Gateway/HR. Panah dropdown Departemen/Status Karyawan berjarak 16 px dari tepi kanan, dengan padding teks 44 px. Kontrol tetap memakai select native untuk keyboard/aksesibilitas.

## Pemeriksaan

Seluruh form memakai React Hook Form + resolver Zod. Login tetap menerima password lama; aturan password baru hanya berlaku pada registrasi/pembuatan akun. `isSubmitting` mengendalikan loading/disabled; validasi field berjalan setelah disentuh dan saat submit. Request tetap timeout/cancellable; hook sesi menggunakan memori dan cache sessionStorage yang terpisah per portal.

Title browser mengikuti halaman aktif kedua aplikasi melalui `usePageTitle`. Branding HRD dan karyawan tetap berbeda. Tombol primary untuk submit/tambah, `button-secondary` untuk Muat ulang/Batal/Ubah/Keluar/paginasi/foto, dan `button-link` untuk tautan form. Token warna/spacing ada di `packages/ui/src/styles.css`; CSS aplikasi hanya mengatur layout. Gunakan token ini saat menambah UI.

Foto WFH: JPEG, PNG, atau WebP, maksimum **5 MiB**. Frontend mengecek MIME/ukuran; backend memeriksa signature dan decode gambar secara mandiri. Panduan memakai ilustrasi asli lokal `apps/employee/src/assets/wfh-desk.svg`, dibuat untuk proyek ini, tanpa sumber eksternal/atribusi pihak ketiga. Ilustrasi bukan bukti absensi dan pemeriksaan teknis file tidak memverifikasi apakah subjek foto benar-benar setup kerja.

```bash
npm run build:hr
npm run build:employee
npm run lint:hr
npm run lint:employee
npm run build
npm run lint
npm test
```

## Regresi sesi di browser

Dengan dev server aktif, buka `/e2e/session.html` pada port HR 5173 atau karyawan 5174. Halaman ini memuat aplikasi asli dengan API sintetis untuk menahan request sesi lama, logout/login ulang, dan melepas `401` setelah sesi baru terbentuk. Gunakan kredensial dan foto sintetis; fixture ini tidak menguji backend dan tidak termasuk entry build produksi.


Regresi persistensi sesi (refresh/logout/expiry/cache rusak/storage diblokir/profil HRD) tersedia di `e2e/session-storage.mjs`; jalankan dari root proyek dengan `PLAYWRIGHT_DIR` menuju direktori Playwright terpasang. Runner memakai backend fixture dalam memori dan Vite sementara pada 5185/5186, tanpa mengubah database nyata.

Screenshot dan hasil smoke test disimpan di direktori sementara sistem `wfh-attendance-e2e`, terpisah dari source proyek. Untuk memilih lokasi lain, set `E2E_ARTIFACT_DIR` ke direktori output sebelum menjalankan runner. Lokasi screenshot dicetak pada akhir regresi UI. File ini hanya artefak pengujian; foto absensi aplikasi tetap memakai storage backend.


## Docker dan cooldown

Dockerfile tiap portal membangun workspace masing-masing, lalu Nginx menyajikan asset dan meneruskan `/api` ke Gateway. Jalankan Compose dari root; [panduan](../README.md#menjalankan-proyek). Aplikasi tetap terpisah pada port 8080/8081.

Login karyawan setelah absen menampilkan waktu masuk berikutnya dalam WIB untuk kode `EMPLOYEE_LOGIN_COOLDOWN`. Pesan rate limit brute-force tetap terpisah. Aturan dihitung 24 jam sejak absensi terakhir, bukan pergantian tanggal. Login melalui portal HR tidak dibatasi cooldown; HR yang masuk portal karyawan tetap terkena cooldown.

## Akses HRD di kedua portal

Satu akunHRD dapat masuk HRD untuk manajemen dan masuk karyawan untuk absensi pribadi. Portal dikirim eksplisit saat login dan hak sesi ditegakkan backend. Jika belum mempunyai profil karyawan, portalemployee menampilkan form profil sendiri sebelum foto. Kredensial dan role akun tetap. Form profil memakai komponen/hook/API terpisah serta schema profil Zod bersama dengan form masterHR.

HRD yang sudah absen terkena cooldown24jam ketika login portalemployee; login portalHR tetap bebas limiter/cooldown. Sesi portalHR hanya membaca absensi. Kedua web tetap terpisah tanpa tautan silang.
