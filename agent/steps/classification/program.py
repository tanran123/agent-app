"""五级分类规则：用借据事实对照启用规则，给出命中与建议分类。"""

from __future__ import annotations

from agent.core.pipeline.pipeline import active_steps

NAME = "classification"
DETAIL = "五级分类分析：按规则条件对照借据事实，写出命中和建议分类，不改人工认定。"

TIER_RANK = {"正常": 0, "关注": 1, "次级": 2, "可疑": 3, "损失": 4}
STAGE_RANK = {"第一阶段": 0, "第二阶段": 1, "第三阶段": 2}


def status() -> str:
    state = "会执行" if NAME in active_steps() else "还没进名单，停住，不能编结果"
    return NAME + "：" + state + "。" + DETAIL


def _to_value(raw):
    if raw is None:
        return None
    if isinstance(raw, bool):
        return raw
    if isinstance(raw, (int, float)):
        return raw
    text = str(raw).strip()
    if text in ("", "—", "-", "null", "None"):
        return None
    if text in ("true", "True", "是", "存在"):
        return True
    if text in ("false", "False", "否", "无"):
        return False
    cleaned = text.replace(",", "").replace("%", "").replace("万元", "").replace("天", "").replace("笔", "").replace("月", "")
    try:
        return float(cleaned)
    except ValueError:
        return text.strip().strip('"').strip("'")


def _get_fact(facts: dict, key: str):
    if not isinstance(facts, dict) or not key:
        return None
    if key in facts:
        return facts[key]
    if "." in key:
        head, tail = key.split(".", 1)
        nested = facts.get(head)
        if isinstance(nested, dict) and tail in nested:
            return nested[tail]
    aliases = {
        "otherBankOverdueCount": "creditBureau.otherBankOverdueCount",
        "otherBankNonPerforming": "creditBureau.otherBankNonPerforming",
        "operatingCashFlow": "financials.operatingCashFlow",
        "netProfit": "financials.netProfit",
        "debtRatio": "financials.debtRatio",
    }
    alt = aliases.get(key)
    if alt and alt in facts:
        return facts[alt]
    return None


def _compare(left, op: str, right):
    if left is None:
        return None
    if op == "between":
        text = str(right or "")
        parts = [p.strip() for p in text.replace("，", ",").split(",") if p.strip()]
        if len(parts) < 2:
            return False
        low, high = _to_value(parts[0]), _to_value(parts[1])
        value = _to_value(left)
        if not isinstance(value, (int, float)) or not isinstance(low, (int, float)) or not isinstance(high, (int, float)):
            return False
        return low <= value <= high
    if op == "in":
        options = [p.strip() for p in str(right or "").replace("，", ",").split(",") if p.strip()]
        return str(left) in options
    lv, rv = _to_value(left), _to_value(right)
    if op in (">", ">=", "<", "<=") and not isinstance(lv, (int, float)):
        return False
    if op == ">":
        return isinstance(rv, (int, float)) and lv > rv
    if op == ">=":
        return isinstance(rv, (int, float)) and lv >= rv
    if op == "<":
        return isinstance(rv, (int, float)) and lv < rv
    if op == "<=":
        return isinstance(rv, (int, float)) and lv <= rv
    if op in ("!=", "<>"):
        if rv is None or rv == "":
            return lv not in (None, "")
        return lv != rv
    if op in ("=", "=="):
        return lv == rv
    return False


def _eval_atom(atom: str, facts: dict):
    text = atom.strip()
    if not text:
        return False
    for op in (">=", "<=", "!=", "<>", "==", ">", "<", "="):
        if op not in text:
            continue
        left, right = text.split(op, 1)
        key = left.strip()
        if key.startswith("financials.") or key.startswith("ext.") or key.startswith("creditBureau.") or key.replace(".", "").replace("_", "").isalnum():
            return _compare(_get_fact(facts, key), op, right.strip().strip('"').strip("'"))
    return False


