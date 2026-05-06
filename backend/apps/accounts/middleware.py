from django.conf import settings


class SessionFromAuthHeaderMiddleware:
    """Lets cross-origin clients authenticate via `Authorization: Bearer <session_key>`
    when third-party cookies are blocked. Must run before SessionMiddleware so the
    injected token is read as if it were the session cookie.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        cookie_name = settings.SESSION_COOKIE_NAME
        if cookie_name not in request.COOKIES:
            auth_header = request.META.get("HTTP_AUTHORIZATION", "")
            if auth_header.startswith("Bearer "):
                token = auth_header[len("Bearer "):].strip()
                if token:
                    request.COOKIES[cookie_name] = token
        return self.get_response(request)
