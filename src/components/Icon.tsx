type Name = 'play' | 'check' | 'plus' | 'close' | 'arrow-left' | 'arrow-right' | 'chevron-down';

const PATHS: Record<Name, string> = {
  play: 'M8 5.2v13.6L19 12z',
  check: 'M4.5 12.5l4.6 4.6L19.5 6.7',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
  'arrow-left': 'M19 12H5m6-7l-7 7 7 7',
  'arrow-right': 'M5 12h14m-6-7l7 7-7 7',
  'chevron-down': 'M6 9l6 6 6-6'
};

/** One stroked icon family for the whole app, so no glyph stand-ins leak into chrome. */
export default function Icon({ name, className = 'h-4 w-4' }: { name: Name; className?: string }) {
  const filled = name === 'play';
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={className}
      fill={filled ? 'currentColor' : 'none'}
      stroke={filled ? 'none' : 'currentColor'}
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
