ALTER TABLE public.clips
  ADD COLUMN IF NOT EXISTS viral_score integer,
  ADD COLUMN IF NOT EXISTS scores jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS hooks jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS structure text,
  ADD COLUMN IF NOT EXISTS speaker text,
  ADD COLUMN IF NOT EXISTS platform_meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'selected';

CREATE TABLE IF NOT EXISTS public.clip_candidates (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  start_s numeric NOT NULL DEFAULT 0,
  end_s numeric NOT NULL DEFAULT 0,
  hook text,
  title text,
  viral_score integer,
  scores jsonb NOT NULL DEFAULT '{}'::jsonb,
  reject_reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS clip_candidates_project_idx ON public.clip_candidates(project_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.clip_candidates TO authenticated;
GRANT ALL ON public.clip_candidates TO service_role;
ALTER TABLE public.clip_candidates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own clip candidates" ON public.clip_candidates FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS public.clipping_settings (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects(id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT 'My settings',
  is_preset boolean NOT NULL DEFAULT false,
  is_default boolean NOT NULL DEFAULT false,
  settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS clipping_settings_user_idx ON public.clipping_settings(user_id);
CREATE UNIQUE INDEX IF NOT EXISTS clipping_settings_project_idx ON public.clipping_settings(project_id) WHERE project_id IS NOT NULL;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.clipping_settings TO authenticated;
GRANT ALL ON public.clipping_settings TO service_role;
ALTER TABLE public.clipping_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own clipping settings" ON public.clipping_settings FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.update_updated_at_column() RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$ LANGUAGE plpgsql SET search_path = public;

DROP TRIGGER IF EXISTS clipping_settings_updated_at ON public.clipping_settings;
CREATE TRIGGER clipping_settings_updated_at BEFORE UPDATE ON public.clipping_settings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();