from unittest.mock import patch

from django.test import Client, TestCase
from django.urls import reverse

from chat.models import Conversation, Message
from providers.services import AIProviderError, GeminiProvider


class ChatApiTests(TestCase):
    def test_conversation_crud_search_and_session_isolation(self):
        client_a = Client()
        client_b = Client()

        create_resp = client_a.post(
            reverse("conversation-list-create"),
            data={"title": "Python Final Project", "model_name": "gemini-3.5-flash-lite"},
            content_type="application/json",
        )
        self.assertEqual(create_resp.status_code, 201)
        conv_id = create_resp.json()["id"]

        # Client A can list and search its conversation
        list_a = client_a.get(reverse("conversation-list-create"))
        self.assertEqual(len(list_a.json()), 1)
        search_a = client_a.get(reverse("conversation-list-create"), {"q": "Final Project"})
        self.assertEqual(len(search_a.json()), 1)

        # Client B cannot see, access, rename, or delete Client A's conversation
        list_b = client_b.get(reverse("conversation-list-create"))
        self.assertEqual(len(list_b.json()), 0)
        detail_b = client_b.get(reverse("conversation-detail", args=[conv_id]))
        self.assertEqual(detail_b.status_code, 404)
        patch_b = client_b.patch(
            reverse("conversation-detail", args=[conv_id]),
            data={"title": "Hacked"},
            content_type="application/json",
        )
        self.assertEqual(patch_b.status_code, 404)
        delete_b = client_b.delete(reverse("conversation-detail", args=[conv_id]))
        self.assertEqual(delete_b.status_code, 404)

        # Client A can rename and delete its own conversation
        patch_a = client_a.patch(
            reverse("conversation-detail", args=[conv_id]),
            data={"title": "VARSHA AI Demo Chat"},
            content_type="application/json",
        )
        self.assertEqual(patch_a.status_code, 200)
        self.assertEqual(patch_a.json()["title"], "VARSHA AI Demo Chat")

        delete_a = client_a.delete(reverse("conversation-detail", args=[conv_id]))
        self.assertEqual(delete_a.status_code, 204)
        self.assertEqual(Conversation.objects.count(), 0)

    @patch.object(GeminiProvider, "generate_chat", return_value="Hello! I am VARSHA AI.")
    def test_non_streaming_message_generation_and_auto_title(self, mock_generate):
        create_resp = self.client.post(
            reverse("conversation-list-create"),
            data={},
            content_type="application/json",
        )
        conv_id = create_resp.json()["id"]

        msg_resp = self.client.post(
            reverse("conversation-messages", args=[conv_id]),
            data={"content": "Explain neural networks simply", "stream": False},
            content_type="application/json",
        )
        self.assertEqual(msg_resp.status_code, 201)
        body = msg_resp.json()
        self.assertEqual(body["conversation"]["title"], "Explain neural networks simply")
        self.assertEqual(body["assistant_message"]["content"], "Hello! I am VARSHA AI.")
        self.assertEqual(body["assistant_message"]["status"], "completed")
        mock_generate.assert_called_once()

    @patch.object(GeminiProvider, "stream_chat", side_effect=lambda **kwargs: iter(["Hello ", "from ", "VARSHA AI!"]))
    def test_sse_streaming_message_generation(self, mock_stream):
        create_resp = self.client.post(
            reverse("conversation-list-create"),
            data={},
            content_type="application/json",
        )
        conv_id = create_resp.json()["id"]

        resp = self.client.post(
            reverse("conversation-messages", args=[conv_id]),
            data={"content": "Say hi", "stream": True},
            content_type="application/json",
        )
        self.assertEqual(resp.status_code, 200)
        self.assertIn("text/event-stream", resp["Content-Type"])
        stream_body = b"".join(resp.streaming_content).decode("utf-8")
        self.assertIn("event: meta", stream_body)
        self.assertIn("event: delta", stream_body)
        self.assertIn("event: done", stream_body)
        self.assertIn("VARSHA AI!", stream_body)

        saved = Message.objects.filter(conversation_id=conv_id, role="assistant").first()
        self.assertIsNotNone(saved)
        self.assertEqual(saved.content, "Hello from VARSHA AI!")
        self.assertEqual(saved.status, "completed")
        mock_stream.assert_called_once()

    @patch.object(GeminiProvider, "generate_chat", side_effect=AIProviderError("Upstream quota exceeded", status_code=429))
    def test_provider_failure_records_error_message(self, mock_generate):
        create_resp = self.client.post(
            reverse("conversation-list-create"),
            data={},
            content_type="application/json",
        )
        conv_id = create_resp.json()["id"]

        msg_resp = self.client.post(
            reverse("conversation-messages", args=[conv_id]),
            data={"content": "Trigger error", "stream": False},
            content_type="application/json",
        )
        self.assertEqual(msg_resp.status_code, 429)
        self.assertEqual(msg_resp.json()["error"], "Upstream quota exceeded")
        saved = Message.objects.filter(conversation_id=conv_id, role="assistant").first()
        self.assertEqual(saved.status, "error")
        mock_generate.assert_called_once()
