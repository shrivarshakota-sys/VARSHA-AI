from unittest.mock import patch

from django.test import TestCase, override_settings
from django.urls import reverse

from providers.services import AIProviderError, GeminiProvider


class ProviderApiTests(TestCase):
    @override_settings(GEMINI_API_KEY="test-secret-key-123", GEMINI_DEFAULT_MODEL="gemini-3.5-flash-lite")
    def test_provider_list_returns_gemini_models_without_exposing_key(self):
        response = self.client.get(reverse("provider-list"))
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["default_provider"], "gemini")
        self.assertEqual(payload["default_model"], "gemini-3.5-flash-lite")
        self.assertEqual(len(payload["providers"]), 1)
        gemini = payload["providers"][0]
        self.assertEqual(gemini["id"], "gemini")
        self.assertTrue(gemini["configured"])
        self.assertNotIn("test-secret-key-123", str(payload))

    @override_settings(GEMINI_API_KEY="")
    def test_missing_api_key_raises_clear_error(self):
        provider = GeminiProvider()
        self.assertFalse(provider.is_configured())
        with self.assertRaises(AIProviderError) as ctx:
            provider.generate_chat([{"role": "user", "content": "Hello"}])
        self.assertEqual(ctx.exception.status_code, 503)
        self.assertIn("GEMINI_API_KEY", ctx.exception.message)

    @override_settings(GEMINI_API_KEY="super-secret-gemini-key")
    def test_error_sanitization_redacts_api_key(self):
        provider = GeminiProvider()
        sanitized = provider._sanitize_error("Request failed for key=super-secret-gemini-key")
        self.assertNotIn("super-secret-gemini-key", sanitized)
        self.assertIn("[REDACTED]", sanitized)

    @override_settings(GEMINI_API_KEY="test-key")
    def test_build_payload_maps_assistant_to_model_role(self):
        provider = GeminiProvider()
        payload = provider._build_payload(
            [
                {"role": "user", "content": "Hi"},
                {"role": "assistant", "content": "Hello!"},
                {"role": "user", "content": "How are you?"},
            ]
        )
        roles = [entry["role"] for entry in payload["contents"]]
        self.assertEqual(roles, ["user", "model", "user"])
        self.assertIn("VARSHA AI", payload["systemInstruction"]["parts"][0]["text"])
