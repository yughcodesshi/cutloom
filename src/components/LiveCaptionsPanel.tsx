import { useEffect, useRef, useState } from 'react';
import {
  Download,
  Mic,
  MicOff,
  Plus,
  Sparkles,
  Subtitles,
  Trash2,
  Wand2,
} from 'lucide-react';
import { CAPTION_STYLES } from '../data/presets';
import {
  formatShortDuration,
  getCaptionPresetDefaults,
  splitTranscriptToCues,
} from '../engine/timecode';
import type { CaptionStyleId, TimelineClip } from '../types/editor';

// Lightweight Web Speech API typings (not in all TS DOM lib versions)
interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      0: { transcript: string };
    };
  };
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

const LANGUAGES = [
  { code: 'en-US', label: 'English (US)' },
  { code: 'en-GB', label: 'English (UK)' },
  { code: 'hi-IN', label: 'Hindi' },
  { code: 'es-ES', label: 'Spanish' },
  { code: 'fr-FR', label: 'French' },
  { code: 'de-DE', label: 'German' },
  { code: 'ja-JP', label: 'Japanese' },
];

interface LiveCaptionsPanelProps {
  playhead: number;
  selectedClip: TimelineClip | null;
  captionClips: TimelineClip[];
  onAddCaptionAtPlayhead: (text: string, style: CaptionStyleId) => void;
  onImportCaptions: (
    cues: { startTime: number; duration: number; text: string }[],
    style?: CaptionStyleId
  ) => void;
  onSelectClip: (clipId: string, seekTime?: number) => void;
  onUpdateClip: (
    clipId: string,
    patch: Partial<TimelineClip> | ((c: TimelineClip) => TimelineClip)
  ) => void;
  onApplyStyleToAll: (style: CaptionStyleId) => void;
  onDeleteClip: (clipId: string) => void;
  onTriggerSrtImport: () => void;
  onDownloadSubtitle: (fmt: 'srt' | 'vtt') => void;
  onNotify: (msg: string, tone?: 'neutral' | 'accent') => void;
}

