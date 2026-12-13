import { useState } from "react";
import { AlertTriangle, Check, Copy, Square } from "lucide-react";

import { MarkdownRenderer } from "./MarkdownRenderer";
import type { Message } from "../types/chat";

interface ChatMessageBubbleProps {
  message: Message;
  isStreaming?: boolean;
}

export function ChatMessageBubble({ message, isStreaming = false }: ChatMessageBubbleProps) {
  const [copied, setCopied] = useState(false);
  const isUser = message.role === "user";
  const isError = message.status === "error";
  const isStopped = message.status === "stopped";

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard permission denied — nothing to do.
    }
  };

  if (isUser) {
    return (
      <div className="flex justify-end px-1 sm:px-2">
        <div className="max-w-[85%] sm:max-w-[75%]">
          <div className="rounded-2xl rounded-br-md border border-accent-dim bg-accent-dim/50 px-4 py-2.5 text-[15px] leading-relaxed whitespace-pre-wrap text-ink">
            {message.content}
          </div>
          <div className="mt-1 flex justify-end">
            <button
              type="button"
              onClick={copy}
              className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-ink-faint transition-colors hover:text-ink-muted"
              aria-label={copied ? "Message copied" : "Copy message"}
            >
              {copied ? <Check size={12} /> : <Copy size={12} />}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex gap-3 px-1 sm:px-2">
      <div className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg border border-line bg-surface-2 text-[11px] font-semibold text-accent-soft">
        V
      </div>
      <div className="min-w-0 flex-1">
        {isError ? (
          <div className="flex items-start gap-2 rounded-lg border border-red-900/60 bg-red-950/30 px-3 py-2.5 text-sm text-red-200">
            <AlertTriangle size={15} className="mt-0.5 shrink-0" />
            <span className="whitespace-pre-wrap">{message.content}</span>
          </div>
        ) : (
          <MarkdownRenderer content={message.content} />
        )}

        {isStreaming && (
          <span className="mt-1 inline-block h-4 w-[2px] animate-pulse bg-accent-soft align-text-bottom" />
        )}

        {isStopped && (
          <span className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-2 px-2 py-0.5 text-[11px] text-ink-faint">
            <Square size={9} fill="currentColor" />
            Generation stopped
          </span>
        )}

        {!isStreaming && message.content.length > 0 && (
          <div className="mt-1.5">
            <button
              type="button"
              onClick={copy}
              className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-ink-faint transition-colors hover:text-ink-muted"
              aria-label={copied ? "Message copied" : "Copy message"}
            >
              {copied ? <Check size={12} /> : <Copy size={12} />}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
