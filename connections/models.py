"""Peer connection model for SkillSwap."""

import uuid

from django.conf import settings
from django.db import models
from django.db.models import F, Q


class Connection(models.Model):
    """Connection request between two SkillSwap community members."""

    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        ACCEPTED = "ACCEPTED", "Accepted"
        REJECTED = "REJECTED", "Rejected"
        CANCELLED = "CANCELLED", "Cancelled"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    requester = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="sent_connections",
    )
    receiver = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="received_connections",
    )
    status = models.CharField(
        max_length=16,
        choices=Status.choices,
        default=Status.PENDING,
        db_index=True,
    )
    message = models.CharField(max_length=300, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "skillswap_connections"
        ordering = ["-updated_at"]
        constraints = [
            models.CheckConstraint(
                condition=~Q(requester=F("receiver")),
                name="connection_no_self_request",
            ),
            models.UniqueConstraint(
                fields=["requester", "receiver"],
                condition=Q(status__in=["PENDING", "ACCEPTED"]),
                name="unique_active_connection_pair",
            ),
        ]
        indexes = [
            models.Index(fields=["receiver", "status"]),
            models.Index(fields=["requester", "status"]),
        ]

    def __str__(self):
        return f"{self.requester.full_name} → {self.receiver.full_name} ({self.status})"
