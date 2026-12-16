# PROJECT.md — MGD Sales Target 2026 状态卡

## 这是什么

MGD 2026 年度销售目标达成大屏。**独立项目**，从 BMS v2 单向取数，不改 v2 一行代码。

- 视觉基准：`shots/概念稿-v1.png`（1920×1080，深蓝科技风，三栏）
- 打开方式：双击 `index.html`（`file://` 直接可用，无需服务器）
- 技术栈：单 HTML + 本地 ECharts 5.4.0（`lib/echarts.min.js`，1 MB，离线）

## 身份边界

| | BMS v2 | 本项目 |
|---|---|---|
| 路径 | `~/Desktop/mgd-bms-v2/` | `~/Desktop/Sales-Target-2026/` |
| 角色 | 生产系统，数据唯一入口 | 只读报表，单向取数 |
| 数据 | Firestore `mgd-bms-v2` / `bms_data/master` | 本地 JSON 快照 |
| 关系 | — | 只读 v2 导出的备份文件 |

与 `~/Desktop/数据大屏项目/`（330 M，Vue 大屏）也是**两码事**：那是通用业务数据看板，这是销售目标达成专项。

## 数据通道（方案 A，单向）

```
你从 BMS v2 点「全量备份」
        ↓
下载 BMS_Full_Backup_YYYY-MM-DD.json
        ↓
放到 data/raw/
        ↓
python3 tools/build_snapshot.py
        ↓
data/sales-target-2026.json  +  .js
        ↓
双击 index.html
```

**为什么用 `.js` 而不是 `.json`**：`file://` 下 `fetch()` 本地 JSON 会被 CORS 拦截。
`build_snapshot.py` 同时输出 `window.__SALES_TARGET__ = {...};` 的 JS 包装，`<script src>` 加载即可。

## 目录结构

```
Sales-Target-2026/
├── AGENTS.md                     工作规矩（7 条硬规则）
├── PROJECT.md                    本文件
├── index.html                    大屏（单文件，约 700 行）
├── lib/
│   └── echarts.min.js            ECharts 5.4.0，离线
├── data/
│   ├── raw/                      BMS v2 导出的原始备份（只读）
│   ├── sales-target-2026.json    生成的快照
│   └── sales-target-2026.js      同上，JS 包装
├── tools/
│   └── build_snapshot.py         转换脚本（口径唯一真相源）
└── shots/                        截图
```

## 数据字典（6 个 KPI）

| KPI | 目标 | 数据来源 | 归季依据 |
|---|---|---|---|
| 收入 | 1,400 B VND | `projectTracking` 中 `result.status = Won` 的 `bid.estimatedValue` | 计划日 → 实际中标日 → 投标起始日 |
| 投标 A（公司） | 16 | `bids` 中 `category = A` 且 2026 年内起始 | `startDate` |
| 投标 B（业务部） | 16 | `bids` 中 `category = B` 且 2026 年内起始 | `startDate` |
| 新客户 | 160 | `customers.createdDate` | `createdDate` |
| 商会活动 | 14（4/4/3/3） | `chambers.attendanceDate`，同商会同日去重 | `attendanceDate` |
| BMS 系统 | 100% | 待定 | — |
| 客户互动 | 600 | `projects.interactionDate` 累加 `interactionCount` | `interactionDate` |

**业务部（Sales Dept）目标 250 B** 已在 `TARGETS["sales"]` 定义但页面未单独展示（因为 `syncRevenueAchieved` 的 line1 在 v2 里恒为 0，无数据）。

## 口径（改口径只改 `tools/build_snapshot.py` 顶部）

```python
TARGETS = {
    "revenue": 1400.0, "sales": 250.0,
    "bidA": 16, "bidB": 16,
    "newContacts": 160, "events": 14,
    "bms": 100, "interactions": 600,
}
REVENUE_QUARTER_FALLBACK = ("target", "result.date", "bid.startDate")
BID_EXCLUDE_STAGE = ("cancelled", "已取消", "canceled")
```

## 当前数据（2026-12-02 快照）

| | Q1 | Q2 | Q3 | Q4 | 全年 | 目标 | 达成 |
|---|---|---|---|---|---|---|---|
| 收入 B | 0.0 | 235.0 | 580.0 | 122.4 | **937.4** | 1,400 | **67%** |
| 投标 A | 4 | 5 | 3 | 2 | 14 | 16 | 88% |
| 投标 B | 7 | 4 | 8 | 0 | 19 | 16 | 119% |
| 新客户 | 22 | 181 | 70 | 24 | 297 | 160 | 186% |
| 商会 | 5 | 14 | 3 | 5 | 27 | 14 | 193% |
| 互动 | 0 | 0 | 71 | 42 | 113 | 600 | 19% |
| BMS | — | — | — | — | — | 100% | 待接 |

中标 7 笔：SLP 580.0 / GHN 200.0 / TAVADA 119.5 / Phytopharma 35.0 / Sembcorp VSIP3 2.9 / HaLan 未填 / Sembcorp BD 未填。

## 数据异常（页面已标注）

1. **新客户 Q2 录入 181 家**，占全年 61% —— 系统 4 月上线集中补录，不是真实季度分布
2. **客户互动 Q1–Q2 完全无记录** —— 只有 7 月起 113 次，与 600 目标不可比
3. **商会重复 1 条** —— CANCHAM 2026-04-21 重复录入，已去重
4. **2 笔中标无金额** —— HaLan Fertilizer、Sembcorp BD EV Charging 的 `estimatedValue` 是 `—`
5. **Q1 收入 0.0 B** —— 真实，2026 年第一笔中标在 4 月 15 日

## 当前阶段

