from django.contrib import admin
from django.urls import include, path

from config.health import HealthCheckView

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/health/", HealthCheckView.as_view(), name="health-check"),
    path("api/auth/", include("accounts.urls")),
    path("api/providers/", include("providers.urls")),
    path("api/chat/", include("chat.urls")),
    path("api/documents/", include("documents.urls")),
]