export function LiveCaptionsPanel({
  playhead,
  selectedClip,
  captionClips,
  onAddCaptionAtPlayhead,
  onImportCaptions,
  onSelectClip,
  onUpdateClip,
  onApplyStyleToAll,
  onDeleteClip,
  onTriggerSrtImport,
  onDownloadSubtitle,
  onNotify,
}: LiveCaptionsPanelProps) {
  const [captionStyle, setCaptionStyle] = useState<CaptionStyleId>('karaoke');
  const [captionDraft, setCaptionDraft] = useState('');
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const [transcriptText, setTranscriptText] = useState('');
  const [language, setLanguage] = useState('en-US');
  const [isListening, setIsListening] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [speechError, setSpeechError] = useState<string | null>(null);
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const cursorRef = useRef(playhead);
  const styleRef = useRef(captionStyle);
  const shouldKeepListeningRef = useRef(false);

  styleRef.current = captionStyle;

  useEffect(() => {
    if (!isListening) {
      cursorRef.current = playhead;
    }
  }, [playhead, isListening]);

  useEffect(() => {
    return () => {
      shouldKeepListeningRef.current = false;
      try {
        recRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  const speechSupported = Boolean(getSpeechRecognitionCtor());

  const stopLiveCaptions = () => {
    shouldKeepListeningRef.current = false;
    setIsListening(false);
    setInterimText('');
    try {
      recRef.current?.stop();
    } catch {
      // ignore
    }
    recRef.current = null;
  };

  const toggleLiveCaptions = () => {
    if (isListening) {
      stopLiveCaptions();
      onNotify('Live captions stopped');
      return;
    }
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setSpeechError(
        'Live mic speech recognition requires Chrome, Edge, or Safari. Use "Auto-split script" below instead.'
      );
      return;
    }
    setSpeechError(null);
    cursorRef.current = playhead;
    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = language;

    rec.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const chunk = event.results[i][0].transcript.trim();
        if (event.results[i].isFinal && chunk) {
          const words = chunk.split(/\s+/).length;
          const dur = Math.max(1.4, Math.min(4.8, Number((words * 0.42 + 0.4).toFixed(2))));
          onImportCaptions(
            [{ startTime: Number(cursorRef.current.toFixed(2)), duration: dur, text: chunk }],
            styleRef.current
          );
          cursorRef.current += dur;
        } else {
          interim += (interim ? ' ' : '') + chunk;
        }
      }
      setInterimText(interim);
    };

    rec.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        setSpeechError('Microphone permission denied. Enable mic access in your browser.');
        stopLiveCaptions();
      } else if (e.error !== 'no-speech' && e.error !== 'aborted') {
        setSpeechError(`Speech recognition error: ${e.error}`);
      }
    };

    rec.onend = () => {
      if (shouldKeepListeningRef.current) {
        try {
          rec.start();
        } catch {
          stopLiveCaptions();
        }
      } else {
        setIsListening(false);
        setInterimText('');
      }
    };

    try {
      shouldKeepListeningRef.current = true;
      recRef.current = rec;
      setIsListening(true);
      rec.start();
      onNotify('Live captions listening…', 'accent');
    } catch {
      shouldKeepListeningRef.current = false;
      setIsListening(false);
      setSpeechError('Could not start microphone recognition.');
    }
  };

  const handleAutoSplitTranscript = () => {
    const cues = splitTranscriptToCues(transcriptText, playhead, 5, 0.42);
    if (cues.length === 0) {
      onNotify('Paste a script or transcript first');
      return;
    }
    onImportCaptions(cues, captionStyle);
    setTranscriptText('');
    setTranscriptOpen(false);
    onNotify(`Created ${cues.length} timed caption cues`, 'accent');
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Live Mic Captions Card */}
      <div className="flex flex-col gap-2 rounded-lg border border-white/[0.1] bg-[#1a1a1d] p-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#ededef]">
            <span
              className={`h-2 w-2 rounded-full ${
                isListening ? 'bg-[#ef5b3a]' : 'bg-[#8a8a93]/50'
              }`}
            />
            <span>Live captions (mic)</span>
          </div>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            disabled={isListening}
            aria-label="Caption language"
            className="h-6 rounded border border-white/[0.08] bg-[#121214] px-1.5 text-[10px] text-[#d4d4d8] focus:outline-none disabled:opacity-50"
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={toggleLiveCaptions}
          className={`flex h-8 w-full items-center justify-center gap-1.5 rounded-md text-[12px] font-medium transition-colors ${
            isListening
              ? 'bg-[#ef5b3a] text-[#0d0d0e] hover:bg-[#f26c4e]'
              : 'bg-[#ededef] text-[#0d0d0e] hover:bg-white'
          }`}
        >
          {isListening ? (
            <>
              <MicOff className="h-3.5 w-3.5" strokeWidth={1.85} />
              <span>Stop live captions</span>
            </>
          ) : (
            <>
              <Mic className="h-3.5 w-3.5" strokeWidth={1.85} />
              <span>Start live captions</span>
            </>
          )}
        </button>

        {isListening && (
          <div className="min-h-[34px] rounded-md border border-[#ef5b3a]/40 bg-[#0d0d0e] px-2 py-1.5 text-[11px] leading-snug text-[#ededef]">
            {interimText || 'Listening… speak naturally to drop timed cues.'}
          </div>
        )}

        {speechError && (
          <p className="text-[11px] leading-snug text-[#f3a6a8]">{speechError}</p>
        )}
        {!speechSupported && !speechError && (
          <p className="text-[10px] leading-snug text-[#8a8a93]">
            Browser-local recognition (best in Chrome/Edge). Zero audio leaves your device where supported locally.
          </p>
        )}
      </div>

      {/* Auto-Split Script Toggle */}
      <button
        type="button"
        onClick={() => setTranscriptOpen((o) => !o)}
        className="flex h-7 items-center justify-center gap-1.5 rounded-md border border-white/[0.1] bg-[#1a1a1d] text-[11px] font-medium text-[#ededef] transition-colors hover:bg-[#242428]"
      >
        <Wand2 className="h-3.5 w-3.5 text-[#a1a1aa]" strokeWidth={1.5} />
        <span>{transcriptOpen ? 'Hide auto-split script' : 'Auto-split script into captions'}</span>
      </button>

      {transcriptOpen && (
        <div className="flex flex-col gap-2 rounded-lg border border-white/[0.08] bg-[#1a1a1d] p-2.5">
          <textarea
            rows={3}
            value={transcriptText}
            onChange={(e) => setTranscriptText(e.target.value)}
            placeholder="Paste a voiceover script to generate timed karaoke captions from the playhead..."
            className="w-full resize-none rounded-md border border-white/[0.08] bg-[#0d0d0e] px-2 py-1.5 text-[11px] text-[#ededef] placeholder:text-[#8a8a93] focus:border-[#ef5b3a]/60 focus:outline-none caret-tally"
          />
          <button
            type="button"
            onClick={handleAutoSplitTranscript}
            className="flex h-7 items-center justify-center gap-1 rounded-md bg-[#2c2c31] text-[11px] font-medium text-[#ededef] hover:bg-[#36363c]"
          >
            <Sparkles className="h-3 w-3 text-[#f6c84c]" strokeWidth={1.6} />
            <span>Generate cues at {formatShortDuration(playhead)}</span>
          </button>
        </div>
      )}

      {/* Trending Caption Styles */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-medium text-[#a1a1aa]">Caption style</span>
          {captionClips.length > 0 && (
            <button
              type="button"
              onClick={() => onApplyStyleToAll(captionStyle)}
              className="text-[#ef5b3a] hover:underline"
            >
              Apply to all
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-1">
          {CAPTION_STYLES.map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setCaptionStyle(st.id)}
              title={st.preview}
              className={`rounded-md border px-2 py-1.5 text-left transition-colors ${
                captionStyle === st.id
                  ? 'border-[#ef5b3a] bg-[#242020] text-[#ededef]'
                  : 'border-white/[0.06] bg-[#1a1a1d] text-[#a1a1aa] hover:border-white/[0.14] hover:text-[#ededef]'
              }`}
            >
              <div className="truncate text-[11px] font-medium">{st.name}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Quick manual cue */}
      <div className="flex flex-col gap-1.5 rounded-lg border border-white/[0.08] bg-[#1a1a1d] p-2.5">
        <input
          value={captionDraft}
          onChange={(e) => setCaptionDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && captionDraft.trim()) {
              onAddCaptionAtPlayhead(captionDraft.trim(), captionStyle);
              setCaptionDraft('');
            }
          }}
          placeholder={`Add cue at ${formatShortDuration(playhead)}…`}
          className="h-7 w-full rounded-md border border-white/[0.08] bg-[#0d0d0e] px-2 text-[11px] text-[#ededef] placeholder:text-[#8a8a93] focus:border-[#ef5b3a]/60 focus:outline-none caret-tally"
        />
        <button
          type="button"
          onClick={() => {
            const text = captionDraft.trim() || 'New caption line';
            onAddCaptionAtPlayhead(text, captionStyle);
            setCaptionDraft('');
          }}
          className="flex h-7 items-center justify-center gap-1 rounded-md bg-[#242428] text-[11px] font-medium text-[#ededef] transition-colors hover:bg-[#2f2f35]"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={2} />
          <span>Insert cue</span>
        </button>
      </div>

      {/* SRT / VTT actions */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onTriggerSrtImport}
          className="flex h-7 flex-1 items-center justify-center gap-1 rounded-md border border-white/[0.1] bg-[#1a1a1d] text-[11px] font-medium text-[#ededef] hover:bg-[#242428]"
        >
          <Subtitles className="h-3.5 w-3.5 text-[#a1a1aa]" strokeWidth={1.5} />
          <span>Import SRT</span>
        </button>
        <button
          type="button"
          onClick={() => onDownloadSubtitle('srt')}
          className="flex h-7 items-center justify-center gap-1 rounded-md border border-white/[0.1] bg-[#1a1a1d] px-2.5 text-[11px] font-medium text-[#ededef] hover:bg-[#242428]"
          title="Download .srt subtitles"
        >
          <Download className="h-3 w-3 text-[#a1a1aa]" strokeWidth={1.5} />
          <span>.srt</span>
        </button>
        <button
          type="button"
          onClick={() => onDownloadSubtitle('vtt')}
          className="flex h-7 items-center justify-center gap-1 rounded-md border border-white/[0.1] bg-[#1a1a1d] px-2.5 text-[11px] font-medium text-[#ededef] hover:bg-[#242428]"
          title="Download .vtt subtitles"
        >
          <span>.vtt</span>
        </button>
      </div>

      {/* Cue list */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between text-[11px] text-[#8a8a93]">
          <span>Timeline cues ({captionClips.length})</span>
          {selectedClip?.kind === 'text' && (
            <button
              type="button"
              onClick={() => {
                const defs = getCaptionPresetDefaults(captionStyle);
                onUpdateClip(selectedClip.id, (c) => ({
                  ...c,
                  textStyle: c.textStyle ? { ...c.textStyle, ...defs, captionStyle } : c.textStyle,
                }));
                onNotify('Applied caption style');
              }}
              className="text-[#ef5b3a] hover:underline"
            >
              Restyle selected
            </button>
          )}
        </div>
        {captionClips.map((clip) => (
          <div
            key={clip.id}
            className={`rounded-lg border p-2 transition-colors ${
              selectedClip?.id === clip.id
                ? 'border-[#ef5b3a]/60 bg-[#221d1c]'
                : 'border-white/[0.08] bg-[#1a1a1d] hover:border-white/[0.16]'
            }`}
          >
            <div className="mb-1 flex items-center justify-between">
              <button
                type="button"
                onClick={() => onSelectClip(clip.id, clip.startTime + 0.05)}
                className="font-mono text-[10px] text-[#a1a1aa] tabular-nums hover:text-[#ededef]"
              >
                {formatShortDuration(clip.startTime)} →{' '}
                {formatShortDuration(clip.startTime + clip.duration)}
              </button>
              <button
                type="button"
                onClick={() => onDeleteClip(clip.id)}
                aria-label="Delete cue"
                className="rounded p-0.5 text-[#8a8a93] hover:bg-white/[0.08] hover:text-[#e5484d]"
              >
                <Trash2 className="h-3 w-3" strokeWidth={1.5} />
              </button>
            </div>
            <input
              value={clip.textStyle?.text || ''}
              onChange={(e) => {
                const val = e.target.value;
                onUpdateClip(clip.id, (c) => ({
                  ...c,
                  name: val.slice(0, 20) || 'Caption',
                  textStyle: c.textStyle ? { ...c.textStyle, text: val } : c.textStyle,
                }));
              }}
              onFocus={() => onSelectClip(clip.id, clip.startTime + 0.05)}
              className="w-full bg-transparent text-[12px] text-[#ededef] outline-none caret-tally"
            />
          </div>
        ))}
        {captionClips.length === 0 && (
          <p className="py-4 text-center text-[12px] text-[#8a8a93]">
            No captions on the timeline yet
          </p>
        )}
      </div>
    </div>
  );
}
