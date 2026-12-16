# TURZON SOLAR CRM — Manual Backup & Restore Guide (Free Tier)

Because Supabase Free Tier does not include automated Point-in-Time Recovery (PITR) or daily managed snapshots, **Super Admin / Technical Admin must perform a weekly manual backup**.

---

## Option A: Full PostgreSQL Backup via `pg_dump` (Recommended)
1. Install PostgreSQL client tools (or use Supabase CLI).
2. Retrieve your **Direct Connection String** from **Supabase Dashboard → Project Settings → Database → Connection string (URI)**.
3. Run:
   ```bash
   pg_dump "postgresql://postgres:[YOUR-PASSWORD]@db.[PROJECT-REF].supabase.co:5432/postgres" \
     --schema=public \
     --format=custom \
     --file="turzon_crm_backup_$(date +%Y-%m-%d).dump"
   ```
4. Store the `.dump` file in an encrypted offline drive or private company Google Drive.

### Restore from `.dump`
```bash
pg_restore \
  --dbname="postgresql://postgres:[YOUR-PASSWORD]@db.[PROJECT-REF].supabase.co:5432/postgres" \
  --clean --if-exists --no-owner \
  "turzon_crm_backup_YYYY-MM-DD.dump"
```

---

## Option B: JSON/CSV Export from Supabase Table Editor
1. Open **Supabase Dashboard → Table Editor**.
2. Export critical tables (`employees`, `leads`, `followups`, `customers`, `quotations`, `projects`, `payments`, `salary_records`) as CSV.
3. Also use the CRM's built-in **CSV Export** buttons in Leads and Reports modules.

---

## Option C: Restore Checklist
1. Recreate Supabase project if needed.
2. Run all SQL migrations in `supabase/migrations/` in chronological order.
3. Restore `public` schema data (`pg_restore --data-only`).
4. Redeploy Edge Functions (`supabase functions deploy manage-employee`).
5. Update `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Cloudflare Pages environment variables and trigger a redeploy.
