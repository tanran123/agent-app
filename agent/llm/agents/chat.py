from __future__ import annotations

from deepagents import (
    GeneralPurposeSubagentProfile,
    HarnessProfile,
    create_deep_agent,
    register_harness_profile,
)
from deepagents.middleware.filesystem import FilesystemMiddleware, FilesystemPermission

from agent.llm.agents.skills_backend import SkillsBackend
from agent.llm.client import chat_model
from agent.llm.prompts.layout import subagent_prompt, system_prompt
from agent.llm.session.turn_middleware import TurnContextMiddleware
from agent.llm.settings import LLM
from agent.storage import checkpointer, store
from agent.tools import tools
from agent.tools.classify import classify_file
from agent.tools.extract import extract_fields
from agent.tools.ocr import ocr_scan

_READ_ONLY_TOOLS = ["ls", "read_file", "glob", "grep"]
_PERMISSIONS = [
    FilesystemPermission(operations=["read"], paths=["/skills/**"], mode="allow"),
    FilesystemPermission(operations=["write"], paths=["/**"], mode="deny"),
]


def _subagent(name: str, extra_tools: list):
    description, body = subagent_prompt(name)
    return {
        "name": name,
        "description": description,
        "system_prompt": body,
        "tools": extra_tools,
    }


def build_chat_agent(current=None):
    register_harness_profile(
        "openai",
        HarnessProfile(
            general_purpose_subagent=GeneralPurposeSubagentProfile(enabled=False),
            excluded_tools=frozenset({"execute"}),
        ),
    )
    backend = SkillsBackend(LLM)
    return create_deep_agent(
        model=chat_model("chat", override=current),
        tools=tools,
        system_prompt=system_prompt(),
        skills=["/skills/"],
        subagents=[
            _subagent("classify", [classify_file]),
            _subagent("ocr", [ocr_scan]),
            _subagent("extract", [extract_fields]),
        ],
        backend=backend,
        middleware=[
            FilesystemMiddleware(
                backend=backend,
                tools=_READ_ONLY_TOOLS,
                permissions=_PERMISSIONS,
                tool_token_limit_before_evict=None,
                human_message_token_limit_before_evict=None,
            ),
            TurnContextMiddleware(),
        ],
        permissions=_PERMISSIONS,
        interrupt_on={
            "run_example": {
                "allowed_decisions": ["approve", "reject"],
                "description": "计算前需要用户确认",
            },
            "parse_document": {
                "allowed_decisions": ["approve", "reject"],
                "description": "解析资料前需要用户确认",
            },
        },
        checkpointer=checkpointer,
        store=store,
        name="app",
    )
