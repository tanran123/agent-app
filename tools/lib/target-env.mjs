// 迁移工具的公共环境解析：--env-file / --prefix。
//
// 用法示例（仓库根目录）：
//   node tools/migrate-hk-ead-fields.mjs --dry-run
//   node tools/migrate-hk-ead-fields.mjs --env-file qa/.env.qa --prefix QA_ --version HK-SA-2026.1-QADRAFT-EAD-20261208
//
// --prefix QA_ 表示从目标文件里读 QA_MYSQL_HOST / QA_MYSQL_PORT / QA_MYSQL_USER /
// QA_MYSQL_PASSWORD / QA_MYSQL_DATABASE，再映射成 server/src/db.js 认的 MYSQL_*。
// 必须在 import server/src/db.js 之前调用 useTargetEnv()，否则连接池已经建好。

import { existsSync, readFileSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const KEYS = ["MYSQL_HOST", "MYSQL_PORT", "MYSQL_USER", "MYSQL_PASSWORD", "MYSQL_DATABASE"];

export function argument(name, fallback = "") {
  const index = process.argv.indexOf("--" + name);
  return index >= 0 && process.argv[index + 1] ? process.argv[index + 1] : fallback;
}

export function hasFlag(name) {
  return process.argv.includes("--" + name);
}

function parseEnvFile(file) {
  const vars = {};
  if (!existsSync(file)) return vars;
  readFileSync(file, "utf8").split("\n").forEach((line) => {
    const text = line.trim();
    if (!text || text.startsWith("#")) return;
    const eq = text.indexOf("=");
    if (eq < 0) return;
    const key = text.slice(0, eq).trim();
    let value = text.slice(eq + 1).trim();
    if ((value.startsWith("\"") && value.endsWith("\"")) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    vars[key] = value;
  });
  return vars;
}

/** 读取目标环境并写入 process.env.MYSQL_*，返回不含密码的目标描述。 */
export function useTargetEnv(envFile = "server/.env", prefix = "") {
  const file = isAbsolute(envFile) ? envFile : resolve(ROOT, envFile);
  const vars = parseEnvFile(file);
  const pick = (key) => {
    const name = prefix + key;
    if (vars[name] != null) return vars[name];
    if (process.env[name] != null) return process.env[name];
    return "";
  };
  for (const key of KEYS) {
    process.env[key] = String(pick(key) || "");
  }
  if (!process.env.MYSQL_HOST) process.env.MYSQL_HOST = "127.0.0.1";
  if (!process.env.MYSQL_USER) process.env.MYSQL_USER = "root";
  if (!process.env.MYSQL_PORT) process.env.MYSQL_PORT = "3306";
  if (!process.env.MYSQL_DATABASE) {
    throw new Error("目标环境没有数据库名：" + (prefix ? prefix + "MYSQL_DATABASE" : "MYSQL_DATABASE") + "（" + file + "）");
  }
  return {
    file,
    database: process.env.MYSQL_DATABASE,
    host: process.env.MYSQL_HOST,
    port: Number(process.env.MYSQL_PORT || 3306),
    label: process.env.MYSQL_HOST + ":" + process.env.MYSQL_PORT + "/" + process.env.MYSQL_DATABASE
  };
}
