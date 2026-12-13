# Tutorial: Login Google (OAuth) untuk Kebun Pintar

Tujuan: pengguna login pakai akun Google, tanpa password. Server Node di situs
Kroombox yang menukar kode OAuth (client secret tidak pernah masuk ke browser).

Hasil akhir yang dibutuhkan di `.env`:
```
GOOGLE_CLIENT_ID="....apps.googleusercontent.com"
GOOGLE_CLIENT_SECRET="GOCSPX-...."
GOOGLE_REDIRECT_URI="https://kebun-pintar.kii.lat/api/auth/google/callback"
```

---

## 1. Siapkan project di Google Cloud Console

1. Buka https://console.cloud.google.com/ , login dengan akun Google pemilik kebun.
2. Klik dropdown project di bar atas → **New Project**.
   - Project name: `kebun-pintar`
   - Location: `No organization` (kalau akun pribadi)
   - **Create**, lalu tunggu ~10 detik dan pastikan project itu yang terpilih di dropdown.
3. (Opsional, disarankan) **APIs & Services → Library** → cari **Google Identity Toolkit API**
   tidak perlu diaktifkan untuk flow ini; cukup OAuth consent screen + credentials.

## 2. Isi OAuth consent screen

Menu: **APIs & Services → OAuth consent screen**.

1. **User type**: pilih **External** → **Create**.
   - Pakai Internal hanya kalau punya Google Workspace dan login dibatasi ke domain itu.
2. App information:
   - App name: `Kebun Pintar`
   - User support email: email kamu
   - Developer contact email: email kamu
   - Logo/app domain: kosongkan dulu (boleh diisi setelah domain aktif)
3. **Save and Continue** → Scopes: klik **Add or remove scopes**, centang
   `.../auth/userinfo.email` dan `.../auth/userinfo.profile` (dua scope non-sensitif,
   tidak perlu verifikasi Google) → **Update** → **Save and Continue**.
4. Test users: klik **Add users**, masukkan email Google yang akan mencoba login
   (termasuk email kamu sendiri). Selama status masih **Testing**, hanya email di
   daftar ini yang bisa masuk.
5. **Save and Continue** → **Back to dashboard**.

> Status **Testing** cukup untuk pemakaian sendiri/kebun. Kalau aplikasi dibuka untuk
> publik, klik **Publish app**. Karena hanya memakai scope email+profile, verifikasi
> Google biasanya tidak diperlukan; kalau diminta, ini hanya untuk menaikkan batas
> 100 pengguna test.

## 3. Buat OAuth Client ID

Menu: **APIs & Services → Credentials**.

1. **+ Create Credentials → OAuth client ID**.
2. Application type: **Web application**.
3. Name: `Kebun Pintar Web`.
4. **Authorized JavaScript origins** (tanpa path, tanpa garis miring di akhir):
   ```
   https://kebun-pintar.kii.lat
   http://localhost:3000
   ```
5. **Authorized redirect URIs** (harus persis sama dengan yang dikirim server):
   ```
   https://kebun-pintar.kii.lat/api/auth/google/callback
   http://localhost:3000/api/auth/google/callback
   ```
6. **Create**. Muncul dialog berisi:
   - **Client ID** → salin ke `GOOGLE_CLIENT_ID`
   - **Client secret** → salin ke `GOOGLE_CLIENT_SECRET`

Client secret bersifat rahasia: hanya di `.env` server (panel Kroombox), jangan di
kode frontend, jangan di commit, jangan di chat. Kalau pernah bocor, buka client itu
lagi → **Reset secret**.

## 4. Pasang di server

### Lokal
1. Salin `.env.example` → `.env`, isi dua nilai di atas. Untuk lokal:
   `GOOGLE_REDIRECT_URI="http://localhost:3000/api/auth/google/callback"` dan
   `SESSION_COOKIE_SECURE="false"`.
2. `npm install`
3. `npm run build` lalu `npm start` → buka http://localhost:3000/api/health
   harus muncul `{"ok":true,...,"oauth":true}`.
4. Buka http://localhost:3000/api/auth/google → pilih akun → kembali ke beranda.

### Produksi (Kroombox)
1. Panel → situs → **Environment Variables**, atau lewat MCP:
   `kroombox_update_env_variables` dengan
   `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`.
2. Redeploy / restart situs (`kroombox_redeploy_site`), lalu cek
   `https://kebun-pintar.kii.lat/api/health` → `"oauth": true`.
3. Cek `https://kebun-pintar.kii.lat/api/auth/google` → harus diarahkan ke halaman
   pilih akun Google.

## 5. Siapkan database

```bash
psql "$DATABASE_URL" -f db/schema-node.sql
```
Atau lewat panel: `kroombox_execute_database_query` (isi `db/schema-node.sql`).
Cek dengan `https://kebun-pintar.kii.lat/api/health` → `"database": "ok"`.

## 6. Alur yang terjadi setelah klik "Masuk dengan Google"

1. Browser → `GET /api/auth/google` → server bikin `state` acak di cookie
   `kp_oauth_state` dan redirect ke `accounts.google.com`.
2. Google → `GET /api/auth/google/callback?code=...&state=...`
3. Server: cek `state` cocok → tukar `code` ke `oauth2.googleapis.com/token`
   (di sinilah client secret dipakai) → ambil profil dari
   `openidconnect.googleapis.com/v1/userinfo`.
4. Server upsert `users` (kunci `google_sub`) → buat baris `sessions` →
   set cookie `kp_session` (HttpOnly, SameSite=Lax, Secure di HTTPS, 30 hari).
5. Redirect ke `/`. Semua endpoint `/api/*` yang butuh login membaca cookie itu.

## 7. Masalah yang sering muncul

| Gejala | Penyebab |
|---|---|
| `redirect_uri_mismatch` | URI di Google Console beda dengan yang dikirim server (http vs https, ada/tanpa `/`, port beda). Cek `GOOGLE_REDIRECT_URI`. |
| `Access blocked: app not verified` | Status masih Testing dan email belum ada di Test users, atau app belum di-publish. |
| `State OAuth tidak cocok` | Cookie `kp_oauth_state` hilang (blokir cookie pihak ketiga / balik ke tab lama >10 menit). Ulangi login. |
| Login sukses tapi `/api/me` kosong | Cookie `kp_session` tidak tersimpan: `SESSION_COOKIE_SECURE` true padahal situs di http, atau domain berbeda (frontend di domain lain → pakai mode backend `path`, same-origin). |
| `oauth: false` di `/api/health` | Env belum terbaca: setelah ubah `.env` di panel wajib redeploy/restart. |
| Login Google jalan tapi tidak ada data | `DATABASE_URL` kosong atau skema belum dijalankan (`db/schema-node.sql`). |

## 8. Yang belum dibangun (lanjutan)

- Tombol "Masuk dengan Google" + tampilan user di frontend, dan penggantian
  `src/data/initialData.ts` dengan data `/api/petaks`.
- Guard halaman `#/admin` berdasarkan kolom role.
- Rate limit endpoint auth, verifikasi email alat (saat ini token alat per-petak).
