# Contributing to Cutloom

Thank you for helping improve Cutloom. Because the entire editor runs locally in the browser with no backend required, getting set up takes under a minute.

## Prerequisites

- **Node.js** 20+ (LTS recommended)
- **npm** 10+

## Local development

```bash
git clone https://github.com/yughcodesshi/cutloom.git
cd cutloom
npm install
npm run dev
```

Open the local URL printed by Vite (default `http://localhost:5173`).

## Checks before opening a PR

```bash
npm run typecheck
npm run build
```

Both commands must pass with zero errors.

## Repository layout

```text
public/                 Original vector brand assets (SVG)
src/
  types/editor.ts       Core timeline, track, clip, asset, and project types
  data/                 Presets (filters, effects, transitions, templates) and demo reel
  engine/
    compositor.ts       Real-time Canvas 2D multi-layer compositor
    exporter.ts         MediaRecorder export pipeline & FFmpeg CLI generator
    proceduralMedia.ts  Built-in Canvas motion clip generators
    synthAudio.ts       Web Audio API synth loops, SFX, and waveform peak extraction
    timecode.ts         SMPTE formatting, aspect math, SRT/VTT import & export
  state/
    useEditorStore.ts   Immutable reducer, undo/redo stack, clipboard, localStorage sync
  components/           Studio UI panels, timeline, inspector, preview stage, and modals
```

## Claiming issues

To avoid duplicate pull requests and give more newcomers a chance to contribute:

- **Comment on an issue** before starting work so others know it is being worked on.
- **One `good first issue` per contributor** at a time — once your PR is merged, feel free to pick up another.
- If a PR targets an issue already fixed or superseded, we will credit your effort and close the duplicate politely.

## Guidelines

1. **Stay local-first**: Do not add telemetry, mandatory accounts, or cloud upload dependencies.
2. **Keep dependencies lean**: Prefer browser APIs (Canvas 2D, Web Audio, WebCodecs, MediaRecorder) over heavy packages when practical.
3. **Preserve open project compatibility**: Changes to `ProjectState` in `src/types/editor.ts` should include safe defaults when loading older `.cutloom.json` files.
4. **Accessible controls**: Give icon-only buttons `aria-label` and `title` attributes, and keep keyboard shortcuts working outside text inputs.
5. **Small, focused PRs**: Keep each pull request scoped to one feature or fix, and describe how you tested it.

## License

By contributing to Cutloom, you agree that your contributions will be licensed under the [MIT License](./LICENSE).
