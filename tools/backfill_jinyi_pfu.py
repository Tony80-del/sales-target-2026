#!/usr/bin/env python3
"""一次性补录 JINYI VIETNAM FACTORY 的 PFU 终态（Tony 2026-12-02 授权）。

该 bid 的 stageContent = "Cancelled / 已取消"、startDate = 2026-04-14，但 v2 里没有
对应 PFU，导致大屏终态面板少一条 Cancel(Q2)。

安全设计：
  * 默认 dry-run，只有 --apply 才写云端；
  * 写前把完整 master 备份到 backups/；
  * 写前后都校验：JINYI bid 存在且 Cancelled、没有同名/同 filledFromBid 的 PFU；
  * 用 updateMask.fieldPaths=data 只覆盖 data 字段（否则整文档被清空）。

用法：
  python3 tools/backfill_jinyi_pfu.py            # 只看会做什么
  python3 tools/backfill_jinyi_pfu.py --apply    # 真正写入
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
    req = urllib.request.Request(
        url, data=data, method=method, headers={"Content-Type": "application/json"}
    )
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


def get_master():
    return unwrap(http(MASTER_URL)["fields"]["data"])


def patch_master(data):
    url = MASTER_URL + "&updateMask.fieldPaths=data"
    http(url, method="PATCH", body={"fields": {"data": wrap(data)}})


def now_vn():
    tz = datetime.timezone(datetime.timedelta(hours=7))
    return datetime.datetime.now(tz)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--apply", action="store_true", help="actually write to Firestore")
    args = ap.parse_args()

    data = get_master()
    bids = data.get("bids") or []
    pt = data.get("projectTracking") or []

    # 1. find the bid, exact by projectName
    bid = None
    for b in bids:
        if str(b.get("projectName") or "").strip().upper() == "JINYI VIETNAM FACTORY":
            bid = b
            break
    if not bid:
        sys.exit("ABORT: JINYI VIETNAM FACTORY bid not found")
    stage = str(bid.get("stageContent") or "")
    if "cancel" not in stage.lower() and "取消" not in stage:
        sys.exit(f"ABORT: bid stageContent is not Cancelled: {stage!r}")

    # 2. guard against duplicate PFU
    for p in pt:
        blob = " ".join(
            str(p.get(k) or "") for k in ("name", "filledFromBid", "ref", "client")
        ).upper()
        if "JINYI" in blob:
            sys.exit(
                f"ABORT: PFU already exists: {p.get('id')} {p.get('name')} "
                f"filledFromBid={p.get('filledFromBid')}"
            )

    bid_name = str(bid.get("projectName") or "").strip()
    date_iso = str(bid.get("startDate") or "").strip()  # 2026-04-14 -> Q2
    if len(date_iso) != 10:
        sys.exit(f"ABORT: bad bid startDate {date_iso!r}")
    now = now_vn()
    new_id = "P" + str(int(now.timestamp() * 1000))
    entered = now.strftime("%d %b %Y · %H:%M")
    new_pfu = {
        "id": new_id,
        "name": bid_name,
        "client": str(bid.get("customerName") or "").strip(),
        "ref": "",
        "filledFromBid": bid_name,
        "bidRef": str(bid.get("id") or ""),
        "type": "",
        "stage": "Result",
        "badge": "Result",
        "badgeCls": "gray",
        "estValue": str(bid.get("estimatedValue") or ""),
        "landArea": str(bid.get("landArea") or ""),
        "pic": str(bid.get("personInCharge") or "").strip(),
        "start": date_iso,
        "target": "—",
        "progress": 100,
        "tasks": [],
        "log": [
            {
                "date": entered,
                "type": "g",
                "stage": "Result",
                "title": "PFU backfilled from cancelled bid (by agent, Tony approved)",
                "note": "bid.stageContent=Cancelled / 已取消; date from bid.startDate",
            }
        ],
        "stageStatus": {
            s: ("Completed" if i < 5 else "In Progress")
            for i, s in enumerate(
                [
                    "Project Info collection",
                    "PQ",
                    "Bidding",
                    "Reviewing",
                    "Negotiation",
                    "Result",
                ]
            )
        },
        "stageDone": {},
        "result": {
            "status": "Cancelled",
            "reason": "Cancelled in bid list (backfilled)",
            "date": date_iso,
            "enteredAt": entered,
        },
    }

    print("=== PLANNED WRITE ===")
    print(json.dumps(new_pfu, ensure_ascii=False, indent=2))
    print(f"\nPFUs before: {len(pt)}; after: {len(pt) + 1}")
    print(f"Expected outcome change: Cancel Q2 +1 (date {date_iso})")
    if not args.apply:
        print("\nDRY RUN only. Re-run with --apply to write.")
        return

    os.makedirs(BACKUP_DIR, exist_ok=True)
    stamp = now.strftime("%Y%m%d-%H%M%S")
    backup = os.path.join(BACKUP_DIR, f"master_PRE-JINYI-PFU-{stamp}.json")
    with open(backup, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    print(f"\nBackup written: {backup} ({os.path.getsize(backup)} bytes)")

    pt.insert(0, new_pfu)
    data["projectTracking"] = pt
    patch_master(data)

    # readback
    after = get_master()
    found = [
        p
        for p in (after.get("projectTracking") or [])
        if p.get("id") == new_id
    ]
    if len(found) != 1:
        sys.exit(f"READBACK FAIL: expected 1 PFU with id={new_id}, got {len(found)}")
    got = found[0]
    assert got.get("result", {}).get("status") == "Cancelled"
    assert got.get("result", {}).get("date") == date_iso
    print(f"READBACK OK: {got['name']} {got['result']}")
    print(f"PFUs after: {len(after.get('projectTracking') or [])}")


if __name__ == "__main__":
    main()