- 2026-12-02: 概念稿定稿（`shots/概念稿-v1.png`），建成正式项目目录，`build_snapshot.py` 跑通真实数据，`index.html` 读快照渲染，headless Chrome 验证通过。
- 2026-12-02: 三语切换（中文/EN/VI）+ 互动口径 follow v2 Summary（238 = 125 基数 + 113 真实，基数拆 Q1=63/Q2=62）。
- 2026-12-02: 季度深度分析「翻牌层」整合进 `index.html`：4 张季度卡点击翻牌 → 全屏分析层（6 KPI + 达成率 + 明细 + 季内月度 + 本季中标 + 单季洞察），`#qdBack`/Esc 翻回，`?q=Qn` 直达，三语同步。CDP 实测逐季不串季、翻回/URL 清理、语言切换、零 console error；截图 `shots/qd-overview.png` / `shots/qd-q2-detail.png`（当前模型未能视觉查看，已用文本层+像素差异验证）。v2 生产文件未碰。
- 2026-12-02: **修 Messer/Masan RBW 误改 + 重跑快照 push**（Tony 排查后确认动手）。根因：Tony 在 v2 界面改 Messer 时选错项目 → 实际改到 Masan RBW；且大屏是快照不会自动跟云端。备份 `backups/master_PRE-FIXMESSER-20261202-211628.json`（556KB）→ 按 id 精确 patch：Messer `P1791191200418` Cancelled→**Refused**（沿用 date `05 Oct 2026 · 16:08`、加 enteredAt）；Masan RBW `P1791193546398` 恢复原始 **Cancelled**（去掉误加 enteredAt，date 复原 `05 Oct 2026 · 16:46`）。Tony 故意改的 TV Pharm→Refused(09-10)、Bidiphar 日期→09-04、Betrimex→Cancelled 保留。readback 通过。重跑快照（备份 `backups/*.211707`）：Cancel [0,0,8,1]、Refuse [0,0,3,1]（Messer 10-05 进 Refuse、Masan 10-05 回 Cancel），DOM 实测两栏正确。commit `6611b48` push，Pages 重建后线上 Refuse=[0,0,3,1] 验证通过。注意：v2 的 `pfuApplyResult()` 只写 `result.date`，不改 `stageDone.Result`（阶段时间轴日期不变，属设计如此）。
- 2026-12-02: **Sales Target 2026 建仓并 push**（Tony "push" → 选"新建仓库并推大屏"）。`git init -b main` + `gh repo create sales-target-2026 --public` → `https://github.com/Tony80-del/sales-target-2026`。首次 push 报 `HTTP 400 send-pack`（8.8MB 含 shots/），`git config http.postBuffer 524288000` 后重试成功。commit `24d50ad`（43 文件：index.html/data/tools/lib/backups/shots）。通过 API 开启 Pages（source main:/），`https://tony80-del.github.io/sales-target-2026/` HTTP 200，live data A=[2,1,1,2] Refuse=[0,0,2,0] 与本地一致。注：仓库 PUBLIC 含客户快照+原始备份（无密码明文，secret scan 干净），与 v2 同样公开业务数据。
- 2026-12-02: **BIDIPHAR / SGS 改 Refuse**（Tony 确认"都改成 Refuse"；HERCHANG 保持未定案不动；20 条无 PFU 由 Tony 自己补）。写云端前备份 `backups/master_PRE-REFUSE-20261202-205448.json`（555KB）；用 orchestrator 同款 `patch_master`（带 `updateMask.fieldPaths=data`）只改 `projectTracking` 两条的 `result.status: Cancelled→Refused`、保留原 date/reason、加 `enteredAt="02 Dec 2026 · 20:55"`；PATCH updateTime `2026-12-02T13:55:10Z`，readback 验证通过。status 分布变 Won7/Lost3/Cancel9/Refuse2/none11。存新备份 `data/raw/BMS_Full_Backup_2026-12-02-after-refuse.json`，重跑正式快照（备份 `backups/*.20261202-205528`）：Cancel [0,0,7,2]、Refuse [0,0,2,0]；主页终态面板 DOM 实测 SGS Vietnam / Bidiphar Binh Dinh 显示在 Refuse 栏（含 reason tooltip）。**未改 v2 代码、未 push**。
- 2026-12-02: **Tony 补齐 9 条空 category 后重跑快照**。只读 GET 云端 `bms_data/master` 存 `data/raw/BMS_Full_Backup_2026-12-02-after-tony-category.json`：bids 52→50（Tony 故意删 We tech Factory + Ha Lan Agro Fertilizer Project，已口头确认），category 空值 9→0（A19/B31）。映射：HLF=A、TVD-TN=A、JING YUAN/Betrimex/Dila/Lucky/(1空名)=B。备份旧快照到 `backups/*.20261202-205027` 后重跑正式快照：bids A [2,1,1,2] B [3,1,1,0]（TVD-TN 现进 Q4 A 柱）、A_all [5,5,3,3] B_all [10,7,10,0]；revenue 937.4/终态/contacts/events/interactions 全部不变。headless Chrome dump-dom 验证 238/Won/Cancel/投标/终态 都在、无错误提示。v2 未改、未 push。
- 2026-12-02: **push 到 GitHub Pages**（Tony 明确选"全部一起 push"，仓库 PUBLIC 接受 PROJECT.md/backups 里的密码明文公开）。commit `0c2424f`（PFU 代码+文档+备份+记忆日志 17 文件），首次 Pages build 失败：`fatal: No url found for submodule path '.memsearch/skill-candidates' in .gitmodules`（嵌套 git 仓被当 gitlink）→ commit `ea77059` untrack 该 gitlink + 加 .gitignore（本地文件保留），再次 push 后 Pages 重建成功。线上 `https://tony80-del.github.io/mgd-bms-v2-online/index.html` sha `fcfd6d6facbca5ad72913e06`，含 PFU_RESULT_LABEL + Refuse 终态按钮（动态渲染），验证通过。
- 2026-12-02: **PFU 终态体系**（Tony 定，取代 bid.stageContent 作终态真相源）。v2 侧（`~/Desktop/mgd-bms-v2/index.html`，已授权）：加第 4 终态按钮 `Refuse`；终态点击弹日期确认框，`result.date`=可手填/默认今天（归季依据），新增 `result.enteredAt`=点击时刻（审计）；备份 `index.html.bak.pre-pfu-result.20261202-200014` + 云端 `backups/master_PRE-PFU-RESULT.json`；语法闸门 11/0 + 回归 cloud-save 49/nav 13/approval-trace 100/crossrealm 15/pfu-verify-order 101 全过（approve-page 脚本在改前备份上也崩，属脚本自身问题）。大屏侧：`build_snapshot.py` 加 `iso_date()`/`calc_outcomes()`（四类 Won/Close/Cancel/Refuse 按 result.date 归季，bidRef→filledFromBid→项目名取 category），快照 `outcomes`；主页 + 每季详情页列项目名 chip（含定案日期、reason tooltip），三语齐全；新增 `tools/migrate_pfu_result.py` 迁移辅助。当前数据：Won 7 / Close 3 / Cancel 11 / Refuse 0，按季 Won[0,0,4,3] Close[0,0,2,1] Cancel[0,0,9,2]。迁移脚本找出 20 条无 PFU 的 bid + 2 条手打 Rejected，待 Tony 在 v2 补录。**未 commit/push**。

- 2026-12-02: **布局拥挤修复**（Tony："页面挤爆了，卡片重叠"）。CDP 实测根因（舞台缩放 0.868）：①`#kpiList` 可视高 125px 但内容需 271px（`overflow:hidden`）→ 第 4–6 行 KPI 被裁并压到注脚；②`#mainOutcomes` 内容宽 570px > 左栏 334px → Cancel/Refuse 两个终态盒溢出压到中图；③gauge 196px 太高挤占 KPI。改法（改前备份 `backups/index.html.bak.20261202-213111`）：①把「项目终态 · PFU」面板从左栏移到**中栏底部**（中栏 942px 够放 4 盒，`repeat(4,minmax(0,1fr))` + chip `text-overflow:ellipsis` 防溢出）；②gauge 196→140px；③KPI 行 gap 13→6、字号 13→12、`kpi-bar` 6→5px、注脚 11→10.5px/padding 收紧。复测：`#kpiList` ch=sh=454（6 行全显）、outcome 宽 942=942 不再溢出、三栏零 panel 重叠、两图 canvas 正常、三语标签正确、零 JS error。截图 `shots/before-crowded-1920.png` vs `shots/after-layout-{zh,en,vi}-1920.png`（当前模型未能视觉查看，已用 CDP 几何+文本层验证）。**未 push**（待 Tony 确认）。

- 2026-12-02: **季度详情页（?q=Q1-4）布局拥挤修复**（Tony："详情页同样问题，先调好给截图"）。CDP 实测根因：两个 ECharts canvas 在初次 `echarts.init` 时高度=273px，但 `renderQDetail()` 末尾才写入终态 chip 挤压 `.qd-main`，面板实际只有 231px → canvas 溢出面板（Q3 终态多时更严重，`oc-list` 46/65 被裁）。改法：①`renderQDetail()` 末尾 `renderOutcomes()` 之后补 `qdAchChart.resize(); qdMonthChart.resize();`（DOM 稳定后重算 canvas 尺寸）②详情页 `#qdOutcomes .oc-list` max-height 46→72px 防 chip 被裁。改前版本从 git HEAD 取（备份 `index.html.bak.20261202-213111` 是主页版，未含此修复）。复测四季：panel `scrollHeight==clientHeight` 零溢出、canvas 228/217px 与面板匹配、Q3 Cancel 栏 19 条 chip 全显；点击翻牌 Q2→切 Q4→VI 语言→翻回全流程零 error。截图 `shots/qd-before-Q1/Q3.png`（改前 git HEAD）vs `shots/qd-after-Q1/Q2/Q3/Q4.png`。**未 push**。

- 2026-12-02: **详情页两面板对调**（Tony："Q1 洞察卡马上挪到去下方，Won/Close/Cancel/Refuse 兑换位置"）。`#qdInsight` 与 `.outcome-wrap` 在 `#qdetail` 中的 DOM 顺序互换 → 现在顺序是 `.qd-main` → **终态 PFU 面板（上）** → **洞察卡（下）**。改前备份 `backups/index.html.bak.20261202-214606`。CDP 复测四季：Q1/Q2/Q4 outcome top=713、insight top=831；Q3 outcome top=678、insight top=831；零溢出、零 error。截图 `shots/qd-swapped-Q1.png`/`qd-swapped-Q3.png`/`qd-swapped-Q1-zh.png`/`qd-swapped-Q1-vi.png`。**未 push**。
- ⚠️ **待修 bug（已告知 Tony，Tony m05769 说"核对过"，明确不改）**：洞察卡右侧标签 `tagRev`「收入达成 / Revenue achieved / Doanh thu đạt」实际取 `pcts[0]`，那是 **投标 A 的达成率**（Q1=2/4=50%），不是收入达成率。Q1 真实收入 0/350=0%，Q3 是 580/350=166%。insBody 写死的 "A 4/4、B 7/4" 也是旧宽口径残留（现 A=2/B=3）。按 Tony 要求保留原样。
- 2026-12-02 **22:12 补录 JINYI VIETNAM FACTORY 的 PFU**（Tony 在四选一里选"只补有终态的 1 条"）。只读核对确认：bid `B-1782825246729-9tevvta2wg`（category B、stageContent=Cancelled / 已取消、startDate=2026-04-14），原 32 条 PFU 里无 JINYI。新建 `tools/backfill_jinyi_pfu.py`（默认 dry-run、`--apply` 才写；备份完整 master 到 `backups/master_PRE-JINYI-PFU-20261202-221202.json`；按 id 精确建新记录 `P1796224322541`，result=Cancelled / date=2026-04-14 / enteredAt=02 Dec 22:12；`patch_master` 带 `updateMask.fieldPaths=data`；写后 readback OK）。新原始备份 `data/raw/BMS_Full_Backup_2026-12-02-after-jinyi-pfu.json`（Firestore 值已 unwrap，bids50/pt33）。重跑快照：Cancel [0,0,8,1]→**[0,1,8,1]**（Q2 +1），total Cancel 9→10，其它口径全不变。CDP 验证主页与 `?q=Q2` 都显示 JINYI（Cancel 栏），零 error；JS node --check OK。截图 `shots/after-jinyi-{main,q2}.png`。v2 代码本身未改；**未 push**（等 Tony 看完截图确认）。