def _eval_and(parts: list, facts: dict):
    unknown = False
    for item in parts:
        value = _eval_atom(item, facts)
        if value is False:
            return False
        if value is None:
            unknown = True
    return None if unknown else True


def _eval_formula(formula: str, facts: dict) -> bool | None:
    text = str(formula or "").strip()
    if not text or text.startswith("AI") or "研判" in text or "语义" in text or "识别" in text:
        return None
    lowered = text.replace("AND", " and ").replace("OR", " or ")
    or_parts = [part.strip() for part in lowered.split(" or ") if part.strip()]
    if not or_parts:
        return None
    unknown = False
    for part in or_parts:
        and_parts = [item.strip() for item in part.split(" and ") if item.strip()]
        if not and_parts:
            return None
        value = _eval_and(and_parts, facts)
        if value is True:
            return True
        if value is None:
            unknown = True
    return None if unknown else False


def _eval_conditions(conditions: list, facts: dict) -> bool:
    if not conditions:
        return False
    for row in conditions:
        if not isinstance(row, dict):
            return False
        key = str(row.get("fieldKey") or row.get("key") or "")
        op = str(row.get("op") or "=")
        if _compare(_get_fact(facts, key), op, row.get("value")) is not True:
            return False
    return True


def _enrich(facts: dict) -> dict:
    data = dict(facts or {})
    assets = _to_value(data.get("financials.totalAssets"))
    liab = _to_value(data.get("financials.totalLiab"))
    if data.get("financials.debtRatio") in (None, "") and isinstance(assets, (int, float)) and assets:
        if isinstance(liab, (int, float)):
            data["financials.debtRatio"] = liab / assets * 100
    return data


def _floor_class(text: str) -> str:
    blob = str(text or "")
    for name in ("损失", "可疑", "次级", "关注", "正常"):
        if name in blob:
            return name
    return ""


def _floor_stage(text: str) -> str:
    blob = str(text or "")
    if "第三阶段" in blob:
        return "第三阶段"
    if "第二阶段" in blob:
        return "第二阶段"
    if "第一阶段" in blob:
        return "第一阶段"
    return ""


def _is_constraint(rule: dict) -> bool:
    kind = str(rule.get("type") or "")
    return "约束" in kind or "ECL" in kind


def run(context: dict) -> dict:
    rules = context.get("rules")
    if not isinstance(rules, list) or not rules:
        return context
    facts = _enrich(context.get("facts") if isinstance(context.get("facts"), dict) else {})
    rows = []
    hits = []
    suggested = "正常"
    stage = "第一阶段"
    for rule in rules:
        if not isinstance(rule, dict):
            continue
        no = str(rule.get("ruleNo") or rule.get("rule_no") or "")
        if not no:
            continue
        formula = str(rule.get("formula") or "")
        conditions = rule.get("conditions") if isinstance(rule.get("conditions"), list) else []
        hit_formula = _eval_formula(formula, facts)
        hit = hit_formula if hit_formula is not None else _eval_conditions(conditions, facts)
        outcome = rule.get("outcome") if isinstance(rule.get("outcome"), dict) else {}
        impact = str(outcome.get("conclusion") or rule.get("impact") or "")
        result = "命中" if hit else "未命中"
        rows.append({
            "ruleNo": no,
            "name": rule.get("name") or "",
            "result": result,
            "impact": impact or "—",
            "stage": outcome.get("stage") or "",
        })
        if not hit:
            continue
        hits.append(no)
        if _is_constraint(rule):
            floor = _floor_class(impact)
            if floor and TIER_RANK.get(floor, 0) > TIER_RANK.get(suggested, 0):
                suggested = floor
            next_stage = _floor_stage(impact) or str(outcome.get("stage") or "")
            if next_stage and STAGE_RANK.get(next_stage, 0) > STAGE_RANK.get(stage, 0):
                stage = next_stage
    context["result"] = {
        "hits": hits,
        "rules": rows,
        "suggestedClass": suggested,
        "suggestedStage": stage,
        "suggestion": ("下调至" if suggested != "正常" else "维持") + suggested + " / " + stage,
    }
    return context
