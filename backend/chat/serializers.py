from rest_framework import serializers

from chat.models import Conversation, Message


class MessageSerializer(serializers.ModelSerializer):
    class Meta:
        model = Message
        fields = ["id", "role", "content", "status", "created_at"]
        read_only_fields = ["id", "created_at"]


class ConversationSerializer(serializers.ModelSerializer):
    message_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Conversation
        fields = [
            "id",
            "title",
            "provider",
            "model_name",
            "message_count",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "message_count", "created_at", "updated_at"]


class ConversationDetailSerializer(ConversationSerializer):
    messages = MessageSerializer(many=True, read_only=True)

    class Meta(ConversationSerializer.Meta):
        fields = ConversationSerializer.Meta.fields + ["messages"]


class SendMessageInputSerializer(serializers.Serializer):
    content = serializers.CharField(allow_blank=False, trim_whitespace=True, max_length=32000)
    provider = serializers.CharField(required=False, allow_blank=True, max_length=50)
    model_name = serializers.CharField(required=False, allow_blank=True, max_length=100)
    stream = serializers.BooleanField(required=False, default=True)
