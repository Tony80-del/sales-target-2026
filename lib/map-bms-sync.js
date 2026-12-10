/* ===================================================================
   地图 ↔ BMS v2 云端同步层（只读写 mgd-bms-v2 / bms_data/master 的 bids 数组）
   - 读：fetchBids(cb)               → cb(err, {bidId: fields})
   - 写：saveBid(bidId, fields, cb)  → cb(err)
   🚨 铁律（踩过坑，别改）：
      1) PATCH 必须带 updateMask.fieldPaths=data.bids，否则整份文档被替换成只剩 bids（数据全丢）。
      2) 浏览器 file:// 下 Content-Type:application/json 会触发 OPTIONS 预检失败 → 用 text/plain + JSON body。
      3) URL 只能带 ?key=，不能加别的 query 参数（Firestore 会 400）。
      4) 写前先 GET 最新 bids，改完整个 bids 数组写回（Firestore 数组不能按索引局部 fieldPath 更新）。
   - 绝不碰 v1（mgd-bms）。金额：地图 B(十亿) ↔ BMS 原始 VND（×/÷ 1e9）。
   =================================================================== */
(function () {
  'use strict';
  var PROJ = 'mgd-bms-v2';
  var KEY  = 'AIzaSyDTCYDyKei8c1hohnqKgbhEtwg7Ghl_dHY';
  var DOC  = 'bms_data/master';

  function url() {
    return 'https://firestore.googleapis.com/v1/projects/' + PROJ +
      '/databases/(default)/documents/' + DOC + '?key=' + KEY;
  }
  function sv(x) { return x && x.stringValue != null ? x.stringValue : ''; }

  function readDoc(cb) {
    fetch(url(), { method:'GET', cache:'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (d) {
        var data = d && d.fields && d.fields.data && d.fields.data.mapValue && d.fields.data.mapValue.fields;
        if (!data || !data.bids || !data.bids.arrayValue) throw new Error('no bids in cloud doc');
        cb(null, data.bids.arrayValue.values.slice());
      })
      .catch(function (e) { cb(e && e.message ? e.message : String(e), null); });
  }

  function fetchBids(cb) {
    readDoc(function (err, values) {
      if (err) return cb(err, null);
      var map = {};
      values.forEach(function (v) {
        var f = (v && v.mapValue && v.mapValue.fields) || {};
        var id = sv(f.id);
        if (id) map[id] = { location:sv(f.location), landArea:sv(f.landArea), estimatedValue:sv(f.estimatedValue) };
      });
      cb(null, map);
    });
  }

  /* fields 可含 location / landArea / estimatedValue（均为字符串）；只覆盖出现的键 */
  function saveBid(bidId, fields, cb) {
    readDoc(function (err, arr) {
      if (err) return cb(err);
      var idx = -1;
      arr.forEach(function (v, i) {
        if (sv((v && v.mapValue && v.mapValue.fields || {}).id) === bidId) idx = i;
      });
      if (idx < 0) return cb('bid not found in cloud: ' + bidId);
      var f = arr[idx].mapValue.fields;
      if ('location' in fields)       f.location       = { stringValue: String(fields.location) };
      if ('landArea' in fields)       f.landArea       = { stringValue: String(fields.landArea) };
      if ('estimatedValue' in fields) f.estimatedValue = { stringValue: String(fields.estimatedValue) };

      var body = JSON.stringify({ fields: { data: { mapValue: { fields: {
        bids: { arrayValue: { values: arr } }
      } } } } });
      /* text/plain 绕过 preflight；updateMask 保证只改 bids，不动其余 13 个集合 */
      fetch(url() + '&updateMask.fieldPaths=data.bids', {
        method:'PATCH', headers:{ 'Content-Type':'text/plain' }, body: body
      }).then(function (r) {
        if (!r.ok) throw new Error('PATCH HTTP ' + r.status);
        cb(null);
      }).catch(function (e) { cb(e && e.message ? e.message : String(e)); });
    });
  }

  window.__mapBmsSync = { fetchBids:fetchBids, saveBid:saveBid, url:url };
})();
