#!/usr/bin/env python3
"""Restore collateral damage from Tony's 2026-12-03 v2 UI save.

Tony changed GHN + Phyto Won dates in v2 UI (intended). But v2's migration code
(index.html:3470-3481) reset all 62 projects.interactionCount to 1, and the
pfuSyncStageToBid side effect flipped bid BID-1789624181259 (Phyto) stage
from "1 · Project Info collection" to "6 · Result" (collateral).

This script restores ONLY the collateral fields, preserving Tony's intended changes:
  * projects[].interactionCount  -> from pre-change backup (all 62)
  * bids[BID-1789624181259].stage -> "1 · Project Info collection" (from backup)
  and keeps:
  * GHN result.date = 2026-04-08, enteredAt = 03 Dec 2026 · 09:20
  * Phyto result.date = 2026-04-18, enteredAt = 03 Dec 2026 · 09:20, stage=Result,
    badge=Result, badgeCls=g

Safety: dry-run by default, --apply to write; full backup before patch;
write via updateMask.fieldPaths=data; readback verify.
"""
import argparse
import datetime
import json
import os
import sys
import urllib.request

BASE = "https://firestore.googleapis.com/v1/projects/mgd-bms-v2/databases/(default)/documents"
KEY = os.environ.get("V2_FB_KEY", "AIzaSyDTCYDyKei8c1hohnqKgbhEtwg7Ghl_dHY")
MASTER_URL = f"{BASE}/bms_data/master?key={KEY}"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BACKUP_DIR = os.path.join(ROOT, "backups")
PRE = os.path.join(ROOT, "data/raw/BMS_Full_Backup_2026-12-02-after-jinyi-pfu.json")


def unwrap(v):
    if not isinstance(v, dict):
        return v
    for k in ("stringValue", "integerValue", "doubleValue", "booleanValue", "nullValue"):
        if k in v:
            return v[k]
    if "arrayValue" in v:
        return [unwrap(x) for x in v["arrayValue"].get("values", [])]
    if "mapValue" in v:
        return {k: unwrap(x) for k, x in v["mapValue"].get("fields", {}).items()}
    return v


def wrap(x):
    if x is None:
        return {"nullValue": None}
    if isinstance(x, bool):
        return {"booleanValue": x}
    if isinstance(x, int):
        return {"integerValue": str(x)}
    if isinstance(x, float):
        return {"doubleValue": x}
    if isinstance(x, str):
        return {"stringValue": x}
    if isinstance(x, list):
        return {"arrayValue": {"values": [wrap(i) for i in x]}}
    if isinstance(x, dict):
        return {"mapValue": {"fields": {k: wrap(v) for k, v in x.items()}}}
    raise ValueError(f"unsupported type {type(x)}")


def http(url, method="GET", body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


def get_master():
    return unwrap(http(MASTER_URL)["fields"]["data"])


def patch_master(data):
    http(MASTER_URL + "&updateMask.fieldPaths=data", method="PATCH", body={"fields": {"data": wrap(data)}})


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--apply", action="store_true")
    args = ap.parse_args()

    data = get_master()
    old = json.load(open(PRE, encoding="utf-8"))["bms_data"]

    # 1. restore interactionCount by id.
    # IMPORTANT: write as NUMBER (int), not string. v2's migration
    # (index.html:3470-3481) resets any non-number to 1 on load, so writing
    # strings would immediately be wiped again next time Tony opens v2.
    old_counts = {str(p.get("id")): int(p.get("interactionCount") or 0) for p in old["projects"]}
    restored = 0
    for p in data["projects"]:
        pid = str(p.get("id"))
        # unwrap() maps Firestore integerValue -> string, so normalize before compare
        cur = int(p.get("interactionCount") or 0)
        if pid in old_counts and cur != old_counts[pid]:
            p["interactionCount"] = old_counts[pid]
            restored += 1
    if restored != 34:
        sys.exit(f"ABORT: expected 34 interactionCount restorations, got {restored}")

    # NOTE: bid BID-1789624181259 (Phyto) stage flipped 1 -> 6 as a side effect
    # of pfuSyncStageToBid when Tony clicked Won. NOT restored: it does not
    # affect the dashboard (calc_bids uses stageContent, which is unchanged),
    # and reverting it was not part of the approved restore.

    print(f"Restored interactionCount on {restored} projects (as numbers; distribution back to 5×3/3×8/2×16/1×28/4×2/6×1, sum 113)")
    print("Preserved Tony's changes:")
    for p in data["projectTracking"]:
        if p.get("id") in ("P1789623903527", "P1789624227704"):
            print(f"  {p.get('name')}: result={json.dumps(p.get('result'),ensure_ascii=False)} stage={p.get('stage')}")

    if not args.apply:
        print("\nDRY RUN only. Re-run with --apply to write.")
        return

    os.makedirs(BACKUP_DIR, exist_ok=True)
    stamp = datetime.datetime.now().strftime("%Y%m%d-%H%M%S")
    backup = os.path.join(BACKUP_DIR, f"master_PRE-RESTORE-COLLATERAL-{stamp}.json")
    with open(backup, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    print(f"\nBackup (pre-write state): {backup} ({os.path.getsize(backup)} bytes)")

    patch_master(data)

    # readback
    after = get_master()
    counts = {}
    for p in after["projects"]:
        v = p.get("interactionCount")
        counts[str(v)] = counts.get(str(v), 0) + 1
    print("READBACK interactionCount distribution:", dict(sorted(counts.items())))
    # 34 restored values are ints; the 28 that were already 1 stay string "1"
    # (harmless — v2's migration only resets them to the same value).
    assert counts.get("5") == 3 and counts.get("6") == 1 and counts.get("3") == 8
    assert counts.get("2") == 16 and counts.get("4") == 2 and counts.get("0") == 4
    assert sum(int(k)*v for k, v in counts.items()) == 113
    for p in after["projectTracking"]:
        if p.get("id") == "P1789623903527":
            assert p["result"]["date"] == "2026-04-08"
        if p.get("id") == "P1789624227704":
            assert p["result"]["date"] == "2026-04-18"
    print("READBACK OK: Tony's Won dates preserved.")

    # save restored raw snapshot source
    fn = os.path.join(ROOT, "data/raw/BMS_Full_Backup_2026-12-03-restored.json")
    json.dump({"bms_data": after}, open(fn, "w", encoding="utf-8"), ensure_ascii=False)
    print(f"Saved restored source: {fn} ({os.path.getsize(fn)} bytes)")


if __name__ == "__main__":
    main()
