/** 库表下划线列转到接口驼峰。列名以 sql/001_schema.sql 为准。 */

import { parseJson } from "./http.js";

export function clientOut(row) {
  return {
    id: row.id, code: row.code, name: row.name, shortName: row.short_name, type: row.type,
    groupName: row.group_name, profile: row.profile, contact: row.contact, phone: row.phone,
    status: row.status, createdAt: row.created_at
  };
}

export function projectOut(row) {
  return {
    id: row.id, no: row.no, clientId: row.client_id, name: row.name, bankName: row.bank_name,
    institution: row.institution, auditType: row.audit_type, scope: row.scope, lead: row.lead_name,
    mic: row.mic_name, start: row.start_date, end: row.end_date, status: row.status, updatedAt: row.updated_at,
    configVersion: row.config_version
  };
}

export function taskOut(row) {
  return {
    id: row.id, projectId: row.project_id, name: row.name, periodLabel: row.period_label,
    benchmarkDate: row.benchmark_date, objective: row.objective, lead: row.lead_name, mic: row.mic_name,
    ruleVersion: row.rule_version, configVersion: row.config_version, configLockedAt: row.config_locked_at,
    status: row.status, updatedAt: row.updated_at
  };
}

export function debtOut(row) {
  const review = parseJson(row.review_json, {});
  return {
    id: row.id, debtNo: row.debt_no, taskId: row.task_id, customerId: row.customer_id,
    customerName: row.customer_name, productId: row.product_id, productName: row.product_name,
    contractNo: row.contract_no, balanceWan: Number(row.balance_wan), overdueDays: Number(row.overdue_days),
    bankFiveTier: row.bank_five_tier, bankEclStage: row.bank_ecl_stage, reviewStatus: row.review_status,
    suggestedClass: row.suggested_class, suggestedStage: row.suggested_stage, locked: !!row.locked,
    groupName: row.group_name, bigLoanType: row.big_loan_type, branch: row.branch,
    startDate: row.start_date, maturityDate: row.maturity_date, rate: Number(row.rate),
    guaranteeMode: row.guarantee_mode, guarantor: row.guarantor, assignee: row.assignee,
    reviewer: row.reviewer, profileStatus: row.profile_status, riskLevel: row.risk_level,
    conclusionType: row.conclusion_type, conclusionBasis: row.conclusion_basis,
    rulesHit: parseJson(row.rules_hit_json, []), evidenceCount: Number(row.evidence_count || 0),
    analysisVersion: row.analysis_version, updatedAt: row.updated_at,
    watched: !!review.watched, recycled: !!review.recycled,
    adoptedRun: review.adoptedRun || ""
  };
}
