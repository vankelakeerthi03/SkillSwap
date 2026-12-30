import logging

from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .context import build_skillshare_context
from .services import generate_ai_reply, GeminiServiceError

logger = logging.getLogger(__name__)


class AIChatView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        message = request.data.get("message") if isinstance(request.data, dict) else None

        if not isinstance(message, str) or not message.strip():
            return Response(
                {"detail": "Please enter a message."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if len(message) > 4000:
            return Response(
                {"detail": "Message must be 4000 characters or fewer."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            context = build_skillshare_context(request.user)
            answer = generate_ai_reply(message, context)

            return Response({
                "reply": answer,
            })

        except GeminiServiceError as exc:
            return Response(
                {"detail": str(exc)},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        except Exception:
            logger.exception("SkillSwap AI chat request failed")
            return Response(
                {"detail": "AI assistant is temporarily unavailable."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )
