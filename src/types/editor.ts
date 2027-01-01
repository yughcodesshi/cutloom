export type AspectRatio = '16:9' | '9:16' | '1:1' | '4:5';

export type TrackType = 'text' | 'effect' | 'video' | 'audio';

export type ClipKind = 'video' | 'image' | 'audio' | 'text' | 'shape' | 'filter' | 'effect';

export type ProceduralVisualId =
  | 'golden-horizon'
  | 'prism-cards'
  | 'noir-grid'
  | 'terracotta-grain'
  | 'aurora-studio'
  | 'kinetic-dots';

export type SynthAudioId =
  | 'lofi-pulse'
  | 'ambient-pad'
  | 'minimal-beat'
  | 'whoosh-hit'
  | 'shutter-click'
  | 'sub-drop'
  | 'pop-tick';

export type FilterPresetId =
  | 'none'
  | 'daylight'
  | 'portra-warm'
  | 'teal-amber'
  | 'mono-400'
  | 'fade-print'
  | 'night-cinema';

export type EffectPresetId =
  | 'none'
  | 'film-grain'
  | 'vignette'
  | 'rgb-split'
  | 'handheld-shake'
  | 'letterbox'
  | 'halation'
  | 'vhs-scan';

export type TransitionType =
  | 'none'
  | 'dissolve'
  | 'dip-black'
  | 'dip-white'
  | 'slide-left'
  | 'wipe-right'
  | 'zoom-push';

export type TextAnimationType =
  | 'none'
  | 'fade'
  | 'slide-up'
  | 'pop'
  | 'typewriter'
  | 'zoom-in';

export type CaptionStyleId =
  | 'karaoke'
  | 'creator'
  | 'tally'
  | 'cinema'
  | 'highlight'
  | 'pill'
  | 'editorial'
  | 'minimal';

export type ShapeKind =
  | 'tally-badge'
  | 'frame-border'
  | 'progress-bar'
  | 'arrow-right'
  | 'circle-callout'
  | 'location-pin';

export type BlendModeType =
  | 'source-over'
  | 'screen'
  | 'multiply'
  | 'overlay'
  | 'lighten'
  | 'soft-light';

export type EqPresetId = 'flat' | 'voice' | 'warm' | 'crisp';

export type ToolTab =
  | 'templates'
  | 'media'
  | 'text'
  | 'captions'
  | 'filters'
  | 'effects'
  | 'transitions'
  | 'audio'
  | 'shapes';

export type InspectorTab = 'basic' | 'color' | 'speed' | 'transition' | 'mask';

export interface MediaAsset {
  id: string;
  name: string;
  kind: 'video' | 'image' | 'audio';
  source: 'procedural' | 'synth' | 'local';
  proceduralId?: ProceduralVisualId;
  synthId?: SynthAudioId;
  url?: string; // Object URL for local uploads (session-only)
  duration: number; // Natural duration in seconds
  width?: number;
  height?: number;
  fileSize?: number;
  waveform?: number[]; // Normalized 0..1 peaks
  thumbnailUrl?: string; // Data URL preview frame
  mimeType?: string;
}

export interface ClipColorGrade {
  brightness: number; // -100..100
  contrast: number; // -100..100
  saturation: number; // -100..100
  temperature: number; // -100..100 (cool to warm)
  fade: number; // 0..100
  blur: number; // 0..20 px
  vignette: number; // 0..100
  filterPreset: FilterPresetId;
  filterIntensity: number; // 0..100
}

export interface ClipCrop {
  top: number; // 0..45 %
  bottom: number;
  left: number;
  right: number;
}

export interface TextStyle {
  text: string;
  fontFamily: 'sans' | 'serif' | 'mono' | 'display';
  fontSize: number; // px relative to 1080 height
  fontWeight: 400 | 500 | 600 | 700;
  color: string;
  bgColor: string;
  bgOpacity: number; // 0..1
  bgRadius: number; // px
  bgPaddingX: number;
  bgPaddingY: number;
  strokeColor: string;
  strokeWidth: number;
  align: 'left' | 'center' | 'right';
  lineHeight: number;
  letterSpacing: number;
  shadow: boolean;
  isCaption?: boolean;
  captionStyle?: CaptionStyleId;
  wordHighlightColor?: string;
  animationIn: TextAnimationType;
  animationOut: TextAnimationType;
}

export interface ShapeStyle {
  kind: ShapeKind;
  color: string;
  accentColor: string;
  label?: string;
  strokeWidth: number;
}

export interface TimelineClip {
  id: string;
  trackId: string;
  kind: ClipKind;
  name: string;
  assetId?: string;
  startTime: number; // Position on timeline in seconds
  duration: number; // Visible duration on timeline in seconds
  trimStart: number; // Offset into source media in seconds
  speed: number; // 0.25..4.0
  opacity: number; // 0..1
  volume: number; // 0..2 (1 = 100%)
  muted: boolean;
  fadeIn: number; // seconds
  fadeOut: number; // seconds
  pan: number; // -1..1
  eqPreset: EqPresetId;

  // Spatial transform (normalized offsets: x/y in -1..1 relative to frame center)
  x: number;
  y: number;
  scale: number; // 0.1..4
  rotation: number; // degrees
  flipH: boolean;
  flipV: boolean;
  fitMode: 'cover' | 'contain';
  blendMode: BlendModeType;
  crop: ClipCrop;
  color: ClipColorGrade;

  // Transitions
  transitionIn: TransitionType;
  transitionInDuration: number;
  transitionOut: TransitionType;
  transitionOutDuration: number;

  // Optional specialized payloads
  textStyle?: TextStyle;
  shapeStyle?: ShapeStyle;
  filterPreset?: FilterPresetId;
  effectPreset?: EffectPresetId;
  effectIntensity?: number; // 0..100
  isFrozenFrame?: boolean;
  frozenDataUrl?: string;
  reverse?: boolean;
}

export interface TimelineTrack {
  id: string;
  name: string;
  type: TrackType;
  height: number;
  muted: boolean;
  hidden: boolean;
  locked: boolean;
  solo: boolean;
}

export interface ProjectState {
  id: string;
  name: string;
  aspectRatio: AspectRatio;
  fps: 24 | 30 | 60;
  backgroundColor: string;
  tracks: TimelineTrack[];
  clips: TimelineClip[];
  assets: MediaAsset[];
  updatedAt: number;
}

export interface ExportSettings {
  resolution: '720p' | '1080p';
  fps: 24 | 30 | 60;
  format: 'webm' | 'mp4';
  videoBitrateMbps: number;
  includeAudio: boolean;
}

export interface ClipboardItem {
  clip: TimelineClip;
}

export interface DefaultColorGrade extends ClipColorGrade {}

export const DEFAULT_COLOR_GRADE: ClipColorGrade = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  temperature: 0,
  fade: 0,
  blur: 0,
  vignette: 0,
  filterPreset: 'none',
  filterIntensity: 100,
};

export const DEFAULT_CROP: ClipCrop = {
  top: 0,
  bottom: 0,
  left: 0,
  right: 0,
};
