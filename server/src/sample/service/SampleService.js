import { fail, nowText, uid } from "../../common/http.js";
import * as sampleDao from "../dao/SampleDao.js";

export async function health() {
  await sampleDao.ping();
  return { status: "ok", service: "app-api", ok: true };
}

export async function healthQa() {
  const rows = await sampleDao.qaProbe();
  const row = rows[0] || {};
  return {
    app: "koa",
    db: row.db || "",
    readOnly: Number(row.readOnly) || 0,
    host: row.host || ""
  };
}

export async function bootstrap() {
  const [jurisdictions, versions, orgs] = await Promise.all([
    sampleDao.listJurisdictions(),
    sampleDao.listVersions(),
    sampleDao.listOrgs()
  ]);
  return { customers: [], jurisdictions, versions, orgs };
}

export async function listItems() {
  return sampleDao.listItems();
}

export async function saveItem(id, body) {
  const name = String(body.name || "").trim();
  if (!name) throw fail(400, "名称必填");
  const note = String(body.note || "").slice(0, 255);
  const at = nowText();
  const result = await sampleDao.updateItem(name, note, at, id);
  if (!result.affectedRows) throw fail(404, "记录不存在");
  return (await sampleDao.findItem(id))[0];
}

export async function listSampleTasks() {
  return sampleDao.listSampleTasks();
}

export async function createSampleTask(body) {
  const name = String(body.name || "").trim();
  if (!name) throw fail(400, "名称必填");
  const id = uid("T");
  await sampleDao.insertSampleTask(id, name, String(body.sourcePath || "").slice(0, 512));
  return { id, name, sourcePath: body.sourcePath || "", status: "open", result: null };
}
