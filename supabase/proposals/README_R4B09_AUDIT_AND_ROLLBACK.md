# Audit & Rollback DDL — SQL Migration Proposals (`R4B-09`)

Status eksekusi pada lingkungan kerja saat ini:
- **`psql` CLI**: tidak terpasang pada host pengujian.
- **`docker` CLI**: tidak terpasang pada host pengujian.
- **Database produksi Supabase**: dibiarkan **READ-ONLY / UNTOUCHED** sesuai kontrak scope V7 (`NOT applied`).
- **Status verifikasi**: **STATIC AUDIT COMPLETED (Local PG execution unavailable — no `psql`/`docker`)**. Eksekusi uji coba pada PostgreSQL/Supabase staging tetap menjadi prasyarat sebelum diterapkan ke produksi.

---

## 1. `20261127_blk01_session_revocation_and_roles.sql`

### Tujuan
Menambahkan kolom `session_revoked_at` (pencabutan sesi lintas proses) dan `role` (`'member' | 'admin'`) pada `public.app_users`, menyetel role `'admin'` untuk akun sistem `budi`, dan menambah partial index admin aktif (`idx_app_users_active_admins`).

### Temuan Audit Statis
1. **Idempotensi**: Menggunakan `BEGIN; ... COMMIT;`, `ALTER TABLE IF EXISTS`, `ADD COLUMN IF NOT EXISTS`, `pg_constraint` guard (`IF NOT EXISTS`), dan `CREATE INDEX IF NOT EXISTS`. Aman dijalankan berulang tanpa error duplikasi.
2. **Keamanan & Kompatibilitas Kode**:
   - Mengisi `role = 'member'` untuk seluruh akun lama secara default agar privilege tidak tereskalasi, sementara akun sistem `budi` di-promote secara eksplisit ke `'admin'`.
   - Partial index `WHERE role = 'admin' AND COALESCE(is_blocked, false) = false AND is_approved = true` selaras dengan query `account-role.js` (`checkAdminProtection`).
   - **Prasyarat pra-eksekusi**: Jika ada akun admin tambahan selain `budi` yang sebelumnya hanya mengandalkan `is_admin = true` / daftar `adm` lama, operator WAJIB melakukan backfill `UPDATE public.app_users SET role = 'admin' WHERE lower(username) IN (...)` sebelum atau sesudah migrasi agar tidak tertolak oleh pengecekan `role === 'admin'`.
   - **Catat perbedaan terminologi**: `app_users.role` bernilai otorisasi dasar (`'member' | 'admin'`), sedangkan tier komersial (`FREE` / `PRO` / `VIP` / `ADMIN`) diselesaikan dari tabel entitlement langganan (`lib/subscription-auth.js`).

### Rollback DDL (`DOWN`)
```sql
BEGIN;

DROP INDEX IF EXISTS public.idx_app_users_active_admins;

ALTER TABLE IF EXISTS public.app_users
  DROP CONSTRAINT IF EXISTS app_users_role_valid_chk;

ALTER TABLE IF EXISTS public.app_users
  DROP COLUMN IF EXISTS role,
  DROP COLUMN IF EXISTS session_revoked_at;

COMMIT;
```

---

## 2. `20261127_custom_screener_presets.sql`

### Tujuan
Membuat tabel `public.user_screener_presets` agar rule Custom Screener per pengguna tersimpan persisten di PostgreSQL dengan isolasi user (`user_id` FK ke `public.app_users(id) ON DELETE CASCADE`) dan `RLS` aktif.

### Temuan Audit Statis
1. **Idempotensi & Relasi**: Menggunakan `CREATE TABLE IF NOT EXISTS` dan `CREATE INDEX IF NOT EXISTS`.
2. **Constraints & Keamanan**:
   - `char_length(trim(name)) BETWEEN 1 AND 80` mencegah nama preset kosong atau overflow.
   - `sort_dir IN ('asc', 'desc')` mencegah injection lewat arah urut.
   - `ENABLE ROW LEVEL SECURITY` + `REVOKE ALL ON TABLE ... FROM PUBLIC, anon, authenticated` mencegah akses langsung dari client `anon`/`authenticated`; backend membaca/menulis lewat `service_role` sambil memeriksa `user_id` server-side.
   - **Prasyarat pra-eksekusi**: Pastikan ekstensi `pgcrypto` tersedia untuk `gen_random_uuid()` (standar pada Supabase PG13+) dan tipe kolom `public.app_users.id` benar-benar `uuid` sebelum menjalankan migrasi ini.
   - **Konsumsi kode**: Backend (`lib/manual-screener-presets.js`) mem-fail-closed (`503`) di production apabila DB gagal atau tabel belum dimigrasi — tidak lagi menulis diam-diam ke sandbox lokal.

### Rollback DDL (`DOWN`)
```sql
BEGIN;

DROP INDEX IF EXISTS public.idx_user_screener_presets_user_updated;
DROP TABLE IF EXISTS public.user_screener_presets;

COMMIT;
```

---

## 3. `20261127_user_ai_multi_provider_byok.sql`

### Tujuan
Memperluas `public.user_ai_credentials` dengan kolom `provider_mode` (`'official' | 'custom'`), `base_url`, `model_id`, dan `manual_model_id` sementara API key tetap terenkripsi AES-256-GCM pada kolom eksisting.

### Temuan Audit Statis
1. **Idempotensi**: Menggunakan `ALTER TABLE IF EXISTS` dan `ADD COLUMN IF NOT EXISTS`.
2. **Celah / Catatan Pra-eksekusi**:
   - File proposal ini belum menyertakan ulang `ENABLE ROW LEVEL SECURITY` / `REVOKE ALL` karena mengasumsikan migrasi awal tabel `user_ai_credentials` sudah menerapkannya. Pada saat review staging, verifikasi `SELECT relrowsecurity FROM pg_class WHERE relname = 'user_ai_credentials'` harus bernilai `true`.
   - Pertimbangkan penambahan index unik per user/provider apabila multi-profile per user dibutuhkan di V8, saat ini tetap mengikuti PK existing `user_ai_credentials`.

### Rollback DDL (`DOWN`)
```sql
BEGIN;

ALTER TABLE IF EXISTS public.user_ai_credentials
  DROP COLUMN IF EXISTS manual_model_id,
  DROP COLUMN IF EXISTS model_id,
  DROP COLUMN IF EXISTS base_url,
  DROP COLUMN IF EXISTS provider_mode;

COMMIT;
```
