import { useEffect, useRef, useState } from "react";
import { AlertCircle, X } from "lucide-react";

import { ChatInput } from "./components/ChatInput";
import { ChatMessageBubble } from "./components/ChatMessageBubble";
import { EmptyState } from "./components/EmptyState";
import { Header } from "./components/Header";
import { LoadingScreen } from "./components/LoadingScreen";
import { Sidebar } from "./components/Sidebar";
import { TypingIndicator } from "./components/TypingIndicator";
import { useChat } from "./hooks/useChat";

export default function App() {
  const chat = useChat();
  const [input, setInput] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const activeProvider =
    chat.providers?.providers.find((p) => p.id === chat.activeConversation?.provider) ??
    chat.providers?.providers[0] ??
    null;

  // Keep the newest message in view as the assistant streams.
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [chat.messages]);

  const submit = () => {
    const text = input.trim();
    if (!text) return;
    setInput("");
    void chat.sendMessage(text, chat.activeConversationId);
  };

  if (chat.isBootstrapping) return <LoadingScreen />;

  const showEmptyState = chat.activeConversationId === null && chat.messages.length === 0;

  return (
    <div className="flex h-full bg-canvas text-ink">
      <Sidebar
        conversations={chat.conversations}
        activeConversationId={chat.activeConversationId}
        isOpen={sidebarOpen}
        isLoading={chat.isLoadingConversations}
        onClose={() => setSidebarOpen(false)}
        onNewChat={() => {
          void chat.createConversation();
          setInput("");
        }}
        onSelect={(id) => void chat.selectConversation(id)}
        onRename={(id, title) => void chat.renameConversation(id, title)}
        onDelete={(id) => void chat.deleteConversation(id)}
      />

      <main className="flex min-w-0 flex-1 flex-col">
        <Header
          conversation={chat.activeConversation}
          provider={activeProvider}
          onOpenSidebar={() => setSidebarOpen(true)}
        />

        {chat.error && (
          <div
            role="alert"
            className="mx-3 mt-3 flex items-start gap-2 rounded-lg border border-red-900/60 bg-red-950/30 px-3 py-2.5 text-sm text-red-200 sm:mx-6"
          >
            <AlertCircle size={15} className="mt-0.5 shrink-0" />
            <span className="flex-1">{chat.error}</span>
            <button
              type="button"
              onClick={chat.dismissError}
              className="shrink-0 text-red-300/70 transition-colors hover:text-red-200"
              aria-label="Dismiss error"
            >
              <X size={15} />
            </button>
          </div>
        )}

        <div ref={scrollRef} className="scrollbar-slim flex-1 overflow-y-auto">
          {chat.isLoadingMessages ? (
            <div className="flex h-full items-center justify-center py-16 text-sm text-ink-faint">
              Loading conversation…
            </div>
          ) : showEmptyState ? (
            <div className="flex h-full items-center justify-center">
              <EmptyState
                onPick={(prompt) => {
                  setInput(prompt);
                  window.setTimeout(() => document.querySelector<HTMLTextAreaElement>("textarea")?.focus(), 0);
                }}
              />
            </div>
          ) : (
            <div className="mx-auto w-full max-w-3xl space-y-5 px-1 py-6 sm:px-2">
              {chat.messages.map((message) => (
                <ChatMessageBubble
                  key={message.id}
                  message={message}
                  isStreaming={message.role === "assistant" && message.status === "streaming"}
                />
              ))}
              {chat.isStreaming && chat.messages[chat.messages.length - 1]?.status !== "streaming" && (
                <TypingIndicator />
              )}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        <ChatInput
          value={input}
          onChange={setInput}
          onSubmit={submit}
          onStop={chat.stopGeneration}
          isStreaming={chat.isStreaming}
        />
      </main>
    </div>
  );
}
