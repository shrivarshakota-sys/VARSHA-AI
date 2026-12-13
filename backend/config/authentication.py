from rest_framework.authentication import SessionAuthentication


class CsrfExemptSessionAuthentication(SessionAuthentication):
    """Session authentication for browser-session demo access across SPA origins."""

    def enforce_csrf(self, request):
        return None
