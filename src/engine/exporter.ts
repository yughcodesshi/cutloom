import type { ExportSettings, ProjectState } from '../types/editor';
import { compositeFrame, getProjectDuration, syncVideoElements } from './compositor';
import {
  applyEqNodes,
  decodeLocalAudioBuffer,
  generateSynthBuffer,
  getCachedLocalBuffer,
  getCachedSynthBuffer,
} from './synthAudio';
import { getCanvasDimensions } from './timecode';

export interface ExportProgress {
  progress: number; // 0..1
  currentTime: number;
  totalDuration: number;
  phase: 'preparing' | 'rendering' | 'finalizing' | 'done' | 'error';
  message: string;
}

export function getSupportedMimeType(preferred: 'webm' | 'mp4'): string {
  const candidates =
    preferred === 'mp4'
      ? ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm']
      : ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  for (const mime of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return 'video/webm';
}

export async function exportProjectToVideo(
  project: ProjectState,
  settings: ExportSettings,
  previewCanvas: HTMLCanvasElement | null,
  onProgress: (p: ExportProgress) => void,
  signal: AbortSignal
): Promise<{ blob: Blob; filename: string; mimeType: string }> {
  const totalDuration = getProjectDuration(project);
  const { width, height } = getCanvasDimensions(
    project.aspectRatio,
    settings.resolution === '1080p' ? 1080 : 720
  );

  onProgress({
    progress: 0.02,
    currentTime: 0,
    totalDuration,
    phase: 'preparing',
    message: 'Preparing canvas and audio buffers…',
  });

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context for export.');
  }

  // Warm up any synth or local media audio buffers needed for export
  if (settings.includeAudio) {
    for (const clip of project.clips) {
      const isPlayableAudio =
        clip.kind === 'audio' || (clip.kind === 'video' && !clip.isFrozenFrame);
      if (!isPlayableAudio || clip.muted) continue;
      const asset = project.assets.find((a) => a.id === clip.assetId);
      if (asset?.source === 'synth' && asset.synthId) {
        await generateSynthBuffer(asset.synthId, Math.max(14, asset.duration));
      } else if (asset?.source === 'local' && asset.url && !getCachedLocalBuffer(asset.id)) {
        await decodeLocalAudioBuffer(asset.id, asset.url);
      }
    }
  }

  const stream = canvas.captureStream(settings.fps);
  let audioCtx: AudioContext | null = null;
  const activeNodes: AudioBufferSourceNode[] = [];

  if (settings.includeAudio) {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      audioCtx = new AudioCtx();
      const dest = audioCtx.createMediaStreamDestination();
      const now = audioCtx.currentTime + 0.08;

      const hasSolo = project.tracks.some((t) => t.type === 'audio' && t.solo);
      for (const clip of project.clips) {
        const isPlayableAudio =
          clip.kind === 'audio' || (clip.kind === 'video' && !clip.isFrozenFrame);
        if (!isPlayableAudio || clip.muted) continue;
        const track = project.tracks.find((t) => t.id === clip.trackId);
        if (!track || track.muted || (clip.kind === 'video' && track.hidden) || (hasSolo && !track.solo)) continue;
        const asset = project.assets.find((a) => a.id === clip.assetId);
        if (!asset) continue;

        const buffer =
          asset.source === 'synth' && asset.synthId
            ? getCachedSynthBuffer(asset.synthId)
            : getCachedLocalBuffer(asset.id);
        if (!buffer) continue;

        const src = audioCtx.createBufferSource();
        src.buffer = buffer;
        src.playbackRate.value = Math.max(0.25, Math.min(4, clip.speed));

        const gain = audioCtx.createGain();
        const vol = Math.max(0, Math.min(2, clip.volume));
        gain.gain.setValueAtTime(clip.fadeIn > 0 ? 0.0001 : vol, now + clip.startTime);
        if (clip.fadeIn > 0) {
          gain.gain.linearRampToValueAtTime(vol, now + clip.startTime + clip.fadeIn);
        }
        if (clip.fadeOut > 0) {
          const outStart = Math.max(clip.startTime, clip.startTime + clip.duration - clip.fadeOut);
          gain.gain.setValueAtTime(vol, now + outStart);
          gain.gain.linearRampToValueAtTime(0.0001, now + clip.startTime + clip.duration);
        }

        const panner = audioCtx.createStereoPanner();
        panner.pan.value = Math.max(-1, Math.min(1, clip.pan || 0));

        const eqNodes = applyEqNodes(audioCtx, clip.eqPreset);
        let chain: AudioNode = src;
        for (const n of eqNodes) {
          chain.connect(n);
          chain = n;
        }
        chain.connect(gain);
        gain.connect(panner);
        panner.connect(dest);

        const safeOffset = Math.min(clip.trimStart, Math.max(0, buffer.duration - 0.05));
        const safeDur = Math.min(clip.duration * clip.speed, buffer.duration - safeOffset);
        if (safeDur > 0.02) {
          src.start(now + clip.startTime, safeOffset, safeDur);
          activeNodes.push(src);
        }
      }

      dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
    } catch {
      // Proceed video-only if audio graph fails
    }
  }

  const mimeType = getSupportedMimeType(settings.format);
  const chunks: Blob[] = [];
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: settings.videoBitrateMbps * 1_000_000,
  });

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const stopped = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: mimeType }));
    };
    recorder.onerror = () => {
      reject(new Error('MediaRecorder encountered an encoding error.'));
    };
  });

  recorder.start(100);
  const startWall = performance.now();

  await new Promise<void>((resolve, reject) => {
    let rafId = 0;

    const cleanup = () => {
      cancelAnimationFrame(rafId);
      activeNodes.forEach((n) => {
        try {
          n.stop();
        } catch {
          // ignore
        }
      });
      audioCtx?.close().catch(() => {});
      stream.getTracks().forEach((t) => t.stop());
    };

    const tick = () => {
      if (signal.aborted) {
        cleanup();
        if (recorder.state !== 'inactive') recorder.stop();
        reject(new DOMException('Export cancelled', 'AbortError'));
        return;
      }

      const elapsed = (performance.now() - startWall) / 1000;
      const t = Math.min(totalDuration, elapsed);

      syncVideoElements(project, t, true);
      compositeFrame(ctx, project, t, {
        width,
        height,
        showGuides: false,
        selectedClipIds: [],
        isExport: true,
      });

      if (previewCanvas) {
        const pCtx = previewCanvas.getContext('2d');
        if (pCtx) {
          pCtx.drawImage(canvas, 0, 0, previewCanvas.width, previewCanvas.height);
        }
      }

      onProgress({
        progress: Math.min(0.96, 0.04 + (t / totalDuration) * 0.92),
        currentTime: t,
        totalDuration,
        phase: 'rendering',
        message: `Rendering ${t.toFixed(1)}s / ${totalDuration.toFixed(1)}s`,
      });

      if (elapsed >= totalDuration) {
        onProgress({
          progress: 0.98,
          currentTime: totalDuration,
          totalDuration,
          phase: 'finalizing',
          message: 'Finalizing container…',
        });
        cleanup();
        if (recorder.state !== 'inactive') recorder.stop();
        resolve();
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
  });

  const blob = await stopped;
  const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
  const safeName =
    project.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'cutloom-export';

  onProgress({
    progress: 1,
    currentTime: totalDuration,
    totalDuration,
    phase: 'done',
    message: `Exported ${safeName}.${ext}`,
  });

  return { blob, filename: `${safeName}.${ext}`, mimeType };
}

export function generateFfmpegCommand(
  project: ProjectState,
  settings: ExportSettings
): string {
  const { width, height } = getCanvasDimensions(
    project.aspectRatio,
    settings.resolution === '1080p' ? 1080 : 720
  );
  const videoClips = project.clips
    .filter((c) => c.kind === 'video')
    .sort((a, b) => a.startTime - b.startTime);

  const safeOut =
    (project.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'cutloom-export') +
    (settings.format === 'mp4' ? '.mp4' : '.webm');

  if (videoClips.length === 0) {
    return `# Add at least one video clip to generate an FFmpeg pipeline.\nffmpeg -f lavfi -i color=c=black:s=${width}x${height}:r=${settings.fps} -t ${getProjectDuration(
      project
    ).toFixed(1)} ${safeOut}`;
  }

  const inputs = videoClips.map((c, idx) => {
    const clean = c.name.replace(/"/g, '');
    return `  -ss ${c.trimStart.toFixed(2)} -t ${(c.duration * c.speed).toFixed(
      2
    )} -i "${clean}" # clip ${idx + 1}`;
  });

  const filters = videoClips.map((c, idx) => {
    const eq = `eq=brightness=${(c.color.brightness / 200).toFixed(
      2
    )}:contrast=${(1 + c.color.contrast / 100).toFixed(2)}:saturation=${(
      1 +
      c.color.saturation / 100
    ).toFixed(2)}`;
    const setpts = c.speed !== 1 ? `,setpts=${(1 / c.speed).toFixed(3)}*PTS` : '';
    return `[${idx}:v]scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},${eq}${setpts}[v${idx}]`;
  });

  const concatIn = videoClips.map((_, idx) => `[v${idx}]`).join('');
  const codec =
    settings.format === 'mp4'
      ? `-c:v libx264 -preset medium -b:v ${settings.videoBitrateMbps}M -pix_fmt yuv420p -c:a aac`
      : `-c:v libvpx-vp9 -b:v ${settings.videoBitrateMbps}M -c:a libopus`;

  return [
    `ffmpeg \\`,
    ...inputs.map((l) => `${l} \\`),
    `  -filter_complex "${filters.join(';')};${concatIn}concat=n=${videoClips.length}:v=1:a=0[outv]" \\`,
    `  -map "[outv]" -r ${settings.fps} ${codec} \\`,
    `  "${safeOut}"`,
  ].join('\n');
}
