import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { AboutModal } from './components/AboutModal';
import { ExportModal } from './components/ExportModal';
import { InspectorPanel } from './components/InspectorPanel';
import { LeftSidebar } from './components/LeftSidebar';
import { PreviewStage } from './components/PreviewStage';
import { ShortcutsModal } from './components/ShortcutsModal';
import { TimelinePanel } from './components/TimelinePanel';
import { Toast } from './components/Toast';
import { TopBar } from './components/TopBar';
import { EFFECT_PRESETS, FILTER_PRESETS, type ShapePreset, type TextTemplate } from './data/presets';
import type { VideoTemplate } from './data/templates';
import {
  compositeFrame,
  getProjectDuration,
  syncVideoElements,
} from './engine/compositor';
import {
  applyEqNodes,
  decodeLocalAudioBuffer,
  generateSynthBuffer,
  getCachedLocalBuffer,
  getCachedSynthBuffer,
  getSharedAudioContext,
} from './engine/synthAudio';
import {
  clamp,
  generateId,
  getCanvasDimensions,
  getCaptionPresetDefaults,
} from './engine/timecode';
import { useEditorStore } from './state/useEditorStore';
import {
  DEFAULT_COLOR_GRADE,
  DEFAULT_CROP,
  type CaptionStyleId,
  type EffectPresetId,
  type FilterPresetId,
  type MediaAsset,
  type ProjectState,
  type TimelineClip,
  type ToolTab,
  type TransitionType,
} from './types/editor';

