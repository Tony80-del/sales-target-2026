#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""对账：同一份原始数据，Python(build_snapshot) 与 JS(lib/live-sync.js) 输出必须逐字节一致。

用法：
    python3 tools/reconcile.py [data/raw/<backup.json>]

两份实现都是 BMS **v2** 口径。若改了任一边的口径，必须跑本脚本确认一致。
"""
import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import build_snapshot as b  # noqa: E402


def meta_info(src):
    """两边用完全相同的 meta 值，避免 generatedAt/source 差异干扰对账。"""
    return {
        "generatedAt": "2000-01-01 00:00:00",
        "source": os.path.basename(src),
        "sourcePath": os.path.abspath(src),
    }


def js_snapshot(data, mi):
    """用 Node 跑 JS 转换器，输出 JSON。"""
    script = os.path.join(PROJ, "lib", "live-sync.js")
    node_code = (
        "var api=require(%s);"
        "var fs=require('fs');"
        "var data=JSON.parse(fs.readFileSync(0,'utf8'));"
        "var mi=JSON.parse(process.argv[1]);"
        "process.stdout.write(JSON.stringify(api.transform(data,mi)));"
    ) % json.dumps(script)
    p = subprocess.run(
        ["node", "-e", node_code, json.dumps(mi)],
        input=json.dumps(data), text=True, capture_output=True,
    )
    if p.returncode:
        sys.exit("JS transform failed: " + p.stderr)
    return json.loads(p.stdout)


def norm(obj):
    """把浮点统一到 2 位（避免 JS 浮点与 Python round 的末位差），并忽略 note/文案/live 标记字段。"""
    if isinstance(obj, dict):
        return {k: norm(v) for k, v in obj.items()
                if k not in ("note", "rules", "generatedAt", "source", "sourcePath", "live")}
    if isinstance(obj, list):
        return [norm(v) for v in obj]
    if isinstance(obj, float):
        return round(obj, 2)
    if isinstance(obj, int) and not isinstance(obj, bool):
        return float(obj)  # JS 不区分 int/float，统一成 float 比较
    return obj


def walk_diff(a, b, path=""):
    diffs = []
    if type(a) != type(b):
        return ["%s: type %s vs %s" % (path, type(a).__name__, type(b).__name__)]
    if isinstance(a, dict):
        for k in sorted(set(a) | set(b)):
            if k not in a: diffs.append("%s.%s missing in PY" % (path, k))
            elif k not in b: diffs.append("%s.%s missing in JS" % (path, k))
            else: diffs += walk_diff(a[k], b[k], path + "." + k)
    elif isinstance(a, list):
        if len(a) != len(b):
            diffs.append("%s: len %d vs %d" % (path, len(a), len(b)))
        for i, (x, y) in enumerate(zip(a, b)):
            diffs += walk_diff(x, y, "%s[%d]" % (path, i))
    elif a != b:
        diffs.append("%s: %r vs %r" % (path, a, b))
    return diffs


def main():
    src = sys.argv[1] if len(sys.argv) > 1 else b.pick_latest_raw(os.path.join(PROJ, "data", "raw"))
    if not src or not os.path.isfile(src):
        sys.exit("no source backup found")
    mi = meta_info(src)
    data = b.load_source(src)
    py = norm(b.build_snapshot(data, src))
    js = norm(js_snapshot(data, mi))
    diffs = walk_diff(py, js)
    print("source :", os.path.basename(src))
    print("PY keys :", sorted(py.keys()))
    if diffs:
        print("DIFFS (%d):" % len(diffs))
        for d in diffs[:40]:
            print("  ", d)
        sys.exit(1)
    print("OK: Python 与 JS 口径逐项一致（忽略 note/文案/时间戳）")
    # 关键指标快照，便于人工核对
    for k in ("revenue", "bids", "outcomes", "newContacts", "events", "interactions"):
        v = js[k]
        if k == "revenue": print("  revenue quarterly:", v["quarterly"], "total", v["total"])
        elif k == "bids": print("  bids A/B:", v["A"], v["B"])
        elif k == "outcomes": print("  outcomes:", {x: v["quarterly"][x] for x in ("Won","Close","Cancel","Refuse")})
        elif k == "interactions": print("  interactions:", v["quarterly"], "total", v["total"])
        else: print("  %s quarterly: %s" % (k, v["quarterly"]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
