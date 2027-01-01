import { useCallback, useEffect, useReducer, useRef } from 'react';
import { createDemoProject } from '../data/demoProject';
import { generateId } from '../engine/timecode';
import type {
  AspectRatio,
  MediaAsset,
  ProjectState,
  TimelineClip,
  TimelineTrack,
  TrackType,
} from '../types/editor';

const STORAGE_KEY = 'cutloom_project_v2';
const MAX_HISTORY = 50;

interface StoreState {
  project: ProjectState;
  past: ProjectState[];
  future: ProjectState[];
  selectedClipIds: string[];
  clipboard: TimelineClip[];
  lastSavedAt: number;
}

type Action =
  | { type: 'SET_PROJECT'; project: ProjectState; pushHistory?: boolean }
  | { type: 'MUTATE'; fn: (p: ProjectState) => ProjectState; skipHistory?: boolean }
  | { type: 'UNDO' }
  | { type: 'REDO' }
  | { type: 'SELECT_CLIPS'; ids: string[] }
  | { type: 'COPY_SELECTED' }
  | { type: 'PASTE_AT'; playhead: number }
  | { type: 'MARK_SAVED'; timestamp: number };

function loadInitialProject(): ProjectState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ProjectState;
      if (parsed && Array.isArray(parsed.tracks) && Array.isArray(parsed.clips)) {
        // Drop dead local blob URLs on reload while keeping built-in assets
        const validAssets = parsed.assets.filter((a) => a.source !== 'local');
        const validAssetIds = new Set(validAssets.map((a) => a.id));
        const validClips = parsed.clips.filter(
          (c) => !c.assetId || validAssetIds.has(c.assetId) || c.isFrozenFrame
        );
        return {
          ...parsed,
          assets: validAssets,
          clips: validClips,
        };
      }
    }
  } catch {
    // fallback to demo project
  }
  return createDemoProject();
}

function reducer(state: StoreState, action: Action): StoreState {
  switch (action.type) {
    case 'SET_PROJECT': {
      return {
        ...state,
        project: { ...action.project, updatedAt: Date.now() },
        past:
          action.pushHistory === false
            ? state.past
            : [...state.past.slice(-(MAX_HISTORY - 1)), state.project],
        future: action.pushHistory === false ? state.future : [],
        selectedClipIds: [],
      };
    }
    case 'MUTATE': {
      const next = action.fn(state.project);
      if (next === state.project) return state;
      return {
        ...state,
        project: { ...next, updatedAt: Date.now() },
        past: action.skipHistory
          ? state.past
          : [...state.past.slice(-(MAX_HISTORY - 1)), state.project],
        future: action.skipHistory ? state.future : [],
      };
    }
    case 'UNDO': {
      if (state.past.length === 0) return state;
      const prev = state.past[state.past.length - 1];
      return {
        ...state,
        project: prev,
        past: state.past.slice(0, -1),
        future: [state.project, ...state.future.slice(0, MAX_HISTORY - 1)],
      };
    }
    case 'REDO': {
      if (state.future.length === 0) return state;
      const next = state.future[0];
      return {
        ...state,
        project: next,
        past: [...state.past.slice(-(MAX_HISTORY - 1)), state.project],
        future: state.future.slice(1),
      };
    }
    case 'SELECT_CLIPS':
      return { ...state, selectedClipIds: action.ids };
    case 'COPY_SELECTED': {
      if (state.selectedClipIds.length === 0) return state;
      const clips = state.project.clips.filter((c) => state.selectedClipIds.includes(c.id));
      if (clips.length === 0) return state;
      return { ...state, clipboard: structuredClone(clips) };
    }
    case 'PASTE_AT': {
      if (state.clipboard.length === 0) return state;
      const firstStart = Math.min(...state.clipboard.map((clip) => clip.startTime));
      const copies = state.clipboard.map((clip) => ({
        ...structuredClone(clip),
        id: generateId('clip'),
        startTime: Math.max(0, action.playhead + clip.startTime - firstStart),
      }));
      return {
        ...state,
        project: {
          ...state.project,
          clips: [...state.project.clips, ...copies],
          updatedAt: Date.now(),
        },
        past: [...state.past.slice(-(MAX_HISTORY - 1)), state.project],
        future: [],
        selectedClipIds: copies.map((copy) => copy.id),
      };
    }
    case 'MARK_SAVED':
      return { ...state, lastSavedAt: action.timestamp };
  }
}

