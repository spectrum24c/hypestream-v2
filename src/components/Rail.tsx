import type { Rail as RailModel } from '../api/types';
import MediaCard from './MediaCard';

export default function Rail({ rail }: { rail: RailModel }) {
  if (!rail.items.length) return null;
  return (
    <section className="space-y-4">
      <div className="flex items-baseline gap-4 px-5 sm:px-8">
        <h2 className="font-display text-[23px] leading-none text-paper">{rail.title}</h2>
        <span className="rail-rule" aria-hidden="true" />
        <span className="text-xs tabular-nums text-mist-600">{rail.items.length}</span>
      </div>
      <div className="no-scrollbar flex snap-x gap-3.5 overflow-x-auto px-5 pb-2 sm:px-8">
        {rail.items.map((item) => (
          <div
            key={`${rail.id}-${item.type}-${item.id}`}
            className={
              item.type === 'archive'
                ? 'w-[204px] shrink-0 snap-start sm:w-[232px]'
                : 'w-[148px] shrink-0 snap-start sm:w-[172px]'
            }
          >
            <MediaCard item={item} />
          </div>
        ))}
      </div>
    </section>
  );
}
