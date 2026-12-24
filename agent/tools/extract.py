from __future__ import annotations

from pathlib import Path

from langchain_core.tools import tool

_TEXT_SUFFIX = {".txt", ".md", ".csv", ".json", ".xml", ".html"}


@tool
def extract_fields(workbook: str = "", markdown: str = "") -> str:
    """从已有 Markdown 正文或 md/txt 文件抽取审计信息项。workbook 是已有文本路径；也可以直接传 markdown。不要用来扫描 PDF。"""
    text = (markdown or "").strip()
    name = "document.md"
    if not text:
        path = Path(workbook).expanduser().resolve() if workbook else None
        if path is None or not path.is_file():
            return "找不到 Markdown 正文。请给出 md 路径或直接提供正文。"
        if path.suffix.lower() not in _TEXT_SUFFIX:
            return "这不是 Markdown 或文本。扫描件请先交给扫描。"
        text = path.read_text(encoding="utf-8", errors="replace")[:80000]
        name = path.name
    from agent.llm.extract import from_markdown

    try:
        done = from_markdown(text, [], name)
    except Exception as exc:
        return str(exc)[-2000:]
    filled = [row for row in (done.get("fields") or []) if row.get("value") not in (None, "")]
    return "抽出 " + str(len(filled)) + " 个有值字段。\n" + (done.get("markdown") or "")[:2000]