- 2026-12-03 **GHN/Phyto Won date 纠正 + 迁移 bug 副作用修复**：Tony 在 v2 UI 自己 Undo→重点 Won，GHN result.date `18 Sep 2026`→**2026-04-08**、Phyto `18 Sep 2026`→**2026-04-18**（target 仍是 22 Apr/15 Apr，归季 Q2 不变）。发现 v2 自身 bug：`index.html:3470-3481` 迁移逻辑 `if(typeof p.interactionCount!=='number') p.interactionCount=...?1:0` —— 因云端 count 存的是字符串 `"5"` 等，页面一加载就把 62 条互动数全部重置成 1（真实 113→62，v2 Summary + 大屏都会显示 125+62=187）。**Tony 选恢复云端、暂不修 v2 代码**。新建 `tools/restore_collateral.py`（默认 dry-run、`--apply` 写；按 id 把 34 条被重置的 count 恢复成**数字 int**（写字符串会再次被迁移清掉）；备份 `backups/master_PRE-RESTORE-COLLATERAL-20261203-093404.json`；readback 分布 5×3/3×8/2×16/1×28/4×2/6×1、sum 113 ✓）。注意 28 条原本就是字符串 "1" 未改（迁移只会写回相同值，无害）。GHN/Phyto 的 Won date 与 stage=Result 全部保留；bid `BID-1789624181259`(Phyto) stage 被 pfuSyncStageToBid 从 1 改成 6 是副作用，但 `calc_bids` 用 stageContent 不受影响、且未获授权回退 → 不动。新原始备份 `data/raw/BMS_Full_Backup_2026-12-03-after-wondate-restore.json`。重跑快照：revenue 937.4/1400 不变，interact 恢复 `[63,62,71,42]` total **238**；Q2 详情 DOM 显示 GHN `2026-04-08`/Phyto `2026-04-18`、零 error。截图 `shots/q2-wondate-fixed.png`。**未 push**（等 Tony 确认）。

- 2026-12-03 **快照 JS 加内容版本号彻底绕开浏览器缓存**：Tony 反馈线上 Q2 详情仍显示旧 18 Sep（实际已改 4 月），查明是 GitHub Pages `cache-control: max-age=600` + 浏览器缓存了旧 `sales-target-2026.js`（线上新文件 hash 与本地一致、index.html sha 一致，都是缓存问题）。修法：`tools/build_snapshot.py` 新增 `stamp_html()`，每次重建后取快照 JS 的 sha256 前 8 位作为 `?v=`，自动写回 `index.html:435` 与 `q-compare-demo.html:123` 的 `<script src="data/sales-target-2026.js?v=XXXXXXXX">`。因快照含 `generatedAt` 时间戳，每次重建版本号都会变 → 浏览器必定重新拉取，不再需要手动强刷/改日期。改前备份 `backups/index.html.bak.20261203-094908` + `backups/q-compare-demo.html.bak.20261203-094908`。验证：py_compile OK、两 HTML 各只 1 行 diff、版本号与 JS 实际 sha 一致（`0d6c927c`）、file:// dump-dom 显示新日期、零 JS error。**未 push**（等 Tony 确认）。注意：以后每次重跑 build_snapshot.py 都会顺带更新两个 HTML 的版本号（属预期行为）。

- 2026-12-03 **详情页 A/B KPI 卡点击明细弹窗**（Tony m06064："this is very important to compare A/B"；先看 demo `qd-bidpopup-demo.html` → m06097 "ok deal, proceed"）。 Tony 明确**只要详情页**（主页卡不动）、表格列=项目名/客户/起始日/预估额/PIC/阶段。改前备份 `backups/index.html.bak.20261203-101421` + `backups/build_snapshot.py.bak.20261203-101421`。①`build_snapshot.py` 的 `calc_bids()` 新增 `detail[cat][QN]`（每条 name/customer/start/amount/pic/stage，口径与计数完全一致：只数 stageContent 含 Bidding/投标中 的 2026 年投标），条数永远等于卡片数字（Q1 A=2/B=3）。②`index.html` 详情页前两张 KPI 卡带 `data-bid="A|B"` + 悬停反馈，点击 → `#bpopMask` 弹窗 7 列表格 + pipeline 合计，三语文案在 `I18N.{zh,en,vi}.qd.bidpop`，零硬编码。③**Esc 优先级改为先关弹窗再翻回**，`closeQDetail()` 开头也先关弹窗。验证：py_compile OK、`node --check` 内联 JS OK、CDP 点 A/B 实测（Q1 A title/2 行/1020B、B 3 行/441.7B；Q4 A 2 行/220B）、三语表头/标题正确、Esc 关弹窗不翻回主页、dump-dom 零 JS error。快照版本号 `b46eb4d0`。**未 push**（等 Tony 确认，遵守"只改本地、线上等 push"规则）。

- 2026-12-03 **A/B 弹窗改版：缩小 + 丝滑动画**（Tony "popup too big / not smoothly，show me the make up first"，先看 `bpop-refine-demo.html` → m06193 "try build in first"）。改前备份 `backups/index.html.bak.20261203-102620`。①尺寸：窗口 1000→**720px**、max-height 88→**74vh**、padding 26/28→18/20、表格 13→12px/行距 10→7px、`table-layout:fixed` + 7 列百分比宽（4/19/22/12/12/16/15%）+ 长文字省略号。②动画：开窗=遮罩透明→0.80+模糊渐显 .24s、窗口 `translateY(16px) scale(.94)`→原位 `.34s cubic-bezier(.22,.92,.28,1.18)` + 淡入 .22s，关窗反向，`visibility 0s linear .30s` 延迟隐藏；**`.bpop-mask` 改用 `display:flex` + opacity/visibility 控制，不再 display:none 硬切**。验证：`node --check` OK，CDP 实测开窗后 visibility=visible/opacity=1、box 680×237px、transform 归位 matrix(1,0,0,1,0,0)、transition .34s 曲线生效、table-layout=fixed/12px、关窗 back to hidden/opacity=0、2 行 1020B 数据正确。截图 `shots/bpop-refine-{en,zh,vi}.png`（当前模型未视觉查看）。**未 push**（等 Tony 看完说 push）。

- 2026-12-03 **清理 demo/原型文件 + 精简 backups**（Tony 选 C 全清 + backups 只留最近 3 个）。删除清单记录在本地 `.cleanup-manifest-20261203.txt`（26 个文件）：3 个 demo HTML（`q-compare-demo.html`、`qd-bidpopup-demo.html`、`bpop-refine-demo.html`）—— 正式功能已全部固化进 `index.html`；10 张 demo/验证截图（`shots/q-compare-demo.png`、`bpop-refine-{en,zh,vi}.png`、`q-analyze-{en,zh,vi}.png`）；13 个旧 backup（按类别只留最近 3 个：build_snapshot.py×3 / index.html×3 / sales-target-2026.js×3 / json×3 + 4 个 master_PRE-*.json 云端恢复点全留）。同步修改：`tools/build_snapshot.py` 的 `stamp_html()` 不再写 `q-compare-demo.html`（只写 index.html），`PROJECT.md` 去掉 demo 参照描述。**保留**：`shots/概念稿-v1.png` 等视觉基准与关键验收截图、4 个 master_PRE 云端恢复点、最近 3 个文件 bak。验证：py_compile OK、rebuild 后版本号一致（`a76303ca`）、无 q-compare 引用、零 demo 文件残留。**未 push**（等 Tony 确认）。

- 2026-12-03 **改为自动实时同步（Tony 要求 "自动同步，local & online"；红线 "dont touch my BMSv1 Firestore, only focus on BMSv2"）**：页面打开先读静态快照秒开，后台 `lib/live-sync.js` 直接 GET 云端 `mgd-bms-v2 / bms_data/master`（CORS Origin:null 放行）→ JS 重算全部口径（移植 `build_snapshot.py`，含 TAVADA 三级兜底 / 互动基数 125 / BID_REQUIRED_STAGE / PFU 四类终态）→ 覆盖 `D` 重渲染，顶栏角标 `#syncBadge` 显示 `● Live HH:MM`；失败/断网保留快照显示 `○ Offline snapshot`，绝不白屏。语言切换 `paintSyncBadge()` 同步角标（三语各加 `syncLive/syncSnap/syncLoad`）。从此 v2 改动（本地需先 sync 上云 / 线上直接写云）页面刷新自动可见，**不再需要重建快照/push 数据**。新增 `tools/reconcile.py` 对账：同数据 Python vs JS 输出逐项一致（忽略文案/时间戳）。改前备份 `backups/index.html.bak.20261203-111453`。验证：node --check + py_compile OK；reconcile OK（revenue 937.4 / bids A[2,1,1,2] B[3,1,1,0] / outcomes Won[0,2,2,3] Cancel[0,1,8,1] / interactions 238 全一致）；CDP 实测联网角标 `● Live`、src 显示 `50 bids / 34 PFU`（云端最新）、**Muyuan Food Group 的 Refuse 已自动出现在终态面板**、断网模拟角标 `○ Offline snapshot` 且快照数据仍在（7 deals）、VI 切换角标 `● Đã đồng bộ`、零 JS error。**未 push**（等 Tony 确认）。

