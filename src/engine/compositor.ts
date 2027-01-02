import { FILTER_PRESETS } from '../data/presets';
import type {
  ClipColorGrade,
  EffectPresetId,
  MediaAsset,
  ProjectState,
  ShapeStyle,
  TextStyle,
  TimelineClip,
} from '../types/editor';
import { renderProceduralFrame, roundRectPath } from './proceduralMedia';
import { clamp } from './timecode';

// Media element caches for smooth real-time scrubbing & playback
const videoElements = new Map<string, HTMLVideoElement>();
const imageElements = new Map<string, HTMLImageElement>();

export function getOrCreateVideoElement(
  assetId: string,
  url: string
): HTMLVideoElement {
  let el = videoElements.get(assetId);
  if (!el || el.src !== url) {
    el = document.createElement('video');
    el.src = url;
    el.crossOrigin = 'anonymous';
    el.playsInline = true;
    el.muted = true; // Audio routed separately or synced when unmuted
    el.preload = 'auto';
    el.load();
    videoElements.set(assetId, el);
  }
  return el;
}

export function getOrCreateImageElement(
  key: string,
  url: string
): HTMLImageElement {
  let img = imageElements.get(key);
  if (!img || img.src !== url) {
    img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = url;
    imageElements.set(key, img);
  }
  return img;
}

export function syncVideoElements(
  project: ProjectState,
  playhead: number,
  isPlaying: boolean
): void {
  const activeVideoAssets = new Map<
    string,
    { clip: TimelineClip; sourceTime: number }
  >();

  for (const clip of project.clips) {
    if (clip.kind !== 'video' || !clip.assetId || clip.isFrozenFrame) continue;
    const track = project.tracks.find((t) => t.id === clip.trackId);
    if (track?.hidden) continue;
    if (playhead >= clip.startTime && playhead < clip.startTime + clip.duration) {
      const localT = (playhead - clip.startTime) * clip.speed;
      const sourceTime = Math.max(0, clip.trimStart + localT);
      activeVideoAssets.set(clip.assetId, { clip, sourceTime });
    }
  }

  for (const [assetId, { clip, sourceTime }] of activeVideoAssets) {
    const asset = project.assets.find((a) => a.id === assetId);
    if (!asset || asset.source !== 'local' || !asset.url) continue;
    const video = getOrCreateVideoElement(assetId, asset.url);
    video.playbackRate = clamp(clip.speed, 0.25, 4);

    if (isPlaying) {
      if (Math.abs(video.currentTime - sourceTime) > 0.28) {
        try {
          video.currentTime = Math.min(
            sourceTime,
            Number.isFinite(video.duration) && video.duration > 0
              ? video.duration - 0.05
              : sourceTime
          );
        } catch {
          // seek not ready yet
        }
      }
      if (video.paused && video.readyState >= 2) {
        video.play().catch(() => {});
      }
    } else {
      if (!video.paused) video.pause();
      if (Math.abs(video.currentTime - sourceTime) > 0.04 && video.readyState >= 1) {
        try {
          video.currentTime = Math.min(
            sourceTime,
            Number.isFinite(video.duration) && video.duration > 0
              ? video.duration - 0.05
              : sourceTime
          );
        } catch {
          // seek deferred
        }
      }
    }
  }

  // Pause inactive videos
  for (const [assetId, el] of videoElements) {
    if (!activeVideoAssets.has(assetId) && !el.paused) {
      el.pause();
    }
  }
}

export interface CompositorOptions {
  width: number;
  height: number;
  showGuides?: boolean;
  selectedClipIds?: string[];
  isExport?: boolean;
}

