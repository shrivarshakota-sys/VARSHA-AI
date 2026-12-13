export function TypingIndicator() {
  return (
    <div className="flex items-center gap-1.5 px-1 sm:px-2" role="status" aria-label="Assistant is responding">
      {[0, 1, 2].map((index) => (
        <span
          key={index}
          className="size-1.5 animate-bounce rounded-full bg-ink-faint"
          style={{ animationDelay: `${index * 120}ms` }}
        />
      ))}
    </div>
  );
}
