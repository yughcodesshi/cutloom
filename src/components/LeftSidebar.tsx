import { useMemo, useRef, useState } from 'react';
import {
  ArrowRightLeft,
  Captions,
  Circle,
  Download,
  Film,
  Music,
  Palette,
  Play,
  Plus,
  Search,
  Shapes,
  Sparkles,
  Square,
  Subtitles,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import {
  CAPTION_STYLES,
  EFFECT_PRESETS,
  FILTER_PRESETS,
  SHAPE_PRESETS,
  TEXT_TEMPLATES,
  TRANSITION_PRESETS,
  type ShapePreset,
  type TextTemplate,
} from '../data/presets';
import { getProceduralThumbnail } from '../engine/proceduralMedia';
import { generateSynthBuffer } from '../engine/synthAudio';
import {
  exportCaptionsAsSRT,
  exportCaptionsAsVTT,
  formatFileSize,
  formatShortDuration,
  getCaptionPresetDefaults,
  parseSubtitleFile,
} from '../engine/timecode';
import type {
  CaptionStyleId,
  EffectPresetId,
  FilterPresetId,
  MediaAsset,
  ProjectState,
  TimelineClip,
  ToolTab,
  TransitionType,
} from '../types/editor';

interface LeftSidebarProps {
  activeTab: ToolTab;
  onChangeTab: (tab: ToolTab) => void;
  project: ProjectState;
  playhead: number;
  selectedClip: TimelineClip | null;
  onImportFiles: (files: FileList | File[]) => void;
  onAddMediaToTimeline: (asset: MediaAsset) => void;
  onAddTextTemplate: (tpl: TextTemplate) => void;
  onAddCaptionAtPlayhead: (text: string, style: CaptionStyleId) => void;
  onImportCaptions: (cues: { startTime: number; duration: number; text: string }[]) => void;
  onSelectClip: (clipId: string, seekTime?: number) => void;
  onUpdateClip: (clipId: string, patch: Partial<TimelineClip> | ((c: TimelineClip) => TimelineClip)) => void;
  onDeleteClip: (clipId: string) => void;
  onApplyFilter: (preset: FilterPresetId, asLayer: boolean) => void;
  onAddEffectLayer: (preset: EffectPresetId) => void;
  onApplyTransition: (type: TransitionType, side: 'in' | 'out') => void;
  onAddShape: (preset: ShapePreset) => void;
  onNotify: (msg: string, tone?: 'neutral' | 'accent') => void;
}

const RAIL_ITEMS: { id: ToolTab; label: string; icon: typeof Film }[] = [
  { id: 'media', label: 'Media', icon: Film },
  { id: 'audio', label: 'Audio', icon: Music },
  { id: 'text', label: 'Text', icon: Type },
  { id: 'captions', label: 'Captions', icon: Captions },
  { id: 'filters', label: 'Filters', icon: Palette },
  { id: 'effects', label: 'Effects', icon: Sparkles },
  { id: 'transitions', label: 'Transit.', icon: ArrowRightLeft },
  { id: 'shapes', label: 'Shapes', icon: Shapes },
];

export function LeftSidebar({
  activeTab,
  onChangeTab,
  project,
  playhead,
  selectedClip,
  onImportFiles,
  onAddMediaToTimeline,
  onAddTextTemplate,
  onAddCaptionAtPlayhead,
  onImportCaptions,
  onSelectClip,
  onUpdateClip,
  onDeleteClip,
  onApplyFilter,
  onAddEffectLayer,
  onApplyTransition,
  onAddShape,
  onNotify,
}: LeftSidebarProps) {
  const [search, setSearch] = useState('');
  const [mediaFilter, setMediaFilter] = useState<'all' | 'video' | 'image' | 'audio'>('all');
  const [captionDraft, setCaptionDraft] = useState('');
  const [captionStyle, setCaptionStyle] = useState<CaptionStyleId>('pill');
  const [transitionSide, setTransitionSide] = useState<'in' | 'out'>('in');
  const [previewingAudioId, setPreviewingAudioId] = useState<string | null>(null);
  const previewSrcRef = useRef<AudioBufferSourceNode | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const srtInputRef = useRef<HTMLInputElement>(null);

  const visualAssets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return project.assets.filter((a) => {
      if (a.kind === 'audio' && mediaFilter === 'all') return true;
      if (mediaFilter !== 'all' && a.kind !== mediaFilter) return false;
      if (q && !a.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [project.assets, search, mediaFilter]);

  const audioAssets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return project.assets.filter(
      (a) => a.kind === 'audio' && (!q || a.name.toLowerCase().includes(q))
    );
  }, [project.assets, search]);

  const captionClips = useMemo(
    () =>
      project.clips
        .filter((c) => c.kind === 'text')
        .sort((a, b) => a.startTime - b.startTime),
    [project.clips]
  );

  const stopPreviewAudio = () => {
    if (previewSrcRef.current) {
      try {
        previewSrcRef.current.stop();
      } catch {
        // ignore
      }
      previewSrcRef.current = null;
    }
    setPreviewingAudioId(null);
  };

  const togglePreviewAudio = async (asset: MediaAsset) => {
    if (previewingAudioId === asset.id) {
      stopPreviewAudio();
      return;
    }
    stopPreviewAudio();
    try {
      if (asset.source === 'synth' && asset.synthId) {
        const buffer = await generateSynthBuffer(asset.synthId, Math.max(8, asset.duration));
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        const ctx = new AudioCtx();
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        const gain = ctx.createGain();
        gain.gain.value = 0.65;
        src.connect(gain);
        gain.connect(ctx.destination);
        src.onended = () => {
          setPreviewingAudioId((cur) => (cur === asset.id ? null : cur));
          ctx.close().catch(() => {});
        };
        previewSrcRef.current = src;
        setPreviewingAudioId(asset.id);
        src.start(0, 0, Math.min(4.5, buffer.duration));
      } else if (asset.url) {
        const audio = new Audio(asset.url);
        audio.volume = 0.7;
        setPreviewingAudioId(asset.id);
        audio.play().catch(() => {});
        audio.onended = () => setPreviewingAudioId(null);
        window.setTimeout(() => {
          audio.pause();
          setPreviewingAudioId((cur) => (cur === asset.id ? null : cur));
        }, 4500);
      }
    } catch {
      setPreviewingAudioId(null);
    }
  };

  const downloadSubtitle = (format: 'srt' | 'vtt') => {
    const content =
      format === 'srt'
        ? exportCaptionsAsSRT(project.clips)
        : exportCaptionsAsVTT(project.clips);
    if (!content.trim()) {
      onNotify('Add a caption or text clip first');
      return;
    }
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'captions'}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify(`Exported .${format.toUpperCase()} captions`, 'accent');
  };

  const handleSubtitleUpload = async (file: File) => {
    const text = await file.text();
    const cues = parseSubtitleFile(text);
    if (cues.length === 0) {
      onNotify('Could not parse subtitle cues from file');
      return;
    }
    onImportCaptions(cues);
    onNotify(`Imported ${cues.length} caption cues`, 'accent');
  };

  return (
    <aside className="flex h-full shrink-0 border-r border-white/[0.08] bg-[#141416]">
      {/* Icon Rail */}
      <nav
        aria-label="Editor tools"
        className="flex w-14 shrink-0 flex-col items-center gap-0.5 border-r border-white/[0.06] bg-[#111113] py-2"
      >
        {RAIL_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onChangeTab(id)}
              aria-current={active ? 'page' : undefined}
              className={`group relative flex h-12 w-12 flex-col items-center justify-center gap-1 rounded-lg transition-colors ${
                active
                  ? 'bg-[#222226] text-[#ededef]'
                  : 'text-[#8a8a93] hover:bg-white/[0.04] hover:text-[#ededef]'
              }`}
            >
              {active && (
                <span
                  className="absolute left-0 top-3 bottom-3 w-[2px] rounded-full bg-[#ef5b3a]"
                  aria-hidden="true"
                />
              )}
              <Icon className="h-[17px] w-[17px]" strokeWidth={1.5} />
              <span className="text-[10px] font-medium leading-none">{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Contextual Library Drawer */}
      <div className="flex w-[264px] shrink-0 flex-col overflow-hidden bg-[#141416]">
        {/* Drawer Header */}
        <div className="flex h-10 shrink-0 items-center justify-between border-b border-white/[0.06] px-3">
          <h2 className="text-[12px] font-medium text-[#ededef]">
            {activeTab === 'media' && 'Project media'}
            {activeTab === 'audio' && 'Audio & SFX'}
            {activeTab === 'text' && 'Text templates'}
            {activeTab === 'captions' && 'Captions & SRT'}
            {activeTab === 'filters' && 'Color filters'}
            {activeTab === 'effects' && 'Visual effects'}
            {activeTab === 'transitions' && 'Transitions'}
            {activeTab === 'shapes' && 'Vector overlays'}
          </h2>
          {(activeTab === 'media' || activeTab === 'audio') && (
            <button
              type="button"
              onClick={() =>
                activeTab === 'audio'
                  ? audioInputRef.current?.click()
                  : fileInputRef.current?.click()
              }
              className="flex h-6 items-center gap-1 rounded-md bg-[#242428] px-2 text-[11px] font-medium text-[#ededef] transition-colors hover:bg-[#2c2c31]"
            >
              <Upload className="h-3 w-3" strokeWidth={1.75} />
              <span>Import</span>
            </button>
          )}
        </div>

        {/* Hidden file inputs */}
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="video/*,image/*,audio/*"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) onImportFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <input
          ref={audioInputRef}
          type="file"
          multiple
          accept="audio/*"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) onImportFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <input
          ref={srtInputRef}
          type="file"
          accept=".srt,.vtt,text/plain"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleSubtitleUpload(f);
            e.target.value = '';
          }}
        />

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-3">
          {/* MEDIA TAB */}
          {activeTab === 'media' && (
            <div className="flex flex-col gap-3">
              {/* Upload drop target */}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-white/[0.14] bg-[#1a1a1d] px-3 py-4 text-center transition-colors hover:border-[#ef5b3a]/60 hover:bg-[#202024]"
              >
                <Upload className="h-4 w-4 text-[#a1a1aa]" strokeWidth={1.5} />
                <span className="text-[12px] font-medium text-[#ededef]">
                  Import video, audio, or image
                </span>
                <span className="text-[11px] text-[#8a8a93]">
                  MP4, WebM, MOV, PNG, JPG, MP3, WAV
                </span>
              </button>

              {/* Search */}
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8a8a93]"
                  strokeWidth={1.5}
                />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search media"
                  className="h-8 w-full rounded-md border border-white/[0.08] bg-[#1a1a1d] pl-8 pr-2.5 text-[12px] text-[#ededef] placeholder:text-[#8a8a93] focus:border-[#ef5b3a]/60 focus:outline-none"
                />
              </div>

              {/* Filter chips */}
              <div className="flex items-center gap-1">
                {(['all', 'video', 'image', 'audio'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setMediaFilter(f)}
                    className={`rounded-md px-2 py-1 text-[11px] font-medium capitalize transition-colors ${
                      mediaFilter === f
                        ? 'bg-[#242428] text-[#ededef]'
                        : 'text-[#8a8a93] hover:bg-white/[0.04] hover:text-[#ededef]'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>

              {/* Grid */}
              <div className="grid grid-cols-2 gap-2">
                {visualAssets.map((asset) => {
                  const thumb =
                    asset.thumbnailUrl ||
                    (asset.source === 'procedural' && asset.proceduralId
                      ? getProceduralThumbnail(asset.proceduralId)
                      : undefined);
                  return (
                    <button
                      key={asset.id}
                      type="button"
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('application/cutloom-asset', asset.id);
                      }}
                      onClick={() => onAddMediaToTimeline(asset)}
                      className="group flex flex-col overflow-hidden rounded-lg border border-white/[0.08] bg-[#1a1a1d] text-left transition-colors hover:border-white/[0.2]"
                      title="Click or drag to timeline"
                    >
                      <div className="relative aspect-video w-full overflow-hidden bg-[#0d0d0e]">
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={asset.name}
                            className="h-full w-full object-cover"
                            draggable={false}
                          />
                        ) : asset.kind === 'image' && asset.url ? (
                          <img
                            src={asset.url}
                            alt={asset.name}
                            className="h-full w-full object-cover"
                            draggable={false}
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center">
                            {asset.kind === 'audio' ? (
                              <Music className="h-4 w-4 text-[#4cc38a]" strokeWidth={1.5} />
                            ) : (
                              <Film className="h-4 w-4 text-[#8a8a93]" strokeWidth={1.5} />
                            )}
                          </div>
                        )}
                        <span className="absolute bottom-1 right-1 rounded bg-black/75 px-1 py-0.5 font-mono text-[10px] text-[#ededef] tabular-nums">
                          {formatShortDuration(asset.duration)}
                        </span>
                        <span className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded bg-[#ededef] text-[#0d0d0e] opacity-0 transition-opacity group-hover:opacity-100">
                          <Plus className="h-3 w-3" strokeWidth={2.2} />
                        </span>
                      </div>
                      <div className="px-2 py-1.5">
                        <div className="truncate text-[11px] font-medium text-[#ededef]">
                          {asset.name}
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-[#8a8a93]">
                          <span className="capitalize">
                            {asset.source === 'procedural'
                              ? 'Starter'
                              : asset.source === 'synth'
                              ? 'Synth'
                              : asset.kind}
                          </span>
                          {asset.fileSize ? (
                            <span>{formatFileSize(asset.fileSize)}</span>
                          ) : null}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
              {visualAssets.length === 0 && (
                <p className="py-6 text-center text-[12px] text-[#8a8a93]">
                  No matching media in project
                </p>
              )}
            </div>
          )}

          {/* AUDIO TAB */}
          {activeTab === 'audio' && (
            <div className="flex flex-col gap-3">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8a8a93]"
                  strokeWidth={1.5}
                />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search music and SFX"
                  className="h-8 w-full rounded-md border border-white/[0.08] bg-[#1a1a1d] pl-8 pr-2.5 text-[12px] text-[#ededef] placeholder:text-[#8a8a93] focus:border-[#ef5b3a]/60 focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                {audioAssets.map((asset) => {
                  const playing = previewingAudioId === asset.id;
                  return (
                    <div
                      key={asset.id}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('application/cutloom-asset', asset.id);
                      }}
                      className="flex flex-col gap-2 rounded-lg border border-white/[0.08] bg-[#1a1a1d] p-2.5 transition-colors hover:border-white/[0.16]"
                    >
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => togglePreviewAudio(asset)}
                          aria-label={playing ? `Stop ${asset.name}` : `Preview ${asset.name}`}
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors ${
                            playing
                              ? 'bg-[#ef5b3a] text-[#0d0d0e]'
                              : 'bg-[#242428] text-[#ededef] hover:bg-[#2f2f35]'
                          }`}
                        >
                          {playing ? (
                            <Square className="h-3 w-3 fill-current" />
                          ) : (
                            <Play className="h-3 w-3 fill-current ml-0.5" />
                          )}
                        </button>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[12px] font-medium text-[#ededef]">
                            {asset.name}
                          </div>
                          <div className="font-mono text-[10px] text-[#8a8a93] tabular-nums">
                            {formatShortDuration(asset.duration)} ·{' '}
                            {asset.source === 'synth' ? 'Local synth' : 'Imported'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onAddMediaToTimeline(asset)}
                          title="Add to audio track"
                          aria-label={`Add ${asset.name} to timeline`}
                          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#242428] text-[#ededef] transition-colors hover:bg-[#ededef] hover:text-[#0d0d0e]"
                        >
                          <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                        </button>
                      </div>
                      {/* Mini waveform bars */}
                      {asset.waveform && (
                        <div className="flex h-5 items-center gap-[2px] overflow-hidden opacity-70">
                          {asset.waveform.slice(0, 44).map((peak, i) => (
                            <span
                              key={i}
                              className="flex-1 rounded-[1px] bg-[#4cc38a]/70"
                              style={{ height: `${Math.max(15, peak * 100)}%` }}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              <p className="text-[11px] leading-relaxed text-[#8a8a93]">
                Built-in loops and SFX are synthesized locally in your browser with the Web Audio API. Royalty-free and offline.
              </p>
            </div>
          )}

          {/* TEXT TAB */}
          {activeTab === 'text' && (
            <div className="flex flex-col gap-2">
              <p className="text-[11px] text-[#8a8a93]">
                Click a style to insert at the playhead ({formatShortDuration(playhead)}).
              </p>
              {TEXT_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => onAddTextTemplate(tpl)}
                  className="group flex flex-col gap-2 rounded-lg border border-white/[0.08] bg-[#1a1a1d] p-3 text-left transition-colors hover:border-white/[0.2] hover:bg-[#202024]"
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="text-[11px] font-medium text-[#a1a1aa]">
                      {tpl.name}
                    </span>
                    <span className="font-mono text-[10px] text-[#8a8a93] tabular-nums">
                      {tpl.duration.toFixed(1)}s
                    </span>
                  </div>
                  <div
                    className="flex min-h-[38px] w-full items-center justify-center rounded-md bg-[#0d0d0e] px-2.5 py-2 text-center"
                    style={{
                      fontFamily:
                        tpl.style.fontFamily === 'serif'
                          ? 'var(--font-serif)'
                          : tpl.style.fontFamily === 'mono'
                          ? 'var(--font-mono)'
                          : 'var(--font-sans)',
                    }}
                  >
                    <span
                      className="truncate text-[14px]"
                      style={{
                        color: tpl.style.color,
                        fontWeight: tpl.style.fontWeight,
                        backgroundColor:
                          tpl.style.bgOpacity > 0
                            ? tpl.style.bgColor
                            : 'transparent',
                        borderRadius: Math.min(8, tpl.style.bgRadius),
                        padding: tpl.style.bgOpacity > 0 ? '2px 8px' : '0',
                      }}
                    >
                      {tpl.style.text}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* CAPTIONS TAB */}
          {activeTab === 'captions' && (
            <div className="flex flex-col gap-3">
              {/* Quick add cue */}
              <div className="flex flex-col gap-2 rounded-lg border border-white/[0.08] bg-[#1a1a1d] p-2.5">
                <label className="text-[11px] font-medium text-[#a1a1aa]">
                  Add caption at {formatShortDuration(playhead)}
                </label>
                <textarea
                  rows={2}
                  value={captionDraft}
                  onChange={(e) => setCaptionDraft(e.target.value)}
                  placeholder="Type subtitle line..."
                  className="w-full resize-none rounded-md border border-white/[0.08] bg-[#0d0d0e] px-2 py-1.5 text-[12px] text-[#ededef] placeholder:text-[#8a8a93] focus:border-[#ef5b3a]/60 focus:outline-none caret-tally"
                />
                <div className="grid grid-cols-2 gap-1">
                  {CAPTION_STYLES.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setCaptionStyle(st.id)}
                      className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                        captionStyle === st.id
                          ? 'bg-[#2c2c31] text-[#ededef]'
                          : 'bg-[#141416] text-[#8a8a93] hover:text-[#ededef]'
                      }`}
                    >
                      {st.name}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const text = captionDraft.trim() || 'New caption line';
                    onAddCaptionAtPlayhead(text, captionStyle);
                    setCaptionDraft('');
                  }}
                  className="flex h-7 items-center justify-center gap-1 rounded-md bg-[#ededef] text-[12px] font-medium text-[#0d0d0e] transition-colors hover:bg-white"
                >
                  <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                  <span>Insert cue</span>
                </button>
              </div>

              {/* SRT / VTT actions */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => srtInputRef.current?.click()}
                  className="flex h-7 flex-1 items-center justify-center gap-1 rounded-md border border-white/[0.1] bg-[#1a1a1d] text-[11px] font-medium text-[#ededef] hover:bg-[#242428]"
                >
                  <Subtitles className="h-3.5 w-3.5 text-[#a1a1aa]" strokeWidth={1.5} />
                  <span>Import SRT</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadSubtitle('srt')}
                  className="flex h-7 items-center justify-center gap-1 rounded-md border border-white/[0.1] bg-[#1a1a1d] px-2.5 text-[11px] font-medium text-[#ededef] hover:bg-[#242428]"
                  title="Download .srt subtitles"
                >
                  <Download className="h-3 w-3 text-[#a1a1aa]" strokeWidth={1.5} />
                  <span>.srt</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadSubtitle('vtt')}
                  className="flex h-7 items-center justify-center gap-1 rounded-md border border-white/[0.1] bg-[#1a1a1d] px-2.5 text-[11px] font-medium text-[#ededef] hover:bg-[#242428]"
                  title="Download .vtt subtitles"
                >
                  <span>.vtt</span>
                </button>
              </div>

              {/* Cue list */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-[11px] text-[#8a8a93]">
                  <span>Timeline cues ({captionClips.length})</span>
                  {selectedClip?.kind === 'text' && (
                    <button
                      type="button"
                      onClick={() => {
                        const defs = getCaptionPresetDefaults(captionStyle);
                        onUpdateClip(selectedClip.id, (c) => ({
                          ...c,
                          textStyle: c.textStyle ? { ...c.textStyle, ...defs, captionStyle } : c.textStyle,
                        }));
                        onNotify('Applied caption style');
                      }}
                      className="text-[#ef5b3a] hover:underline"
                    >
                      Restyle selected
                    </button>
                  )}
                </div>
                {captionClips.map((clip) => (
                  <div
                    key={clip.id}
                    className={`rounded-lg border p-2 transition-colors ${
                      selectedClip?.id === clip.id
                        ? 'border-[#ef5b3a]/60 bg-[#221d1c]'
                        : 'border-white/[0.08] bg-[#1a1a1d] hover:border-white/[0.16]'
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => onSelectClip(clip.id, clip.startTime + 0.05)}
                        className="font-mono text-[10px] text-[#a1a1aa] tabular-nums hover:text-[#ededef]"
                      >
                        {formatShortDuration(clip.startTime)} →{' '}
                        {formatShortDuration(clip.startTime + clip.duration)}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteClip(clip.id)}
                        aria-label="Delete cue"
                        className="rounded p-0.5 text-[#8a8a93] hover:bg-white/[0.08] hover:text-[#e5484d]"
                      >
                        <Trash2 className="h-3 w-3" strokeWidth={1.5} />
                      </button>
                    </div>
                    <input
                      value={clip.textStyle?.text || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        onUpdateClip(clip.id, (c) => ({
                          ...c,
                          name: val.slice(0, 20) || 'Caption',
                          textStyle: c.textStyle ? { ...c.textStyle, text: val } : c.textStyle,
                        }));
                      }}
                      onFocus={() => onSelectClip(clip.id, clip.startTime + 0.05)}
                      className="w-full bg-transparent text-[12px] text-[#ededef] outline-none caret-tally"
                    />
                  </div>
                ))}
                {captionClips.length === 0 && (
                  <p className="py-4 text-center text-[12px] text-[#8a8a93]">
                    No captions on the timeline yet
                  </p>
                )}
              </div>
            </div>
          )}

          {/* FILTERS TAB */}
          {activeTab === 'filters' && (
            <div className="flex flex-col gap-3">
              <p className="text-[11px] text-[#8a8a93]">
                {selectedClip && (selectedClip.kind === 'video' || selectedClip.kind === 'image')
                  ? `Applying directly to "${selectedClip.name}". Or add an adjustment layer.`
                  : 'Select a video clip to grade directly, or add a full-timeline filter layer.'}
              </p>
              <div className="grid grid-cols-2 gap-2">
                {FILTER_PRESETS.map((preset) => {
                  const isActive =
                    selectedClip?.color.filterPreset === preset.id ||
                    selectedClip?.filterPreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        onApplyFilter(
                          preset.id,
                          !(
                            selectedClip &&
                            (selectedClip.kind === 'video' || selectedClip.kind === 'image')
                          )
                        )
                      }
                      className={`overflow-hidden rounded-lg border text-left transition-colors ${
                        isActive
                          ? 'border-[#ef5b3a] bg-[#242020]'
                          : 'border-white/[0.08] bg-[#1a1a1d] hover:border-white/[0.2]'
                      }`}
                    >
                      <div
                        className="h-14 w-full"
                        style={{ background: preset.previewGradient }}
                      />
                      <div className="px-2 py-1.5 text-[11px] font-medium text-[#ededef]">
                        {preset.name}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* EFFECTS TAB */}
          {activeTab === 'effects' && (
            <div className="flex flex-col gap-2">
              <p className="text-[11px] text-[#8a8a93]">
                Adds a live adjustment clip to the Effects track at the playhead.
              </p>
              {EFFECT_PRESETS.filter((e) => e.id !== 'none').map((fx) => (
                <button
                  key={fx.id}
                  type="button"
                  onClick={() => onAddEffectLayer(fx.id)}
                  className="flex items-center justify-between rounded-lg border border-white/[0.08] bg-[#1a1a1d] px-3 py-2.5 text-left transition-colors hover:border-white/[0.2] hover:bg-[#222226]"
                >
                  <div>
                    <div className="text-[12px] font-medium text-[#ededef]">{fx.name}</div>
                    <div className="text-[11px] text-[#8a8a93]">{fx.desc}</div>
                  </div>
                  <Plus className="h-3.5 w-3.5 text-[#a1a1aa]" strokeWidth={1.75} />
                </button>
              ))}
            </div>
          )}

          {/* TRANSITIONS TAB */}
          {activeTab === 'transitions' && (
            <div className="flex flex-col gap-3">
              <div className="flex items-center rounded-md bg-[#1a1a1d] p-0.5">
                <button
                  type="button"
                  onClick={() => setTransitionSide('in')}
                  className={`flex-1 rounded py-1 text-[11px] font-medium transition-colors ${
                    transitionSide === 'in'
                      ? 'bg-[#2c2c31] text-[#ededef]'
                      : 'text-[#8a8a93] hover:text-[#ededef]'
                  }`}
                >
                  Clip In
                </button>
                <button
                  type="button"
                  onClick={() => setTransitionSide('out')}
                  className={`flex-1 rounded py-1 text-[11px] font-medium transition-colors ${
                    transitionSide === 'out'
                      ? 'bg-[#2c2c31] text-[#ededef]'
                      : 'text-[#8a8a93] hover:text-[#ededef]'
                  }`}
                >
                  Clip Out
                </button>
              </div>
              {!selectedClip ||
              (selectedClip.kind !== 'video' && selectedClip.kind !== 'image') ? (
                <p className="rounded-lg border border-white/[0.06] bg-[#1a1a1d] p-3 text-[11px] leading-relaxed text-[#8a8a93]">
                  Select a video or image clip on the timeline to apply a transition.
                </p>
              ) : null}
              <div className="flex flex-col gap-1.5">
                {TRANSITION_PRESETS.map((tr) => {
                  const active =
                    selectedClip &&
                    (transitionSide === 'in'
                      ? selectedClip.transitionIn === tr.id
                      : selectedClip.transitionOut === tr.id);
                  return (
                    <button
                      key={tr.id}
                      type="button"
                      onClick={() => onApplyTransition(tr.id, transitionSide)}
                      className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left transition-colors ${
                        active
                          ? 'border-[#ef5b3a] bg-[#242020]'
                          : 'border-white/[0.08] bg-[#1a1a1d] hover:border-white/[0.2]'
                      }`}
                    >
                      <div>
                        <div className="text-[12px] font-medium text-[#ededef]">
                          {tr.name}
                        </div>
                        <div className="text-[11px] text-[#8a8a93]">{tr.desc}</div>
                      </div>
                      {active && (
                        <Circle className="h-2.5 w-2.5 fill-[#ef5b3a] text-[#ef5b3a]" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* SHAPES TAB */}
          {activeTab === 'shapes' && (
            <div className="flex flex-col gap-2">
              <p className="text-[11px] text-[#8a8a93]">
                Insert clean vector callouts onto the Overlay track.
              </p>
              {SHAPE_PRESETS.map((shape) => (
                <button
                  key={shape.kind}
                  type="button"
                  onClick={() => onAddShape(shape)}
                  className="flex items-center justify-between rounded-lg border border-white/[0.08] bg-[#1a1a1d] px-3 py-2.5 text-left transition-colors hover:border-white/[0.2] hover:bg-[#222226]"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: shape.defaultAccent }}
                    />
                    <div>
                      <div className="text-[12px] font-medium text-[#ededef]">
                        {shape.name}
                      </div>
                      <div className="text-[11px] text-[#8a8a93]">{shape.desc}</div>
                    </div>
                  </div>
                  <Plus className="h-3.5 w-3.5 text-[#a1a1aa]" strokeWidth={1.75} />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
