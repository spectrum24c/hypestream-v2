import type { Rail as RailModel } from '../api/types';
import MediaCard from './MediaCard';

export default function Rail({ rail }: { rail: RailModel }) {
  if (!rail.items.length) return null;
  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between px-5 sm:px-8">
        <h2 className="text-lg font-semibold tracking-tight text-white/90">{rail.title}</h2>
        <span className="text-[11px] uppercase tracking-widest text-white/30">{rail.items.length} titles</span>
      </div>
      <div className="no-scrollbar flex snap-x gap-3 overflow-x-auto px-5 pb-2 sm:px-8">
        {rail.items.map((item) => (
          <div key={`${rail.id}-${item.type}-${item.id}`} className="w-[150px] shrink-0 snap-start sm:w-[176px]">
            <MediaCard item={item} />
          </div>
        ))}
      </div>
    </section>
  );
}