## 待办

- [ ] 建 git 仓库（需 Tony 批准）
- [ ] 确认 BMS 系统 100% 的统计口径
- [ ] 决定是否加 1920×1080 投屏全屏模式
- [ ] 决定是否展示业务部（Sales Dept 250 B）单独一条线
- [ ] 数据刷新目前手动：导出备份 → 放 `data/raw/` → 跑脚本

## 三语切换（2026-12-02 新增）

- 顶栏右侧有 `中文 / EN / VI` 切换按钮，快捷键 `1` / `2` / `3`。
- 语言选择存 `localStorage.st_lang`；**URL 参数 `?lang=zh|en|vi` 优先级最高**（不写 localStorage），方便分享与截图。
- 所有文案集中在 `index.html` 脚本顶部的 `I18N = { zh, en, vi }` 表；渲染逻辑里不许硬编码任何语言字符串。
- 已验证：三种语言的静态标签、KPI 名称、季度状态、数据注脚全部正确切换（headless Chrome dump-dom + HTMLParser 检查）。

## 互动口径变更（2026-12-02，Tony 拍板）

- **follow v2 Summary**：v2 `index.html:3760` 写死 `125 + projInteractCount`，Summary 显示 238。Tony 确认大屏也用这个口径。
- `tools/build_snapshot.py` 新增 `INTERACTION_BASE = [63,62,0,0]`（125 拆进 Q1/Q2），Q3/Q4 仍按真实 `interactionDate` 归季。
- 结果：quarterly `[63,62,71,42]`、total **238**、pct **40%**（旧为 113 / 19%）。三语注脚同步说明基数来源。

## 季度深度分析 · 翻牌层（2026-12-02 新增）

- 主页右栏 4 张季度卡可点击 → 翻牌动画 → `#qdetail` 全屏分析层展开（占满舞台，不是卡片背面）。
- 分析层：6 KPI / 达成率横条 / 明细表 / 季内月度节奏（3 个月新客+中标金额）/ 本季中标项目表 / 单季洞察大卡；布局与文案已固化进 `index.html`。
- 翻回：左上角 `#qdBack` 按钮或 `Esc`；URL `?q=Q1|Q2|Q3|Q4` 打开即展开对应季，翻回时清掉 `q`。
- 详情页也有语言切换 `#langSwitchQ`，与主切换同步；`I18N.{zh,en,vi}.qd` 是季度分析文案唯一来源。
- `q-compare-demo.html` 等 demo 原型已在 2026-12-03 清理时删除（正式功能全部在 `index.html`）。
- 2026-12-02 二次打磨（Tony 反馈「切换不够丝滑，有一点卡」）：翻牌走 GPU 合成层（`rotateY+translateZ` + `will-change` + `backface-visibility:hidden` + 父级 `perspective`）；展开层去掉 `transform:scale`，只淡入 `opacity`；`renderQDetail()` 用 `requestAnimationFrame + setTimeout(280ms)` 推迟到动画进行中，避开点击瞬间的 ECharts 阻塞；已打开时切季只换内容不重播动画；翻回用 `.unflipping` 反向关键帧与淡出同时开始。CDP 时序实测通过（点击瞬间翻牌启动、@500ms 展开完成、翻回同步回翻、零 console error）。
- 2026-12-02 三次定稿（Tony："显示卡翻 180，我要翻卡 320 的感觉，卡放大再切页"）：参数 **320° / 1.3× / 约 0.9s** 由 Tony 拍板。关键帧 `cardFlip320`（0→150°→310°→320°，scale 1→1.12→1.3，translateZ 0→30→70px，末 15% 才淡出）+ 反向 `cardUnflip320`；展开层 fade 0.46s。修了一个状态 bug：层已 open 切季后 `flippingCard` 没跟着换，翻回翻错卡 → 现在切季会同步更新当前卡并清旧卡 `.flipping`。CDP 复测：320° 矩阵生效、开/切/翻回时序正确、零 console error。
- 2026-12-02 五次（Tony 要求投标 A/B 对齐 v2 定义 + MGD BMS System 手填）：①`build_snapshot.py` 投标口径改跟 v2 一致 —— 新增 `BID_REQUIRED_STAGE=("bidding","投标中")`，`calc_bids()` 只数 stageContent 含 Bidding/投标中的 → A=[2,1,1,1] B=[3,1,1,0]（修前 A_all/B_all=[5,5,3,2]/[9,6,10,0] 保留参考）。②新增 `BMS_QUARTERLY=[25,10,70,95]`，快照 `bms.value` 由 null 改为该数组；`index.html` 主卡 `pctMode:true`（显示 Q4=95，不累加）、详情页按季取 `D.bms.value[i]`/target=100、三语 n3 注脚改「手动录入」。改前备份 `backups/*.bak.20261202-161221`。CDP 验证四季详情+主页全对、零 console error。

- 2026-12-02 四次（Tony 报「100% 数字只看到半个」）：原因是 markLine 竖线标签默认 `position:'end'` 锚在绘图区顶端、`grid.top:10` 裁掉上半截字；缩字号无效（锚点不动），加大 `grid.top` 会压缩柱子（Tony 不要）。改用 `label:{position:'insideEndTop',distance:4}` 把标签移入网格内侧，`grid.top` 和字号都不动。改前备份 `backups/index.html.bak.20261202-153547`（可回退）。前后像素对比验证：改前残片在 y+0~4px，改后完整落在 y+10~35px。零 console error。

- 2026-12-08 **工程分布图 / Project Map 正式合入**（Tony m18358「效果可以，翻卡丝滑度要到位，现在可以动手」；先做 mockup 多轮定稿 m18274–m18356）：改前备份 `backups/index.html.bak.pre-map.20261208-223407`。①`index.html` 加隐藏覆盖层 `#mapFeature`（地图页 + 封面卡两面）、编辑弹窗 `#mfMask`、中栏「🗺 工程地图」触发 `#mfOpen`；②新增 `lib/vietnam.js`（从 `~/Desktop/数据大屏项目/data/vietnam.js` 复制，`window.__VIETNAM_PATH__` 10,725 chars）、`lib/map-feature.js`（独立模块，只在点击时激活，不碰主页面 ECharts/季度翻牌）、`lib/map-feature.js` 在 `lib/vietnam.js` 后、主 script 前加载。功能：三栏（左年份+建筑面积列表+该年总面积 / 中越南地图圆点：施工中=琥珀、已完成=绿，无工程名 / 右该年工程卡）、点年份联动、20 个预置省市坐标下拉、编辑弹窗（工程名/地点/年份/状态/金额(B VND)/建筑面积(m²)）、三语 I18N、数据存 localStorage `st2026.map.projects`（**绝不回写 BMS v2**）。③**320° 翻卡动画**（Tony 强调丝滑）：`mfCardFlip`/`mfCardUnflip` 关键帧 0→150°→310°→320° + scale 1→1.12→1.3 + translateZ 0→30→70px + 末段淡出，`perspective:1400px` + `backface-visibility:hidden` + `will-change` GPU 合成；setTimeout 驱动（640ms+600ms 锁）兼容 headless，真浏览器动画正常。验证：`node --check` 全部 JS OK；headless 集成探针 21 项（19 PASS + 1 探针误报已单独确认 path 10,725 chars PASS + QA 数据已清理），含翻卡双向、年份筛选（2024→1 条/18,000 m²）、编辑保存/年份联动、关闭回主页后主页面季度卡完好；截图 `shots/map-integrated.png`（地图页）与 `shots/mockup/shot-cover.png`（封面卡）。**未 push**（等 Tony 确认）。

