# Changelog

All notable changes to Cutloom are documented here.

## [1.1.0] - 2027-01-01

### Added
- **Live Captions**: Real-time microphone dictation using the browser Web Speech API with language selector, live interim preview, and automatic timed caption placement on the timeline.
- **Auto-split script**: Paste any script/transcript to generate timed karaoke caption cues from the playhead.
- **Word-by-word caption highlighting**: Added *Word Karaoke* and *Creator Pop* active-word highlight styles in the Canvas 2D compositor, plus *Tally Stamp*, *Editorial Box*, and one-click *Apply to all* caption restyling.
- **Trending Templates library**: Added a dedicated **Templates** tab featuring 10 one-click editable templates across `9:16` Reels, `16:9` YouTube, `1:1` Podcast, and `4:5` Editorial with category filters and search.

## [1.0.0] - 2027-01-01

### Added
- Original **Cutloom** brand identity and MIT-licensed SVG logo kit (`logo-mark.svg`, `logo-wordmark.svg`, `favicon.svg`).
- Multi-track timeline editor with video, overlay, text/captions, effects/filter adjustment layers, music, and SFX tracks.
- Clip drag-to-reposition across compatible tracks, left/right edge trim handles, magnetic snapping, split at playhead (`S`), ripple delete, duplicate, copy/paste, freeze frame capture, detach audio, and undo/redo history.
- Real-time Canvas 2D compositor supporting `16:9`, `9:16`, `1:1`, and `4:5` aspect ratios, safe-zone/rule-of-thirds guides, on-canvas drag placement with center snap guides, crops, flips, blend modes, and `0.25x`–`4x` playback speed.
- Color grading sliders and 7 filter presets, 7 live optical effects, 7 transitions, and 6 vector shape overlays.
- Interactive text and caption workflow with animated templates plus `.srt` / `.vtt` import and export.
- Web Audio API procedural soundbed/SFX engine plus local media import with decoded audio waveforms.
- In-browser `MediaRecorder` video export (WebM / MP4 where supported) and generated local **FFmpeg CLI** command output.
- Local auto-save (`localStorage`) and portable `.cutloom.json` project save/load.
- Keyboard shortcuts modal and subpath-safe static build config for GitHub Pages and static hosts.