export interface ClipScreenBounds {
  clipId: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

function buildCssFilter(grade: ClipColorGrade): string {
  const parts: string[] = [];
  const preset = FILTER_PRESETS.find((f) => f.id === grade.filterPreset);
  const intensity = clamp(grade.filterIntensity / 100, 0, 1);

  if (preset && preset.id !== 'none' && intensity > 0.01 && preset.cssFilter !== 'none') {
    // Interpolate numeric CSS filter functions toward neutral (1 for mult, 0 for additive)
    const interpolated = preset.cssFilter.replace(
      /(brightness|contrast|saturate|sepia|grayscale)\(([\d.]+)\)/g,
      (_m, fn: string, valStr: string) => {
        const target = parseFloat(valStr);
        const neutral = fn === 'sepia' || fn === 'grayscale' ? 0 : 1;
        const mixed = neutral + (target - neutral) * intensity;
        return `${fn}(${mixed.toFixed(2)})`;
      }
    );
    parts.push(interpolated);
  }

  if (grade.brightness !== 0) {
    parts.push(`brightness(${clamp(1 + grade.brightness / 100, 0.1, 2.5).toFixed(2)})`);
  }
  if (grade.contrast !== 0) {
    parts.push(`contrast(${clamp(1 + grade.contrast / 100, 0.2, 2.5).toFixed(2)})`);
  }
  if (grade.saturation !== 0) {
    parts.push(`saturate(${clamp(1 + grade.saturation / 100, 0, 3).toFixed(2)})`);
  }
  if (grade.temperature > 0) {
    parts.push(`sepia(${((grade.temperature / 100) * 0.42).toFixed(2)})`);
  } else if (grade.temperature < 0) {
    parts.push(`hue-rotate(${((grade.temperature / 100) * 26).toFixed(1)}deg)`);
  }
  if (grade.blur > 0) {
    parts.push(`blur(${grade.blur.toFixed(1)}px)`);
  }

  return parts.length > 0 ? parts.join(' ') : 'none';
}

function computeFadeAlpha(clip: TimelineClip, localTime: number): number {
  let alpha = 1;
  if (clip.fadeIn > 0 && localTime < clip.fadeIn) {
    alpha *= clamp(localTime / clip.fadeIn, 0, 1);
  }
  const rem = clip.duration - localTime;
  if (clip.fadeOut > 0 && rem < clip.fadeOut) {
    alpha *= clamp(rem / clip.fadeOut, 0, 1);
  }
  return alpha;
}

function getTransitionState(
  clip: TimelineClip,
  localTime: number,
  width: number
): {
  alpha: number;
  offsetX: number;
  scaleBoost: number;
  wipeProgress: number;
  dipColor: string | null;
  dipOpacity: number;
} {
  let alpha = 1;
  let offsetX = 0;
  let scaleBoost = 1;
  let wipeProgress = 1;
  let dipColor: string | null = null;
  let dipOpacity = 0;

  if (clip.transitionIn !== 'none' && clip.transitionInDuration > 0 && localTime < clip.transitionInDuration) {
    const p = clamp(localTime / clip.transitionInDuration, 0, 1);
    const eased = 1 - Math.pow(1 - p, 3);
    switch (clip.transitionIn) {
      case 'dissolve':
        alpha *= eased;
        break;
      case 'dip-black':
        dipColor = '#000000';
        dipOpacity = Math.max(dipOpacity, 1 - eased);
        break;
      case 'dip-white':
        dipColor = '#ffffff';
        dipOpacity = Math.max(dipOpacity, 1 - eased);
        break;
      case 'slide-left':
        offsetX += (1 - eased) * width;
        break;
      case 'wipe-right':
        wipeProgress = Math.min(wipeProgress, eased);
        break;
      case 'zoom-push':
        scaleBoost *= 1 + (1 - eased) * 0.16;
        alpha *= eased;
        break;
    }
  }

  const remaining = clip.duration - localTime;
  if (clip.transitionOut !== 'none' && clip.transitionOutDuration > 0 && remaining < clip.transitionOutDuration) {
    const p = clamp(remaining / clip.transitionOutDuration, 0, 1);
    const eased = 1 - Math.pow(1 - p, 3);
    switch (clip.transitionOut) {
      case 'dissolve':
        alpha *= eased;
        break;
      case 'dip-black':
        dipColor = '#000000';
        dipOpacity = Math.max(dipOpacity, 1 - eased);
        break;
      case 'dip-white':
        dipColor = '#ffffff';
        dipOpacity = Math.max(dipOpacity, 1 - eased);
        break;
      case 'slide-left':
        offsetX -= (1 - eased) * width;
        break;
      case 'wipe-right':
        wipeProgress = Math.min(wipeProgress, eased);
        break;
      case 'zoom-push':
        scaleBoost *= 1 + (1 - eased) * 0.12;
        alpha *= eased;
        break;
    }
  }

  return { alpha, offsetX, scaleBoost, wipeProgress, dipColor, dipOpacity };
}

function getFontCss(style: TextStyle, scaledSize: number): string {
  const family =
    style.fontFamily === 'serif'
      ? '"Instrument Serif", Georgia, serif'
      : style.fontFamily === 'mono'
      ? '"JetBrains Mono", ui-monospace, monospace'
      : style.fontFamily === 'display'
      ? '"Inter", -apple-system, BlinkMacSystemFont, sans-serif'
      : '"Inter", -apple-system, BlinkMacSystemFont, sans-serif';
  return `${style.fontWeight} ${scaledSize}px ${family}`;
}

function drawVisualClip(
  ctx: CanvasRenderingContext2D,
  clip: TimelineClip,
  asset: MediaAsset | undefined,
  width: number,
  height: number,
  playhead: number
): ClipScreenBounds | null {
  const localTime = playhead - clip.startTime;
  const sourceTime = clip.trimStart + localTime * clip.speed;
  const fadeAlpha = computeFadeAlpha(clip, localTime);
  const tr = getTransitionState(clip, localTime, width);
  const effectiveAlpha = clamp(clip.opacity * fadeAlpha * tr.alpha, 0, 1);

  if (effectiveAlpha <= 0.002) return null;

  ctx.save();
  ctx.globalAlpha = effectiveAlpha;
  ctx.globalCompositeOperation = clip.blendMode || 'source-over';

  // Wipe clip mask if transition uses wipe
  if (tr.wipeProgress < 1) {
    ctx.beginPath();
    ctx.rect(0, 0, width * tr.wipeProgress, height);
    ctx.clip();
  }

  const cx = width * 0.5 + clip.x * (width * 0.5) + tr.offsetX;
  const cy = height * 0.5 + clip.y * (height * 0.5);

  ctx.translate(cx, cy);
  ctx.rotate((clip.rotation * Math.PI) / 180);
  const finalScale = clip.scale * tr.scaleBoost;
  ctx.scale(
    (clip.flipH ? -1 : 1) * finalScale,
    (clip.flipV ? -1 : 1) * finalScale
  );

  // Crop region
  const cropL = (clip.crop.left / 100) * width;
  const cropR = (clip.crop.right / 100) * width;
  const cropT = (clip.crop.top / 100) * height;
  const cropB = (clip.crop.bottom / 100) * height;
  if (cropL > 0 || cropR > 0 || cropT > 0 || cropB > 0) {
    ctx.beginPath();
    ctx.rect(-width / 2 + cropL, -height / 2 + cropT, width - cropL - cropR, height - cropT - cropB);
    ctx.clip();
  }

  const cssFilter = buildCssFilter(clip.color);
  if (cssFilter !== 'none') {
    ctx.filter = cssFilter;
  }

  let drawW = width;
  let drawH = height;

  if (clip.isFrozenFrame && clip.frozenDataUrl) {
    const img = getOrCreateImageElement(`frozen_${clip.id}`, clip.frozenDataUrl);
    if (img.complete && img.naturalWidth > 0) {
      ({ drawW, drawH } = computeFitRect(img.naturalWidth, img.naturalHeight, width, height, clip.fitMode));
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    }
  } else if (asset?.source === 'procedural' && asset.proceduralId) {
    ctx.save();
    ctx.translate(-width / 2, -height / 2);
    renderProceduralFrame(ctx, asset.proceduralId, width, height, sourceTime);
    ctx.restore();
  } else if (asset?.kind === 'image' && asset.url) {
    const img = getOrCreateImageElement(asset.id, asset.url);
    if (img.complete && img.naturalWidth > 0) {
      ({ drawW, drawH } = computeFitRect(img.naturalWidth, img.naturalHeight, width, height, clip.fitMode));
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    }
  } else if (asset?.kind === 'video' && asset.url) {
    const video = getOrCreateVideoElement(asset.id, asset.url);
    if (video.readyState >= 2 && video.videoWidth > 0) {
      ({ drawW, drawH } = computeFitRect(video.videoWidth, video.videoHeight, width, height, clip.fitMode));
      ctx.drawImage(video, -drawW / 2, -drawH / 2, drawW, drawH);
    } else {
      ctx.fillStyle = '#18181b';
      ctx.fillRect(-width / 2, -height / 2, width, height);
    }
  }

  // Reset filter before tint overlays
  ctx.filter = 'none';

  // Color filter preset tint overlay
  const preset = FILTER_PRESETS.find((f) => f.id === clip.color.filterPreset);
  if (preset?.overlayTint && clip.color.filterIntensity > 0) {
    ctx.save();
    ctx.globalCompositeOperation = preset.overlayBlend || 'soft-light';
    ctx.globalAlpha = effectiveAlpha * clamp(clip.color.filterIntensity / 100, 0, 1);
    ctx.fillStyle = preset.overlayTint;
    ctx.fillRect(-width / 2, -height / 2, width, height);
    ctx.restore();
  }

  // Lift / Fade wash
  if (clip.color.fade > 0) {
    ctx.fillStyle = `rgba(232, 224, 214, ${(clip.color.fade / 100) * 0.28})`;
    ctx.fillRect(-width / 2, -height / 2, width, height);
  }

  // Per-clip vignette
  if (clip.color.vignette > 0) {
    const grad = ctx.createRadialGradient(
      0,
      0,
      Math.min(width, height) * 0.28,
      0,
      0,
      Math.max(width, height) * 0.72
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(0,0,0,${(clip.color.vignette / 100) * 0.78})`);
    ctx.fillStyle = grad;
    ctx.fillRect(-width / 2, -height / 2, width, height);
  }

  ctx.restore();

  // Dip to black/white transition screen wash
  if (tr.dipColor && tr.dipOpacity > 0.01) {
    ctx.save();
    ctx.globalAlpha = tr.dipOpacity;
    ctx.fillStyle = tr.dipColor;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  const bw = drawW * finalScale;
  const bh = drawH * finalScale;
  return { clipId: clip.id, x: cx - bw / 2, y: cy - bh / 2, w: bw, h: bh };
}

function drawTextClip(
  ctx: CanvasRenderingContext2D,
  clip: TimelineClip,
  width: number,
  height: number,
  playhead: number
): ClipScreenBounds | null {
  const style = clip.textStyle;
  if (!style || !style.text.trim()) return null;

  const localTime = playhead - clip.startTime;
  const fadeAlpha = computeFadeAlpha(clip, localTime);
  const animInDur = Math.min(0.45, clip.duration * 0.35);
  const animOutDur = Math.min(0.35, clip.duration * 0.3);

  let animAlpha = 1;
  let animOffsetY = 0;
  let animScale = 1;
  let visibleText = style.text;

  // Entrance animation
  if (localTime < animInDur && style.animationIn !== 'none') {
    const p = clamp(localTime / animInDur, 0, 1);
    const eased = 1 - Math.pow(1 - p, 3);
    if (style.animationIn === 'fade') animAlpha *= eased;
    if (style.animationIn === 'slide-up') {
      animAlpha *= eased;
      animOffsetY += (1 - eased) * height * 0.045;
    }
    if (style.animationIn === 'pop') {
      animAlpha *= Math.min(1, p * 2.4);
      const overshoot = p < 0.7 ? p / 0.7 : 1 + Math.sin((p - 0.7) * Math.PI * 3.3) * 0.08 * (1 - p);
      animScale *= 0.72 + 0.28 * overshoot;
    }
    if (style.animationIn === 'zoom-in') {
      animAlpha *= eased;
      animScale *= 0.86 + 0.14 * eased;
    }
    if (style.animationIn === 'typewriter') {
      const charCount = Math.max(1, Math.round(style.text.length * p));
      visibleText = style.text.slice(0, charCount);
    }
  }

  // Exit animation
  const rem = clip.duration - localTime;
  if (rem < animOutDur && style.animationOut !== 'none') {
    const p = clamp(rem / animOutDur, 0, 1);
    const eased = 1 - Math.pow(1 - p, 3);
    if (style.animationOut === 'fade') animAlpha *= eased;
    if (style.animationOut === 'slide-up') {
      animAlpha *= eased;
      animOffsetY -= (1 - eased) * height * 0.025;
    }
    if (style.animationOut === 'pop' || style.animationOut === 'zoom-in') {
      animAlpha *= eased;
      animScale *= 0.92 + 0.08 * eased;
    }
  }

  const totalAlpha = clamp(clip.opacity * fadeAlpha * animAlpha, 0, 1);
  if (totalAlpha <= 0.004) return null;

  const scaleUnit = Math.min(width, height) / 1080;
  const scaledSize = Math.max(12, style.fontSize * scaleUnit);
  const cx = width * 0.5 + clip.x * (width * 0.5);
  const cy = height * 0.5 + clip.y * (height * 0.5) + animOffsetY;

  ctx.save();
  ctx.globalAlpha = totalAlpha;
  ctx.translate(cx, cy);
  ctx.rotate((clip.rotation * Math.PI) / 180);
  ctx.scale(clip.scale * animScale, clip.scale * animScale);

  ctx.font = getFontCss(style, scaledSize);
  ctx.textBaseline = 'middle';
  ctx.textAlign = style.align;

  // Word-wrap within 84% of canvas width
  const maxWidth = width * 0.84;
  const lines = wrapText(ctx, visibleText, maxWidth);
  const lineHeightPx = scaledSize * style.lineHeight;
  const totalTextH = lines.length * lineHeightPx;

  let maxLineW = 0;
  for (const line of lines) {
    const m = ctx.measureText(line);
    if (m.width > maxLineW) maxLineW = m.width;
  }

  const padX = style.bgPaddingX * scaleUnit;
  const padY = style.bgPaddingY * scaleUnit;
  const boxW = maxLineW + padX * 2;
  const boxH = totalTextH + padY * 2;

  const boxLeft = style.align === 'left' ? 0 : style.align === 'right' ? -boxW : -boxW / 2;
  const textX =
    style.align === 'left'
      ? boxLeft + padX
      : style.align === 'right'
      ? boxLeft + boxW - padX
      : 0;

  // Optional background pill/card
  if (style.bgOpacity > 0.01) {
    ctx.save();
    ctx.globalAlpha = totalAlpha * style.bgOpacity;
    ctx.fillStyle = style.bgColor;
    const rad =
      style.bgRadius >= 500
        ? boxH / 2
        : style.bgRadius * scaleUnit;
    roundRectPath(ctx, boxLeft, -boxH / 2, boxW, boxH, rad);
    ctx.fill();
    ctx.restore();
  }

  if (style.shadow) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.58)';
    ctx.shadowBlur = Math.max(4, scaledSize * 0.24);
    ctx.shadowOffsetY = Math.max(2, scaledSize * 0.06);
  }

  // Slight letter-spacing handling for browsers that support ctx.letterSpacing
  if ('letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${
      style.letterSpacing * scaleUnit
    }px`;
  }

  // Optional word-by-word karaoke highlighting synced to clip progress
  const allWords = visibleText.trim().split(/\s+/).filter(Boolean);
  const activeWordIdx =
    style.wordHighlightColor && allWords.length > 0
      ? Math.min(
          allWords.length - 1,
          Math.floor((clamp(localTime / Math.max(0.1, clip.duration), 0, 0.999)) * allWords.length)
        )
      : -1;
  let runningWordIdx = 0;

  lines.forEach((line, idx) => {
    const ly = -totalTextH / 2 + (idx + 0.5) * lineHeightPx;
    if (activeWordIdx >= 0 && style.wordHighlightColor) {
      const lineWords = line.split(' ');
      const lineW = ctx.measureText(line).width;
      const prevAlign = ctx.textAlign;
      ctx.textAlign = 'left';
      let cursorX =
        prevAlign === 'left'
          ? textX
          : prevAlign === 'right'
          ? textX - lineW
          : -lineW / 2;
      const spaceW = ctx.measureText(' ').width;
      lineWords.forEach((w) => {
        const isWordActive = runningWordIdx === activeWordIdx;
        if (style.strokeWidth > 0) {
          ctx.lineWidth = style.strokeWidth * 2 * scaleUnit;
          ctx.strokeStyle = style.strokeColor;
          ctx.lineJoin = 'round';
          ctx.strokeText(w, cursorX, ly);
        }
        ctx.fillStyle = isWordActive ? style.wordHighlightColor! : style.color;
        ctx.fillText(w, cursorX, ly);
        cursorX += ctx.measureText(w).width + spaceW;
        if (w.trim().length > 0) runningWordIdx += 1;
      });
      ctx.textAlign = prevAlign;
    } else {
      if (style.strokeWidth > 0) {
        ctx.lineWidth = style.strokeWidth * 2 * scaleUnit;
        ctx.strokeStyle = style.strokeColor;
        ctx.lineJoin = 'round';
        ctx.strokeText(line, textX, ly);
      }
      ctx.fillStyle = style.color;
      ctx.fillText(line, textX, ly);
    }
  });

  ctx.restore();

  const bW = Math.max(boxW, 80 * scaleUnit) * clip.scale;
  const bH = Math.max(boxH, 40 * scaleUnit) * clip.scale;
  const boundsLeft = style.align === 'left' ? 0 : style.align === 'right' ? -bW : -bW / 2;
  return { clipId: clip.id, x: cx + boundsLeft, y: cy - bH / 2, w: bW, h: bH };
}

function drawShapeClip(
  ctx: CanvasRenderingContext2D,
  clip: TimelineClip,
  shape: ShapeStyle,
  width: number,
  height: number,
  playhead: number,
  totalDuration: number
): ClipScreenBounds {
  const localTime = playhead - clip.startTime;
  const fadeAlpha = computeFadeAlpha(clip, localTime);
  const scaleUnit = Math.min(width, height) / 1080;
  const cx = width * 0.5 + clip.x * (width * 0.5);
  const cy = height * 0.5 + clip.y * (height * 0.5);

  ctx.save();
  ctx.globalAlpha = clamp(clip.opacity * fadeAlpha, 0, 1);
  ctx.translate(cx, cy);
  ctx.rotate((clip.rotation * Math.PI) / 180);
  ctx.scale(clip.scale, clip.scale);

  let bw = 180 * scaleUnit;
  let bh = 80 * scaleUnit;

  switch (shape.kind) {
    case 'tally-badge': {
      bw = 152 * scaleUnit;
      bh = 56 * scaleUnit;
      roundRectPath(ctx, -bw / 2, -bh / 2, bw, bh, 12 * scaleUnit);
      ctx.fillStyle = shape.color;
      ctx.fill();
      ctx.strokeStyle = 'rgba(237,237,239,0.2)';
      ctx.lineWidth = 2 * scaleUnit;
      ctx.stroke();

      const blink = Math.floor(playhead * 2) % 2 === 0 ? 1 : 0.45;
      ctx.beginPath();
      ctx.arc(-bw * 0.24, 0, 9 * scaleUnit, 0, Math.PI * 2);
      ctx.fillStyle = shape.accentColor;
      ctx.globalAlpha *= blink;
      ctx.fill();
      ctx.globalAlpha = clamp(clip.opacity * fadeAlpha, 0, 1);

      ctx.fillStyle = '#ededef';
      ctx.font = `600 ${Math.round(24 * scaleUnit)}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(shape.label || 'REC', -bw * 0.08, 1 * scaleUnit);
      break;
    }
    case 'frame-border': {
      bw = width * 0.86;
      bh = height * 0.84;
      const corner = Math.min(bw, bh) * 0.08;
      ctx.strokeStyle = shape.color;
      ctx.lineWidth = Math.max(2, shape.strokeWidth * scaleUnit);
      ctx.beginPath();
      // Top-left
      ctx.moveTo(-bw / 2, -bh / 2 + corner);
      ctx.lineTo(-bw / 2, -bh / 2);
      ctx.lineTo(-bw / 2 + corner, -bh / 2);
      // Top-right
      ctx.moveTo(bw / 2 - corner, -bh / 2);
      ctx.lineTo(bw / 2, -bh / 2);
      ctx.lineTo(bw / 2, -bh / 2 + corner);
      // Bottom-left
      ctx.moveTo(-bw / 2, bh / 2 - corner);
      ctx.lineTo(-bw / 2, bh / 2);
      ctx.lineTo(-bw / 2 + corner, bh / 2);
      // Bottom-right
      ctx.moveTo(bw / 2 - corner, bh / 2);
      ctx.lineTo(bw / 2, bh / 2);
      ctx.lineTo(bw / 2, bh / 2 - corner);
      ctx.stroke();
      break;
    }
    case 'progress-bar': {
      bw = width * 0.72;
      bh = 10 * scaleUnit;
      const prog = totalDuration > 0 ? clamp(playhead / totalDuration, 0, 1) : 0;
      roundRectPath(ctx, -bw / 2, -bh / 2, bw, bh, bh / 2);
      ctx.fillStyle = shape.color;
      ctx.fill();
      if (prog > 0.005) {
        roundRectPath(ctx, -bw / 2, -bh / 2, Math.max(bh, bw * prog), bh, bh / 2);
        ctx.fillStyle = shape.accentColor;
        ctx.fill();
      }
      break;
    }
    case 'circle-callout': {
      bw = 220 * scaleUnit;
      bh = 220 * scaleUnit;
      ctx.beginPath();
      ctx.arc(0, 0, 96 * scaleUnit, 0, Math.PI * 2);
      ctx.strokeStyle = shape.color;
      ctx.lineWidth = Math.max(3, shape.strokeWidth * 1.4 * scaleUnit);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 8 * scaleUnit, 0, Math.PI * 2);
      ctx.fillStyle = shape.accentColor;
      ctx.fill();
      break;
    }
    case 'arrow-right': {
      bw = 180 * scaleUnit;
      bh = 90 * scaleUnit;
      ctx.strokeStyle = shape.color;
      ctx.lineWidth = Math.max(4, shape.strokeWidth * 2 * scaleUnit);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-bw * 0.42, 0);
      ctx.lineTo(bw * 0.36, 0);
      ctx.moveTo(bw * 0.14, -bh * 0.32);
      ctx.lineTo(bw * 0.38, 0);
      ctx.lineTo(bw * 0.14, bh * 0.32);
      ctx.stroke();
      break;
    }
    case 'location-pin': {
      const label = shape.label || 'Kyoto, JP';
      ctx.font = `500 ${Math.round(28 * scaleUnit)}px "Inter", sans-serif`;
      const tw = ctx.measureText(label).width;
      bw = tw + 86 * scaleUnit;
      bh = 62 * scaleUnit;
      roundRectPath(ctx, -bw / 2, -bh / 2, bw, bh, bh / 2);
      ctx.fillStyle = shape.color;
      ctx.fill();
      ctx.strokeStyle = 'rgba(237,237,239,0.22)';
      ctx.lineWidth = 2 * scaleUnit;
      ctx.stroke();
      // Pin dot
      ctx.beginPath();
      ctx.arc(-bw / 2 + 32 * scaleUnit, -2 * scaleUnit, 9 * scaleUnit, 0, Math.PI * 2);
      ctx.fillStyle = shape.accentColor;
      ctx.fill();
      ctx.fillStyle = '#ededef';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, -bw / 2 + 54 * scaleUnit, 0);
      break;
    }
  }

  ctx.restore();
  return {
    clipId: clip.id,
    x: cx - (bw * clip.scale) / 2,
    y: cy - (bh * clip.scale) / 2,
    w: bw * clip.scale,
    h: bh * clip.scale,
  };
}

function applyPostEffect(
  ctx: CanvasRenderingContext2D,
  preset: EffectPresetId,
  intensityPct: number,
  width: number,
  height: number,
  playhead: number
): void {
  const intensity = clamp(intensityPct / 100, 0, 1);
  if (preset === 'none' || intensity <= 0.01) return;

  ctx.save();
  switch (preset) {
    case 'film-grain': {
      const count = Math.round(900 * intensity);
      const seedBase = Math.floor(playhead * 24) * 997;
      for (let i = 0; i < count; i++) {
        const s1 = Math.sin(seedBase + i * 12.9898) * 43758.5453;
        const s2 = Math.sin(seedBase + i * 78.233 + 1.3) * 24634.6345;
        const x = (s1 - Math.floor(s1)) * width;
        const y = (s2 - Math.floor(s2)) * height;
        const light = i % 2 === 0;
        ctx.fillStyle = light
          ? `rgba(255,250,242,${0.12 * intensity})`
          : `rgba(10,10,12,${0.14 * intensity})`;
        ctx.fillRect(x, y, 2, 2);
      }
      break;
    }
    case 'vignette': {
      const grad = ctx.createRadialGradient(
        width / 2,
        height / 2,
        Math.min(width, height) * 0.25,
        width / 2,
        height / 2,
        Math.max(width, height) * 0.72
      );
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, `rgba(0,0,0,${0.78 * intensity})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
      break;
    }
    case 'letterbox': {
      const targetRatio = 2.39;
      const currentRatio = width / height;
      const barH =
        currentRatio < targetRatio
          ? ((height - width / targetRatio) / 2) * intensity
          : height * 0.12 * intensity;
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, width, barH);
      ctx.fillRect(0, height - barH, width, barH);
      break;
    }
    case 'rgb-split': {
      ctx.globalCompositeOperation = 'screen';
      const shift = Math.round(6 * intensity * (Math.sin(playhead * 14) * 0.5 + 0.5) + 2);
      ctx.fillStyle = `rgba(239, 91, 58, ${0.1 * intensity})`;
      ctx.fillRect(-shift, 0, width, height);
      ctx.fillStyle = `rgba(60, 180, 215, ${0.09 * intensity})`;
      ctx.fillRect(shift, 0, width, height);
      break;
    }
    case 'halation': {
      const glow = ctx.createRadialGradient(
        width * 0.5,
        height * 0.48,
        Math.min(width, height) * 0.08,
        width * 0.5,
        height * 0.5,
        Math.min(width, height) * 0.68
      );
      glow.addColorStop(0, `rgba(248, 134, 84, ${0.22 * intensity})`);
      glow.addColorStop(1, 'rgba(248, 134, 84, 0)');
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);
      break;
    }
    case 'vhs-scan': {
      ctx.fillStyle = `rgba(0, 0, 0, ${0.24 * intensity})`;
      const step = Math.max(4, Math.round(height / 180));
      for (let y = 0; y < height; y += step) {
        ctx.fillRect(0, y, width, 1);
      }
      break;
    }
    case 'handheld-shake': {
      // Handled via subtle edge breathing frame overlay when applied as adjustment layer
      const pulse = Math.sin(playhead * 11.3) * Math.cos(playhead * 4.7) * 0.012 * intensity;
      ctx.strokeStyle = `rgba(0,0,0,${0.18 * intensity})`;
      ctx.lineWidth = Math.max(2, Math.abs(pulse) * width);
      ctx.strokeRect(0, 0, width, height);
      break;
    }
  }
  ctx.restore();
}

