import { useState, useRef, useEffect } from 'react';
import {
  ChevronDown,
  Download,
  FolderOpen,
  Info,
  Keyboard,
  Redo2,
  RotateCcw,
  Save,
  Undo2,
} from 'lucide-react';
import { ASPECT_RATIOS } from '../data/presets';
import type { AspectRatio } from '../types/editor';
import { CutloomLogo } from './Logo';

interface TopBarProps {
  projectName: string;
  aspectRatio: AspectRatio;
  fps: number;
  canUndo: boolean;
  canRedo: boolean;
  isSaving: boolean;
  lastSavedAt: number;
  onRenameProject: (name: string) => void;
  onChangeAspect: (ar: AspectRatio) => void;
  onUndo: () => void;
  onRedo: () => void;
  onOpenExport: () => void;
  onOpenShortcuts: () => void;
  onOpenAbout: () => void;
  onSaveJson: () => void;
  onLoadJson: () => void;
  onResetDemo: () => void;
}

export function TopBar({
  projectName,
  aspectRatio,
  fps,
  canUndo,
  canRedo,
  isSaving,
  lastSavedAt,
  onRenameProject,
  onChangeAspect,
  onUndo,
  onRedo,
  onOpenExport,
  onOpenShortcuts,
  onOpenAbout,
  onSaveJson,
  onLoadJson,
  onResetDemo,
}: TopBarProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(projectName);
  const [aspectOpen, setAspectOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const aspectRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDraft(projectName);
  }, [projectName]);

  useEffect(() => {
    if (editing) inputRef.current?.select();
  }, [editing]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (aspectRef.current && !aspectRef.current.contains(e.target as Node)) {
        setAspectOpen(false);
      }
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, []);

  const commitName = () => {
    setEditing(false);
    const trimmed = draft.trim();
    if (trimmed && trimmed !== projectName) {
      onRenameProject(trimmed);
    } else {
      setDraft(projectName);
    }
  };

  return (
    <header className="flex h-12 shrink-0 items-center justify-between border-b border-white/[0.08] bg-[#141416] px-3">
      {/* Left: Brand & Project title */}
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenAbout}
          className="flex shrink-0 items-center rounded-md px-1 py-1 transition-colors hover:bg-white/[0.05]"
          title="About Cutloom"
        >
          <CutloomLogo size={22} />
        </button>

        <div className="h-4 w-px bg-white/[0.08]" aria-hidden="true" />

        {/* Project menu */}
        <div ref={menuRef} className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            className="flex h-7 items-center gap-1 rounded-md px-2 text-[12px] font-medium text-[#a1a1aa] transition-colors hover:bg-white/[0.06] hover:text-[#ededef]"
          >
            <span>File</span>
            <ChevronDown className="h-3.5 w-3.5 opacity-70" strokeWidth={1.5} />
          </button>
          {menuOpen && (
            <div className="modal-enter absolute left-0 top-9 z-40 w-48 rounded-lg border border-white/[0.12] bg-[#1a1a1d] p-1 shadow-[0_12px_32px_rgba(0,0,0,0.55)]">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onSaveJson();
                }}
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[12px] text-[#ededef] transition-colors hover:bg-white/[0.07]"
              >
                <Save className="h-3.5 w-3.5 text-[#a1a1aa]" strokeWidth={1.5} />
                <span>Save project (.json)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onLoadJson();
                }}
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[12px] text-[#ededef] transition-colors hover:bg-white/[0.07]"
              >
                <FolderOpen className="h-3.5 w-3.5 text-[#a1a1aa]" strokeWidth={1.5} />
                <span>Open project file</span>
              </button>
              <div className="my-1 h-px bg-white/[0.08]" />
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onResetDemo();
                }}
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[12px] text-[#a1a1aa] transition-colors hover:bg-white/[0.07] hover:text-[#ededef]"
              >
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>Reset to demo reel</span>
              </button>
            </div>
          )}
        </div>

        {/* Editable project name */}
        {editing ? (
          <input
            ref={inputRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitName}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitName();
              if (e.key === 'Escape') {
                setDraft(projectName);
                setEditing(false);
              }
            }}
            className="h-7 w-48 rounded-md border border-[#ef5b3a]/60 bg-[#0d0d0e] px-2 text-[13px] font-medium text-[#ededef] outline-none caret-tally"
          />
        ) : (
          <button
            type="button"
            onClick={() => setEditing(true)}
            title="Click to rename project"
            className="max-w-[200px] truncate rounded-md px-2 py-1 text-[13px] font-medium text-[#ededef] transition-colors hover:bg-white/[0.05] sm:max-w-[260px]"
          >
            {projectName}
          </button>
        )}

        <span
          className="hidden items-center gap-1.5 text-[11px] text-[#8a8a93] md:inline-flex"
          title={isSaving ? 'Saving locally in browser storage' : `Last saved ${new Date(lastSavedAt).toLocaleString()}`}
          aria-live="polite"
        >
          <span className={`h-1.5 w-1.5 rounded-full ${isSaving ? 'bg-[#efb45b]' : 'bg-[#4cc38a]'}`} />
          <span>{isSaving ? 'Saving…' : 'Saved'}</span>
        </span>
      </div>

      {/* Center: History & Format */}
      <div className="hidden items-center gap-1.5 lg:flex">
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          title="Undo (Ctrl+Z)"
          aria-label="Undo"
          className="flex h-7 w-7 items-center justify-center rounded-md text-[#a1a1aa] transition-colors hover:bg-white/[0.06] hover:text-[#ededef] disabled:opacity-30 disabled:hover:bg-transparent"
        >
          <Undo2 className="h-4 w-4" strokeWidth={1.5} />
        </button>
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          title="Redo (Ctrl+Shift+Z)"
          aria-label="Redo"
          className="flex h-7 w-7 items-center justify-center rounded-md text-[#a1a1aa] transition-colors hover:bg-white/[0.06] hover:text-[#ededef] disabled:opacity-30 disabled:hover:bg-transparent"
        >
          <Redo2 className="h-4 w-4" strokeWidth={1.5} />
        </button>

        <div className="mx-1 h-4 w-px bg-white/[0.08]" aria-hidden="true" />

        {/* Aspect ratio selector */}
        <div ref={aspectRef} className="relative">
          <button
            type="button"
            onClick={() => setAspectOpen((o) => !o)}
            className="flex h-7 items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#1a1a1d] px-2.5 text-[12px] font-medium text-[#ededef] transition-colors hover:border-white/[0.16] hover:bg-[#242428]"
          >
            <span className="font-mono tabular-nums">{aspectRatio}</span>
            <span className="text-[#8a8a93]">·</span>
            <span className="font-mono text-[#a1a1aa] tabular-nums">{fps} fps</span>
            <ChevronDown className="h-3.5 w-3.5 text-[#8a8a93]" strokeWidth={1.5} />
          </button>

          {aspectOpen && (
            <div className="modal-enter absolute left-1/2 top-9 z-40 w-44 -translate-x-1/2 rounded-lg border border-white/[0.12] bg-[#1a1a1d] p-1 shadow-[0_12px_32px_rgba(0,0,0,0.55)]">
              {ASPECT_RATIOS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    onChangeAspect(opt.id);
                    setAspectOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-[12px] transition-colors ${
                    opt.id === aspectRatio
                      ? 'bg-[#242428] text-[#ededef]'
                      : 'text-[#a1a1aa] hover:bg-white/[0.06] hover:text-[#ededef]'
                  }`}
                >
                  <span className="font-mono font-medium tabular-nums">{opt.label}</span>
                  <span className="text-[11px] text-[#8a8a93]">{opt.desc}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right: Utility & Export */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onOpenShortcuts}
          title="Keyboard shortcuts (?)"
          aria-label="Keyboard shortcuts"
          className="hidden h-7 w-7 items-center justify-center rounded-md text-[#a1a1aa] transition-colors hover:bg-white/[0.06] hover:text-[#ededef] sm:flex"
        >
          <Keyboard className="h-4 w-4" strokeWidth={1.5} />
        </button>
        <button
          type="button"
          onClick={onOpenAbout}
          title="About Cutloom & MIT license"
          aria-label="About Cutloom"
          className="hidden h-7 w-7 items-center justify-center rounded-md text-[#a1a1aa] transition-colors hover:bg-white/[0.06] hover:text-[#ededef] sm:flex"
        >
          <Info className="h-4 w-4" strokeWidth={1.5} />
        </button>
        <button
          type="button"
          onClick={onOpenExport}
          className="ml-1 flex h-8 items-center gap-1.5 rounded-lg bg-[#ededef] px-3.5 text-[12px] font-medium text-[#0d0d0e] transition-colors hover:bg-white active:scale-[0.98]"
        >
          <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
          <span>Export</span>
        </button>
      </div>
    </header>
  );
}
