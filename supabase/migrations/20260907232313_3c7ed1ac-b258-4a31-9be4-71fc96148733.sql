CREATE TABLE public.brand_kits (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE UNIQUE,
  brand_name TEXT,
  primary_color TEXT DEFAULT '#FFD400',
  secondary_color TEXT DEFAULT '#0A0A0A',
  display_font TEXT DEFAULT 'Archivo Black',
  caption_font TEXT DEFAULT 'Space Grotesk',
  caption_style TEXT DEFAULT 'Mr Clipper Bold',
  watermark_position TEXT DEFAULT 'Bottom right',
  watermark_opacity INT DEFAULT 70,
  logo_path TEXT,
  intro_text TEXT,
  outro_text TEXT,
  default_voice TEXT DEFAULT 'Male',
  default_style TEXT DEFAULT 'Motivational',
  default_platform TEXT DEFAULT 'TikTok',
  meta JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.brand_kits TO authenticated;
GRANT ALL ON public.brand_kits TO service_role;
ALTER TABLE public.brand_kits ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own brand kit" ON public.brand_kits FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER brand_kits_touch BEFORE UPDATE ON public.brand_kits FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.scheduled_posts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  project_id UUID REFERENCES public.projects ON DELETE SET NULL,
  clip_id UUID REFERENCES public.clips ON DELETE SET NULL,
  title TEXT NOT NULL,
  platform TEXT NOT NULL DEFAULT 'TikTok',
  scheduled_for DATE NOT NULL,
  scheduled_time TIME,
  status TEXT NOT NULL DEFAULT 'Draft',
  campaign TEXT,
  series TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.scheduled_posts TO authenticated;
GRANT ALL ON public.scheduled_posts TO service_role;
ALTER TABLE public.scheduled_posts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own scheduled posts" ON public.scheduled_posts FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER scheduled_posts_touch BEFORE UPDATE ON public.scheduled_posts FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE INDEX scheduled_posts_user_date_idx ON public.scheduled_posts (user_id, scheduled_for);