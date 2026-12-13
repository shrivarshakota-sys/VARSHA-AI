from __future__ import annotations

import json
import ssl
import urllib.error
import urllib.parse
import urllib.request
from abc import ABC, abstractmethod
from collections.abc import Iterator
from dataclasses import dataclass

from django.conf import settings


class AIProviderError(Exception):
    def __init__(self, message: str, status_code: int = 502):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


@dataclass(frozen=True)
class ModelInfo:
    id: str
    name: str
    description: str


class BaseAIProvider(ABC):
    provider_id: str = ""
    display_name: str = ""

    @abstractmethod
    def is_configured(self) -> bool:
        raise NotImplementedError

    @abstractmethod
    def list_models(self) -> list[ModelInfo]:
        raise NotImplementedError

    @abstractmethod
    def generate_chat(self, messages: list[dict[str, str]], model: str, system_prompt: str = "") -> str:
        raise NotImplementedError

    @abstractmethod
    def stream_chat(self, messages: list[dict[str, str]], model: str, system_prompt: str = "") -> Iterator[str]:
        raise NotImplementedError


class GeminiProvider(BaseAIProvider):
    provider_id = "gemini"
    display_name = "Google Gemini"
    base_url = "https://generativelanguage.googleapis.com/v1beta"

    AVAILABLE_MODELS: list[ModelInfo] = [
        ModelInfo(id="gemini-3.5-flash-lite", name="Gemini 3.5 Flash Lite", description="Fast, low-cost default (Recommended)"),
        ModelInfo(id="gemini-3.5-flash", name="Gemini 3.5 Flash", description="Higher quality; may be rate-limited under high demand"),
        ModelInfo(id="gemini-3.1-flash-lite", name="Gemini 3.1 Flash Lite", description="Lightweight, high-throughput"),
        ModelInfo(id="gemini-flash-latest", name="Gemini Flash Latest", description="Always routes to the latest stable Flash"),
    ]

    DEFAULT_SYSTEM_PROMPT = (
        "You are VARSHA AI, a helpful, clear, and intelligent AI assistant. "
        "Format responses cleanly using Markdown and fenced code blocks when helpful."
    )

    def _get_api_key(self) -> str:
        return (getattr(settings, "GEMINI_API_KEY", "") or "").strip()

    def _sanitize_error(self, text: str) -> str:
        api_key = self._get_api_key()
        return text.replace(api_key, "[REDACTED]") if (api_key and api_key in text) else text

    def is_configured(self) -> bool:
        return bool(self._get_api_key())

    def list_models(self) -> list[ModelInfo]:
        return list(self.AVAILABLE_MODELS)

    def _resolve_model(self, model: str | None) -> str:
        valid_ids = {m.id for m in self.AVAILABLE_MODELS}
        if model and model in valid_ids:
            return model
        default_model = getattr(settings, "GEMINI_DEFAULT_MODEL", "gemini-3.5-flash-lite")
        return default_model if default_model in valid_ids else "gemini-3.5-flash-lite"

    def _build_payload(self, messages: list[dict[str, str]], system_prompt: str = "") -> dict:
        contents: list[dict] = []
        for msg in messages:
            role = msg.get("role", "user")
            content = (msg.get("content") or "").strip()
            if not content or role == "system":
                continue
            gemini_role = "model" if role == "assistant" else "user"
            if contents and contents[-1]["role"] == gemini_role:
                contents[-1]["parts"].append({"text": content})
            else:
                contents.append({"role": gemini_role, "parts": [{"text": content}]})
        if not contents:
            raise AIProviderError("Cannot generate response from empty message history.", status_code=400)
        return {
            "systemInstruction": {"parts": [{"text": (system_prompt or self.DEFAULT_SYSTEM_PROMPT).strip()}]},
            "contents": contents,
            "generationConfig": {"temperature": 0.7, "maxOutputTokens": 4096},
        }

    @staticmethod
    def _extract_text_from_chunk(data: dict) -> str:
        candidates = data.get("candidates") or []
        if not candidates:
            return ""
        parts = ((candidates[0].get("content") or {}).get("parts")) or []
        return "".join(part.get("text", "") for part in parts if isinstance(part, dict))

    def _parse_http_error(self, exc: urllib.error.HTTPError) -> AIProviderError:
        try:
            raw_body = exc.read().decode("utf-8", errors="replace")
        except Exception:
            raw_body = str(exc.reason)
        detail = raw_body
        try:
            detail = json.loads(raw_body).get("error", {}).get("message") or raw_body
        except Exception:
            pass
        safe = self._sanitize_error(detail).strip() or f"HTTP {exc.code}"
        if exc.code in (400, 401, 403):
            return AIProviderError(f"Gemini API error: {safe}", status_code=exc.code)
        if exc.code == 429:
            return AIProviderError("Gemini API rate limit exceeded. Please wait a moment and try again.", status_code=429)
        return AIProviderError(f"Gemini API error ({exc.code}): {safe}", status_code=502)

    def generate_chat(self, messages: list[dict[str, str]], model: str = "", system_prompt: str = "") -> str:
        api_key = self._get_api_key()
        if not api_key:
            raise AIProviderError(
                "GEMINI_API_KEY is not configured on the server. Add it to backend/.env and restart Django.",
                status_code=503,
            )
        resolved_model = self._resolve_model(model)
        url = f"{self.base_url}/models/{urllib.parse.quote(resolved_model)}:generateContent?key={urllib.parse.quote(api_key)}"
        payload = json.dumps(self._build_payload(messages, system_prompt)).encode("utf-8")
        request = urllib.request.Request(url, data=payload, headers={"Content-Type": "application/json"}, method="POST")
        try:
            with urllib.request.urlopen(request, timeout=60, context=ssl.create_default_context()) as response:
                body = response.read().decode("utf-8")
        except urllib.error.HTTPError as exc:
            raise self._parse_http_error(exc) from exc
        except urllib.error.URLError as exc:
            raise AIProviderError(f"Unable to reach Google Gemini API: {self._sanitize_error(str(exc.reason))}") from exc
        except TimeoutError as exc:
            raise AIProviderError("Google Gemini API request timed out.", status_code=504) from exc
        try:
            data = json.loads(body)
        except json.JSONDecodeError as exc:
            raise AIProviderError("Received invalid JSON from Google Gemini API.") from exc
        text = self._extract_text_from_chunk(data)
        if not text:
            raise AIProviderError("Google Gemini returned an empty response.")
        return text

    def stream_chat(self, messages: list[dict[str, str]], model: str = "", system_prompt: str = "") -> Iterator[str]:
        api_key = self._get_api_key()
        if not api_key:
            raise AIProviderError(
                "GEMINI_API_KEY is not configured on the server. Add it to backend/.env and restart Django.",
                status_code=503,
            )
        resolved_model = self._resolve_model(model)
        url = (
            f"{self.base_url}/models/{urllib.parse.quote(resolved_model)}:streamGenerateContent"
            f"?alt=sse&key={urllib.parse.quote(api_key)}"
        )
        payload = json.dumps(self._build_payload(messages, system_prompt)).encode("utf-8")
        request = urllib.request.Request(
            url, data=payload, headers={"Content-Type": "application/json"}, method="POST"
        )
        try:
            response = urllib.request.urlopen(request, timeout=60, context=ssl.create_default_context())
        except urllib.error.HTTPError as exc:
            raise self._parse_http_error(exc) from exc
        except urllib.error.URLError as exc:
            raise AIProviderError(f"Unable to reach Google Gemini API: {self._sanitize_error(str(exc.reason))}") from exc
        except TimeoutError as exc:
            raise AIProviderError("Google Gemini API stream timed out.", status_code=504) from exc
        with response:
            for raw_line in response:
                line = raw_line.decode("utf-8", errors="replace").strip()
                if not line or not line.startswith("data:"):
                    continue
                json_str = line[5:].strip()
                if not json_str or json_str == "[DONE]":
                    continue
                try:
                    chunk_data = json.loads(json_str)
                except json.JSONDecodeError:
                    continue
                delta = self._extract_text_from_chunk(chunk_data)
                if delta:
                    yield delta


class ProviderRegistry:
    _providers: dict[str, BaseAIProvider] = {"gemini": GeminiProvider()}

    @classmethod
    def get(cls, provider_id: str) -> BaseAIProvider:
        provider = cls._providers.get((provider_id or "gemini").strip().lower())
        if not provider:
            raise AIProviderError(f"Unsupported AI provider: {provider_id}", status_code=400)
        return provider

    @classmethod
    def all(cls) -> list[BaseAIProvider]:
        return list(cls._providers.values())

