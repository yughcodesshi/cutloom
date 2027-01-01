import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Copy,
  Eye,
  EyeOff,
  Film,
  Lock,
  Magnet,
  Maximize,
  Music,
  Plus,
  Scissors,
  Sparkles,
  Trash2,
  Type,
  Unlock,
  Unlink,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { getProceduralThumbnail } from '../engine/proceduralMedia';
import { clamp, formatRulerTime, formatShortDuration } from '../engine/timecode';
import type {
  MediaAsset,
  ProjectState,
  TimelineClip,
  TimelineTrack,
  TrackType,
} from '../types/editor';

interface TimelinePanelProps {
  project: ProjectState;
  playhead: number;
  isPlaying: boolean;
  frameStep: number;
  totalDuration: number;
  selectedClipIds: string[];
  snapEnabled: boolean;
  rippleEnabled: boolean;
  zoom: number; // pixels per second
  onZoomChange: (pxPerSec: number) => void;
  onSeek: (time: number) => void;
  onSelectClips: (ids: string[]) => void;
  onUpdateClip: (
    clipId: string,
    patch: Partial<TimelineClip> | ((c: TimelineClip) => TimelineClip),
    skipHistory?: boolean
  ) => void;
  onSplit: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onFreezeFrame: () => void;
  onDetachAudio: (clipId: string) => void;
  onToggleSnap: () => void;
  onToggleRipple: () => void;
  onAddTrack: (type: TrackType) => void;
  onUpdateTrack: (trackId: string, patch: Partial<TimelineTrack>) => void;
  onDeleteTrack: (trackId: string) => void;
  onDropAssetAt: (assetId: string, trackId: string, time: number) => void;
  onImportFilesAt: (files: FileList, time: number) => void;
}

const TRACK_HEADER_W = 148;

export function getPlayheadScrollLeft(
  playheadX: number,
  scrollLeft: number,
  clientWidth: number,
  scrollWidth: number
): number {
  const maxScroll = Math.max(0, scrollWidth - clientWidth);
  if (clientWidth <= TRACK_HEADER_W + 2 || maxScroll === 0) return scrollLeft;
  const padding = Math.min(16, (clientWidth - TRACK_HEADER_W - 2) / 2);
  if (playheadX < scrollLeft + TRACK_HEADER_W) {
    return clamp(Math.floor(playheadX - TRACK_HEADER_W - padding), 0, maxScroll);
  }
  if (playheadX + 2 > scrollLeft + clientWidth) {
    return clamp(Math.ceil(playheadX + 2 - clientWidth + padding), 0, maxScroll);
  }
  return scrollLeft;
}

function resampleWaveform(
  waveform: number[],
  assetDuration: number,
  trimStart: number,
  clipDuration: number,
  speed: number,
  barCount: number
): number[] {
  if (waveform.length === 0 || assetDuration <= 0 || barCount <= 0) return [];
  const sourceStart = clamp(trimStart, 0, assetDuration);
  const sourceEnd = clamp(trimStart + Math.max(0, clipDuration * speed), sourceStart, assetDuration);
  const startIndex = (sourceStart / assetDuration) * waveform.length;
  const endIndex = (sourceEnd / assetDuration) * waveform.length;
  const span = Math.max(0, endIndex - startIndex);
  if (span === 0) return [waveform[Math.min(waveform.length - 1, Math.floor(startIndex))]];

  return Array.from({ length: barCount }, (_, index) => {
    const from = Math.floor(startIndex + (index / barCount) * span);
    const to = Math.max(from + 1, Math.ceil(startIndex + ((index + 1) / barCount) * span));
    const samples = waveform.slice(from, Math.min(waveform.length, to));
    return samples.length ? Math.max(...samples) : 0;
  });
}

function getClipColors(clip: TimelineClip, selected: boolean) {
  if (selected) {
    switch (clip.kind) {
      case 'text':
        return 'bg-[#4f3e24] border-[#ef5b3a] text-[#fff6e5]';
      case 'audio':
        return 'bg-[#264738] border-[#ef5b3a] text-[#e6faef]';
      case 'filter':
      case 'effect':
        return 'bg-[#45334f] border-[#ef5b3a] text-[#f5ebfa]';
      case 'shape':
        return 'bg-[#244646] border-[#ef5b3a] text-[#e6fafa]';
      default:
        return 'bg-[#2f455c] border-[#ef5b3a] text-[#ededef]';
    }
  }
  switch (clip.kind) {
    case 'text':
      return 'bg-[#3d311f] border-[#785e33] text-[#f4e5c8] hover:border-[#a07e46]';
    case 'audio':
      return 'bg-[#1f372d] border-[#386b54] text-[#cfead9] hover:border-[#4b8d6e]';
    case 'filter':
    case 'effect':
      return 'bg-[#33273a] border-[#5f476d] text-[#e4d5ed] hover:border-[#7d5e8f]';
    case 'shape':
      return 'bg-[#1e3737] border-[#376666] text-[#cfeaea] hover:border-[#4b8888]';
    default:
      return 'bg-[#243445] border-[#426182] text-[#e5eef7] hover:border-[#5880ab]';
  }
}

