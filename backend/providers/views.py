from django.conf import settings
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from providers.services import ProviderRegistry


class ProviderListView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        providers_payload = []
        for provider in ProviderRegistry.all():
            providers_payload.append(
                {
                    "id": provider.provider_id,
                    "name": provider.display_name,
                    "configured": provider.is_configured(),
                    "models": [
                        {
                            "id": model.id,
                            "name": model.name,
                            "description": model.description,
                        }
                        for model in provider.list_models()
                    ],
                }
            )

        return Response(
            {
                "default_provider": "gemini",
                "default_model": getattr(settings, "GEMINI_DEFAULT_MODEL", "gemini-3.5-flash-lite"),
                "providers": providers_payload,
            }
        )
