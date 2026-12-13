export function LoadingScreen() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 bg-canvas">
      <div className="size-8 animate-spin rounded-full border-2 border-line border-t-accent" />
      <p className="text-sm text-ink-faint">Connecting to VARSHA AI…</p>
    </div>
  );
}
