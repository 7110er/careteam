/* CareTeam 擷取書籤（藍圖第 70 章；在院內 MVAS 病人頁按下）
 * 安裝頁 his.html 以本檔為範本，填入 __CT_ORIGIN__、__CT_URL__、__CT_WITH_ID__、__CT_VER__ 後轉為 javascript: 書籤。
 * 只讀不寫：只點選 MVAS 既有的載入鈕（白名單），不呼叫任何儲存功能、不包覆 MVAS 函式。
 * 不讀姓名、身分證、出生月日、醫師姓名；病歷號與出生年只在「含病歷號」版讀取，只放在 ident 欄供 CareTeam 開啟病人。
 * 檢驗與身高體重只在瀏覽器之間傳遞；CareTeam 換算為選項後才會送到伺服器。 */
(function () {
  var ORIGIN = '__CT_ORIGIN__', URL_ = '__CT_URL__', WITH_ID = __CT_WITH_ID__, VER = '__CT_VER__';
  var ALLOW = ['LoadPatientOrderListData', 'LoadPatientLMPDataSummaryByDoc', 'LoadPatientVitalSigns', 'LoadPatientDiagnosisData', 'LoadPatientSOAPHistory', 'DisplayPatientSOAP', 'LoadPatientBloodSugar'];
  var LAB_GROUPS = ['生化', '血液', '血脂', '腎臟'] /* v1.43.0 加血液組（PT／INR／APTT／HGB／PLT） */, LAB_RANGE = '一年', WAIT_MS = 7000;
  var now = new Date();
  // 先開窗（按書籤當下，避免被彈出視窗封鎖）；同名分頁存在時沿用
  var win = null; try { win = window.open(URL_, 'careteam_main'); } catch (e) { win = null; }

  function txt(el) { return String((el && (el.innerText || el.textContent)) || '').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, ''); }
  function nospace(el) { return txt(el).replace(/\s+/g, ''); }
  function q(sel, root) { return [].slice.call((root || document).querySelectorAll(sel)); }
  function fnOf(el) { var m = /^\s*(\w+)\s*\(/.exec(el.getAttribute('onclick') || ''); return m ? m[1] : ''; }
  function longNums(el) { var s = el.getAttribute('onclick') || '', a = [], m, re = /'(\d{10,})'/g; while ((m = re.exec(s))) a.push(m[1]); return a; }
  function btn(fn, label) { return q('[onclick]').filter(function (e) { return fnOf(e) === fn && (!label || nospace(e) === label); })[0] || null; }
  var base = btn('LoadPatientOrderListData'), stat = { notes: [] };
  /* v1.42.3 同一病人判定：MVAS 各載入鈕帶不同組長號碼（住院醫囑帶住院號等、歷次門診只帶病歷號），
   * 以住院醫囑鈕的號碼為起點，經病人列其他載入鈕（同時帶兩種號碼者，如 Lab、入院病摘）連結成本病人號碼集，再比對。 */
  var LINK = ['LoadPatientLMPDataSummaryByDoc', 'LoadPatientHistoryData', 'LoadPatientVitalSigns', 'LoadPatientBloodSugar', 'LoadPatientDiagnosisData', 'LoadPatientNursingCareRecord', 'LoadPatientConsult'];
  var ANCHOR = (function () {
    var set = base ? longNums(base).slice() : [], grew = true, cand = q('[onclick]').filter(function (e) { return LINK.indexOf(fnOf(e)) >= 0; });
    while (grew) { grew = false; cand.forEach(function (e) { var a = longNums(e); if (a.some(function (x) { return set.indexOf(x) >= 0; })) a.forEach(function (x) { if (set.indexOf(x) < 0) { set.push(x); grew = true; } }); }); }
    return set;
  })();
  var trusted = []; // 由已確認之本病人載入鈕新產生的連結（如歷次門診清單中的各次門診）
  function samePt(b) { if (!base || !b) return false; if (trusted.indexOf(b) >= 0) return true; return longNums(b).some(function (x) { return ANCHOR.indexOf(x) >= 0; }); }
  function press(b) {
    if (!b) return false;
    if (ALLOW.indexOf(fnOf(b)) < 0) throw new Error('非白名單按鈕：' + fnOf(b));
    if (!samePt(b)) { stat.notes.push('無法確認為同一病人，略過：' + fnOf(b)); return false; }
    try { b.click(); return true; } catch (e) { return false; }
  }
  function waitFor(pred, cb) { var t0 = Date.now(), iv = setInterval(function () { var r = null; try { r = pred(); } catch (e) { r = null; } if (r || Date.now() - t0 > WAIT_MS) { clearInterval(iv); cb(r || null); } }, 200); }
  function rocDate(s) { var m = /(\d{2,3})\/(\d{1,2})\/(\d{1,2})(?:\s+(\d{1,2}):(\d{2}))?/.exec(s || ''); if (!m) return null; return new Date(+m[1] + 1911, +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)); }
  function rocStamp(s) { if (!/^\d{11}$/.test(s)) return null; var d = new Date(+s.slice(0, 3) + 1911, +s.slice(3, 5) - 1, +s.slice(5, 7), +s.slice(7, 9), +s.slice(9, 11)); return isNaN(d) ? null : d; }
  function daysAgo(d) { return Math.round((now - d) / 864e5 * 10) / 10; }
  function panel(html) {
    var d = document.getElementById('ct-cap'); if (!d) { d = document.createElement('div'); d.id = 'ct-cap'; d.setAttribute('role', 'status');
      d.style.cssText = 'position:fixed;right:12px;top:12px;z-index:2147483647;background:#fff;border:2px solid #1f4e79;padding:12px;max-width:440px;font:15px sans-serif;color:#111;box-shadow:0 2px 8px rgba(0,0,0,.3)'; document.body.appendChild(d); }
    d.innerHTML = '<b>CareTeam 擷取 ' + VER + '</b><br>' + html + '<div style="margin-top:8px"><button type="button" id="ct-cap-x" style="min-height:44px;padding:6px 14px">關閉</button></div>';
    document.getElementById('ct-cap-x').onclick = function () { d.parentNode.removeChild(d); };
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* ---------- 病人列：床號、性別、年齡（含病歷號版另讀病歷號與出生年） ---------- */
  function header() {
    var out = { bed: '', unit: '', sex: '', age: null }, amb = [], ident = null;
    var cells = q('.td_Patient_value').filter(function (e) { return !e.children.length; }).map(txt);
    var bed = [], sex = [], age = [], mrn = [], by = [];
    cells.forEach(function (t) {
      var m = /^(\d{1,2}[A-Z]{1,2})\s+(\d{1,3})\b/.exec(t); if (m) { bed.push(m[1] + '-' + m[2]); var sx = /[(（](男|女)[)）]\s*$/.exec(t); if (sx) sex.push(sx[1] === '男' ? 'M' : 'F'); }
      var a = /[(（]\s*(\d{1,3})\s*歲\s*[)）]\s*$/.exec(t); if (a && +a[1] <= 120) { age.push(+a[1]); var b = /^(\d{2,3})\/\d{1,2}\/\d{1,2}/.exec(t); if (b) by.push(String(+b[1] + 1911)); }
      var r = /^病歷號\s*([0-9A-Za-z]{3,16})$/.exec(t); if (r) mrn.push(r[1]);
    });
    var one = function (arr, k) { var u = arr.filter(function (x, i) { return arr.indexOf(x) === i; }); if (u.length === 1) return u[0]; if (u.length > 1) amb.push(k); return null; };
    var b1 = one(bed, '床號'); if (b1) { out.bed = b1.replace('-', ' '); out.unit = b1.split('-')[0]; }
    out.sex = one(sex, '性別') || ''; var a1 = one(age, '年齡'); out.age = a1 === null ? null : a1;
    // v1.42.3 MVAS 病歷號為「<td>病歷號 <值元素></td>」（標籤與值同格、值在子元素），不在無子元素的值格中；另於病人列 td 讀取
    if (WITH_ID) q('td').forEach(function (e) { if (e.children.length > 1) return; var t = txt(e); if (t.length > 30) return; var r = /^病歷號\s*[:：]?\s*([0-9A-Za-z]{3,16})$/.exec(t); if (r && mrn.indexOf(r[1]) < 0) mrn.push(r[1]); });
    if (WITH_ID) { var m1 = one(mrn, '病歷號'), y1 = one(by, '出生年'); if (m1 && y1) ident = { mrn: m1, birth_year: y1 }; else stat.notes.push('未讀到唯一的病歷號與出生年，改用「先開啟病人」方式'); }
    if (amb.length) stat.notes.push('多於一個值而留空：' + amb.join('、'));
    // v1.43.0 科別、住院天數、入院診斷碼、「禁」鈕是否存在（不讀姓名、身分證、醫師姓名）
    q('td').forEach(function (e) { if (e.children.length > 2) return; var t = txt(e), m; if (t.length > 40) return;
      if (!out.dept && (m = /^科別\s*[:：]?\s*([\u4e00-\u9fff、A-Za-z]{2,20})$/.exec(t))) out.dept = m[1];
      if (out.los === undefined && (m = /^住院天數\s*[:：]?\s*(\d{1,4})$/.exec(t))) out.los = +m[1]; });
    var ad = /入院診斷\s*[:：]\s*([A-TV-Z]\d{2}[0-9A-Z.]{0,5})/.exec(txt(document.body).slice(0, 6000)); if (ad) out.admit_dx = ad[1];
    out.taboo = !!btn('LoadPatientTabooData');
    return { patient: out, ident: ident };
  }

  /* ---------- 醫令表（住院長期、出院帶藥同一張 15 欄表） ---------- */
  var MULTI = 0;
  /** 醫令表：九個必要欄名各恰一次；同頁出現兩個以上即停止（無法確認哪一個屬本病人） */
  function orderTable() {
    var found = [];
    q('table').filter(function (t) { return !t.querySelector('table'); }).forEach(function (t) {
      var R = [].slice.call(t.rows), hr = -1;
      for (var i = 0; i < Math.min(R.length, 3); i++) if ([].slice.call(R[i].cells).some(function (c) { return nospace(c) === '醫令'; })) { hr = i; break; }
      if (hr < 0) return;
      var H = [].slice.call(R[hr].cells).map(nospace), need = ['類別', '醫令', '劑量', '單位', '途徑', '頻率', '迄日時'];
      if (need.some(function (n) { return H.indexOf(n) < 0 || H.indexOf(n, H.indexOf(n) + 1) >= 0; })) return;
      var D = R.slice(hr + 1).filter(function (r) { return r.cells.length === H.length; });
      found.push({ H: H, D: D, t: t });
    });
    MULTI = found.length > 1 ? found.length : 0;
    return found.length === 1 ? found[0] : null;
  }
  function orderLines(longOnly) {
    var T = orderTable(); if (!T) return null;
    var c = function (r, n) { return txt(r.cells[T.H.indexOf(n)]); }, lines = [];
    T.D.forEach(function (r) {
      var name = c(r, '醫令'); if (!name) return;
      if (longOnly) { if (c(r, '類別').indexOf('長') < 0) return; var end = rocDate(c(r, '迄日時')); if (end && end < now) return; }
      lines.push([name, (c(r, '劑量') + ' ' + c(r, '單位')).trim(), c(r, '途徑'), c(r, '頻率')].filter(Boolean).join(' ').slice(0, 200));
    });
    return lines;
  }

  /** v1.43.0 醫令結構化：起日距今、PRN／STAT（依頻率碼）、磨／抗／化旗標、狀態；排除已過迄日者 */
  function orderItems() {
    var T = orderTable(); if (!T) return null;
    var c = function (r, n) { var i = T.H.indexOf(n); return i >= 0 ? txt(r.cells[i]) : ''; }, out = [], F = [['磨', 'crush'], ['抗', 'abx'], ['化', 'chemo']];
    T.D.forEach(function (r) {
      var name = c(r, '醫令'); if (!name) return;
      var end = rocDate(c(r, '迄日時')); if (end && end < now) return;
      var fq = c(r, '頻率'), st = rocDate(c(r, '起日時')), it = { name: name.slice(0, 120), dose: (c(r, '劑量') + ' ' + c(r, '單位')).trim().slice(0, 40), route: c(r, '途徑').slice(0, 20), freq: fq.slice(0, 30), kind: c(r, '類別').slice(0, 4) };
      if (st) it.start_d = daysAgo(st);
      if (/PRN/i.test(fq)) it.prn = true;
      if (/STAT/i.test(fq)) it.stat = true;
      F.forEach(function (f) { if (c(r, f[0])) it[f[1]] = true; });
      var s2 = c(r, '狀態'); if (s2) it.status = s2.slice(0, 8);
      out.push(it);
    });
    return out.slice(0, 200);
  }

  /* ---------- 生命徵象（v1.43.0：住院日期列定日期；每格每行「HH:MM  值」） ---------- */
  var VS_ROWS = [[/^血壓/, 'BP'], [/^體溫/, 'BT'], [/^脈搏/, 'HR'], [/^呼吸/, 'RR'], [/^疼痛/, 'PAIN'], [/^血氧/, 'SPO2'], [/^\(淨值\)/, 'IO_NET'], [/^排便/, 'STOOL']];
  var VS_OK = { SBP: [40, 300], DBP: [20, 200], BT: [30, 45], HR: [20, 250], RR: [4, 80], PAIN: [0, 10], SPO2: [50, 100], IO_NET: [-20000, 20000], STOOL: [0, 30] };
  function cellLines(c) { return String(c.innerText || c.textContent || '').split(/[\n\r]+/).map(function (x) { return x.replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, ''); }).filter(Boolean); }
  function readVitals() {
    var V = { captured: false, items: [] }, lab = q('td.td_TPR_T');
    var dr = lab.filter(function (e) { return /^住院日期/.test(nospace(e)); });
    if (dr.length !== 1) { V.reason = '找不到住院日期列'; return V; }
    var days = [].slice.call(dr[0].parentNode.cells).slice(1).map(function (c) { return rocDate(txt(c)); });
    var add = function (code, v, ha) { var r = VS_OK[code]; if (r && v >= r[0] && v <= r[1] && ha >= 0 && ha <= 24 * 7) V.items.push({ code: code, value: v, h_ago: ha }); };
    VS_ROWS.forEach(function (def) {
      var r = lab.filter(function (e) { return def[0].test(nospace(e)); }); if (r.length !== 1) return;
      var cs = [].slice.call(r[0].parentNode.cells).slice(1);
      if (cs.length !== days.length) { stat.notes.push('生命徵象欄數不符，略過：' + def[1]); return; }
      cs.forEach(function (c, i) {
        var day = days[i]; if (!day) return;
        if (def[1] === 'IO_NET' || def[1] === 'STOOL') { var m0 = /^(-?\d{1,5})/.exec(nospace(c)); if (m0) add(def[1], +m0[1], Math.round((now - day) / 3.6e5) / 10); return; }
        cellLines(c).forEach(function (ln) {
          var m = /^(\d{1,2}):(\d{2})\s+(.+)$/.exec(ln); if (!m) return;
          var t = new Date(day.getTime()); t.setHours(+m[1], +m[2], 0, 0); if (t > new Date(now.getTime() + 3e5)) return;
          var ha = Math.round((now - t) / 3.6e5) / 10, v = m[3], x;
          if (def[1] === 'BP') { x = /^(\d{2,3})\s*\/\s*(\d{2,3})/.exec(v); if (x) { add('SBP', +x[1], ha); add('DBP', +x[2], ha); } return; }
          if (def[1] === 'SPO2') { x = /SPO2\s*:\s*(\d{2,3})/i.exec(v); if (x) add('SPO2', +x[1], ha); return; }
          x = /^(\d{1,3}(?:\.\d+)?)\b/.exec(v); if (x) add(def[1], +x[1], ha);
        });
      });
    });
    V.captured = true; return V;
  }

  /* ---------- 檢驗（時間範圍「一年」後讀指定組別） ---------- */
  function labTables() { return q('table').filter(function (t) { return t.rows.length >= 3 && t.rows[1] && t.rows[1].cells.length && nospace(t.rows[1].cells[0]) === '簽收日'; }); }
  function parseLabs(t, acc) {
    var h = t.rows[1].cells, codes = [];
    for (var i = 1; i < h.length; i++) { var c = txt(h[i]); codes.push(/^[A-Za-z][A-Za-z0-9 .\-\/%#+()]{0,24}$/.test(c) ? c : null); }
    for (var r = 2; r < t.rows.length; r++) {
      var cells = t.rows[r].cells; if (cells.length !== h.length) continue;
      var tm = rocStamp(nospace(cells[0])); if (!tm || tm > new Date(now.getTime() + 3e5)) continue;
      var ha = Math.round((now - tm) / 3.6e5) / 10;
      for (var j = 1; j < cells.length; j++) { var code = codes[j - 1], v = txt(cells[j]), mm = /^(?:([A-Za-z]{1,2})\s+)?([<>])?\s*(-?\d+(?:\.\d+)?)$/.exec(v); // v1.43.0 截斷值「<5」「>90」與旗標「H 5.6」
        if (code && mm) { var it = { code: code, value: mm[3], h_ago: ha }; if (mm[2]) it.cmp = mm[2]; if (mm[1]) it.flag = mm[1].toUpperCase(); acc.push(it); } }
    }
  }

  /* ---------- 流程 ---------- */
  var P = { schema: 'careteam_his_v1', target_system: 'careteam', source: 'MVAS', extractor_version: VER, captured_at: now.toISOString(), patient: null, meds: {}, labs: { captured: false, items: [], groups: {} }, poct: { captured: false, items: [] }, body: { captured: false }, dx: { captured: false, codes: [], names: [] }, vitals: { captured: false, items: [] }, orders: { captured: false, items: [] }, notes: [] };
  if (!base || !q('.td_Patient_value').length) { panel('請先在 MVAS 開啟病人頁（看得到「住院醫囑」按鈕）再按書籤。'); return; }
  var H = header(); P.patient = H.patient; if (H.ident) P.ident = H.ident;
  panel('讀取中：醫令…');
  /** v1.42.3 MVAS 先建表頭、後分批填列：新表出現後等列數連續 3 次（約 0.6 秒）不變才讀，最多再等 6 秒 */
  function settle(T0, cb) {
    if (!T0) return cb(null);
    var last = -1, same = 0, t0 = Date.now(), iv = setInterval(function () {
      var T = orderTable(), n = T && T.t === T0.t ? T.t.rows.length : -2;
      if (n === last) same++; else { same = 0; last = n; }
      if (n === -2 || same >= 3 || Date.now() - t0 > 6000) { clearInterval(iv); cb(n === -2 ? orderTable() : T); }
    }, 200);
  }
  /** 一般表格：列數連續 3 次不變才讀（最多 6 秒） */
  function rowsSettle(t0, cb) {
    if (!t0) return cb(null);
    var last = -1, same = 0, s0 = Date.now(), iv = setInterval(function () {
      var n = document.contains(t0) ? t0.rows.length : -2;
      if (n === last) same++; else { same = 0; last = n; }
      if (n === -2 || same >= 3 || Date.now() - s0 > 6000) { clearInterval(iv); cb(n === -2 ? null : t0); }
    }, 200);
  }
  /** 按下醫令篩選鈕後，等到「新的」醫令表出現；逾時仍是舊表即視為未讀到（不把前一份當成這一份） */
  function orderAfter(label, cb) {
    var prev = orderTable(), prevT = prev ? prev.t : null;
    if (!press(btn('LoadPatientOrderListData', label))) return cb(null, '找不到「' + label + '」篩選鈕');
    waitFor(function () { var T = orderTable(); return T && T.t !== prevT ? T : null; }, function (T0) { settle(T0, function (T) { cb(T, T ? '' : (MULTI ? '頁面有 ' + MULTI + ' 個醫令表，無法確認屬本病人，已停止' : '「' + label + '」載入逾時或畫面未更新')); }); });
  }
  var steps = [
    function (next) { orderAfter('住院醫囑', function (T, why) { var l = T ? orderLines(true) : null; P.meds.inpatient = l ? { captured: true, lines: l } : { captured: false, lines: [], reason: why || '找不到醫令表' }; var oi = T ? orderItems() : null; P.orders = oi ? { captured: true, items: oi } : { captured: false, items: [], reason: why || '找不到醫令表' }; next(); }); },
    function (next) { orderAfter('出院帶藥', function (T, why) { var l = T ? orderLines(false) : null; P.meds.discharge = l ? { captured: true, lines: l } : { captured: false, lines: [], reason: why || '找不到醫令表' }; next(); }); },
    function (next) { panel('讀取中：門診處方…');
      var isOpd = function (t) { return !t.querySelector('table') && t.rows.length && [].slice.call(t.rows[0].cells).map(nospace).indexOf('名稱') >= 0 && [].slice.call(t.rows[0].cells).map(nospace).indexOf('頻率') >= 0; };
      var preV = q('[onclick]').filter(function (e) { return fnOf(e) === 'DisplayPatientSOAP'; }), preT0 = q('table').filter(isOpd);
      if (!press(btn('LoadPatientSOAPHistory', '歷次門診'))) { P.meds.opd = { captured: false, lines: [], reason: '找不到「歷次門診」' }; return next(); }
      var newV = function () { return q('[onclick]').filter(function (e) { return fnOf(e) === 'DisplayPatientSOAP' && preV.indexOf(e) < 0; }); };
      var newT = function () { return q('table').filter(function (t) { return isOpd(t) && preT0.indexOf(t) < 0; }); };
      var readOpd = function (t0, v) { rowsSettle(t0, function (t) {
        if (!t) { P.meds.opd = { captured: false, lines: [], reason: '門診處方表載入後消失' }; return next(); }
        var Hh = [].slice.call(t.rows[0].cells).map(nospace), g = function (r, n) { var i = Hh.indexOf(n); return i >= 0 ? txt(r.cells[i]) : ''; }, lines = [];
        [].slice.call(t.rows).slice(1).forEach(function (r) { if (r.cells.length !== Hh.length || !g(r, '頻率') || !g(r, '名稱')) return; lines.push([g(r, '名稱'), g(r, '劑量'), g(r, '途徑'), g(r, '頻率'), g(r, '天數') ? g(r, '天數') + '天' : ''].filter(Boolean).join(' ').slice(0, 200)); });
        P.meds.opd = { captured: true, lines: lines, d_ago: v.d ? daysAgo(v.d) : null }; next();
      }); };
      waitFor(function () { return newV().length ? 1 : null; }, function (ok) {
        if (!ok) { P.meds.opd = { captured: false, lines: [], reason: '沒有門診紀錄' }; return next(); }
        // 各次門診清單與處方表可能分批出現：等連結數與新處方表數各自穩定（約 1 秒）
        var lastV = -1, lastT = -1, same = 0, s0 = Date.now(), iv = setInterval(function () {
          var nv = newV().length, nt = newT().length;
          if (nv === lastV && nt === lastT) same++; else { same = 0; lastV = nv; lastT = nt; }
          if (same < 5 && Date.now() - s0 < 6000) return;
          clearInterval(iv);
          var V = newV(); trusted = trusted.concat(V); // 按下本病人「歷次門診」後新出現的各次門診連結
          var visits = V.map(function (e, i) { var tr = e.closest ? e.closest('tr') : null, d = tr ? rocDate(txt(tr)) : null; return { e: e, d: d, i: i }; });
          var v = visits.slice().sort(function (a, b) { return (b.d ? b.d.getTime() : 0) - (a.d ? a.d.getTime() : 0); })[0];
          var T = newT();
          // v1.42.4 實測：MVAS 按「歷次門診」即預載每次門診一張處方表（多數隱藏），表序與清單序一致；按各次連結只切換顯示。
          if (T.length && T.length === V.length) return readOpd(T[v.i], v);
          if (T.length) { P.meds.opd = { captured: false, lines: [], reason: '門診清單 ' + V.length + ' 筆、處方表 ' + T.length + ' 張，無法一一對應，未讀取' }; return next(); }
          // 舊結構：按下最近一次門診後才出現處方表；只取按下後新出現者，新表不只一張則不讀
          var preT = q('table').filter(isOpd);
          if (!press(v.e)) { P.meds.opd = { captured: false, lines: [], reason: '無法開啟最近一次門診' }; return next(); }
          waitFor(function () { var nt = q('table').filter(function (t) { return isOpd(t) && preT.indexOf(t) < 0; }); return nt.length ? nt : null; }, function (nt) {
            if (!nt || nt.length !== 1) { P.meds.opd = { captured: false, lines: [], reason: nt ? '畫面同時出現 ' + nt.length + ' 張門診處方表，無法確認屬最近一次，未讀取' : '找不到門診處方表' }; return next(); }
            readOpd(nt[0], v);
          });
        }, 200);
      }); },
    function (next) { panel('讀取中：檢驗…'); if (!press(btn('LoadPatientLMPDataSummaryByDoc', 'Lab'))) { P.labs.reason = '找不到檢驗按鈕'; return next(); }
      waitFor(function () { return btn('LoadPatientLMPDataSummaryByDoc', LAB_RANGE) || null; }, function (rb) {
        var pre = labTables();
        if (!rb || !press(rb)) { P.labs.reason = '找不到「' + LAB_RANGE + '」範圍鈕'; return next(); }
        var gi = 0, acc = [];
        waitFor(function () { return labTables().filter(function (t) { return pre.indexOf(t) < 0; })[0] || null; }, function () { grp(); });
        function grp() {
          if (gi >= LAB_GROUPS.length) { var k = {}; P.labs.items = acc.filter(function (x) { var key = x.code + '|' + (x.cmp || '') + x.value + '|' + x.h_ago; if (k[key]) return false; k[key] = 1; return true; }); P.labs.captured = LAB_GROUPS.every(function (g) { return P.labs.groups[g]; }); return next(); }
          var g = LAB_GROUPS[gi++], b = btn('LoadPatientLMPDataSummaryByDoc', g), seen = labTables();
          if (!b || !press(b)) { P.labs.groups[g] = false; return grp(); }
          waitFor(function () { return labTables().filter(function (t) { return seen.indexOf(t) < 0; })[0] || null; }, function (t) {
            if (t) { labTables().filter(function (x) { return seen.indexOf(x) < 0; }).forEach(function (x) { parseLabs(x, acc); }); P.labs.groups[g] = true; } else P.labs.groups[g] = false; grp();
          });
        }
      }); },
    function (next) { panel('讀取中：血糖值、身高體重…'); if (!press(btn('LoadPatientBloodSugar'))) return next();
      waitFor(function () { return q('tr').filter(function (r) { return r.cells.length > 1 && nospace(r.cells[0]) === '血糖值'; })[0] || null; }, function (vr) {
        if (!vr) return next();
        var dr = q('tr').filter(function (r) { return r.cells.length === vr.cells.length && nospace(r.cells[0]) === '日期'; })[0];
        if (!dr) { P.notes.push('血糖值頁日期列與數值列欄數不符，未擷取'); return next(); }
        for (var i = 1; i < vr.cells.length; i++) { var d = rocDate(txt(dr.cells[i])); if (!d) continue; var s = txt(vr.cells[i]).replace(/\d{1,2}:\d{2}/g, ' '), m, re = /(\d{2,3})/g; while ((m = re.exec(s))) { var v = +m[1]; if (v >= 10 && v <= 1000) P.poct.items.push({ value: v, d_ago: daysAgo(d) }); } }
        P.poct.captured = true; next();
      }); },
    function (next) { if (!press(btn('LoadPatientVitalSigns'))) return next();
      waitFor(function () { return q('td.td_TPR_T').length ? 1 : null; }, function (ok) {
        if (ok) { var row = function (re) { var r = q('td.td_TPR_T').filter(function (e) { return re.test(nospace(e)); }); if (r.length !== 1) return null; var cs = [].slice.call(r[0].parentNode.cells).slice(1), out = null; cs.forEach(function (c, i) { var t = txt(c).replace(/\d{1,2}:\d{2}/g, ' '), m = /(\d{2,3}(?:\.\d+)?)\s*$/.exec(t); if (m) out = { v: +m[1], d: cs.length - 1 - i }; }); return out; };
          var h = row(/^身高/), w = row(/^體重/);
          if (h && w && h.v >= 40 && h.v <= 250 && w.v >= 2 && w.v <= 300) P.body = { captured: true, height_cm: h.v, weight_kg: w.v, d_ago: w.d }; else P.body = { captured: true };
          try { P.vitals = readVitals(); } catch (e) { P.vitals = { captured: false, items: [], reason: '生命徵象解析失敗' }; } }
        next();
      }); },
    function (next) { panel('讀取中：住院診斷…'); if (!press(btn('LoadPatientDiagnosisData'))) return next();
      waitFor(function () { return q('td').filter(function (c) { return /^[A-TV-Z]\d{2}(\.?[0-9A-Z]{1,4})?$/.test(nospace(c)); }).length ? 1 : null; }, function () {
        var codes = [], names = [];
        q('td').forEach(function (c) { var t = nospace(c); if (!/^[A-TV-Z]\d{2}(\.?[0-9A-Z]{1,4})?$/.test(t)) return; codes.push(t);
          var tr = c.parentNode; [].slice.call(tr.cells).forEach(function (x) { var s = txt(x); if (x !== c && /[一-鿿]/.test(s) && s.length <= 40 && !/\d{5,}/.test(s)) names.push(s); }); });
        P.dx = { captured: true, codes: codes.filter(function (x, i) { return codes.indexOf(x) === i; }).slice(0, 30), names: names.filter(function (x, i) { return names.indexOf(x) === i; }).slice(0, 30) };
        // v1.43.0 手術診斷段（表格首格為「手術診斷」）另列，供術後路徑使用
        var op = []; q('table').forEach(function (t) { if (!t.rows.length || nospace(t.rows[0].cells[0]) !== '手術診斷') return; q('td', t).forEach(function (c) { var x = nospace(c); if ((/^[A-TV-Z]\d{2}(\.?[0-9A-Z]{1,4})?$/.test(x) || /^[0-9A-HJ-NP-Z]{7}$/.test(x)) && /\d/.test(x) && op.indexOf(x) < 0) op.push(x); }); });
        if (op.length) P.dx.op_codes = op.slice(0, 20);
        next();
      }); }
  ];
  var si = 0;
  function run() { if (si < steps.length) { var f = steps[si++]; try { f(run); } catch (e) { P.notes.push('步驟失敗：' + (e && e.message)); run(); } return; } finish(); }
  // 回到住院醫囑畫面（只讀）
  function restore() { try { press(btn('LoadPatientOrderListData', '住院醫囑') || btn('LoadPatientOrderListData')); } catch (e) {} }

  /* v1.42.1 自備 JSON 序列化（輸出與標準 JSON.stringify 對純資料逐字相同）：
   * 院內舊網頁常載入 Prototype.js 等函式庫，改寫 Array.prototype.toJSON，使頁內 JSON.stringify 把陣列變成字串，
   * 雜湊與 CareTeam 端（乾淨頁面）不一致而被拒收；書籤改用本函式，不依賴頁面的 JSON 與 toJSON。 —CT-SJ-BEGIN— */
  function qs(s) {
    var r = '"';
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c === 34) r += '\\"'; else if (c === 92) r += '\\\\';
      else if (c === 8) r += '\\b'; else if (c === 12) r += '\\f'; else if (c === 10) r += '\\n'; else if (c === 13) r += '\\r'; else if (c === 9) r += '\\t';
      else if (c < 32) r += '\\u' + ('000' + c.toString(16)).slice(-4);
      else if (c >= 0xD800 && c <= 0xDBFF && i + 1 < s.length && s.charCodeAt(i + 1) >= 0xDC00 && s.charCodeAt(i + 1) <= 0xDFFF) { r += s.charAt(i) + s.charAt(i + 1); i++; }
      else if (c >= 0xD800 && c <= 0xDFFF) r += '\\u' + c.toString(16);
      else r += s.charAt(i);
    }
    return r + '"';
  }
  function sj(v) {
    if (v === null) return 'null';
    var t = typeof v;
    if (t === 'string') return qs(v);
    if (t === 'number') return isFinite(v) ? String(v) : 'null';
    if (t === 'boolean') return v ? 'true' : 'false';
    if (Object.prototype.toString.call(v) === '[object Array]') { var a = []; for (var i = 0; i < v.length; i++) { var x = v[i]; a.push(x === undefined || typeof x === 'function' ? 'null' : sj(x)); } return '[' + a.join(',') + ']'; }
    if (t === 'object') { var ks = Object.keys(v), o = []; for (var j = 0; j < ks.length; j++) { var y = v[ks[j]]; if (y === undefined || typeof y === 'function') continue; o.push(qs(ks[j]) + ':' + sj(y)); } return '{' + o.join(',') + '}'; }
    return 'null';
  }
  /* —CT-SJ-END— */
  /* v1.42.2 純 JavaScript SHA-256：MVAS 為 http 內網頁（非安全環境），瀏覽器不提供 crypto.subtle，
   * 原本雜湊為空字串而被 CareTeam 拒收；改為一律以本函式計算（輸出與 crypto.subtle 相同）。 —CT-SHA-BEGIN— */
  function sha256js(str) {
    var s = unescape(encodeURIComponent(str)), n = s.length, i, j;
    var K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
    var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    var L = ((n + 9 + 63) >> 6) << 4, W = new Array(L);
    for (i = 0; i < L; i++) W[i] = 0;
    for (i = 0; i < n; i++) W[i >> 2] |= (s.charCodeAt(i) & 0xff) << (24 - (i % 4) * 8);
    W[n >> 2] |= 0x80 << (24 - (n % 4) * 8);
    W[L - 1] = (n * 8) >>> 0; W[L - 2] = Math.floor(n / 0x20000000);
    var w = new Array(64), r = function (x, k) { return (x >>> k) | (x << (32 - k)); };
    for (i = 0; i < L; i += 16) {
      var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (j = 0; j < 64; j++) {
        if (j < 16) w[j] = W[i + j] | 0;
        else w[j] = ((r(w[j - 2], 17) ^ r(w[j - 2], 19) ^ (w[j - 2] >>> 10)) + w[j - 7] + (r(w[j - 15], 7) ^ r(w[j - 15], 18) ^ (w[j - 15] >>> 3)) + w[j - 16]) | 0;
        var t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[j] + w[j]) | 0;
        var t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0; H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    var out = ''; for (i = 0; i < 8; i++) out += ('0000000' + (H[i] >>> 0).toString(16)).slice(-8);
    return out;
  }
  /* —CT-SHA-END— */
  function sha256hex(str, cb) { var h = ''; try { h = sha256js(str); } catch (e) { h = ''; } cb(h); }
  var finished = false;
  function finish() {
    if (finished) return; finished = true; // 只收尾一次，避免收尾後再改動交換包
    restore();
    P.notes = P.notes.concat(stat.notes);
    var o = {}; Object.keys(P).forEach(function (k) { o[k] = P[k]; });
    var frozen = sj(o); // 雜湊與送出內容同一份凍結字串
    sha256hex(frozen, function (h) {
      P = JSON.parse(frozen); P.integrity = { sha256: h }; // JSON.parse 不受 toJSON 影響；之後送出的是凍結副本
      var code = 'CARETEAM1:' + btoa(unescape(encodeURIComponent(sj(P))));
      var m = P.meds, n = function (x) { return x && x.captured ? x.lines.length : '未讀到'; };
      panel('已讀取：長期醫令 ' + n(m.inpatient) + '、出院帶藥 ' + n(m.discharge) + '、最近門診 ' + n(m.opd) + '、檢驗 ' + P.labs.items.length + ' 筆、生命徵象 ' + (P.vitals && P.vitals.captured ? P.vitals.items.length + ' 筆' : '未讀到') + '、診斷碼 ' + P.dx.codes.length + ' 個' +
        (P.notes.length ? '<br><small>' + P.notes.map(esc).join('；') + '</small>' : '') +
        '<div id="ct-cap-st" style="margin-top:6px">正在送到 CareTeam 分頁…</div><details style="margin-top:6px"><summary>改用交換碼</summary><textarea id="ct-cap-code" rows="3" style="width:100%" readonly>' + code + '</textarea><button type="button" id="ct-cap-copy" style="min-height:44px">複製交換碼</button></details>');
      document.getElementById('ct-cap-copy').onclick = function () { var t = document.getElementById('ct-cap-code'); t.select(); try { document.execCommand('copy'); this.textContent = '已複製'; } catch (e) { this.textContent = '請手動複製'; } };
      if (!win) { document.getElementById('ct-cap-st').textContent = '瀏覽器擋下開新分頁；請允許彈出視窗，或複製交換碼貼到 CareTeam。'; return; }
      var tries = 0, acked = false;
      window.addEventListener('message', function (e) { if (e.origin !== ORIGIN || !e.data || e.data.type !== 'careteam_his_ack') return; acked = true; var s = document.getElementById('ct-cap-st'); if (s) s.textContent = e.data.ok ? 'CareTeam 已收到。' + (e.data.msg || '') : 'CareTeam 回覆：' + (e.data.error || '未接受'); });
      var t = setInterval(function () { tries++; if (acked || tries > 240) { clearInterval(t); if (!acked) { var s = document.getElementById('ct-cap-st'); if (s) s.textContent = 'CareTeam 分頁未回覆，可改用交換碼。'; } return; } try { win.postMessage({ type: 'careteam_his_v1', packet: P }, ORIGIN); } catch (e) {} }, 500);
    });
  }
  run();
})();
