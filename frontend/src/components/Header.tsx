import { Menu, Sparkles } from "lucide-react";

import type { Conversation, Provider } from "../types/chat";

interface HeaderProps {
  conversation: Conversation | null;
  provider: Provider | null;
  onOpenSidebar: () => void;
}

export function Header({ conversation, provider, onOpenSidebar }: HeaderProps) {
  const model = provider?.models.find((m) => m.id === conversation?.model_name);

  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line-soft px-3 sm:px-5">
      <button
        type="button"
        onClick={onOpenSidebar}
        className="flex size-8 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-surface-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-accent-soft lg:hidden"
        aria-label="Open conversation list"
      >
        <Menu size={18} />
      </button>

      <div className="min-w-0 flex-1">
        <h2 className="truncate text-sm font-medium text-ink">
          {conversation?.title ?? "New Chat"}
        </h2>
      </div>

      <div className="flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-[11px] text-ink-muted">
        <Sparkles size={12} className="text-accent-soft" />
        <span className="hidden sm:inline">{model?.name ?? conversation?.model_name ?? "Gemini"}</span>
        <span className="sm:hidden">{provider?.name ?? "Gemini"}</span>
      </div>
    </header>
  );
}
