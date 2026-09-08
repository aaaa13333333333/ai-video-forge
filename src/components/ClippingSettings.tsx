import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button, Card, ChipGroup, Field } from "@/components/ui-kit";
import {
  AI_AUTO,
  CLIP_MODES,
  DEFAULT_SETTINGS,
  DEFAULT_WEIGHTS,
  FACTOR_LABELS,
  PRESETS,
  PRIORITIES,
  STRUCTURES,
  normalizeWeights,
  type ClipSettings,
  type ScoreFactor,
} from "@/lib/clip-settings";
import { optimizeSettingsWithAi, saveClipSettings } from "@/lib/clipping.functions";

/** Features that need infrastructure this app does not have yet. Shown honestly, never faked. */
const UNAVAILABLE = [
  {
    name: "YouTube / TikTok / Instagram link import",
    why: "Those platforms do not allow downloading someone's video through their API. Save the file yourself and upload it — direct video-file links (MP4, MOV, WebM) do import.",
  },
  {
    name: "Frame-level face and object tracking reframe",
    why: "Needs a GPU video service. Today clips are centre-cropped to your chosen ratio with AI-planned framing notes.",
  },
  {
    name: "4K export and server-side rendering farm",
    why: "Rendering happens in your browser, so 720p and 1080p are the practical ceiling.",
  },
  {
    name: "Voice dubbing and speaker-preserving translation",
    why: "Captions and metadata translate today; cloned-voice dubbing needs a dubbing provider.",
  },
];

type Props = {
  settings: ClipSettings;
  onChange: (next: ClipSettings) => void;
  projectId?: string;
};

