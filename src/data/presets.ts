import type {
  AspectRatio,
  CaptionStyleId,
  EffectPresetId,
  FilterPresetId,
  MediaAsset,
  ShapeKind,
  TextAnimationType,
  TextStyle,
  TransitionType,
} from '../types/editor';

export interface AspectRatioOption {
  id: AspectRatio;
  label: string;
  desc: string;
  ratio: number;
}

export const ASPECT_RATIOS: AspectRatioOption[] = [
  { id: '16:9', label: '16:9', desc: 'YouTube / Film', ratio: 16 / 9 },
  { id: '9:16', label: '9:16', desc: 'Reels / Shorts', ratio: 9 / 16 },
  { id: '1:1', label: '1:1', desc: 'Square Feed', ratio: 1 },
  { id: '4:5', label: '4:5', desc: 'Portrait Post', ratio: 4 / 5 },
];

export interface FilterPresetMeta {
  id: FilterPresetId;
  name: string;
  cssFilter: string;
  overlayTint?: string;
  overlayBlend?: GlobalCompositeOperation;
  previewGradient: string;
}

export const FILTER_PRESETS: FilterPresetMeta[] = [
  {
    id: 'none',
    name: 'Original',
    cssFilter: 'none',
    previewGradient: 'linear-gradient(135deg, #2d2d31, #1c1c1f)',
  },
  {
    id: 'daylight',
    name: 'Daylight Crisp',
    cssFilter: 'brightness(1.06) contrast(1.08) saturate(1.12)',
    previewGradient: 'linear-gradient(135deg, #5d86a8, #c7b59a)',
  },
  {
    id: 'portra-warm',
    name: 'Warm Stock 400',
    cssFilter: 'brightness(1.04) contrast(0.96) saturate(1.15) sepia(0.16)',
    overlayTint: 'rgba(244, 179, 121, 0.14)',
    overlayBlend: 'soft-light',
    previewGradient: 'linear-gradient(135deg, #c98657, #684f44)',
  },
  {
    id: 'teal-amber',
    name: 'Cinema Teal',
    cssFilter: 'contrast(1.18) saturate(1.12)',
    overlayTint: 'rgba(32, 122, 134, 0.22)',
    overlayBlend: 'color',
    previewGradient: 'linear-gradient(135deg, #1b5c69, #d47b43)',
  },
  {
    id: 'mono-400',
    name: 'Monochrome 400',
    cssFilter: 'grayscale(1) contrast(1.22) brightness(1.02)',
    previewGradient: 'linear-gradient(135deg, #8e8e93, #1c1c1e)',
  },
  {
    id: 'fade-print',
    name: 'Fade Print',
    cssFilter: 'contrast(0.86) brightness(1.08) saturate(0.85) sepia(0.08)',
    overlayTint: 'rgba(235, 224, 210, 0.12)',
    overlayBlend: 'lighten',
    previewGradient: 'linear-gradient(135deg, #8d8076, #3c3838)',
  },
  {
    id: 'night-cinema',
    name: 'Night Contrast',
    cssFilter: 'contrast(1.28) brightness(0.9) saturate(1.08) hue-rotate(-8deg)',
    overlayTint: 'rgba(24, 42, 74, 0.22)',
    overlayBlend: 'multiply',
    previewGradient: 'linear-gradient(135deg, #1f2e4a, #ef5b3a)',
  },
];

export interface EffectPresetMeta {
  id: EffectPresetId;
  name: string;
  desc: string;
}

export const EFFECT_PRESETS: EffectPresetMeta[] = [
  { id: 'none', name: 'None', desc: 'Clean frame' },
  { id: 'film-grain', name: '35mm Grain', desc: 'Organic silver grain' },
  { id: 'vignette', name: 'Lens Vignette', desc: 'Darkened optical edges' },
  { id: 'rgb-split', name: 'RGB Fringe', desc: 'Chromatic channel shift' },
  { id: 'handheld-shake', name: 'Handheld Drift', desc: 'Subtle camera motion' },
  { id: 'letterbox', name: 'Scope 2.39:1', desc: 'Anamorphic black bars' },
  { id: 'halation', name: 'Film Halation', desc: 'Warm highlight bloom' },
  { id: 'vhs-scan', name: 'CRT Scanlines', desc: 'Soft horizontal lines' },
];

