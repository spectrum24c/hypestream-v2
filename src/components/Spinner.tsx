export default function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="flex items-center gap-3 px-5 py-10 text-sm text-mist-500 sm:px-8" role="status">
      <span className="flex items-center gap-1" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="h-1.5 w-1.5 animate-pulse rounded-full bg-lamp-500"
            style={{ animationDelay: `${i * 180}ms`, animationDuration: '1100ms' }}
          />
        ))}
      </span>
      {label}
    </div>
  );
}
