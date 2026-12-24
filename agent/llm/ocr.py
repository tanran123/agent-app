"""OCR subagent: send PDF or image to the model and return scanned Markdown."""

from __future__ import annotations

import base64
from pathlib import Path

from langchain_core.messages import HumanMessage

from agent.llm.client import chat_model
from agent.llm.prompts.layout import subagent_prompt

_TEXT_SUFFIX = {".txt", ".md", ".csv", ".json", ".xml", ".html"}
_MIME = {
    ".pdf": "application/pdf",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".bmp": "image/bmp",
}


def _reply_text(reply) -> str:
    payload = getattr(reply, "content", reply)
    if isinstance(payload, list):
        payload = "".join(
            str(part.get("text") or "") if isinstance(part, dict) else str(part)
            for part in payload
        )
    return str(payload or "").strip()


def scan(path: str, name: str = "") -> dict:
    """Send the file to the model. No local PDF library."""
    target = Path(path).expanduser().resolve()
    if not target.is_file():
        raise ValueError("找不到文件：" + str(target))
    file_name = name.strip() or target.name
    suffix = target.suffix.lower()
    if suffix in _TEXT_SUFFIX:
        markdown = target.read_text(encoding="utf-8", errors="replace")[:80000]
        return {"markdown": markdown, "source": str(target), "name": file_name}
    raw = target.read_bytes()
    if not raw:
        raise RuntimeError("文件是空的")
    if suffix not in _MIME:
        return {"markdown": "", "source": str(target), "name": file_name}
    _description, body = subagent_prompt("ocr")
    b64 = base64.standard_b64encode(raw).decode("ascii")
    mime = _MIME[suffix]
    data_url = "data:" + mime + ";base64," + b64
    client = chat_model("mapping", timeout=120)
    reply = client.invoke([
        HumanMessage(content=[
            {"type": "text", "text": body + "\n\n文件名：" + file_name},
            {"type": "image_url", "image_url": {"url": data_url}},
        ])
    ])
    return {"markdown": _reply_text(reply), "source": str(target), "name": file_name}
