import { useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  FlipHorizontal2,
  FlipVertical2,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  ASPECT_RATIOS,
  EFFECT_PRESETS,
  FILTER_PRESETS,
  SWATCH_COLORS,
  TEXT_ANIMATIONS,
  TRANSITION_PRESETS,
} from '../data/presets';
import { formatShortDuration } from '../engine/timecode';
import {
  DEFAULT_COLOR_GRADE,
  DEFAULT_CROP,
  type BlendModeType,
  type EqPresetId,
  type InspectorTab,
  type ProjectState,
  type TimelineClip,
} from '../types/editor';

interface InspectorPanelProps {
  project: ProjectState;
  selectedClip: TimelineClip | null;
  totalDuration: number;
  onUpdateClip: (
    clipId: string,
    patch: Partial<TimelineClip> | ((c: TimelineClip) => TimelineClip),
    skipHistory?: boolean
  ) => void;
  onUpdateProject: (
    patch: Partial<Pick<ProjectState, 'name' | 'aspectRatio' | 'fps' | 'backgroundColor'>>
  ) => void;
  onDeleteClip: (clipId: string) => void;
  onDetachAudio: (clipId: string) => void;
  onOpenExport: () => void;
}

function SliderRow({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  onChange,
  onCommit,
  defaultValue,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (v: number) => void;
  onCommit?: (v: number) => void;
  defaultValue?: number;
}) {
  return (
    <div className="flex flex-col gap-1" onDoubleClick={() => defaultValue !== undefined && onCommit?.(defaultValue)}>
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-[#a1a1aa]">{label}</span>
        <span className="font-mono text-[#ededef] tabular-nums">
          {Number.isInteger(step) ? Math.round(value) : value.toFixed(step < 0.1 ? 2 : 1)}
          {unit}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        onPointerUp={(e) => onCommit?.(parseFloat((e.target as HTMLInputElement).value))}
        onKeyUp={(e) => {
          if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) {
            onCommit?.(parseFloat((e.target as HTMLInputElement).value));
          }
        }}
        className="studio-slider"
      />
    </div>
  );
}

