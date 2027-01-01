import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, Terminal, X } from 'lucide-react';
import {
  exportProjectToVideo,
  generateFfmpegCommand,
  getSupportedMimeType,
  type ExportProgress,
} from '../engine/exporter';
import { formatShortDuration, getCanvasDimensions } from '../engine/timecode';
import type { ExportSettings, ProjectState } from '../types/editor';

interface ExportModalProps {
  open: boolean;
  project: ProjectState;
  totalDuration: number;
  onClose: () => void;
  onNotify: (msg: string, tone?: 'neutral' | 'accent') => void;
}

export function ExportModal({
  open,
  project,
  totalDuration,
  onClose,
  onNotify,
}: ExportModalProps) {
  const [tab, setTab] = useState<'render' | 'ffmpeg'>('render');
  const [settings, setSettings] = useState<ExportSettings>({
    resolution: '1080p',
    fps: project.fps,
    format: 'webm',
    videoBitrateMbps: 8,
    includeAudio: true,
  });
  const [rendering, setRendering] = useState(false);
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const [downloadResult, setDownloadResult] = useState<{
    url: string;
    filename: string;
    sizeMb: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const previewRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (open) {
      setSettings((s) => ({ ...s, fps: project.fps }));
    } else {
      abortRef.current?.abort();
      setRendering(false);
      if (downloadResult) {
        URL.revokeObjectURL(downloadResult.url);
        setDownloadResult(null);
      }
      setProgress(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const dims = getCanvasDimensions(
    project.aspectRatio,
    settings.resolution === '1080p' ? 1080 : 720
  );

  const ffmpegCmd = useMemo(
    () => generateFfmpegCommand(project, settings),
    [project, settings]
  );

  if (!open) return null;

  const estSizeMb = (
    ((settings.videoBitrateMbps + (settings.includeAudio ? 0.16 : 0)) *
      totalDuration) /
    8
  ).toFixed(1);

  const detectedMime = getSupportedMimeType(settings.format);
  const mp4Fallback = settings.format === 'mp4' && !detectedMime.startsWith('video/mp4');

  const startExport = async () => {
    if (downloadResult) {
      URL.revokeObjectURL(downloadResult.url);
      setDownloadResult(null);
    }
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setRendering(true);
    try {
      const result = await exportProjectToVideo(
        project,
        settings,
        previewRef.current,
        (p) => setProgress(p),
        ctrl.signal
      );
      const url = URL.createObjectURL(result.blob);
      const sizeMb = (result.blob.size / (1024 * 1024)).toFixed(1);
      setDownloadResult({ url, filename: result.filename, sizeMb });
      // Auto-trigger download
      const a = document.createElement('a');
      a.href = url;
      a.download = result.filename;
      a.click();
      onNotify(`Saved ${result.filename}`, 'accent');
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        setProgress(null);
        onNotify('Export cancelled');
      } else {
        setProgress({
          progress: 0,
          currentTime: 0,
          totalDuration,
          phase: 'error',
          message:
            err instanceof Error ? err.message : 'Export failed in this browser.',
        });
      }
    } finally {
      setRendering(false);
    }
  };

  const copyCommand = async () => {
    try {
      await navigator.clipboard.writeText(ffmpegCmd);
      setCopied(true);
      onNotify('Copied FFmpeg command', 'accent');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify('Clipboard access denied');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !rendering) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-title"
        className="modal-enter flex w-full max-w-[540px] flex-col overflow-hidden rounded-xl border border-white/[0.12] bg-[#161618] shadow-[0_24px_64px_rgba(0,0,0,0.65)]"
      >
        {/* Header */}
        <div className="flex h-12 items-center justify-between border-b border-white/[0.08] px-4">
          <h2 id="export-title" className="text-[14px] font-medium text-[#ededef]">
            Export video
          </h2>
          <button
            type="button"
            disabled={rendering}
            onClick={onClose}
            aria-label="Close export dialog"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[#8a8a93] hover:bg-white/[0.08] hover:text-[#ededef] disabled:opacity-30"
          >
            <X className="h-4 w-4" strokeWidth={1.6} />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="flex gap-1 border-b border-white/[0.06] bg-[#121214] px-4 py-1.5">
          <button
            type="button"
            onClick={() => setTab('render')}
            className={`rounded-md px-3 py-1 text-[12px] font-medium transition-colors ${
              tab === 'render'
                ? 'bg-[#242428] text-[#ededef]'
                : 'text-[#8a8a93] hover:text-[#ededef]'
            }`}
          >
            Browser render
          </button>
          <button
            type="button"
            onClick={() => setTab('ffmpeg')}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1 text-[12px] font-medium transition-colors ${
              tab === 'ffmpeg'
                ? 'bg-[#242428] text-[#ededef]'
                : 'text-[#8a8a93] hover:text-[#ededef]'
            }`}
          >
            <Terminal className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>FFmpeg CLI</span>
          </button>
        </div>

        {tab === 'render' ? (
          <div className="flex flex-col gap-4 p-4">
            {/* Live preview while rendering */}
            {rendering && (
              <div className="flex flex-col gap-2">
                <div className="flex justify-center overflow-hidden rounded-lg border border-white/[0.08] bg-black p-2">
                  <canvas
                    ref={previewRef}
                    width={320}
                    height={Math.round((320 * dims.height) / dims.width)}
                    className="max-h-40 rounded"
                  />
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[#ededef]">{progress?.message}</span>
                  <span className="font-mono text-[#a1a1aa] tabular-nums">
                    {Math.round((progress?.progress ?? 0) * 100)}%
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                  <div
                    className="h-full bg-[#ef5b3a] transition-[width] duration-150"
                    style={{ width: `${Math.round((progress?.progress ?? 0) * 100)}%` }}
                  />
                </div>
              </div>
            )}

            {!rendering && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1.5">
                    <span className="text-[11px] font-medium text-[#a1a1aa]">
                      Resolution
                    </span>
                    <div className="grid grid-cols-2 gap-1">
                      {(['720p', '1080p'] as const).map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setSettings((s) => ({ ...s, resolution: r }))}
                          className={`h-8 rounded-md font-mono text-[12px] font-medium tabular-nums transition-colors ${
                            settings.resolution === r
                              ? 'bg-[#2c2c31] text-[#ededef]'
                              : 'bg-[#1a1a1d] text-[#8a8a93] hover:text-[#ededef]'
                          }`}
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                    {mp4Fallback && (
                      <p className="mt-1 text-[10px] text-[#f6c84c]" role="status">
                        MP4 is unavailable in this browser. Export will use WebM.
                      </p>
                    )}
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span className="text-[11px] font-medium text-[#a1a1aa]">
                      Frame rate
                    </span>
                    <div className="grid grid-cols-3 gap-1">
                      {([24, 30, 60] as const).map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setSettings((s) => ({ ...s, fps: f }))}
                          className={`h-8 rounded-md font-mono text-[12px] font-medium tabular-nums transition-colors ${
                            settings.fps === f
                              ? 'bg-[#2c2c31] text-[#ededef]'
                              : 'bg-[#1a1a1d] text-[#8a8a93] hover:text-[#ededef]'
                          }`}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1.5">
                    <span className="text-[11px] font-medium text-[#a1a1aa]">
                      Container
                    </span>
                    <div className="grid grid-cols-2 gap-1">
                      {(['webm', 'mp4'] as const).map((fmt) => (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => setSettings((s) => ({ ...s, format: fmt }))}
                          className={`h-8 rounded-md font-mono text-[12px] font-medium uppercase transition-colors ${
                            settings.format === fmt
                              ? 'bg-[#2c2c31] text-[#ededef]'
                              : 'bg-[#1a1a1d] text-[#8a8a93] hover:text-[#ededef]'
                          }`}
                        >
                          {fmt}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-medium text-[#a1a1aa]">Bitrate</span>
                      <span className="font-mono text-[#ededef] tabular-nums">
                        {settings.videoBitrateMbps} Mbps
                      </span>
                    </div>
                    <div className="flex h-8 items-center">
                      <input
                        type="range"
                        min={2}
                        max={20}
                        step={1}
                        value={settings.videoBitrateMbps}
                        onChange={(e) =>
                          setSettings((s) => ({
                            ...s,
                            videoBitrateMbps: Number(e.target.value),
                          }))
                        }
                        className="studio-slider"
                      />
                    </div>
                  </div>
                </div>

                <label className="flex cursor-pointer items-center justify-between rounded-lg border border-white/[0.08] bg-[#1a1a1d] px-3 py-2">
                  <span className="text-[12px] text-[#ededef]">
                    Include mixed audio tracks
                  </span>
                  <input
                    type="checkbox"
                    checked={settings.includeAudio}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, includeAudio: e.target.checked }))
                    }
                    className="h-4 w-4 accent-[#ef5b3a]"
                  />
                </label>

                {/* Summary metadata */}
                <div className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-[#111113] px-3 py-2 font-mono text-[11px] text-[#a1a1aa] tabular-nums">
                  <span>
                    {dims.width}×{dims.height} · {formatShortDuration(totalDuration)}
                  </span>
                  <span>~{estSizeMb} MB est.</span>
                </div>

                <p className="text-[11px] text-[#8a8a93]">
                  Encodes entirely on your device using <code className="font-mono text-[#a1a1aa]">{detectedMime.split(';')[0]}</code>. Renders in real time — keep this tab active while exporting.
                </p>

                {downloadResult && (
                  <div className="flex items-center justify-between rounded-lg border border-[#4cc38a]/35 bg-[#19261f] px-3 py-2 text-[12px]">
                    <span className="truncate text-[#ededef]">
                      {downloadResult.filename} ({downloadResult.sizeMb} MB)
                    </span>
                    <a
                      href={downloadResult.url}
                      download={downloadResult.filename}
                      className="flex shrink-0 items-center gap-1 font-medium text-[#4cc38a] hover:underline"
                    >
                      <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
                      <span>Download again</span>
                    </a>
                  </div>
                )}

                {progress?.phase === 'error' && (
                  <div className="rounded-lg border border-[#e5484d]/40 bg-[#2a1718] px-3 py-2 text-[12px] text-[#f3a6a8]">
                    {progress.message}
                  </div>
                )}
              </>
            )}

            <div className="flex items-center justify-end gap-2 border-t border-white/[0.06] pt-3">
              {rendering ? (
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                  className="h-8 rounded-lg border border-white/[0.12] bg-[#1a1a1d] px-4 text-[12px] font-medium text-[#ededef] hover:bg-[#242428]"
                >
                  Cancel render
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={onClose}
                    className="h-8 rounded-lg px-3 text-[12px] font-medium text-[#a1a1aa] hover:bg-white/[0.06] hover:text-[#ededef]"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={startExport}
                    className="flex h-8 items-center gap-1.5 rounded-lg bg-[#ededef] px-4 text-[12px] font-medium text-[#0d0d0e] transition-colors hover:bg-white"
                  >
                    <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>Start export</span>
                  </button>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3 p-4">
            <p className="text-[12px] leading-relaxed text-[#a1a1aa]">
              Run this generated FFmpeg command locally against your source files for lossless, faster-than-realtime H.264 or VP9 encoding.
            </p>
            <pre className="max-h-56 overflow-auto rounded-lg border border-white/[0.08] bg-[#0d0d0e] p-3 font-mono text-[11px] leading-relaxed text-[#d4d4d8]">
              {ffmpegCmd}
            </pre>
            <div className="flex items-center justify-end gap-2 border-t border-white/[0.06] pt-3">
              <button
                type="button"
                onClick={onClose}
                className="h-8 rounded-lg px-3 text-[12px] font-medium text-[#a1a1aa] hover:bg-white/[0.06] hover:text-[#ededef]"
              >
                Close
              </button>
              <button
                type="button"
                onClick={copyCommand}
                className="flex h-8 items-center gap-1.5 rounded-lg bg-[#ededef] px-4 text-[12px] font-medium text-[#0d0d0e] hover:bg-white"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5" strokeWidth={2} />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>Copy command</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
