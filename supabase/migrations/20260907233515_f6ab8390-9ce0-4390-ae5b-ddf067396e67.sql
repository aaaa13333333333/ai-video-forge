ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS video_path text;
ALTER TABLE public.clips ADD COLUMN IF NOT EXISTS video_path text;