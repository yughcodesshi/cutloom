# Cutloom

![Cutloom Wordmark](./public/logo-wordmark.svg)

[![CI](https://github.com/yughcodesshi/cutloom/actions/workflows/ci.yml/badge.svg)](https://github.com/yughcodesshi/cutloom/actions/workflows/ci.yml)
[![Deploy to GitHub Pages](https://github.com/yughcodesshi/cutloom/actions/workflows/deploy.yml/badge.svg)](https://github.com/yughcodesshi/cutloom/actions/workflows/deploy.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-ef5b3a.svg)](./LICENSE)

**Cutloom** is an open-source, local-first browser video editor inspired by modern multi-track editors like CapCut. It runs entirely on the client using React 18, TypeScript, Canvas 2D, the Web Audio API, and `MediaRecorder`—with no accounts, no watermarks, and no cloud uploads.

**[Try the live editor →](https://yughcodesshi.github.io/cutloom/)** · [Report a bug](https://github.com/yughcodesshi/cutloom/issues) · [Good first issues](https://github.com/yughcodesshi/cutloom/labels/good%20first%20issue)

![Cutloom studio interface showing the preview monitor, multi-track timeline, and audio waveforms](./docs/cutloom-studio.png)

## Features

- **Multi-track timeline**: Video, overlay, effects/filter adjustment layers, text/captions, music, and SFX tracks with drag across compatible tracks, left/right trim handles clamped to source duration, magnetic snapping, split (`S`), ripple delete, multi-select copy/paste/duplicate, freeze frame capture, detach audio with waveform decoding, undo/redo history, hide/mute/solo/lock toggles, filmstrip thumbnails, and trimmed waveform resampling.
- **Real-time Canvas 2D compositor**: Aspect ratios (`16:9`, `9:16`, `1:1`, `4:5`), safe-zone/rule-of-thirds guides, direct drag-to-position overlays with center snap guides, aligned text bounding boxes, crops, flips, blend modes, and playback speed control (`0.25x`–`4x`).
- **Color grading & optical effects**: 7 filter presets (*Original*, *Daylight Crisp*, *Warm Stock 400*, *Cinema Teal*, *Monochrome 400*, *Fade Print*, *Night Contrast*), per-clip exposure/contrast/saturation/temperature/fade/vignette/blur, plus live adjustment effects (*35mm Grain*, *Lens Vignette*, *RGB Fringe*, *Handheld Drift*, *Scope 2.39:1*, *Film Halation*, *CRT Scanlines*).
- **Transitions**: Cut, Dissolve, Dip to Black, Dip to White, Slide Left, Wipe Edge, and Zoom Push.
- **Titles, live captions & karaoke styles**: Animated text templates, **browser-native Live Captions** (Web Speech API mic dictation with 7 languages and interim transcript preview), **Auto-split script into timed captions**, 8 caption styles including word-by-word *Word Karaoke* and *Creator Pop* highlighting, one-click *Apply to all*, and validated `.srt` / `.vtt` import and export.
- **10 trending templates**: One-click editable projects across Reels (`9:16`), YouTube (`16:9`), Podcast (`1:1`), and Editorial (`4:5`), paired with procedural Canvas motion clips and locally synthesized Web Audio loops/SFX so playback works immediately without uploading media.
- **Export**: In-browser render via `MediaRecorder` (WebM or MP4 where supported, with explicit fallback status) plus a generated local **FFmpeg CLI** command tab.
- **Open project format**: Debounced `localStorage` auto-save with live *Saving…* / *Saved* status and portable `.cutloom.json` save/load.

## Architecture & design decisions

| Layer | File | Key decision |
| --- | --- | --- |
| State & undo/redo | `src/state/useEditorStore.ts` | Single immutable `useReducer` with a 50-step past/future stack and `skipHistory` flag so high-frequency pointer/keyboard drags commit cleanly as one undo step. |
| Compositor | `src/engine/compositor.ts` | Pure Canvas 2D multi-layer renderer synchronized via `requestAnimationFrame`, avoiding heavyweight WASM downloads for previewing cuts, filters, effects, and word-level karaoke captions. |
| Audio engine | `src/engine/synthAudio.ts` | Web Audio API buffer scheduler with fades, stereo pan, EQ filters, procedural synth music/SFX, and `decodeAudioData` waveform peak extraction. |
| Export pipeline | `src/engine/exporter.ts` | Pipes `canvas.captureStream(fps)` + `MediaStreamDestination` into `MediaRecorder`, plus generates reproducible local `ffmpeg` commands for lossless native encoding. |
| Subtitles | `src/engine/timecode.ts` | Strict SMPTE timecode math, validated SRT/VTT parsing, and timed transcript chunking. |

## Quick start

```bash
git clone https://github.com/yughcodesshi/cutloom.git
cd cutloom
npm install
npm run dev
```

To typecheck and build for production:

```bash
npm run typecheck
npm run build
```

## Keyboard shortcuts

| Action | Shortcut |
| --- | --- |
| Play / Pause | `Space` |
| Split at playhead | `S` or `Ctrl/Cmd + B` |
| Step frame backward / forward | `←` / `→` |
| Fit timeline to view | `Shift + Z` |
| Duplicate selection | `Ctrl/Cmd + D` |
| Copy / Paste selection | `Ctrl/Cmd + C` / `V` |
| Undo / Redo | `Ctrl/Cmd + Z` / `Ctrl/Cmd + Shift + Z` |
| Delete selected clip(s) | `Delete` / `Backspace` |
| Toggle magnetic snap | `N` |
| Shortcuts modal | `?` |

## Self-hosting

Cutloom compiles to static files in `dist/` with relative asset paths (`base: './'`), so it deploys cleanly to any subpath (GitHub Pages, Cloudflare Pages, Netlify, Vercel, or S3). A ready-to-use workflow ships in [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml).

## Roadmap

- Web Audio routing for embedded audio inside imported local video files ([#11](https://github.com/yughcodesshi/cutloom/issues/11))
- Interactive preview corner resize handles ([#17](https://github.com/yughcodesshi/cutloom/issues/17))
- Responsive Inspector drawer & compact toolbar below `1280px` / `1024px` ([#19](https://github.com/yughcodesshi/cutloom/issues/19))
- Automated Vitest suite and ESLint CI checks ([#41](https://github.com/yughcodesshi/cutloom/issues/41), [#46](https://github.com/yughcodesshi/cutloom/issues/46))
- Keyframe animation tracks and WebCodecs faster-than-realtime export

## Contributors

Thanks to everyone who has shipped fixes and improvements to Cutloom:

- [@alessiocapelli9-max](https://github.com/alessiocapelli9-max)
- [@Elw1ngL0ve](https://github.com/Elw1ngL0ve)
- [@nikexiaobai](https://github.com/nikexiaobai)

## Contributing

Contributions are welcome—please read [CONTRIBUTING.md](./CONTRIBUTING.md), [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md), and [SECURITY.md](./SECURITY.md). Release notes live in [CHANGELOG.md](./CHANGELOG.md).

## Brand assets

Original vector identity assets live in `public/`: `logo-mark.svg`, `logo-wordmark.svg`, and `favicon.svg`.

## License

[MIT](./LICENSE)
