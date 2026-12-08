// 发布快照 id 生成。
//
// 规则：短前缀（版本 id 前若干字符，≤20）+ 完整版本 id 的短哈希（8 位）
//      + 快照序号 + 4 位随机；总长必须 ≤ rule_config_snapshot.id 的 40 字符。
// 长版本 id 只压缩前缀，不截断哈希，避免碰撞；超长直接抛错，不静默截断。

import { createHash } from "node:crypto";

const MAX_LENGTH = 40;
const PREFIX_MAX = 20;

function slug(value) {
  return String(value || "").replace(/[^A-Za-z0-9_.-]+/g, "-");
}

export function ruleConfigSnapshotId(ruleVersionId, snapshotNo, token = "") {
  const versionId = String(ruleVersionId || "");
  const seq = String(snapshotNo == null ? 1 : snapshotNo);
  const random = String(token || Math.random().toString(36).slice(2, 6).toUpperCase())
    .padEnd(4, "0").slice(0, 4);
  const hash = createHash("sha1").update(versionId).digest("hex").slice(0, 8);
  // "SNP-" + "-" + hash + "-" + seq + "-" + random 的固定长度。
  const fixed = 4 + 1 + hash.length + 1 + seq.length + 1 + random.length;
  const prefixLength = Math.max(0, Math.min(PREFIX_MAX, MAX_LENGTH - fixed));
  const prefix = slug(versionId).slice(0, prefixLength);
  const id = "SNP-" + prefix + "-" + hash + "-" + seq + "-" + random;
  if (id.length > MAX_LENGTH) {
    throw new Error("发布快照 id 超过 " + MAX_LENGTH + " 字符：" + id);
  }
  return id;
}
