import { describe, expect, it } from 'vitest';
import {
  clamp,
  exportCaptionsAsSRT,
  exportCaptionsAsVTT,
  formatFileSize,
  formatRulerTime,
  formatShortDuration,
  formatTimecode,
  getCanvasDimensions,
  parseSubtitleFile,
  splitTranscriptToCues,
} from './timecode';
import { DEFAULT_COLOR_GRADE, DEFAULT_CROP, type TimelineClip } from '../types/editor';

function makeTextClip(startTime: number, duration: number, text: string): TimelineClip {
  return {
    id: `c_${startTime}`,
    trackId: 'trk_text',
    kind: 'text',
    name: text,
    startTime,
    duration,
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
    y: 0.6,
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
      fontFamily: 'sans',
      fontSize: 42,
      fontWeight: 500,
      color: '#ededef',
      bgColor: '#000000',
      bgOpacity: 0.7,
      bgRadius: 8,
      bgPaddingX: 16,
      bgPaddingY: 8,
      strokeColor: '#000000',
      strokeWidth: 0,
      align: 'center',
      lineHeight: 1.2,
      letterSpacing: 0,
      shadow: false,
      animationIn: 'fade',
      animationOut: 'fade',
    },
  };
}

describe('timecode utilities', () => {
  it('formats SMPTE timecodes accurately', () => {
    expect(formatTimecode(0, 30)).toBe('00:00:00:00');
    expect(formatTimecode(1.5, 30)).toBe('00:00:01:15');
    expect(formatTimecode(3661.25, 24)).toBe('01:01:01:06');
    expect(formatTimecode(-4, 30)).toBe('00:00:00:00');
    expect(formatTimecode(Number.NaN, 30)).toBe('00:00:00:00');
  });

  it('formats ruler time, short durations, and file sizes', () => {
    expect(formatRulerTime(0)).toBe('00:00');
    expect(formatRulerTime(2.5)).toBe('00:02.5');
    expect(formatRulerTime(75)).toBe('01:15');
    expect(formatShortDuration(12.34)).toBe('12.3s');
    expect(formatShortDuration(65)).toBe('1:05');
    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize(2048)).toBe('2 KB');
    expect(formatFileSize(5 * 1024 * 1024)).toBe('5.0 MB');
  });

  it('returns correct canvas dimensions for all aspect ratios', () => {
    expect(getCanvasDimensions('16:9', 1080)).toEqual({ width: 1920, height: 1080 });
    expect(getCanvasDimensions('9:16', 1080)).toEqual({ width: 1080, height: 1920 });
    expect(getCanvasDimensions('1:1', 720)).toEqual({ width: 720, height: 720 });
    expect(getCanvasDimensions('4:5', 1080)).toEqual({ width: 1080, height: 1350 });
  });

  it('clamps numeric values within bounds', () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-2, 0, 10)).toBe(0);
    expect(clamp(99, 0, 10)).toBe(10);
  });
});

describe('subtitles and transcript splitting', () => {
  it('roundtrips SRT and VTT exports cleanly', () => {
    const clips = [
      makeTextClip(3.5, 2.0, 'Second cue'),
      makeTextClip(0.5, 2.5, 'First <i>cue</i>'),
    ];
    const srt = exportCaptionsAsSRT(clips);
    expect(srt).toContain('00:00:00,500 --> 00:00:03,000');
    expect(srt).toContain('00:00:03,500 --> 00:00:05,500');

    const vtt = exportCaptionsAsVTT(clips);
    expect(vtt.startsWith('WEBVTT\n\n')).toBe(true);

    const parsed = parseSubtitleFile(vtt);
    expect(parsed).toHaveLength(2);
    expect(parsed[0].text).toBe('First cue');
    expect(parsed[0].startTime).toBeCloseTo(0.5, 2);
    expect(parsed[1].text).toBe('Second cue');
  });

  it('ignores malformed subtitle timestamps without producing NaN', () => {
    const malformed = [
      '1',
      '00:xx:01,000 --> 00:00:03,000',
      'Bad cue',
      '',
      '2',
      '00:00:05,000 --> 00:00:02,000',
      'Reversed cue',
      '',
      '3',
      '00:00:01,000 --> 00:00:03,000',
      'Valid cue',
    ].join('\n');

    const cues = parseSubtitleFile(malformed);
    expect(cues).toHaveLength(1);
    expect(cues[0].text).toBe('Valid cue');
    expect(Number.isFinite(cues[0].startTime)).toBe(true);
    expect(Number.isFinite(cues[0].duration)).toBe(true);
  });

  it('splits transcripts into sequential timed cues', () => {
    expect(splitTranscriptToCues('   ', 2)).toEqual([]);
    const cues = splitTranscriptToCues('one two three four five six seven', 1, 5, 0.4);
    expect(cues).toHaveLength(2);
    expect(cues[0].startTime).toBe(1);
    expect(cues[0].text).toBe('one two three four five');
    expect(cues[1].text).toBe('six seven');
    expect(cues[1].startTime).toBeCloseTo(cues[0].startTime + cues[0].duration, 2);
  });
});
