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

export async function forwardParse(extra, owner) {
  const llm = await activeLlm(String(owner || "").trim());
  const payload = extra && typeof extra === "object" ? extra : {};
  const { llm: ignored, ...rest } = payload;
  const response = await fetch(AGENT + "/api/agent/parse", {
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