- 2026-12-08 **重做工程分布图为「中栏两卡 320° 局部翻片」**（Tony m18425 否定首版：首版做成整页覆盖淡入、完全没有翻片感、把左右栏都盖了；明确要求「点击后 (Quarterly Revenue·Target vs Actual) 和 (Won Projects) 这两张卡翻片，地图占这两张卡的位置，左右边和其他区域都保留」）。做法：①把首版插入的整页 `#mapFeature` CSS/DOM/触发/script 标签全删（11,495 chars），`index.html` 回退到干净中栏结构（trend卡 + deals卡 + outcomes卡）；②中栏前两张卡包进 `.mf-flipwrap`（`perspective:1400px` + `transform-style:preserve-3d`），正面 `#mfFront`=原样两张卡（deals 标题栏加 `🗺 工程地图` 触发），背面 `#mfBack`=地图三栏；复用本页已验证的 `cardFlip320`/`cardUnflip320` 关键帧给 `.mf-face.flipping/.unflipping`（0→150°→310°→320° + scale 1→1.3 + translateZ 70px + 末段淡出），`setTimeout` 640ms+600ms 驱动兼容 headless。③Outcome 卡与左右栏完全在 flipwrap 之外，翻片期间 DOM/宽度/内容不变。④`lib/map-feature.js` 重写：只挂 `#mfTrigger`/`#mfFlip` 点击、`flip(toMap)` 正反切换 + 翻回后 `window.dispatchEvent(resize)` 让 ECharts 重算、年份筛选、编辑弹窗、三语、localStorage `st2026.map.projects`（不回写 BMS v2）；`lib/vietnam.js` 底图不变。验证：`node --check` JS/内联均 OK；headless 集成探针 27 项全 PASS（含「flipping 类只加在 front 而非整页」「左右栏 KPI/季度卡/Outcome 翻片前后 DOM 与宽度不变」「翻回后 ECharts 卡可见」）；像素抽样确认翻片后中栏出现琥珀/绿圆点且左右栏像素不变。截图 `/tmp/ste-before.png` 与 `/tmp/ste-map.png`（当前模型未视觉查看，用像素统计验证）。改前备份 `backups/index.html.bak.pre-map.20261208-223407`（首版之前的干净版仍可用）。**未 push**（等 Tony 确认翻片效果）。

- 2026-12-08 **翻片丝滑度调整**（Tony m18513「地图的切换不过丝滑，切换的时候感觉很卡，稍微再调整一下」）。根因：首版 320° 翻片用 1.3× 放大 + 70px translateZ + 640ms 处 `display:none` 硬切——放大 ECharts canvas 触发重绘、`display` 切换触发强制重排、`will-change` 动画开始才加，三者叠加卡顿。改法：①新增薄容器 `.mf-flipper`（`position:absolute;inset:0`），**唯一的 transform** 用 CSS `transition:transform .52s cubic-bezier(.55,.05,.25,1)` + `will-change:transform` 预置，`.mf-flipwrap.map .mf-flipper{transform:rotateY(180deg)}`，点按钮只 toggle 一个 `.map` 类；②`.mf-face` 两面始终 `display:flex` 留在 DOM，背面预 `rotateY(180deg)`（不再 display:none），靠 `backface-visibility:hidden` 控制可见——全程零 display 切换、零重排；③去掉放大与 Z 推，**不缩放 ECharts canvas**；④隐藏面加 `pointer-events:none` 防误触。DOM 加 `.mf-front` class + `.mf-flipper` 包裹层。验证：`node --check` JS/内联 OK；headless 探针 21 项全 PASS（翻片前后 `getComputedStyle(back/front).display` 恒为 flex、flipper transform 为 matrix3d、左右栏宽度不变、pointer-events 正确切换、翻回状态复位）。**未 push**（等 Tony 确认丝滑度）。

- 2026-12-08 **翻卡速度调慢**（Tony m18548/m18551「双卡的速度稍微调慢一点 / 翻卡速度稍微调慢一点」）：`.mf-flipper` transition `.52s → .78s`，`lib/map-feature.js` flip() 收尾 setTimeout `540ms → 800ms`。CDP 实测 `getComputedStyle(flipper).transitionDuration === 0.78s`、点触发后 `.map` 类生效。其余不变。**未 push**。

- 2026-12-08 **地图标点错位 + 交互丢失修复 → ECharts 交互地图**（Tony m18565「地图标点位置都不正确，鼠标到位置完全没反应，之前地图会跟着鼠标走显示哪个部分」）：根因①手填 SVG 坐标与地图轮廓不符（河内偏 106px、岘港偏 93px、胡志明严重偏移）②纯静态 SVG 无鼠标事件。Tony（m18608）选 ECharts 方案。实现：`lib/vietnam-geo.js`（64 省 geojson，坐标精度降到 3 位，271KB，暴露 `window.__VIETNAM_GEO__`），重写 `lib/map-feature.js` 用 `echarts.registerMap('VN',...)` + `geo`（roam:true、省域 emphasis 高亮 + tooltip 显示省名）+ `effectScatter`（工程点按 geojson 省中心真实经纬度投影，tooltip 工程名/年份/金额/面积，点击编辑）；`index.html:648` 加 script 标签。翻牌动画 `.78s` 不变。headless 验证：geo=64 features、6 点经纬度正确投影、roam=true、zrender mousemove 触发 tooltip 显示「Hà Nội」、emphasis areaColor=rgba(0,212,255,.45)+label、左右栏宽度不变（327/363）。CDP --screenshot 配动画/canvas 会挂起（iframe 与直接页面都试过），改用 getOption/dispatch 验证。**未 push**。

- 2026-12-08 **地图看不见修复**（Tony m18662「切换地图但没看见地图」）：根因=`#mfSvg` 是 `<svg>` 元素，ECharts 注入的 `<div>/<canvas>` 是 HTML 命名空间，浏览器不渲染嵌在 SVG 里的 HTML 元素——JS 里图表存在（故之前 getOption 探针全过）但画布不绘制。修复：`index.html:533` `<svg id="mfSvg" viewBox=...>` → `<div id="mfSvg">`，CSS `.mf-canvas` 加 `position:relative;flex:1`、`.mf-canvas > div` 同享 100% 宽高。headless 实测 canvas 576x568、painted=1000 采样点非空、tooltip hover 河内正常。**未 push**。

- 2026-12-09 **地图尺寸收进卡内**（Tony m18684「地图尺寸有点大，撑爆整个卡，出界了」）：`lib/map-feature.js` geo `zoom 1.15 → 0.92`、`top/bottom/left/right 8 → 14`；`index.html:434` `.mf-canvas` 加 `overflow:hidden` 防溢出。headless 实测 canvas 576x568（缩放比 1.20），地图投影 bbox CSS 30,30..450,443 完全落在 480x473 容器内（fits=true）。**未 push**。

- 2026-12-09 **3D 挤压地图试验版（Tony m18707/m18708 要试 ⑥真3D，可回滚）**：回滚备份 `backups/index.html.bak.pre-3dmap.20261209-001538` + `backups/map-feature.js.bak.pre-3dmap.20261209-001538`（含完整旧 2D 版）。装 `lib/echarts-gl.min.js`（echarts-gl 2.1.0，UMD，640KB，npm pack 取得）；`index.html:7` 加 script 标签，并加 `window.__VIZ_GL_READY__` 探针。`lib/map-feature.js` 加 `MAP3D=true` 开关：原 2D 实现保留为 `renderMap2D()`，新增 `renderMap3D()`（echarts-gl `geo3D` + 64 省按工程量挤出高度 `regions` value 2..16 + `scatter3D` 工程点浮在省上方，状态配色保留，视角 alpha42/beta12/distance175 可旋转缩放），`renderMap()` 按 `__VIZ_GL_READY__` 分流。headless swiftshader 验证：map3D 在 file:// 下能渲染（`glReady=true`、series=scatter3D、geo3D=true、regions=68、canvas=1、WebGL readPixels 318 非空采样）、rotation viewControl 正常。**注意：headless 截图（--screenshot）配 WebGL 动画会挂起，只能 CDP 探针验证，肉眼外观待 Tony 浏览器验收。未 push。**

- 2026-12-09 **3D 地图尺寸收进卡内**（Tony m18787「3D 地图撑到卡外面了」）：`lib/map-feature.js` map3D `viewControl.distance 175 → 235 → 270`（distance 越大地图越小）。headless WebGL readPixels 稀疏采样：dist270 时 bbox=120,12..408,504（canvas 576x568），四周留白 L/R/B=120/168/64px，完全在卡内。**未 push**。

- 2026-12-09 **3D 地图精确居中**（Tony m18808「地图必须挪到正中间」）：教训——WebGL `preserveDrawingBuffer:false` 下 `readPixels` 读到噪声，不可靠；必须用 CDP `Page.captureScreenshot` 真截图 + PIL 像素 bbox。用 headless swiftshader Chrome（9222 端口 + `--remote-allow-origins=*`）+ websocket CDP 截图脚本，PIL 检测青/琥珀/绿像素算绘制中心。迭代校准 `viewControl.center`（center[0] 增大→地图左移；center[1] 负更多→地图上移）。**最终 `center:[-8,-55,0]`**：内容中心 (190,181) vs 画布中心 (191,188)，dx=-1/dy=-7，四周留白 top/bottom/left/right≈28/42/90/92px，完全在卡内且基本正中（采样 ±5px 噪声，-60 会偏上 -14 故定 -55）。**未 push**。

