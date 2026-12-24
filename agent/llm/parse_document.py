"""Orchestrate classify → OCR or extract. Returns field values and writes Markdown."""

from __future__ import annotations

from pathlib import Path

from agent.core.paths import OUTPUT
from agent.llm.classify import inspect
from agent.llm.extract import from_markdown
from agent.llm.ocr import scan

_TEXT_SUFFIX = {".txt", ".md", ".csv", ".json", ".xml", ".html"}


def parse_document(path: str, fields: list | None = None, name: str = "") -> dict:
    target = Path(path).expanduser().resolve()
    if not target.is_file():
        raise ValueError("找不到文件：" + str(target))
    items = fields if isinstance(fields, list) else []
    file_name = name.strip() or target.name
    suffix = target.suffix.lower()
    info = inspect(str(target), file_name)
    route = str(info.get("route") or "")
    if suffix in _TEXT_SUFFIX:
        markdown = target.read_text(encoding="utf-8", errors="replace")[:80000]
    elif route == "skip":
        markdown = ""
    else:
        markdown = str(scan(str(target), file_name).get("markdown") or "")
    data = from_markdown(markdown, items, file_name, info)
    if suffix == ".md":
        data["markdown"] = markdown
        data["markdownPath"] = str(target)
    else:
        dest = target.with_suffix(".md")
        dest.write_text(data.get("markdown") or markdown or "", encoding="utf-8")
        data["markdownPath"] = str(dest)
    data["source"] = str(target)
    data["classify"] = info
    return data


def uploads_dir() -> Path:
    folder = OUTPUT / "uploads"
    folder.mkdir(parents=True, exist_ok=True)
    return folder
