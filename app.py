#!/usr/bin/env python3
from __future__ import annotations

import os
import sys
from pathlib import Path

APP_DIR = Path(__file__).resolve().parent
if str(APP_DIR) not in sys.path:
    sys.path.insert(0, str(APP_DIR))


def _load_local_env() -> None:
    for env_path in (APP_DIR / ".env", APP_DIR.parent / ".env"):
        if not env_path.is_file():
            continue
        for line in env_path.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, val = line.split("=", 1)
            key, val = key.strip(), val.strip().strip('"').strip("'")
            if key and key not in os.environ:
                os.environ[key] = val


_load_local_env()

from flask import Flask, jsonify, request

from agent.llm.client import use_llm_config
from agent.llm.graph import reply as agent_reply
from agent.llm.classify import inspect
from agent.llm.extract import from_markdown
from agent.llm.ocr import scan
from agent.llm.parse_document import parse_document
from agent.core.pipeline.registry import ENABLED
from agent.steps.classification.program import NAME as CLASSIFICATION
from agent.steps.classification.program import run as run_classification

app = Flask(__name__, static_folder=None)


@app.get("/health")
def health():
    return jsonify({"status": "ok", "service": "app"})


@app.get("/health/qa")
def health_qa():
    """QA 隔离探针：只在 QA_PROBE=1 时可用。"""
    if os.environ.get("QA_PROBE") != "1":
        return jsonify({"error": "not found"}), 404
    from agent.core.paths import OUTPUT, RUNTIME, TRACES, WORKBOOKS

    return jsonify(
        {
            "app": "flask",
            "output": str(OUTPUT),
            "runtime": str(RUNTIME),
            "checkpoint": str(RUNTIME / "checkpoints.sqlite"),
            "store": str(RUNTIME / "store.sqlite"),
            "traces": str(TRACES),
            "workbooks": str(WORKBOOKS),
        }
    )


@app.post("/api/agent/chat")
def agent_chat():
    data = request.get_json(silent=True) or {}
    try:
        flag = data.get("confirm")
        with use_llm_config(data.get("llm") if isinstance(data.get("llm"), dict) else None):
            result = agent_reply(
                data.get("messages") or [],
                data.get("page") or "/",
                data.get("config") if isinstance(data.get("config"), dict) else None,
                data.get("threadId") if isinstance(data.get("threadId"), str) else None,
                flag if isinstance(flag, bool) else None,
                data.get("catalog") if isinstance(data.get("catalog"), dict) else None,
            )
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400
    except Exception as exc:
        return jsonify({"error": str(exc)}), 500
    return jsonify(result)


@app.post("/api/agent/classify")
def agent_classify():
    data = request.get_json(silent=True) or {}
    path = data.get("path") if isinstance(data.get("path"), str) else ""
    if not path.strip():
        return jsonify({"error": "没有文件路径"}), 400
    name = data.get("name") if isinstance(data.get("name"), str) else ""
    try:
        with use_llm_config(data.get("llm") if isinstance(data.get("llm"), dict) else None):
            result = inspect(path.strip(), name)
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400
    except Exception as exc:
        return jsonify({"error": str(exc)}), 500
    return jsonify(result)


@app.post("/api/agent/ocr")
def agent_ocr():
    data = request.get_json(silent=True) or {}
    path = data.get("path") if isinstance(data.get("path"), str) else ""
    if not path.strip():
        return jsonify({"error": "没有文件路径"}), 400
    name = data.get("name") if isinstance(data.get("name"), str) else ""
    try:
        with use_llm_config(data.get("llm") if isinstance(data.get("llm"), dict) else None):
            result = scan(path.strip(), name)
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400
    except Exception as exc:
        return jsonify({"error": str(exc)}), 500
    return jsonify(result)


@app.post("/api/agent/extract")
def agent_extract():
    data = request.get_json(silent=True) or {}
    markdown = data.get("markdown") if isinstance(data.get("markdown"), str) else ""
    path = data.get("path") if isinstance(data.get("path"), str) else ""
    name = data.get("name") if isinstance(data.get("name"), str) else ""
    fields = data.get("fields") if isinstance(data.get("fields"), list) else []
    if not markdown.strip() and path.strip():
        target = Path(path.strip()).expanduser().resolve()
        if not target.is_file():
            return jsonify({"error": "找不到文件"}), 400
        markdown = target.read_text(encoding="utf-8", errors="replace")
        name = name or target.name
    if not markdown.strip():
        return jsonify({"error": "没有 Markdown 正文"}), 400
    try:
        with use_llm_config(data.get("llm") if isinstance(data.get("llm"), dict) else None):
            result = from_markdown(markdown, fields, name)
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400
    except Exception as exc:
        return jsonify({"error": str(exc)}), 500
    return jsonify(result)


@app.post("/api/agent/analyze")
def agent_analyze():
    data = request.get_json(silent=True) or {}
    if CLASSIFICATION not in ENABLED:
        return jsonify({"error": "分类分析计算尚未进入 ENABLED，已停住"}), 409
    facts = data.get("facts") if isinstance(data.get("facts"), dict) else {}
    rules = data.get("rules") if isinstance(data.get("rules"), list) else []
    if not rules:
        return jsonify({"error": "没有启用规则"}), 400
    try:
        done = run_classification({"facts": facts, "rules": rules, "steps_ran": []})
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400
    except Exception as exc:
        return jsonify({"error": str(exc)}), 500
    result = done.get("result") if isinstance(done, dict) else None
    if not isinstance(result, dict):
        return jsonify({"error": "分类分析没有返回结果"}), 500
    return jsonify(result)


@app.post("/api/agent/parse")
def agent_parse():
    data = request.get_json(silent=True) or {}
    path = data.get("path") if isinstance(data.get("path"), str) else ""
    if not path.strip():
        return jsonify({"error": "没有文件路径"}), 400
    fields = data.get("fields") if isinstance(data.get("fields"), list) else []
    name = data.get("name") if isinstance(data.get("name"), str) else ""
    try:
        with use_llm_config(data.get("llm") if isinstance(data.get("llm"), dict) else None):
            result = parse_document(path.strip(), fields, name)
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400
    except Exception as exc:
        return jsonify({"error": str(exc)}), 500
    return jsonify(result)


if __name__ == "__main__":
    port = int(os.environ.get("APP_PORT") or os.environ.get("RWA_PORT") or 8766)
    app.run(host="127.0.0.1", port=port)