export interface TransitionPresetMeta {
  id: TransitionType;
  name: string;
  desc: string;
}

export const TRANSITION_PRESETS: TransitionPresetMeta[] = [
  { id: 'none', name: 'Cut', desc: 'Hard splice' },
  { id: 'dissolve', name: 'Dissolve', desc: 'Smooth crossfade' },
  { id: 'dip-black', name: 'Dip to black', desc: 'Fade via black' },
  { id: 'dip-white', name: 'Dip to white', desc: 'Flash frame' },
  { id: 'slide-left', name: 'Slide left', desc: 'Horizontal whip' },
  { id: 'wipe-right', name: 'Wipe edge', desc: 'Linear mask reveal' },
  { id: 'zoom-push', name: 'Zoom push', desc: 'Subtle lens push' },
];

export const TEXT_ANIMATIONS: { id: TextAnimationType; name: string }[] = [
  { id: 'none', name: 'None' },
  { id: 'fade', name: 'Fade' },
  { id: 'slide-up', name: 'Slide up' },
  { id: 'pop', name: 'Pop' },
  { id: 'typewriter', name: 'Typewriter' },
  { id: 'zoom-in', name: 'Zoom in' },
];

export const CAPTION_STYLES: { id: CaptionStyleId; name: string; preview: string }[] = [
  { id: 'karaoke', name: 'Word Karaoke', preview: 'Live amber active word' },
  { id: 'creator', name: 'Creator Pop', preview: 'Bold coral word highlight' },
  { id: 'tally', name: 'Tally Stamp', preview: 'Solid coral mono bar' },
  { id: 'editorial', name: 'Editorial Box', preview: 'Serif over dark plate' },
  { id: 'cinema', name: 'Cinema Serif', preview: 'Soft editorial sub' },
  { id: 'highlight', name: 'Amber Highlight', preview: 'High-contrast card' },
  { id: 'pill', name: 'Dark Pill', preview: 'Clean rounded bar' },
  { id: 'minimal', name: 'Crisp Outline', preview: 'Broadcast stroke' },
];

export interface TextTemplate {
  id: string;
  name: string;
  category: 'Title' | 'Lower third' | 'Stamp' | 'Caption';
  duration: number;
  y: number;
  style: TextStyle;
}

