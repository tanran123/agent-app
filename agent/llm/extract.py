"""Extract subagent: pull audit fields from Markdown. Does not scan PDF."""

from __future__ import annotations

import json
import re

from langchain_core.messages import HumanMessage, SystemMessage

from agent.llm.client import chat_model
from agent.llm.prompts.layout import subagent_prompt

_FENCE = re.compile(r"```json\s*(.*?)```", re.S | re.I)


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


def _user_text(name: str, fields: list, markdown: str, classify: dict | None = None) -> str:
    extra = ""
    if isinstance(classify, dict) and classify:
        extra = (
            "\n文件鉴别：format="
            + str(classify.get("format") or "")
            + " content="
            + str(classify.get("content") or "")
            + " docType="
            + str(classify.get("docType") or "")
            + "\n"
        )
    return (
        "文件名：" + name
        + extra
        + "\n需要抽取的字段：\n"
        + _fields_block(fields)
        + "\n\n文件正文：\n"
        + markdown
    )


def _reply_text(reply) -> str:
    payload = getattr(reply, "content", reply)
    if isinstance(payload, list):
        payload = "".join(
            str(part.get("text") or "") if isinstance(part, dict) else str(part)
            for part in payload
        )
    return str(payload or "").strip()


def normalize(data: dict, fields: list, fallback_markdown: str = "") -> dict:
    allowed = [
        str(item.get("key") or "").strip()
        for item in (fields or [])
        if isinstance(item, dict) and item.get("key")
    ]
    names = {
        str(item.get("key") or "").strip(): str(item.get("name") or item.get("itemName") or item.get("key") or "")
        for item in (fields or [])
        if isinstance(item, dict)
    }
    markdown = str(data.get("markdown") or "").strip() or (fallback_markdown or "").strip()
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
        quote = str(row.get("quote") or "").strip()
        by_key[key] = {
            "key": key,
            "name": names.get(key) or str(row.get("name") or key),
            "field": names.get(key) or key,
            "value": value,
            "quote": quote,
            "source": quote or str(row.get("source") or ""),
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


def from_markdown(markdown: str, fields: list | None = None, name: str = "", classify: dict | None = None) -> dict:
    items = fields if isinstance(fields, list) else []
    text = (markdown or "")[:80000]
    file_name = name.strip() or "document.md"
    if not text.strip():
        return normalize({"markdown": "", "fields": []}, items, "")
    _description, body = subagent_prompt("extract")
    client = chat_model("mapping", timeout=120)
    reply = client.invoke([
        SystemMessage(content=body),
        HumanMessage(content=_user_text(file_name, items, text, classify)),
    ])
    raw = _reply_text(reply)
    if not raw:
        raise RuntimeError("模型没有返回内容")
    return normalize(_decode_json(raw), items, text)
