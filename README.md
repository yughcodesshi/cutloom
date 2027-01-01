# Cutloom

![Cutloom Wordmark](./public/logo-wordmark.svg)

**Cutloom** is an open-source, local-first video editing studio inspired by modern multi-track editors like CapCut. It runs entirely in the browser using React, TypeScript, Canvas 2D, the Web Audio API, and `MediaRecorder`—no accounts, no watermarks, and no cloud uploads.

## Features

- **Multi-track timeline**: Video, overlay, text/caption, effects/filter adjustment layers, and multiple audio tracks with lock, hide/mute, magnetic snapping, ripple delete, undo/redo history, drag-to-move across tracks, and left/right edge trim handles.
- **Real-time Canvas compositor**: Aspect ratios (`16:9`, `9:16`, `1:1`, `4:5`), safe-zone/rule-of-thirds guides, direct drag-to-position overlays on the monitor with center snapping, crops, flips, blend modes, and playback speed control (`0.25x`–`4x`).
- **Color grading & optical effects**: Filter presets (*Daylight Crisp*, *Warm Stock 400*, *Cinema Teal*, *Monochrome 400*, *Fade Print*, *Night Contrast*), per-clip exposure/contrast/saturation/temperature/fade/vignette/blur, plus live adjustment effects (*35mm Grain*, *RGB Fringe*, *Handheld Drift*, *Scope 2.39:1*, *Film Halation*, *CRT Scanlines*).
- **Transitions**: Cut, Dissolve, Dip to Black, Dip to White, Slide Left, Wipe Edge, and Zoom Push.
- **Titles, live captions & karaoke styles**: Animated text templates (*Fade*, *Slide up*, *Pop*, *Typewriter*, *Zoom in*), **browser-native Live Captions** (Web Speech API mic dictation with real-time interim preview and automatic timestamped cue placement), **Auto-split script into timed captions**, 8 trending caption styles including word-by-word *Word Karaoke* and *Creator Pop* highlighting, one-click *Apply to all*, and `.srt` / `.vtt` subtitle import and export.
- **10 trending templates**: Dedicated **Templates** tab with filterable one-click projects across `9:16` Reels, `16:9` YouTube, `1:1` Podcast, and `4:5` Editorial (*Golden Hour Reel*, *Beat Drop Edit*, *Podcast Quote Clip*, *Tech Launch Teaser*, *3-Step Tutorial*, *Editorial Photo Diary*, *Scope Cinema Opener*, *Lo-fi Study Loop*, *Before & After Wipe*, *Daily Vlog Hook*)—all fully editable on the timeline with undo support.
- **Local audio & SFX engine**: Import `.mp3`, `.wav`, or `.m4a` with automatic waveform extraction, or use built-in royalty-free Web Audio API synth loops and SFX. Includes volume, fade in/out, stereo pan, and EQ presets.
- **Freeze frame & detach audio**: Capture the current composite frame as an image clip, or split a video clip's audio onto a separate track.
- **Export**: Render directly in the browser to WebM (or MP4 where supported) with mixed audio, or copy the generated local **FFmpeg CLI** command.
- **Open project format**: Auto-saves to `localStorage` and exports/imports `.cutloom.json`.

## Quick start

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (defaults to `http://localhost:5173`).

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
| Duplicate clip | `Ctrl/Cmd + D` |
| Copy / Paste clip | `Ctrl/Cmd + C` / `V` |
| Undo / Redo | `Ctrl/Cmd + Z` / `Ctrl/Cmd + Shift + Z` |
| Delete selected clip | `Delete` / `Backspace` |
| Toggle magnetic snap | `N` |
| Shortcuts modal | `?` |

## Self-hosting

Cutloom builds into static files in `dist/` with relative asset paths (`base: './'`), so it deploys cleanly on any subpath (GitHub Pages, Cloudflare Pages, Netlify, Vercel, or an S3 bucket).

A ready-to-use GitHub Pages workflow is included at [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml). After pushing to GitHub, open **Settings → Pages → Build and deployment** and set **Source** to **GitHub Actions**.

## Roadmap

- Keyframe animation tracks for position, scale, rotation, and opacity
- Faster-than-realtime export via WebCodecs and optional `ffmpeg.wasm`
- Offline speech-to-text captioning via local WebGPU/WASM Whisper models
- IndexedDB persistence for imported local media handles

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](./CONTRIBUTING.md), our [Code of Conduct](./CODE_OF_CONDUCT.md), and [SECURITY.md](./SECURITY.md) before opening a pull request. Release history lives in [CHANGELOG.md](./CHANGELOG.md).

## Brand assets

Original vector identity assets live in `public/`:
- `logo-mark.svg` — Cutloom woven splice aperture mark
- `logo-wordmark.svg` — Horizontal logo lockup
- `favicon.svg` — App icon

## License

[MIT](./LICENSE)