// Keep separate reusable buffers for the preview and export canvases.
const adjustmentBuffers = new WeakMap<HTMLCanvasElement, CanvasRenderingContext2D>();

function applyAdjustmentFilter(
  ctx: CanvasRenderingContext2D,
  clip: TimelineClip,
  width: number,
  height: number
): void {
  const preset = FILTER_PRESETS.find((f) => f.id === clip.filterPreset);
  if (!preset || preset.id === 'none') return;
  const intensity = clamp((clip.effectIntensity ?? 100) / 100, 0, 1);
  if (intensity === 0) return;

  let layer = adjustmentBuffers.get(ctx.canvas);
  if (!layer) {
    layer = document.createElement('canvas').getContext('2d') ?? undefined;
    if (layer) adjustmentBuffers.set(ctx.canvas, layer);
  }

  if (layer && 'filter' in layer) {
    if (layer.canvas.width !== width) layer.canvas.width = width;
    if (layer.canvas.height !== height) layer.canvas.height = height;

    // Grade the composite at full strength, including the tint, before blending once.
    layer.save();
    layer.clearRect(0, 0, width, height);
    layer.filter = preset.cssFilter;
    layer.drawImage(ctx.canvas, 0, 0);
    layer.filter = 'none';
    if (preset.overlayTint) {
      layer.globalCompositeOperation = preset.overlayBlend || 'soft-light';
      layer.fillStyle = preset.overlayTint;
      layer.fillRect(0, 0, width, height);
    }
    layer.restore();

    ctx.save();
    // The sampled pixels already include any camera shake.
    ctx.resetTransform();
    ctx.globalAlpha = intensity;
    ctx.drawImage(layer.canvas, 0, 0);
    ctx.restore();
    return;
  }

  // Keep the existing approximations on browsers without Canvas 2D filters.
  ctx.save();
  if (preset.overlayTint) {
    ctx.globalCompositeOperation = preset.overlayBlend || 'soft-light';
    ctx.globalAlpha = intensity;
    ctx.fillStyle = preset.overlayTint;
    ctx.fillRect(0, 0, width, height);
  } else if (preset.id === 'mono-400') {
    ctx.globalCompositeOperation = 'saturation';
    ctx.globalAlpha = intensity;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, width, height);
  } else if (preset.id === 'daylight') {
    ctx.globalCompositeOperation = 'soft-light';
    ctx.globalAlpha = 0.25 * intensity;
    ctx.fillStyle = '#dce8f5';
    ctx.fillRect(0, 0, width, height);
  }
  ctx.restore();
}

