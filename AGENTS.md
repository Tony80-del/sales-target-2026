# AGENTS.md — MGD Sales Target 2026 工作规矩

> 这是一个**独立项目**，与 `mgd-bms-v2`、`数据大屏项目` 都是两码事。
> 接手前先读 `PROJECT.md`，再读本文件。

## 硬规则（不可协商）

1. **绝不修改 BMS v2 任何文件。** v2 是生产系统（`~/Desktop/mgd-bms-v2/`），本项目的任何需求都不许去改它。
2. **绝不直连 Firestore / Firebase。** 不引入 firebase SDK，不复制 `firebaseConfig`，不在代码里写 apiKey。
3. **数据只走单向通道：** v2 导出备份 → `data/raw/` → `tools/build_snapshot.py` → `data/sales-target-2026.json` → `index.html`。不许反向写回。
4. **`data/raw/` 只读。** 那是原始备份，永远不编辑、不手工修补。脏数据在 `build_snapshot.py` 里归一化。
5. **算不出来就显示空，绝不编数字。** 缺金额显示「金额未填」，缺记录显示「—」。宁可难看，不许假。
6. **不擅自 commit / push。** 本项目目前无 git，将来建了也一样。
7. **改 `index.html` 前先备份**到 `backups/`，文件名带时间戳。

## 软规则

- 单文件 `index.html` 约 700 行，用 `grep -n` 定位再读局部。
- 双语（中文 / EN）文案要两边一起改。
- 改口径（目标值、归季规则、投标筛选）**只改 `tools/build_snapshot.py` 顶部的常量区**，不要散落在页面里。
- 改完必须跑：`python3 tools/build_snapshot.py` + headless Chrome 截图确认。
- 视觉基准：`shots/概念稿-v1.png`。改动后如果偏离这个观感，说明改错了。

## 与 BMS v2 的边界速查

| 事项 | BMS v2 | 本项目 |
|---|---|---|
| 数据录入 | ✅ 唯一入口 | ❌ 只读 |
| 数据存储 | Firestore `bms_data/master` | 本地 JSON 快照 |
| 页面 | v2 内部 Annual Target 页 | 独立 `index.html` |
| 目标数字 | 硬编码 `ANCHOR`/`COMPARE` | `build_snapshot.py` 的 `TARGETS` |
| 归季逻辑 | `resolveProj()`（有 bug） | `REVENUE_QUARTER_FALLBACK`（已修） |

## 已知的 v2 bug（本项目已绕过，但 v2 里还在）

1. **`resolveProj()` 丢弃 TAVADA PHARMA 119.5 B** — 因为它在 Bid Tracking 的 `startDate` 是 `2025-11-17`，v2 只认 2026 年日期，导致 `resMo`/`startMo` 全 null → `return null`。
2. **收入按计划日归季而非实际中标日** — GHN 200 B（9/18 中标）被算进 Q2，SLP 580 B 也是。
3. **`ACH.bms` 与 `ACH.customerInteractions` 是种子值** — 没有任何 sync 函数更新它们。
4. **`renderQuarter()` 是死代码** — 从未被调用，引用的 DOM id 全部不存在。

本项目用 `REVENUE_QUARTER_FALLBACK = ("target", "result.date", "bid.startDate")` 三级兜底绕过 1 和 2。

## 状态更新约定

完成一轮工作后，在 `PROJECT.md` 的「当前阶段」追加一行：
`- YYYY-MM-DD: 一句话说明做了什么`
