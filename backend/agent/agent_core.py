from backend.agent.orchestrator import orchestrate_task


class DocuMindAgentCore:
    def __init__(self, user_id: str = "user_default"):
        self.user_id = user_id

    def run(self, user_request: str, conversation_id: str | None = None):
        return orchestrate_task(user_id=self.user_id, user_request=user_request, conversation_id=conversation_id)
