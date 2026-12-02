#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
PFU 终态迁移辅助脚本（Tony 2026-12-02 定）

用途：
  1) 把备份里"散落在 stageContent/notes 的 Rejected 手打文字"找出来，列出待补 PFU 的 bid；
  2) 把 46 条没有 PFU 的 bid 列出来，供 Tony 在 v2 里补开 PFU；
  3) 检查 PFU result 字段完整性（status/date/enteredAt），输出异常清单。

全程只读输入备份，不回写 BMS / 云端。输出报告到 stdout，可选 --out 写 JSON。
用法：
  python3 tools/migrate_pfu_result.py [backup.json] [--out report.json]
"""
import json, os, sys, glob

YEAR = 2026

def as_list(v):
    if isinstance(v, list): return v
    if isinstance(v, dict): return list(v.values())
    return []

def load(path):
    raw = json.load(open(path, encoding="utf-8"))
    return raw.get("bms_data", raw)

def norm(s):
    return str(s or "").strip().lower()

def main():
    proj = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    raw_dir = os.path.join(proj, "data", "raw")
    if len(sys.argv) > 1 and not sys.argv[1].startswith("--"):
        src = sys.argv[1]
    else:
        fs = sorted(glob.glob(os.path.join(raw_dir, "BMS_Full_Backup_*.json")),
                    key=os.path.getmtime, reverse=True)
        if not fs:
            print("no backup found"); return 1
        src = fs[0]
    data = load(src)

    bids = as_list(data.get("bids"))
    pf = as_list(data.get("projectTracking"))
    pf_names = set(norm(p.get("name")) for p in pf)
    pf_names |= set(norm(p.get("filledFromBid")) for p in pf)

    # 1) 没 PFU 的 bid
    missing = []
    for b in bids:
        name = str(b.get("projectName") or b.get("customerName") or "").strip()
        if norm(name) in pf_names: continue
        missing.append({"id": b.get("id"), "name": name,
                        "startDate": b.get("startDate"),
                        "category": b.get("category"),
                        "stageContent": b.get("stageContent")})

    # 2) 手打 Rejected 的 bid
    rejected = []
    for b in bids:
        blob = " ".join(str(b.get(k) or "") for k in
                        ("nextActionContent", "notes", "remark", "stageContent"))
        if "reject" in blob.lower() or "拒绝" in blob:
            rejected.append({"id": b.get("id"),
                             "name": str(b.get("projectName") or "").strip(),
                             "snippet": blob[:160]})

    # 3) PFU result 完整性
    incomplete = []
    STATUS = ("won", "lost", "cancelled", "canceled", "refused", "close")
    for p in pf:
        r = p.get("result") or {}
        st = norm(r.get("status"))
        if not st: continue
        issues = []
        if st not in STATUS: issues.append("unknown status=" + str(r.get("status")))
        if not r.get("date"): issues.append("no result.date")
        elif not r.get("enteredAt"): issues.append("no enteredAt (审计字段，旧记录可缺)")
        if issues:
            incomplete.append({"name": str(p.get("name") or "").strip(),
                               "status": r.get("status"), "date": r.get("date"),
                               "issues": issues})

    print("source:", os.path.basename(src))
    print("bids=%d  PFU=%d" % (len(bids), len(pf)))
    print("\n[1] bid 没有对应 PFU（%d 条，需 Tony 在 v2 补开 PFU）：" % len(missing))
    for m in missing:
        print("  - %-40s cat=%s start=%s stage=%s" %
              (m["name"][:40], m["category"], m["startDate"], m["stageContent"]))
    print("\n[2] 手打 Rejected 的 bid（%d 条，需 Tony 定 Refuse）：" % len(rejected))
    for r in rejected:
        print("  - %s :: %s" % (r["name"], r["snippet"]))
    print("\n[3] PFU result 字段异常（%d 条）：" % len(incomplete))
    for r in incomplete:
        print("  - %-38s %-10s %s | %s" %
              (r["name"][:38], r["status"], r["date"], "; ".join(r["issues"])))

    if "--out" in sys.argv:
        out = sys.argv[sys.argv.index("--out") + 1]
        json.dump({"source": os.path.basename(src), "missingPFU": missing,
                   "rejectedBids": rejected, "incompleteResults": incomplete},
                  open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
        print("\nreport ->", out)
    return 0

if __name__ == "__main__":
    sys.exit(main())