export function InspectorPanel({
  project,
  selectedClip,
  totalDuration,
  onUpdateClip,
  onUpdateProject,
  onDeleteClip,
  onDetachAudio,
  onOpenExport,
}: InspectorPanelProps) {
  const [tab, setTab] = useState<InspectorTab>('basic');

  if (!selectedClip) {
    return (
      <aside className="hidden h-full w-[280px] shrink-0 flex-col border-l border-white/[0.08] bg-[#141416] xl:flex">
        <div className="flex h-10 shrink-0 items-center justify-between border-b border-white/[0.06] px-3">
          <h2 className="text-[12px] font-medium text-[#ededef]">Project settings</h2>
        </div>
        <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-3.5">
          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-medium text-[#a1a1aa]">Project name</label>
            <input
              value={project.name}
              onChange={(e) => onUpdateProject({ name: e.target.value })}
              className="h-8 rounded-md border border-white/[0.08] bg-[#1a1a1d] px-2.5 text-[12px] text-[#ededef] focus:border-[#ef5b3a]/60 focus:outline-none caret-tally"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] font-medium text-[#a1a1aa]">Aspect ratio</span>
            <div className="grid grid-cols-2 gap-1.5">
              {ASPECT_RATIOS.map((ar) => (
                <button
                  key={ar.id}
                  type="button"
                  onClick={() => onUpdateProject({ aspectRatio: ar.id })}
                  className={`flex flex-col items-start rounded-md border px-2.5 py-2 text-left transition-colors ${
                    project.aspectRatio === ar.id
                      ? 'border-[#ef5b3a] bg-[#242020] text-[#ededef]'
                      : 'border-white/[0.08] bg-[#1a1a1d] text-[#a1a1aa] hover:border-white/[0.16] hover:text-[#ededef]'
                  }`}
                >
                  <span className="font-mono text-[12px] font-medium tabular-nums">
                    {ar.label}
                  </span>
                  <span className="text-[10px] text-[#8a8a93]">{ar.desc}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] font-medium text-[#a1a1aa]">Frame rate</span>
            <div className="grid grid-cols-3 gap-1">
              {([24, 30, 60] as const).map((fps) => (
                <button
                  key={fps}
                  type="button"
                  onClick={() => onUpdateProject({ fps })}
                  className={`h-7 rounded-md font-mono text-[11px] font-medium tabular-nums transition-colors ${
                    project.fps === fps
                      ? 'bg-[#2c2c31] text-[#ededef]'
                      : 'bg-[#1a1a1d] text-[#8a8a93] hover:text-[#ededef]'
                  }`}
                >
                  {fps} fps
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] font-medium text-[#a1a1aa]">Canvas backdrop</span>
            <div className="flex flex-wrap gap-1.5">
              {['#0d0d0e', '#000000', '#18181b', '#1c1917', '#0f172a', '#f5f2eb'].map(
                (color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => onUpdateProject({ backgroundColor: color })}
                    aria-label={`Set canvas background ${color}`}
                    className={`h-6 w-6 rounded-md border transition-transform ${
                      project.backgroundColor === color
                        ? 'border-[#ef5b3a] scale-105'
                        : 'border-white/20 hover:scale-105'
                    }`}
                    style={{ backgroundColor: color }}
                  />
                )
              )}
            </div>
          </div>

          <div className="h-px bg-white/[0.08]" />

          <dl className="grid grid-cols-2 gap-y-2 text-[11px]">
            <dt className="text-[#8a8a93]">Duration</dt>
            <dd className="text-right font-mono text-[#ededef] tabular-nums">
              {formatShortDuration(totalDuration)}
            </dd>
            <dt className="text-[#8a8a93]">Clips</dt>
            <dd className="text-right font-mono text-[#ededef] tabular-nums">
              {project.clips.length}
            </dd>
            <dt className="text-[#8a8a93]">Tracks</dt>
            <dd className="text-right font-mono text-[#ededef] tabular-nums">
              {project.tracks.length}
            </dd>
            <dt className="text-[#8a8a93]">Media assets</dt>
            <dd className="text-right font-mono text-[#ededef] tabular-nums">
              {project.assets.length}
            </dd>
          </dl>

          <button
            type="button"
            onClick={onOpenExport}
            className="mt-auto h-8 rounded-lg bg-[#ededef] text-[12px] font-medium text-[#0d0d0e] transition-colors hover:bg-white"
          >
            Export video
          </button>
        </div>
      </aside>
    );
  }

  const isVisual = selectedClip.kind === 'video' || selectedClip.kind === 'image';
  const isText = selectedClip.kind === 'text' && Boolean(selectedClip.textStyle);
  const isAudio = selectedClip.kind === 'audio';
  const isShape = selectedClip.kind === 'shape' && Boolean(selectedClip.shapeStyle);
  const isFilter = selectedClip.kind === 'filter';
  const isEffect = selectedClip.kind === 'effect';

  const patch = (p: Partial<TimelineClip>, skip = false) =>
    onUpdateClip(selectedClip.id, p, skip);

  const patchColor = (p: Partial<TimelineClip['color']>, skip = false) =>
    onUpdateClip(
      selectedClip.id,
      (c) => ({ ...c, color: { ...c.color, ...p } }),
      skip
    );

  const patchText = (
    p: Partial<NonNullable<TimelineClip['textStyle']>>,
    skip = false
  ) =>
    onUpdateClip(
      selectedClip.id,
      (c) => (c.textStyle ? { ...c, textStyle: { ...c.textStyle, ...p } } : c),
      skip
    );

  const patchShape = (
    p: Partial<NonNullable<TimelineClip['shapeStyle']>>,
    skip = false
  ) =>
    onUpdateClip(
      selectedClip.id,
      (c) => (c.shapeStyle ? { ...c, shapeStyle: { ...c.shapeStyle, ...p } } : c),
      skip
    );

  return (
    <aside className="hidden h-full w-[280px] shrink-0 flex-col border-l border-white/[0.08] bg-[#141416] xl:flex">
      {/* Header */}
      <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-white/[0.06] px-3">
        <div className="min-w-0">
          <h2 className="truncate text-[12px] font-medium text-[#ededef]">
            {selectedClip.name}
          </h2>
        </div>
        <button
          type="button"
          onClick={() => onDeleteClip(selectedClip.id)}
          title="Delete clip (Del)"
          aria-label="Delete selected clip"
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-[#8a8a93] transition-colors hover:bg-[#e5484d]/15 hover:text-[#e5484d]"
        >
          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
        </button>
      </div>

      {/* Sub-tabs for Video / Image clips */}
      {isVisual && (
        <div className="grid shrink-0 grid-cols-5 border-b border-white/[0.06] bg-[#111113] p-1">
          {([
            ['basic', 'Basic'],
            ['color', 'Color'],
            ['speed', 'Speed'],
            ['transition', 'Trans.'],
            ['mask', 'Crop'],
          ] as [InspectorTab, string][]).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`rounded py-1 text-[11px] font-medium transition-colors ${
                tab === id
                  ? 'bg-[#242428] text-[#ededef]'
                  : 'text-[#8a8a93] hover:text-[#ededef]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {/* Inspector Scroll Body */}
      <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-3.5">
        {/* VIDEO / IMAGE INSPECTOR */}
        {isVisual && tab === 'basic' && (
          <>
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-[#ededef]">Transform</span>
                <button
                  type="button"
                  onClick={() =>
                    patch({ x: 0, y: 0, scale: 1, rotation: 0, flipH: false, flipV: false })
                  }
                  className="flex items-center gap-1 text-[11px] text-[#8a8a93] hover:text-[#ededef]"
                >
                  <RotateCcw className="h-3 w-3" strokeWidth={1.5} />
                  <span>Reset</span>
                </button>
              </div>
              <SliderRow
                label="Scale"
                defaultValue={100}
                value={selectedClip.scale * 100}
                min={10}
                max={300}
                unit="%"
                onChange={(v) => patch({ scale: v / 100 }, true)}
                onCommit={(v) => patch({ scale: v / 100 }, false)}
              />
              <SliderRow
                label="Position X"
                defaultValue={0}
                value={selectedClip.x * 100}
                min={-100}
                max={100}
                unit="%"
                onChange={(v) => patch({ x: v / 100 }, true)}
                onCommit={(v) => patch({ x: v / 100 }, false)}
              />
              <SliderRow
                label="Position Y"
                defaultValue={0}
                value={selectedClip.y * 100}
                min={-100}
                max={100}
                unit="%"
                onChange={(v) => patch({ y: v / 100 }, true)}
                onCommit={(v) => patch({ y: v / 100 }, false)}
              />
              <SliderRow
                label="Rotation"
                defaultValue={0}
                value={selectedClip.rotation}
                min={-180}
                max={180}
                unit="°"
                onChange={(v) => patch({ rotation: v }, true)}
                onCommit={(v) => patch({ rotation: v }, false)}
              />
              <SliderRow
                label="Opacity"
                defaultValue={100}
                value={selectedClip.opacity * 100}
                min={0}
                max={100}
                unit="%"
                onChange={(v) => patch({ opacity: v / 100 }, true)}
                onCommit={(v) => patch({ opacity: v / 100 }, false)}
              />
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => patch({ flipH: !selectedClip.flipH })}
                className={`flex h-7 flex-1 items-center justify-center gap-1 rounded-md border text-[11px] font-medium transition-colors ${
                  selectedClip.flipH
                    ? 'border-[#ef5b3a] bg-[#242020] text-[#ededef]'
                    : 'border-white/[0.08] bg-[#1a1a1d] text-[#a1a1aa] hover:text-[#ededef]'
                }`}
              >
                <FlipHorizontal2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>Flip H</span>
              </button>
              <button
                type="button"
                onClick={() => patch({ flipV: !selectedClip.flipV })}
                className={`flex h-7 flex-1 items-center justify-center gap-1 rounded-md border text-[11px] font-medium transition-colors ${
                  selectedClip.flipV
                    ? 'border-[#ef5b3a] bg-[#242020] text-[#ededef]'
                    : 'border-white/[0.08] bg-[#1a1a1d] text-[#a1a1aa] hover:text-[#ededef]'
                }`}
              >
                <FlipVertical2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>Flip V</span>
              </button>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-medium text-[#a1a1aa]">Framing & Blend</span>
              <div className="grid grid-cols-2 gap-1">
                {(['cover', 'contain'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => patch({ fitMode: m })}
                    className={`h-7 rounded-md text-[11px] font-medium capitalize transition-colors ${
                      selectedClip.fitMode === m
                        ? 'bg-[#2c2c31] text-[#ededef]'
                        : 'bg-[#1a1a1d] text-[#8a8a93] hover:text-[#ededef]'
                    }`}
                  >
                    {m === 'cover' ? 'Fill frame' : 'Fit inside'}
                  </button>
                ))}
              </div>
              <select
                value={selectedClip.blendMode}
                onChange={(e) => patch({ blendMode: e.target.value as BlendModeType })}
                className="h-8 rounded-md border border-white/[0.08] bg-[#1a1a1d] px-2 text-[12px] text-[#ededef] focus:border-[#ef5b3a]/60 focus:outline-none"
              >
                <option value="source-over">Normal</option>
                <option value="screen">Screen</option>
                <option value="multiply">Multiply</option>
                <option value="overlay">Overlay</option>
                <option value="lighten">Lighten</option>
                <option value="soft-light">Soft light</option>
              </select>
            </div>

            <div className="h-px bg-white/[0.08]" />
            <div className="flex flex-col gap-2.5">
              <span className="text-[11px] font-medium text-[#ededef]">Fade</span>
              <SliderRow
                label="Fade in"
                defaultValue={0}
                value={selectedClip.fadeIn}
                min={0}
                max={3}
                step={0.1}
                unit="s"
                onChange={(v) => patch({ fadeIn: v }, true)}
                onCommit={(v) => patch({ fadeIn: v }, false)}
              />
              <SliderRow
                label="Fade out"
                defaultValue={0}
                value={selectedClip.fadeOut}
                min={0}
                max={3}
                step={0.1}
                unit="s"
                onChange={(v) => patch({ fadeOut: v }, true)}
                onCommit={(v) => patch({ fadeOut: v }, false)}
              />
            </div>

            {selectedClip.kind === 'video' && (
              <>
                <div className="h-px bg-white/[0.08]" />
                <button
                  type="button"
                  onClick={() => onDetachAudio(selectedClip.id)}
                  className="h-8 rounded-md border border-white/[0.1] bg-[#1a1a1d] text-[12px] font-medium text-[#ededef] transition-colors hover:bg-[#242428]"
                >
                  Detach audio to track
                </button>
              </>
            )}
          </>
        )}

        {isVisual && tab === 'color' && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-[#ededef]">Color grading</span>
              <button
                type="button"
                onClick={() => patch({ color: { ...DEFAULT_COLOR_GRADE } })}
                className="flex items-center gap-1 text-[11px] text-[#8a8a93] hover:text-[#ededef]"
              >
                <RotateCcw className="h-3 w-3" strokeWidth={1.5} />
                <span>Reset</span>
              </button>
            </div>
            <select
              value={selectedClip.color.filterPreset}
              onChange={(e) =>
                patchColor({
                  filterPreset: e.target.value as TimelineClip['color']['filterPreset'],
                })
              }
              className="h-8 rounded-md border border-white/[0.08] bg-[#1a1a1d] px-2 text-[12px] text-[#ededef] focus:border-[#ef5b3a]/60 focus:outline-none"
            >
              {FILTER_PRESETS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
            <SliderRow
              label="Filter intensity"
              defaultValue={0}
              value={selectedClip.color.filterIntensity}
              min={0}
              max={100}
              unit="%"
              onChange={(v) => patchColor({ filterIntensity: v }, true)}
              onCommit={(v) => patchColor({ filterIntensity: v }, false)}
            />
            <div className="h-px bg-white/[0.08]" />
            <SliderRow
              label="Brightness"
              defaultValue={0}
              value={selectedClip.color.brightness}
              min={-100}
              max={100}
              onChange={(v) => patchColor({ brightness: v }, true)}
              onCommit={(v) => patchColor({ brightness: v }, false)}
            />
            <SliderRow
              label="Contrast"
              defaultValue={0}
              value={selectedClip.color.contrast}
              min={-100}
              max={100}
              onChange={(v) => patchColor({ contrast: v }, true)}
              onCommit={(v) => patchColor({ contrast: v }, false)}
            />
            <SliderRow
              label="Saturation"
              defaultValue={0}
              value={selectedClip.color.saturation}
              min={-100}
              max={100}
              onChange={(v) => patchColor({ saturation: v }, true)}
              onCommit={(v) => patchColor({ saturation: v }, false)}
            />
            <SliderRow
              label="Temperature"
              defaultValue={0}
              value={selectedClip.color.temperature}
              min={-100}
              max={100}
              onChange={(v) => patchColor({ temperature: v }, true)}
              onCommit={(v) => patchColor({ temperature: v }, false)}
            />
            <SliderRow
              label="Lift / Fade"
              value={selectedClip.color.fade}
              min={0}
              max={100}
              unit="%"
              onChange={(v) => patchColor({ fade: v }, true)}
              onCommit={(v) => patchColor({ fade: v }, false)}
            />
            <SliderRow
              label="Vignette"
              value={selectedClip.color.vignette}
              min={0}
              max={100}
              unit="%"
              onChange={(v) => patchColor({ vignette: v }, true)}
              onCommit={(v) => patchColor({ vignette: v }, false)}
            />
            <SliderRow
              label="Soft blur"
              value={selectedClip.color.blur}
              min={0}
              max={16}
              step={0.5}
              unit="px"
              onChange={(v) => patchColor({ blur: v }, true)}
              onCommit={(v) => patchColor({ blur: v }, false)}
            />
          </div>
        )}

        {isVisual && tab === 'speed' && (
          <div className="flex flex-col gap-3">
            <span className="text-[11px] font-medium text-[#ededef]">Playback speed</span>
            <SliderRow
              label="Speed"
              value={selectedClip.speed}
              min={0.25}
              max={4}
              step={0.05}
              unit="×"
              onChange={(v) =>
                onUpdateClip(
                  selectedClip.id,
                  (c) => {
                    const sourceDur = c.duration * c.speed;
                    return {
                      ...c,
                      speed: v,
                      duration: Math.max(0.4, sourceDur / v),
                    };
                  },
                  true
                )
              }
              onCommit={(v) => patch({ speed: v }, false)}
            />
            <div className="grid grid-cols-5 gap-1">
              {[0.5, 0.75, 1, 1.5, 2].map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() =>
                    onUpdateClip(selectedClip.id, (c) => {
                      const sourceDur = c.duration * c.speed;
                      return { ...c, speed: sp, duration: Math.max(0.4, sourceDur / sp) };
                    })
                  }
                  className={`h-7 rounded-md font-mono text-[11px] tabular-nums transition-colors ${
                    Math.abs(selectedClip.speed - sp) < 0.02
                      ? 'bg-[#ef5b3a] text-[#0d0d0e] font-medium'
                      : 'bg-[#1a1a1d] text-[#a1a1aa] hover:text-[#ededef]'
                  }`}
                >
                  {sp}×
                </button>
              ))}
            </div>
            <p className="text-[11px] text-[#8a8a93]">
              Clip duration adjusts automatically to preserve trimmed source frames.
            </p>
          </div>
        )}

        {isVisual && tab === 'transition' && (
          <div className="flex flex-col gap-3.5">
            <div className="flex flex-col gap-2">
              <span className="text-[11px] font-medium text-[#ededef]">Transition In</span>
              <select
                value={selectedClip.transitionIn}
                onChange={(e) =>
                  patch({
                    transitionIn: e.target.value as TimelineClip['transitionIn'],
                    transitionInDuration:
                      e.target.value === 'none'
                        ? 0
                        : selectedClip.transitionInDuration || 0.5,
                  })
                }
                className="h-8 rounded-md border border-white/[0.08] bg-[#1a1a1d] px-2 text-[12px] text-[#ededef] focus:border-[#ef5b3a]/60 focus:outline-none"
              >
                {TRANSITION_PRESETS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              {selectedClip.transitionIn !== 'none' && (
                <SliderRow
                  label="Duration"
                  value={selectedClip.transitionInDuration}
                  min={0.1}
                  max={2}
                  step={0.05}
                  unit="s"
                  onChange={(v) => patch({ transitionInDuration: v }, true)}
                  onCommit={(v) => patch({ transitionInDuration: v }, false)}
                />
              )}
            </div>

            <div className="h-px bg-white/[0.08]" />

            <div className="flex flex-col gap-2">
              <span className="text-[11px] font-medium text-[#ededef]">Transition Out</span>
              <select
                value={selectedClip.transitionOut}
                onChange={(e) =>
                  patch({
                    transitionOut: e.target.value as TimelineClip['transitionOut'],
                    transitionOutDuration:
                      e.target.value === 'none'
                        ? 0
                        : selectedClip.transitionOutDuration || 0.5,
                  })
                }
                className="h-8 rounded-md border border-white/[0.08] bg-[#1a1a1d] px-2 text-[12px] text-[#ededef] focus:border-[#ef5b3a]/60 focus:outline-none"
              >
                {TRANSITION_PRESETS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              {selectedClip.transitionOut !== 'none' && (
                <SliderRow
                  label="Duration"
                  value={selectedClip.transitionOutDuration}
                  min={0.1}
                  max={2}
                  step={0.05}
                  unit="s"
                  onChange={(v) => patch({ transitionOutDuration: v }, true)}
                  onCommit={(v) => patch({ transitionOutDuration: v }, false)}
                />
              )}
            </div>
          </div>
        )}

        {isVisual && tab === 'mask' && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-[#ededef]">Frame crop</span>
              <button
                type="button"
                onClick={() => patch({ crop: { ...DEFAULT_CROP } })}
                className="flex items-center gap-1 text-[11px] text-[#8a8a93] hover:text-[#ededef]"
              >
                <RotateCcw className="h-3 w-3" strokeWidth={1.5} />
                <span>Reset</span>
              </button>
            </div>
            {(['top', 'bottom', 'left', 'right'] as const).map((side) => (
              <SliderRow
                key={side}
                label={side[0].toUpperCase() + side.slice(1)}
                value={selectedClip.crop[side]}
                min={0}
                max={42}
                unit="%"
                onChange={(v) =>
                  onUpdateClip(
                    selectedClip.id,
                    (c) => ({ ...c, crop: { ...c.crop, [side]: v } }),
                    true
                  )
                }
                onCommit={(v) =>
                  onUpdateClip(
                    selectedClip.id,
                    (c) => ({ ...c, crop: { ...c.crop, [side]: v } }),
                    false
                  )
                }
              />
            ))}
          </div>
        )}

        {/* TEXT / CAPTION INSPECTOR */}
        {isText && selectedClip.textStyle && (
          <>
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-medium text-[#a1a1aa]">Text content</label>
              <textarea
                rows={3}
                value={selectedClip.textStyle.text}
                onChange={(e) => {
                  const val = e.target.value;
                  onUpdateClip(
                    selectedClip.id,
                    (c) => ({
                      ...c,
                      name: val.slice(0, 22) || 'Text',
                      textStyle: c.textStyle ? { ...c.textStyle, text: val } : c.textStyle,
                    }),
                    false
                  );
                }}
                className="w-full resize-none rounded-md border border-white/[0.08] bg-[#1a1a1d] px-2.5 py-2 text-[12px] text-[#ededef] focus:border-[#ef5b3a]/60 focus:outline-none caret-tally"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="flex flex-col gap-1">
                <span className="text-[11px] text-[#a1a1aa]">Font</span>
                <select
                  value={selectedClip.textStyle.fontFamily}
                  onChange={(e) =>
                    patchText({
                      fontFamily: e.target.value as 'sans' | 'serif' | 'mono' | 'display',
                    })
                  }
                  className="h-8 rounded-md border border-white/[0.08] bg-[#1a1a1d] px-2 text-[12px] text-[#ededef] focus:outline-none"
                >
                  <option value="sans">Inter Sans</option>
                  <option value="serif">Instrument Serif</option>
                  <option value="mono">JetBrains Mono</option>
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[11px] text-[#a1a1aa]">Weight</span>
                <select
                  value={selectedClip.textStyle.fontWeight}
                  onChange={(e) =>
                    patchText({
                      fontWeight: Number(e.target.value) as 400 | 500 | 600 | 700,
                    })
                  }
                  className="h-8 rounded-md border border-white/[0.08] bg-[#1a1a1d] px-2 text-[12px] text-[#ededef] focus:outline-none"
                >
                  <option value={400}>Regular</option>
                  <option value={500}>Medium</option>
                  <option value={600}>Semibold</option>
                  <option value={700}>Bold</option>
                </select>
              </div>
            </div>

            <SliderRow
              label="Size"
              value={selectedClip.textStyle.fontSize}
              min={18}
              max={160}
              unit="px"
              onChange={(v) => patchText({ fontSize: v }, true)}
              onCommit={(v) => patchText({ fontSize: v }, false)}
            />

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 rounded-md bg-[#1a1a1d] p-0.5">
                {([
                  ['left', AlignLeft],
                  ['center', AlignCenter],
                  ['right', AlignRight],
                ] as const).map(([al, Icon]) => (
                  <button
                    key={al}
                    type="button"
                    onClick={() => patchText({ align: al })}
                    className={`flex h-6 w-7 items-center justify-center rounded ${
                      selectedClip.textStyle?.align === al
                        ? 'bg-[#2c2c31] text-[#ededef]'
                        : 'text-[#8a8a93] hover:text-[#ededef]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => patchText({ shadow: !selectedClip.textStyle?.shadow })}
                className={`h-7 rounded-md px-2.5 text-[11px] font-medium ${
                  selectedClip.textStyle.shadow
                    ? 'bg-[#2c2c31] text-[#ededef]'
                    : 'bg-[#1a1a1d] text-[#8a8a93]'
                }`}
              >
                Shadow
              </button>
            </div>

            {/* Text Color */}
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] text-[#a1a1aa]">Text color</span>
              <div className="flex flex-wrap gap-1.5">
                {SWATCH_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => patchText({ color: c })}
                    className={`h-5 w-5 rounded-md border ${
                      selectedClip.textStyle?.color === c
                        ? 'border-[#ef5b3a] scale-110'
                        : 'border-white/20'
                    }`}
                    style={{ backgroundColor: c }}
                    aria-label={`Text color ${c}`}
                  />
                ))}
              </div>
            </div>

            {/* Background box */}
            <div className="flex flex-col gap-2">
              <SliderRow
                label="Background fill"
                value={selectedClip.textStyle.bgOpacity * 100}
                min={0}
                max={100}
                unit="%"
                onChange={(v) => patchText({ bgOpacity: v / 100 }, true)}
                onCommit={(v) => patchText({ bgOpacity: v / 100 }, false)}
              />
              {selectedClip.textStyle.bgOpacity > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {SWATCH_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => patchText({ bgColor: c })}
                      className={`h-5 w-5 rounded-md border ${
                        selectedClip.textStyle?.bgColor === c
                          ? 'border-[#ef5b3a] scale-110'
                          : 'border-white/20'
                      }`}
                      style={{ backgroundColor: c }}
                      aria-label={`Background color ${c}`}
                    />
                  ))}
                </div>
              )}
              <SliderRow
                label="Outline stroke"
                value={selectedClip.textStyle.strokeWidth}
                min={0}
                max={8}
                step={0.5}
                unit="px"
                onChange={(v) => patchText({ strokeWidth: v }, true)}
                onCommit={(v) => patchText({ strokeWidth: v }, false)}
              />
            </div>

            <div className="h-px bg-white/[0.08]" />

            <div className="grid grid-cols-2 gap-2">
              <div className="flex flex-col gap-1">
                <span className="text-[11px] text-[#a1a1aa]">Animate In</span>
                <select
                  value={selectedClip.textStyle.animationIn}
                  onChange={(e) =>
                    patchText({
                      animationIn: e.target.value as NonNullable<
                        TimelineClip['textStyle']
                      >['animationIn'],
                    })
                  }
                  className="h-8 rounded-md border border-white/[0.08] bg-[#1a1a1d] px-2 text-[11px] text-[#ededef]"
                >
                  {TEXT_ANIMATIONS.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[11px] text-[#a1a1aa]">Animate Out</span>
                <select
                  value={selectedClip.textStyle.animationOut}
                  onChange={(e) =>
                    patchText({
                      animationOut: e.target.value as NonNullable<
                        TimelineClip['textStyle']
                      >['animationOut'],
                    })
                  }
                  className="h-8 rounded-md border border-white/[0.08] bg-[#1a1a1d] px-2 text-[11px] text-[#ededef]"
                >
                  {TEXT_ANIMATIONS.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Quick vertical anchors */}
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] text-[#a1a1aa]">Vertical anchor</span>
              <div className="grid grid-cols-3 gap-1">
                {([
                  ['Top', -0.68],
                  ['Center', 0],
                  ['Bottom', 0.68],
                ] as const).map(([label, y]) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => patch({ x: 0, y })}
                    className="h-7 rounded-md bg-[#1a1a1d] text-[11px] text-[#a1a1aa] hover:bg-[#242428] hover:text-[#ededef]"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {/* AUDIO INSPECTOR */}
        {isAudio && (
          <div className="flex flex-col gap-3">
            <SliderRow
              label="Volume"
              value={selectedClip.volume * 100}
              min={0}
              max={200}
              unit="%"
              onChange={(v) => patch({ volume: v / 100 }, true)}
              onCommit={(v) => patch({ volume: v / 100 }, false)}
            />
            <SliderRow
              label="Fade in"
              value={selectedClip.fadeIn}
              min={0}
              max={4}
              step={0.1}
              unit="s"
              onChange={(v) => patch({ fadeIn: v }, true)}
              onCommit={(v) => patch({ fadeIn: v }, false)}
            />
            <SliderRow
              label="Fade out"
              value={selectedClip.fadeOut}
              min={0}
              max={4}
              step={0.1}
              unit="s"
              onChange={(v) => patch({ fadeOut: v }, true)}
              onCommit={(v) => patch({ fadeOut: v }, false)}
            />
            <SliderRow
              label="Stereo pan"
              value={selectedClip.pan * 100}
              min={-100}
              max={100}
              onChange={(v) => patch({ pan: v / 100 }, true)}
              onCommit={(v) => patch({ pan: v / 100 }, false)}
            />
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] text-[#a1a1aa]">EQ preset</span>
              <div className="grid grid-cols-2 gap-1">
                {([
                  ['flat', 'Flat'],
                  ['voice', 'Voice boost'],
                  ['warm', 'Warm low'],
                  ['crisp', 'Crisp high'],
                ] as [EqPresetId, string][]).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => patch({ eqPreset: id })}
                    className={`h-7 rounded-md text-[11px] font-medium transition-colors ${
                      selectedClip.eqPreset === id
                        ? 'bg-[#2c2c31] text-[#ededef]'
                        : 'bg-[#1a1a1d] text-[#8a8a93] hover:text-[#ededef]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <SliderRow
              label="Speed"
              value={selectedClip.speed}
              min={0.5}
              max={2}
              step={0.05}
              unit="×"
              onChange={(v) => patch({ speed: v }, true)}
              onCommit={(v) => patch({ speed: v }, false)}
            />
          </div>
        )}

        {/* SHAPE INSPECTOR */}
        {isShape && selectedClip.shapeStyle && (
          <div className="flex flex-col gap-3">
            {selectedClip.shapeStyle.label !== undefined && (
              <div className="flex flex-col gap-1">
                <label className="text-[11px] text-[#a1a1aa]">Label text</label>
                <input
                  value={selectedClip.shapeStyle.label}
                  onChange={(e) => patchShape({ label: e.target.value })}
                  className="h-8 rounded-md border border-white/[0.08] bg-[#1a1a1d] px-2.5 text-[12px] text-[#ededef] focus:outline-none caret-tally"
                />
              </div>
            )}
            <SliderRow
              label="Scale"
              value={selectedClip.scale * 100}
              min={30}
              max={250}
              unit="%"
              onChange={(v) => patch({ scale: v / 100 }, true)}
              onCommit={(v) => patch({ scale: v / 100 }, false)}
            />
            <SliderRow
              label="Opacity"
              value={selectedClip.opacity * 100}
              min={0}
              max={100}
              unit="%"
              onChange={(v) => patch({ opacity: v / 100 }, true)}
              onCommit={(v) => patch({ opacity: v / 100 }, false)}
            />
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] text-[#a1a1aa]">Accent color</span>
              <div className="flex flex-wrap gap-1.5">
                {SWATCH_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => patchShape({ accentColor: c })}
                    className={`h-5 w-5 rounded-md border ${
                      selectedClip.shapeStyle?.accentColor === c
                        ? 'border-[#ef5b3a] scale-110'
                        : 'border-white/20'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
          </div>
        )}

        {/* FILTER / EFFECT LAYER INSPECTOR */}
        {(isFilter || isEffect) && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <span className="text-[11px] text-[#a1a1aa]">Preset</span>
              <select
                value={isFilter ? selectedClip.filterPreset : selectedClip.effectPreset}
                onChange={(e) => {
                  const val = e.target.value;
                  if (isFilter) {
                    const meta = FILTER_PRESETS.find((f) => f.id === val);
                    patch({
                      filterPreset: val as TimelineClip['filterPreset'],
                      name: meta?.name || 'Filter',
                    });
                  } else {
                    const meta = EFFECT_PRESETS.find((f) => f.id === val);
                    patch({
                      effectPreset: val as TimelineClip['effectPreset'],
                      name: meta?.name || 'Effect',
                    });
                  }
                }}
                className="h-8 rounded-md border border-white/[0.08] bg-[#1a1a1d] px-2 text-[12px] text-[#ededef]"
              >
                {(isFilter ? FILTER_PRESETS : EFFECT_PRESETS).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <SliderRow
              label="Intensity"
              value={selectedClip.effectIntensity ?? 75}
              min={0}
              max={100}
              unit="%"
              onChange={(v) => patch({ effectIntensity: v }, true)}
              onCommit={(v) => patch({ effectIntensity: v }, false)}
            />
          </div>
        )}
      </div>
    </aside>
  );
}
