# TURZON SOLAR CRM — Zero-Cost Free-Tier Limitations & Operational Guide

**Client:** TURZON SOLAR  
**Developer:** SYQORVA TECHNOLOGIES  

This system is engineered to run at **₹0/month infrastructure cost** using free-tier services. Below are the exact operational limits to monitor as the business scales.

---

## 1. Supabase Free Tier Limits
| Resource | Free Tier Allowance | Impact & Mitigation in TURZON SOLAR CRM |
|---|---|---|
| **Database Size** | 500 MB PostgreSQL | Sufficient for ~200,000+ leads/follow-ups. Avoid storing raw files in DB; use Storage or external links. |
| **Project Inactivity** | Pauses after **7 days** of zero API/DB traffic | Daily CRM usage by calling/sales staff keeps the database active automatically. |
| **File Storage** | 1 GB total, 50 MB max file size | Enforce client-side image compression and a 5 MB max upload limit for site photos & quotation PDFs. |
| **Egress (Bandwidth)** | 5 GB / month | Use paginated queries (25–50 rows/page), avoid `select('*')` on heavy lists, and generate Quotation PDFs client-side via browser print/PDF engine instead of storing duplicate PDFs. |
| **Auth MAUs** | 50,000 Monthly Active Users | More than sufficient for internal company staff. |
| **Edge Functions** | 500,000 invocations / month | Used only for Admin employee provisioning/role/password operations (`manage-employee`). |
| **Automated Backups** | **NOT included** on Free Tier | Follow `docs/BACKUP_AND_RESTORE.md` weekly manual SQL/CSV export routine. |

---

## 2. Authentication & Messaging Constraints (₹0 Budget)
- **Phone OTP Disabled:** Supabase Phone OTP requires a paid SMS provider (Twilio, MessageBird, Vonage). Therefore, Phone OTP is intentionally omitted; all employees sign in via **Email & Password** created by the Super Admin.
- **Email Rate Limit:** Supabase's built-in SMTP allows **2–4 emails/hour** for password resets. For instant password resets without hitting SMTP limits, Super Admin can reset an employee's temporary password directly via the Employee Management console (`manage-employee` Edge Function).
- **WhatsApp / Click-to-Call:** No paid WhatsApp Business API or VoIP dialer is used. Calling uses native `tel:` links (works on Android/iPhone/desktop softphones) and WhatsApp uses `https://wa.me/` deep links. Call outcomes are logged manually in CRM (`call_logs` / `followups`) without unauthorized audio recording.

---

## 3. Cloudflare Pages Free Tier Limits
| Resource | Free Tier Allowance | Notes |
|---|---|---|
| **Hosting Subdomain** | `*.pages.dev` (free SSL) | No custom paid domain required. |
| **Builds** | 500 builds / month | Auto-deploys on push to GitHub `main`. |
| **Bandwidth** | Unlimited | Static React + Vite SPA assets served globally via Cloudflare CDN. |
| **SPA Routing** | Requires `public/_redirects` (`/* /index.html 200`) | Included in repository so deep links work on refresh. |

---

## 4. GitHub Free Tier
- Unlimited private repositories for source code & database migration history.
- Keep `.env.local` out of Git (enforced via `.gitignore`).
