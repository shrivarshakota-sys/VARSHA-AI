// Types mirror the Django REST Framework serializers in backend/chat/serializers.py
// and backend/providers/views.py.

export type MessageRole = "user" | "assistant" | "system";
export type MessageStatus = "streaming" | "completed" | "stopped" | "error";

export interface Message {
  id: number;
  role: MessageRole;
  content: string;
  status: MessageStatus;
  created_at: string;
}

export interface Conversation {
  id: number;
  title: string;
  provider: string;
  model_name: string;
  message_count: number;
  created_at: string;
  updated_at: string;
}

export interface ConversationDetail extends Conversation {
  messages: Message[];
}

export interface ProviderModel {
  id: string;
  name: string;
  description: string;
}

export interface Provider {
  id: string;
  name: string;
  configured: boolean;
  models: ProviderModel[];
}

export interface ProvidersResponse {
  default_provider: string;
  default_model: string;
  providers: Provider[];
}

export interface HealthResponse {
  status: "ok" | "degraded";
  service: string;
  app_name: string;
  database: { connected: boolean; engine: string };
  timestamp: string;
}

export interface SendMessagePayload {
  content: string;
  provider?: string;
  model_name?: string;
  stream?: boolean;
}

/** Server-Sent Events emitted by backend/chat/views.py. */
export type StreamEvent =
  | {
      type: "meta";
      conversation: Conversation;
      user_message: Message;
      assistant_message_id: number;
    }
  | { type: "delta"; text: string }
  | { type: "done"; conversation: Conversation; assistant_message: Message }
  | { type: "error"; error: string; assistant_message: Message };

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}
