from __future__ import annotations

from pathlib import Path

from langchain_core.tools import tool


@tool
def ocr_scan(workbook: str) -> str:
    """扫描已有 PDF 或票据图片，返回 Markdown 正文。workbook 是已有文件路径。没有路径不要猜。不抽审计信息项。"""
    path = Path(workbook).expanduser().resolve()
    if not path.is_file():
        return "找不到文件：" + str(path)
    from agent.llm.ocr import scan

    try:
        done = scan(str(path), path.name)
    except Exception as exc:
        return str(exc)[-2000:]
    return str(done.get("markdown") or "")
