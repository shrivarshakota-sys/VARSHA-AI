import { useEffect, useRef, useState } from "react";
import { Check, MessageSquare, Pencil, Plus, Search, Trash2, X } from "lucide-react";

import type { Conversation } from "../types/chat";
import { formatRelativeTime } from "../utils/formatting";

interface SidebarProps {
  conversations: Conversation[];
  activeConversationId: number | null;
  isOpen: boolean;
  isLoading: boolean;
  onClose: () => void;
  onNewChat: () => void;
  onSelect: (id: number) => void;
  onRename: (id: number, title: string) => void;
  onDelete: (id: number) => void;
}

export function Sidebar({
  conversations,
  activeConversationId,
  isOpen,
  isLoading,
  onClose,
  onNewChat,
  onSelect,
  onRename,
  onDelete,
}: SidebarProps) {
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [pendingDeleteId, setPendingDeleteId] = useState<number | null>(null);
  const editInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editingId !== null) editInputRef.current?.focus();
  }, [editingId]);

  const filtered = conversations.filter((c) =>
    c.title.toLowerCase().includes(query.trim().toLowerCase()),
  );

  const startRename = (conversation: Conversation) => {
    setEditingId(conversation.id);
    setEditingTitle(conversation.title);
    setPendingDeleteId(null);
  };

  const commitRename = () => {
    if (editingId === null) return;
    const title = editingTitle.trim();
    if (title) onRename(editingId, title);
    setEditingId(null);
  };

  const confirmDelete = (id: number) => {
    onDelete(id);
    setPendingDeleteId(null);
  };

  return (
    <>
      <div
        className={`fixed inset-0 z-30 bg-black/60 transition-opacity lg:hidden ${
          isOpen ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[17rem] shrink-0 flex-col border-r border-line bg-surface transition-transform duration-200 lg:static lg:translate-x-0 ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
        aria-label="Conversations"
      >
        <div className="flex h-14 shrink-0 items-center justify-between px-3">
          <div className="flex items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded-lg bg-accent text-[13px] font-bold text-white">
              V
            </span>
            <span className="text-sm font-semibold tracking-tight text-ink">VARSHA AI</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex size-8 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-surface-2 hover:text-ink lg:hidden"
            aria-label="Close conversation list"
          >
            <X size={17} />
          </button>
        </div>

        <div className="px-3 pb-2">
          <button
            type="button"
            onClick={() => {
              onNewChat();
              onClose();
            }}
            className="flex w-full items-center gap-2 rounded-lg border border-line bg-surface-2 px-3 py-2 text-sm text-ink transition-colors hover:border-accent/50 hover:bg-surface-3 focus-visible:outline-2 focus-visible:outline-accent-soft"
          >
            <Plus size={15} />
            New Chat
          </button>
        </div>

        <div className="px-3 pb-2">
          <div className="flex items-center gap-2 rounded-lg border border-line bg-canvas px-2.5 py-1.5 focus-within:border-accent/50">
            <Search size={14} className="shrink-0 text-ink-faint" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search conversations"
              aria-label="Search conversations"
              className="w-full bg-transparent text-sm text-ink placeholder:text-ink-faint focus:outline-none"
            />
          </div>
        </div>

        <nav className="scrollbar-slim flex-1 overflow-y-auto px-2 pb-3">
          {isLoading && conversations.length === 0 ? (
            <p className="px-2 py-4 text-xs text-ink-faint">Loading conversations…</p>
          ) : filtered.length === 0 ? (
            <p className="px-2 py-4 text-xs text-ink-faint">
              {query.trim() ? "No conversations match your search." : "No conversations yet."}
            </p>
          ) : (
            <ul className="space-y-0.5">
              {filtered.map((conversation) => {
                const isActive = conversation.id === activeConversationId;
                const isEditing = editingId === conversation.id;
                const isPendingDelete = pendingDeleteId === conversation.id;

                return (
                  <li key={conversation.id}>
                    {isEditing ? (
                      <div className="flex items-center gap-1 rounded-lg border border-accent/50 bg-canvas px-2 py-1.5">
                        <input
                          ref={editInputRef}
                          value={editingTitle}
                          onChange={(e) => setEditingTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") commitRename();
                            if (e.key === "Escape") setEditingId(null);
                          }}
                          aria-label="Conversation title"
                          className="w-full bg-transparent text-sm text-ink focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={commitRename}
                          className="flex size-6 items-center justify-center rounded text-ink-muted hover:text-ink"
                          aria-label="Save title"
                        >
                          <Check size={14} />
                        </button>
                      </div>
                    ) : (
                      <div
                        className={`group flex items-center gap-1 rounded-lg px-1.5 py-1 transition-colors ${
                          isActive ? "bg-accent-dim/60" : "hover:bg-surface-2"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onSelect(conversation.id);
                            onClose();
                          }}
                          className="flex min-w-0 flex-1 items-center gap-2 py-1 text-left"
                        >
                          <MessageSquare
                            size={14}
                            className={`shrink-0 ${isActive ? "text-accent-soft" : "text-ink-faint"}`}
                          />
                          <span
                            className={`min-w-0 flex-1 truncate text-sm ${
                              isActive ? "text-ink" : "text-ink-muted group-hover:text-ink"
                            }`}
                          >
                            {conversation.title}
                          </span>
                        </button>
                        <span className="hidden shrink-0 text-[10px] text-ink-faint group-hover:hidden">
                          {formatRelativeTime(conversation.updated_at)}
                        </span>
                        <button
                          type="button"
                          onClick={() => startRename(conversation)}
                          className="flex size-6 shrink-0 items-center justify-center rounded text-ink-faint opacity-0 transition-opacity hover:text-ink focus-visible:opacity-100 group-hover:opacity-100"
                          aria-label={`Rename ${conversation.title}`}
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDeleteId(conversation.id)}
                          className="flex size-6 shrink-0 items-center justify-center rounded text-ink-faint opacity-0 transition-opacity hover:text-red-300 focus-visible:opacity-100 group-hover:opacity-100"
                          aria-label={`Delete ${conversation.title}`}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    )}

                    {isPendingDelete && (
                      <div className="mx-1 mt-1 rounded-lg border border-red-900/60 bg-red-950/20 px-2.5 py-2">
                        <p className="text-[11px] text-red-200">
                          Delete this conversation and all of its messages?
                        </p>
                        <div className="mt-2 flex gap-2">
                          <button
                            type="button"
                            onClick={() => confirmDelete(conversation.id)}
                            className="rounded-md bg-red-600 px-2 py-1 text-[11px] font-medium text-white transition-colors hover:bg-red-500"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDeleteId(null)}
                            className="rounded-md px-2 py-1 text-[11px] text-ink-muted transition-colors hover:text-ink"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </nav>

        <div className="border-t border-line-soft px-4 py-3">
          <p className="text-[11px] leading-relaxed text-ink-faint">
            VARSHA AI · Gemini
            <br />
            Conversations are private to this browser session.
          </p>
        </div>
      </aside>
    </>
  );
}
