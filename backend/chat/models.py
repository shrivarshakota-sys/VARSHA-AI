from django.db import models
from django.db.models import Q


class Conversation(models.Model):
    session_key = models.CharField(max_length=64, db_index=True)
    title = models.CharField(max_length=200, default="New Chat")
    provider = models.CharField(max_length=50, default="gemini")
    model_name = models.CharField(max_length=100, default="gemini-3.5-flash-lite")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at", "-id"]
        indexes = [
            models.Index(fields=["session_key", "-updated_at"], name="chat_conv_sess_updated_idx"),
        ]

    def __str__(self) -> str:
        return f"{self.title} ({self.model_name})"


class Message(models.Model):
    class Role(models.TextChoices):
        USER = "user", "User"
        ASSISTANT = "assistant", "Assistant"
        SYSTEM = "system", "System"

    class Status(models.TextChoices):
        STREAMING = "streaming", "Streaming"
        COMPLETED = "completed", "Completed"
        STOPPED = "stopped", "Stopped"
        ERROR = "error", "Error"

    conversation = models.ForeignKey(
        Conversation,
        on_delete=models.CASCADE,
        related_name="messages",
    )
    role = models.CharField(max_length=20, choices=Role.choices, default=Role.USER)
    content = models.TextField()
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.COMPLETED)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at", "id"]
        indexes = [
            models.Index(fields=["conversation", "created_at"], name="chat_msg_conv_created_idx"),
        ]
        constraints = [
            models.CheckConstraint(
                condition=Q(role__in=["user", "assistant", "system"]),
                name="chat_message_valid_role",
            ),
            models.CheckConstraint(
                condition=Q(status__in=["streaming", "completed", "stopped", "error"]),
                name="chat_message_valid_status",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.role}: {self.content[:40]}"
