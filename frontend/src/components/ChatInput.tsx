import { useEffect, useRef, type KeyboardEvent } from "react";
import { ArrowUp, Square } from "lucide-react";

interface ChatInputProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onStop: () => void;
  isStreaming: boolean;
  disabled?: boolean;
}

export function ChatInput({
  value,
  onChange,
  onSubmit,
  onStop,
  isStreaming,
  disabled = false,
}: ChatInputProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auto-resize up to a max height, then scroll internally.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [value]);

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (!disabled && !isStreaming && value.trim()) onSubmit();
    }
  };

  const canSend = value.trim().length > 0 && !disabled && !isStreaming;

  return (
    <div className="border-t border-line-soft bg-canvas/95 px-3 pb-3 pt-2 sm:px-6 sm:pb-5 sm:pt-3">
      <div className="mx-auto w-full max-w-3xl">
        <div className="flex items-end gap-2 rounded-2xl border border-line bg-surface px-3 py-2 transition-colors focus-within:border-accent/60">
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={1}
            disabled={disabled}
            placeholder="Send a message to VARSHA AI…"
            aria-label="Message VARSHA AI"
            className="scrollbar-slim max-h-[200px] min-h-[28px] flex-1 resize-none bg-transparent py-1.5 text-[15px] leading-relaxed text-ink placeholder:text-ink-faint focus:outline-none disabled:opacity-60"
          />
          {isStreaming ? (
            <button
              type="button"
              onClick={onStop}
              className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-line bg-surface-3 text-ink-muted transition-colors hover:border-accent/50 hover:text-ink focus-visible:outline-2 focus-visible:outline-accent-soft"
              aria-label="Stop generating"
              title="Stop generating"
            >
              <Square size={14} fill="currentColor" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onSubmit}
              disabled={!canSend}
              className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent text-white transition-colors hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-accent-soft disabled:bg-surface-3 disabled:text-ink-faint"
              aria-label="Send message"
              title="Send message"
            >
              <ArrowUp size={17} />
            </button>
          )}
        </div>
        <p className="mt-1.5 hidden px-1 text-[11px] text-ink-faint sm:block">
          Enter to send · Shift + Enter for a new line
        </p>
      </div>
    </div>
  );
}
