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
    { n:'Phú Mỹ IP', lon:107.1000, lat:10.5300 },      // 头顿富美工业区
    /* ── 扩充：越南其余省市（省会/中心经纬度），让更多地点能落点 ── */
    { n:'Hà Giang (河江)', lon:104.8270, lat:22.8235 },
    { n:'Cao Bằng (高平)', lon:106.0077, lat:22.6667 },
    { n:'Bắc Kạn (北𣴓)', lon:105.8375, lat:22.1358 },
    { n:'Tuyên Quang (宣光)', lon:105.2182, lat:21.8200 },
    { n:'Lào Cai (老街)', lon:104.0467, lat:22.2833 },
    { n:'Điện Biên (奠边)', lon:103.0220, lat:21.3833 },
    { n:'Lai Châu (莱州)', lon:103.1550, lat:22.4000 },
    { n:'Sơn La (山罗)', lon:103.9170, lat:21.3250 },
    { n:'Yên Bái (安沛)', lon:104.8667, lat:21.7167 },
    { n:'Phú Thọ (富寿)', lon:105.2019, lat:21.4033 },
    { n:'Vĩnh Phúc (永福)', lon:105.6328, lat:21.3086 },
    { n:'Bắc Giang (北江)', lon:106.3872, lat:21.2747 },
    { n:'Quảng Ninh (广宁)', lon:107.3227, lat:21.2888 },
    { n:'Hà Nam (河南)', lon:105.9092, lat:20.5822 },
    { n:'Nam Định (南定)', lon:106.1750, lat:20.4230 },
    { n:'Ninh Bình (宁平)', lon:105.8386, lat:20.2500 },
    { n:'Thanh Hóa (清化)', lon:105.7700, lat:19.8000 },
    { n:'Nghệ An (义安)', lon:105.8333, lat:19.1667 },
    { n:'Hà Tĩnh (河静)', lon:106.1000, lat:18.3500 },
    { n:'Quảng Bình (广平)', lon:106.5000, lat:17.4833 },
    { n:'Quảng Trị (广治)', lon:106.7500, lat:16.7500 },
    { n:'Thừa Thiên Huế (承天顺化)', lon:107.5833, lat:16.4667 },
    { n:'Quảng Nam (广南)', lon:108.2200, lat:15.5667 },
    { n:'Quảng Ngãi (广义)', lon:108.8167, lat:15.1167 },
    { n:'Bình Định (平定)', lon:108.9786, lat:14.1248 },
    { n:'Phú Yên (富安)', lon:109.2167, lat:13.1000 },
    { n:'Khánh Hòa (庆和)', lon:109.2000, lat:12.2500 },
    { n:'Ninh Thuận (宁顺)', lon:108.9833, lat:11.5667 },
    { n:'Bình Thuận (平顺)', lon:108.1000, lat:11.0000 },
    { n:'Kon Tum (昆嵩)', lon:108.0000, lat:14.3333 },
    { n:'Gia Lai (嘉莱)', lon:108.0000, lat:13.9833 },
    { n:'Đắk Lắk (得乐)', lon:108.0333, lat:12.6833 },
    { n:'Đắk Nông (得农)', lon:107.6833, lat:12.0000 },
    { n:'Lâm Đồng (林同)', lon:108.4500, lat:11.8167 },
    { n:'Đà Lạt (大叻)', lon:108.4200, lat:11.9400 },  // 林同省会，常用城市名
    { n:'Thành phố Hồ Chí Minh (胡志明市)', lon:106.7200, lat:10.7324 },  // TP.HCM 全称
    { n:'Hồ Chí Minh (胡志明)', lon:106.7200, lat:10.7324 },
    { n:'Bình Phước (平福)', lon:106.7500, lat:11.7500 },
    { n:'Tây Ninh (西宁)', lon:106.1501, lat:11.3537 },
    { n:'Bình Dương (平阳)', lon:106.6562, lat:11.1692 },
    { n:'Đồng Nai (同奈)', lon:107.1405, lat:11.0461 },
    { n:'Bà Rịa – Vũng Tàu (巴地头顿)', lon:107.2748, lat:10.5420 },
    { n:'Long An (隆安)', lon:106.1270, lat:10.7065 },
    { n:'Tiền Giang (前江)', lon:106.3068, lat:10.4046 },
    { n:'Bến Tre (槟椥)', lon:106.5000, lat:10.0000 },
    { n:'Trà Vinh (茶荣)', lon:106.3667, lat:9.9333 },
    { n:'Vĩnh Long (永隆)', lon:106.3667, lat:10.2000 },
    { n:'Đồng Tháp (同塔)', lon:105.7000, lat:10.5000 },
    { n:'An Giang (安江)', lon:105.2000, lat:10.5000 },
    { n:'Kiên Giang (坚江)', lon:104.9833, lat:10.0167 },
    { n:'Hậu Giang (后江)', lon:105.6333, lat:9.7833 },
    { n:'Sóc Trăng (朔庄)', lon:105.8000, lat:9.6000 },
    { n:'Bạc Liêu (薄寮)', lon:105.7500, lat:9.3000 },
    { n:'Cà Mau (金瓯)', lon:104.8333, lat:8.6667 },
    /* ── 扩充：常见工业区（IP / KCN） ── */
    { n:'VSIP 1', lon:106.6500, lat:11.1200 },          // 平阳 VSIP1
    { n:'VSIP 2', lon:106.6200, lat:11.0700 },          // 平阳 VSIP2
    { n:'VSIP II', lon:106.6200, lat:11.0700 },         // VSIP2 别名
    { n:'VSIP Bắc Ninh', lon:106.1200, lat:21.1000 },
    { n:'VSIP Hải Phòng', lon:106.6800, lat:20.8300 },
    { n:'VSIP Nghệ An', lon:105.8000, lat:19.1000 },
    { n:'Phú Mỹ IP', lon:107.1000, lat:10.5300 },
    { n:'Long Hau IP', lon:106.6300, lat:10.7200 },
    { n:'Nam Thuan IP', lon:106.7000, lat:10.5000 },
    { n:'Amata IP', lon:107.1500, lat:10.9500 },        // 同奈 Amata
    { n:'Nhơn Trạch IP', lon:107.0800, lat:10.7500 },   // 同奈仁泽
    { n:'Biên Hòa IP', lon:107.0600, lat:11.0000 },     // 同奈边和
    { n:'Thăng Long IP', lon:105.7600, lat:21.0800 },   // 河内升龙
    { n:'Cát Lái IP', lon:106.8200, lat:10.7600 },      // 胡志明
    { n:'Vĩnh Lộc IP', lon:106.6400, lat:10.7200 },     // 胡志明
    { n:'Tan Tuc IP', lon:106.6000, lat:10.7300 },      // 胡志明新巨
    { n:'Hưng Phú IP', lon:105.8200, lat:10.1200 },     // 芹苴
    { n:'Trà Nóc IP', lon:105.8000, lat:10.0800 }       // 芹苴
  ];
  /* Major（行业）默认清单；National（国家）默认清单 + 国旗。两者都是 datalist：可选可打字，用户自填清单外的值也存得下 */
  var MAJORS = ['Furniture','Food & Beverage','Pharma','Electronics','Packaging','Chemicals','Machinery','Building Materials','Automotive','Textiles','Agriculture','Other'];
  var COUNTRY_FLAGS = { 'Vietnam':'🇻🇳','Singapore':'🇸🇬','USA':'🇺🇸','US':'🇺🇸','China':'🇨🇳','Japan':'🇯🇵','Korea':'🇰🇷','Malaysia':'🇲🇾','Thailand':'🇹🇭','India':'🇮🇳','Europe':'🇪🇺','Australia':'🇦🇺','Taiwan':'🇹🇼','Hong Kong':'🇭🇰','Netherlands':'🇳🇱' };
  var COUNTRIES = ['Vietnam','Singapore','USA','China','Japan','Korea','Malaysia','Thailand','India','Europe','Australia','Taiwan','Hong Kong','Netherlands','Other'];
  function countryFlag(v) { return COUNTRY_FLAGS[v] || '🌐'; }

  var KEY = 'st2026.map.projects';
  var DEL_KEY = 'st2026.map.deleted';   /* 已删除项目名（含 seed），启动时跳过，避免刷新复活；绝不碰 BMS v2 云端 */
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
      editTitle:'编辑工程项目', name:'工程名称', loc:'地点', major:'行业 (Major)', national:'国家 (National)', year:'年份', status:'状态', amt:'工程金额 (B VND)',
      area:'建筑面积 (m²)', cancel:'取消', save:'保存', doingS:'施工中', doneS:'已完成', total:'合计',
      foot:'鼠标悬停省份高亮 · 滚轮缩放 · 拖动地图 · 点工程编辑', dotTip:'{name}<br/>{year} · {loc}<br/>{status} · {amount} B · {area} m²', saved:'✓ 已保存',
      del:'删除', deleted:'✓ 已从地图删除',
      cloudSaving:'正在同步到 BMS v2…', cloudOk:'✓ 已保存并同步到 BMS v2', cloudFail:'⚠ 本地已存，云端同步失败：',
      cloudHint:'⚠ 保存会写回 BMS v2 云端，请先关闭其他 BMS 标签页，避免旧数据覆盖。' },
    en:{ mapTitle:'PROJECT MAP', openTxt:'Project Map', doing:'Ongoing', done:'Completed', flip:'Back', edit:'Edit',
      years:'YEAR / AREA', all:'All', areaSub:'BUILDING AREA (m²)', areaTotal:'Total area', projects:'PROJECTS',
      editTitle:'Edit Project', name:'Project name', loc:'Location', major:'Major (industry)', national:'National (country)', year:'Year', status:'Status', amt:'Amount (B VND)',
      area:'Building area (m²)', cancel:'Cancel', save:'Save', doingS:'Ongoing', doneS:'Completed', total:'Total',
      foot:'Hover province to highlight · scroll to zoom · drag to pan · click a project to edit', dotTip:'{name}<br/>{year} · {loc}<br/>{status} · {amount} B · {area} m²', saved:'✓ Saved',
      del:'Delete', deleted:'✓ Removed from map',
      cloudSaving:'Syncing to BMS v2…', cloudOk:'✓ Saved & synced to BMS v2', cloudFail:'⚠ Saved locally, cloud sync failed: ',
      cloudHint:'⚠ Saving writes back to BMS v2 cloud. Close other BMS tabs first to avoid stale data overwriting it.' },
    vi:{ mapTitle:'BẢN ĐỒ DỰ ÁN', openTxt:'Bản đồ', doing:'Đang thi công', done:'Hoàn thành', flip:'Quay lại', edit:'Sửa',
      years:'NĂM / DIỆN TÍCH', all:'Tất cả', areaSub:'DIỆN TÍCH XD (m²)', areaTotal:'Tổng diện tích', projects:'DỰ ÁN',
      editTitle:'Sửa dự án', name:'Tên dự án', loc:'Địa điểm', major:'Ngành (Major)', national:'Quốc gia (National)', year:'Năm', status:'Trạng thái', amt:'Số tiền (B VNĐ)',
      area:'Diện tích XD (m²)', cancel:'Hủy', save:'Lưu', doingS:'Đang thi công', doneS:'Hoàn thành', total:'Tổng',
      foot:'Di chuột tỉnh để sáng · cuộn để phóng · kéo bản đồ · nhấn dự án để sửa', dotTip:'{name}<br/>{year} · {loc}<br/>{status} · {amount} B · {area} m²', saved:'✓ Đã lưu',
      del:'Xóa', deleted:'✓ Đã xóa khỏi bản đồ',
      cloudSaving:'Đang đồng bộ lên BMS v2…', cloudOk:'✓ Đã lưu & đồng bộ lên BMS v2', cloudFail:'⚠ Đã lưu máy, đồng bộ cloud thất bại: ',
      cloudHint:'⚠ Lưu sẽ ghi ngược lên cloud BMS v2. Đóng các tab BMS khác trước để tránh dữ liệu cũ ghi đè.' }
  };

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  function num(n) { return (Number(n) || 0).toLocaleString(); }
  function lang() { var b = document.querySelector('#langSwitch button.on'); return b ? b.getAttribute('data-lang') : 'en'; }
  function t() { return I18N[lang()] || I18N.en; }

  function deletedNames() { try { var s = localStorage.getItem(DEL_KEY); return s ? JSON.parse(s) : []; } catch (e) { return []; } }
  function load() {
    var del = deletedNames();
    try {
      var s = localStorage.getItem(KEY);
      var d = s ? JSON.parse(s) : SEED.slice();
      return d.filter(function (p) { return del.indexOf(p.name) < 0; });   /* 已删除的（含 seed）不再回来 */
    } catch (e) { return SEED.filter(function (p) { return del.indexOf(p.name) < 0; }); }
  }
  function save(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {} }
  var projects = load();

  /* ===================================================================
     地图项目 ↔ BMS v2 云端（data.mapProjects 字段）双向同步
     - 云端是真相源；localStorage 退成「秒开缓存 + 离线兜底」。
     - 首次：云端无该字段 → 把本机真实数据（非纯 SEED）一次性上传作初始清单。
     - 之后：约 20s 轮询，一端改了另一端自动刷新；写操作用 updateMask 只改 mapProjects。
     - 删除用 deleted 墓碑同步，不硬删（防另一端又推回来）。
     =================================================================== */
  var CLOUD_POLL_MS = 20000;
  var cloudTimer = null, cloudReady = false, pushing = false, lastCloudSig = '';
  function cloudSig(list) {
    return (list || []).map(function (p) {
      return [p.name, p.loc, p.major, p.national, p.year, p.status, p.amount, p.area, p.deleted ? 1 : 0].join('|');
    }).sort().join('\n');
  }
  function fullCloudArray() {
    /* 内存里的现存项目 + DEL_KEY 里的墓碑，合成要写回云端的完整数组 */
    var arr = projects.map(function (p) {
      var q = {}; for (var k in p) q[k] = p[k]; delete q.deleted; return q;
    });
    deletedNames().forEach(function (name) {
      arr.push({ name:name, loc:'', major:'', national:'', year:2026, status:'done', amount:0, area:0, deleted:true });
    });
    return arr;
  }
  function hasRealLocalData() {
    if (projects.length !== SEED.length) return true;
    return projects.some(function (p) { return p.major || p.national; });
  }
  function applyCloud(list) {
    var live = [], dels = [];
    (list || []).forEach(function (p) { (p.deleted ? dels : live).push(p); });
    projects = live;
    var cur = deletedNames();
    dels.forEach(function (n) { if (cur.indexOf(n) < 0) cur.push(n); });
    try { localStorage.setItem(DEL_KEY, JSON.stringify(cur)); } catch (e) {}
    save(projects);
    render();
  }
  function cloudPush(isMigration, cb) {
    if (!window.__mapBmsSync || !window.__mapBmsSync.saveMapProjects) { if (cb) cb('no cloud bridge'); return; }
    pushing = true;
    var arr = fullCloudArray();
    lastCloudSig = cloudSig(arr);
    window.__mapBmsSync.saveMapProjects(arr, function (err) {
      pushing = false;
      if (!err) cloudReady = true;
      if (cb) cb(err);
    });
  }
  function syncFromCloud(allowMigration) {
    if (!window.__mapBmsSync || !window.__mapBmsSync.fetchMapProjects) return;
    window.__mapBmsSync.fetchMapProjects(function (err, list) {
      if (err) { hydrateFromCloud(); return; }  /* 读不到 = 离线，退回旧的 bids 覆盖逻辑 */
      if (list === null) {                      /* 云端还没有该字段 = 从未迁移 */
        if (allowMigration && hasRealLocalData()) cloudPush(true);
        else hydrateFromCloud();                /* 没东西可迁（纯 SEED）→ 保留旧行为 */
        return;
      }
      /* 云端有 mapProjects = 真相源，跳过旧的 bids 覆盖（避免 6 条 area/amount 把云清单盖回去） */
      cloudReady = true;
      var sig = cloudSig(list);
      if (sig !== lastCloudSig) { lastCloudSig = sig; applyCloud(list); }
    });
  }
  function startCloudPoll() {
    if (cloudTimer) clearInterval(cloudTimer);
    cloudTimer = setInterval(function () { if (!pushing) syncFromCloud(false); }, CLOUD_POLL_MS);
  }
  var editIdx = -1, curYear = 'all', flipping = false, showingMap = false, lastEdited = null;
  var toastTimer = null;
  var MAP3D = true;   /* 3D 试验开关：false = 回到 2D 版（renderMap2D） */
  var chart = null, mapRegistered = false;
  function placeOf(n) {
    n = String(n || '').trim();
    for (var i = 0; i < PLACES.length; i++) if (PLACES[i].n === n) return PLACES[i];
    /* 自填地点：按已列地点名（去掉中文括注）做包含匹配，让 "Bình Dương IP" / "VSIP 3, Bình Dương" 仍能在地图上落点 */
    var lower = n.toLowerCase();
    for (var j = 0; j < PLACES.length; j++) {
      var base = PLACES[j].n.split('(')[0].trim().toLowerCase();
      if (base && (lower.indexOf(base) >= 0 || base.indexOf(lower) >= 0)) return PLACES[j];
    }
    return null;
  }
  function filtered() { return curYear === 'all' ? projects : projects.filter(function (p) { return String(p.year) === curYear; }); }
  function years() { var a = {}; projects.forEach(function (p) { a[p.year] = 1; }); return Object.keys(a).sort().reverse(); }
  /* 走马灯：内容复制偶数份塞进轨道，匀速上滑 + 悬停暂停。用 offsetHeight 量 CSS 高度（翻牌时 getBoundingClientRect 会因 3D 旋转失真）。
     translateY(-50%) 要求轨道前后两半完全相同；且每半高度须 ≥ 视口，否则滚到一半下方露白。故份数取 ≥ 2·ceil(视口/单份) 的偶数。 */
  function marquee(el, html) {
    el.classList.add('mf-marquee');
    var track = document.createElement('div');
    track.className = 'mf-mq-track';
    var unit = document.createElement('div');
    unit.className = 'mf-mq-item';
    unit.innerHTML = html;
    track.appendChild(unit);          /* 先挂在 DOM 上，offsetHeight 才量得到 */
    el.innerHTML = '';
    el.appendChild(track);
    function measure() {
      var h = unit.offsetHeight, v = el.offsetHeight;
      if (h < 40) { el.classList.remove('on'); return; }   /* 空列表（只有一个 —）不滚 */
      /* 偶数份，保证两半一致；每半至少要盖满视口。unit 永远留在轨道首位，只增删其后的克隆，避免自己被摘下后量不到高度 */
      var copies = Math.max(2, 2 * Math.ceil(v / h));
      while (track.children.length > copies) track.removeChild(track.lastChild);
      while (track.children.length < copies) {
        var c = unit.cloneNode(true);
        c.setAttribute('aria-hidden', 'true');
        track.appendChild(c);
      }
      el.classList.add('on');
      /* 一个循环走 (copies/2)·h 像素，按 18px/s 算时长；变量挂在轨道上（动画声明在 .mf-mq-track） */
      track.style.setProperty('--mf-dur', Math.max(12, Math.round(copies / 2 * h / 18)) + 's');
    }
    /* 首次 + 翻牌动画结束后各量一次：首次让首次进入地图就有动画，翻完校准掉 3D 旋转的失真 */
    measure();
    setTimeout(measure, 900);
  }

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
    $('mfLbMajor').textContent = x.major; $('mfLbNational').textContent = x.national;
    $('mfLbYear').textContent = x.year; $('mfLbStatus').textContent = x.status; $('mfLbAmt').textContent = x.amt;
    $('mfLbArea').textContent = x.area; $('mfCancel').textContent = x.cancel; $('mfSave').textContent = x.save; $('mfDeleteTxt').textContent = x.del;
    $('mfFootNote').textContent = x.foot;
    $('mfStatus').innerHTML = '<option value="doing">' + esc(x.doingS) + '</option><option value="done">' + esc(x.doneS) + '</option>';

    $('mfYearLeft').innerHTML = '<button type="button" class="mf-yr' + (curYear === 'all' ? ' on' : '') + '" data-y="all">' +
      x.all + '<em>' + projects.length + '</em></button>' + years().map(function (y) {
        var n = projects.filter(function (p) { return String(p.year) === y; }).length;
        return '<button type="button" class="mf-yr' + (curYear === y ? ' on' : '') + '" data-y="' + y + '">' + y + '<em>' + n + '</em></button>';
      }).join('');

    var list = filtered();
    var areaHtml = list.map(function (p) {
      return '<div class="mf-area-row"' + (p === lastEdited ? ' data-flash="1"' : '') + '><span>' +
        esc(p.name) + '</span><b>' + num(p.area) + '</b></div>';
    }).join('') || '<div style="font-size:11px;color:#3f5a75">—</div>';
    marquee($('mfAreaList'), areaHtml);
    if (lastEdited) lastEdited = null;
    var areaSum = list.reduce(function (a, p) { return a + (Number(p.area) || 0); }, 0);
    $('mfAreaTotal').innerHTML = '<span>' + (curYear === 'all' ? x.all : curYear) + ' ' + x.areaTotal + '</span><b>' + num(areaSum) + ' m²</b>';

    var projHtml = list.map(function (p) {
      var st = p.status === 'done' ? x.done : x.doing;
      var major = esc(p.major || '—') + ' <span style="font-weight:400;color:#7fa8c8">( Major )</span>';
      var flag = p.national ? countryFlag(p.national) : '—';
      return '<div class="mf-pj ' + (p.status === 'done' ? 'done' : 'doing') + '" data-i="' + projects.indexOf(p) + '">' +
        '<div class="nm"><span>' + major + '</span><em>' + p.year + '</em></div>' +
        '<div class="nm2">' + flag + ' ' + esc(p.name) + '</div>' +
        '<div class="dt">' + esc(p.loc.split('(')[0].trim()) + ' · ' + num(p.amount) + ' B · ' + num(p.area) + ' m²</div>' +
        '<div class="dt" style="color:' + (p.status === 'done' ? '#25d07a' : '#ffb340') + '">● ' + st + '</div></div>';
    }).join('') || '<div style="font-size:11px;color:#3f5a75">—</div>';
    marquee($('mfProjList'), projHtml);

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

  function fillLoc() {
    $('mfLocList').innerHTML = PLACES.map(function (p) { return '<option value="' + esc(p.n) + '"></option>'; }).join('');
    $('mfMajorList').innerHTML = MAJORS.map(function (v) { return '<option value="' + esc(v) + '"></option>'; }).join('');
    $('mfCountryList').innerHTML = COUNTRIES.map(function (p) { return '<option value="' + esc(p) + '"></option>'; }).join('');
  }
  function openEdit(i) {
    editIdx = i; var p = i >= 0 ? projects[i] : null;
    $('mfName').value = p ? p.name : '';
    $('mfLoc').value = p ? p.loc : PLACES[0].n;
    $('mfMajor').value = p ? (p.major || '') : '';
    $('mfCountry').value = p ? (p.national || '') : '';
    $('mfYear').value = p ? p.year : 2026;
    $('mfStatus').value = p ? p.status : 'doing';
    $('mfAmt').value = p ? (p.amount || 0) : 0;
    $('mfArea').value = p ? (p.area || 0) : 0;
    $('mfDelete').style.display = i >= 0 ? '' : 'none';   /* 只在编辑已有项目时显示删除，新增时隐藏 */
    $('mfMask').classList.add('on');
  }
  function closeEdit() { $('mfMask').classList.remove('on'); editIdx = -1; }

  $('mfTrigger').addEventListener('click', function () { flip(true); });
  $('mfFlip').addEventListener('click', function () { flip(false); });
  $('mfEdit').addEventListener('click', function () { openEdit(-1); });
  $('mfCancel').addEventListener('click', closeEdit);
  $('mfDelete').addEventListener('click', function () {
    if (editIdx < 0) return;
    var name = projects[editIdx].name;
    var del = deletedNames(); if (del.indexOf(name) < 0) del.push(name);
    try { localStorage.setItem(DEL_KEY, JSON.stringify(del)); } catch (e) {}
    projects.splice(editIdx, 1);   /* 只从本地地图列表移除（云端以 deleted 墓碑同步，绝不碰 bids） */
    save(projects); closeEdit(); render();
    if (cloudReady) cloudPush(false);
    showToast(t().deleted);
  });
  $('mfMask').addEventListener('click', function (e) { if (e.target === this) closeEdit(); });
  $('mfSave').addEventListener('click', function () {
    var n = $('mfName').value.trim(); if (!n) { $('mfName').focus(); return; }
    var rec = { name:n, loc:$('mfLoc').value, major:$('mfMajor').value.trim(), national:$('mfCountry').value.trim(),
      year:parseInt($('mfYear').value, 10) || 2026,
      status:$('mfStatus').value, amount:parseFloat($('mfAmt').value) || 0, area:parseFloat($('mfArea').value) || 0 };
    if (editIdx >= 0) projects[editIdx] = rec; else projects.push(rec);
    lastEdited = rec;
    save(projects); closeEdit(); render();   /* 本地先存，立刻看到变化 */

    /* 云同步：整份清单写回 data.mapProjects；6 个 seed 另走 saveBid 补 location/area/amount 给 BMS 用 */
    var bidId = BID[n];
    var willCloud = cloudReady || hasRealLocalData();
    if (willCloud) showToast(t().cloudSaving, 60000);
    if (willCloud) {
      cloudPush(false, function (err) {
        if (err) showToast(t().cloudFail + err, 8000);
        else if (!bidId) showToast(t().cloudOk, 3200);   /* 非 seed：云清单写成功即可 */
      });
    }
    if (!bidId || !window.__mapBmsSync) { if (!willCloud) showToast(t().saved); return; }
    /* seed 项目额外写回 BMS v2 bids 的 location/landArea/estimatedValue（金额 B → VND ×1e9），两处都成功才报 cloudOk */
    var fld = { location: rec.loc, landArea: String(rec.area) };
    if (rec.amount) fld.estimatedValue = String(Math.round(rec.amount * 1e9));
    window.__mapBmsSync.saveBid(bidId, fld, function (err) {
      if (willCloud) { if (err) showToast(t().cloudFail + 'bids: ' + err, 8000); else showToast(t().cloudOk, 3200); }
      else showToast(err ? (t().cloudFail + err) : t().cloudOk, err ? 8000 : 3200);
    });
  });
  if (chart) chart.on('click', function (pa) {
    if (pa.seriesType === 'effectScatter' || pa.seriesType === 'scatter') {
      var idx = projects.findIndex(function (p) { return p.name === pa.name; });
      if (idx >= 0) openEdit(idx);
    }
  });
  $('mfProjList').addEventListener('click', function (e) { var it = e.target.closest('.mf-pj'); if (it) openEdit(+it.getAttribute('data-i')); });
  $('mfYearLeft').addEventListener('click', function (e) { var el = e.target.closest('[data-y]'); if (!el) return; curYear = el.getAttribute('data-y'); render(); $('mfYearLeft').closest('.mf-rail').classList.remove('year-open'); });
  $('mfYearsTitle').addEventListener('click', function () { $('mfYearLeft').closest('.mf-rail').classList.toggle('year-open'); });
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
  syncFromCloud(true);  /* 启动即读云（mapProjects 为真相源；离线/未迁移时退回 bids 覆盖） */
  startCloudPoll();     /* ~20s 轮询，两端自动双向刷新 */
  window.__mapFeature = { flip:flip, render:render, getProjects:function(){ return projects; }, isShowingMap:function(){ return showingMap; }, hydrateFromCloud:hydrateFromCloud, syncFromCloud:syncFromCloud, cloudPush:cloudPush };
})();
