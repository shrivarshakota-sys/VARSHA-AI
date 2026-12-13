import { useCallback, useEffect, useRef, useState } from "react";

import { api, streamMessage } from "../api/client";
import { ApiError, type Conversation, type Message, type ProvidersResponse } from "../types/chat";

interface ChatState {
  conversations: Conversation[];
  messages: Message[];
  activeConversationId: number | null;
  providers: ProvidersResponse | null;
  isBootstrapping: boolean;
  isLoadingConversations: boolean;
  isLoadingMessages: boolean;
  isSending: boolean;
  isStreaming: boolean;
  error: string | null;
}

export function useChat() {
  const [state, setState] = useState<ChatState>({
    conversations: [],
    messages: [],
    activeConversationId: null,
    providers: null,
    isBootstrapping: true,
    isLoadingConversations: false,
    isLoadingMessages: false,
    isSending: false,
    isStreaming: false,
    error: null,
  });

  const abortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
    };
  }, []);

  const patch = useCallback((next: Partial<ChatState>) => {
    if (!mountedRef.current) return;
    setState((prev) => ({ ...prev, ...next }));
  }, []);

  const loadConversations = useCallback(async () => {
    patch({ isLoadingConversations: true, error: null });
    try {
      const conversations = await api.listConversations();
      patch({ conversations, isLoadingConversations: false });
      return conversations;
    } catch (error) {
      patch({
        isLoadingConversations: false,
        error: error instanceof ApiError ? error.message : "Could not load conversations.",
      });
      return [];
    }
  }, [patch]);

  const bootstrap = useCallback(async () => {
    patch({ isBootstrapping: true, error: null });
    try {
      const [conversations, providers] = await Promise.all([api.listConversations(), api.providers()]);
      patch({ conversations, providers, isBootstrapping: false });
    } catch (error) {
      patch({
        isBootstrapping: false,
        error:
          error instanceof ApiError
            ? error.message
            : "Could not reach the VARSHA AI server. Make sure Django is running on port 8000.",
      });
    }
  }, [patch]);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  const selectConversation = useCallback(
    async (id: number) => {
      abortRef.current?.abort();
      patch({ activeConversationId: id, isLoadingMessages: true, error: null });
      try {
        const detail = await api.getConversation(id);
        patch({ messages: detail.messages, isLoadingMessages: false });
      } catch (error) {
        patch({
          messages: [],
          isLoadingMessages: false,
          error: error instanceof ApiError ? error.message : "Could not open that conversation.",
        });
      }
    },
    [patch],
  );

  const createConversation = useCallback(async () => {
    patch({ error: null });
    try {
      const detail = await api.createConversation("New Chat");
      setState((prev) => ({
        ...prev,
        conversations: [detail, ...prev.conversations],
        activeConversationId: detail.id,
        messages: detail.messages ?? [],
        isLoadingMessages: false,
      }));
      return detail.id as number;
    } catch (error) {
      patch({ error: error instanceof ApiError ? error.message : "Could not start a new chat." });
      return null;
    }
  }, [patch]);

  const renameConversation = useCallback(
    async (id: number, title: string) => {
      const trimmed = title.trim();
      if (!trimmed) return;
      const previous = state.conversations;
      patch({
        conversations: previous.map((c) => (c.id === id ? { ...c, title: trimmed } : c)),
      });
      try {
        const detail = await api.renameConversation(id, trimmed);
        patch({
          conversations: previous.map((c) =>
            c.id === id
              ? {
                  id: detail.id,
                  title: detail.title,
                  provider: detail.provider,
                  model_name: detail.model_name,
                  message_count: detail.message_count,
                  created_at: detail.created_at,
                  updated_at: detail.updated_at,
                }
              : c,
          ),
        });
      } catch (error) {
        patch({
          conversations: previous,
          error: error instanceof ApiError ? error.message : "Could not rename that conversation.",
        });
      }
    },
    [patch, state.conversations],
  );

  const deleteConversation = useCallback(
    async (id: number) => {
      const previous = state.conversations;
      patch({ conversations: previous.filter((c) => c.id !== id) });
      try {
        await api.deleteConversation(id);
        if (state.activeConversationId === id) {
          patch({ activeConversationId: null, messages: [] });
        }
      } catch (error) {
        patch({
          conversations: previous,
          error: error instanceof ApiError ? error.message : "Could not delete that conversation.",
        });
      }
    },
    [patch, state.activeConversationId, state.conversations],
  );

  const stopGeneration = useCallback(() => {
    // The backend has no cancel endpoint; aborting the request closes the SSE
    // stream, and Django's GeneratorExit handler persists the partial reply as "stopped".
    abortRef.current?.abort();
    abortRef.current = null;
    patch({ isStreaming: false, isSending: false });
    void loadConversations();
  }, [loadConversations, patch]);

  const sendMessage = useCallback(
    async (content: string, conversationId: number | null) => {
      const text = content.trim();
      if (!text || state.isSending || state.isStreaming) return;

      let targetId = conversationId;
      if (targetId === null) {
        targetId = await createConversation();
        if (targetId === null) return;
      }

      const controller = new AbortController();
      abortRef.current = controller;

      const tempUserId = -Date.now();
      const tempAssistantId = tempUserId - 1;
      const userMessage: Message = {
        id: tempUserId,
        role: "user",
        content: text,
        status: "completed",
        created_at: new Date().toISOString(),
      };
      const assistantMessage: Message = {
        id: tempAssistantId,
        role: "assistant",
        content: "",
        status: "streaming",
        created_at: new Date().toISOString(),
      };

      setState((prev) => ({
        ...prev,
        messages: [...prev.messages, userMessage, assistantMessage],
        isSending: true,
        isStreaming: true,
        error: null,
      }));

      const appendToAssistant = (chunk: string) => {
        setState((prev) => ({
          ...prev,
          messages: prev.messages.map((m) =>
            m.id === tempAssistantId ? { ...m, content: m.content + chunk } : m,
          ),
        }));
      };

      try {
        await streamMessage(
          targetId,
          { content: text },
          (event) => {
            if (event.type === "meta") {
              setState((prev) => ({
                ...prev,
                messages: prev.messages.map((m) =>
                  m.id === tempUserId ? event.user_message : m,
                ),
              }));
            } else if (event.type === "delta") {
              appendToAssistant(event.text);
            } else if (event.type === "done") {
              setState((prev) => ({
                ...prev,
                messages: prev.messages.map((m) =>
                  m.id === tempAssistantId
                    ? { ...event.assistant_message, id: event.assistant_message.id }
                    : m,
                ),
                conversations: prev.conversations.map((c) =>
                  c.id === event.conversation.id ? { ...c, ...event.conversation } : c,
                ),
              }));
            } else if (event.type === "error") {
              setState((prev) => ({
                ...prev,
                messages: prev.messages.map((m) =>
                  m.id === tempAssistantId
                    ? { ...event.assistant_message, content: event.assistant_message.content || event.error }
                    : m,
                ),
                error: event.error,
              }));
            }
          },
          controller.signal,
        );
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          setState((prev) => ({
            ...prev,
            messages: prev.messages.map((m) =>
              m.id === tempAssistantId ? { ...m, status: "stopped" } : m,
            ),
          }));
        } else {
          const message = error instanceof ApiError ? error.message : "The request failed unexpectedly.";
          setState((prev) => ({
            ...prev,
            messages: prev.messages.map((m) =>
              m.id === tempAssistantId ? { ...m, status: "error", content: m.content || message } : m,
            ),
            error: message,
          }));
        }
      } finally {
        abortRef.current = null;
        setState((prev) => ({ ...prev, isSending: false, isStreaming: false }));
        void loadConversations();
      }
    },
    [createConversation, loadConversations, state.isSending, state.isStreaming],
  );

  const activeConversation =
    state.conversations.find((c) => c.id === state.activeConversationId) ?? null;

  return {
    ...state,
    activeConversation,
    loadConversations,
    selectConversation,
    createConversation,
    renameConversation,
    deleteConversation,
    sendMessage,
    stopGeneration,
    dismissError: () => patch({ error: null }),
  };
}
