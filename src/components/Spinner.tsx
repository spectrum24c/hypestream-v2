export default function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="flex items-center gap-3 px-5 py-10 text-sm text-white/50 sm:px-8">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/20 border-t-hype-500" />
      {label}
    </div>
  );
}