function computeFitRect(
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  mode: 'cover' | 'contain'
): { drawW: number; drawH: number } {
  const srcRatio = srcW / srcH;
  const dstRatio = dstW / dstH;
  if (mode === 'contain') {
    if (srcRatio > dstRatio) {
      return { drawW: dstW, drawH: dstW / srcRatio };
    }
    return { drawW: dstH * srcRatio, drawH: dstH };
  }
  if (srcRatio > dstRatio) {
    return { drawW: dstH * srcRatio, drawH: dstH };
  }
  return { drawW: dstW, drawH: dstW / srcRatio };
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];
  for (const para of paragraphs) {
    const words = para.split(' ');
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = word;
      } else {
        current = test;
      }
    }
    lines.push(current);
  }
  return lines;
}

export function getProjectDuration(project: ProjectState): number {
  let max = 0;
  for (const clip of project.clips) {
    const end = clip.startTime + clip.duration;
    if (end > max) max = end;
  }
  return Math.max(4, max);
}

export function compositeFrame(
  ctx: CanvasRenderingContext2D,
  project: ProjectState,
  playhead: number,
  options: CompositorOptions
): ClipScreenBounds[] {
  const { width, height, showGuides = false, selectedClipIds = [], isExport = false } = options;
  const bounds: ClipScreenBounds[] = [];
  const totalDuration = getProjectDuration(project);

  // Clear frame with project background
  ctx.save();
  ctx.fillStyle = project.backgroundColor || '#0d0d0e';
  ctx.fillRect(0, 0, width, height);
  ctx.restore();

  // Tracks are ordered top-to-bottom in the UI; render bottom-to-top!
  const renderTracks = [...project.tracks].reverse().filter((t) => !t.hidden && t.type !== 'audio');

  // Optional handheld shake camera offset if an active effect clip uses handheld-shake
  let shakeX = 0;
  let shakeY = 0;
  for (const track of renderTracks) {
    if (track.type !== 'effect') continue;
    for (const clip of project.clips) {
      if (
        clip.trackId === track.id &&
        clip.effectPreset === 'handheld-shake' &&
        playhead >= clip.startTime &&
        playhead < clip.startTime + clip.duration
      ) {
        const amp = ((clip.effectIntensity ?? 60) / 100) * Math.min(width, height) * 0.012;
        shakeX += Math.sin(playhead * 8.3) * amp;
        shakeY += Math.cos(playhead * 6.7) * amp * 0.7;
      }
    }
  }

  const hasShake = shakeX !== 0 || shakeY !== 0;
  if (hasShake) {
    ctx.save();
    ctx.translate(shakeX, shakeY);
    ctx.scale(1.03, 1.03);
    ctx.translate(-width * 0.015, -height * 0.015);
  }

  for (const track of renderTracks) {
    const activeClips = project.clips
      .filter(
        (c) =>
          c.trackId === track.id &&
          playhead >= c.startTime &&
          playhead < c.startTime + c.duration
      )
      .sort((a, b) => a.startTime - b.startTime);

    for (const clip of activeClips) {
      if (clip.kind === 'video' || clip.kind === 'image') {
        const asset = project.assets.find((a) => a.id === clip.assetId);
        const b = drawVisualClip(ctx, clip, asset, width, height, playhead);
        if (b) bounds.push(b);
      } else if (clip.kind === 'filter') {
        applyAdjustmentFilter(ctx, clip, width, height);
      } else if (clip.kind === 'effect' && clip.effectPreset) {
        applyPostEffect(
          ctx,
          clip.effectPreset,
          clip.effectIntensity ?? 70,
          width,
          height,
          playhead
        );
      } else if (clip.kind === 'shape' && clip.shapeStyle) {
        const b = drawShapeClip(
          ctx,
          clip,
          clip.shapeStyle,
          width,
          height,
          playhead,
          totalDuration
        );
        bounds.push(b);
      } else if (clip.kind === 'text') {
        const b = drawTextClip(ctx, clip, width, height, playhead);
        if (b) bounds.push(b);
      }
    }
  }

  if (hasShake) {
    ctx.restore();
  }

  // Interactive overlays (never included in exported video!)
  if (!isExport) {
    if (showGuides) {
      ctx.save();
      ctx.strokeStyle = 'rgba(237, 237, 239, 0.22)';
      ctx.lineWidth = Math.max(1, width / 1000);
      ctx.setLineDash([6, 6]);
      // Rule of thirds
      for (const f of [1 / 3, 2 / 3]) {
        ctx.beginPath();
        ctx.moveTo(width * f, 0);
        ctx.lineTo(width * f, height);
        ctx.moveTo(0, height * f);
        ctx.lineTo(width, height * f);
        ctx.stroke();
      }
      // Title safe 80% box
      ctx.strokeStyle = 'rgba(239, 91, 58, 0.35)';
      ctx.setLineDash([]);
      ctx.strokeRect(width * 0.1, height * 0.1, width * 0.8, height * 0.8);
      ctx.restore();
    }

    // Selected overlay bounding box for direct canvas dragging
    for (const selId of selectedClipIds) {
      const b = bounds.find((x) => x.clipId === selId);
      const clip = project.clips.find((c) => c.id === selId);
      if (!b || !clip) continue;
      if (clip.kind === 'video' && clip.scale === 1 && clip.x === 0 && clip.y === 0) continue;
      ctx.save();
      ctx.strokeStyle = '#ef5b3a';
      ctx.lineWidth = Math.max(2, width / 420);
      ctx.strokeRect(b.x, b.y, b.w, b.h);
      const hs = Math.max(8, width / 100);
      ctx.fillStyle = '#ededef';
      ctx.strokeStyle = '#ef5b3a';
      const corners = [
        [b.x, b.y],
        [b.x + b.w, b.y],
        [b.x, b.y + b.h],
        [b.x + b.w, b.y + b.h],
      ];
      for (const [cx, cy] of corners) {
        ctx.fillRect(cx - hs / 2, cy - hs / 2, hs, hs);
        ctx.strokeRect(cx - hs / 2, cy - hs / 2, hs, hs);
      }
      ctx.restore();
    }
  }

  return bounds;
}