export function ClippingSettings({ settings, onChange, projectId }: Props) {
  const [mode, setMode] = useState<"basic" | "advanced">("basic");
  const [busy, setBusy] = useState(false);
  const save = useServerFn(saveClipSettings);
  const optimize = useServerFn(optimizeSettingsWithAi);

  const set = <K extends keyof ClipSettings>(key: K, value: ClipSettings[K]) =>
    onChange({ ...settings, [key]: value });
  const toggle = (key: "priorities" | "structures" | "platforms" | "hookAngles", v: string) => {
    const list = settings[key];
    set(key, list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  };

  const setWeight = (factor: ScoreFactor, value: number) =>
    set("weights", normalizeWeights({ ...settings.weights, [factor]: value }));

  const runSave = async (asPreset?: string) => {
    setBusy(true);
    try {
      await save({
        data: {
          settings: settings as unknown as Record<string, unknown>,
          ...(projectId ? { projectId } : {}),
          ...(asPreset ? { asPreset } : {}),
        },
      });
      toast.success(asPreset ? `Saved preset “${asPreset}”` : "Settings saved");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save");
    } finally {
      setBusy(false);
    }
  };

  const runOptimize = async () => {
    setBusy(true);
    try {
      const r = await optimize({ data: projectId ? { projectId } : {} });
      onChange(r.settings as ClipSettings);
      toast.success(r.explanation);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not optimise");
    } finally {
      setBusy(false);
    }
  };

  const weightTotal = Object.values(settings.weights).reduce((a, b) => a + b, 0);

  return (
    <Card className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg">✂️ Clipping settings</h2>
        <ChipGroup
          options={["basic", "advanced"]}
          value={mode}
          onChange={(v) => setMode(v as "basic" | "advanced")}
        />
      </div>

      <Field label="Clip mode">
        <ChipGroup options={CLIP_MODES} value={settings.mode} onChange={(v) => set("mode", v)} />
      </Field>

      <Field label="Automation level">
        <ChipGroup
          options={["Manual", "Assisted", "Automatic", "Auto-Pilot"]}
          value={settings.automation}
          onChange={(v) => set("automation", v)}
        />
      </Field>

      <Field label="How many clips">
        <ChipGroup
          options={["ai", "1", "3", "5", "10", "20", "30", "50"]}
          value={String(settings.clipCount)}
          onChange={(v) => set("clipCount", v === "ai" ? "ai" : Number(v))}
        />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Slider
          label={`Minimum quality — ${settings.minQuality}`}
          value={settings.minQuality}
          onChange={(v) => set("minQuality", v)}
        />
        <Slider
          label={`Minimum viral score — ${settings.minViral}`}
          value={settings.minViral}
          onChange={(v) => set("minViral", v)}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Shortest clip">
          <ChipGroup
            options={["5", "10", "15", "20", "30"]}
            value={String(settings.minDuration)}
            onChange={(v) => set("minDuration", Number(v))}
          />
        </Field>
        <Field label="Longest clip">
          <ChipGroup
            options={["15", "30", "45", "60", "90", "180"]}
            value={String(settings.maxDuration)}
            onChange={(v) => set("maxDuration", Number(v))}
          />
        </Field>
      </div>

      <Field label="Format">
        <ChipGroup
          options={["9:16", "1:1", "4:5", "16:9"]}
          value={settings.ratio}
          onChange={(v) => set("ratio", v)}
        />
      </Field>

      <Field label="Captions">
        <ChipGroup
          options={["None", "Minimal", "Standard", "Dynamic", "Viral", AI_AUTO]}
          value={settings.captions}
          onChange={(v) => set("captions", v)}
        />
      </Field>

      <Field label="What should Mr Clipper look for?">
        <ChipGroup
          options={PRIORITIES}
          value={settings.priorities}
          onChange={(v) => toggle("priorities", v)}
        />
      </Field>

      <div>
        <label className="mb-2 block text-sm font-semibold" htmlFor="ai-instruction">
          Tell Mr Clipper what to find
        </label>
        <textarea
          id="ai-instruction"
          rows={2}
          value={settings.instruction}
          onChange={(e) => set("instruction", e.target.value)}
          placeholder="Find the most controversial statements about AI…"
          className="w-full rounded-xl border border-input bg-background px-4 py-3 outline-none placeholder:text-muted-foreground focus:border-primary"
        />
      </div>

      {mode === "advanced" && (
        <div className="space-y-6 border-t border-border pt-6">
          <Field label="Discovery mode">
            <ChipGroup
              options={[AI_AUTO, "Conservative", "Balanced", "Aggressive", "Maximum"]}
              value={settings.discovery}
              onChange={(v) => set("discovery", v)}
            />
          </Field>
          <Field label="Length strategy">
            <ChipGroup
              options={["Fixed", "Flexible", "AI Optimized"]}
              value={settings.lengthStrategy}
              onChange={(v) => set("lengthStrategy", v)}
            />
          </Field>
          <Field label="Clip structure">
            <ChipGroup
              options={STRUCTURES}
              value={settings.structures}
              onChange={(v) => toggle("structures", v)}
            />
          </Field>
          <Field label="🪝 Hook strength">
            <ChipGroup
              options={["Low", "Medium", "High", AI_AUTO]}
              value={settings.hookStrength}
              onChange={(v) => set("hookStrength", v)}
            />
          </Field>
          <Field label="Hook angles">
            <ChipGroup
              options={[
                "Curiosity",
                "Emotion",
                "Shock",
                "Surprise",
                "Authority",
                "Controversy",
                "Question",
                "Bold Statement",
              ]}
              value={settings.hookAngles}
              onChange={(v) => toggle("hookAngles", v)}
            />
          </Field>
          <Field label="Hook variations per clip">
            <ChipGroup
              options={["1", "3", "5"]}
              value={String(settings.hookVariations)}
              onChange={(v) => set("hookVariations", Number(v))}
            />
          </Field>
          <Field label="📈 Pacing">
            <ChipGroup
              options={["Slow", "Natural", "Fast", "Very Fast", AI_AUTO]}
              value={settings.pacing}
              onChange={(v) => set("pacing", v)}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Remove dead moments">
              <ChipGroup
                options={["OFF", "Low", "Medium", "High", AI_AUTO]}
                value={settings.removeDead}
                onChange={(v) => set("removeDead", v)}
              />
            </Field>
            <Field label="Remove filler words">
              <ChipGroup
                options={["OFF", "Light", "Aggressive", AI_AUTO]}
                value={settings.removeFillers}
                onChange={(v) => set("removeFillers", v)}
              />
            </Field>
          </div>
          <Field label="🎙 Speaker focus">
            <ChipGroup
              options={[
                AI_AUTO,
                "Detect All Speakers",
                "Focus Main Speaker",
                "Focus Speaker 1",
                "Focus Speaker 2",
                "Balance Speakers",
              ]}
              value={settings.speakerFocus}
              onChange={(v) => set("speakerFocus", v)}
            />
          </Field>
          <Field label="💬 Caption animation">
            <ChipGroup
              options={["None", "Fade", "Pop", "Word-by-word", "Kinetic", AI_AUTO]}
              value={settings.captionAnimation}
              onChange={(v) => set("captionAnimation", v)}
            />
          </Field>
          <Field label="🎞 AI B-roll">
            <ChipGroup
              options={["OFF", "Light", "Medium", "Heavy", AI_AUTO]}
              value={settings.broll}
              onChange={(v) => set("broll", v)}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="🔊 Voice enhancement">
              <ChipGroup
                options={["OFF", "ON", AI_AUTO]}
                value={settings.audioEnhance}
                onChange={(v) => set("audioEnhance", v)}
              />
            </Field>
            <Field label="Silence removal">
              <ChipGroup
                options={["OFF", "Low", "Medium", "High", AI_AUTO]}
                value={settings.silence}
                onChange={(v) => set("silence", v)}
              />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="✨ Video enhancement">
              <ChipGroup
                options={["Original", "Natural", "Enhanced", AI_AUTO]}
                value={settings.enhancement}
                onChange={(v) => set("enhancement", v)}
              />
            </Field>
            <Field label="🎬 Transitions">
              <ChipGroup
                options={["None", "Minimal", "Smooth", "Dynamic", AI_AUTO]}
                value={settings.transitions}
                onChange={(v) => set("transitions", v)}
              />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="⚡ AI effects">
              <ChipGroup
                options={["None", "Minimal", "Viral", "Dynamic", AI_AUTO]}
                value={settings.effects}
                onChange={(v) => set("effects", v)}
              />
            </Field>
            <Field label="⏩ Smart speed">
              <ChipGroup
                options={["0.75×", "1.0×", "1.05×", "1.1×", "1.15×", "1.2×", AI_AUTO]}
                value={settings.speed}
                onChange={(v) => set("speed", v)}
              />
            </Field>
          </div>
          <Field label="📱 Platforms">
            <ChipGroup
              options={[
                "TikTok",
                "YouTube Shorts",
                "Instagram Reels",
                "Facebook Reels",
                "LinkedIn",
                "X",
              ]}
              value={settings.platforms}
              onChange={(v) => toggle("platforms", v)}
            />
          </Field>
          <Field label="🎞 Export quality">
            <ChipGroup
              options={["Fast", "High Quality", "Ultra"]}
              value={settings.quality}
              onChange={(v) => set("quality", v)}
            />
          </Field>

          <div className="space-y-3 rounded-xl bg-surface-2 p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                🔥 Viral score weights
              </h3>
              <span className="text-xs text-muted-foreground">Total {weightTotal}%</span>
            </div>
            {(Object.keys(FACTOR_LABELS) as ScoreFactor[]).map((f) => (
              <div key={f} className="flex items-center gap-3 text-sm">
                <span className="w-40 shrink-0 text-muted-foreground">{FACTOR_LABELS[f]}</span>
                <input
                  type="range"
                  min={0}
                  max={40}
                  value={settings.weights[f]}
                  onChange={(e) => setWeight(f, Number(e.target.value))}
                  className="flex-1 accent-[var(--color-primary,#facc15)]"
                />
                <span className="w-10 text-right font-mono text-xs">{settings.weights[f]}%</span>
              </div>
            ))}
            <button
              className="text-xs text-primary underline"
              onClick={() => set("weights", { ...DEFAULT_WEIGHTS })}
            >
              Reset to AI balanced
            </button>
          </div>
        </div>
      )}

      <Field label="Presets">
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.name}
              onClick={() => onChange({ ...settings, ...p.settings } as ClipSettings)}
              className="chip-base text-muted-foreground hover:bg-secondary hover:text-foreground"
            >
              {p.emoji} {p.name}
            </button>
          ))}
        </div>
      </Field>

      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={busy} onClick={runOptimize}>
          ✨ Optimise settings with AI
        </Button>
        <Button variant="outline" disabled={busy} onClick={() => runSave()}>
          Save as my defaults
        </Button>
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => {
            const name = window.prompt("Preset name");
            if (name) void runSave(name);
          }}
        >
          Save as preset
        </Button>
        <Button variant="ghost" onClick={() => onChange({ ...DEFAULT_SETTINGS })}>
          Reset settings
        </Button>
      </div>

      <details className="rounded-xl bg-surface-2 p-4 text-sm">
        <summary className="cursor-pointer font-semibold">Not available yet — and why</summary>
        <ul className="mt-3 space-y-2 text-muted-foreground">
          {UNAVAILABLE.map((u) => (
            <li key={u.name}>
              <span className="text-foreground">{u.name}</span> — {u.why}
            </li>
          ))}
        </ul>
      </details>
    </Card>
  );
}

function Slider({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <div className="mb-2 text-sm font-semibold">{label}</div>
      <input
        type="range"
        min={0}
        max={100}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full"
      />
    </div>
  );
}
