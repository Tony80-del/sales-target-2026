#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
BMS v2 → Sales Target 2026 目标同步器

把 Firestore `settings/targets`（BMS v2 Annual Target 页编辑的那份文档）
拉到本地 data/targets.json，供 build_snapshot.py 使用。

用法：
    python3 tools/sync_targets.py            # 拉云端 → data/targets.json
    python3 tools/sync_targets.py --dry-run  # 只打印，不写文件
    python3 tools/sync_targets.py --clear    # 删掉本地缓存，回退默认目标

设计原则：
1. **只读**云端，永不回写 BMS。
2. 目标文档是**可选**的：404 / 网络失败 / 字段不合法 —— 一律保留默认值并
   以非 0 退出码提示，但**不覆盖**已有的 data/targets.json（避免一次网络抖动
   就把好数据换成默认值）。
3. 只接受正数。0 / 负数 / 字符串一律丢弃 —— 它们会让百分比除零或算出负缺口。
"""

import json
import os
import sys
import urllib.request
import urllib.error

PROJECT = "mgd-bms-v2"
DOC = "settings/targets"
KEY = os.environ.get("V2_FB_KEY", "AIzaSyDTCYDyKei8c1hohnqKgbhEtwg7Ghl_dHY")
URL = ("https://firestore.googleapis.com/v1/projects/%s/databases/(default)/documents/%s?key=%s"
       % (PROJECT, DOC, KEY))

# 与 build_snapshot.py 的 DEFAULT_TARGETS 保持一致
NUM_KEYS = ["revenue", "sales", "bidA", "bidB", "newContacts", "events", "bms", "interactions"]


def unwrap(value):
    """Firestore REST 值 → Python 原生值（与 build_snapshot._unwrap_firestore 同口径）。"""
    if isinstance(value, dict):
        if "mapValue" in value:
            return unwrap(value["mapValue"].get("fields", {}))
        if "arrayValue" in value:
            return [unwrap(v) for v in value["arrayValue"].get("values", [])]
        for k in ("stringValue", "booleanValue", "timestampValue", "nullValue"):
            if k in value:
                return value[k]
        if "integerValue" in value:
            return int(value["integerValue"])
        if "doubleValue" in value:
            return float(value["doubleValue"])
        return {k: unwrap(v) for k, v in value.items()}
    if isinstance(value, list):
        return [unwrap(v) for v in value]
    return value


def fetch():
    """返回 (doc_dict, error_str)。网络/HTTP 错误都折成 error_str，不抛。"""
    try:
        req = urllib.request.Request(URL, headers={"Cache-Control": "no-cache"})
        with urllib.request.urlopen(req, timeout=20) as r:
            raw = json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return None, "settings/targets 不存在（BMS v2 里还没编辑过目标）"
        return None, "HTTP %s %s" % (e.code, e.reason)
    except Exception as e:
        return None, "网络失败: %s" % e
    return unwrap(raw.get("fields", {})), None


def sanitize(doc):
    """只留合法字段；返回 (clean, dropped)。"""
    clean, dropped = {}, []
    for k in NUM_KEYS:
        v = doc.get(k)
        if isinstance(v, bool) or not isinstance(v, (int, float)):
            if v is not None:
                dropped.append("%s=%r (非数字)" % (k, v))
            continue
        if v <= 0:
            dropped.append("%s=%r (非正数)" % (k, v))
            continue
        clean[k] = v
    rq = doc.get("revenueQuarters")
    if isinstance(rq, list) and len(rq) == 4:
        ok = [x for x in rq
              if isinstance(x, (int, float)) and not isinstance(x, bool) and x > 0]
        if len(ok) == 4:
            clean["revenueQuarters"] = [float(x) for x in ok]
        else:
            dropped.append("revenueQuarters=%r (含非法值)" % (rq,))
    elif rq is not None:
        dropped.append("revenueQuarters=%r (不是 4 个)" % (rq,))
    if isinstance(doc.get("year"), int):
        clean["year"] = doc["year"]
    return clean, dropped


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    proj = os.path.dirname(here)
    out = os.path.join(proj, "data", "targets.json")

    if "--clear" in sys.argv:
        if os.path.exists(out):
            os.remove(out)
            print("已删除", out, "→ build_snapshot.py 将使用内置默认目标")
        else:
            print("没有本地缓存，无需清理")
        return 0

    doc, err = fetch()
    if err:
        print("警告:", err, file=sys.stderr)
        print("→ 保留现有 data/targets.json（若有），否则用内置默认值", file=sys.stderr)
        return 1

    clean, dropped = sanitize(doc or {})
    if dropped:
        print("忽略字段:", "; ".join(dropped), file=sys.stderr)
    if not clean:
        print("警告: 目标文档里没有任何合法字段", file=sys.stderr)
        return 1

    if "--dry-run" in sys.argv:
        print(json.dumps(clean, ensure_ascii=False, indent=2))
        return 0

    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, "w", encoding="utf-8") as f:
        json.dump(clean, f, ensure_ascii=False, indent=2)
        f.write("\n")

    print("已写入", out)
    for k in NUM_KEYS:
        if k in clean:
            print("  %-13s %s" % (k, clean[k]))
    if "revenueQuarters" in clean:
        print("  %-13s %s" % ("revenueQuarters", clean["revenueQuarters"]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
