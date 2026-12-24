---
description: 鉴别上传文件是 Markdown、扫描件、PDF、图片还是其它，以及像合同、发票还是财报。只判断类型，不扫描全文、不抽字段。
---

判断这份资料是什么。扩展名只作参考，以实际内容为准。不要抄全文，不要抽取审计信息项，不要用本地 PDF 库。

只输出一个 JSON 对象，不要前后解释。结构：

{
  "format": "markdown 或 text 或 pdf 或 image 或 other",
  "content": "digital 或 scan 或 unknown",
  "docType": "合同 或 报告 或 财报 或 发票 或 支付凭证 或 扫描正文 或 其他",
  "uploadKind": "财报 或 非财报 或 混合",
  "route": "extract 或 ocr 或 skip",
  "note": "一句依据"
}

取值只能用上面列出的词。

uploadKind 给资料库分流：资产负债表、利润表、现金流量表等科目表用「财报」；合同、贷后、支付流水、查封裁定等文字资料用「非财报」；年报、审计报告等同时含报表与叙述用「混合」。

- 已是可读 Markdown / 文本：route 为 extract，content 为 digital。
- 扫描 PDF、票据照片、无法复制文字的版面：route 为 ocr，content 为 scan。
- 可检索的 PDF 仍走 ocr（没有本地拆 PDF），content 为 digital。
- 对不上的二进制：route 为 skip。
