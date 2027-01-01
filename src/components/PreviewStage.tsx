import { useEffect, useRef, useState } from 'react';
import {
  Grid3x3,
  Maximize2,
  Pause,
  Play,
  Repeat,
  SkipBack,
  SkipForward,
  StepBack,
  StepForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  compositeFrame,
  type ClipScreenBounds,
} from '../engine/compositor';
import { clamp, formatTimecode, getCanvasDimensions } from '../engine/timecode';
import type { ProjectState, TimelineClip } from '../types/editor';

interface PreviewStageProps {
  project: ProjectState;
  playhead: number;
  totalDuration: number;
  isPlaying: boolean;
  isLooping: boolean;
  masterVolume: number;
  masterMuted: boolean;
  selectedClipIds: string[];
  showGuides: boolean;
  onTogglePlay: () => void;
  onSeek: (time: number) => void;
  onToggleLoop: () => void;
  onToggleGuides: () => void;
  onToggleMute: () => void;
  onVolumeChange: (v: number) => void;
  onSelectClip: (clipId: string) => void;
  onMoveClipCanvas: (clipId: string, x: number, y: number, skipHistory: boolean) => void;
  canvasRefExternal?: React.MutableRefObject<HTMLCanvasElement | null>;
}

export function PreviewStage({
  project,
  playhead,
  totalDuration,
  isPlaying,
  isLooping,
  masterVolume,
  masterMuted,
  selectedClipIds,
  showGuides,
  onTogglePlay,
  onSeek,
  onToggleLoop,
  onToggleGuides,
  onToggleMute,
  onVolumeChange,
  onSelectClip,
  onMoveClipCanvas,
  canvasRefExternal,
}: PreviewStageProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boundsRef = useRef<ClipScreenBounds[]>([]);
  const dragRef = useRef<{
    clipId: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    rectW: number;
    rectH: number;
  } | null>(null);
  const [snapGuide, setSnapGuide] = useState<{ x: boolean; y: boolean }>({
    x: false,
    y: false,
  });

  // Render logical canvas at crisp HD proportions
  const dims = getCanvasDimensions(project.aspectRatio, 720);
  const projectDims = getCanvasDimensions(project.aspectRatio);

  useEffect(() => {
    if (canvasRefExternal) {
      canvasRefExternal.current = canvasRef.current;
    }
  }, [canvasRefExternal]);

  // Draw frame on every playhead / project change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (canvas.width !== dims.width || canvas.height !== dims.height) {
      canvas.width = dims.width;
      canvas.height = dims.height;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    boundsRef.current = compositeFrame(ctx, project, playhead, {
      width: dims.width,
      height: dims.height,
      showGuides,
      selectedClipIds,
      isExport: false,
    });
  }, [project, playhead, dims.width, dims.height, showGuides, selectedClipIds]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const px = (e.clientX - rect.left) * scaleX;
    const py = (e.clientY - rect.top) * scaleY;

    // Hit test top-most overlay first
    const hit = [...boundsRef.current]
      .reverse()
      .find((b) => px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h);

    if (!hit) return;
    const clip: TimelineClip | undefined = project.clips.find(
      (c) => c.id === hit.clipId
    );
    if (!clip) return;

    onSelectClip(clip.id);
    if (clip.kind === 'filter' || clip.kind === 'effect') return;

    canvas.setPointerCapture(e.pointerId);
    dragRef.current = {
      clipId: clip.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: clip.x,
      origY: clip.y,
      rectW: rect.width,
      rectH: rect.height,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = dragRef.current;
    if (!d) return;
    const dxNorm = ((e.clientX - d.startClientX) / d.rectW) * 2;
    const dyNorm = ((e.clientY - d.startClientY) / d.rectH) * 2;
    let nx = clamp(d.origX + dxNorm, -1.2, 1.2);
    let ny = clamp(d.origY + dyNorm, -1.2, 1.2);

    const snappedX = Math.abs(nx) < 0.04;
    const snappedY = Math.abs(ny) < 0.04;
    if (snappedX) nx = 0;
    if (snappedY) ny = 0;
    setSnapGuide({ x: snappedX, y: snappedY });
    onMoveClipCanvas(d.clipId, Number(nx.toFixed(3)), Number(ny.toFixed(3)), true);
  };

  const handlePointerUp = () => {
    if (!dragRef.current) return;
    const d = dragRef.current;
    const clip = project.clips.find((c) => c.id === d.clipId);
    if (clip) {
      onMoveClipCanvas(clip.id, clip.x, clip.y, false);
    }
    dragRef.current = null;
    setSnapGuide({ x: false, y: false });
  };

  const toggleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      el.requestFullscreen().catch(() => {});
    }
  };

  const frameStep = 1 / project.fps;

  return (
    <section
      ref={containerRef}
      aria-label="Preview monitor"
      className="flex min-w-0 flex-1 flex-col bg-[#0d0d0e]"
    >
      {/* Monitor viewport */}
      <div className="relative flex min-h-0 flex-1 items-center justify-center p-4 lg:p-5">
        <div className="relative flex h-full w-full items-center justify-center">
          <div className="relative flex max-h-full max-w-full items-center justify-center">
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              style={{ aspectRatio: `${dims.width} / ${dims.height}` }}
              className="block max-h-[calc(100vh-448px)] max-w-full cursor-crosshair rounded-[6px] border border-white/[0.1] bg-black shadow-[0_16px_48px_rgba(0,0,0,0.6)]"
            />
            {/* Snap-to-center guides while dragging an overlay */}
            {snapGuide.x && (
              <div
                className="pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-[#ef5b3a]/80"
                aria-hidden="true"
              />
            )}
            {snapGuide.y && (
              <div
                className="pointer-events-none absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-[#ef5b3a]/80"
                aria-hidden="true"
              />
            )}
          </div>
        </div>
      </div>

      {/* Transport bar */}
      <div className="flex h-11 shrink-0 items-center justify-between gap-3 border-t border-white/[0.08] bg-[#141416] px-3 sm:px-4">
        {/* Timecode and project format */}
        <div className="shrink-0 font-mono text-[11px] tabular-nums sm:text-[12px]">
          <div className="flex items-center gap-1.5">
            <span className="text-[#ededef]">
              {formatTimecode(playhead, project.fps)}
            </span>
            <span className="hidden text-[#8a8a93] sm:inline">/</span>
            <span className="hidden text-[#8a8a93] sm:inline">
              {formatTimecode(totalDuration, project.fps)}
            </span>
          </div>
          <span
            className="hidden text-[11px] text-[#a1a1aa] lg:inline"
            title="Project format (1080p base). Preview and export settings may differ."
          >
            <span className="sr-only">Project format: </span>
            {projectDims.width}×{projectDims.height} · {project.fps}fps
          </span>
        </div>

        {/* Center playback controls */}
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => onSeek(0)}
            title="Jump to start (Home)"
            aria-label="Jump to start"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[#a1a1aa] transition-colors hover:bg-white/[0.06] hover:text-[#ededef]"
          >
            <SkipBack className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
          <button
            type="button"
            onClick={() => onSeek(Math.max(0, playhead - frameStep))}
            title="Previous frame (←)"
            aria-label="Previous frame"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[#a1a1aa] transition-colors hover:bg-white/[0.06] hover:text-[#ededef]"
          >
            <StepBack className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            title="Play / Pause (Space)"
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="mx-1 flex h-8 w-8 items-center justify-center rounded-full bg-[#ededef] text-[#0d0d0e] transition-colors hover:bg-white active:scale-95"
          >
            {isPlaying ? (
              <Pause className="h-3.5 w-3.5 fill-current" />
            ) : (
              <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
            )}
          </button>
          <button
            type="button"
            onClick={() => onSeek(Math.min(totalDuration, playhead + frameStep))}
            title="Next frame (→)"
            aria-label="Next frame"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[#a1a1aa] transition-colors hover:bg-white/[0.06] hover:text-[#ededef]"
          >
            <StepForward className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
          <button
            type="button"
            onClick={() => onSeek(totalDuration)}
            title="Jump to end (End)"
            aria-label="Jump to end"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[#a1a1aa] transition-colors hover:bg-white/[0.06] hover:text-[#ededef]"
          >
            <SkipForward className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
        </div>

        {/* Right monitor utilities */}
        <div className="flex shrink-0 items-center justify-end gap-1 sm:gap-1.5">
          <button
            type="button"
            onClick={onToggleLoop}
            title="Toggle loop"
            aria-label="Toggle loop"
            className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
              isLooping
                ? 'bg-[#ef5b3a]/15 text-[#ef5b3a]'
                : 'text-[#a1a1aa] hover:bg-white/[0.06] hover:text-[#ededef]'
            }`}
          >
            <Repeat className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
          <button
            type="button"
            onClick={onToggleGuides}
            title="Safe zone & rule of thirds"
            aria-label="Toggle guides"
            className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
              showGuides
                ? 'bg-[#ef5b3a]/15 text-[#ef5b3a]'
                : 'text-[#a1a1aa] hover:bg-white/[0.06] hover:text-[#ededef]'
            }`}
          >
            <Grid3x3 className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
          <div className="hidden items-center gap-1 sm:flex">
            <button
              type="button"
              onClick={onToggleMute}
              title={masterMuted ? 'Unmute audio' : 'Mute audio'}
              aria-label={masterMuted ? 'Unmute audio' : 'Mute audio'}
              className="flex h-7 w-7 items-center justify-center rounded-md text-[#a1a1aa] transition-colors hover:bg-white/[0.06] hover:text-[#ededef]"
            >
              {masterMuted || masterVolume === 0 ? (
                <VolumeX className="h-3.5 w-3.5" strokeWidth={1.75} />
              ) : (
                <Volume2 className="h-3.5 w-3.5" strokeWidth={1.75} />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={masterMuted ? 0 : masterVolume}
              onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
              aria-label="Master volume"
              className="studio-slider w-14"
            />
          </div>
          <button
            type="button"
            onClick={toggleFullscreen}
            title="Fullscreen preview"
            aria-label="Fullscreen preview"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[#a1a1aa] transition-colors hover:bg-white/[0.06] hover:text-[#ededef]"
          >
            <Maximize2 className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
        </div>
      </div>
    </section>
  );
}
