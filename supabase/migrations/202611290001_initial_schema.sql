-- =============================================================================
-- Custom Watermark Web App — Initial PostgreSQL / Supabase Migration
-- Tables: profiles, watermarks, user_settings, results
-- Security: Strict RLS (auth.uid() = user_id), automatic triggers, quota RPC
-- =============================================================================

-- 1. Helper trigger function to keep updated_at fresh
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 2. public.profiles
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  display_name text,
  avatar_url text,
  storage_quota_bytes bigint NOT NULL DEFAULT 262144000 CHECK (storage_quota_bytes > 0),
  max_presets integer NOT NULL DEFAULT 20 CHECK (max_presets > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. public.watermarks (Preset Watermark metadata)
CREATE TABLE IF NOT EXISTS public.watermarks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 80),
  storage_key text NOT NULL UNIQUE CHECK (storage_key LIKE ('watermarks/' || user_id::text || '/%')),
  mime_type text NOT NULL CHECK (mime_type IN ('image/png', 'image/jpeg', 'image/webp')),
  file_size_bytes bigint NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 10485760),
  width integer NOT NULL CHECK (width > 0),
  height integer NOT NULL CHECK (height > 0),
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_watermarks_user_created
  ON public.watermarks (user_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_watermarks_single_default
  ON public.watermarks (user_id)
  WHERE is_default = true;

CREATE TRIGGER trg_watermarks_updated_at
  BEFORE UPDATE ON public.watermarks
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. public.user_settings
CREATE TABLE IF NOT EXISTS public.user_settings (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  theme text NOT NULL DEFAULT 'system' CHECK (theme IN ('light', 'dark', 'system')),
  auto_save_results boolean NOT NULL DEFAULT false,
  default_watermark_id uuid REFERENCES public.watermarks(id) ON DELETE SET NULL,
  default_mode text NOT NULL DEFAULT 'single' CHECK (default_mode IN ('single', 'tiling')),
  default_position_preset text NOT NULL DEFAULT 'bottom-right'
    CHECK (default_position_preset IN ('top-left', 'top-right', 'center', 'bottom-left', 'bottom-right', 'custom')),
  default_x_ratio numeric(6,4) NOT NULL DEFAULT 0.9000 CHECK (default_x_ratio >= 0 AND default_x_ratio <= 1),
  default_y_ratio numeric(6,4) NOT NULL DEFAULT 0.9000 CHECK (default_y_ratio >= 0 AND default_y_ratio <= 1),
  default_scale_percent numeric(5,2) NOT NULL DEFAULT 20.00 CHECK (default_scale_percent BETWEEN 5 AND 100),
  default_opacity integer NOT NULL DEFAULT 75 CHECK (default_opacity BETWEEN 0 AND 100),
  default_margin_percent numeric(5,2) NOT NULL DEFAULT 4.00 CHECK (default_margin_percent BETWEEN 0 AND 20),
  default_rotation_deg numeric(5,2) NOT NULL DEFAULT 0.00 CHECK (default_rotation_deg BETWEEN -180 AND 180),
  default_tile_spacing_percent numeric(5,2) NOT NULL DEFAULT 25.00 CHECK (default_tile_spacing_percent BETWEEN 5 AND 100),
  default_image_format text NOT NULL DEFAULT 'png' CHECK (default_image_format IN ('jpg', 'png', 'webp')),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_user_settings_updated_at
  BEFORE UPDATE ON public.user_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. public.results (Riwayat Hasil Watermark with 30-day retention)
CREATE TABLE IF NOT EXISTS public.results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  watermark_id uuid REFERENCES public.watermarks(id) ON DELETE SET NULL,
  media_type text NOT NULL CHECK (media_type IN ('image', 'video')),
  original_filename text NOT NULL CHECK (char_length(original_filename) BETWEEN 1 AND 255),
  output_format text NOT NULL CHECK (output_format IN ('jpg', 'png', 'webp', 'mp4')),
  mime_type text NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp', 'video/mp4')),
  storage_key text NOT NULL UNIQUE CHECK (storage_key LIKE ('results/' || user_id::text || '/%')),
  thumbnail_storage_key text UNIQUE CHECK (thumbnail_storage_key IS NULL OR thumbnail_storage_key LIKE ('thumbnails/' || user_id::text || '/%')),
  file_size_bytes bigint NOT NULL CHECK (file_size_bytes > 0),
  thumbnail_size_bytes bigint NOT NULL DEFAULT 0 CHECK (thumbnail_size_bytes >= 0),
  width integer CHECK (width IS NULL OR width > 0),
  height integer CHECK (height IS NULL OR height > 0),
  duration_seconds numeric(10,2) CHECK (duration_seconds IS NULL OR duration_seconds >= 0),
  config_snapshot jsonb NOT NULL,
  status text NOT NULL DEFAULT 'ready' CHECK (status IN ('pending_upload', 'ready', 'expired', 'deleted')),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '30 days')
);

