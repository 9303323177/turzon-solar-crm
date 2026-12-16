# TURZON SOLAR CRM

**Client:** TURZON SOLAR  
**Designed & Developed by:** SYQORVA TECHNOLOGIES  
**Architecture:** Zero-Cost Free-Tier Production Stack (React + TypeScript + Vite + Tailwind CSS + Supabase + Cloudflare Pages)

---

## Phase 1 Setup Instructions (Free Tier)

### 1. Create Supabase Project (Free)
1. Create a new project at [supabase.com](https://supabase.com).
2. In **Project Settings → API**, copy:
   - `Project URL` → `VITE_SUPABASE_URL`
   - `anon public` key → `VITE_SUPABASE_ANON_KEY`
3. Copy `.env.example` to `.env.local` and paste those two values. *(Never put `service_role` in `.env.local`.)*

### 2. Apply Database Migrations
1. Open **Supabase Dashboard → SQL Editor**.
2. Run migrations in chronological order:
   - `supabase/migrations/202612160001_phase1_core.sql` (`profiles`, `employees`, `role_permissions`, `company_settings`, `activity_logs`, storage bucket & RLS)
   - `supabase/migrations/202612160002_phase2_leads_followups_calling.sql` (`leads`, `lead_assignments`, `followups`, `call_logs`, duplicate mobile RPC & RLS)
   - `supabase/migrations/202612160003_email_otp.sql` (`email_otp_codes` for 6-digit Email OTP & password reset)
   - `supabase/migrations/202612160004_phase3_sales_customers_quotations_projects.sql` (`customers`, `sales_deals`, `quotations`, `quotation_items`, `projects`, `payments`, `convert_won_lead_to_customer` RPC)
   - `supabase/migrations/202612160005_phase4_hr_tasks.sql` (`attendance`, `leave_requests`, `salary_records`, `tasks`)
   - `supabase/migrations/202612160006_phase5_notifications.sql` (`notifications`)

### 3. Bootstrap Super Admin (Boss 1)
1. Open **Supabase Dashboard → Authentication → Users → Add user**.
2. Create Boss 1's email and password (enable **Auto Confirm User**).
3. Open `supabase/seed_bootstrap.sql`, update `v_email`, `v_name`, and `v_phone`, and run it in the **SQL Editor**.

### 4. Deploy Edge Functions & Company SMTP Secrets (Email OTP + Admin Management)
```bash
npx supabase login
npx supabase link --project-ref cudwfjztdlqzijgjxpae
npx supabase functions deploy manage-employee
npx supabase functions deploy email-otp --no-verify-jwt

# Set company SMTP credentials for 6-digit Email OTP (Login & Forgot Password):
npx supabase secrets set \
  SMTP_HOST="smtp.yourcompany.com" \
  SMTP_PORT="587" \
  SMTP_USER="noreply@yourcompany.com" \
  SMTP_PASS="your-smtp-app-password" \
  SMTP_FROM="TURZON SOLAR CRM <noreply@yourcompany.com>"
```
*(Supabase automatically injects `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` into deployed Edge Functions.)*

### 5. Local Development
```bash
npm install
npm run dev
```

### 6. Cloudflare Pages Deployment (Free)
1. Push repository to GitHub.
2. Create a Cloudflare Pages project connected to your GitHub repo:
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
3. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Cloudflare Pages → **Settings → Environment variables**.

---

## Documentation
- [System Architecture](docs/ARCHITECTURE.md)
- [Free-Tier Limitations](docs/FREE_TIER_LIMITATIONS.md)
- [Manual Backup & Restore Guide](docs/BACKUP_AND_RESTORE.md)