export function TimelinePanel({
  project,
  playhead,
  isPlaying,
  frameStep,
  totalDuration,
  selectedClipIds,
  snapEnabled,
  rippleEnabled,
  zoom,
  onZoomChange,
  onSeek,
  onSelectClips,
  onUpdateClip,
  onSplit,
  onDuplicate,
  onDelete,
  onFreezeFrame,
  onDetachAudio,
  onToggleSnap,
  onToggleRipple,
  onAddTrack,
  onUpdateTrack,
  onDeleteTrack,
  onDropAssetAt,
  onImportFilesAt,
}: TimelinePanelProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const previousFollow = useRef({ frameStep, isPlaying });

  useLayoutEffect(() => {
    const previous = previousFollow.current;
    previousFollow.current = { frameStep, isPlaying };
    const stepping = frameStep !== previous.frameStep;
    const finishingPlayback = previous.isPlaying && !isPlaying;
    // Ordinary paused seeks and manual scrolling should not move the viewport.
    if (!isPlaying && !stepping && !finishingPlayback) return;
    const el = scrollRef.current;
    if (!el) return;
    const next = getPlayheadScrollLeft(
      TRACK_HEADER_W + playhead * zoom, el.scrollLeft, el.clientWidth, el.scrollWidth
    );
    if (next !== el.scrollLeft) el.scrollLeft = next;
  }, [frameStep, isPlaying, playhead, zoom]);
  const [snapLineTime, setSnapLineTime] = useState<number | null>(null);
  const [trimReadout, setTrimReadout] = useState<{
    clipId: string;
    text: string;
  } | null>(null);
  const [addTrackOpen, setAddTrackOpen] = useState(false);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    clipId: string;
  } | null>(null);

  const dragRef = useRef<{
    mode: 'move' | 'trim-left' | 'trim-right' | 'scrub';
    clipId?: string;
    startClientX: number;
    origStart?: number;
    origDuration?: number;
    origTrimStart?: number;
    origTrackId?: string;
    speed?: number;
  } | null>(null);

  const timelineEndSec = Math.max(20, Math.ceil(totalDuration + 8));
  const timelineWidth = timelineEndSec * zoom;

  // Dynamic ruler tick interval based on zoom
  const tickStep = useMemo(() => {
    if (zoom >= 140) return 0.5;
    if (zoom >= 70) return 1;
    if (zoom >= 35) return 2;
    return 5;
  }, [zoom]);

  const rulerTicks = useMemo(() => {
    const arr: number[] = [];
    for (let t = 0; t <= timelineEndSec; t += tickStep) {
      arr.push(Number(t.toFixed(2)));
    }
    return arr;
  }, [timelineEndSec, tickStep]);

  useEffect(() => {
    const closeMenu = () => setContextMenu(null);
    window.addEventListener('click', closeMenu);
    return () => window.removeEventListener('click', closeMenu);
  }, []);

  const getSnapPoints = (excludeClipId?: string): number[] => {
    const pts = [0, playhead];
    for (const c of project.clips) {
      if (c.id === excludeClipId) continue;
      pts.push(c.startTime, c.startTime + c.duration);
    }
    return pts;
  };

  const computeSnap = (
    rawTime: number,
    excludeClipId?: string
  ): { time: number; snappedTo: number | null } => {
    if (!snapEnabled) return { time: rawTime, snappedTo: null };
    const thresholdSec = 9 / zoom;
    let best = rawTime;
    let minDist = thresholdSec;
    let snappedTo: number | null = null;
    for (const pt of getSnapPoints(excludeClipId)) {
      const dist = Math.abs(rawTime - pt);
      if (dist < minDist) {
        minDist = dist;
        best = pt;
        snappedTo = pt;
      }
    }
    return { time: best, snappedTo };
  };

  const clientXToTime = (clientX: number): number => {
    const el = scrollRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const px = clientX - rect.left + el.scrollLeft - TRACK_HEADER_W;
    return clamp(px / zoom, 0, timelineEndSec);
  };

  // Global pointer handlers for smooth scrubbing/dragging/trimming
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;

      if (d.mode === 'scrub') {
        onSeek(clientXToTime(e.clientX));
        return;
      }

      if (!d.clipId || d.origStart === undefined || d.origDuration === undefined) return;
      const dxSec = (e.clientX - d.startClientX) / zoom;
      const activeClip = project.clips.find((clip) => clip.id === d.clipId);
      const sourceAsset = activeClip?.assetId
        ? project.assets.find((asset) => asset.id === activeClip.assetId)
        : undefined;
      const finiteMedia =
        Boolean(sourceAsset && activeClip && (activeClip.kind === 'video' || activeClip.kind === 'audio')) &&
        Number.isFinite(sourceAsset?.duration) &&
        (sourceAsset?.duration ?? 0) > 0;
      const maxSourceDuration = finiteMedia
        ? Math.max(0.25, ((sourceAsset?.duration ?? 0) - (d.origTrimStart ?? 0)) / (d.speed ?? 1))
        : Number.POSITIVE_INFINITY;

      if (d.mode === 'move') {
        const rawStart = Math.max(0, d.origStart + dxSec);
        const startSnap = computeSnap(rawStart, d.clipId);
        let nextStart = startSnap.time;
        let lineTime = startSnap.snappedTo;
        if (lineTime === null) {
          const rawEnd = rawStart + d.origDuration;
          const endSnap = computeSnap(rawEnd, d.clipId);
          if (endSnap.snappedTo !== null) {
            nextStart = Math.max(0, endSnap.time - d.origDuration);
            lineTime = endSnap.snappedTo;
          }
        }
        setSnapLineTime(lineTime);
        // Check vertical track switch across compatible track types
        const elUnder = document.elementFromPoint(e.clientX, e.clientY);
        const trackEl = elUnder?.closest('[data-track-id]') as HTMLElement | null;
        let nextTrackId = d.origTrackId;
        if (trackEl) {
          const candId = trackEl.dataset.trackId;
          const origTrack = project.tracks.find((t) => t.id === d.origTrackId);
          const candTrack = project.tracks.find((t) => t.id === candId);
          if (origTrack && candTrack && !candTrack.locked && origTrack.type === candTrack.type) {
            nextTrackId = candTrack.id;
          }
        }
        onUpdateClip(
          d.clipId,
          { startTime: Number(nextStart.toFixed(3)), trackId: nextTrackId },
          true
        );
      } else if (d.mode === 'trim-left') {
        const maxDelta = Math.min(d.origDuration - 0.25, Math.max(0, maxSourceDuration - 0.25));
        const delta = clamp(dxSec, -d.origStart, maxDelta);
        const rawStart = d.origStart + delta;
        const snapped = computeSnap(rawStart, d.clipId);
        setSnapLineTime(snapped.snappedTo);
        const finalStart = clamp(snapped.time, 0, d.origStart + maxDelta);
        const appliedDelta = finalStart - d.origStart;
        const nextDur = d.origDuration - appliedDelta;
        const nextTrim = Math.max(0, (d.origTrimStart ?? 0) + appliedDelta * (d.speed ?? 1));
        setTrimReadout({
          clipId: d.clipId,
          text: `${formatShortDuration(nextDur)}`,
        });
        onUpdateClip(
          d.clipId,
          {
            startTime: Number(finalStart.toFixed(3)),
            duration: Number(nextDur.toFixed(3)),
            trimStart: Number(nextTrim.toFixed(3)),
          },
          true
        );
      } else if (d.mode === 'trim-right') {
        const rawEnd = Math.min(
          d.origStart + maxSourceDuration,
          Math.max(d.origStart + 0.25, d.origStart + d.origDuration + dxSec)
        );
        const snapped = computeSnap(rawEnd, d.clipId);
        setSnapLineTime(snapped.snappedTo);
        const nextDur = Math.min(maxSourceDuration, Math.max(0.25, snapped.time - d.origStart));
        setTrimReadout({
          clipId: d.clipId,
          text: `${formatShortDuration(nextDur)}`,
        });
        onUpdateClip(
          d.clipId,
          { duration: Number(nextDur.toFixed(3)) },
          true
        );
      }
    };

    const onUp = () => {
      const d = dragRef.current;
      if (d && d.clipId && d.mode !== 'scrub') {
        const clip = project.clips.find((c) => c.id === d.clipId);
        if (clip) {
          const changed =
            clip.startTime !== d.origStart ||
            clip.duration !== d.origDuration ||
            clip.trimStart !== d.origTrimStart ||
            clip.trackId !== d.origTrackId;
          if (changed) {
            onUpdateClip(clip.id, { startTime: clip.startTime, duration: clip.duration }, false);
          }
        }
      }
      dragRef.current = null;
      setSnapLineTime(null);
      setTrimReadout(null);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  });

  const handleFitZoom = () => {
    const el = scrollRef.current;
    if (!el) return;
    const availW = Math.max(320, el.clientWidth - TRACK_HEADER_W - 64);
    const fitPx = clamp(availW / Math.max(6, totalDuration + 2), 24, 180);
    onZoomChange(Math.round(fitPx));
  };

  const selectedSingle =
    selectedClipIds.length === 1
      ? project.clips.find((c) => c.id === selectedClipIds[0]) || null
      : null;

  const assetMap = useMemo(() => {
    const m = new Map<string, MediaAsset>();
    project.assets.forEach((a) => m.set(a.id, a));
    return m;
  }, [project.assets]);

  return (
    <section
      aria-label="Timeline editor"
      className="flex h-[320px] shrink-0 flex-col border-t border-white/[0.08] bg-[#141416] sm:h-[340px]"
    >
      {/* Timeline Toolbar */}
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-white/[0.08] bg-[#161618] px-3">
        {/* Left Editing Actions */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onSplit}
            title="Split clip at playhead (S)"
            className="flex h-7 items-center gap-1.5 rounded-md px-2 text-[12px] font-medium text-[#ededef] transition-colors hover:bg-white/[0.07]"
          >
            <Scissors className="h-3.5 w-3.5 text-[#a1a1aa]" strokeWidth={1.6} />
            <span className="hidden sm:inline">Split</span>
            <kbd className="hidden rounded bg-white/[0.07] px-1 py-0.5 font-mono text-[10px] text-[#8a8a93] md:inline">
              S
            </kbd>
          </button>

          <button
            type="button"
            onClick={onFreezeFrame}
            title="Insert freeze frame at playhead"
            className="flex h-7 items-center gap-1.5 rounded-md px-2 text-[12px] text-[#a1a1aa] transition-colors hover:bg-white/[0.07] hover:text-[#ededef]"
          >
            <Camera className="h-3.5 w-3.5" strokeWidth={1.6} />
            <span className="hidden md:inline">Freeze</span>
          </button>

          <button
            type="button"
            onClick={() => selectedSingle && onDetachAudio(selectedSingle.id)}
            disabled={!selectedSingle || selectedSingle.kind !== 'video'}
            title="Detach audio from video clip"
            className="flex h-7 items-center gap-1.5 rounded-md px-2 text-[12px] text-[#a1a1aa] transition-colors hover:bg-white/[0.07] hover:text-[#ededef] disabled:opacity-35 disabled:hover:bg-transparent"
          >
            <Unlink className="h-3.5 w-3.5" strokeWidth={1.6} />
            <span className="hidden lg:inline">Detach</span>
          </button>

          <div className="mx-1 h-4 w-px bg-white/[0.08]" aria-hidden="true" />

          <button
            type="button"
            onClick={onDuplicate}
            disabled={selectedClipIds.length === 0}
            title="Duplicate selection (Ctrl+D)"
            aria-label="Duplicate selection"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[#a1a1aa] transition-colors hover:bg-white/[0.07] hover:text-[#ededef] disabled:opacity-35"
          >
            <Copy className="h-3.5 w-3.5" strokeWidth={1.6} />
          </button>
          <button
            type="button"
            onClick={onDelete}
            disabled={selectedClipIds.length === 0}
            title="Delete clip (Del)"
            aria-label="Delete clip"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[#a1a1aa] transition-colors hover:bg-[#e5484d]/15 hover:text-[#e5484d] disabled:opacity-35"
          >
            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.6} />
          </button>

          <div className="mx-1 h-4 w-px bg-white/[0.08]" aria-hidden="true" />

          {/* Add track dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setAddTrackOpen((o) => !o)}
              className="flex h-7 items-center gap-1 rounded-md px-2 text-[12px] text-[#a1a1aa] transition-colors hover:bg-white/[0.07] hover:text-[#ededef]"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span className="hidden sm:inline">Track</span>
            </button>
            {addTrackOpen && (
              <div className="modal-enter absolute bottom-8 left-0 z-40 w-36 rounded-lg border border-white/[0.12] bg-[#1a1a1d] p-1 shadow-[0_12px_32px_rgba(0,0,0,0.55)]">
                {(['video', 'text', 'effect', 'audio'] as TrackType[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      onAddTrack(t);
                      setAddTrackOpen(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[12px] capitalize text-[#ededef] hover:bg-white/[0.07]"
                  >
                    {t === 'video' && <Film className="h-3.5 w-3.5 text-[#5aa9e6]" />}
                    {t === 'text' && <Type className="h-3.5 w-3.5 text-[#d9a959]" />}
                    {t === 'effect' && <Sparkles className="h-3.5 w-3.5 text-[#b692f6]" />}
                    {t === 'audio' && <Music className="h-3.5 w-3.5 text-[#4cc38a]" />}
                    <span>{t} track</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Snap & Zoom Controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleRipple}
            title="Toggle ripple delete (closes gaps automatically)"
            className={`hidden h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium transition-colors md:flex ${
              rippleEnabled
                ? 'bg-[#ef5b3a]/15 text-[#ef5b3a]'
                : 'text-[#8a8a93] hover:bg-white/[0.06] hover:text-[#ededef]'
            }`}
          >
            <span>Ripple</span>
          </button>

          <button
            type="button"
            onClick={onToggleSnap}
            title="Magnetic snapping (N)"
            aria-label="Toggle snapping"
            className={`flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium transition-colors ${
              snapEnabled
                ? 'bg-[#ef5b3a]/15 text-[#ef5b3a]'
                : 'text-[#8a8a93] hover:bg-white/[0.06] hover:text-[#ededef]'
            }`}
          >
            <Magnet className="h-3.5 w-3.5" strokeWidth={1.6} />
            <span className="hidden sm:inline">Snap</span>
          </button>

          <div className="mx-1 h-4 w-px bg-white/[0.08]" aria-hidden="true" />

          <button
            type="button"
            onClick={handleFitZoom}
            title="Fit timeline to view (Shift+Z)"
            aria-label="Fit timeline"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[#a1a1aa] hover:bg-white/[0.06] hover:text-[#ededef]"
          >
            <Maximize className="h-3.5 w-3.5" strokeWidth={1.6} />
          </button>
          <button
            type="button"
            onClick={() => onZoomChange(Math.max(20, Math.round(zoom * 0.78)))}
            aria-label="Zoom out timeline"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[#a1a1aa] hover:bg-white/[0.06] hover:text-[#ededef]"
          >
            <ZoomOut className="h-3.5 w-3.5" strokeWidth={1.6} />
          </button>
          <input
            type="range"
            min={20}
            max={220}
            value={zoom}
            onChange={(e) => onZoomChange(Number(e.target.value))}
            aria-label="Timeline zoom"
            className="studio-slider hidden w-20 sm:block"
          />
          <button
            type="button"
            onClick={() => onZoomChange(Math.min(220, Math.round(zoom * 1.28)))}
            aria-label="Zoom in timeline"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[#a1a1aa] hover:bg-white/[0.06] hover:text-[#ededef]"
          >
            <ZoomIn className="h-3.5 w-3.5" strokeWidth={1.6} />
          </button>
        </div>
      </div>

      {/* Scrollable Timeline Canvas */}
      <div
        ref={scrollRef}
        className="relative flex-1 overflow-auto bg-[#0d0d0e]"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) onSelectClips([]);
        }}
      >
        <div
          className="relative flex min-h-full flex-col"
          style={{ width: `${TRACK_HEADER_W + timelineWidth}px` }}
        >
          {/* Sticky Ruler Row */}
          <div className="sticky top-0 z-20 flex h-7 shrink-0 border-b border-white/[0.08] bg-[#141416]">
            <div
              className="sticky left-0 z-30 flex shrink-0 items-center justify-between border-r border-white/[0.08] bg-[#141416] px-3 text-[10px] font-medium text-[#8a8a93]"
              style={{ width: `${TRACK_HEADER_W}px` }}
            >
              <span>Tracks</span>
              <span className="font-mono tabular-nums">{project.clips.length}</span>
            </div>

            {/* Ruler scrub surface */}
            <div
              role="slider"
              aria-label="Timeline playhead ruler"
              aria-valuemin={0}
              aria-valuemax={totalDuration}
              aria-valuenow={playhead}
              tabIndex={0}
              onPointerDown={(e) => {
                e.preventDefault();
                dragRef.current = { mode: 'scrub', startClientX: e.clientX };
                onSeek(clientXToTime(e.clientX));
              }}
              className="relative flex-1 cursor-ew-resize select-none"
            >
              {rulerTicks.map((t) => {
                const x = t * zoom;
                const isMajor = t % (tickStep >= 1 ? tickStep : 1) === 0;
                return (
                  <div
                    key={t}
                    className="pointer-events-none absolute inset-y-0 flex flex-col justify-between"
                    style={{ left: `${x}px` }}
                  >
                    {isMajor ? (
                      <span className="pl-1 pt-0.5 font-mono text-[10px] leading-none text-[#8a8a93] tabular-nums">
                        {formatRulerTime(t)}
                      </span>
                    ) : (
                      <span />
                    )}
                    <span
                      className={`w-px bg-white/[0.18] ${isMajor ? 'h-2' : 'h-1'}`}
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Tracks Stack */}
          <div className="relative flex-1">
            {project.tracks.map((track) => {
              const trackClips = project.clips.filter((c) => c.trackId === track.id);
              return (
                <div
                  key={track.id}
                  data-track-id={track.id}
                  className="flex border-b border-white/[0.06]"
                  style={{ height: `${track.height}px` }}
                >
                  {/* Sticky Track Header */}
                  <div
                    className="sticky left-0 z-10 flex shrink-0 items-center justify-between gap-1 border-r border-white/[0.08] bg-[#141416] px-2.5"
                    style={{ width: `${TRACK_HEADER_W}px` }}
                  >
                    <div className="flex min-w-0 items-center gap-1.5">
                      {track.type === 'video' && (
                        <Film className="h-3.5 w-3.5 shrink-0 text-[#5aa9e6]" strokeWidth={1.6} />
                      )}
                      {track.type === 'text' && (
                        <Type className="h-3.5 w-3.5 shrink-0 text-[#d9a959]" strokeWidth={1.6} />
                      )}
                      {track.type === 'effect' && (
                        <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#b692f6]" strokeWidth={1.6} />
                      )}
                      {track.type === 'audio' && (
                        <Music className="h-3.5 w-3.5 shrink-0 text-[#4cc38a]" strokeWidth={1.6} />
                      )}
                      <span
                        className="truncate text-[11px] font-medium text-[#d4d4d8]"
                        title={track.name}
                      >
                        {track.name}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5">
                      {track.type === 'audio' ? (
                        <>
                          <button
                            type="button"
                            onClick={() => onUpdateTrack(track.id, { muted: !track.muted })}
                            title={track.muted ? 'Unmute track' : 'Mute track'}
                            className={`flex h-5 w-5 items-center justify-center rounded ${
                              track.muted
                                ? 'text-[#ef5b3a]'
                                : 'text-[#8a8a93] hover:text-[#ededef]'
                            }`}
                          >
                            {track.muted ? (
                              <VolumeX className="h-3 w-3" strokeWidth={1.75} />
                            ) : (
                              <Volume2 className="h-3 w-3" strokeWidth={1.75} />
                            )}
                          </button>
                          <button
                            type="button"
                            aria-pressed={track.solo}
                            onClick={() => onUpdateTrack(track.id, { solo: !track.solo })}
                            title={track.solo ? 'Unsolo track' : 'Solo track'}
                            className={`flex h-5 w-5 items-center justify-center rounded text-[10px] font-semibold ${
                              track.solo
                                ? 'bg-[#4cc38a]/20 text-[#4cc38a]'
                                : 'text-[#8a8a93] hover:text-[#ededef]'
                            }`}
                          >
                            S
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onUpdateTrack(track.id, { hidden: !track.hidden })}
                          title={track.hidden ? 'Show track' : 'Hide track'}
                          className={`flex h-5 w-5 items-center justify-center rounded ${
                            track.hidden
                              ? 'text-[#ef5b3a]'
                              : 'text-[#8a8a93] hover:text-[#ededef]'
                          }`}
                        >
                          {track.hidden ? (
                            <EyeOff className="h-3 w-3" strokeWidth={1.75} />
                          ) : (
                            <Eye className="h-3 w-3" strokeWidth={1.75} />
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onUpdateTrack(track.id, { locked: !track.locked })}
                        title={track.locked ? 'Unlock track' : 'Lock track'}
                        className={`flex h-5 w-5 items-center justify-center rounded ${
                          track.locked
                            ? 'text-[#f6c84c]'
                            : 'text-[#8a8a93] hover:text-[#ededef]'
                        }`}
                      >
                        {track.locked ? (
                          <Lock className="h-3 w-3" strokeWidth={1.75} />
                        ) : (
                          <Unlock className="h-3 w-3" strokeWidth={1.75} />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Track Lane */}
                  <div
                    className={`relative flex-1 ${
                      track.hidden || track.muted
                        ? 'bg-[#0b0b0c] opacity-50'
                        : 'bg-[#0f0f11]'
                    }`}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const dropTime = clientXToTime(e.clientX);
                      const assetId = e.dataTransfer.getData('application/cutloom-asset');
                      if (assetId) {
                        onDropAssetAt(assetId, track.id, dropTime);
                      } else if (e.dataTransfer.files?.length) {
                        onImportFilesAt(e.dataTransfer.files, dropTime);
                      }
                    }}
                    onMouseDown={(e) => {
                      if (e.target === e.currentTarget) {
                        onSelectClips([]);
                        onSeek(clientXToTime(e.clientX));
                      }
                    }}
                  >
                    {trackClips.map((clip) => {
                      const selected = selectedClipIds.includes(clip.id);
                      const leftPx = clip.startTime * zoom;
                      const widthPx = Math.max(18, clip.duration * zoom);
                      const asset = clip.assetId ? assetMap.get(clip.assetId) : undefined;
                      const thumbUrl =
                        clip.frozenDataUrl ||
                        asset?.thumbnailUrl ||
                        (asset?.source === 'procedural' && asset.proceduralId
                          ? getProceduralThumbnail(asset.proceduralId)
                          : asset?.kind === 'image'
                          ? asset.url
                          : undefined);

                      return (
                        <div
                          key={clip.id}
                          onPointerDown={(e) => {
                            if (e.button !== 0 || track.locked) return;
                            e.stopPropagation();
                            if (e.shiftKey) {
                              onSelectClips(
                                selected
                                  ? selectedClipIds.filter((id) => id !== clip.id)
                                  : [...selectedClipIds, clip.id]
                              );
                            } else if (!selected) {
                              onSelectClips([clip.id]);
                            }
                            dragRef.current = {
                              mode: 'move',
                              clipId: clip.id,
                              startClientX: e.clientX,
                              origStart: clip.startTime,
                              origDuration: clip.duration,
                              origTrimStart: clip.trimStart,
                              origTrackId: clip.trackId,
                              speed: clip.speed,
                            };
                          }}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            if (!selected) onSelectClips([clip.id]);
                            setContextMenu({ x: e.clientX, y: e.clientY, clipId: clip.id });
                          }}
                          style={{
                            left: `${leftPx}px`,
                            width: `${widthPx}px`,
                          }}
                          className={`group absolute bottom-1 top-1 flex select-none flex-col justify-between overflow-hidden rounded-[6px] border transition-[border-color] ${getClipColors(
                            clip,
                            selected
                          )} ${track.locked ? 'cursor-not-allowed' : 'cursor-grab active:cursor-grabbing'}`}
                        >
                          {/* Video/image thumbnail backdrop */}
                          {thumbUrl && (
                            <div
                              className="pointer-events-none absolute inset-0 opacity-45"
                              style={{
                                backgroundImage: `url(${thumbUrl})`,
                                backgroundRepeat: 'repeat-x',
                                backgroundSize: 'auto 100%',
                              }}
                              aria-hidden="true"
                            />
                          )}

                          {/* Audio waveform backdrop */}
                          {clip.kind === 'audio' && asset?.waveform && (
                            <div
                              className="pointer-events-none absolute inset-x-1 bottom-1 top-4 flex items-end gap-[1.5px] opacity-65"
                              aria-hidden="true"
                            >
                              {resampleWaveform(
                                asset.waveform,
                                asset.duration,
                                clip.trimStart,
                                clip.duration,
                                clip.speed,
                                Math.max(8, Math.min(90, Math.floor(widthPx / 5)))
                              ).map((pk, idx) => (
                                  <span
                                    key={idx}
                                    className="flex-1 rounded-t-[1px] bg-[#5dd69c]"
                                    style={{ height: `${Math.max(12, pk * 100)}%` }}
                                  />
                                ))}
                            </div>
                          )}

                          {/* Transition indicator badges */}
                          {clip.transitionIn !== 'none' && (
                            <div
                              title={`In: ${clip.transitionIn}`}
                              className="pointer-events-none absolute left-0 top-0 h-0 w-0 border-r-[10px] border-t-[10px] border-r-transparent border-t-[#ededef]/70"
                            />
                          )}
                          {clip.transitionOut !== 'none' && (
                            <div
                              title={`Out: ${clip.transitionOut}`}
                              className="pointer-events-none absolute right-0 top-0 h-0 w-0 border-l-[10px] border-t-[10px] border-l-transparent border-t-[#ededef]/70"
                            />
                          )}

                          {/* Clip label */}
                          <div className="relative z-[1] flex items-center justify-between gap-1 px-2 py-0.5 text-[11px] font-medium leading-tight">
                            <span className="truncate drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
                              {clip.kind === 'text' ? clip.textStyle?.text || clip.name : clip.name}
                            </span>
                            {widthPx > 96 && (
                              <span className="shrink-0 font-mono text-[10px] opacity-75 tabular-nums">
                                {clip.duration.toFixed(1)}s
                              </span>
                            )}
                          </div>

                          {/* Left & Right trim handles */}
                          {!track.locked && (
                            <>
                              <div
                                onPointerDown={(e) => {
                                  e.stopPropagation();
                                  onSelectClips([clip.id]);
                                  dragRef.current = {
                                    mode: 'trim-left',
                                    clipId: clip.id,
                                    startClientX: e.clientX,
                                    origStart: clip.startTime,
                                    origDuration: clip.duration,
                                    origTrimStart: clip.trimStart,
                                    origTrackId: clip.trackId,
                                    speed: clip.speed,
                                  };
                                }}
                                className="absolute bottom-0 left-0 top-0 z-10 w-2 cursor-ew-resize rounded-l-[5px] bg-white/0 transition-colors group-hover:bg-white/25 hover:!bg-[#ef5b3a]"
                                title="Trim start"
                              />
                              <div
                                onPointerDown={(e) => {
                                  e.stopPropagation();
                                  onSelectClips([clip.id]);
                                  dragRef.current = {
                                    mode: 'trim-right',
                                    clipId: clip.id,
                                    startClientX: e.clientX,
                                    origStart: clip.startTime,
                                    origDuration: clip.duration,
                                    origTrimStart: clip.trimStart,
                                    origTrackId: clip.trackId,
                                    speed: clip.speed,
                                  };
                                }}
                                className="absolute bottom-0 right-0 top-0 z-10 w-2 cursor-ew-resize rounded-r-[5px] bg-white/0 transition-colors group-hover:bg-white/25 hover:!bg-[#ef5b3a]"
                                title="Trim end"
                              />
                            </>
                          )}

                          {/* Live trim duration readout */}
                          {trimReadout?.clipId === clip.id && (
                            <div className="pointer-events-none absolute -top-6 right-0 z-30 rounded bg-[#ef5b3a] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#0d0d0e] tabular-nums shadow">
                              {trimReadout.text}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {/* Snap Guide Line */}
            {snapLineTime !== null && (
              <div
                className="pointer-events-none absolute bottom-0 top-0 z-20 w-px bg-[#f6c84c]"
                style={{ left: `${TRACK_HEADER_W + snapLineTime * zoom}px` }}
                aria-hidden="true"
              />
            )}

            {/* Signature Cutloom Playhead Needle */}
            <div
              className="pointer-events-none absolute bottom-0 top-0 z-30 w-[1.5px] bg-[#ef5b3a]"
              style={{ left: `${TRACK_HEADER_W + playhead * zoom}px` }}
              aria-hidden="true"
            >
              {/* Playhead splice cap seated below ruler numerals */}
              <div
                className="absolute -left-[5px] -top-[9px] h-[9px] w-[11px] bg-[#ef5b3a] shadow-[0_2px_6px_rgba(0,0,0,0.45)]"
                style={{ clipPath: 'polygon(0 0, 100% 0, 100% 55%, 50% 100%, 0 55%)' }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Context Menu */}
      {contextMenu && (
        <div
          className="modal-enter fixed z-50 w-44 rounded-lg border border-white/[0.12] bg-[#1a1a1d] p-1 shadow-[0_12px_32px_rgba(0,0,0,0.6)]"
          style={{ left: contextMenu.x, top: contextMenu.y }}
        >
          <button
            type="button"
            onClick={() => {
              onSplit();
              setContextMenu(null);
            }}
            className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-[12px] text-[#ededef] hover:bg-white/[0.08]"
          >
            <span>Split at playhead</span>
            <kbd className="font-mono text-[10px] text-[#8a8a93]">S</kbd>
          </button>
          <button
            type="button"
            onClick={() => {
              onDuplicate();
              setContextMenu(null);
            }}
            className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-[12px] text-[#ededef] hover:bg-white/[0.08]"
          >
            <span>{selectedClipIds.length > 1 ? 'Duplicate selection' : 'Duplicate'}</span>
            <kbd className="font-mono text-[10px] text-[#8a8a93]">⌘D</kbd>
          </button>
          {project.clips.find((c) => c.id === contextMenu.clipId)?.kind === 'video' && (
            <button
              type="button"
              onClick={() => {
                onDetachAudio(contextMenu.clipId);
                setContextMenu(null);
              }}
              className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-[12px] text-[#ededef] hover:bg-white/[0.08]"
            >
              <span>Detach audio</span>
            </button>
          )}
          <div className="my-1 h-px bg-white/[0.08]" />
          <button
            type="button"
            onClick={() => {
              onDelete();
              setContextMenu(null);
            }}
            className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-[12px] text-[#e5484d] hover:bg-[#e5484d]/15"
          >
            <span>{selectedClipIds.length > 1 ? 'Delete selection' : 'Delete clip'}</span>
            <kbd className="font-mono text-[10px]">Del</kbd>
          </button>
          {project.tracks.length > 2 && (
            <button
              type="button"
              onClick={() => {
                const clip = project.clips.find((c) => c.id === contextMenu.clipId);
                if (clip) onDeleteTrack(clip.trackId);
                setContextMenu(null);
              }}
              className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-[12px] text-[#8a8a93] hover:bg-white/[0.08] hover:text-[#ededef]"
            >
              <span>Delete track</span>
            </button>
          )}
        </div>
      )}
    </section>
  );
}
