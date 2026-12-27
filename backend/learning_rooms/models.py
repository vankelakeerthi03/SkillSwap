"""Collaborative learning rooms and group chat."""

import uuid

from django.conf import settings
from django.db import models


class LearningRoom(models.Model):
    class Visibility(models.TextChoices):
        PUBLIC = "PUBLIC", "Public"
        PRIVATE = "PRIVATE", "Private"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    host = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="hosted_learning_rooms",
    )
    name = models.CharField(max_length=120)
    description = models.TextField(max_length=1000, blank=True)
    topic = models.CharField(max_length=120, db_index=True)
    visibility = models.CharField(
        max_length=10,
        choices=Visibility.choices,
        default=Visibility.PUBLIC,
        db_index=True,
    )
    max_members = models.PositiveSmallIntegerField(default=20)
    is_active = models.BooleanField(default=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "skillswap_learning_rooms"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["visibility", "is_active", "created_at"]),
            models.Index(fields=["host", "is_active"]),
        ]

    def __str__(self):
        return self.name


class RoomMember(models.Model):
    class Status(models.TextChoices):
        ACTIVE = "ACTIVE", "Active"
        LEFT = "LEFT", "Left"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    room = models.ForeignKey(
        LearningRoom,
        on_delete=models.CASCADE,
        related_name="members",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="learning_room_memberships",
    )
    status = models.CharField(
        max_length=8,
        choices=Status.choices,
        default=Status.ACTIVE,
        db_index=True,
    )
    joined_at = models.DateTimeField(auto_now_add=True)
    left_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "skillswap_room_members"
        constraints = [
            models.UniqueConstraint(
                fields=["room", "user"],
                name="unique_room_member",
            ),
        ]
        indexes = [
            models.Index(fields=["user", "status"]),
            models.Index(fields=["room", "status"]),
        ]

    def __str__(self):
        return f"{self.user.full_name} - {self.room.name}"


class RoomMessage(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    room = models.ForeignKey(
        LearningRoom,
        on_delete=models.CASCADE,
        related_name="messages",
    )
    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="learning_room_messages",
    )
    content = models.TextField(max_length=3000)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = "skillswap_room_messages"
        ordering = ["created_at"]
        indexes = [
            models.Index(fields=["room", "created_at"]),
        ]

    def __str__(self):
        return f"{self.sender.full_name}: {self.content[:40]}"