export const TEXT_TEMPLATES: TextTemplate[] = [
  {
    id: 'tpl-title',
    name: 'Editorial Title',
    category: 'Title',
    duration: 3.5,
    y: 0,
    style: {
      text: 'Autumn in Kyoto',
      fontFamily: 'serif',
      fontSize: 108,
      fontWeight: 400,
      color: '#f5f2eb',
      bgColor: '#000000',
      bgOpacity: 0,
      bgRadius: 0,
      bgPaddingX: 0,
      bgPaddingY: 0,
      strokeColor: '#000000',
      strokeWidth: 0,
      align: 'center',
      lineHeight: 1.05,
      letterSpacing: -1,
      shadow: true,
      animationIn: 'fade',
      animationOut: 'fade',
    },
  },
  {
    id: 'tpl-bold-hook',
    name: 'Reel Hook',
    category: 'Title',
    duration: 2.8,
    y: -0.08,
    style: {
      text: 'Shot on one lens',
      fontFamily: 'sans',
      fontSize: 78,
      fontWeight: 700,
      color: '#ededef',
      bgColor: '#ef5b3a',
      bgOpacity: 0,
      bgRadius: 12,
      bgPaddingX: 24,
      bgPaddingY: 12,
      strokeColor: '#0d0d0e',
      strokeWidth: 0,
      align: 'center',
      lineHeight: 1.08,
      letterSpacing: -2,
      shadow: true,
      animationIn: 'slide-up',
      animationOut: 'fade',
    },
  },
  {
    id: 'tpl-lower-third',
    name: 'Lower Third',
    category: 'Lower third',
    duration: 4.0,
    y: 0.64,
    style: {
      text: 'Maya Lin — Director of Photography',
      fontFamily: 'sans',
      fontSize: 36,
      fontWeight: 500,
      color: '#ededef',
      bgColor: '#141416',
      bgOpacity: 0.84,
      bgRadius: 8,
      bgPaddingX: 28,
      bgPaddingY: 14,
      strokeColor: '#000000',
      strokeWidth: 0,
      align: 'left',
      lineHeight: 1.2,
      letterSpacing: 0,
      shadow: false,
      animationIn: 'slide-up',
      animationOut: 'fade',
    },
  },
  {
    id: 'tpl-timecode',
    name: 'Frame Stamp',
    category: 'Stamp',
    duration: 4.0,
    y: -0.78,
    style: {
      text: 'CAM A · 24 FPS · 35MM',
      fontFamily: 'mono',
      fontSize: 28,
      fontWeight: 500,
      color: '#f5f2eb',
      bgColor: '#0d0d0e',
      bgOpacity: 0.62,
      bgRadius: 6,
      bgPaddingX: 18,
      bgPaddingY: 8,
      strokeColor: '#000000',
      strokeWidth: 0,
      align: 'center',
      lineHeight: 1.1,
      letterSpacing: 2,
      shadow: false,
      animationIn: 'fade',
      animationOut: 'fade',
    },
  },
  {
    id: 'tpl-sub-pill',
    name: 'Caption Pill',
    category: 'Caption',
    duration: 3.0,
    y: 0.7,
    style: {
      text: 'Every frame starts with quiet light.',
      fontFamily: 'sans',
      fontSize: 42,
      fontWeight: 500,
      color: '#ededef',
      bgColor: '#121214',
      bgOpacity: 0.78,
      bgRadius: 999,
      bgPaddingX: 28,
      bgPaddingY: 12,
      strokeColor: '#000000',
      strokeWidth: 0,
      align: 'center',
      lineHeight: 1.2,
      letterSpacing: 0,
      shadow: false,
      isCaption: true,
      captionStyle: 'pill',
      animationIn: 'fade',
      animationOut: 'fade',
    },
  },
  {
    id: 'tpl-amber-callout',
    name: 'Highlight Card',
    category: 'Caption',
    duration: 3.0,
    y: 0.56,
    style: {
      text: 'Chapter 02: Sound design',
      fontFamily: 'sans',
      fontSize: 44,
      fontWeight: 700,
      color: '#0d0d0e',
      bgColor: '#f6c84c',
      bgOpacity: 0.96,
      bgRadius: 10,
      bgPaddingX: 24,
      bgPaddingY: 12,
      strokeColor: '#000000',
      strokeWidth: 0,
      align: 'center',
      lineHeight: 1.15,
      letterSpacing: -0.5,
      shadow: false,
      isCaption: true,
      captionStyle: 'highlight',
      animationIn: 'pop',
      animationOut: 'fade',
    },
  },
];

export interface ShapePreset {
  kind: ShapeKind;
  name: string;
  desc: string;
  defaultColor: string;
  defaultAccent: string;
  defaultLabel?: string;
}

export const SHAPE_PRESETS: ShapePreset[] = [
  {
    kind: 'tally-badge',
    name: 'Record Tally',
    desc: 'REC status dot badge',
    defaultColor: '#141416',
    defaultAccent: '#ef5b3a',
    defaultLabel: 'REC',
  },
  {
    kind: 'frame-border',
    name: 'Viewfinder Frame',
    desc: 'Corner crop marks',
    defaultColor: '#f5f2eb',
    defaultAccent: '#ef5b3a',
  },
  {
    kind: 'progress-bar',
    name: 'Timeline Bar',
    desc: 'Animated reel progress',
    defaultColor: 'rgba(237,237,239,0.22)',
    defaultAccent: '#ef5b3a',
  },
  {
    kind: 'circle-callout',
    name: 'Focus Ring',
    desc: 'Circular target marker',
    defaultColor: '#ef5b3a',
    defaultAccent: '#f5f2eb',
  },
  {
    kind: 'arrow-right',
    name: 'Cue Arrow',
    desc: 'Clean vector pointer',
    defaultColor: '#f5f2eb',
    defaultAccent: '#ef5b3a',
  },
  {
    kind: 'location-pin',
    name: 'Location Tag',
    desc: 'Pin with city label',
    defaultColor: '#141416',
    defaultAccent: '#ef5b3a',
    defaultLabel: 'Kyoto, JP',
  },
];

