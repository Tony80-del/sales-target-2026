/* ===================================================================
   工程分布图 / Project Map — 中栏两卡 180° 真翻牌 + ECharts GL 3D 挤压地图
   - 点中栏「🗺 工程地图」：正面（Quarterly Revenue + Won Projects 两张卡）
     180° 翻入 → 背面地图占这两张卡的位置。左右栏、Outcome、页头页脚全部不动。
   - [3D 试验版] 地图用 echarts-gl map3D + 内联 geojson（lib/vietnam-geo.js）：
     64 省按工程量挤出高度（真立体俯瞰），可旋转/缩放，工程圆点 scatter3D 浮在省上方。
     试验版；回滚点见 backups/*pre-3dmap.20261209-001538（含旧 2D 版）。
   - 工程数据存 localStorage（st2026.map.projects），绝不回写 BMS v2。
   =================================================================== */
(function () {
  'use strict';

  /* 地点 → geojson 省中心真实经纬度（位置准确的依据） */
  var PLACES = [
    { n:'Hà Nội (河内)', lon:105.7159, lat:20.9754 },
    { n:'Hải Phòng (海防)', lon:106.6687, lat:20.8550 },
    { n:'Hưng Yên (兴安)', lon:106.1287, lat:20.8131 },
    { n:'Bắc Ninh (北宁)', lon:106.1751, lat:21.1290 },
    { n:'Thái Nguyên (太原)', lon:105.8948, lat:21.6982 },
    { n:'Quảng Ninh (广宁)', lon:107.3227, lat:21.2888 },
    { n:'Đà Nẵng (岘港)', lon:108.0769, lat:16.0638 },
    { n:'Quy Nhơn / Bình Định', lon:108.9786, lat:14.1248 },
    { n:'TP.HCM (胡志明)', lon:106.7200, lat:10.7324 },
    { n:'Bình Dương (平阳)', lon:106.6562, lat:11.1692 },
    { n:'Đồng Nai (同奈)', lon:107.1405, lat:11.0461 },
    { n:'Long An (隆安)', lon:106.1270, lat:10.7065 },
    { n:'Tây Ninh (西宁)', lon:106.1501, lat:11.3537 },
    { n:'Vũng Tàu (头顿)', lon:107.2748, lat:10.5420 },
    { n:'Tiền Giang (前江)', lon:106.3068, lat:10.4046 },
    { n:'Cần Thơ (芹苴)', lon:105.5590, lat:10.1201 },
    { n:'Nam Thuan IP', lon:106.7000, lat:10.5000 },   // 同奈/头顿工业区
    { n:'Long Hau IP', lon:106.6300, lat:10.7200 },    // 隆安工业区
    { n:'VSIP 3', lon:106.6562, lat:11.1692 },         // 平阳 VSIP3
    { n:'Phú Mỹ IP', lon:107.1000, lat:10.5300 }       // 头顿富美工业区
  ];
  var KEY = 'st2026.map.projects';
  /* 地图项目 → BMS v2 (mgd-bms-v2) bids 文档 id；用于编辑写回云（金额 B↔VND ×1e9） */
  var BID = {
    'HaLan Fertilizer':'BID-1791859142422',
    'Giao Hang Nhanh':'BID-1789623846187',
    'TAVADA PHARMA':'BID-1791968153495',
    'Sembcorp VSIP3':'B-1782825246729-ovg7qi5xz5',
    'SLP Launching':'BID-1789623659015',
    'Phyto Long Hau':'BID-1789624181259'
  };
  var SEED = [
    { name:'HaLan Fertilizer', loc:'Vũng Tàu (头顿)', year:2026, status:'done', amount:69, area:45000 },
    { name:'Giao Hang Nhanh', loc:'Hưng Yên (兴安)', year:2026, status:'done', amount:200, area:32000 },
    { name:'TAVADA PHARMA', loc:'Tây Ninh (西宁)', year:2026, status:'doing', amount:119.5, area:58000 },
    { name:'Sembcorp VSIP3', loc:'VSIP 3', year:2025, status:'done', amount:45, area:25000 },
    { name:'SLP Launching', loc:'Nam Thuan IP', year:2026, status:'doing', amount:580, area:72000 },
    { name:'Phyto Long Hau', loc:'Long Hau IP', year:2024, status:'done', amount:35, area:18000 }
  ];
  var I18N = {
    zh:{ mapTitle:'工程分布图', openTxt:'工程地图', doing:'施工中', done:'已完成', flip:'翻回', edit:'编辑',
      years:'年份 / 面积', all:'全部', areaSub:'建筑面积 (m²)', areaTotal:'总建筑面积', projects:'工程列表',
      editTitle:'编辑工程项目', name:'工程名称', loc:'地点', year:'年份', status:'状态', amt:'工程金额 (B VND)',
      area:'建筑面积 (m²)', cancel:'取消', save:'保存', doingS:'施工中', doneS:'已完成', total:'合计',
      foot:'鼠标悬停省份高亮 · 滚轮缩放 · 拖动地图 · 点工程编辑', dotTip:'{name}<br/>{year} · {loc}<br/>{status} · {amount} B · {area} m²', saved:'✓ 已保存',
      cloudSaving:'正在同步到 BMS v2…', cloudOk:'✓ 已保存并同步到 BMS v2', cloudFail:'⚠ 本地已存，云端同步失败：',
      cloudHint:'⚠ 保存会写回 BMS v2 云端，请先关闭其他 BMS 标签页，避免旧数据覆盖。' },
    en:{ mapTitle:'PROJECT MAP', openTxt:'Project Map', doing:'Ongoing', done:'Completed', flip:'Back', edit:'Edit',
      years:'YEAR / AREA', all:'All', areaSub:'BUILDING AREA (m²)', areaTotal:'Total area', projects:'PROJECTS',
      editTitle:'Edit Project', name:'Project name', loc:'Location', year:'Year', status:'Status', amt:'Amount (B VND)',
      area:'Building area (m²)', cancel:'Cancel', save:'Save', doingS:'Ongoing', doneS:'Completed', total:'Total',
      foot:'Hover province to highlight · scroll to zoom · drag to pan · click a project to edit', dotTip:'{name}<br/>{year} · {loc}<br/>{status} · {amount} B · {area} m²', saved:'✓ Saved',
      cloudSaving:'Syncing to BMS v2…', cloudOk:'✓ Saved & synced to BMS v2', cloudFail:'⚠ Saved locally, cloud sync failed: ',
      cloudHint:'⚠ Saving writes back to BMS v2 cloud. Close other BMS tabs first to avoid stale data overwriting it.' },
    vi:{ mapTitle:'BẢN ĐỒ DỰ ÁN', openTxt:'Bản đồ', doing:'Đang thi công', done:'Hoàn thành', flip:'Quay lại', edit:'Sửa',
      years:'NĂM / DIỆN TÍCH', all:'Tất cả', areaSub:'DIỆN TÍCH XD (m²)', areaTotal:'Tổng diện tích', projects:'DỰ ÁN',
      editTitle:'Sửa dự án', name:'Tên dự án', loc:'Địa điểm', year:'Năm', status:'Trạng thái', amt:'Số tiền (B VNĐ)',
      area:'Diện tích XD (m²)', cancel:'Hủy', save:'Lưu', doingS:'Đang thi công', doneS:'Hoàn thành', total:'Tổng',
      foot:'Di chuột tỉnh để sáng · cuộn để phóng · kéo bản đồ · nhấn dự án để sửa', dotTip:'{name}<br/>{year} · {loc}<br/>{status} · {amount} B · {area} m²', saved:'✓ Đã lưu',
      cloudSaving:'Đang đồng bộ lên BMS v2…', cloudOk:'✓ Đã lưu & đồng bộ lên BMS v2', cloudFail:'⚠ Đã lưu máy, đồng bộ cloud thất bại: ',
      cloudHint:'⚠ Lưu sẽ ghi ngược lên cloud BMS v2. Đóng các tab BMS khác trước để tránh dữ liệu cũ ghi đè.' }
  };

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  function num(n) { return (Number(n) || 0).toLocaleString(); }
  function lang() { var b = document.querySelector('#langSwitch button.on'); return b ? b.getAttribute('data-lang') : 'en'; }
  function t() { return I18N[lang()] || I18N.en; }

  function load() { try { var s = localStorage.getItem(KEY); return s ? JSON.parse(s) : SEED.slice(); } catch (e) { return SEED.slice(); } }
  function save(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {} }
  var projects = load();
  var editIdx = -1, curYear = 'all', flipping = false, showingMap = false, lastEdited = null;
  var toastTimer = null;
  var MAP3D = true;   /* 3D 试验开关：false = 回到 2D 版（renderMap2D） */
  var chart = null, mapRegistered = false;
  function placeOf(n) { for (var i = 0; i < PLACES.length; i++) if (PLACES[i].n === n) return PLACES[i]; return null; }
  function filtered() { return curYear === 'all' ? projects : projects.filter(function (p) { return String(p.year) === curYear; }); }
  function years() { var a = {}; projects.forEach(function (p) { a[p.year] = 1; }); return Object.keys(a).sort().reverse(); }

  function showToast(msg, ms) {
    var toast = $('mfToast'); if (!toast) return;
    toast.textContent = msg; toast.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.classList.remove('on'); }, ms || 2200);
  }

  /* 启动时从 BMS v2 云端读回 location/landArea/estimatedValue，覆盖到对应地图项目 —— 换浏览器/清 localStorage 也不丢 */
  function hydrateFromCloud() {
    if (!window.__mapBmsSync || !window.__mapBmsSync.fetchBids) return;
    window.__mapBmsSync.fetchBids(function (err, bids) {
      if (err || !bids) return; /* 读不到就保持本地/SEED，不报错打扰 */
      var changed = false;
      projects.forEach(function (p) {
        var id = BID[p.name]; if (!id || !bids[id]) return;
        var b = bids[id];
        if (b.landArea) {
          var a = Number(String(b.landArea).replace(/[,.\s]/g, ''));
          if (a && a !== p.area) { p.area = a; changed = true; }
        }
        if (b.estimatedValue) {
          var v = Number(String(b.estimatedValue).replace(/[,.\s]/g, ''));
          if (v && v / 1e9 !== p.amount) { p.amount = v / 1e9; changed = true; }
        }
      });
      if (changed) { save(projects); render(); }
    });
  }

  function registerMap() {
    if (mapRegistered || !window.echarts || !window.__VIETNAM_GEO__) return;
    echarts.registerMap('VN', window.__VIETNAM_GEO__);
    mapRegistered = true;
  }

  /* ---------- 2D 版（回滚用，保留完整实现）---------- */
  function renderMap2D() {
    registerMap();
    if (!window.echarts) return;
    var x = t();
    if (!chart) chart = echarts.init($('mfSvg'), null, { renderer:'canvas' });
    var list = filtered();
    var pts = [];
    list.forEach(function (p) {
      var pl = placeOf(p.loc); if (!pl) return;
      var col = p.status === 'done' ? '#25d07a' : '#ffb340';
      var statusTxt = p.status === 'done' ? x.done : x.doing;
      pts.push({
        name: p.name,
        value: [pl.lon, pl.lat, p.amount, p.area, p.year, p.loc, statusTxt],
        itemStyle: { color:col, shadowBlur:10, shadowColor:col },
        symbolSize: 13
      });
    });
    chart.setOption({
      backgroundColor: 'transparent',
      animationDuration: 600,
      tooltip: {
        trigger: 'item',
        confine: true,
        backgroundColor: 'rgba(10,24,42,.96)',
        borderColor: 'rgba(0,212,255,.5)',
        textStyle: { color:'#eaf6ff', fontSize:12 },
        formatter: function (pa) {
          if (pa.seriesType === 'effectScatter' || pa.seriesType === 'scatter') {
            var v = pa.value;
            return x.dotTip.replace('{name}', esc(pa.name)).replace('{year}', v[4])
              .replace('{loc}', esc(v[5])).replace('{status}', esc(v[6]))
              .replace('{amount}', num(v[2])).replace('{area}', num(v[3]));
          }
          return esc(pa.name);
        }
      },
      geo: {
        map: 'VN', roam: true, zoom: 0.92,
        top: 14, bottom: 14, left: 14, right: 14,
        itemStyle: { areaColor:'rgba(23,129,181,.22)', borderColor:'rgba(0,229,255,.65)', borderWidth:1 },
        emphasis: { itemStyle:{ areaColor:'rgba(0,212,255,.45)', borderColor:'#00e5ff', borderWidth:1.6 }, label:{ show:true, color:'#eaf6ff', fontSize:10 } },
        label: { show:false }
      },
      series: [{
        name: 'projects', type:'effectScatter', coordinateSystem:'geo', zlevel: 2,
        rippleEffect: { brushType:'stroke', scale: 2.6, period: 3 },
        data: pts,
        emphasis: { scale: 1.5, label:{ show:true, formatter:'{b}', color:'#fff', fontSize:11 } }
      }]
    }, true);
    chart.resize();
  }

  /* ---------- 3D 试验版：echarts-gl map3D + scatter3D ---------- */
  function renderMap3D() {
    registerMap();
    if (!window.echarts) return;
    var x = t();
    if (!chart) chart = echarts.init($('mfSvg'), null, { renderer:'canvas' });
    var list = filtered();

    /* 每个省按工程量（金额）挤出高度；无工程的省矮一些 */
    var heights = {};
    list.forEach(function (p) {
      var pl = placeOf(p.loc); if (!pl) return;
      var prov = pl.n.split('(')[0].trim();
      heights[prov] = (heights[prov] || 0) + (Number(p.amount) || 0);
    });
    var maxAmt = 1;
    Object.keys(heights).forEach(function (k) { if (heights[k] > maxAmt) maxAmt = heights[k]; });
    var regions = Object.keys(heights).map(function (prov) {
      var full = null;
      (window.__VIETNAM_GEO__.features || []).some(function (f) {
        if (f.properties.name === prov || f.properties.name.indexOf(prov) === 0) { full = f.properties.name; return true; }
        return false;
      });
      return { name: full || prov, value: 2 + (heights[prov] / maxAmt) * 14 };
    });

    /* 工程圆点：scatter3D 浮在对应省上方，按状态配色 */
    var pts = [];
    list.forEach(function (p) {
      var pl = placeOf(p.loc); if (!pl) return;
      var col = p.status === 'done' ? '#25d07a' : '#ffb340';
      var statusTxt = p.status === 'done' ? x.done : x.doing;
      pts.push({
        name: p.name,
        value: [pl.lon, pl.lat, 4, p.amount, p.area, p.year, p.loc, statusTxt],
        itemStyle: { color: col },
        symbolSize: 14
      });
    });

    chart.setOption({
      backgroundColor: 'transparent',
      animationDuration: 600,
      tooltip: {
        show: true, trigger: 'item', confine: true,
        backgroundColor: 'rgba(10,24,42,.96)', borderColor: 'rgba(0,212,255,.5)',
        textStyle: { color:'#eaf6ff', fontSize:12 },
        formatter: function (pa) {
          if (pa.seriesType === 'scatter3D') {
            var v = pa.value;
            /* value=[lon,lat,高度占位4,amount,area,year,loc,status] —— 索引须对齐 */
            return x.dotTip.replace('{name}', esc(pa.name)).replace('{year}', v[5])
              .replace('{loc}', esc(v[6])).replace('{status}', esc(v[7]))
              .replace('{amount}', num(v[3])).replace('{area}', num(v[4]));
          }
          return esc(pa.name) + (pa.value != null ? ' · ' + pa.value : '');
        }
      },
      geo3D: {
        map: 'VN', regionHeight: 3,
        viewControl: { alpha: 42, beta: 12, distance: 270, center: [-8, -55, 0], autoRotate: false, damping: 0.8 },
        itemStyle: { color:'#1781b5', borderColor:'#00e5ff', borderWidth:0.6, opacity:0.92 },
        emphasis: { itemStyle:{ color:'#00d4ff' }, label:{ show:true, color:'#eaf6ff', fontSize:11 } },
        label: { show: false }, shading: 'lambert',
        regions: regions
      },
      series: [{
        name: 'projects', type:'scatter3D', coordinateSystem:'geo3D', symbolSize:14,
        label:{ show:false }, data: pts
      }]
    }, true);
    chart.resize();
  }

  function renderMap() { if (MAP3D && window.echarts && window.__VIZ_GL_READY__) renderMap3D(); else renderMap2D(); }

  function render() {
    var x = t();
    $('mfTitle').textContent = x.mapTitle;
    $('mfOpenTxt').textContent = x.openTxt;
    $('mfLgDoing').textContent = x.doing; $('mfLgDone').textContent = x.done;
    $('mfFlipTxt').textContent = x.flip; $('mfEditTxt').textContent = x.edit;
    $('mfYearsTitle').textContent = x.years; $('mfAreaSub').textContent = x.areaSub; $('mfProjTitle').textContent = x.projects;
    $('mfEditTitle').textContent = x.editTitle; $('mfLbName').textContent = x.name; $('mfLbLoc').textContent = x.loc;
    $('mfLbYear').textContent = x.year; $('mfLbStatus').textContent = x.status; $('mfLbAmt').textContent = x.amt;
    $('mfLbArea').textContent = x.area; $('mfCancel').textContent = x.cancel; $('mfSave').textContent = x.save;
    $('mfFootNote').textContent = x.foot;
    $('mfStatus').innerHTML = '<option value="doing">' + esc(x.doingS) + '</option><option value="done">' + esc(x.doneS) + '</option>';

    $('mfYearLeft').innerHTML = '<button type="button" class="mf-yr' + (curYear === 'all' ? ' on' : '') + '" data-y="all">' +
      x.all + '<em>' + projects.length + '</em></button>' + years().map(function (y) {
        var n = projects.filter(function (p) { return String(p.year) === y; }).length;
        return '<button type="button" class="mf-yr' + (curYear === y ? ' on' : '') + '" data-y="' + y + '">' + y + '<em>' + n + '</em></button>';
      }).join('');

    var list = filtered();
    $('mfAreaList').innerHTML = list.map(function (p) {
      return '<div class="mf-area-row"' + (p === lastEdited ? ' data-flash="1"' : '') + '><span>' +
        esc(p.name) + '</span><b>' + num(p.area) + '</b></div>';
    }).join('') || '<div style="font-size:11px;color:#3f5a75">—</div>';
    if (lastEdited) {
      var flashRow = $('mfAreaList').querySelector('[data-flash="1"]');
      if (flashRow) flashRow.scrollIntoView({ block:'nearest' });
      lastEdited = null;
    }
    var areaSum = list.reduce(function (a, p) { return a + (Number(p.area) || 0); }, 0);
    $('mfAreaTotal').innerHTML = '<span>' + (curYear === 'all' ? x.all : curYear) + ' ' + x.areaTotal + '</span><b>' + num(areaSum) + ' m²</b>';

    $('mfProjList').innerHTML = list.map(function (p) {
      var st = p.status === 'done' ? x.done : x.doing;
      return '<div class="mf-pj ' + (p.status === 'done' ? 'done' : 'doing') + '" data-i="' + projects.indexOf(p) + '">' +
        '<div class="nm">' + esc(p.name) + '<em>' + p.year + '</em></div>' +
        '<div class="dt">' + esc(p.loc.split('(')[0].trim()) + ' · ' + num(p.amount) + ' B · ' + num(p.area) + ' m²</div>' +
        '<div class="dt" style="color:' + (p.status === 'done' ? '#25d07a' : '#ffb340') + '">● ' + st + '</div></div>';
    }).join('') || '<div style="font-size:11px;color:#3f5a75">—</div>';

    var doing = list.filter(function (p) { return p.status === 'doing'; }).length;
    $('mfSt1').innerHTML = x.doingS + ' <b>' + doing + '</b>';
    $('mfSt2').innerHTML = x.doneS + ' <b>' + (list.length - doing) + '</b>';
    $('mfSt3').innerHTML = x.total + ' <b>' + list.length + '</b>';
    $('mfFootNote').title = x.cloudHint;   /* 悬停提示：关掉旧标签页，防整包覆盖 */

    renderMap();
  }

  /* ---- 180° 真翻牌：只切一个类，一个 transform 走 GPU 合成层 ---- */
  function flip(toMap) {
    if (flipping || toMap === showingMap) return;
    flipping = true;
    showingMap = toMap;
    $('mfFlipWrap').classList.toggle('map', toMap);
    if (toMap) setTimeout(renderMap, 120);
    setTimeout(function () {
      flipping = false;
      if (chart) chart.resize();
      if (!toMap && typeof window.dispatchEvent === 'function') window.dispatchEvent(new Event('resize'));
    }, 800);
  }

  function fillLoc() { $('mfLoc').innerHTML = PLACES.map(function (p) { return '<option value="' + esc(p.n) + '">' + esc(p.n) + '</option>'; }).join(''); }
  function openEdit(i) {
    editIdx = i; var p = i >= 0 ? projects[i] : null;
    $('mfName').value = p ? p.name : '';
    $('mfLoc').value = p ? p.loc : PLACES[0].n;
    $('mfYear').value = p ? p.year : 2026;
    $('mfStatus').value = p ? p.status : 'doing';
    $('mfAmt').value = p ? (p.amount || 0) : 0;
    $('mfArea').value = p ? (p.area || 0) : 0;
    $('mfMask').classList.add('on');
  }
  function closeEdit() { $('mfMask').classList.remove('on'); editIdx = -1; }

  $('mfTrigger').addEventListener('click', function () { flip(true); });
  $('mfFlip').addEventListener('click', function () { flip(false); });
  $('mfEdit').addEventListener('click', function () { openEdit(-1); });
  $('mfCancel').addEventListener('click', closeEdit);
  $('mfMask').addEventListener('click', function (e) { if (e.target === this) closeEdit(); });
  $('mfSave').addEventListener('click', function () {
    var n = $('mfName').value.trim(); if (!n) { $('mfName').focus(); return; }
    var rec = { name:n, loc:$('mfLoc').value, year:parseInt($('mfYear').value, 10) || 2026,
      status:$('mfStatus').value, amount:parseFloat($('mfAmt').value) || 0, area:parseFloat($('mfArea').value) || 0 };
    if (editIdx >= 0) projects[editIdx] = rec; else projects.push(rec);
    lastEdited = rec;
    save(projects); closeEdit(); render();   /* 本地先存，立刻看到变化 */
    showToast(t().cloudSaving, 60000);        /* 同步中提示，长一点 */

    var bidId = BID[n];
    if (!bidId || !window.__mapBmsSync) { showToast(t().saved); return; }
    /* 写回 BMS v2：金额 B(十亿) → VND 原始整数；地点用地图 loc 原文 */
    var fld = { location: rec.loc, landArea: String(rec.area) };
    if (rec.amount) fld.estimatedValue = String(Math.round(rec.amount * 1e9));
    window.__mapBmsSync.saveBid(bidId, fld, function (err) {
      showToast(err ? (t().cloudFail + err) : t().cloudOk, err ? 8000 : 3200);
    });
  });
  if (chart) chart.on('click', function (pa) {
    if (pa.seriesType === 'effectScatter' || pa.seriesType === 'scatter') {
      var idx = projects.findIndex(function (p) { return p.name === pa.name; });
      if (idx >= 0) openEdit(idx);
    }
  });
  $('mfProjList').addEventListener('click', function (e) { var it = e.target.closest('.mf-pj'); if (it) openEdit(+it.getAttribute('data-i')); });
  $('mfYearLeft').addEventListener('click', function (e) { var el = e.target.closest('[data-y]'); if (!el) return; curYear = el.getAttribute('data-y'); render(); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && $('mfMask').classList.contains('on')) closeEdit();
    else if (e.key === 'Escape' && showingMap) flip(false);
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('#langSwitch button');
    if (b && showingMap) setTimeout(render, 0);
  });
  window.addEventListener('resize', function () { if (chart && showingMap) chart.resize(); });

  fillLoc();
  render();
  hydrateFromCloud();   /* 启动即读云覆盖，刷新/换浏览器都不丢 */
  window.__mapFeature = { flip:flip, render:render, getProjects:function(){ return projects; }, isShowingMap:function(){ return showingMap; }, hydrateFromCloud:hydrateFromCloud };
})();
