#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
BMS v2 → Sales Target 2026 快照转换器

单向数据流：data/raw/BMS_Full_Backup_*.json  →  data/sales-target-2026.json (+ .js)

用法：
    python3 tools/build_snapshot.py                      # 自动挑 data/raw 里最新的备份
    python3 tools/build_snapshot.py <input.json>         # 指定输入
    python3 tools/build_snapshot.py <input> <out.json>   # 指定输出

设计原则：
1. 只读输入，永不回写 BMS。
2. 算不出的就留 null，不编数字（页面显示空状态）。
3. 归季口径集中在 QUARTER_RULES，改口径只改这里。
"""

import json
import os
import re
import sys
import glob
from datetime import datetime

YEAR = 2026

# ─────────────────────────────────────────────────────────────
# 口径定义（唯一真相源，改口径只改这里）
# ─────────────────────────────────────────────────────────────
# 目标值默认（兜底）。2026-12-11 起真实值从 Firestore settings/targets 读：
#   python3 tools/sync_targets.py     # 拉云端 → data/targets.json
# 本脚本启动时会用 data/targets.json 覆盖下面这组默认值（若存在）。
# BMS v2 的 Annual Target 页读的是同一份云端文档，两边不会各说各话。
DEFAULT_TARGETS = {
    "revenue": 1400.0,      # B VND，公司年度目标
    "sales": 250.0,         # B VND，业务部年度目标
    "bidA": 16,             # 投标 A（公司）
    "bidB": 16,             # 投标 B（业务部）
    "newContacts": 160,
    "events": 14,
    "bms": 100,             # 百分比
    "interactions": 600,
}
TARGETS = dict(DEFAULT_TARGETS)

# 季度营收目标：云端 revenueQuarters 给了就用，否则年均分
REVENUE_QUARTERS = None


def load_targets(proj):
    """用 data/targets.json（由 sync_targets.py 从云端拉取）覆盖默认目标。

    文件缺失、损坏、字段类型不对 —— 一律退回默认值，绝不让快照构建失败。
    只有正数才被接受：0 或负数会让后面的百分比除零。
    """
    global REVENUE_QUARTERS
    path = os.path.join(proj, "data", "targets.json")
    if not os.path.exists(path):
        return "defaults (no data/targets.json)"
    try:
        with open(path, "r", encoding="utf-8") as f:
            doc = json.load(f)
    except Exception as e:
        return "defaults (data/targets.json unreadable: %s)" % e

    changed = []
    for k in DEFAULT_TARGETS:
        v = doc.get(k)
        if isinstance(v, (int, float)) and not isinstance(v, bool) and v > 0:
            if TARGETS[k] != v:
                changed.append("%s: %s→%s" % (k, TARGETS[k], v))
            TARGETS[k] = v
    rq = doc.get("revenueQuarters")
    if (isinstance(rq, list) and len(rq) == 4
            and all(isinstance(x, (int, float)) and not isinstance(x, bool) and x > 0 for x in rq)):
        REVENUE_QUARTERS = [float(x) for x in rq]
    return "data/targets.json" + ((" (" + ", ".join(changed) + ")") if changed else " (no change)")


def revenue_quarter_targets():
    if REVENUE_QUARTERS and len(REVENUE_QUARTERS) == 4:
        return list(REVENUE_QUARTERS)
    return [TARGETS["revenue"] / 4.0] * 4


# 互动基数：follow v2 Summary 页口径（index.html:3760: 125 + projInteractCount）
# v2 写死 +125 且无季度归属；Tony 决定把它拆进 Q1/Q2（Q1=63、Q2=62，合计 125），
# Q3/Q4 仍按真实 interactionDate 归季统计。改这里要同步改 index.html 的注脚。
INTERACTION_BASE = [63, 62, 0, 0]

# MGD BMS System 百分比：Tony 2026-12-02 拍板手动录入，Q1/Q2 沿用 v2 demo 原值，Q3/Q4 用 Tony 给的值
# 线上/大屏均无真实数据源（v2 index.html:1710 写死 {Q1:25,Q2:10}，无 syncBms 函数）
BMS_QUARTERLY = [25, 10, 70, 95]

# 收入归季：计划日 → 实际中标日 → 投标起始日（三级兜底）
# 修复 v2 的 bug：v2 只用计划日 + 投标起始日，导致 TAVADA PHARMA 119.5B 被丢弃
REVENUE_QUARTER_FALLBACK = ("target", "result.date", "bid.startDate")

# 投标口径：Tony 2026-12-02 定，跟 v2 完全一致 —— 只数 stageContent 含 Bidding/投标中 的
# （v2 index.html:2605：sc.indexOf('Bidding')>-1 || sc.indexOf('投标中')>-1）
BID_REQUIRED_STAGE = ("bidding", "投标中")

# 排除项目（Tony 2026-12-15 定）：这些项目不在大屏任何口径里展示。
# 匹配 projectTracking.name（去掉首尾空格后精确匹配），同时从 revenue.deals 与 outcomes 移除。
# Sembcorp VSIP3 SMS 是 Tony 要求拿掉的项目（原 Won 2.9B，05 Oct 2026）。
# 注意：只影响本大屏的展示口径，不改 BMS v2 一行数据。
# ⏸ 暂时为空：Tony 2026-12-16 要求「one by one」，VSIP3/SMS 排除留到 item 2 确认后再启用
# （原值 ("Sembcorp VSIP3 SMS",) 已备份，见 backups/*.bak.20261215-134759）
EXCLUDED_PROJECTS = ()

# 「金额不计营收」（Tony 2026-12-16 定）：这些中标保留 Won，但金额清空、显示 N/A。
# key = projectTracking.name。
AMOUNT_HIDDEN_PROJECTS = ("HaLan Fertilizer", "Sembcorp VSIP3 SMS")

# 「仅设计合同」标注：只有 HaLan 是 Design Pkg，Sembcorp VSIP3 SMS 是防火墙系统，不能套这个标签。
# deal/proj 会带 flag='designOnly'，页面在中标表里显示「Design Pkg」注解。
DESIGN_ONLY_PROJECTS = ("HaLan Fertilizer",)

MONTH_MAP = {
    "jan": 1, "feb": 2, "mar": 3, "apr": 4, "may": 5, "jun": 6,
    "jul": 7, "aug": 8, "sep": 9, "sept": 9, "oct": 10, "otc": 10,
    "nov": 11, "dec": 12,
}

QN = ["Q1", "Q2", "Q3", "Q4"]


# ─────────────────────────────────────────────────────────────
# 工具函数
# ─────────────────────────────────────────────────────────────
def _unwrap_firestore(value):
    """解 Firestore REST 的 {stringValue|mapValue|arrayValue} 包装。"""
    if isinstance(value, dict):
        if "mapValue" in value:
            return _unwrap_firestore(value["mapValue"].get("fields", {}))
        if "arrayValue" in value:
            return [_unwrap_firestore(v) for v in value["arrayValue"].get("values", [])]
        for t in ("stringValue", "integerValue", "doubleValue", "booleanValue",
                  "timestampValue", "nullValue"):
            if t in value:
                v = value[t]
                if t == "integerValue":
                    return int(v)
                if t == "doubleValue":
                    return float(v)
                return v
        return {k: _unwrap_firestore(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_unwrap_firestore(v) for v in value]
    return value


def load_source(path):
    """读取备份文件，兼容两种格式：{bms_data:...} / {fields:{data:...}} / 纯 data。"""
    with open(path, "r", encoding="utf-8") as f:
        raw = json.load(f)
    if isinstance(raw.get("bms_data"), dict):
        return raw["bms_data"]
    if isinstance(raw.get("fields"), dict) and "data" in raw["fields"]:
        return _unwrap_firestore(raw["fields"]["data"])
    if isinstance(raw.get("data"), dict):
        return _unwrap_firestore(raw["data"])
    return _unwrap_firestore(raw)


def as_list(v):
    """BMS 里集合有时是 list，有时是 {id: obj} 字典，统一成 list。"""
    if isinstance(v, list):
        return v
    if isinstance(v, dict):
        return list(v.values())
    return []


def month_of(text, year=YEAR):
    """把各种脏日期文本解析成月份号（1-12），解析不了返回 None。

    覆盖：'2026-04-22' / '15 Apr' / '05 April' / '15 MAy' / 'June 25' / '15 Otc' / '—'
    """
    if text is None:
        return None
    s = str(text).strip()
    if not s or s in ("—", "-", "N/A", "n/a"):
        return None

    # ISO 前缀
    m = re.match(r"^(\d{4})-(\d{2})", s)
    if m:
        y, mo = int(m.group(1)), int(m.group(2))
        return mo if (y == year and 1 <= mo <= 12) else None

    # 日 月：15 Apr / 05 April / 15 MAy / 15 Otc
    m = re.search(r"(\d{1,2})\s*[-/ ]?\s*([A-Za-z]{3,})", s)
    if m:
        mo = MONTH_MAP.get(m.group(2).lower()[:3]) or MONTH_MAP.get(m.group(2).lower()[:4])
        if mo:
            return mo

    # 月 日：June 25 / Apr 22
    m = re.search(r"([A-Za-z]{3,})\s*(\d{1,2})", s)
    if m:
        mo = MONTH_MAP.get(m.group(1).lower()[:3]) or MONTH_MAP.get(m.group(1).lower()[:4])
        if mo:
            return mo

    return None


def parse_amount(val):
    """把 estimatedValue 解析成 B VND（十亿）。解析不了返回 None。

    '88700000000'      → 88.7
    '90,000,000, Million' → None（脏值，不猜）
    '—' / ''           → None
    """
    if val is None:
        return None
    s = re.sub(r"[,\s]", "", str(val))
    if not re.fullmatch(r"\d+(\.\d+)?", s):
        return None
    n = float(s)
    if n <= 0:
        return None
    # 源数据单位是 VND，≥100 万按 VND 折算成 B
    if n >= 1_000_000:
        return round(n / 1e9, 2)
    return round(n, 2)


def quarter_of(month):
    if month is None:
        return None
    return "Q%d" % ((month - 1) // 3 + 1)


def dig(obj, dotted):
    """按 'result.date' 这种路径取嵌套值。"""
    cur = obj
    for part in dotted.split("."):
        if not isinstance(cur, dict):
            return None
        cur = cur.get(part)
    return cur


def iso_date(text, year=YEAR):
    """把 PFU result.date（'18 Sep 2026 · 16:20' / '2026-09-18'）解析成 YYYY-MM-DD。"""
    if text is None:
        return None
    s = str(text).split("·")[0].strip()
    m = re.match(r"^(\d{4})-(\d{2})-(\d{2})$", s)
    if m:
        return s if int(m.group(1)) == year else None
    m = re.match(r"^(\d{1,2})\s+([A-Za-z]{3,})\.?\s*(\d{4})?$", s)
    if m:
        mo = MONTH_MAP.get(m.group(2).lower()[:3]) or MONTH_MAP.get(m.group(2).lower()[:4])
        y = int(m.group(3)) if m.group(3) else year
        if mo and y == year:
            return "%04d-%02d-%02d" % (y, mo, int(m.group(1)))
    return None


def norm_category(v):
    c = str(v or "").strip().upper()
    return c if c in ("A", "B") else None


# ─────────────────────────────────────────────────────────────
# 各 KPI 计算
# ─────────────────────────────────────────────────────────────
def calc_revenue(data):
    """收入：PFU result.status = Won，按三级兜底归季。"""
    bids_by_name = {}
    for b in as_list(data.get("bids")):
        name = str(b.get("projectName") or "").strip()
        if name:
            bids_by_name[name] = b

    quarterly = {q: 0.0 for q in QN}
    deals = []
    dropped = []

    for p in as_list(data.get("projectTracking")):
        res = p.get("result") or {}
        if not str(res.get("status") or "").lower().startswith("won"):
            continue

        name = str(p.get("name") or "").strip()
        if name in EXCLUDED_PROJECTS:
            continue
        bid_key = str(p.get("filledFromBid") or "").strip()
        bid = bids_by_name.get(bid_key) or {}

        # 三级兜底
        month = None
        via = None
        for key in REVENUE_QUARTER_FALLBACK:
            if key == "target":
                cand = month_of(p.get("target"))
            elif key == "result.date":
                cand = month_of(res.get("date"))
            else:
                cand = month_of(bid.get("startDate"))
            if cand:
                month, via = cand, key
                break

        amount = parse_amount(bid.get("estimatedValue"))
        if amount is None:
            amount = parse_amount(p.get("estValue"))

        # 金额不计营收项目（Tony 2026-12-16 定）：HaLan + Sembcorp VSIP3 SMS 金额清空、显示 N/A
        if name in AMOUNT_HIDDEN_PROJECTS:
            amount = None

        q = quarter_of(month)
        if q:
            quarterly[q] += amount or 0.0

        deal = {
            "name": name,
            "amount": amount,
            "quarter": q,
            "month": month,
            "date": str(res.get("date") or "").split("·")[0].strip() or None,
            "via": via,
            "bid": bid_key or None,
        }
        if name in DESIGN_ONLY_PROJECTS:
            deal["flag"] = "designOnly"
        deals.append(deal)

        if q is None:
            dropped.append({"name": name, "reason": "三个日期都解析不出 2026 年内月份"})

    deals.sort(key=lambda d: (d["amount"] or -1), reverse=True)
    total = round(sum(quarterly.values()), 2)

    return {
        "quarterly": [round(quarterly[q], 2) for q in QN],
        "total": total,
        "target": TARGETS["revenue"],
        "pct": round(total / TARGETS["revenue"] * 100, 1) if TARGETS["revenue"] else None,
        "gap": round(TARGETS["revenue"] - total, 2),
        "targetQuarters": revenue_quarter_targets(),
        "count": len(deals),
        "deals": deals,
        "dropped": dropped,
    }


def calc_bids(data):
    """投标：跟 v2 同口径 —— 2026 年内起始、stageContent 含 Bidding/投标中，按 category A/B 分。"""
    q = {x: [0, 0] for x in QN}          # 跟 v2 一致：只数真正进入投标的
    q_all = {x: [0, 0] for x in QN}      # 保留：所有 2026 年内起始（含 Follow-up/Potential），供参考
    detail = {c: {x: [] for x in QN} for c in ("A", "B")}  # KPI 卡点击明细（口径与计数完全一致）
    for b in as_list(data.get("bids")):
        m = month_of(b.get("startDate"))
        if m is None:
            continue
        cat = norm_category(b.get("category"))
        if cat is None:
            continue
        idx = 0 if cat == "A" else 1
        qn = quarter_of(m)
        q_all[qn][idx] += 1
        stage = str(b.get("stageContent") or "").lower()
        if any(x in stage for x in BID_REQUIRED_STAGE):
            q[qn][idx] += 1
            detail[cat][qn].append({
                "name": str(b.get("projectName") or "").strip(),
                "customer": str(b.get("customerName") or "").strip(),
                "start": str(b.get("startDate") or "").strip(),
                "amount": parse_amount(b.get("estimatedValue")),
                "pic": str(b.get("personInCharge") or "").strip(),
                "stage": str(b.get("stageContent") or "").strip(),
            })

    return {
        "A": [q[x][0] for x in QN], "B": [q[x][1] for x in QN],
        "A_all": [q_all[x][0] for x in QN], "B_all": [q_all[x][1] for x in QN],
        "targetA": TARGETS["bidA"], "targetB": TARGETS["bidB"],
        "detail": detail,
    }


def calc_new_contacts(data):
    """新客户：customers.createdDate 归季。"""
    q = {x: 0 for x in QN}
    months = {}
    for c in as_list(data.get("customers")):
        m = month_of(c.get("createdDate"))
        if m is None:
            continue
        qn = quarter_of(m)
        q[qn] += 1
        months[m] = months.get(m, 0) + 1
    return {
        "quarterly": [q[x] for x in QN],
        "total": sum(q.values()),
        "target": TARGETS["newContacts"],
        "monthly": {str(k): v for k, v in sorted(months.items())},
    }


def calc_events(data):
    """商会活动：chambers.attendanceDate 归季。"""
    q = {x: 0 for x in QN}
    seen = set()
    dupes = []
    for c in as_list(data.get("chambers")):
        m = month_of(c.get("attendanceDate"))
        if m is None:
            continue
        # 去重：同一商会 + 同一日期只算一次
        key = (str(c.get("chamberName") or c.get("name") or "").strip().lower(),
               str(c.get("attendanceDate") or "").strip())
        if key in seen:
            dupes.append(key[0])
            continue
        seen.add(key)
        q[quarter_of(m)] += 1
    return {
        "quarterly": [q[x] for x in QN],
        "total": sum(q.values()),
        "target": TARGETS["events"],
        "duplicates": len(dupes),
    }


def calc_interactions(data):
    """客户互动：projects.interactionDate 归季，累加 interactionCount。"""
    q = {x: 0 for x in QN}
    recs = {x: 0 for x in QN}
    for p in as_list(data.get("projects")):
        m = month_of(p.get("interactionDate"))
        if m is None:
            continue
        qn = quarter_of(m)
        try:
            n = int(p.get("interactionCount") or 0)
        except (TypeError, ValueError):
            n = 0
        q[qn] += n
        recs[qn] += 1
    # 加上 v2 Summary 页的硬编码基数（拆进 Q1/Q2）
    for i in range(4):
        q[QN[i]] += INTERACTION_BASE[i]
    return {
        "quarterly": [q[x] for x in QN],
        "records": [recs[x] for x in QN],
        "base": INTERACTION_BASE[:],
        "total": sum(q.values()),
        "target": TARGETS["interactions"],
        "pct": round(sum(q.values()) / TARGETS["interactions"] * 100, 1),
    }


def calc_outcomes(data):
    """PFU 终态（Tony 2026-12-02 定：PFU 是项目生命周期唯一真相源）。

    终态四种：Won 中标 / Lost→Close 关闭 / Cancelled→Cancel 取消 / Refused→Refuse 拒绝(我方不做)。
    日期 = result.date（可手填，默认当天；enteredAt 是审计时刻，不参与归季）。
    关联：优先 bidRef（稳定 ID），回退 filledFromBid，再回退项目名去 bids 里找 category。
    """
    bids = as_list(data.get("bids"))
    by_id = {}
    by_name = {}
    for b in bids:
        bid_id = str(b.get("id") or "").strip()
        name = str(b.get("projectName") or b.get("customerName") or "").strip()
        if bid_id:
            by_id[bid_id] = b
        if name:
            by_name[name] = b

    STATUS_MAP = {
        "won": "Won", "lost": "Close", "closed": "Close",
        "cancelled": "Cancel", "canceled": "Cancel", "refused": "Refuse",
    }
    quarters = {s: [0, 0, 0, 0] for s in ("Won", "Close", "Cancel", "Refuse")}
    projects = []

    for p in as_list(data.get("projectTracking")):
        res = p.get("result") or {}
        st = STATUS_MAP.get(str(res.get("status") or "").strip().lower())
        if not st:
            continue
        if str(p.get("name") or "").strip() in EXCLUDED_PROJECTS:
            continue
        iso = iso_date(res.get("date"))
        mo = month_of(iso) if iso else None
        qn = quarter_of(mo)

        # 关联 bid → category
        bid_ref = str(p.get("bidRef") or "").strip()
        filled = str(p.get("filledFromBid") or "").strip()
        name = str(p.get("name") or "").strip()
        bid = by_id.get(bid_ref) or by_name.get(filled) or by_name.get(name) or {}
        cat = norm_category(bid.get("category"))

        if qn:
            quarters[st][QN.index(qn)] += 1
        proj = {
            "name": name,
            "status": st,
            "date": iso,
            "quarter": qn,
            "category": cat,
            "reason": str(res.get("reason") or "").strip() or None,
            "enteredAt": res.get("enteredAt") or None,
        }
        if name in DESIGN_ONLY_PROJECTS:
            proj["flag"] = "designOnly"
        projects.append(proj)

    projects.sort(key=lambda x: (x["date"] or "", x["name"]), reverse=True)
    return {
        "quarterly": quarters,
        "total": {s: sum(quarters[s]) for s in quarters},
        "projects": projects,
        "byQuarter": {q: [p for p in projects if p["quarter"] == q] for q in QN},
        "note": "PFU final result（Won/Close/Cancel/Refuse），按 result.date 归季；bidRef→filledFromBid→项目名 关联 bid 取 category",
    }


# ─────────────────────────────────────────────────────────────
# 组装
# ─────────────────────────────────────────────────────────────
def build_snapshot(data, source_path):
    revenue = calc_revenue(data)
    bids = calc_bids(data)
    contacts = calc_new_contacts(data)
    events = calc_events(data)
    inter = calc_interactions(data)
    outcomes = calc_outcomes(data)

    return {
        "meta": {
            "generatedAt": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            "year": YEAR,
            "source": os.path.basename(source_path),
            "sourcePath": os.path.abspath(source_path),
            "counts": {
                "bids": len(as_list(data.get("bids"))),
                "customers": len(as_list(data.get("customers"))),
                "projects": len(as_list(data.get("projects"))),
                "chambers": len(as_list(data.get("chambers"))),
                "projectTracking": len(as_list(data.get("projectTracking"))),
            },
            "rules": {
                "revenueQuarter": " → ".join(REVENUE_QUARTER_FALLBACK),
                "bidFilter": "跟 v2 一致：2026 年内起始 + stageContent 含 Bidding/投标中（A_all/B_all 保留全部起始投标供参考）",
                "outcomes": "PFU 终态是项目生命周期唯一真相源（Tony 2026-12-02 定）：Won/Close(Cancelled→Lost)/Cancel/Refuse 四类，按 result.date 归季",
                "interactions": "按 interactionDate 归季，累加 interactionCount + 基数125(Q1=63,Q2=62)，follow v2 Summary",
                "bms": "Tony 手动录入 Q1=25/Q2=10/Q3=70/Q4=95（无真实数据源）",
                "amountHidden": "Tony 2026-12-16 定：" + "、".join(AMOUNT_HIDDEN_PROJECTS) + " 金额不计营收、显示 N/A（仍保留 Won）",
                "designOnly": "Tony 2026-12-16 定：" + "、".join(DESIGN_ONLY_PROJECTS) + " 仅中标设计合同，中标表加 Design Pkg 注脚",
            },
        },
        "revenue": revenue,
        "bids": bids,
        "outcomes": outcomes,
        "newContacts": contacts,
        "events": events,
        "interactions": inter,
        "bms": {"target": TARGETS["bms"], "value": BMS_QUARTERLY[:],
                "note": "Tony 2026-12-02 手动录入 Q1=25/Q2=10/Q3=70/Q4=95（无真实数据源）"},
    }


def pick_latest_raw(raw_dir):
    files = sorted(glob.glob(os.path.join(raw_dir, "BMS_Full_Backup_*.json")),
                   key=os.path.getmtime, reverse=True)
    return files[0] if files else None


def stamp_html(proj, version):
    """给引用快照 JS 的 <script src> 加内容版本号，彻底绕开浏览器缓存。

    每次重建快照后用快照 JS 内容的 sha256 前 8 位作为 ?v=，写回 index.html。
    内容不变版本号不变（无无谓 diff）；内容一变版本号就变，
    浏览器立刻重新拉取，不再需要手动改日期或强刷。
    """
    import re
    pat = re.compile(r'(<script src="data/sales-target-2026\.js)(\?v=[^"]+)?(")', re.I)
    changed = []
    for name in ("index.html",):
        path = os.path.join(proj, name)
        if not os.path.exists(path):
            continue
        with open(path, "r", encoding="utf-8") as f:
            text = f.read()
        new, n = pat.subn(r'\g<1>?v=' + version + r'\g<3>', text)
        if n and new != text:
            with open(path, "w", encoding="utf-8") as f:
                f.write(new)
            changed.append("%s (%d ref)" % (name, n))
    return changed


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    proj = os.path.dirname(here)
    raw_dir = os.path.join(proj, "data", "raw")

    if len(sys.argv) > 1:
        src = sys.argv[1]
    else:
        src = pick_latest_raw(raw_dir)
        if not src:
            print("ERROR: data/raw/ 里没有 BMS_Full_Backup_*.json", file=sys.stderr)
            return 1

    out_json = sys.argv[2] if len(sys.argv) > 2 else os.path.join(proj, "data", "sales-target-2026.json")
    out_js = out_json.replace(".json", ".js")

    data = load_source(src)
    tsrc = load_targets(proj)
    snap = build_snapshot(data, src)

    os.makedirs(os.path.dirname(out_json), exist_ok=True)
    with open(out_json, "w", encoding="utf-8") as f:
        json.dump(snap, f, ensure_ascii=False, indent=2)
    with open(out_js, "w", encoding="utf-8") as f:
        f.write("window.__SALES_TARGET__ = ")
        json.dump(snap, f, ensure_ascii=False, separators=(",", ":"))
        f.write(";\n")

    # 内容哈希版本号 -> 写回 HTML 的 <script src>，彻底绕开浏览器缓存
    import hashlib
    with open(out_js, "rb") as f:
        version = hashlib.sha256(f.read()).hexdigest()[:8]
    stamped = stamp_html(proj, version)

    r = snap["revenue"]
    print("source  :", os.path.basename(src))
    print("targets :", tsrc)
    print("output  :", out_json)
    print("cache v :", version, ("stamped " + ", ".join(stamped)) if stamped else "(already current)")
    print("revenue : %.1f B / %.0f B  (%.1f%%)  缺口 %.1f B"
          % (r["total"], r["target"], r["pct"], r["gap"]))
    print("quarter :", "  ".join("%s=%.1f" % (QN[i], r["quarterly"][i]) for i in range(4)))
    print("deals   : %d 笔" % r["count"])
    if r["dropped"]:
        print("DROPPED :", [d["name"] for d in r["dropped"]])
    print("bids    : A %s  B %s" % (snap["bids"]["A"], snap["bids"]["B"]))
    oc = snap["outcomes"]
    print("PFU out : Won %s  Close %s  Cancel %s  Refuse %s"
          % (oc["quarterly"]["Won"], oc["quarterly"]["Close"],
             oc["quarterly"]["Cancel"], oc["quarterly"]["Refuse"]))
    print("contacts: %s  total %d" % (snap["newContacts"]["quarterly"], snap["newContacts"]["total"]))
    print("events  : %s  total %d" % (snap["events"]["quarterly"], snap["events"]["total"]))
    print("interact: %s  total %d" % (snap["interactions"]["quarterly"], snap["interactions"]["total"]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