- 2026-12-09 **地图编辑反馈修复**（Tony m18931/m18957：改了 HaLan 面积 120000「左边没变」）：实测左侧面积栏其实有更新（总 325,000 m²），真正 bug 是 3D tooltip 索引错位——`lib/map-feature.js` renderMap3D 的 scatter3D value=`[lon,lat,高度占位4,amount,area,year,loc,status]`，formatter 却按 2D 索引读（amount=v[2]=4、area=v[3]=金额、year=v[4]=面积）。修复：3D formatter 索引整体后移一位（amount=v[3]/area=v[4]/year=v[5]/loc=v[6]/status=v[7]），2D 版不变。另加编辑视觉确认：i18n 增 `saved`（✓ 已保存 / ✓ Saved / ✓ Đã lưu），save 后 `lastEdited=rec` → render() 给对应 `.mf-area-row` 加 `data-flash="1"` 并 scrollIntoView，CSS `@keyframes mfRowFlash` 高亮 1.8s；新增 `#mfToast` 浮层显示 2.2s。CDP 验证：tooltip 输出 `2026 · Vũng Tàu · 已完成 · 69 B · 120,000 m²`（数字全对）、flash 行=HaLan 123000、toast 立即 on→2.4s 后 off、总数更新。**未 push**。

- 2026-12-09 **「VSIP3 改 88000 刷新后丢失」调查报告**（Tony m19018）：CDP 完整复现 **编辑→保存→刷新**，localStorage `st2026.map.projects` 正确写入 VSIP3=88000，刷新后仍在、左侧栏显示 88,000 —— **代码保存机制正常**。根因是**存储作用域**：地图数据是 `localStorage`（存于打开它的那个浏览器+那个 URL 源），我的测试 Chrome profile 与 Tony 日常浏览器不是同一个，故 Tony 浏览器里没有写入；全新 profile 打开只显示 SEED 原值（VSIP3 25,000）。结论：不是代码 bug，是 localStorage 天然不跨浏览器/设备/URL 源同步。若要真正持久化需接 Firestore（BMS v2 / 本项目 snapshot 机制），但面积/状态字段 BMS 里不存在，需先定数据归属。改法（待 Tony 决定，未动）：①保持 localStorage（仅当前浏览器有效，换机器/profile 就丢）②接 Firestore 真云存储（要写集合+字段设计+安全规则）。

- 2026-12-09 **地图编辑双向同步到 BMS v2 云端**（Tony m19050「改地点/金额/平方米要同步写进 BMSv2、刷新换浏览器不丢」，m19065 三项全选推荐）：
  - 新增 `lib/map-bms-sync.js`（`fetchBids`/`saveBid`，只读写 `mgd-bms-v2/bms_data/master` 的 `bids` 数组）；`index.html` 在 map-feature.js 前引入。
  - `lib/map-feature.js` 加 `BID` 映射（6 项目→bid id，见备份/总结）、启动 `hydrateFromCloud()` 从云读回 landArea/estimatedValue/location 覆盖本地（金额 VND÷1e9→B）、保存时 `saveBid` 写回（金额 B×1e9→VND）。三语加 cloudSaving/cloudOk/cloudFail/cloudHint，footnote title 提示关旧标签页防整包覆盖。
  - 🚨 **踩坑（必记）**：① `file://` 下 `Content-Type:application/json` 触发 OPTIONS 预检失败 → 用 `text/plain`+JSON body；② **PATCH 不带 `updateMask.fieldPaths=data.bids` 会把整份文档抹成只剩 1 字段**（实测事故！bids 50→0、14 集合全没），已从完整快照全量 PATCH 还原并逐字节核对 14 集合/50 bids/414 customers/62 projects 全在；③ URL 只能有 `?key=`，加别的 query 参数 400；④ 探针写入只能 no-op，写前必存完整快照、写后逐字节复核。备份 `/tmp/v2_backup_before_e2e.json` 保留。
  - 验证：mock 单测 **13/0**（updateMask/textPlain/字段映射/错误路径）；真浏览器 E2E no-op 写 + 读回，云端 14 集合/50 bids **逐字节未变**；集成探针：hydrate 后 HaLan area=120000、TAVADA amount=119.5；模拟保存 VSIP3 area=99000/amount=3B → 云写调用 `estimatedValue='3000000000'`、toast、左栏全对。
  - **最终云状态 = 工作前备份逐字节相同**（E2E 是 no-op，集成测试用 mock，未真写）。
- 2026-12-10: Tony 核对本地 BMS v2 后授权 push → commit `e84af54`，已推 `origin/main`（db849a1..e84af54）。未跟踪的备份/mockup/截图未纳入提交。
- 2026-12-10: 顶栏元数据压紧成一行（照 Sales-Strategy-2027 排列模式，内容不变），commit `68a47b5` 已 push。
- 2026-12-10: PROJECT MAP Edit 弹窗加行业/国家两个可输入下拉（datalist）+ 右侧卡片显示「行业 + 国旗」（Tony 先误说成「Major/National 二选一 Category」，m19489 澄清后确认真实需求：Major=行业、National=国家）。默认清单 Major 12 项（Furniture/Food & Beverage/Pharma/…/Other）、National 11 项（Vietnam 🇻🇳/Singapore 🇸🇬/USA 🇺🇸/…/Other 🌐），均可打字自填；自填清单外国旗显示 🌐；未填显示 `— —`。改动：`index.html` 表单（Category→两个 datalist input）、`lib/map-feature.js`（MAJORS/COUNTRY_FLAGS/COUNTRIES 常量、I18N zh/en/vi 加 major/national、openEdit/save 读写 major/national、render 列表 badge）。改前备份 `backups/*.bak.20261210-150221`（注意：备份是错误版 Category，回退要小心）。CDP 验证：seed 卡 `— —`、新增 `Food & Beverage 🇺🇸 ZZ Test…` / 自填 `Widgets 🌐 ZZ Test…` 正确、三语标签（行业 (Major)/Major (industry)/Ngành (Major)，国家 (National)/National (country)/Quốc gia (National)）、node --check 通过；测试项已清（6 条 seed 未动）。**未 push**。两字段只存 localStorage，不写回 BMS v2（云端无行业/国家字段）。
  - 同日 Tony (m19573/m19578) 再调卡片排版为**固定 4 行**：①`行业 ( Major )` + 年份靠右（`.nm` span/em，`( Major )` 固定灰字标签当行业列标题）②`国旗 + 项目名`（新 `.nm2`，国家名不显示）③地点·金额·面积（不变）④状态（不变）。空值行业/国旗显示 `—`。改 `map-feature.js` render 列表 badge + `index.html` 加 `.nm2` CSS。改前备份 `backups/*.bak.20261210-155323`。CDP 验证 4 行文本/结构正确（`Food & Beverage ( Major )2018` / `🇻🇳 ZZ…` / `Bình Dương · …` / `● Completed`）、seed 卡 `— ( Major )` / `— HaLan…`。**未 push**。
  - 同日 Tony (m19603) 国家清单加 **Australia 🇦🇺**：`COUNTRY_FLAGS` + `COUNTRIES` 各加一项（排在 Europe 之后、Other 之前）。备份 `backups/map-feature.js.bak.20261210-160521`；node --check OK。**未 push**。
  - 同日 Tony (m19628) 加 **Taiwan 🇹🇼**（国家清单）；另 Location 从 `<select>` 改成**可输入下拉 datalist**（可打字填清单外地点，如 `Bình Dương IP, VSIP 2`）。`placeOf()` 增加包含匹配：自填地点含已知地点名（去中文括注）时仍能落点到地图；完全未知的地点卡片照显示、地图不画点。改 `index.html` mfLoc + `map-feature.js` COUNTRY_FLAGS/COUNTRIES/fillLoc/placeOf。备份 `backups/*.bak.20261210-163520`。CDP 验证：Taiwan 在清单、🇹🇼 显示在卡片、自填地点保存成功；node --check OK。**未 push**。
  - ⚠️ 待办（Tony 16:09 提过但未回复方案）：Major/National 用 datalist 打字才弹候选，Tony 觉得"看不到选择"，我提了方案 A（改 select + Other 输入框，推荐）/ B（保留 datalist 加提示），等 Tony 定。
  - 2026-12-10 Tony (m19722)：**加 2 个国籍国旗 + 扩充内置地点清单**（本地 Sales-Target-2026 专属，不碰 BMS v2）。`lib/map-feature.js`：COUNTRY_FLAGS/COUNTRIES 加 Hong Kong 🇭🇰 + Netherlands 🇳🇱；PLACES 从 20 扩到 **92** 条（越南 63 省市 + 常见工业区 VSIP1/2/Amata/Nhơn Trạch/Cát Lái/Trà Nóc 等；另补 Đà Lạt、TP.HCM 全称/Hồ Chí Minh 别名）。备份 `backups/map-feature.js.bak.20261210-175831`。node --check OK；CDP 验证：HK/NL 进 datalist、HK 国旗显示在卡片、Đà Lạt 能落点；清理测试 localStorage。**未 push**。
  - 2026-12-10 Tony (m19777)：**左右侧栏走马灯 + 年份折叠**（本地 Sales-Target-2026 地图专属，不碰 BMS v2）。Tony 确认：两侧栏（左 AREA / 右 PROJECTS）都做，速度 ~18px/s（约 4s 一张卡），**不要暂停按钮**（悬停即停），默认常开像大屏数据；年份列表**默认折叠**，点标题「YEAR / AREA」展开、点年份选中后自动收起。实现：`index.html` 加 `.mf-marquee/.mf-mq-track/.mf-mq-item` CSS（双份内容 translateY(0→-50%) 无缝循环 + mask 上下渐隐 + `:hover/:focus-within` 暂停）+ `.mf-year-wrap` 折叠 CSS；`#mfAreaList`/`#mfProjList` 从 `overflow:auto` 改为走马灯视口。`lib/map-feature.js` 加 `marquee(el,html)`（双份内容、`offsetHeight` 量高——注意 3D 翻牌期间 `getBoundingClientRect` 会因旋转失真，必须用 offsetHeight；时长变量挂在 track 上才能被动画声明读到）、render 用 marquee 替代 innerHTML、年份标题 click 切换 `.year-open`、选年份后收起。备份 `backups/*.bak.20261210-210723`（+ 诊断期 `*.211245`/`*.preMarqueeDiag`）。CDP 实测：30 项目时 PROJECTS 轨道 on/dur 150s、AREA on/dur 42s、`animationPlayState` 悬停 paused→移开 running、编辑点击仍打开弹窗、年份折叠/展开/选中后收起正常；6 条 seed 因装得下不滚（正确）。node --check OK；测试 localStorage 已清。**未 push**。
