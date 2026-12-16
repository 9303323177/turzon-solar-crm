-- ============================================================================
-- TURZON SOLAR CRM — Zero-Cost Google Drive / Google Sheets Sync Config
-- ============================================================================

ALTER TABLE public.company_settings
  ADD COLUMN IF NOT EXISTS google_sheets_webhook_url text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS last_sheets_sync_at timestamptz;
