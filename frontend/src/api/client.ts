import {
  ApiError,
  type Conversation,
  type ConversationDetail,
  type HealthResponse,
  type Message,
  type ProvidersResponse,
  type SendMessagePayload,
  type StreamEvent,
} from "../types/chat";

// Empty base URL means "same origin", which the Vite dev proxy forwards to Django.
const BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");

export const API_PATHS = {
  health: "/api/health/",
  providers: "/api/providers/",
  conversations: "/api/chat/conversations/",
} as const;

export function conversationUrl(id: number): string {
  return `${API_PATHS.conversations}${id}/`;
}

export function messagesUrl(id: number): string {
  return `${API_PATHS.conversations}${id}/messages/`;
}

async function parseError(response: Response): Promise<ApiError> {
  let detail = `Request failed with status ${response.status}.`;
  try {
    const body = await response.json();
    if (typeof body?.error === "string" && body.error.trim()) {
      detail = body.error;
    } else if (typeof body?.detail === "string" && body.detail.trim()) {
      detail = body.detail;
    } else if (Array.isArray(body) && body.length > 0) {
      // DRF field validation errors: { field: [messages] }
      const first = body[0];
      detail = Object.values(first ?? {})
        .flat()
        .filter((item): item is string => typeof item === "string")
        .join(" ") || detail;
    }
  } catch {
    // Non-JSON error body; keep the generic message.
  }
  return new ApiError(detail, response.status);
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      // Django scopes conversations to the browser session cookie.
      credentials: "include",
      headers: { "Content-Type": "application/json", ...(init.headers ?? {}) },
      ...init,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiError("Unable to reach the VARSHA AI server. Check that Django is running.", 0);
  }

  if (!response.ok) throw await parseError(response);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export const api = {
  health: (signal?: AbortSignal) => request<HealthResponse>(API_PATHS.health, { method: "GET", signal }),

  providers: (signal?: AbortSignal) => request<ProvidersResponse>(API_PATHS.providers, { method: "GET", signal }),

  listConversations: (query = "", signal?: AbortSignal) =>
    request<Conversation[]>(`${API_PATHS.conversations}${query ? `?q=${encodeURIComponent(query)}` : ""}`, {
      method: "GET",
      signal,
    }),

  createConversation: (title = "New Chat", modelName?: string) =>
    request<ConversationDetail>(API_PATHS.conversations, {
      method: "POST",
      body: JSON.stringify({ title, ...(modelName ? { model_name: modelName } : {}) }),
    }),

  getConversation: (id: number, signal?: AbortSignal) =>
    request<ConversationDetail>(conversationUrl(id), { method: "GET", signal }),

  renameConversation: (id: number, title: string) =>
    request<ConversationDetail>(conversationUrl(id), {
      method: "PATCH",
      body: JSON.stringify({ title }),
    }),

  deleteConversation: (id: number) => request<void>(conversationUrl(id), { method: "DELETE" }),

  sendMessage: (id: number, payload: SendMessagePayload) =>
    request<{ conversation: Conversation; user_message: Message; assistant_message: Message }>(
      messagesUrl(id),
      { method: "POST", body: JSON.stringify(payload) },
    ),
};

/**
 * Streams an assistant reply over SSE.
 *
 * The backend emits `event: <type>` + `data: <json>` blocks. Chunks can split a
 * block across reads, so the buffer is only parsed on a blank-line boundary.
 */
export async function streamMessage(
  id: number,
  payload: SendMessagePayload,
  onEvent: (event: StreamEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${messagesUrl(id)}`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, stream: true }),
      signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiError("Unable to reach the VARSHA AI server. Check that Django is running.", 0);
  }

  if (!response.ok) throw await parseError(response);
  if (!response.body) throw new ApiError("Streaming is not supported by this browser.", 0);

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let boundary = buffer.indexOf("\n\n");
      while (boundary !== -1) {
        const rawBlock = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        const event = parseSseBlock(rawBlock);
        if (event) onEvent(event);
        boundary = buffer.indexOf("\n\n");
      }
    }

    const tail = parseSseBlock(buffer);
    if (tail) onEvent(tail);
  } finally {
    reader.releaseLock();
  }
}

function parseSseBlock(block: string): StreamEvent | null {
  let eventName = "";
  const dataLines: string[] = [];

  for (const rawLine of block.split("\n")) {
    const line = rawLine.replace(/\r$/, "");
    if (!line || line.startsWith(":")) continue;
    if (line.startsWith("event:")) {
      eventName = line.slice(6).trim();
    } else if (line.startsWith("data:")) {
      dataLines.push(line.slice(5).trim());
    }
  }

  if (!eventName || dataLines.length === 0) return null;

  let payload: unknown;
  try {
    payload = JSON.parse(dataLines.join("\n"));
  } catch {
    return null;
  }

  const data = payload as Record<string, unknown>;
  switch (eventName) {
    case "meta":
      return {
        type: "meta",
        conversation: data.conversation as Conversation,
        user_message: data.user_message as Message,
        assistant_message_id: data.assistant_message_id as number,
      };
    case "delta":
      return { type: "delta", text: String(data.text ?? "") };
    case "done":
      return {
        type: "done",
        conversation: data.conversation as Conversation,
        assistant_message: data.assistant_message as Message,
      };
    case "error":
      return {
        type: "error",
        error: String(data.error ?? "The assistant could not complete the response."),
        assistant_message: data.assistant_message as Message,
      };
    default:
      return null;
  }
}