export function useEditorStore() {
  const initialRef = useRef<ProjectState | null>(null);
  if (!initialRef.current) {
    initialRef.current = loadInitialProject();
  }

  const [state, dispatch] = useReducer(reducer, {
    project: initialRef.current,
    past: [],
    future: [],
    selectedClipIds: ['clip_tx1'],
    clipboard: [],
    lastSavedAt: Date.now(),
  });

  // Auto-save to localStorage (debounced)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const persistable: ProjectState = {
          ...state.project,
          // Keep metadata for built-ins only; local object URLs don't survive reloads
          assets: state.project.assets.filter((a) => a.source !== 'local'),
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(persistable));
        dispatch({ type: 'MARK_SAVED', timestamp: Date.now() });
      } catch {
        // storage quota full — silent fallback
      }
    }, 650);
    return () => window.clearTimeout(timer);
  }, [state.project]);

  const mutate = useCallback(
    (fn: (p: ProjectState) => ProjectState, skipHistory = false) => {
      dispatch({ type: 'MUTATE', fn, skipHistory });
    },
    []
  );

  const selectClips = useCallback((ids: string[]) => {
    dispatch({ type: 'SELECT_CLIPS', ids });
  }, []);

  const undo = useCallback(() => dispatch({ type: 'UNDO' }), []);
  const redo = useCallback(() => dispatch({ type: 'REDO' }), []);
  const copySelected = useCallback(() => dispatch({ type: 'COPY_SELECTED' }), []);
  const pasteAt = useCallback(
    (playhead: number) => dispatch({ type: 'PASTE_AT', playhead }),
    []
  );

  const updateProjectMeta = useCallback(
    (patch: Partial<Pick<ProjectState, 'name' | 'aspectRatio' | 'fps' | 'backgroundColor'>>) => {
      mutate((p) => ({ ...p, ...patch }));
    },
    [mutate]
  );

  const setAspectRatio = useCallback(
    (aspectRatio: AspectRatio) => updateProjectMeta({ aspectRatio }),
    [updateProjectMeta]
  );

  const addAsset = useCallback(
    (asset: MediaAsset) => {
      mutate((p) => ({ ...p, assets: [asset, ...p.assets] }));
    },
    [mutate]
  );

  const addClip = useCallback(
    (clip: TimelineClip, autoSelect = true) => {
      mutate((p) => ({ ...p, clips: [...p.clips, clip] }));
      if (autoSelect) selectClips([clip.id]);
    },
    [mutate, selectClips]
  );

  const updateClip = useCallback(
    (
      clipId: string,
      patch: Partial<TimelineClip> | ((c: TimelineClip) => TimelineClip),
      skipHistory = false
    ) => {
      mutate(
        (p) => ({
          ...p,
          clips: p.clips.map((c) => {
            if (c.id !== clipId) return c;
            return typeof patch === 'function' ? patch(c) : { ...c, ...patch };
          }),
        }),
        skipHistory
      );
    },
    [mutate]
  );

  const deleteClips = useCallback(
    (ids: string[], ripple = false) => {
      if (ids.length === 0) return;
      const idSet = new Set(ids);
      mutate((p) => {
        if (!ripple) {
          return { ...p, clips: p.clips.filter((c) => !idSet.has(c.id)) };
        }
        // Ripple delete closes horizontal gaps per track
        const remaining = p.clips.filter((c) => !idSet.has(c.id));
        const removed = p.clips.filter((c) => idSet.has(c.id));
        const adjusted = remaining.map((c) => {
          const shift = removed
            .filter((r) => r.trackId === c.trackId && r.startTime + r.duration <= c.startTime + 0.001)
            .reduce((acc, r) => acc + r.duration, 0);
          return shift > 0 ? { ...c, startTime: Math.max(0, c.startTime - shift) } : c;
        });
        return { ...p, clips: adjusted };
      });
      selectClips([]);
    },
    [mutate, selectClips]
  );

  const splitAtPlayhead = useCallback(
    (playhead: number): boolean => {
      let didSplit = false;
      const newSelected: string[] = [];
      mutate((p) => {
        const targetIds = state.selectedClipIds;
        const candidates = p.clips.filter(
          (c) =>
            playhead > c.startTime + 0.12 &&
            playhead < c.startTime + c.duration - 0.12 &&
            (targetIds.length === 0 || targetIds.includes(c.id))
        );
        if (candidates.length === 0) return p;

        const nextClips: TimelineClip[] = [];
        for (const c of p.clips) {
          if (!candidates.some((cand) => cand.id === c.id)) {
            nextClips.push(c);
            continue;
          }
          didSplit = true;
          const leftDur = playhead - c.startTime;
          const rightDur = c.duration - leftDur;
          const left: TimelineClip = {
            ...c,
            duration: leftDur,
            transitionOut: 'none',
            transitionOutDuration: 0,
            fadeOut: Math.min(c.fadeOut, leftDur * 0.5),
          };
          const right: TimelineClip = {
            ...structuredClone(c),
            id: generateId('clip'),
            startTime: playhead,
            duration: rightDur,
            trimStart: c.trimStart + leftDur * c.speed,
            transitionIn: 'none',
            transitionInDuration: 0,
            fadeIn: Math.min(c.fadeIn, rightDur * 0.5),
          };
          nextClips.push(left, right);
          newSelected.push(right.id);
        }
        return { ...p, clips: nextClips };
      });
      if (didSplit && newSelected.length > 0) {
        selectClips(newSelected);
      }
      return didSplit;
    },
    [mutate, selectClips, state.selectedClipIds]
  );

  const duplicateClip = useCallback(
    (clipIds: string[]) => {
      const newIds: string[] = [];
      mutate((p) => {
        const originals = p.clips.filter((clip) => clipIds.includes(clip.id));
        if (originals.length === 0) return p;
        const copies = originals.map((orig) => {
          const copy: TimelineClip = {
            ...structuredClone(orig),
            id: generateId('clip'),
            startTime: orig.startTime + orig.duration,
          };
          newIds.push(copy.id);
          return copy;
        });
        return { ...p, clips: [...p.clips, ...copies] };
      });
      if (newIds.length > 0) selectClips(newIds);
    },
    [mutate, selectClips]
  );

  const addTrack = useCallback(
    (type: TrackType) => {
      const labels: Record<TrackType, string> = {
        text: 'Text',
        effect: 'Effects',
        video: 'Video',
        audio: 'Audio',
      };
      const heights: Record<TrackType, number> = {
        text: 42,
        effect: 36,
        video: 52,
        audio: 46,
      };
      mutate((p) => {
        const count = p.tracks.filter((t) => t.type === type).length + 1;
        const track: TimelineTrack = {
          id: generateId('trk'),
          name: `${labels[type]} ${count}`,
          type,
          height: heights[type],
          muted: false,
          hidden: false,
          locked: false,
          solo: false,
        };
        const nextTracks =
          type === 'audio' ? [...p.tracks, track] : [track, ...p.tracks];
        return { ...p, tracks: nextTracks };
      });
    },
    [mutate]
  );

  const updateTrack = useCallback(
    (trackId: string, patch: Partial<TimelineTrack>) => {
      mutate((p) => ({
        ...p,
        tracks: p.tracks.map((t) => (t.id === trackId ? { ...t, ...patch } : t)),
      }));
    },
    [mutate]
  );

  const deleteTrack = useCallback(
    (trackId: string) => {
      mutate((p) => {
        if (p.tracks.length <= 2) return p;
        return {
          ...p,
          tracks: p.tracks.filter((t) => t.id !== trackId),
          clips: p.clips.filter((c) => c.trackId !== trackId),
        };
      });
      selectClips([]);
    },
    [mutate, selectClips]
  );

  const resetToDemo = useCallback(() => {
    dispatch({ type: 'SET_PROJECT', project: createDemoProject() });
  }, []);

  const loadProjectFile = useCallback((project: ProjectState) => {
    dispatch({ type: 'SET_PROJECT', project });
  }, []);

  return {
    project: state.project,
    selectedClipIds: state.selectedClipIds,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    hasClipboard: state.clipboard.length > 0,
    lastSavedAt: state.lastSavedAt,
    mutate,
    selectClips,
    undo,
    redo,
    copySelected,
    pasteAt,
    updateProjectMeta,
    setAspectRatio,
    addAsset,
    addClip,
    updateClip,
    deleteClips,
    splitAtPlayhead,
    duplicateClip,
    addTrack,
    updateTrack,
    deleteTrack,
    resetToDemo,
    loadProjectFile,
  };
}