export const BUILTIN_VISUAL_ASSETS: MediaAsset[] = [
  {
    id: 'asset-golden-horizon',
    name: 'Golden Horizon.clip',
    kind: 'video',
    source: 'procedural',
    proceduralId: 'golden-horizon',
    duration: 8,
    width: 1920,
    height: 1080,
  },
  {
    id: 'asset-prism-cards',
    name: 'Studio Light Prism.clip',
    kind: 'video',
    source: 'procedural',
    proceduralId: 'prism-cards',
    duration: 8,
    width: 1920,
    height: 1080,
  },
  {
    id: 'asset-terracotta-grain',
    name: 'Warm Sun Aperture.clip',
    kind: 'video',
    source: 'procedural',
    proceduralId: 'terracotta-grain',
    duration: 7,
    width: 1920,
    height: 1080,
  },
  {
    id: 'asset-noir-grid',
    name: 'Optical Lens Test.clip',
    kind: 'video',
    source: 'procedural',
    proceduralId: 'noir-grid',
    duration: 7,
    width: 1920,
    height: 1080,
  },
  {
    id: 'asset-aurora-studio',
    name: 'Dusk Horizon Drift.clip',
    kind: 'video',
    source: 'procedural',
    proceduralId: 'aurora-studio',
    duration: 8,
    width: 1920,
    height: 1080,
  },
  {
    id: 'asset-kinetic-dots',
    name: 'Rhythm Field 24fps.clip',
    kind: 'video',
    source: 'procedural',
    proceduralId: 'kinetic-dots',
    duration: 6,
    width: 1920,
    height: 1080,
  },
];

function pseudoWave(seed: number, count: number, sfx = false): number[] {
  const arr: number[] = [];
  for (let i = 0; i < count; i++) {
    const t = i / Math.max(1, count - 1);
    const n = Math.abs(Math.sin(i * 0.73 + seed) * Math.cos(i * 0.29 + seed * 1.7));
    if (sfx) {
      const env = Math.sin(t * Math.PI) * Math.pow(1 - t, 0.75);
      arr.push(Math.min(1, Math.max(0.06, env * (0.45 + 0.55 * n))));
    } else {
      const beat = i % 8 === 0 ? 0.92 : i % 4 === 0 ? 0.72 : 0.45;
      arr.push(Math.min(1, Math.max(0.12, beat * (0.48 + 0.52 * n))));
    }
  }
  return arr;
}

export const BUILTIN_AUDIO_ASSETS: MediaAsset[] = [
  {
    id: 'audio-lofi-pulse',
    name: 'Warm Tape Pulse (92 BPM)',
    kind: 'audio',
    source: 'synth',
    synthId: 'lofi-pulse',
    duration: 14,
    waveform: pseudoWave(1.1, 140),
  },
  {
    id: 'audio-ambient-pad',
    name: 'Still Room Pad',
    kind: 'audio',
    source: 'synth',
    synthId: 'ambient-pad',
    duration: 14,
    waveform: pseudoWave(2.7, 140),
  },
  {
    id: 'audio-minimal-beat',
    name: 'Studio Groove (110 BPM)',
    kind: 'audio',
    source: 'synth',
    synthId: 'minimal-beat',
    duration: 12,
    waveform: pseudoWave(4.3, 120),
  },
  {
    id: 'audio-whoosh-hit',
    name: 'SFX · Air Whoosh',
    kind: 'audio',
    source: 'synth',
    synthId: 'whoosh-hit',
    duration: 1.2,
    waveform: pseudoWave(0.8, 36, true),
  },
  {
    id: 'audio-shutter-click',
    name: 'SFX · Camera Shutter',
    kind: 'audio',
    source: 'synth',
    synthId: 'shutter-click',
    duration: 0.5,
    waveform: pseudoWave(5.5, 24, true),
  },
  {
    id: 'audio-sub-drop',
    name: 'SFX · Sub Bass Drop',
    kind: 'audio',
    source: 'synth',
    synthId: 'sub-drop',
    duration: 1.8,
    waveform: pseudoWave(3.2, 42, true),
  },
  {
    id: 'audio-pop-tick',
    name: 'SFX · Caption Pop',
    kind: 'audio',
    source: 'synth',
    synthId: 'pop-tick',
    duration: 0.4,
    waveform: pseudoWave(6.4, 20, true),
  },
];

export const SWATCH_COLORS = [
  '#ededef',
  '#f5f2eb',
  '#0d0d0e',
  '#141416',
  '#ef5b3a',
  '#f6c84c',
  '#4cc38a',
  '#5aa9e6',
  '#b692f6',
  '#e07a9a',
];
