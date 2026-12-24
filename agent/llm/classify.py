"""Classify subagent: identify file kind and route. Does not OCR or extract."""

from __future__ import annotations

import base64
import json
import re
from pathlib import Path

from langchain_core.messages import HumanMessage

from agent.llm.client import chat_model
from agent.llm.prompts.layout import subagent_prompt

_FENCE = re.compile(r"```json\s*(.*?)```", re.S | re.I)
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
_FORMATS = {"markdown", "text", "pdf", "image", "other"}
_CONTENTS = {"digital", "scan", "unknown"}
_DOC_TYPES = {"合同", "报告", "财报", "发票", "支付凭证", "扫描正文", "其他"}
_UPLOAD_KINDS = {"财报", "非财报", "混合"}
_ROUTES = {"extract", "ocr", "skip"}


def _decode_json(text: str) -> dict:
    raw = (text or "").strip()
    match = _FENCE.search(raw)
    if match:
        raw = match.group(1).strip()
    start = raw.find("{")
    end = raw.rfind("}")
    if start >= 0 and end > start:
        raw = raw[start : end + 1]
    try:
        data = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise RuntimeError("模型返回不是 JSON") from exc
    if not isinstance(data, dict):
        raise RuntimeError("模型返回不是对象")
    return data


def _reply_text(reply) -> str:
    payload = getattr(reply, "content", reply)
    if isinstance(payload, list):
        payload = "".join(
            str(part.get("text") or "") if isinstance(part, dict) else str(part)
            for part in payload
        )
    return str(payload or "").strip()


def _pick(value: str, allowed: set[str], fallback: str) -> str:
    text = str(value or "").strip()
    return text if text in allowed else fallback


def _fallback(path: Path) -> dict:
    suffix = path.suffix.lower()
    if suffix == ".md":
        return {
            "format": "markdown",
            "content": "digital",
            "docType": "扫描正文",
            "uploadKind": "非财报",
            "route": "extract",
            "note": "扩展名是 md",
        }
    if suffix in _TEXT_SUFFIX:
        return {
            "format": "text",
            "content": "digital",
            "docType": "其他",
            "uploadKind": "非财报",
            "route": "extract",
            "note": "扩展名是文本",
        }
    if suffix == ".pdf":
        return {
            "format": "pdf",
            "content": "unknown",
            "docType": "其他",
            "uploadKind": "非财报",
            "route": "ocr",
            "note": "扩展名是 pdf",
        }
    if suffix in _MIME:
        return {
            "format": "image",
            "content": "scan",
            "docType": "其他",
            "uploadKind": "非财报",
            "route": "ocr",
            "note": "扩展名是图片",
        }
    return {
        "format": "other",
        "content": "unknown",
        "docType": "其他",
        "uploadKind": "非财报",
        "route": "skip",
        "note": "无法鉴别",
    }


def normalize(data: dict, path: Path) -> dict:
    base = _fallback(path)
    if not isinstance(data, dict):
        return base
    format_name = _pick(data.get("format"), _FORMATS, base["format"])
    content = _pick(data.get("content"), _CONTENTS, base["content"])
    doc_type = _pick(data.get("docType"), _DOC_TYPES, base["docType"])
    upload_kind = _pick(data.get("uploadKind"), _UPLOAD_KINDS, "")
    if not upload_kind:
        if doc_type == "财报":
            upload_kind = "财报"
        else:
            upload_kind = base.get("uploadKind") or "非财报"
    route = _pick(data.get("route"), _ROUTES, base["route"])
    suffix = path.suffix.lower()
    if suffix in _TEXT_SUFFIX:
        route = "extract"
        if suffix == ".md":
            format_name = "markdown"
    elif suffix in _MIME:
        if route != "skip":
            route = "ocr"
    else:
        route = "skip"
    note = str(data.get("note") or "").strip() or base["note"]
    return {
        "format": format_name,
        "content": content,
        "docType": doc_type,
        "uploadKind": upload_kind,
        "route": route,
        "note": note,
        "source": str(path),
        "name": path.name,
    }


def inspect(path: str, name: str = "") -> dict:
    target = Path(path).expanduser().resolve()
    if not target.is_file():
        raise ValueError("找不到文件：" + str(target))
    suffix = target.suffix.lower()
    if suffix not in _TEXT_SUFFIX and suffix not in _MIME:
        return normalize({}, target)
    _description, body = subagent_prompt("classify")
    file_name = name.strip() or target.name
    prompt = body + "\n\n文件名：" + file_name
    client = chat_model("mapping", timeout=60)
    if suffix in _TEXT_SUFFIX:
        snippet = target.read_text(encoding="utf-8", errors="replace")[:4000]
        reply = client.invoke([
            HumanMessage(content=prompt + "\n\n文件开头：\n" + snippet),
        ])
    else:
        raw = target.read_bytes()
        if not raw:
            raise RuntimeError("文件是空的")
        b64 = base64.standard_b64encode(raw).decode("ascii")
        data_url = "data:" + _MIME[suffix] + ";base64," + b64
        reply = client.invoke([
            HumanMessage(content=[
                {"type": "text", "text": prompt},
                {"type": "image_url", "image_url": {"url": data_url}},
            ])
        ])
    text = _reply_text(reply)
    if not text:
        return normalize({}, target)
    try:
        return normalize(_decode_json(text), target)
    except RuntimeError:
        return normalize({}, target)