export function App() {
  const store = useEditorStore();
  const { project, selectedClipIds } = store;

  const [activeTab, setActiveTab] = useState<ToolTab>('media');
  const [playhead, setPlayhead] = useState(1.2);
  const [frameStep, setFrameStep] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLooping, setIsLooping] = useState(true);
  const [masterVolume, setMasterVolume] = useState(0.85);
  const [masterMuted, setMasterMuted] = useState(false);
  const [showGuides, setShowGuides] = useState(false);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [rippleEnabled, setRippleEnabled] = useState(false);
  const [zoom, setZoom] = useState(72); // pixels per second
  const [exportOpen, setExportOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [draggingOsFile, setDraggingOsFile] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tone: 'neutral' | 'accent' } | null>(
    null
  );

  const toastTimerRef = useRef<number | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeAudioNodesRef = useRef<AudioBufferSourceNode[]>([]);
  const jsonInputRef = useRef<HTMLInputElement>(null);

  const totalDuration = useMemo(() => getProjectDuration(project), [project]);
  const selectedClip = useMemo(() => {
    if (selectedClipIds.length !== 1) return null;
    return project.clips.find((c) => c.id === selectedClipIds[0]) || null;
  }, [project.clips, selectedClipIds]);

  const notify = useCallback((msg: string, tone: 'neutral' | 'accent' = 'neutral') => {
    setToast({ msg, tone });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2200);
  }, []);

  // Pre-warm demo synth buffers on mount so first Play is instant with sound
  useEffect(() => {
    generateSynthBuffer('lofi-pulse', 14).catch(() => {});
    generateSynthBuffer('whoosh-hit', 1.2).catch(() => {});
    generateSynthBuffer('shutter-click', 0.5).catch(() => {});
  }, []);

  const stopScheduledAudio = useCallback(() => {
    activeAudioNodesRef.current.forEach((n) => {
      try {
        n.stop();
      } catch {
        // ignore already stopped
      }
    });
    activeAudioNodesRef.current = [];
  }, []);

  const scheduleAudioFrom = useCallback(
    async (startPos: number) => {
      stopScheduledAudio();
      if (masterMuted || masterVolume <= 0.005) return;

      const ctx = getSharedAudioContext();
      const now = ctx.currentTime + 0.02;
      const hasSolo = project.tracks.some((t) => t.type === 'audio' && t.solo);
      const created: AudioBufferSourceNode[] = [];

      for (const clip of project.clips) {
        const isPlayableAudio =
          clip.kind === 'audio' || (clip.kind === 'video' && !clip.isFrozenFrame);
        if (!isPlayableAudio || clip.muted) continue;
        const clipEnd = clip.startTime + clip.duration;
        if (clipEnd <= startPos) continue;
        const track = project.tracks.find((t) => t.id === clip.trackId);
        if (!track || track.muted || (clip.kind === 'video' && track.hidden) || (hasSolo && !track.solo)) continue;
        const asset = project.assets.find((a) => a.id === clip.assetId);
        if (!asset) continue;

        let buffer =
          asset.source === 'synth' && asset.synthId
            ? getCachedSynthBuffer(asset.synthId)
            : getCachedLocalBuffer(asset.id);
        if (!buffer && asset.source === 'synth' && asset.synthId) {
          buffer = await generateSynthBuffer(asset.synthId, Math.max(14, asset.duration));
        }
        if (!buffer) continue;

        const delay = Math.max(0, clip.startTime - startPos);
        const offsetInClip = Math.max(0, startPos - clip.startTime);
        const bufferOffset = Math.min(
          Math.max(0, buffer.duration - 0.05),
          clip.trimStart + offsetInClip * clip.speed
        );
        const playDur = Math.min(
          (clip.duration - offsetInClip) * clip.speed,
          buffer.duration - bufferOffset
        );
        if (playDur <= 0.02) continue;

        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.playbackRate.value = clamp(clip.speed, 0.25, 4);

        const gain = ctx.createGain();
        const targetVol = clamp(clip.volume * masterVolume, 0, 2);
        const startAt = now + delay;

        if (clip.fadeIn > 0 && offsetInClip < clip.fadeIn) {
          const initial = targetVol * (offsetInClip / clip.fadeIn);
          gain.gain.setValueAtTime(Math.max(0.0001, initial), startAt);
          gain.gain.linearRampToValueAtTime(
            targetVol,
            startAt + (clip.fadeIn - offsetInClip)
          );
        } else {
          gain.gain.setValueAtTime(targetVol, startAt);
        }
        if (clip.fadeOut > 0) {
          const outLocalStart = clip.duration - clip.fadeOut;
          if (offsetInClip < clip.duration) {
            const outWhen = now + Math.max(0, outLocalStart - startPos + clip.startTime);
            const endWhen = now + Math.max(0, clip.startTime + clip.duration - startPos);
            gain.gain.setValueAtTime(targetVol, Math.max(startAt, outWhen));
            gain.gain.linearRampToValueAtTime(0.0001, Math.max(startAt + 0.02, endWhen));
          }
        }

        const panner = ctx.createStereoPanner();
        panner.pan.value = clamp(clip.pan || 0, -1, 1);

        const eqNodes = applyEqNodes(ctx, clip.eqPreset);
        let chain: AudioNode = src;
        for (const node of eqNodes) {
          chain.connect(node);
          chain = node;
        }
        chain.connect(gain);
        gain.connect(panner);
        panner.connect(ctx.destination);

        src.start(startAt, bufferOffset, playDur);
        created.push(src);
      }

      activeAudioNodesRef.current = created;
    },
    [project, masterMuted, masterVolume, stopScheduledAudio]
  );

  // Sync HTML5 video elements whenever playhead moves
  useEffect(() => {
    syncVideoElements(project, playhead, isPlaying);
  }, [project, playhead, isPlaying]);

  // Main real-time playback RAF loop
  const playheadRef = useRef(playhead);
  playheadRef.current = playhead;

  useEffect(() => {
    if (!isPlaying) {
      stopScheduledAudio();
      return;
    }

    scheduleAudioFrom(playheadRef.current);
    let lastTs = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      const next = playheadRef.current + dt;
      if (next >= totalDuration) {
        if (isLooping) {
          playheadRef.current = 0;
          setPlayhead(0);
          scheduleAudioFrom(0);
        } else {
          playheadRef.current = totalDuration;
          setPlayhead(totalDuration);
          setIsPlaying(false);
          return;
        }
      } else {
        playheadRef.current = next;
        setPlayhead(next);
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      stopScheduledAudio();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, isLooping, totalDuration]);

  const handleTogglePlay = useCallback(() => {
    setIsPlaying((prev) => {
      if (!prev && playheadRef.current >= totalDuration - 0.05) {
        setPlayhead(0);
        playheadRef.current = 0;
      }
      return !prev;
    });
  }, [totalDuration]);

  const handleSeek = useCallback(
    (time: number) => {
      const clamped = clamp(time, 0, totalDuration);
      setPlayhead(clamped);
      playheadRef.current = clamped;
      if (isPlaying) scheduleAudioFrom(clamped);
    },
    [totalDuration, isPlaying, scheduleAudioFrom]
  );

  // Import local video, audio, or image files with metadata + waveform extraction
  const importFiles = useCallback(
    async (fileList: FileList | File[], dropTime?: number) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      for (const file of files) {
        const url = URL.createObjectURL(file);
        const id = generateId('asset');

        if (file.type.startsWith('image/')) {
          const asset: MediaAsset = {
            id,
            name: file.name,
            kind: 'image',
            source: 'local',
            url,
            duration: 5,
            fileSize: file.size,
            mimeType: file.type,
            thumbnailUrl: url,
          };
          store.addAsset(asset);
          if (dropTime !== undefined) addMediaClipInternal(asset, undefined, dropTime);
          notify(`Imported image "${file.name}"`, 'accent');
        } else if (file.type.startsWith('audio/')) {
          const decoded = await decodeLocalAudioBuffer(id, url);
          const asset: MediaAsset = {
            id,
            name: file.name,
            kind: 'audio',
            source: 'local',
            url,
            duration: decoded?.buffer.duration || 10,
            fileSize: file.size,
            mimeType: file.type,
            waveform: decoded?.waveform,
          };
          store.addAsset(asset);
          if (dropTime !== undefined) addMediaClipInternal(asset, undefined, dropTime);
          notify(`Imported audio "${file.name}"`, 'accent');
        } else if (file.type.startsWith('video/')) {
          const video = document.createElement('video');
          video.preload = 'metadata';
          video.muted = true;
          video.src = url;
          await new Promise<void>((resolve) => {
            video.onloadedmetadata = () => resolve();
            video.onerror = () => resolve();
            window.setTimeout(resolve, 2000);
          });
          // Capture a quick thumbnail frame if available
          let thumb: string | undefined;
          try {
            video.currentTime = Math.min(0.4, (video.duration || 1) / 3);
            await new Promise<void>((resolve) => {
              video.onseeked = () => resolve();
              window.setTimeout(resolve, 800);
            });
            const tc = document.createElement('canvas');
            tc.width = 240;
            tc.height = 135;
            tc.getContext('2d')?.drawImage(video, 0, 0, 240, 135);
            thumb = tc.toDataURL('image/jpeg', 0.78);
          } catch {
            // thumbnail optional
          }
          const decodedAudio = await decodeLocalAudioBuffer(id, url);
          const asset: MediaAsset = {
            id,
            name: file.name,
            kind: 'video',
            source: 'local',
            url,
            duration: Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 8,
            width: video.videoWidth || 1920,
            height: video.videoHeight || 1080,
            fileSize: file.size,
            mimeType: file.type,
            thumbnailUrl: thumb,
            waveform: decodedAudio?.waveform,
          };
          store.addAsset(asset);
          if (dropTime !== undefined) addMediaClipInternal(asset, undefined, dropTime);
          notify(`Imported video "${file.name}"`, 'accent');
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [store, notify]
  );

  const findTrackId = useCallback(
    (kind: 'video' | 'image' | 'audio' | 'text' | 'shape' | 'filter' | 'effect') => {
      if (kind === 'text') return project.tracks.find((t) => t.type === 'text')?.id || project.tracks[0].id;
      if (kind === 'filter' || kind === 'effect')
        return project.tracks.find((t) => t.type === 'effect')?.id || project.tracks[0].id;
      if (kind === 'audio')
        return project.tracks.find((t) => t.type === 'audio')?.id || project.tracks[project.tracks.length - 1].id;
      if (kind === 'shape')
        return project.tracks.find((t) => t.id === 'trk_overlay')?.id ||
          project.tracks.find((t) => t.type === 'video')?.id ||
          project.tracks[0].id;
      return (
        project.tracks.find((t) => t.id === 'trk_video')?.id ||
        project.tracks.find((t) => t.type === 'video')?.id ||
        project.tracks[0].id
      );
    },
    [project.tracks]
  );

  const addMediaClipInternal = useCallback(
    (asset: MediaAsset, explicitTrackId?: string, explicitTime?: number) => {
      const targetTrackId =
        explicitTrackId ||
        (asset.kind === 'audio' ? findTrackId('audio') : findTrackId('video'));
      const startTime =
        explicitTime !== undefined
          ? Math.max(0, explicitTime)
          : Math.max(
              0,
              playheadRef.current > 0
                ? playheadRef.current
                : project.clips
                    .filter((c) => c.trackId === targetTrackId)
                    .reduce((m, c) => Math.max(m, c.startTime + c.duration), 0)
            );
      const clip: TimelineClip = {
        id: generateId('clip'),
        trackId: targetTrackId,
        kind: asset.kind,
        name: asset.name,
        assetId: asset.id,
        startTime: Number(startTime.toFixed(2)),
        duration: Math.min(asset.duration, asset.kind === 'audio' ? asset.duration : 5),
        trimStart: 0,
        speed: 1,
        opacity: 1,
        volume: 1,
        muted: false,
        fadeIn: asset.kind === 'audio' ? 0.15 : 0,
        fadeOut: asset.kind === 'audio' ? 0.25 : 0,
        pan: 0,
        eqPreset: 'flat',
        x: 0,
        y: 0,
        scale: 1,
        rotation: 0,
        flipH: false,
        flipV: false,
        fitMode: 'cover',
        blendMode: 'source-over',
        crop: { ...DEFAULT_CROP },
        color: { ...DEFAULT_COLOR_GRADE },
        transitionIn: 'none',
        transitionInDuration: 0,
        transitionOut: 'none',
        transitionOutDuration: 0,
      };
      store.addClip(clip);
      notify(`Added "${asset.name}" to timeline`);
    },
    [findTrackId, project.clips, store, notify]
  );

  const handleAddTextTemplate = (tpl: TextTemplate) => {
    const clip: TimelineClip = {
      id: generateId('clip'),
      trackId: findTrackId('text'),
      kind: 'text',
      name: tpl.name,
      startTime: Number(playhead.toFixed(2)),
      duration: tpl.duration,
      trimStart: 0,
      speed: 1,
      opacity: 1,
      volume: 1,
      muted: false,
      fadeIn: 0,
      fadeOut: 0,
      pan: 0,
      eqPreset: 'flat',
      x: 0,
      y: tpl.y,
      scale: 1,
      rotation: 0,
      flipH: false,
      flipV: false,
      fitMode: 'contain',
      blendMode: 'source-over',
      crop: { ...DEFAULT_CROP },
      color: { ...DEFAULT_COLOR_GRADE },
      transitionIn: 'none',
      transitionInDuration: 0,
      transitionOut: 'none',
      transitionOutDuration: 0,
      textStyle: structuredClone(tpl.style),
    };
    store.addClip(clip);
    notify(`Added ${tpl.name}`);
  };

  const handleAddCaptionAtPlayhead = (text: string, style: CaptionStyleId) => {
    const defs = getCaptionPresetDefaults(style);
    const clip: TimelineClip = {
      id: generateId('clip'),
      trackId: findTrackId('text'),
      kind: 'text',
      name: text.slice(0, 20) || 'Caption',
      startTime: Number(playhead.toFixed(2)),
      duration: 2.8,
      trimStart: 0,
      speed: 1,
      opacity: 1,
      volume: 1,
      muted: false,
      fadeIn: 0,
      fadeOut: 0,
      pan: 0,
      eqPreset: 'flat',
      x: 0,
      y: 0.68,
      scale: 1,
      rotation: 0,
      flipH: false,
      flipV: false,
      fitMode: 'contain',
      blendMode: 'source-over',
      crop: { ...DEFAULT_CROP },
      color: { ...DEFAULT_COLOR_GRADE },
      transitionIn: 'none',
      transitionInDuration: 0,
      transitionOut: 'none',
      transitionOutDuration: 0,
      textStyle: {
        text,
        ...defs,
        align: 'center',
        lineHeight: 1.2,
        letterSpacing: 0,
        isCaption: true,
        captionStyle: style,
        animationIn: 'fade',
        animationOut: 'fade',
      },
    };
    store.addClip(clip);
    notify('Inserted caption cue', 'accent');
  };

  const handleImportCaptions = (
    cues: { startTime: number; duration: number; text: string }[],
    style: CaptionStyleId = 'karaoke'
  ) => {
    const defs = getCaptionPresetDefaults(style);
    store.mutate((p) => {
      // Find a text track with no time overlap with the incoming cues; otherwise create one
      const overlapsTrack = (tId: string) =>
        p.clips.some(
          (existing) =>
            existing.trackId === tId &&
            cues.some(
              (cue) =>
                cue.startTime < existing.startTime + existing.duration - 0.02 &&
                cue.startTime + cue.duration > existing.startTime + 0.02
            )
        );
      let targetTrack = p.tracks.find((t) => t.type === 'text' && !overlapsTrack(t.id));
      let nextTracks = p.tracks;
      if (!targetTrack) {
        const capCount = p.tracks.filter((t) => t.type === 'text').length + 1;
        targetTrack = {
          id: generateId('trk'),
          name: `Captions ${capCount}`,
          type: 'text',
          height: 40,
          muted: false,
          hidden: false,
          locked: false,
          solo: false,
        };
        nextTracks = [targetTrack, ...p.tracks];
      }

      const newClips: TimelineClip[] = cues.map((cue) => ({
        id: generateId('clip'),
        trackId: targetTrack.id,
        kind: 'text',
        name: cue.text.slice(0, 20) || 'Caption',
        startTime: cue.startTime,
        duration: cue.duration,
        trimStart: 0,
        speed: 1,
        opacity: 1,
        volume: 1,
        muted: false,
        fadeIn: 0,
        fadeOut: 0,
        pan: 0,
        eqPreset: 'flat',
        x: 0,
        y: 0.66,
        scale: 1,
        rotation: 0,
        flipH: false,
        flipV: false,
        fitMode: 'contain',
        blendMode: 'source-over',
        crop: { ...DEFAULT_CROP },
        color: { ...DEFAULT_COLOR_GRADE },
        transitionIn: 'none',
        transitionInDuration: 0,
        transitionOut: 'none',
        transitionOutDuration: 0,
        textStyle: {
          text: cue.text,
          ...defs,
          align: 'center',
          lineHeight: 1.2,
          letterSpacing: 0,
          isCaption: true,
          captionStyle: style,
          animationIn: 'slide-up',
          animationOut: 'fade',
        },
      }));
      return { ...p, tracks: nextTracks, clips: [...p.clips, ...newClips] };
    });
  };

  const handleApplyCaptionStyleAll = (style: CaptionStyleId) => {
    const defs = getCaptionPresetDefaults(style);
    store.mutate((p) => ({
      ...p,
      clips: p.clips.map((c) =>
        c.kind === 'text' && c.textStyle
          ? { ...c, textStyle: { ...c.textStyle, ...defs, captionStyle: style } }
          : c
      ),
    }));
    notify(`Applied ${style} style to all captions`, 'accent');
  };

  const handleApplyTemplate = (tpl: VideoTemplate) => {
    setIsPlaying(false);
    const nextProj = tpl.buildProject();
    store.loadProjectFile(nextProj);
    setPlayhead(1.0);
    // Warm up audio synths referenced by the template
    const synthAssets = nextProj.assets.filter((a) => a.source === 'synth' && a.synthId);
    synthAssets.forEach((a) => {
      if (a.synthId) generateSynthBuffer(a.synthId, Math.max(14, a.duration)).catch(() => {});
    });
    notify(`Loaded template "${tpl.name}"`, 'accent');
  };

  const handleApplyFilter = (preset: FilterPresetId, asLayer: boolean) => {
    const meta = FILTER_PRESETS.find((f) => f.id === preset);
    if (!asLayer && selectedClip && (selectedClip.kind === 'video' || selectedClip.kind === 'image')) {
      store.updateClip(selectedClip.id, (c) => ({
        ...c,
        color: { ...c.color, filterPreset: preset, filterIntensity: 85 },
      }));
      notify(`Applied ${meta?.name || preset} to clip`);
      return;
    }
    if (preset === 'none') return;
    const clip: TimelineClip = {
      id: generateId('clip'),
      trackId: findTrackId('filter'),
      kind: 'filter',
      name: meta?.name || 'Filter',
      startTime: Number(playhead.toFixed(2)),
      duration: Math.max(3, Math.min(6, totalDuration - playhead)),
      trimStart: 0,
      speed: 1,
      opacity: 1,
      volume: 1,
      muted: false,
      fadeIn: 0,
      fadeOut: 0,
      pan: 0,
      eqPreset: 'flat',
      x: 0,
      y: 0,
      scale: 1,
      rotation: 0,
      flipH: false,
      flipV: false,
      fitMode: 'cover',
      blendMode: 'source-over',
      crop: { ...DEFAULT_CROP },
      color: { ...DEFAULT_COLOR_GRADE },
      transitionIn: 'none',
      transitionInDuration: 0,
      transitionOut: 'none',
      transitionOutDuration: 0,
      filterPreset: preset,
      effectIntensity: 80,
    };
    store.addClip(clip);
    notify(`Added ${meta?.name || preset} adjustment layer`);
  };

  const handleAddEffectLayer = (preset: EffectPresetId) => {
    const meta = EFFECT_PRESETS.find((e) => e.id === preset);
    const clip: TimelineClip = {
      id: generateId('clip'),
      trackId: findTrackId('effect'),
      kind: 'effect',
      name: meta?.name || 'Effect',
      startTime: Number(playhead.toFixed(2)),
      duration: Math.max(2.5, Math.min(5, totalDuration - playhead || 4)),
      trimStart: 0,
      speed: 1,
      opacity: 1,
      volume: 1,
      muted: false,
      fadeIn: 0,
      fadeOut: 0,
      pan: 0,
      eqPreset: 'flat',
      x: 0,
      y: 0,
      scale: 1,
      rotation: 0,
      flipH: false,
      flipV: false,
      fitMode: 'cover',
      blendMode: 'source-over',
      crop: { ...DEFAULT_CROP },
      color: { ...DEFAULT_COLOR_GRADE },
      transitionIn: 'none',
      transitionInDuration: 0,
      transitionOut: 'none',
      transitionOutDuration: 0,
      effectPreset: preset,
      effectIntensity: 68,
    };
    store.addClip(clip);
    notify(`Added ${meta?.name || preset}`);
  };

  const handleApplyTransition = (type: TransitionType, side: 'in' | 'out') => {
    if (!selectedClip || (selectedClip.kind !== 'video' && selectedClip.kind !== 'image')) {
      notify('Select a video or image clip first');
      return;
    }
    store.updateClip(
      selectedClip.id,
      side === 'in'
        ? { transitionIn: type, transitionInDuration: type === 'none' ? 0 : 0.55 }
        : { transitionOut: type, transitionOutDuration: type === 'none' ? 0 : 0.55 }
    );
    notify(`Applied ${type} transition (${side})`);
  };

  const handleAddShape = (preset: ShapePreset) => {
    const clip: TimelineClip = {
      id: generateId('clip'),
      trackId: findTrackId('shape'),
      kind: 'shape',
      name: preset.name,
      startTime: Number(playhead.toFixed(2)),
      duration: 3.5,
      trimStart: 0,
      speed: 1,
      opacity: 0.95,
      volume: 1,
      muted: false,
      fadeIn: 0.2,
      fadeOut: 0.2,
      pan: 0,
      eqPreset: 'flat',
      x: 0,
      y: preset.kind === 'progress-bar' ? 0.88 : preset.kind === 'tally-badge' ? -0.78 : 0,
      scale: 1,
      rotation: 0,
      flipH: false,
      flipV: false,
      fitMode: 'contain',
      blendMode: 'source-over',
      crop: { ...DEFAULT_CROP },
      color: { ...DEFAULT_COLOR_GRADE },
      transitionIn: 'none',
      transitionInDuration: 0,
      transitionOut: 'none',
      transitionOutDuration: 0,
      shapeStyle: {
        kind: preset.kind,
        color: preset.defaultColor,
        accentColor: preset.defaultAccent,
        label: preset.defaultLabel,
        strokeWidth: 3,
      },
    };
    store.addClip(clip);
    notify(`Added ${preset.name}`);
  };

  const handleFreezeFrame = () => {
    const dims = getCanvasDimensions(project.aspectRatio, 720);
    const c = document.createElement('canvas');
    c.width = dims.width;
    c.height = dims.height;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    compositeFrame(ctx, project, playhead, {
      width: dims.width,
      height: dims.height,
      showGuides: false,
      selectedClipIds: [],
      isExport: true,
    });
    const dataUrl = c.toDataURL('image/png');
    const clip: TimelineClip = {
      id: generateId('clip'),
      trackId: findTrackId('shape'),
      kind: 'image',
      name: `Freeze @ ${playhead.toFixed(1)}s`,
      startTime: Number(playhead.toFixed(2)),
      duration: 2.0,
      trimStart: 0,
      speed: 1,
      opacity: 1,
      volume: 1,
      muted: false,
      fadeIn: 0,
      fadeOut: 0,
      pan: 0,
      eqPreset: 'flat',
      x: 0,
      y: 0,
      scale: 1,
      rotation: 0,
      flipH: false,
      flipV: false,
      fitMode: 'cover',
      blendMode: 'source-over',
      crop: { ...DEFAULT_CROP },
      color: { ...DEFAULT_COLOR_GRADE },
      transitionIn: 'none',
      transitionInDuration: 0,
      transitionOut: 'none',
      transitionOutDuration: 0,
      isFrozenFrame: true,
      frozenDataUrl: dataUrl,
    };
    store.addClip(clip);
    notify('Captured freeze frame clip', 'accent');
  };

  const handleDetachAudio = async (clipId: string) => {
    const vClip = project.clips.find((c) => c.id === clipId);
    if (!vClip || vClip.kind !== 'video') return;
    const sourceAsset = project.assets.find((asset) => asset.id === vClip.assetId);
    const decodedAudio =
      sourceAsset?.source === 'local' && sourceAsset.url
        ? await decodeLocalAudioBuffer(sourceAsset.id, sourceAsset.url)
        : null;
    const audioTrackId = findTrackId('audio');
    const aClip: TimelineClip = {
      id: generateId('clip'),
      trackId: audioTrackId,
      kind: 'audio',
      name: `${vClip.name} (Audio)`,
      assetId: vClip.assetId,
      startTime: vClip.startTime,
      duration: vClip.duration,
      trimStart: vClip.trimStart,
      speed: vClip.speed,
      opacity: 1,
      volume: vClip.volume,
      muted: false,
      fadeIn: 0,
      fadeOut: 0,
      pan: 0,
      eqPreset: 'flat',
      x: 0,
      y: 0,
      scale: 1,
      rotation: 0,
      flipH: false,
      flipV: false,
      fitMode: 'cover',
      blendMode: 'source-over',
      crop: { ...DEFAULT_CROP },
      color: { ...DEFAULT_COLOR_GRADE },
      transitionIn: 'none',
      transitionInDuration: 0,
      transitionOut: 'none',
      transitionOutDuration: 0,
    };
    store.mutate((p) => ({
      ...p,
      assets: decodedAudio
        ? p.assets.map((asset) =>
            asset.id === vClip.assetId
              ? { ...asset, waveform: decodedAudio.waveform, duration: decodedAudio.buffer.duration }
              : asset
          )
        : p.assets,
      clips: [
        ...p.clips.map((c) => (c.id === clipId ? { ...c, muted: true } : c)),
        aClip,
      ],
    }));
    store.selectClips([aClip.id]);
    notify('Detached audio to track', 'accent');
  };

  const handleSaveJson = () => {
    const payload: ProjectState = {
      ...project,
      assets: project.assets.filter((a) => a.source !== 'local'),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'cutloom-project'}.cutloom.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Saved .cutloom.json project', 'accent');
  };

  const handleLoadJsonFile = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as ProjectState;
      if (!parsed.tracks || !parsed.clips) throw new Error('Invalid format');
      store.loadProjectFile(parsed);
      setPlayhead(0);
      notify(`Opened "${parsed.name}"`, 'accent');
    } catch {
      notify('Could not open project file');
    }
  };

  const handleDuplicate = useCallback(() => {
    if (!selectedClipIds.length) return;
    store.duplicateSelected();
    notify(selectedClipIds.length === 1 ? 'Duplicated clip' : `Duplicated ${selectedClipIds.length} clips`);
  }, [store, selectedClipIds, notify]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      const inInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if (e.key === 'Escape') {
        setExportOpen(false);
        setAboutOpen(false);
        setShortcutsOpen(false);
        return;
      }

      if (inInput) return;

      const meta = e.ctrlKey || e.metaKey;
      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 's' || e.key === 'S' || (meta && e.key.toLowerCase() === 'b')) {
        if (!meta || e.key.toLowerCase() === 'b') {
          e.preventDefault();
          const ok = store.splitAtPlayhead(playheadRef.current);
          notify(ok ? 'Split clip at playhead' : 'Move playhead over a clip to split');
        }
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedClipIds.length > 0) {
          e.preventDefault();
          store.deleteClips(selectedClipIds, rippleEnabled);
          notify(rippleEnabled ? 'Ripple deleted clip' : 'Deleted clip');
        }
      } else if (meta && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) store.redo();
        else store.undo();
      } else if (meta && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        handleDuplicate();
      } else if (meta && e.key.toLowerCase() === 'c') {
        if (selectedClipIds.length > 0) {
          store.copySelected();
          notify(selectedClipIds.length === 1 ? 'Copied clip' : `Copied ${selectedClipIds.length} clips`);
        }
      } else if (meta && e.key.toLowerCase() === 'v') {
        if (store.clipboardSize > 0) {
          e.preventDefault();
          store.pasteAt(playheadRef.current);
          notify(store.clipboardSize === 1 ? 'Pasted clip at playhead' : `Pasted ${store.clipboardSize} clips at playhead`);
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleSeek(playheadRef.current - 1 / project.fps);
        setFrameStep((step) => step + 1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleSeek(playheadRef.current + 1 / project.fps);
        setFrameStep((step) => step + 1);
      } else if (e.key === 'Home') {
        handleSeek(0);
      } else if (e.key === 'End') {
        handleSeek(totalDuration);
      } else if (e.shiftKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        const available = Math.max(320, window.innerWidth - 280 - 64);
        setZoom(Math.round(Math.max(24, Math.min(180, available / Math.max(6, totalDuration + 2)))));
        notify('Fit timeline to view');
      } else if (e.key === 'n' || e.key === 'N') {
        setSnapEnabled((s) => !s);
        notify(!snapEnabled ? 'Snapping on' : 'Snapping off');
      } else if (e.key === '?') {
        setShortcutsOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleTogglePlay,
    handleSeek,
    handleDuplicate,
    store,
    selectedClipIds,
    rippleEnabled,
    snapEnabled,
    project.fps,
    totalDuration,
    notify,
  ]);

  return (
    <div
      className="relative flex h-screen w-screen flex-col overflow-hidden bg-[#0d0d0e] text-[#ededef]"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setDraggingOsFile(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDraggingOsFile(false);
      }}
      onDrop={(e) => {
        setDraggingOsFile(false);
        if (e.dataTransfer.files?.length) {
          e.preventDefault();
          importFiles(e.dataTransfer.files);
        }
      }}
    >
      <input
        ref={jsonInputRef}
        type="file"
        accept=".json,.cutloom.json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleLoadJsonFile(f);
          e.target.value = '';
        }}
      />

      <TopBar
        projectName={project.name}
        aspectRatio={project.aspectRatio}
        fps={project.fps}
        canUndo={store.canUndo}
        canRedo={store.canRedo}
        isSaving={store.isSaving}
        lastSavedAt={store.lastSavedAt}
        onRenameProject={(name) => store.updateProjectMeta({ name })}
        onChangeAspect={(ar) => {
          store.setAspectRatio(ar);
          notify(`Canvas set to ${ar}`);
        }}
        onUndo={store.undo}
        onRedo={store.redo}
        onOpenExport={() => {
          setIsPlaying(false);
          setExportOpen(true);
        }}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onOpenAbout={() => setAboutOpen(true)}
        onSaveJson={handleSaveJson}
        onLoadJson={() => jsonInputRef.current?.click()}
        onResetDemo={() => {
          store.resetToDemo();
          setPlayhead(1.2);
          setIsPlaying(false);
          notify('Restored demo project');
        }}
      />

      {/* Main Workspace */}
      <main className="flex min-h-0 flex-1 overflow-hidden">
        <LeftSidebar
          activeTab={activeTab}
          onChangeTab={setActiveTab}
          project={project}
          playhead={playhead}
          selectedClip={selectedClip}
          onImportFiles={(files) => importFiles(files)}
          onAddMediaToTimeline={(asset) => addMediaClipInternal(asset)}
          onAddTextTemplate={handleAddTextTemplate}
          onAddCaptionAtPlayhead={handleAddCaptionAtPlayhead}
          onImportCaptions={handleImportCaptions}
          onApplyCaptionStyleAll={handleApplyCaptionStyleAll}
          onApplyTemplate={handleApplyTemplate}
          onSelectClip={(id, seek) => {
            store.selectClips([id]);
            if (seek !== undefined) handleSeek(seek);
          }}
          onUpdateClip={store.updateClip}
          onDeleteClip={(id) => store.deleteClips([id], rippleEnabled)}
          onApplyFilter={handleApplyFilter}
          onAddEffectLayer={handleAddEffectLayer}
          onApplyTransition={handleApplyTransition}
          onAddShape={handleAddShape}
          onNotify={notify}
        />

        <PreviewStage
          project={project}
          playhead={playhead}
          totalDuration={totalDuration}
          isPlaying={isPlaying}
          isLooping={isLooping}
          masterVolume={masterVolume}
          masterMuted={masterMuted}
          selectedClipIds={selectedClipIds}
          showGuides={showGuides}
          onTogglePlay={handleTogglePlay}
          onSeek={handleSeek}
          onToggleLoop={() => setIsLooping((l) => !l)}
          onToggleGuides={() => setShowGuides((g) => !g)}
          onToggleMute={() => setMasterMuted((m) => !m)}
          onVolumeChange={(v) => {
            setMasterVolume(v);
            if (v > 0 && masterMuted) setMasterMuted(false);
          }}
          onSelectClip={(id) => store.selectClips([id])}
          onMoveClipCanvas={(clipId, x, y, skip) =>
            store.updateClip(clipId, { x, y }, skip)
          }
          canvasRefExternal={previewCanvasRef}
        />

        <InspectorPanel
          project={project}
          selectedClip={selectedClip}
          totalDuration={totalDuration}
          onUpdateClip={store.updateClip}
          onUpdateProject={store.updateProjectMeta}
          onDeleteClip={(id) => store.deleteClips([id], rippleEnabled)}
          onDetachAudio={handleDetachAudio}
          onOpenExport={() => {
            setIsPlaying(false);
            setExportOpen(true);
          }}
        />
      </main>

      <TimelinePanel
        project={project}
        playhead={playhead}
        isPlaying={isPlaying}
        frameStep={frameStep}
        totalDuration={totalDuration}
        selectedClipIds={selectedClipIds}
        snapEnabled={snapEnabled}
        rippleEnabled={rippleEnabled}
        zoom={zoom}
        onZoomChange={setZoom}
        onSeek={handleSeek}
        onSelectClips={store.selectClips}
        onUpdateClip={store.updateClip}
        onSplit={() => {
          const ok = store.splitAtPlayhead(playhead);
          notify(ok ? 'Split clip at playhead' : 'Move playhead over a clip to split');
        }}
        onDuplicate={handleDuplicate}
        onDelete={() => {
          store.deleteClips(selectedClipIds, rippleEnabled);
          notify(rippleEnabled ? 'Ripple deleted clip' : 'Deleted clip');
        }}
        onFreezeFrame={handleFreezeFrame}
        onDetachAudio={handleDetachAudio}
        onToggleSnap={() => setSnapEnabled((s) => !s)}
        onToggleRipple={() => setRippleEnabled((r) => !r)}
        onAddTrack={store.addTrack}
        onUpdateTrack={store.updateTrack}
        onDeleteTrack={store.deleteTrack}
        onDropAssetAt={(assetId, trackId, time) => {
          const asset = project.assets.find((a) => a.id === assetId);
          if (asset) addMediaClipInternal(asset, trackId, time);
        }}
        onImportFilesAt={(files, time) => importFiles(files, time)}
      />

      {/* Full-window drag-drop overlay */}
      {draggingOsFile && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[#0d0d0e]/85 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-[#ef5b3a] bg-[#1a1a1d] px-10 py-8 text-center">
            <Upload className="h-6 w-6 text-[#ef5b3a]" strokeWidth={1.6} />
            <div className="text-[15px] font-medium text-[#ededef]">
              Drop media to import into Cutloom
            </div>
            <div className="text-[12px] text-[#a1a1aa]">
              Video, images, and audio stay local in your browser
            </div>
          </div>
        </div>
      )}

      <ExportModal
        open={exportOpen}
        project={project}
        totalDuration={totalDuration}
        onClose={() => setExportOpen(false)}
        onNotify={notify}
      />
      <AboutModal open={aboutOpen} onClose={() => setAboutOpen(false)} />
      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      <Toast message={toast?.msg ?? null} tone={toast?.tone} />
    </div>
  );
}
