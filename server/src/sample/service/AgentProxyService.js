/** Koa 只转发对话到 Flask，不实现智能体。 */

import { activeLlm } from "../../admin/service/AdminService.js";

const AGENT = process.env.AGENT_URL || "http://127.0.0.1:8766";

export async function forwardChat(ctx) {
  const owner = String(ctx.get("x-rwa-user") || (ctx.request.body || {}).owner || "").trim();
  const llm = await activeLlm(owner);
  const { llm: ignored, ...payload } = ctx.request.body || {};
  const response = await fetch(AGENT + "/api/agent/chat", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(llm ? { ...payload, llm } : payload)
  });
  const text = await response.text();
  let body;
  try { body = text ? JSON.parse(text) : { error: "服务异常" }; }
  catch { body = { error: "服务异常" }; }
  return { status: response.status, body };
}

async function forwardAgent(path, extra, owner) {
  const llm = await activeLlm(String(owner || "").trim());
  const payload = extra && typeof extra === "object" ? extra : {};
  const { llm: ignored, ...rest } = payload;
  const response = await fetch(AGENT + path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(llm ? { ...rest, llm } : rest)
  });
  const text = await response.text();
  let body;
  try { body = text ? JSON.parse(text) : { error: "服务异常" }; }
  catch { body = { error: "服务异常" }; }
  return { status: response.status, body };
}

export function forwardClassify(extra, owner) {
  return forwardAgent("/api/agent/classify", extra, owner);
}

export function forwardOcr(extra, owner) {
  return forwardAgent("/api/agent/ocr", extra, owner);
}

export function forwardExtract(extra, owner) {
  return forwardAgent("/api/agent/extract", extra, owner);
}

export function forwardParse(extra, owner) {
  return forwardAgent("/api/agent/parse", extra, owner);
}

export function forwardAnalyze(extra, owner) {
  return forwardAgent("/api/agent/analyze", extra, owner);
}
