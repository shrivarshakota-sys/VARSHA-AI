from django.urls import path

from chat.views import (
    ConversationDetailView,
    ConversationListCreateView,
    ConversationMessageView,
)

urlpatterns = [
    path("conversations/", ConversationListCreateView.as_view(), name="conversation-list-create"),
    path("conversations/<int:conversation_id>/", ConversationDetailView.as_view(), name="conversation-detail"),
    path(
        "conversations/<int:conversation_id>/messages/",
        ConversationMessageView.as_view(),
        name="conversation-messages",
    ),
]

