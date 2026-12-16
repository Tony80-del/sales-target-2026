/* =====================================================================
   Sales Target 2026 — 实时快照转换器（JS 移植版）
   ---------------------------------------------------------------------
   与 tools/build_snapshot.py 口径逐行对应。两份实现必须一致：
     python3 tools/reconcile.py data/raw/<同一份>.json
   本文件只读 BMS **v2** 云端文档（mgd-bms-v2 / bms_data/master）。
   绝不引用 mgd-bms / MGD2026 / v1 的任何东西。
   ===================================================================== */
(function (root) {
  'use strict';

  var YEAR = 2026;
  var QN = ['Q1', 'Q2', 'Q3', 'Q4'];
  /* ---- 目标值：默认值只是兜底，真实值从 Firestore settings/targets 读 ----
     2026-12-11 起，目标不再是写死常量。BMS v2 的 Annual Target 页和大屏
     读的是同一份 settings/targets，改一处两边都变。
     下面这组数字仅在云端不可达 / 文档缺失时生效。 */
  var TARGETS = { revenue: 1400.0, sales: 250.0, bidA: 16, bidB: 16,
                  newContacts: 160, events: 14, bms: 100, interactions: 600 };
  /* 季度营收目标：云端 revenueQuarters 给了就用，否则年均分 */
  var REVENUE_QUARTERS = null;
  function qRevenueTargets() {
    if (Array.isArray(REVENUE_QUARTERS) && REVENUE_QUARTERS.length === 4) {
      return REVENUE_QUARTERS.slice();
    }
    return [TARGETS.revenue / 4, TARGETS.revenue / 4, TARGETS.revenue / 4, TARGETS.revenue / 4];
  }
  /* 把云端文档套用到 TARGETS 上。任何非正数 / 非数字字段一律忽略，
     半填的文档绝不能让某个目标变成 0（否则百分比会除零）。 */
  function applyTargets(t) {
    if (!t || typeof t !== 'object') return [];
    var applied = [];
    function num(v) { return (typeof v === 'number' && isFinite(v) && v > 0) ? v : null; }
    function put(k, v) {
      var n = num(v);
      if (n === null) return;
      if (TARGETS[k] !== n) applied.push(k + ':' + TARGETS[k] + '→' + n);
      TARGETS[k] = n;
    }
    put('revenue', t.revenue);       put('sales', t.sales);
    put('bidA', t.bidA);             put('bidB', t.bidB);
    put('newContacts', t.newContacts); put('events', t.events);
    put('bms', t.bms);               put('interactions', t.interactions);
    var rq = t.revenueQuarters;
    if (Array.isArray(rq) && rq.length === 4 && rq.every(function (x) { return num(x) !== null; })) {
      REVENUE_QUARTERS = rq.map(function (x) { return num(x); });
    } else {
      REVENUE_QUARTERS = null;
    }
    return applied;
  }
  var INTERACTION_BASE = [63, 62, 0, 0];
  var BMS_QUARTERLY = [25, 10, 70, 95];
  var REVENUE_QUARTER_FALLBACK = ['target', 'result.date', 'bid.startDate'];
  var BID_REQUIRED_STAGE = ['bidding', '投标中'];
  /* 排除项目（Tony 2026-12-15 定）：大屏任何口径都不展示，不动 BMS v2 数据。 */
  /* ⏸ 暂时为空：Tony 2026-12-16 要求 one by one，VSIP3/SMS 留到 item 2 再启用 */
  var EXCLUDED_PROJECTS = [];
  /* 仅设计合同中标标注：保留 Won/营收，中标明细加注脚。 */
  var AMOUNT_HIDDEN_PROJECTS = ['HaLan Fertilizer', 'Sembcorp VSIP3 SMS'];
  var DESIGN_ONLY_PROJECTS = ['HaLan Fertilizer'];
  var MONTH_MAP = { jan:1, feb:2, mar:3, apr:4, may:5, jun:6,
                    jul:7, aug:8, sep:9, sept:9, oct:10, otc:10, nov:11, dec:12 };
  var STATUS_MAP = { won:'Won', lost:'Close', closed:'Close',
                     cancelled:'Cancel', canceled:'Cancel', refused:'Refuse' };

  /* ---- 基础工具 ---- */
  function unwrap(v) {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      if ('mapValue' in v) return unwrap(v.mapValue && v.mapValue.fields || {});
      if ('arrayValue' in v) return (v.arrayValue.values || []).map(unwrap);
      var keys = ['stringValue','integerValue','doubleValue','booleanValue',
                  'timestampValue','nullValue'];
      for (var i = 0; i < keys.length; i++) {
        if (keys[i] in v) {
          var x = v[keys[i]];
          if (keys[i] === 'integerValue') return parseInt(x, 10);
          if (keys[i] === 'doubleValue') return parseFloat(x);
          return x;
        }
      }
      var out = {};
      Object.keys(v).forEach(function (k) { out[k] = unwrap(v[k]); });
      return out;
    }
    if (Array.isArray(v)) return v.map(unwrap);
    return v;
  }
  function asList(v) { return Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.keys(v).map(function(k){return v[k];}) : []); }
  function str(v) { return v === null || v === undefined ? '' : String(v).trim(); }
  function monthOf(text) {
    if (text === null || text === undefined) return null;
    var s = str(text);
    if (!s || s === '—' || s === '-' || s === 'N/A' || s === 'n/a') return null;
    var m = /^(\d{4})-(\d{2})/.exec(s);
    if (m) { var y = parseInt(m[1],10), mo = parseInt(m[2],10); return (y === YEAR && mo >= 1 && mo <= 12) ? mo : null; }
    m = /(\d{1,2})\s*[-/ ]?\s*([A-Za-z]{3,})/.exec(s);
    if (m) { var a = MONTH_MAP[m[2].toLowerCase().slice(0,3)] || MONTH_MAP[m[2].toLowerCase().slice(0,4)]; if (a) return a; }
    m = /([A-Za-z]{3,})\s*(\d{1,2})/.exec(s);
    if (m) { var b = MONTH_MAP[m[1].toLowerCase().slice(0,3)] || MONTH_MAP[m[1].toLowerCase().slice(0,4)]; if (b) return b; }
    return null;
  }
  function parseAmount(val) {
    if (val === null || val === undefined) return null;
    var s = str(val).replace(/[,\s]/g, '');
    if (!/^\d+(\.\d+)?$/.test(s)) return null;
    var n = parseFloat(s);
    if (!(n > 0)) return null;
    return Math.round((n >= 1000000 ? n / 1e9 : n) * 100) / 100;
  }
  function quarterOf(mo) { return mo === null || mo === undefined ? null : 'Q' + (Math.floor((mo - 1) / 3) + 1); }
  function isoDate(text) {
    if (text === null || text === undefined) return null;
    var s = str(text).split('·')[0].trim();
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (m) return parseInt(m[1],10) === YEAR ? s : null;
    m = /^(\d{1,2})\s+([A-Za-z]{3,})\.?\s*(\d{4})?$/.exec(s);
    if (m) {
      var mo = MONTH_MAP[m[2].toLowerCase().slice(0,3)] || MONTH_MAP[m[2].toLowerCase().slice(0,4)];
      var y = m[3] ? parseInt(m[3],10) : YEAR;
      if (mo && y === YEAR) return String(y) + '-' + ('0'+mo).slice(-2) + '-' + ('0'+parseInt(m[1],10)).slice(-2);
    }
    return null;
  }
  function normCategory(v) { var c = str(v).toUpperCase(); return (c === 'A' || c === 'B') ? c : null; }
  function r2(n) { return Math.round(n * 100) / 100; }
  function r1(n) { return Math.round(n * 10) / 10; }

  /* ---- 各 KPI：与 build_snapshot.py 一一对应 ---- */
  function calcRevenue(data) {
    var byName = {};
    asList(data.bids).forEach(function (b) { var n = str(b.projectName); if (n) byName[n] = b; });
    var quarterly = {Q1:0,Q2:0,Q3:0,Q4:0}, deals = [], dropped = [];
    asList(data.projectTracking).forEach(function (p) {
      var res = p.result || {};
      if (str(res.status).toLowerCase().indexOf('won') !== 0) return;
      var name = str(p.name);
      if (EXCLUDED_PROJECTS.indexOf(name) > -1) return;
      var bidKey = str(p.filledFromBid), bid = byName[bidKey] || {};
      var month = null, via = null;
      REVENUE_QUARTER_FALLBACK.some(function (key) {
        var cand = null;
        if (key === 'target') cand = monthOf(p.target);
        else if (key === 'result.date') cand = monthOf(res.date);
        else cand = monthOf(bid.startDate);
        if (cand) { month = cand; via = key; return true; }
        return false;
      });
      var amount = parseAmount(bid.estimatedValue);
      if (amount === null) amount = parseAmount(p.estValue);
      if (AMOUNT_HIDDEN_PROJECTS.indexOf(name) > -1) amount = null;
      var q = quarterOf(month);
      if (q) quarterly[q] += (amount || 0);
      var deal = { name:name, amount:amount, quarter:q, month:month,
                   date:str(res.date).split('·')[0].trim() || null, via:via, bid:bidKey || null };
      if (DESIGN_ONLY_PROJECTS.indexOf(name) > -1) deal.flag = 'designOnly';
      deals.push(deal);
      if (!q) dropped.push({ name:name, reason:'三个日期都解析不出 2026 年内月份' });
    });
    deals.sort(function (x, y) { return (y.amount === null ? -1 : y.amount) - (x.amount === null ? -1 : x.amount); });
    var total = r2(QN.reduce(function (s,q) { return s + quarterly[q]; }, 0));
    return { quarterly: QN.map(function(q){return r2(quarterly[q]);}), total: total,
             target: TARGETS.revenue, pct: TARGETS.revenue ? r1(total / TARGETS.revenue * 100) : null,
             gap: r2(TARGETS.revenue - total),
             /* 季度目标：云端可给自定义拆分，没给就是年均分（2026-12-11） */
             targetQuarters: qRevenueTargets(),
             count: deals.length, deals: deals, dropped: dropped };
  }

  function calcBids(data) {
    function z2() { return [0,0]; }
    var q = {Q1:z2(),Q2:z2(),Q3:z2(),Q4:z2()};
    var qAll = {Q1:z2(),Q2:z2(),Q3:z2(),Q4:z2()};
    var detail = { A:{Q1:[],Q2:[],Q3:[],Q4:[]}, B:{Q1:[],Q2:[],Q3:[],Q4:[]} };
    asList(data.bids).forEach(function (b) {
      var mo = monthOf(b.startDate), cat = normCategory(b.category);
      if (mo === null || !cat) return;
      var idx = cat === 'A' ? 0 : 1, qn = quarterOf(mo);
      qAll[qn][idx]++;
      var stage = str(b.stageContent).toLowerCase();
      if (BID_REQUIRED_STAGE.some(function (x) { return stage.indexOf(x) > -1; })) {
        q[qn][idx]++;
        detail[cat][qn].push({ name:str(b.projectName), customer:str(b.customerName),
          start:str(b.startDate), amount:parseAmount(b.estimatedValue),
          pic:str(b.personInCharge), stage:str(b.stageContent) });
      }
    });
    return { A:QN.map(function(x){return q[x][0];}), B:QN.map(function(x){return q[x][1];}),
             A_all:QN.map(function(x){return qAll[x][0];}), B_all:QN.map(function(x){return qAll[x][1];}),
             targetA:TARGETS.bidA, targetB:TARGETS.bidB, detail:detail };
  }

  function calcNewContacts(data) {
    var q = {Q1:0,Q2:0,Q3:0,Q4:0}, months = {};
    asList(data.customers).forEach(function (c) {
      var mo = monthOf(c.createdDate); if (mo === null) return;
      q[quarterOf(mo)]++; months[mo] = (months[mo] || 0) + 1;
    });
    var monthly = {};
    Object.keys(months).map(Number).sort(function(a,b){return a-b;}).forEach(function(k){ monthly[String(k)] = months[k]; });
    return { quarterly: QN.map(function(x){return q[x];}), total: QN.reduce(function(s,x){return s+q[x];},0),
             target: TARGETS.newContacts, monthly: monthly };
  }

  function calcEvents(data) {
    var q = {Q1:0,Q2:0,Q3:0,Q4:0}, seen = {}, dupes = 0;
    asList(data.chambers).forEach(function (c) {
      var mo = monthOf(c.attendanceDate); if (mo === null) return;
      var key = str(c.chamberName || c.name).toLowerCase() + '|' + str(c.attendanceDate);
      if (seen[key]) { dupes++; return; }
      seen[key] = true; q[quarterOf(mo)]++;
    });
    return { quarterly: QN.map(function(x){return q[x];}), total: QN.reduce(function(s,x){return s+q[x];},0),
             target: TARGETS.events, duplicates: dupes };
  }

  function calcInteractions(data) {
    var q = {Q1:0,Q2:0,Q3:0,Q4:0}, recs = {Q1:0,Q2:0,Q3:0,Q4:0};
    asList(data.projects).forEach(function (p) {
      var mo = monthOf(p.interactionDate); if (mo === null) return;
      var qn = quarterOf(mo), n = parseInt(p.interactionCount || 0, 10);
      if (isNaN(n)) n = 0;
      q[qn] += n; recs[qn]++;
    });
    for (var i = 0; i < 4; i++) q[QN[i]] += INTERACTION_BASE[i];
    var total = QN.reduce(function(s,x){return s+q[x];},0);
    return { quarterly: QN.map(function(x){return q[x];}), records: QN.map(function(x){return recs[x];}),
             base: INTERACTION_BASE.slice(), total: total, target: TARGETS.interactions,
             pct: r1(total / TARGETS.interactions * 100) };
  }

  function calcOutcomes(data) {
    var byId = {}, byName = {};
    asList(data.bids).forEach(function (b) {
      var id = str(b.id), name = str(b.projectName || b.customerName);
      if (id) byId[id] = b;
      if (name) byName[name] = b;
    });
    var quarters = {};
    ['Won','Close','Cancel','Refuse'].forEach(function(s){ quarters[s] = [0,0,0,0]; });
    var projects = [];
    asList(data.projectTracking).forEach(function (p) {
      var res = p.result || {}, st = STATUS_MAP[str(res.status).toLowerCase()];
      if (!st) return;
      if (EXCLUDED_PROJECTS.indexOf(str(p.name)) > -1) return;
      var iso = isoDate(res.date), mo = iso ? monthOf(iso) : null, qn = quarterOf(mo);
      var bid = byId[str(p.bidRef)] || byName[str(p.filledFromBid)] || byName[str(p.name)] || {};
      var cat = normCategory(bid.category);
      if (qn) quarters[st][QN.indexOf(qn)]++;
      var proj = { name:str(p.name), status:st, date:iso, quarter:qn, category:cat,
                   reason:str(res.reason) || null, enteredAt:res.enteredAt || null };
      if (DESIGN_ONLY_PROJECTS.indexOf(str(p.name)) > -1) proj.flag = 'designOnly';
      projects.push(proj);
    });
    projects.sort(function (x, y) {
      var a = (x.date || '') + '|' + x.name, b = (y.date || '') + '|' + y.name;
      return a < b ? 1 : (a > b ? -1 : 0);
    });
    var totals = {};
    Object.keys(quarters).forEach(function(s){ totals[s] = quarters[s].reduce(function(a,b){return a+b;},0); });
    var byQuarter = {};
    QN.forEach(function(q){ byQuarter[q] = projects.filter(function(p){return p.quarter === q;}); });
    return { quarterly:quarters, total:totals, projects:projects, byQuarter:byQuarter,
             note:'PFU final result（Won/Close/Cancel/Refuse），按 result.date 归季；bidRef→filledFromBid→项目名 关联 bid 取 category' };
  }

  /* ---- 组装：metaInfo = {generatedAt, source, sourcePath}（对账时两边传同值） ---- */
  function transform(data, metaInfo) {
    metaInfo = metaInfo || {};
    var counts = {};
    ['bids','customers','projects','chambers','projectTracking'].forEach(function(k){ counts[k] = asList(data[k]).length; });
    return {
      meta: {
        generatedAt: metaInfo.generatedAt || new Date().toISOString().slice(0,19).replace('T',' '),
        year: YEAR,
        source: metaInfo.source || 'live:mgd-bms-v2/bms_data/master',
        sourcePath: metaInfo.sourcePath || 'firestore://mgd-bms-v2/bms_data/master',
        counts: counts,
        live: true,
        rules: {
          revenueQuarter: REVENUE_QUARTER_FALLBACK.join(' → '),
          bidFilter: '跟 v2 一致：2026 年内起始 + stageContent 含 Bidding/投标中（A_all/B_all 保留全部起始投标供参考）',
          outcomes: 'PFU 终态是项目生命周期唯一真相源（Tony 2026-12-02 定）：Won/Close(Cancelled→Lost)/Cancel/Refuse 四类，按 result.date 归季',
          interactions: '按 interactionDate 归季，累加 interactionCount + 基数125(Q1=63,Q2=62)，follow v2 Summary',
          bms: 'Tony 手动录入 Q1=25/Q2=10/Q3=70/Q4=95（无真实数据源）',
          amountHidden: 'Tony 2026-12-16 定：' + AMOUNT_HIDDEN_PROJECTS.join('、') + ' 金额不计营收、显示 N/A（仍保留 Won）',
          designOnly: 'Tony 2026-12-16 定：' + DESIGN_ONLY_PROJECTS.join('、') + ' 仅中标设计合同，中标表加 Design Pkg 注脚'
        }
      },
      revenue: calcRevenue(data),
      bids: calcBids(data),
      outcomes: calcOutcomes(data),
      newContacts: calcNewContacts(data),
      events: calcEvents(data),
      interactions: calcInteractions(data),
      bms: { target: TARGETS.bms, value: BMS_QUARTERLY.slice(),
             note:'Tony 2026-12-02 手动录入 Q1=25/Q2=10/Q3=70/Q4=95（无真实数据源）' }
    };
  }

  /* ---- 云端读取：只读 BMS v2，绝不触碰 v1 ---- */
  var V2_PROJECT = 'mgd-bms-v2';
  var V2_DOC = 'bms_data/master';
  var V2_KEY = 'AIzaSyDTCYDyKei8c1hohnqKgbhEtwg7Ghl_dHY'; // 与 v2 线上页公开的同值
  /* 目标文档：与 BMS v2 的 Annual Target 页同一个（2026-12-11） */
  var TARGETS_DOC = 'settings/targets';
  function v2MasterUrl() {
    return 'https://firestore.googleapis.com/v1/projects/' + V2_PROJECT +
           '/databases/(default)/documents/' + V2_DOC + '?key=' + V2_KEY +
           '&_=' + Date.now();
  }
  function targetsUrl() {
    return 'https://firestore.googleapis.com/v1/projects/' + V2_PROJECT +
           '/databases/(default)/documents/' + TARGETS_DOC + '?key=' + V2_KEY +
           '&_=' + Date.now();
  }
  /* 目标文档是**可选**的：拿不到就沿用内置默认值，绝不让大屏因为
     一份 settings 文档而白屏。所以这个 Promise 永不 reject。 */
  function fetchTargets(timeoutMs) {
    timeoutMs = timeoutMs || 8000;
    return new Promise(function (resolve) {
      var done = false;
      var timer = setTimeout(function () {
        if (!done) { done = true; resolve(null); }
      }, timeoutMs);
      fetch(targetsUrl(), { method: 'GET', cache: 'no-store' })
        .then(function (r) {
          /* 404 = 文档还没建，属于正常情况，不是错误 */
          if (r.status === 404) return null;
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.json();
        })
        .then(function (doc) {
          if (done) return;
          done = true; clearTimeout(timer);
          if (!doc) { resolve(null); return; }
          var t = unwrap(doc.fields || {});
          var applied = applyTargets(t);
          resolve({ targets: TARGETS, quarters: qRevenueTargets(), applied: applied });
        })
        .catch(function () { if (!done) { done = true; clearTimeout(timer); resolve(null); } });
    });
  }
  /* 先取目标、再取主数据 —— 顺序不能反：transform() 一跑就把目标
     写进结果里了，反了就会用默认值渲染一帧再跳数。 */
  function fetchLive(timeoutMs) {
    timeoutMs = timeoutMs || 15000;
    return fetchTargets().then(function () {
      return new Promise(function (resolve, reject) {
        var done = false;
        var timer = setTimeout(function () { if (!done) { done = true; reject(new Error('timeout')); } }, timeoutMs);
        fetch(v2MasterUrl(), { method: 'GET', cache: 'no-store' })
          .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
          .then(function (doc) {
            if (done) return;
            done = true; clearTimeout(timer);
            var data = unwrap(doc.fields && doc.fields.data ? doc.fields.data : doc);
            resolve(transform(data));
          })
          .catch(function (e) { if (!done) { done = true; clearTimeout(timer); reject(e); } });
      });
    });
  }

  var api = { unwrap:unwrap, transform:transform, fetchLive:fetchLive,
              fetchTargets:fetchTargets, applyTargets:applyTargets,
              qRevenueTargets:qRevenueTargets, TARGETS:TARGETS,
              V2_PROJECT:V2_PROJECT, V2_DOC:V2_DOC, TARGETS_DOC:TARGETS_DOC };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.__salesLive = api; }
})(typeof window !== 'undefined' ? window : globalThis);