- 同日 Tony (m19667) 加**删除按钮**：只在编辑已有项目时显示（新增隐藏），无确认框。**🚨 红线：绝不删 BMS v2 数据，只删本地 PROJECT MAP 列表**（Tony 原话 "dont delete my Bmsv2 data"）。实现：新增 `mfDelete` 按钮 + `.mf-btn.danger` 样式（index.html）；`DEL_KEY='st2026.map.deleted'` 存已删项目名，`load()` 过滤掉已删的（含 seed，刷新不复活）、`openEdit` 按 editIdx 显隐按钮、删除 handler 只 `projects.splice` + 写本地两个 localStorage + toast，**完全不调用 `__mapBmsSync`**。备份 `backups/*.bak.20261210-165127`。CDP 验证：新增模式 display:none / 编辑模式显示、删 HaLan 后 6→5 且刷新仍 5（seed 不复活）、**插桩 `__mapBmsSync.fetchBids/saveBid` 删除全程零调用（bmsCalls=[]）**、三语 del/deleted 文案、node --check OK。**未 push**。
- 2026-12-10: 上述 PROJECT MAP 三项（删除按钮 / 国旗+地点扩充 / 走马灯+年份折叠）一并由 Tony 授权 push → commit `1c2aae6` 已推 `origin/main`（68a47b5..1c2aae6，本地与 remote sha 一致）。未跟踪的备份/mockup/截图照例未纳入提交。
- 2026-12-10 **Annual Achievement 仪表盘：刻度提亮 + 动态感**（Tony 发截图说「刻度 0/20/40/60/80/100% 颜色太沉看不见，再加点动态的感觉」，采纳 1+2+3 层方案）。改动只在 `index.html`，不碰 BMS v2、不动数据口径：
  - **刻度**：`axisLabel` `#3f5a75` → rich text 分档 `mid #9fc4e0` / `edge #00d4ff`（0% 与 100% 单独高亮），`distance -6 → -15`、`fontSize 10 → 10.5`、`fontWeight 600` + `textShadowColor rgba(0,212,255,.45~.85)` 冷光。**实测对比度 2.51:1 → 9.79:1**（面板底色 #0a172a，WCAG 计算）。
  - **结构**：`splitLine` 颜色 `.16 → .30`、长度 `8 → 10`；未达成段 `rgba(255,255,255,.07)` → `rgba(0,150,220,.14)`（灰弧改蓝，轮廓才完整）；`#gauge` 高度 `140 → 152px`。
  - **动效**（纯 CSS + DOM，不每帧 `setOption`）：①弧端脉冲点 `.gauge-pulse`（9px 发光点，`gaugePulse 2.4s` 呼吸 + `::after` 扩散环 `gaugeRing 2.4s`），位置由 `placeGaugeDot(pct)` 按 `θ = 210 − 240·pct/100` 数学定位，**以 canvas `clientWidth/clientHeight` 为基准**（不是 `.gauge-wrap`——stage 有 `transform:scale` 缩放，用 wrap 会算错）；②呼吸光晕 `.gauge-glow`（radial-gradient 青雾，`gaugeBreath 4s`）；③中心数字滚动：ECharts `detail` 关掉（`detail:{show:false}` `title:{show:false}`），改由 DOM `#gaugeNum` 跑 rAF 900ms ease-out cubic，与弧 900ms `cubicOut` 同步生长。全部加 `@media (prefers-reduced-motion: reduce)` 兜底。
  - 新增 `GAUGE_R = 0.94`（弧半径 / min(w,h)/2）、`rollRAF`、`lastRevPct`；`resize` 时补 `placeGaugeDot(lastRevPct)` 重定位。
  - 备份 `backups/index.html.bak.pre-gauge-20261210-234219`（sha `cad34fa5…`，与改前一致）。验证：`node --check` 等价的全 inline script 解析 2 块 0 错；DOM 探针确认 `dotAnim: gaugePulse 2.4s` / `glowAnim: gaugeBreath 4s` 生效、数字从 65%→67% 滚动到位；多时点截图（virtual-time 900/1500/2600ms）像素差 bbox 非空，证明动画在跑；1920×1080 EN/ZH 两语截图确认无重叠、无溢出。对比图 `shots/gauge-before-after.png`。**未 push**。
- 2026-12-11: 上述仪表盘改动经 Tony 授权 push → commit `97f900e` 已推 `origin/main`（816bf8b..97f900e，本地与 remote sha 一致）。未跟踪的 `backups/` `mockup/` 与新增截图照例未纳入提交。

- 2026-12-11 **目标值改为跟 BMS v2 云端同源（`settings/targets`）**（与 BMS v2 同日改动配套）：起因=年度目标在 `tools/build_snapshot.py` 的 `TARGETS` 和 `lib/live-sync.js` 里各硬编码一份，BMS v2 里再一份，改一处三处打架。做法：①`lib/live-sync.js` 加 `TARGETS_DOC='settings/targets'`、`targetsUrl()`、`fetchTargets(timeoutMs=8000)`（**404 视为"文档还没建"，不是错误**；`.catch` 一律 resolve null，**永不 reject**——一份 settings 文档不该把大屏搞白屏）、`applyTargets(t)`、`qRevenueTargets()`；`calcRevenue` 多返回 `targetQuarters`；**`fetchLive()` 改成先取目标再取主数据**（顺序不能反，`transform()` 一跑就把目标烤进结果里了，反了会先渲染一帧默认值再跳数）。②`index.html` 的 `qTgt=revTgt/4` 换成 `qTgts = rev.targetQuarters?.length===4 ? ... : 均分兜底`，图表目标线 `data:qTgts`（不再是一条平线）、季度卡 `qTgtI = qTgts[i]` 各自算百分比。③`tools/build_snapshot.py` 原 `TARGETS` 改名 `DEFAULT_TARGETS` + `TARGETS=dict(...)`，新增 `load_targets(proj)` 读 `data/targets.json`（只收正数，缺失/损坏一律回落默认值、绝不让构建失败）、`revenue_quarter_targets()`，快照多出 `revenue.targetQuarters`。④新增 `tools/sync_targets.py`（`--dry-run`/`--clear`）：从云端拉目标写 `data/targets.json`，**网络失败或 404 时不覆盖已有文件**（一次抖动不能把好数据换成默认值）。验证：重建快照与改前**逐字段一致**（仅 `generatedAt` 与新增字段不同，营收 937.4/1400=67.0%、缺口 462.6、季度 0/235/580/122.4 全对）；用临时文档 `settings/targets_test` 证明云端改值能穿透到两端（2000/400/20/24/200/20/800 + 季度 [400,500,600,500] → 大屏 Target 2,000、缺口 −1,062.6、仪表盘 47%、四季度卡 400/500/600/500 且虚线目标线呈阶梯状），测试文档已删除、生产文档复核未动。**未 push**。
  - 同日推送上线：`index.html`/`lib/live-sync.js`/`tools/build_snapshot.py`/`tools/sync_targets.py`/`data/targets.json`/`data/sales-target-2026.{js,json}`/`PROJECT.md` 提交 **`d98f4fe`** 已推 `sales-target-2026` main（81c8d5b..d98f4fe）。线上 `https://tony80-del.github.io/sales-target-2026/` HTTP 200，线上 `index.html` SHA-256 `2d8b6ae27c0d8384addb10c2ab0a596e0b9d3e8379e073a1a8c769546f1c1fed` 与本地相同；`lib/live-sync.js` 线上含 `fetchTargets`/`TARGETS_DOC` 6 处；快照缓存戳 `v=2cab34a6` 与文件 sha 前 8 位一致，线上快照含 `"targetQuarters":[350,350,350,350]`。`backups/`、`mockup/`、`shots/`、`AUDIT-Q1Q4-20261211.md` 未纳入提交。
