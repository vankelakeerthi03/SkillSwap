from urllib.parse import parse_qs

from channels.db import database_sync_to_async
from django.contrib.auth import get_user_model
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
from rest_framework_simplejwt.tokens import AccessToken


@database_sync_to_async
def get_user_from_token(token):
    try:
        validated_token = AccessToken(token)
        user_id = validated_token["user_id"]
        User = get_user_model()
        return User.objects.filter(
            id=user_id,
            is_active=True,
            is_suspended=False,
        ).first()
    except (InvalidToken, TokenError, KeyError, ValueError):
        return None


class JwtAuthMiddleware:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        query_string = scope.get("query_string", b"").decode()
        params = parse_qs(query_string)
        token = params.get("token", [None])[0]

        scope["user"] = (
            await get_user_from_token(token) if token else None
        )

        return await self.app(scope, receive, send)


def JwtAuthMiddlewareStack(app):
    return JwtAuthMiddleware(app)
