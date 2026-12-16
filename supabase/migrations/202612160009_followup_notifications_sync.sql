-- ============================================================================
-- TURZON SOLAR CRM — Automatic Overdue & Due Follow-up Notifications Sync
-- Ensures overdue follow-ups and lead call reminders automatically create
-- deduplicated in-app notifications (and trigger mobile/browser alerts).
-- ============================================================================

ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS source_key text;

CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_recipient_source_key
  ON public.notifications (recipient_id, source_key)
  WHERE source_key IS NOT NULL;

CREATE OR REPLACE FUNCTION public.sync_my_followup_notifications()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid;
  v_prof public.profiles%ROWTYPE;
  v_today text;
  v_count integer := 0;
  v_row_count integer := 0;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('inserted', 0);
  END IF;

  SELECT * INTO v_prof
  FROM public.profiles
  WHERE id = v_uid;

  IF NOT FOUND OR NOT v_prof.is_active THEN
    RETURN jsonb_build_object('inserted', 0);
  END IF;

  v_today := to_char(now() AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD');

  -- 1. Overdue scheduled follow-ups
  INSERT INTO public.notifications (
    recipient_id,
    category,
    title,
    message,
    link_path,
    source_key
  )
  SELECT
    v_uid,
    'followup_overdue',
    'Overdue Follow-up: ' || f.customer_name,
    'Scheduled follow-up call (' ||
      to_char(COALESCE(f.next_followup_at, f.followup_at) AT TIME ZONE 'Asia/Kolkata', 'DD Mon, HH12:MI AM') ||
      ') is overdue. Tap to call & update.',
    '/followups',
    'followup_overdue:' || f.id::text || ':' || v_today
  FROM public.followups f
  WHERE f.status = 'scheduled'
    AND COALESCE(f.next_followup_at, f.followup_at) <= now()
    AND (
      f.employee_id = v_uid
      OR v_prof.role IN ('super_admin', 'admin')
    )
  ON CONFLICT (recipient_id, source_key) WHERE source_key IS NOT NULL DO NOTHING;

  GET DIAGNOSTICS v_row_count = ROW_COUNT;
  v_count := v_count + v_row_count;

  -- 2. Leads with overdue next_followup_at (active leads not yet won/lost)
  INSERT INTO public.notifications (
    recipient_id,
    category,
    title,
    message,
    link_path,
    source_key
  )
  SELECT
    v_uid,
    'lead_followup_overdue',
    'Missed Call Follow-up: ' || l.customer_name,
    COALESCE(l.lead_code, 'Lead') || ' (' || l.mobile_number || ') follow-up was due at ' ||
      to_char(l.next_followup_at AT TIME ZONE 'Asia/Kolkata', 'DD Mon, HH12:MI AM') || '.',
    '/leads/' || l.id::text,
    'lead_followup_overdue:' || l.id::text || ':' || v_today
  FROM public.leads l
  WHERE l.next_followup_at IS NOT NULL
    AND l.next_followup_at <= now()
    AND l.lead_status NOT IN ('won', 'lost', 'not_interested')
    AND (
      l.assigned_calling_id = v_uid
      OR l.assigned_sales_id = v_uid
      OR v_prof.role IN ('super_admin', 'admin')
    )
  ON CONFLICT (recipient_id, source_key) WHERE source_key IS NOT NULL DO NOTHING;

  GET DIAGNOSTICS v_row_count = ROW_COUNT;
  v_count := v_count + v_row_count;

  -- 3. Upcoming follow-up reminder (due within next 15 minutes)
  INSERT INTO public.notifications (
    recipient_id,
    category,
    title,
    message,
    link_path,
    source_key
  )
  SELECT
    v_uid,
    'followup_due',
    'Call Reminder: ' || f.customer_name,
    'Follow-up call scheduled at ' ||
      to_char(COALESCE(f.next_followup_at, f.followup_at) AT TIME ZONE 'Asia/Kolkata', 'HH12:MI AM') || '.',
    '/followups',
    'followup_due:' || f.id::text || ':' || v_today
  FROM public.followups f
  WHERE f.status = 'scheduled'
    AND COALESCE(f.next_followup_at, f.followup_at) > now()
    AND COALESCE(f.next_followup_at, f.followup_at) <= now() + interval '15 minutes'
    AND (
      f.employee_id = v_uid
      OR v_prof.role IN ('super_admin', 'admin')
    )
  ON CONFLICT (recipient_id, source_key) WHERE source_key IS NOT NULL DO NOTHING;

  GET DIAGNOSTICS v_row_count = ROW_COUNT;
  v_count := v_count + v_row_count;

  RETURN jsonb_build_object('inserted', v_count);
END;
$$;

REVOKE ALL ON FUNCTION public.sync_my_followup_notifications() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sync_my_followup_notifications() TO authenticated;
