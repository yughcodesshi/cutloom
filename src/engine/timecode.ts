import type { AspectRatio, CaptionStyleId, TimelineClip } from '../types/editor';

export function formatTimecode(seconds: number, fps = 30): string {
  const clamped = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const totalFrames = Math.floor(clamped * fps + 1e-6);
  const frames = totalFrames % fps;
  const totalSeconds = Math.floor(totalFrames / fps);
  const secs = totalSeconds % 60;
  const mins = Math.floor(totalSeconds / 60) % 60;
  const hours = Math.floor(totalSeconds / 3600);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(hours)}:${pad(mins)}:${pad(secs)}:${pad(frames)}`;
}

export function formatRulerTime(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  const tenths = Math.floor((clamped - Math.floor(clamped)) * 10);
  if (mins > 0) {
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return tenths > 0
    ? `00:${String(secs).padStart(2, '0')}.${tenths}`
    : `00:${String(secs).padStart(2, '0')}`;
}

export function formatShortDuration(seconds: number): string {
  const s = Math.max(0, seconds);
  if (s < 60) return `${s.toFixed(1)}s`;
  const m = Math.floor(s / 60);
  const rem = Math.floor(s % 60);
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function getCanvasDimensions(
  aspectRatio: AspectRatio,
  baseHeight: 720 | 1080 = 1080
): { width: number; height: number } {
  switch (aspectRatio) {
    case '16:9':
      return baseHeight === 1080
        ? { width: 1920, height: 1080 }
        : { width: 1280, height: 720 };
    case '9:16':
      return baseHeight === 1080
        ? { width: 1080, height: 1920 }
        : { width: 720, height: 1280 };
    case '1:1':
      return baseHeight === 1080
        ? { width: 1080, height: 1080 }
        : { width: 720, height: 720 };
    case '4:5':
      return baseHeight === 1080
        ? { width: 1080, height: 1350 }
        : { width: 720, height: 900 };
  }
}

function toSrtTimestamp(seconds: number, vtt = false): string {
  const msTotal = Math.max(0, Math.round(seconds * 1000));
  const ms = msTotal % 1000;
  const sTotal = Math.floor(msTotal / 1000);
  const secs = sTotal % 60;
  const mins = Math.floor(sTotal / 60) % 60;
  const hrs = Math.floor(sTotal / 3600);
  const p2 = (n: number) => String(n).padStart(2, '0');
  const p3 = (n: number) => String(n).padStart(3, '0');
  const sep = vtt ? '.' : ',';
  return `${p2(hrs)}:${p2(mins)}:${p2(secs)}${sep}${p3(ms)}`;
}

function parseTimestamp(str: string): number | null {
  const clean = str.trim().replace(',', '.');
  const parts = clean.split(':');
  if (parts.length !== 2 && parts.length !== 3) return null;
  if (!parts.every((p) => /^\d+(?:\.\d+)?$/.test(p))) return null;
  const nums = parts.map((p) => Number.parseFloat(p));
  if (!nums.every((n) => Number.isFinite(n) && n >= 0)) return null;
  if (nums.length === 3) {
    return nums[0] * 3600 + nums[1] * 60 + nums[2];
  }
  return nums[0] * 60 + nums[1];
}

export function exportCaptionsAsSRT(clips: TimelineClip[]): string {
  const captions = clips
    .filter((c) => c.kind === 'text' && c.textStyle?.text.trim())
    .sort((a, b) => a.startTime - b.startTime);

  return captions
    .map((c, idx) => {
      const start = toSrtTimestamp(c.startTime, false);
      const end = toSrtTimestamp(c.startTime + c.duration, false);
      return `${idx + 1}\n${start} --> ${end}\n${c.textStyle!.text.trim()}`;
    })
    .join('\n\n');
}

export function exportCaptionsAsVTT(clips: TimelineClip[]): string {
  const captions = clips
    .filter((c) => c.kind === 'text' && c.textStyle?.text.trim())
    .sort((a, b) => a.startTime - b.startTime);

  const body = captions
    .map((c) => {
      const start = toSrtTimestamp(c.startTime, true);
      const end = toSrtTimestamp(c.startTime + c.duration, true);
      return `${start} --> ${end}\n${c.textStyle!.text.trim()}`;
    })
    .join('\n\n');

  return `WEBVTT\n\n${body}`;
}

export interface ParsedCaptionCue {
  startTime: number;
  duration: number;
  text: string;
}

export function parseSubtitleFile(raw: string): ParsedCaptionCue[] {
  const normalized = raw
    .replace(/\r\n/g, '\n')
    .replace(/^WEBVTT[^\n]*\n+/, '')
    .trim();
  if (!normalized) return [];

  const blocks = normalized.split(/\n{2,}/);
  const cues: ParsedCaptionCue[] = [];

  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) continue;
    const timeLineIndex = lines.findIndex((l) => l.includes('-->'));
    if (timeLineIndex === -1) continue;
    const [startRaw, endRaw] = lines[timeLineIndex].split('-->');
    if (!startRaw || !endRaw) continue;
    const startTime = parseTimestamp(startRaw);
    const endTime = parseTimestamp(endRaw.trim().split(/\s+/)[0]);
    const text = lines
      .slice(timeLineIndex + 1)
      .join('\n')
      .replace(/<[^>]+>/g, '');
    if (
      text &&
      startTime !== null &&
      endTime !== null &&
      Number.isFinite(startTime) &&
      Number.isFinite(endTime) &&
      startTime >= 0 &&
      endTime > startTime
    ) {
      cues.push({ startTime, duration: Math.max(0.4, endTime - startTime), text });
    }
  }
  return cues;
}

export function getCaptionPresetDefaults(style: CaptionStyleId) {
  switch (style) {
    case 'karaoke':
      return {
        fontFamily: 'sans' as const,
        fontSize: 54,
        fontWeight: 700 as const,
        color: 'rgba(237,237,239,0.58)',
        wordHighlightColor: '#f6c84c',
        bgColor: '#0d0d0e',
        bgOpacity: 0.55,
        bgRadius: 12,
        bgPaddingX: 22,
        bgPaddingY: 10,
        strokeColor: '#0d0d0e',
        strokeWidth: 2,
        shadow: true,
      };
    case 'creator':
      return {
        fontFamily: 'sans' as const,
        fontSize: 56,
        fontWeight: 700 as const,
        color: '#ededef',
        wordHighlightColor: '#ef5b3a',
        bgColor: '#000000',
        bgOpacity: 0,
        bgRadius: 0,
        bgPaddingX: 0,
        bgPaddingY: 0,
        strokeColor: '#0d0d0e',
        strokeWidth: 4,
        shadow: true,
      };
    case 'tally':
      return {
        fontFamily: 'mono' as const,
        fontSize: 38,
        fontWeight: 500 as const,
        color: '#ededef',
        wordHighlightColor: undefined,
        bgColor: '#ef5b3a',
        bgOpacity: 0.94,
        bgRadius: 8,
        bgPaddingX: 22,
        bgPaddingY: 10,
        strokeColor: '#000000',
        strokeWidth: 0,
        shadow: false,
      };
    case 'editorial':
      return {
        fontFamily: 'serif' as const,
        fontSize: 60,
        fontWeight: 400 as const,
        color: '#f5f2eb',
        wordHighlightColor: undefined,
        bgColor: '#141416',
        bgOpacity: 0.68,
        bgRadius: 6,
        bgPaddingX: 26,
        bgPaddingY: 10,
        strokeColor: '#000000',
        strokeWidth: 0,
        shadow: false,
      };
    case 'cinema':
      return {
        fontFamily: 'serif' as const,
        fontSize: 56,
        fontWeight: 400 as const,
        color: '#f5f2eb',
        wordHighlightColor: undefined,
        bgColor: '#000000',
        bgOpacity: 0,
        bgRadius: 0,
        bgPaddingX: 16,
        bgPaddingY: 8,
        strokeColor: '#0d0d0e',
        strokeWidth: 0,
        shadow: true,
      };
    case 'highlight':
      return {
        fontFamily: 'sans' as const,
        fontSize: 50,
        fontWeight: 700 as const,
        color: '#0d0d0e',
        wordHighlightColor: undefined,
        bgColor: '#f6c84c',
        bgOpacity: 0.96,
        bgRadius: 10,
        bgPaddingX: 20,
        bgPaddingY: 10,
        strokeColor: '#000000',
        strokeWidth: 0,
        shadow: false,
      };
    case 'pill':
      return {
        fontFamily: 'sans' as const,
        fontSize: 42,
        fontWeight: 500 as const,
        color: '#ededef',
        wordHighlightColor: undefined,
        bgColor: '#121214',
        bgOpacity: 0.78,
        bgRadius: 999,
        bgPaddingX: 28,
        bgPaddingY: 12,
        strokeColor: '#000000',
        strokeWidth: 0,
        shadow: false,
      };
    case 'minimal':
      return {
        fontFamily: 'sans' as const,
        fontSize: 40,
        fontWeight: 500 as const,
        color: '#ffffff',
        wordHighlightColor: undefined,
        bgColor: '#000000',
        bgOpacity: 0,
        bgRadius: 0,
        bgPaddingX: 0,
        bgPaddingY: 0,
        strokeColor: '#0d0d0e',
        strokeWidth: 3,
        shadow: true,
      };
  }
}

export function splitTranscriptToCues(
  transcript: string,
  startAt = 0,
  wordsPerCue = 5,
  secsPerWord = 0.42
): ParsedCaptionCue[] {
  const words = transcript
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
  if (words.length === 0) return [];
  const cues: ParsedCaptionCue[] = [];
  let cursor = Math.max(0, startAt);
  for (let i = 0; i < words.length; i += wordsPerCue) {
    const chunk = words.slice(i, i + wordsPerCue);
    const dur = Math.max(1.4, Number((chunk.length * secsPerWord + 0.35).toFixed(2)));
    cues.push({
      startTime: Number(cursor.toFixed(2)),
      duration: dur,
      text: chunk.join(' '),
    });
    cursor += dur;
  }
  return cues;
}

export function generateId(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}
