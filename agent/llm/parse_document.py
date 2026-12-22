"""Call the model to parse a local file. Returns field values and writes Markdown."""

from __future__ import annotations

import json
import re
from pathlib import Path

from langchain_core.messages import HumanMessage, SystemMessage

from agent.core.paths import OUTPUT
from agent.llm.client import chat_model
from agent.llm.prompts.layout import read_text
from agent.llm.prompts import layout

_FENCE = re.compile(r"```json\s*(.*?)```", re.S | re.I)
_PROMPT = layout.HERE / "parse_document.md"
_TEXT_SUFFIX = {".txt", ".md", ".csv", ".json", ".xml", ".html"}
_IMAGE_SUFFIX = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp"}
_MIME = {
    ".pdf": "application/pdf",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".bmp": "image/bmp",
}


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


def _fields_block(fields: list) -> str:
    lines = []
    for item in fields or []:
        if not isinstance(item, dict):
            continue
        key = str(item.get("key") or "").strip()
        if not key:
            continue
        name = str(item.get("name") or item.get("itemName") or key)
        objective = str(item.get("objective") or item.get("extractionRequirement") or "").strip()
        line = "- " + key + "（" + name + "）"
        if objective:
            line += "：" + objective
        lines.append(line)
    return "\n".join(lines) if lines else "（无指定字段，只整理 Markdown 正文）"


def _user_text(name: str, fields: list) -> str:
    return "文件名：" + name + "\n需要抽取的字段：\n" + _fields_block(fields)


def _normalize(data: dict, fields: list) -> dict:
    allowed = [str(item.get("key") or "").strip() for item in (fields or []) if isinstance(item, dict) and item.get("key")]
    names = {
        str(item.get("key") or "").strip(): str(item.get("name") or item.get("itemName") or item.get("key") or "")
        for item in (fields or [])
        if isinstance(item, dict)
    }
    markdown = str(data.get("markdown") or "").strip()
    raw_fields = data.get("fields") if isinstance(data.get("fields"), list) else []
    by_key = {}
    for row in raw_fields:
        if not isinstance(row, dict):
            continue
        key = str(row.get("key") or "").strip()
        if allowed and key not in allowed:
            continue
        if not key:
            continue
        value = row.get("value")
        if value is None or str(value).strip() in ("", "null", "None"):
            value = None
        else:
            value = str(value).strip()
        by_key[key] = {
            "key": key,
            "name": names.get(key) or str(row.get("name") or key),
            "field": names.get(key) or key,
            "value": value,
            "quote": str(row.get("quote") or "").strip(),
            "source": str(row.get("quote") or name_fallback(row)),
            "status": str(row.get("status") or "待核实"),
        }
    out_fields = []
    keys = allowed or list(by_key.keys())
    for key in keys:
        if key in by_key:
            out_fields.append(by_key[key])
        else:
            out_fields.append({
                "key": key,
                "name": names.get(key) or key,
                "field": names.get(key) or key,
                "value": None,
                "quote": "",
                "source": "",
                "status": "待核实",
            })
    return {"markdown": markdown, "fields": out_fields}


def name_fallback(row: dict) -> str:
    return str(row.get("source") or "")


def _invoke(name: str, path: Path, fields: list) -> str:
    system = read_text(_PROMPT)
    prompt = _user_text(name, fields)
    suffix = path.suffix.lower()
    client = chat_model("mapping", timeout=120)
    if suffix in _TEXT_SUFFIX:
        text = path.read_text(encoding="utf-8", errors="replace")[:80000]
        user = prompt + "\n\n文件正文：\n" + text
        reply = client.invoke([SystemMessage(content=system), HumanMessage(content=user)])
    else:
        raw = path.read_bytes()
        if not raw:
            raise RuntimeError("文件是空的")
        import base64

        b64 = base64.standard_b64encode(raw).decode("ascii")
        mime = _MIME.get(suffix) or "application/octet-stream"
        data_url = "data:" + mime + ";base64," + b64
        if suffix in _IMAGE_SUFFIX or suffix == ".pdf":
            content = [
                {"type": "text", "text": system + "\n\n" + prompt},
                {"type": "image_url", "image_url": {"url": data_url}},
            ]
        else:
            content = system + "\n\n" + prompt + "\n（二进制文件，扩展名 " + suffix + "。若无法阅读请把 markdown 留空、字段 value 为 null。）"
        reply = client.invoke([HumanMessage(content=content)])
    payload = getattr(reply, "content", reply)
    if isinstance(payload, list):
        payload = "".join(
            str(part.get("text") or "") if isinstance(part, dict) else str(part)
            for part in payload
        )
    text = str(payload or "").strip()
    if not text:
        raise RuntimeError("模型没有返回内容")
    return text


def parse_document(path: str, fields: list | None = None, name: str = "") -> dict:
    target = Path(path).expanduser().resolve()
    if not target.is_file():
        raise ValueError("找不到文件：" + str(target))
    items = fields if isinstance(fields, list) else []
    file_name = name.strip() or target.name
    data = _normalize(_decode_json(_invoke(file_name, target, items)), items)
    dest = target.with_suffix(".md")
    dest.write_text(data["markdown"] or "", encoding="utf-8")
    data["markdownPath"] = str(dest)
    data["source"] = str(target)
    return data


def uploads_dir() -> Path:
    folder = OUTPUT / "uploads"
    folder.mkdir(parents=True, exist_ok=True)
    return folder
