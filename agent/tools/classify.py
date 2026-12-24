from __future__ import annotations

from pathlib import Path

from langchain_core.tools import tool


@tool
def classify_file(workbook: str) -> str:
    """鉴别已有文件是 Markdown、扫描件、PDF、图片还是合同/发票/财报等。workbook 是已有文件路径。不扫描全文，不抽字段。"""
    path = Path(workbook).expanduser().resolve()
    if not path.is_file():
        return "找不到文件：" + str(path)
    from agent.llm.classify import inspect

    try:
        done = inspect(str(path), path.name)
    except Exception as exc:
        return str(exc)[-2000:]
    return (
        "format=" + str(done.get("format") or "")
        + " content=" + str(done.get("content") or "")
        + " docType=" + str(done.get("docType") or "")
        + " route=" + str(done.get("route") or "")
        + " note=" + str(done.get("note") or "")
    )
