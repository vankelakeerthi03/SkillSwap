import os

from django.conf import settings
from google import genai
from google.genai import types


SYSTEM_INSTRUCTION = """
You are SkillSwap AI, a helpful assistant inside the SkillSwap learning
and skill-exchange platform.

Rules:
1. Help users with learning, mentors, skills, bookings and platform features.
2. Reply in the language used by the user, including Telugu and English.
3. Use only the SkillSwap context provided by the backend for platform facts.
4. Never invent mentors, bookings, availability, users or live room status.
5. Never reveal private information belonging to another account.
6. If information is unavailable, clearly say so.
7. Give clear, friendly and practical answers.
"""


class GeminiServiceError(Exception):
    pass


def generate_ai_reply(message, context=""):
    api_key = os.environ.get("GEMINI_API_KEY")

    if not api_key:
        raise GeminiServiceError("Gemini API key is not configured.")

    if not isinstance(message, str) or not message.strip():
        raise ValueError("Message cannot be empty.")

    prompt = f"""
SKILLSWAP CONTEXT:
{context or "No live platform context is available."}

USER MESSAGE:
{message.strip()}
"""

    client = None

    try:
        client = genai.Client(api_key=api_key)

        response = client.models.generate_content(
            model=os.environ.get("GEMINI_MODEL", "gemini-3.8-flash"),
            contents=prompt,
            config=types.GenerateContentConfig(
                system_instruction=SYSTEM_INSTRUCTION,
                temperature=0.4,
                max_output_tokens=1200,
            ),
        )

        answer = (response.text or "").strip()

        if not answer:
            raise GeminiServiceError("AI returned an empty response.")

        return answer

    except GeminiServiceError:
        raise
    except Exception as exc:
        raise GeminiServiceError(
            "AI service is temporarily unavailable. Please try again."
        ) from exc
    finally:
        if client is not None:
            client.close()
