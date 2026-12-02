-- Proposed DB Migration (V7 4R-B — NOT applied to Production Supabase)
-- Purpose: Extend user_ai_credentials for multi-provider BYOK configuration
-- (providerMode, base_url, model_id, manual_model_id) while keeping API keys AES-256-GCM encrypted.

BEGIN;

ALTER TABLE IF EXISTS public.user_ai_credentials
  ADD COLUMN IF NOT EXISTS provider_mode text NOT NULL DEFAULT 'official' CHECK (provider_mode IN ('official', 'custom')),
  ADD COLUMN IF NOT EXISTS base_url text NULL,
  ADD COLUMN IF NOT EXISTS model_id text NULL,
  ADD COLUMN IF NOT EXISTS manual_model_id text NULL;

COMMIT;
