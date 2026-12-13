from __future__ import annotations

import json
from django.conf import settings
from django.db.models import Count, Q
from django.http import StreamingHttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from chat.models import Conversation, Message
from chat.serializers import (
    ConversationDetailSerializer,
    ConversationSerializer,
    MessageSerializer,
    SendMessageInputSerializer,
)
from providers.services import AIProviderError, ProviderRegistry


def get_session_key(request) -> str:
    if not request.session.session_key:
        request.session.create()
    return request.session.session_key


def derive_conversation_title(prompt: str) -> str:
    cleaned = " ".join(prompt.strip().split())
    if not cleaned:
        return "New Chat"
    return cleaned[:60] + ("..." if len(cleaned) > 60 else "")


def format_sse_event(event_type: str, data: dict) -> str:
    return f"event: {event_type}\ndata: {json.dumps(data)}\n\n"


class ConversationListCreateView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        session_key = get_session_key(request)
        queryset = (
            Conversation.objects.filter(session_key=session_key)
            .annotate(message_count=Count("messages"))
            .order_by("-updated_at", "-id")
        )
        search_query = (request.query_params.get("q") or "").strip()
        if search_query:
            queryset = queryset.filter(
                Q(title__icontains=search_query) | Q(messages__content__icontains=search_query)
            ).distinct()
        return Response(ConversationSerializer(queryset, many=True).data)

    def post(self, request):
        session_key = get_session_key(request)
        default_model = getattr(settings, "GEMINI_DEFAULT_MODEL", "gemini-3.5-flash-lite")
        data = {
            "title": (request.data.get("title") or "New Chat").strip() or "New Chat",
            "provider": (request.data.get("provider") or "gemini").strip().lower(),
            "model_name": (request.data.get("model_name") or default_model).strip(),
        }
        serializer = ConversationSerializer(data=data)
        serializer.is_valid(raise_exception=True)
        conversation = serializer.save(session_key=session_key)
        return Response(ConversationDetailSerializer(conversation).data, status=status.HTTP_201_CREATED)


class ConversationDetailView(APIView):
    permission_classes = [AllowAny]

    def _get_conversation(self, request, conversation_id: int) -> Conversation:
        return get_object_or_404(Conversation, id=conversation_id, session_key=get_session_key(request))

    def get(self, request, conversation_id: int):
        return Response(ConversationDetailSerializer(self._get_conversation(request, conversation_id)).data)

    def patch(self, request, conversation_id: int):
        conversation = self._get_conversation(request, conversation_id)
        serializer = ConversationSerializer(conversation, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(ConversationDetailSerializer(conversation).data)

    def delete(self, request, conversation_id: int):
        self._get_conversation(request, conversation_id).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class ConversationMessageView(APIView):
    permission_classes = [AllowAny]

    def post(self, request, conversation_id: int):
        session_key = get_session_key(request)
        conversation = get_object_or_404(Conversation, id=conversation_id, session_key=session_key)

        input_serializer = SendMessageInputSerializer(data=request.data)
        input_serializer.is_valid(raise_exception=True)
        validated = input_serializer.validated_data

        user_content: str = validated["content"]
        provider_id: str = (validated.get("provider") or conversation.provider or "gemini").strip().lower()
        model_name: str = (validated.get("model_name") or conversation.model_name or "gemini-3.5-flash-lite").strip()
        use_stream: bool = validated.get("stream", True)

        if conversation.provider != provider_id or conversation.model_name != model_name:
            conversation.provider = provider_id
            conversation.model_name = model_name

        if not conversation.messages.exists() and conversation.title == "New Chat":
            conversation.title = derive_conversation_title(user_content)

        conversation.updated_at = timezone.now()
        conversation.save(update_fields=["title", "provider", "model_name", "updated_at"])

        user_message = Message.objects.create(
            conversation=conversation,
            role=Message.Role.USER,
            content=user_content,
            status=Message.Status.COMPLETED,
        )
        history = [{"role": m.role, "content": m.content} for m in conversation.messages.order_by("created_at", "id")]

        try:
            provider = ProviderRegistry.get(provider_id)
        except AIProviderError as exc:
            error_msg = Message.objects.create(
                conversation=conversation, role=Message.Role.ASSISTANT, content=exc.message, status=Message.Status.ERROR
            )
            return Response(
                {"error": exc.message, "user_message": MessageSerializer(user_message).data, "assistant_message": MessageSerializer(error_msg).data},
                status=exc.status_code,
            )

        if not use_stream:
            try:
                reply_text = provider.generate_chat(messages=history, model=model_name)
                assistant_message = Message.objects.create(
                    conversation=conversation, role=Message.Role.ASSISTANT, content=reply_text, status=Message.Status.COMPLETED
                )
                conversation.updated_at = timezone.now()
                conversation.save(update_fields=["updated_at"])
                return Response(
                    {"conversation": ConversationSerializer(conversation).data, "user_message": MessageSerializer(user_message).data, "assistant_message": MessageSerializer(assistant_message).data},
                    status=status.HTTP_201_CREATED,
                )
            except AIProviderError as exc:
                error_message = Message.objects.create(
                    conversation=conversation, role=Message.Role.ASSISTANT, content=exc.message, status=Message.Status.ERROR
                )
                return Response(
                    {"error": exc.message, "user_message": MessageSerializer(user_message).data, "assistant_message": MessageSerializer(error_message).data},
                    status=exc.status_code,
                )

        assistant_message = Message.objects.create(
            conversation=conversation, role=Message.Role.ASSISTANT, content="", status=Message.Status.STREAMING
        )

        def event_stream():
            chunks: list[str] = []
            yield format_sse_event(
                "meta",
                {"conversation": ConversationSerializer(conversation).data, "user_message": MessageSerializer(user_message).data, "assistant_message_id": assistant_message.id},
            )
            try:
                for delta in provider.stream_chat(messages=history, model=model_name):
                    chunks.append(delta)
                    yield format_sse_event("delta", {"text": delta})
                full_content = "".join(chunks).strip()
                if not full_content:
                    raise AIProviderError("Google Gemini returned an empty stream.")
                assistant_message.content = full_content
                assistant_message.status = Message.Status.COMPLETED
                assistant_message.save(update_fields=["content", "status"])
                conversation.updated_at = timezone.now()
                conversation.save(update_fields=["updated_at"])
                yield format_sse_event(
                    "done",
                    {"conversation": ConversationSerializer(conversation).data, "assistant_message": MessageSerializer(assistant_message).data},
                )
            except AIProviderError as exc:
                partial = "".join(chunks).strip()
                assistant_message.content = partial or exc.message
                assistant_message.status = Message.Status.ERROR
                assistant_message.save(update_fields=["content", "status"])
                yield format_sse_event(
                    "error", {"error": exc.message, "assistant_message": MessageSerializer(assistant_message).data}
                )
            except GeneratorExit:
                assistant_message.content = "".join(chunks).strip()
                assistant_message.status = Message.Status.STOPPED
                assistant_message.save(update_fields=["content", "status"])
                raise

        response = StreamingHttpResponse(event_stream(), content_type="text/event-stream")
        response["Cache-Control"] = "no-cache"
        response["X-Accel-Buffering"] = "no"
        return response