- 2026-12-14: 线上版走马灯修复（Tony 反馈 https 版看不到走马灯）。根因：代码其实已随 `816bf8b` 上线（live/local SHA 一致），但线上只有 6 个 seed 项目，564px 内容 < 576px 视口，按"装得下不滚"规则静止；且 localStorage 按 origin 隔离，本机新增项目不在线上。应 Tony 选"改触发条件让种子也滚"：`lib/map-feature.js` 重写 `marquee()` —— 克隆偶数份（copies = max(2, 2·ceil(视口/单份))，单位 `unit` 永久挂首位只增删克隆，避免 offsetHeight 量不到），一份不够高时多拼几份保证 translateY(-50%) 两半等高且盖满视口；空列表(<40px)不滚；时长按 (copies/2)·h / 18px/s。备份 `backups/map-feature.js.bak.20261214-095250`。CDP 实测（本机 + 线上 https 均）：PROJECTS on/copies 4/63s、AREA on/copies 8/35s、animation=mfMarquee、悬停 paused→移开 running、半轨 1128px ≥ 视口 576px 无露白。commit `142f070` 已 push，Pages 重建后 live SHA=`02075ac…` 与本地一致、浏览器实测动画在跑。
- 2026-12-14 **主页终态卡片季度自动轮播**（Tony 先要按钮切换、后改口「i wanted in auto switch . no need set button in there」，确认参数 4s / Total→Q1→Q2→Q3→Q4 / 悬停暂停）。只改 `index.html`：删掉上一版 `#ocQSwitch` 按钮条，改为标题右侧呼吸灯标识 `Showing · Q2`（三语 ocShowing/ocAll）；新增 `OC_CYCLE`/`startOcCycle()`/`bindOutcomeAutoCycle()` 定时器，每 4s 前进一季、悬停 `#ocPanel` 暂停、移开继续；chip 季度小标签保留（Total 视图显示）。备份 `backups/index.html.bak.20261214-112122`（按钮版之前的版本）。CDP 实测：自动走 Q1→Q2→Q4→Total→Q1、悬停 5s 不动/移开 4.6s 前进、三语标识正确、无 JS 错。commit `196931f` 已 push。

- 2026-12-14 **地图项目升级为云端双向同步**（Tony 反馈「local Major 填了，online 看不到」；根因：项目清单只存 `localStorage`，按 origin 隔离，云端从不带 Major/National）。从 Tony 的 Chrome profile leveldb 挖出本机 27 条真实项目（Major/National 全填好）作迁移素材。做法（**不建新集合**）：在 `mgd-bms-v2/bms_data/master` 文档加一个 `data.mapProjects` 字段，复用 `PATCH + updateMask.fieldPaths=data.mapProjects`，bids 与其余 13 集合分毫不动。改 `lib/map-bms-sync.js` 加 `fetchMapProjects/saveMapProjects`（全字段 stringValue 存取，删除用 `deleted:'1'` 墓碑）；改 `lib/map-feature.js`：`syncFromCloud()`（云端有 mapProjects 即为真相源→`applyCloud()` 覆盖本地；无该字段且本地有真实数据→首次 `cloudPush(true)` 迁移；离线→退回旧 `hydrateFromCloud()`）、`startCloudPoll()` 20s 轮询、`cloudPush()` 整份写回；保存/删除都 push（6 个 seed 另保留 `saveBid` 补 bids 的 location/area/amount）。启动时 `syncFromCloud(true)` 替代原 `hydrateFromCloud()`。备份 `backups/*.bak.20261214-134334`（index.html / map-feature.js / map-bms-sync.js）。
  - 验证：①纯 SEED 空白 profile 启动**不写云**（云仍无 mapProjects）；②用 Tony 真实 27 条 profile 启动 → 云端出现 27 条（HaLan=Fertilizer、WGR=Furniture/Netherlands、FREEZE-DRY=Coffee/India 全对）；③空白 profile 再开 → 27 条从云拉回（localStorage 镜像 27）；④双浏览器：一端新增 `ZZ SYNC TEST` → 另一端 ~14s 后自动出现；⑤清理测试项后云=27 条；⑥**bids sha `96b478940f5cb375` 前后逐字节一致**，data keys 14→15（只多 mapProjects）。`node --check` 两文件 OK。
  - ⚠️ 6 个 seed 在本机的自定义名（`SLP`/`Phyto Long Hau`）与 BID 表的 `SLP Launching`/`Phyto Long Hau` 不同名 → 云端清单以本机名为准，这两条的 saveBid 回写不再命中（area/amount 由 mapProjects 带过去）；如需恢复 bids 回写要改 BID 表加别名。
  - **未 commit 未 push**（ Tony 要检查后再定）。云端的 27 条 mapProjects 已写入（生产数据，非测试）。

- 2026-12-16 **HaLan Fertilizer 金额不计营收 + Design Pkg 标注**（Tony "one by one" item 1：他自己删了 est amount 但云端仍 69B，要求大屏不显示金额并注明仅 Design Pkg）。做法：在 `tools/build_snapshot.py` + `lib/live-sync.js` 两处口径用 `DESIGN_ONLY_PROJECTS = ("HaLan Fertilizer",)` 把该 deal 的 `amount` 强制为 `null`（69B 从营收剔除，Won 计数保留 7），打 `flag="designOnly"`；`index.html` 加三语 footer note `n5` + 季度中标表 `.design-tag` 小标签（仅 Design Pkg / Design Pkg only / Chỉ Design Pkg），CSS `.design-tag` 琥珀色 pill。VSIP3/SMS 排除按要求留到 item 2：`EXCLUDED_PROJECTS = ()`/`[]`（原值已备份）。改前备份 `backups/*.bak.20261215-134759`。新云端只读备份 `data/raw/BMS_Full_Backup_2026-12-16-live.json`，重跑快照缓存戳 `v=2ec4c524`。验证：reconcile 两备份 Python=JS 逐项一致、`node --check` / `py_compile` 通过、dump-dom `?lang=zh|en|vi` footer 三语正确、`?q=Q4&lang=en` 中标表 HaLan 行显示 `Design Pkg only` + `N/A`、零 console error。新数：营收 **937.4**（−69B）、中标仍 7 条。截图 `/tmp/st-halan-q4.png`（当前模型未能视觉查看）。后 Tony 说 "ok push up" → commit `4e272ce` 已 push `origin/main`（341e764..4e272ce）；Pages 重建后线上 `index.html` / `lib/live-sync.js` / 快照 sha 与本地逐字节一致，缓存戳 `v=2ac66a25`，`AMOUNT_HIDDEN_PROJECTS` 3 处 / `DESIGN_ONLY_PROJECTS` 4 处在线。**已上线**。

- 2026-12-16 **item 2：Sembcorp VSIP3 SMS 金额同样不计营收**（Tony 确认「also same」、HP-VSIP3 保留不动）。关键判断：Sembcorp 的 bid 是 Firewall System，不能套 Design Pkg 标签，所以拆成两条规则：`AMOUNT_HIDDEN_PROJECTS = ("HaLan Fertilizer", "Sembcorp VSIP3 SMS")`（两条都清金额显示 N/A）+ `DESIGN_ONLY_PROJECTS = ("HaLan Fertilizer",)`（只有 HaLan 打 designOnly 标签）。两处口径 + 三语 footer note 同步更新（note 现在同时点名两条，Design Pkg 只标 HaLan）。`EXCLUDED_PROJECTS` 仍留空（不移除项目，只隐藏金额，Won 计数仍 7）。改前备份 `backups/*.bak.20261216-101931`。快照基于 `data/raw/BMS_Full_Backup_2026-12-16-live.json` 重建，缓存戳 `v=2ac66a25`。验证：reconcile 逐项一致（营收季度 `[0,235,580,119.5]` 总 **934.5**，Won `[0,2,2,3]`）、node --check/py_compile 通过、三语 footer 正确、Q4 表 DOM 实测三行（TAVADA 119.5B / HaLan **Design Pkg only + N/A** / Sembcorp **N/A 且无 design 标签**）、零 JS error。**未 commit 未 push**。