CREATE INDEX IF NOT EXISTS idx_results_user_created
  ON public.results (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_results_expires_ready
  ON public.results (expires_at)
  WHERE status = 'ready';

-- 6. Automatic profile + default settings provisioning for new Supabase Auth users
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, display_name, avatar_url)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', NEW.raw_user_meta_data ->> 'name'),
    NEW.raw_user_meta_data ->> 'avatar_url'
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_settings (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 7. Quota usage aggregation RPC
CREATE OR REPLACE FUNCTION public.get_user_storage_usage(p_user_id uuid)
RETURNS TABLE (used_bytes bigint, preset_count integer)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    COALESCE((SELECT SUM(file_size_bytes) FROM public.watermarks WHERE user_id = p_user_id), 0)::bigint
    + COALESCE((SELECT SUM(file_size_bytes + thumbnail_size_bytes) FROM public.results WHERE user_id = p_user_id AND status IN ('pending_upload', 'ready')), 0)::bigint AS used_bytes,
    COALESCE((SELECT COUNT(*) FROM public.watermarks WHERE user_id = p_user_id), 0)::integer AS preset_count;
$$;

-- 8. Row Level Security (RLS) — strict per-user isolation on SELECT/INSERT/UPDATE/DELETE
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.watermarks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.results ENABLE ROW LEVEL SECURITY;

-- profiles
CREATE POLICY "profiles_select_own" ON public.profiles
  FOR SELECT USING (auth.uid() = id);
CREATE POLICY "profiles_insert_own" ON public.profiles
  FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
CREATE POLICY "profiles_delete_own" ON public.profiles
  FOR DELETE USING (auth.uid() = id);

-- user_settings
CREATE POLICY "user_settings_select_own" ON public.user_settings
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "user_settings_insert_own" ON public.user_settings
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "user_settings_update_own" ON public.user_settings
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "user_settings_delete_own" ON public.user_settings
  FOR DELETE USING (auth.uid() = user_id);

-- watermarks
CREATE POLICY "watermarks_select_own" ON public.watermarks
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "watermarks_insert_own" ON public.watermarks
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "watermarks_update_own" ON public.watermarks
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "watermarks_delete_own" ON public.watermarks
  FOR DELETE USING (auth.uid() = user_id);

-- results
CREATE POLICY "results_select_own" ON public.results
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "results_insert_own" ON public.results
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "results_update_own" ON public.results
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "results_delete_own" ON public.results
  FOR DELETE USING (auth.uid() = user_id);

-- 9. Private Supabase Storage bucket fallback & RLS isolation policies
INSERT INTO storage.buckets (id, name, public)
VALUES ('custom-watermark-private', 'custom-watermark-private', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "storage_select_own_prefix" ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'custom-watermark-private'
    AND (storage.foldername(name))[1] IN ('watermarks', 'results', 'thumbnails')
    AND (storage.foldername(name))[2] = auth.uid()::text
  );

CREATE POLICY "storage_insert_own_prefix" ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'custom-watermark-private'
    AND (storage.foldername(name))[1] IN ('watermarks', 'results', 'thumbnails')
    AND (storage.foldername(name))[2] = auth.uid()::text
  );

CREATE POLICY "storage_update_own_prefix" ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'custom-watermark-private'
    AND (storage.foldername(name))[1] IN ('watermarks', 'results', 'thumbnails')
    AND (storage.foldername(name))[2] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'custom-watermark-private'
    AND (storage.foldername(name))[1] IN ('watermarks', 'results', 'thumbnails')
    AND (storage.foldername(name))[2] = auth.uid()::text
  );

CREATE POLICY "storage_delete_own_prefix" ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'custom-watermark-private'
    AND (storage.foldername(name))[1] IN ('watermarks', 'results', 'thumbnails')
    AND (storage.foldername(name))[2] = auth.uid()::text
  );
