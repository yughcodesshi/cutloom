import { useMemo, useState } from 'react';
import { Flame, Search } from 'lucide-react';
import { TRENDING_TEMPLATES, type VideoTemplate } from '../data/templates';
import { getProceduralThumbnail } from '../engine/proceduralMedia';

interface TemplatesPanelProps {
  onApplyTemplate: (tpl: VideoTemplate) => void;
}

const CATEGORIES: ('All' | 'Trending' | 'Reels' | 'YouTube' | 'Podcast' | 'Editorial')[] = [
  'All',
  'Trending',
  'Reels',
  'YouTube',
  'Podcast',
  'Editorial',
];

export function TemplatesPanel({ onApplyTemplate }: TemplatesPanelProps) {
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('All');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return TRENDING_TEMPLATES.filter((t) => {
      if (category === 'Trending' && !t.trending) return false;
      if (category !== 'All' && category !== 'Trending' && t.category !== category) {
        return false;
      }
      if (
        q &&
        !t.name.toLowerCase().includes(q) &&
        !t.tags.some((tag) => tag.toLowerCase().includes(q)) &&
        !t.aspectRatio.includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [category, query]);

  return (
    <div className="flex flex-col gap-3">
      {/* Search */}
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8a8a93]"
          strokeWidth={1.5}
        />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search templates"
          className="h-8 w-full rounded-md border border-white/[0.08] bg-[#1a1a1d] pl-8 pr-2.5 text-[12px] text-[#ededef] placeholder:text-[#8a8a93] focus:border-[#ef5b3a]/60 focus:outline-none"
        />
      </div>

      {/* Category pills */}
      <div className="flex flex-wrap gap-1">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
              category === cat
                ? 'bg-[#2c2c31] text-[#ededef]'
                : 'text-[#8a8a93] hover:bg-white/[0.04] hover:text-[#ededef]'
            }`}
          >
            {cat === 'Trending' && (
              <Flame className="h-3 w-3 text-[#ef5b3a]" strokeWidth={1.75} />
            )}
            <span>{cat}</span>
          </button>
        ))}
      </div>

      {/* Template cards */}
      <div className="flex flex-col gap-2">
        {filtered.map((tpl) => {
          const thumb = getProceduralThumbnail(tpl.previewVisual);
          return (
            <button
              key={tpl.id}
              type="button"
              onClick={() => onApplyTemplate(tpl)}
              className="group overflow-hidden rounded-lg border border-white/[0.08] bg-[#1a1a1d] text-left transition-colors hover:border-[#ef5b3a]/65"
            >
              <div className="relative h-24 w-full overflow-hidden bg-[#0d0d0e]">
                {thumb && (
                  <img
                    src={thumb}
                    alt={tpl.name}
                    className="h-full w-full object-cover opacity-85 transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-black/15" />

                {/* Top badges */}
                <div className="absolute left-2 right-2 top-2 flex items-center justify-between">
                  <span className="rounded bg-black/70 px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#ededef] tabular-nums">
                    {tpl.aspectRatio}
                  </span>
                  {tpl.trending && (
                    <span className="inline-flex items-center gap-1 rounded bg-[#ef5b3a] px-1.5 py-0.5 text-[10px] font-medium text-[#0d0d0e]">
                      <Flame className="h-2.5 w-2.5" strokeWidth={2.2} />
                      <span>Trending</span>
                    </span>
                  )}
                </div>

                {/* Live style headline overlay */}
                <div className="absolute bottom-2 left-2.5 right-2.5 flex items-end justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-[14px] font-semibold leading-tight text-[#f5f2eb] drop-shadow">
                      {tpl.previewHeadline}
                    </div>
                    <div className="truncate text-[10px] text-[#d4d4d8]">
                      {tpl.previewSub}
                    </div>
                  </div>
                  <span className="shrink-0 rounded bg-[#ededef] px-2 py-0.5 text-[10px] font-medium text-[#0d0d0e] opacity-0 transition-opacity group-hover:opacity-100">
                    Use
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 px-2.5 py-2">
                <div className="min-w-0">
                  <div className="truncate text-[12px] font-medium text-[#ededef]">
                    {tpl.name}
                  </div>
                  <div className="truncate text-[10px] text-[#8a8a93]">
                    {tpl.tags.join(' · ')}
                  </div>
                </div>
                <span className="shrink-0 font-mono text-[10px] text-[#8a8a93] tabular-nums">
                  {tpl.durationLabel}
                </span>
              </div>
            </button>
          );
        })}
        {filtered.length === 0 && (
          <p className="py-6 text-center text-[12px] text-[#8a8a93]">
            No matching templates
          </p>
        )}
      </div>
    </div>
  );
}
