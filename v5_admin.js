/* CareTeam v2.0.0 成效與維護（CT-F02、F03、F04、G01、G04、D10、H04）。只有主管權限看得到，開到才載。
 * 每一段各自載入、各自失敗；沒有資料就寫沒有，不補 0。文字一律 textContent，樣式只用 v5_g.css 與 CSSOM。 */
(function () {
  'use strict';
  function h(tag, cls, at) {
    var el = document.createElement(tag); if (cls) el.className = cls;
    if (at) Object.keys(at).forEach(function (k) { var v = at[k]; if (v === null || v === undefined || v === false) return; if (k === 'text') el.textContent = v; else if (k === 'click' || k === 'change' || k === 'input' || k === 'submit') el.addEventListener(k, v); else if (k === 'value') el.value = v; else el.setAttribute(k, v === true ? '' : v); });
    for (var i = 3; i < arguments.length; i++) put(el, arguments[i]); return el;
  }
  function put(el, c) { if (c === null || c === undefined || c === false || c === '') return; if (Array.isArray(c)) c.forEach(function (x) { put(el, x); }); else el.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c))); }
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function ymNow(d) { d = d || new Date(); return d.getFullYear() + '-' + p2(d.getMonth() + 1); }
  function ymAdd(ym, n) { var a = ym.split('-').map(Number), m = a[0] * 12 + a[1] - 1 + n; return Math.floor(m / 12) + '-' + p2(m % 12 + 1); }
  function day(s) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || '')); return m ? m[1] + '/' + m[2] + '/' + m[3] : ''; }
  function when(s) { var d = new Date(s); return !s || isNaN(d.getTime()) ? '' : d.getFullYear() + '/' + p2(d.getMonth() + 1) + '/' + p2(d.getDate()) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()); }
  function today() { var d = new Date(); return ymNow(d) + '-' + p2(d.getDate()); }
  var TABLE = { Dict_Item: '題目', Dict_Claim: '主張', Dict_MedClass: '藥品類別', Dict_Sign: '急症徵兆', Dict_Variant: '講法', Dict_Lens: '職類角度', Dict_QA: '問答', Dict_Share: '共用', Dict_Must: '必會清單', Dict_Perm: '權限', Dict_Guide: '引導', Dict_Text: '單張句子', Dict_Step: '步驟', Dict_Tool: '小工具', Dict_Competency: '能力', Dict_RoleCard: '職類卡', Dict_Conflict: '衝突', Dict_Syndrome: '症候群', Dict_Outcome: '成效指標', Dict_Contract: '指標合約', Dict_Element: '資料要素', Dict_Rule: '規則', Dict_Disease: '疾病', Dict_MedTag: '藥品標籤', Dict_Map: '回答對應', Dict_Goal: '目標', Dict_ComorbidSpec: '共病處理', Dict_Med: '藥品', Dict_Device: '裝置', Dict_Topic: '主題', Dict_Decision: '決定', Dict_PatientText: '病人句子', Dict_QAAnswer: '回答', Dict_FAQ: '常見問題', Dict_Emerg: '急症', Dict_Danger: '危險徵兆', Dict_Indicator: '舊指標', Dict_Cover: '代問', Dict_Pair: '合作卡', Dict_Guard: '守門', Dict_SignRule: '徵兆規則', Dict_Flow: '流程', Dict_ElementNeed: '要素需求' };

  /* ---------- 純計算（測試直接呼叫） ---------- */
  function n1(v) { return Math.round(Number(v) * 10) / 10; }
  /** 數字怎麼寫：{big, sub, none}。看不到、沒有、還沒到，各寫各的 */
  function fmt(r, minN) {
    var no = function (x) { return x === null || x === undefined || x === ''; };
    if (r.nodata) return { big: r.nodata, sub: '', none: true };
    if (r.masked && !no(r.den) && Number(r.den) === 0) return { big: '這段時間沒有資料', sub: '', none: true };
    if (r.masked) return { big: '不顯示', sub: '人數不到 ' + (minN || r.masked_min || 10) + '，看得出是誰，所以不顯示', none: true };
    if (no(r.den) || no(r.num)) return { big: '還沒有數字', sub: '', none: true };
    if (Number(r.den) === 0) return { big: '這段時間沒有資料', sub: '', none: true };
    var nn = r.num + ' / ' + r.den; if (r.kind === '件數') return { big: r.num + ' 件', sub: '看了 ' + r.den }; if (no(r.value)) return { big: nn, sub: '' };
    return r.kind === '平均' ? { big: n1(r.value) + (r.unit ? ' ' + r.unit : ''), sub: nn } : { big: n1(r.value) + '%', sub: nn };
  }
  /** 後端句子裡的來源代號（SRC_…）同仁看不懂，拿掉，請他到「內容來源」看書名 */
  function plain(t) { return String(t || '').replace(/[：:]?\s*(?:SRC_[A-Za-z0-9_.\-]+[、，,\s]*)+/g, '').replace('新口徑的成效', '新算法的數字').replace(/口徑/g, '算法'); }
  function isSrc(t) { return /來源改版|來源.*撤回|SRC_/.test(String(t || '')); }
  /** 這個月要處理的三件：急的先，其餘依件數。一件都沒有就說沒有，查不到的另外說 */
  function three(M, W, H) {
    var L = [];
    if (W) {
      (W.stop || []).forEach(function (t) { L.push({ p: 0, n: 1e6, t: t, to: 'week', go: '看是哪一項' }); });
      var s = (W.sheets || []).length, w = W.weekly || {};
      if (s) L.push({ p: 1, n: s, t: '有 ' + s + ' 位手上還是舊單', why: '求助句改過，要聯絡並換新的', to: 'source', go: '看是哪幾位' });
      if (w.overdue) L.push({ p: 2, n: w.overdue, t: '有 ' + w.overdue + ' 件待辦過期', why: (w.untaken ? '其中 ' + w.untaken + ' 件還沒有人接' : '都有人接，還沒做完'), to: 'gap/N-LATE', go: '看是哪幾件' });
      if (w.lost) L.push({ p: 2, n: w.lost, t: '有 ' + w.lost + ' 位聯絡不上', why: '請主責換一種方式找', to: 'gap/N-LOST', go: '看是哪幾位' });
      (W.rows || []).filter(function (x) { return x.state === '超過' && ['signs', 'wrong', 'unapp', 'lost'].indexOf(x.id) < 0; }).forEach(function (x) { L.push({ p: 2, n: Number(x.value) || 0, t: x.what, why: x.text + '。' + x.over, to: 'week', go: '看是哪一項' }); });
      if (W.unchecked) L.push({ p: 4, n: W.unchecked, t: '這週有 ' + W.unchecked + ' 項還沒查', why: '沒查不能當成 0 件', to: 'week', go: '去查' });
    }
    if (H) { (H.rows || []).filter(function (x) { return x.red; }).forEach(function (x) { L.push(isSrc(x.t) ? { p: 1, n: 0, t: plain(x.t), to: 'source', go: '看是哪幾份' } : { p: 1, n: 0, t: x.t, to: 'health', go: '看系統狀況' }); }); (H.rows || []).filter(function (x) { return !x.red && /院方資料有/.test(x.t); }).forEach(function (x) { L.push({ p: 4, n: 0, t: x.t, to: 'data', go: '貼上院方資料' }); }); }
    if (M) (M.rows || []).filter(function (r) { return r.live && !r.why && r.last && !r.last.masked && r.dir !== '觀察' && Number(r.last.den) > 0; }).forEach(function (r) { var bad = r.dir === '低' ? Number(r.last.num) : Number(r.last.den) - Number(r.last.num); if (bad > 0 && Number(r.last.num) <= Number(r.last.den)) L.push({ p: 3, n: bad, id: r.id, t: r.name + '：' + (r.dir === '低' ? '有 ' + bad + ' 筆' : '還有 ' + bad + ' 筆沒達到'), why: r.last.num + ' / ' + r.last.den + (r.last.at ? '，算到 ' + day(r.last.at) : ''), to: 'gap/' + r.id, go: '看是哪幾筆' }); });
    var dup = W ? ['N-LATE', 'N-LOST', 'N-OLDVER'] : [], seen = {}; L = L.filter(function (x) { return !x.id || dup.indexOf(x.id) < 0 && ['N-UNION', 'N-CALL'].indexOf(x.id) < 0; }); return L.sort(function (a, b) { return a.p - b.p || b.n - a.n; }).filter(function (x) { if (seen[x.t]) return false; seen[x.t] = 1; return true; }).slice(0, 3);
  }
  var HEAD = { indicator: ['指標', '指標代碼', '指標名稱', '名稱', 'indicator'], period: ['期間', '月份', '年月', 'period'], num: ['分子', 'num'], den: ['分母', 'den'], unit: ['單位', '病房', '科別', 'unit'], ver: ['版本', '第幾版', 'ver'], batch: ['批號', 'batch'], source: ['來源', '資料來源', 'source'], note: ['說明', '備註', 'note'], measure: ['量法', 'measure'] };
  var ORDER = ['indicator', 'period', 'num', 'den', 'unit', 'ver', 'note'];
  function half(s) { return String(s === undefined || s === null ? '' : s).replace(/[０-９]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 65248); }).replace(/[　\u00a0]/g, ' ').replace(/^"|"$/g, '').trim(); }
  /** 2026/6、2026年6月、115/06、11506 都認得；看不懂就原樣留著讓檢查說 */
  function month(s) { var v = half(s), m = /^(\d{2,4})\s*[\/\-.年]\s*(\d{1,2})\s*月?(?:[\/\-.]\d{1,2})?$/.exec(v) || /^(\d{3,4})(\d{2})$/.exec(v); if (!m) return v; var y = Number(m[1]); if (y < 200) y += 1911; return y + '-' + p2(Number(m[2])); }
  function num(s) { var v = half(s); return /^\d{1,3}(,\d{3})+$/.test(v) ? v.replace(/,/g, '') : v; }
  /** 貼上的表格 → 列。有標題列就照標題，沒有就照固定順序 */
  function parse(text, base) {
    var L = String(text || '').replace(/\r\n?/g, '\n').split('\n').filter(function (x) { return x.trim(); }), tab = L.some(function (x) { return x.indexOf('\t') >= 0; }), cut = function (x) { return x.split(tab ? '\t' : ',').map(half); }, cols = ORDER, head = false;
    if (L.length) { var first = cut(L[0]), hit = first.map(function (c) { return Object.keys(HEAD).filter(function (k) { return HEAD[k].indexOf(c) >= 0; })[0] || ''; }); if (hit.indexOf('num') >= 0 && hit.indexOf('den') >= 0) { cols = hit; head = true; L.shift(); } }
    return { head: head, rows: L.map(function (x) { var c = cut(x), r = Object.assign({}, base); cols.forEach(function (k, i) { if (k && c[i] !== undefined && c[i] !== '') r[k] = c[i]; }); r.period = month(r.period); r.num = r.num === undefined ? '' : num(r.num); r.den = r.den === undefined ? '' : num(r.den); return r; }) };
  }
  /** 同名的指標後面加病名，才分得出是哪一項 */
  function label(L, dz) { var n = {}, o = {}; L.forEach(function (x) { n[x.name] = (n[x.name] || 0) + 1; }); L.forEach(function (x) { o[x.id] = x.name + (n[x.name] > 1 ? '（' + ((dz || {})[x.disease] || x.disease || x.id) + '）' : ''); }); return o; }
  /** 送出前先看：和已收的比，每一列是新增、重複、修正或拒收。後端會再判一次，以後端為準 */
  function precheck(rows, defs, have, ym, dz) {
    var by = {}, H = (have || []).filter(function (r) { return !r.readonly; }).map(function (r) { return { k: [r.source, r.indicator, r.period, r.unit].join('|'), num: Number(r.num), den: Number(r.den), ver: Number(r.ver), batch: r.batch }; }); var LB = label(defs || [], dz), same0 = {}; (defs || []).forEach(function (d) { by[d.id] = d; by[LB[d.id]] = d; same0[d.name] = (same0[d.name] || 0) + 1; }); ym = ym || ymNow();
    return rows.map(function (r) {
      var d = by[r.indicator], no = function (t, x) { return Object.assign({ act: '拒收', why: t, row: r, name: d ? LB[d.id] : r.indicator || '（沒寫指標）' }, x); }; if (!d) return no(same0[r.indicator] > 1 ? '有 ' + same0[r.indicator] + ' 項同名，請在後面加病名，例如「' + LB[(defs.filter(function (x) { return x.name === r.indicator; })[0] || {}).id] + '」' : '沒有這個院方指標'); r.indicator = d.id; r.unit = r.unit || '全院';
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(r.period || '')) return no('期間要寫成 2026-06'); if (r.period > ym) return no('這個月份還沒到');
      if (r.num === '' || r.den === '') return no('分子或分母空白。沒有資料就不要送，不要補 0'); if (!/^\d+$/.test(r.num) || !/^\d+$/.test(r.den) || Number(r.den) === 0) return no('要整數，分母要大於 0');
      if (r.measure && r.measure !== d.measure) return no('這一項的量法是「' + d.measure + '」，不能混「' + r.measure + '」'); if (d.measure === '率' && Number(r.num) > Number(r.den)) return no('分子不能大於分母'); if (!r.source || !r.batch) return no('要寫來源和批號');
      var k = [r.source, r.indicator, r.period, r.unit].join('|'), same = H.filter(function (x) { return x.k === k; }), top = same.slice().sort(function (a, b) { return b.ver - a.ver; })[0], eq = function (x) { return x.num === Number(r.num) && x.den === Number(r.den); }, say = function (x) { return x.num + ' / ' + x.den; }, ver = r.ver ? Number(r.ver) : 0, sent = say(r), b = same.filter(function (x) { return x.batch === r.batch; }).pop();
      if (b) return eq(b) ? { act: '重複', why: '同一批已經收過，不會加倍', row: r, name: LB[d.id], from: say(b), to: sent } : no('同一個批號，數字不同。更正請換新批號', { from: say(b), to: sent, next: top.ver + 1, batch: true });
      if (!top) { if (ver > 1) return no('第一次匯入要從第 1 版開始'); H.push({ k: k, num: Number(r.num), den: Number(r.den), ver: 1, batch: r.batch }); return { act: '新增', why: '', row: r, name: LB[d.id], from: '', to: sent, ver: 1 }; }
      if (eq(top) && (!ver || ver === top.ver)) return { act: '重複', why: '和第 ' + top.ver + ' 版一樣，不會加倍', row: r, name: LB[d.id], from: say(top), to: sent };
      if (ver !== top.ver + 1) return no(ver ? '下一版是第 ' + (top.ver + 1) + ' 版' : '這個月已經收過，數字不同', { from: say(top), to: sent, next: top.ver + 1 });
      H.push({ k: k, num: Number(r.num), den: Number(r.den), ver: ver, batch: r.batch }); return { act: '修正', why: '第 ' + ver + ' 版取代，舊的留著', row: r, name: LB[d.id], from: say(top), to: sent, ver: ver, diff: { num: Number(r.num) - top.num, den: Number(r.den) - top.den } };
    });
  }

  /* ---------- 畫面 ---------- */
  var TABS = [['', '成效', 'L2'], ['burden', '有沒有添麻煩', 'L2'], ['week', '每週看什麼', 'L2'], ['data', '院方資料', 'L2'], ['source', '內容來源', 'L2'], ['phone', '電話表', 'L3'], ['pkg', '開關', 'L3'], ['health', '系統狀況', 'L2']];
  var UP = { m: '', gap: '' }, DZ = {};
  function mount(app, C, tab, arg) {
    ((C.S.info || {}).diseases || []).forEach(function (d) { DZ[d.id] = d.name; }); var me = C.S.me || {}, tok = C.routeToken(), night = ''; try { night = localStorage.getItem('ct.night') || ''; } catch (e) { night = ''; } try { arg = decodeURIComponent(arg || ''); } catch (e) { arg = arg || ''; }
    document.body.classList.add('v3p'); document.body.classList.toggle('v3night', !!night); C.setBar(null); C.clear(app);
    var root = h('div', 'z-app g5 a5' + (night ? ' z-dark' : '')), w = h('div', 'g5-w'); root.appendChild(w); app.appendChild(root); var L3 = me.permission === 'L3';
    if (me.permission !== 'L2' && !L3) { put(w, [h('h1', '', { tabindex: '-1', text: '成效與維護' }), h('p', '', { text: '這一頁只給主管看。' }), h('a', 'g5-l', { href: '#/', text: '回今日' })]); return; }
    var tabs = TABS.filter(function (t) { return t[2] === 'L2' || L3; }), cur = tab in UP ? UP[tab] : tab, canPrac = me.tester || me.test_mode || me.mode !== '正式', prac = canPrac && me.mode !== '正式'; try { var kp = sessionStorage.getItem('ct.v5prac'); if (canPrac && kp !== null) prac = kp === '1'; } catch (e) { }
    w.appendChild(h('div', 'g5-top', null, h('p', 'a5-cap', { text: '成效與維護' }), h('a', 'g5-l', { href: '#/', text: '回今日' })));
    var nav = h('nav', 'a5-nav', { 'aria-label': '成效與維護' }, tabs.map(function (t) { return h('a', '', { href: '#/outcome' + (t[0] ? '/' + t[0] : ''), 'aria-current': t[0] === cur ? 'page' : null, text: t[1] }); })), body = h('div', 'a5-body'); put(w, [nav, body]);
    var on = nav.querySelector('[aria-current]'); if (on && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = Math.max(0, on.offsetLeft - 60);
    var alive = function () { return C.routeAlive(tok); };
    function title(t, sub) { var x = h('h1', '', { tabindex: '-1', text: t }); put(body, [x, sub ? h('p', 'a5-sub', { text: sub }) : null]); var a = document.activeElement; if (!a || a === document.body || a.id === 'app') x.focus({ preventScroll: true }); return x; }
    function msg(e) { return e.code === 'BAD_REQUEST' && /未知的動作/.test(e.message) ? '這一段還沒有裝好，請系統管理者更新主機程式。其他部分照常可以用。' : e.message; }
    /** 一段一段載：這一段失敗，別段照常 */
    function load(box, act, pay, draw, quiet) {
      box.setAttribute('aria-busy', 'true'); if (!quiet) { C.clear(box); box.appendChild(h('p', 'g5-m', { role: 'status', text: '載入中…' })); }
      return C.api(act, pay || {}).then(function (r) { if (!alive()) return null; box.removeAttribute('aria-busy'); if (!quiet) C.clear(box); draw(r); return r; }, function (e) { if (!alive()) return null; box.removeAttribute('aria-busy'); if (quiet) return quiet(e); C.clear(box); put(box, [h('p', 'g5-err', { role: 'alert', text: msg(e) }), h('button', 'g5-l', { type: 'button', text: '再試一次', click: function () { load(box, act, pay, draw); } })]); return null; });
    }
    /** 按下去：鎖住、送、說結果 */
    function act(btn, say, name, pay, ok) { btn.disabled = true; say.className = 'g5-m'; say.textContent = '送出中…'; return C.api(name, pay, { idemKey: C.uid() }).then(function (r) { btn.disabled = false; if (alive()) { say.textContent = ''; ok(r); } }, function (e) { btn.disabled = false; if (alive()) { say.className = 'g5-err'; say.textContent = msg(e); } }); }
    function sec(t, sub) { var b = h('div', ''), s = h('section', 'a5-sec', null, h('h2', '', { text: t }), sub ? h('p', 'a5-sub', { text: sub }) : null, b); body.appendChild(s); return b; }
    function btn(t, fn, two) { return h('button', 'g5-b' + (two ? ' g5-b2' : ''), { type: 'button', text: t, click: fn }); }
    function link(t, fn, lab) { return h('button', 'g5-l', { type: 'button', text: t, click: fn, 'aria-label': lab }); }
    function fld(label, el, hint) { return h('label', 'a5-f', null, h('span', '', { text: label }), el, hint ? h('small', '', { text: hint }) : null); }
    function sel(L, v, fn) { var s = h('select', 'g5-in', { change: function () { if (fn) fn(s.value); } }, L.map(function (x) { return h('option', '', { value: x[0], text: x[1] }); })); s.value = v; return s; }
    function bare(x) { return x.replace(/^[#=]/, ''); } function kind(x) { return x[0] === '#' ? 'a5-n' : x[0] === '=' ? 'a5-w' : ''; }
    /** # 開頭靠右、= 開頭不換行。表：手機上變成一列一列，欄名跟著每一格 */
    function table(heads, rows, cap) { return h('table', 'a5-t', null, cap ? h('caption', '', { text: cap }) : null, h('thead', '', null, h('tr', '', null, heads.map(function (x) { return h('th', kind(x), { scope: 'col', text: bare(x) || null }, bare(x) ? null : h('span', 'a5-vh', { text: '動作' })); }))), h('tbody', '', null, rows.map(function (r) { return h('tr', r.cls || '', null, (r.c || r).map(function (c, i) { var t = bare(heads[i]); return h(i ? 'td' : 'th', kind(heads[i]), { scope: i ? null : 'row', 'data-h': i && t ? t : null }, c); }), r.wide ? h('td', 'a5-wide g5-m', { colspan: String(heads.length - r.c.length), text: r.wide }) : null); }))); }
    var STATE = { '通過': 'ok', '超過': 'bad', '拒收': 'bad', '修正': 'new', '新增': 'new', '紅': 'bad', '黃': 'wait' };
    function tag(t) { return h('span', 'a5-tag' + (STATE[t] ? ' a5-' + STATE[t] : ''), { text: t }); }

    /* 期間 */
    function per() { var k = 'm0'; try { k = sessionStorage.getItem('ct.v5per') || 'm0'; } catch (e) { k = 'm0'; } var y = ymNow(), M = { m0: [y, y], m1: [ymAdd(y, -1), ymAdd(y, -1)], q: [ymAdd(y, -2), y], y: [ymAdd(y, -11), y] }[k] || [y, y]; return { k: k, from: M[0], to: M[1] }; }
    function pay(x) { var a = per(); return Object.assign({ period: { from: a.from, to: a.to } }, prac ? { practice: true } : null, x); }
    function perPick(re, ex) { var y = ymNow(); return h('div', 'a5-bar', null, fld('期間', sel([['m0', '這個月 ' + y], ['m1', '上個月 ' + ymAdd(y, -1)], ['q', '近三個月'], ['y', '近一年']], per().k, function (v) { try { sessionStorage.setItem('ct.v5per', v); } catch (e) { } re(); })), canPrac ? h('label', 'a5-ck', null, function () { var c = h('input', '', { type: 'checkbox', change: function () { prac = c.checked; try { sessionStorage.setItem('ct.v5prac', prac ? '1' : '0'); } catch (e) { } re(); } }); c.checked = prac; return c; }(), '看演練資料') : null, ex); }
    function redo() { C.clear(body); go(); }

    /* ---------- 成效 ---------- */
    function main() {
      title('這個月要處理的三件'); body.lastChild.classList.add('a5-h1'); var top = h('div', 'a5-three', { 'aria-live': 'polite' }, h('p', 'g5-m', { text: '算數字中，第一次可能要半分鐘…' })), D = {}, left = 3; body.appendChild(top);
      var show = function () {
        left--; var L = three(D.m, D.w, D.h), bad = ['m', 'w', 'h'].filter(function (k) { return D[k + 'x']; }).map(function (k) { return { m: '成效數字', w: '每週看什麼', h: '系統狀況' }[k]; }); C.clear(top);
        if (L.length) top.appendChild(h('ol', '', null, L.map(function (x) { return h('li', '', null, h('div', '', null, h('b', '', { text: x.t }), x.why ? h('span', 'g5-m', { text: x.why }) : null), h('a', 'g5-b g5-b2', { href: '#/outcome/' + x.to, text: x.go, 'aria-label': x.go + '：' + x.t })); }))); else if (left <= 0) top.appendChild(h('p', '', { text: bad.length ? '查得到的部分沒有要處理的。' : '目前沒有要處理的。' }));
        if (left > 0) top.appendChild(h('p', 'g5-m', { text: '還在看其他資料…' })); if (bad.length) top.appendChild(h('p', 'g5-warn', { text: '查不到：' + bad.join('、') + '。沒查到不代表沒有事。' }));
      };
      var one = function (k, a, y) { return C.api(a, y).then(function (r) { if (alive()) { D[k] = r; show(); } return r; }, function (e) { if (alive()) { D[k + 'x'] = 1; show(); } return Promise.reject(e); }); };
      one('w', 'v5.watch', prac ? { practice: true } : {}).catch(function () { }); one('h', 'v5.health', {}).catch(function () { });
      var b = sec('全部指標'), box = h('div', ''); put(b, [perPick(redo), box]); box.appendChild(h('p', 'g5-m', { role: 'status', text: '載入中…' }));
      one('m', 'v5.metric', pay()).then(function (r) { C.clear(box); list(box, r); }, function (e) { C.clear(box); put(box, [h('p', 'g5-err', { role: 'alert', text: msg(e) }), link('再試一次', redo)]); });
    }
    function list(box, R) {
      var LB = label(R.rows, DZ), q = '', shut = function (r) { return r.why ? '停報：' + r.why : !r.live ? '還沒核定，不報數字' : r.state === '要院方資料' && !r.last ? '院方資料還沒到' : r.state === '現在算不出來' ? '現在算不出來' : !r.last ? '還沒有算過，點開就會算' : r.last.masked ? '人數太少，不顯示' : !(Number(r.last.den) > 0) ? (r.last.pending ? '都還沒到期' : '這段時間沒有資料') : ''; };
      var out = h('div', ''), inp = h('input', 'g5-in', { type: 'search', placeholder: '找指標，例如 心衰竭', 'aria-label': '找指標', input: function () { q = inp.value.trim(); draw(); } }); put(box, [h('div', 'a5-bar', null, inp), out, R.overlap ? h('p', 'g5-m', { text: R.overlap + '。' }) : null]);
      function draw() {
        var L = R.rows.filter(function (r) { return !q || (r.name + r.id + (r.disease || '') + (DZ[r.disease] || '')).indexOf(q) >= 0; }), A = L.filter(function (r) { return !shut(r); }), G = {}; C.clear(out); L.forEach(function (r) { var k = shut(r); if (k) (G[k] = G[k] || []).push(r); });
        out.appendChild(h('p', 'g5-m', { role: 'status', text: '有數字的 ' + A.length + ' 項，還沒有數字的 ' + (L.length - A.length) + ' 項。這裡是上次算好的，點開會重算。' }));
        if (A.length) out.appendChild(table(['指標', '#數字', '#分子 / 分母', '#還沒到期', '#缺資料', '#算到哪一天'], A.map(function (r) { var l = r.last, avg = Number(l.num) > Number(l.den); return [h('a', 'a5-a', { href: '#/outcome/m/' + r.id, text: LB[r.id] }), h('b', '', { text: avg ? String(n1(l.value)) : fmt(Object.assign({ kind: '率' }, l)).big }), l.num + ' / ' + l.den, few(l.pending), few(l.missing_n), day(l.at)]; })));
        Object.keys(G).sort(function (a, b) { return G[b].length - G[a].length; }).forEach(function (k) { var d = h('details', 'a5-det a5-grp', null, h('summary', '', { text: k + '（' + G[k].length + ' 項）' }), h('ul', 'a5-rec', null, G[k].map(function (r) { return h('li', '', null, h('a', 'a5-a', { href: '#/outcome/m/' + r.id, text: LB[r.id] })); }))); d.open = !!q; out.appendChild(d); });
      }
      draw();
    }
    function few(n) { return n === undefined || n === '' ? '點開看' : n === null ? '有，人數少' : n + ' 筆'; }

    /* ---------- 一個指標 ---------- */
    function metric(id) {
      var box = h('div', ''), st = { by: '' }; body.appendChild(h('p', '', null, h('a', 'g5-l', { href: '#/outcome', text: '回全部指標' }))); body.appendChild(box); draw();
      function draw() {
        load(box, 'v5.metric', pay(st.by ? { id: id, by: st.by } : { id: id }), function (r) {
          var f = fmt(r), C0 = r.contract || {}, facts = []; put(box, [h('h1', '', { tabindex: '-1', text: r.name }), perPick(draw)]);
          if (r.stale) box.appendChild(h('p', 'g5-warn', { text: r.stale + '。' }));
          facts.push(['還沒到期', r.pending === null ? '有，人數少' : (r.pending || 0) + ' 筆'], ['缺資料', r.missing_n === null ? '有，人數少' : (r.missing_n || 0) + ' 筆'], ['算到', day(r.cut)], ['方向', r.dir === '低' ? '越低越好' : r.dir === '觀察' ? '只觀察' : '越高越好']); if (r.source) facts.push(['來源', r.source]); if ((r.immature || []).length) facts.push(['還沒滿觀察窗', r.immature.join('、')]);
          box.appendChild(h('div', 'a5-hero', null, h('p', f.none ? 'a5-none' : 'a5-big', { text: f.big }), f.sub ? h('p', 'a5-nn', { text: f.sub }) : null, h('dl', 'a5-facts', null, facts.map(function (x) { return h('div', '', null, h('dt', '', { text: x[0] }), h('dd', '', { text: x[1] })); }))));
          if (r.nodata && r.state === '要院方資料') box.appendChild(h('p', '', null, h('a', 'g5-b g5-b2', { href: '#/outcome/data', text: '貼上院方資料' })));
          var G = (r.gaps || []), S = h('section', 'a5-sec', null, h('h2', '', { text: '差在哪裡' })); box.appendChild(S);
          if (G.length) S.appendChild(h('ul', 'a5-list', null, G.map(function (g) { return h('li', '', null, h('span', '', null, h('b', '', { text: g.t }), ' ' + (g.n === null ? '人數少' : g.n + ' 筆')), r.can_drill ? h('a', 'g5-b g5-b2', { href: '#/outcome/gap/' + encodeURIComponent(id + '~' + g.gap), text: '看是哪幾筆', 'aria-label': '看是哪幾筆：' + g.t }) : null); }))); else S.appendChild(h('p', 'g5-m', { text: r.nodata ? '還沒有資料，列不出來。' : r.masked ? '人數太少，不列。' : '沒有缺口。' }));
          var ot = (r.out || []).filter(function (x) { return x.s !== 'missing' && (x.n || x.few); }); if (ot.length) S.appendChild(h('p', 'g5-m', { text: '另外沒算進去：' + ot.map(function (x) { return x.t + (x.n === null ? '（人數少）' : ' ' + x.n + ' 筆'); }).join('、') + '。' }));
          if ((r.parts || []).length || (r.slots || []).length) box.appendChild(h('section', 'a5-sec', null, h('h2', '', { text: '分開看' }), table(['哪一種', '#數字', '#分子 / 分母'], (r.parts || []).concat(r.slots || []).map(function (x) { var g = fmt(x, r.masked_min); return [x.t, g.none ? (g.big === '不顯示' ? '不顯示' : '沒有資料') : g.big, x.masked || x.num === null ? '' : x.num + ' / ' + x.den]; }))));
          if (r.can_drill || r.by) {
            var B = h('section', 'a5-sec', null, h('h2', '', { text: '分場域、分病房' }), h('div', 'g5-chips', { role: 'group', 'aria-label': '怎麼分' }, ['病房', '場域', '職類', '首次'].map(function (k) { return h('button', '', { type: 'button', 'aria-pressed': String(st.by === k), text: k === '首次' ? '第一次或追蹤' : k, click: function () { st.by = st.by === k ? '' : k; draw(); } }); }))); box.appendChild(B);
            if (r.by) B.appendChild((r.cells || []).length ? table([r.by === '首次' ? '第幾次' : r.by, '#數字', '#分子 / 分母', ''], r.cells.map(function (x) { var g = fmt(x, r.masked_min), bar = h('i', 'a5-bar1', { 'aria-hidden': 'true' }); if (!g.none) bar.style.setProperty('--v', Math.max(0, Math.min(100, Number(x.value))) + '%'); return [x.t, g.none ? '不顯示' : g.big, g.none ? '' : x.num + ' / ' + x.den, g.none ? '' : bar]; })) : h('p', 'g5-m', { text: '人數太少，不分格。' })); if (r.by) B.appendChild(h('p', 'g5-m', { text: '看哪一段流程卡住，不拿來比較個人。' }));
          }
          if (r.union) box.appendChild(h('p', 'g5-m', { text: '同一題別的病也有：合起來 ' + (r.union.masked ? '人數少，不顯示' : r.union.num + ' / ' + r.union.den) + '，同一個人只算一次。' }));
          if (r.old && !r.old.same) box.appendChild(h('p', 'g5-m', { text: '舊算法是 ' + (r.old.masked ? '人數少，不顯示' : r.old.num + ' / ' + r.old.den) + '。' + (r.old.why || '') + '。' }));
          box.appendChild(h('details', 'a5-det', null, h('summary', '', { text: '這個數字怎麼算' }), h('dl', 'a5-dl', null, [['分子', C0.num], ['分母', C0.den], ['納入', C0.inc], ['排除', C0.exc], ['同一件事只算一次', C0.key], ['沒填的', C0.miss], ['什麼時候算到期', C0.mature], ['觀察窗', C0.win], ['要一起看', C0.bal], ['目標怎麼來', C0.target], ['算誰的', C0.who], ['算法版本', C0.ver + (C0.signed ? '，已核定' : '，還沒核定')], ['說明', C0.note]].filter(function (x) { return x[1]; }).map(function (x) { return [h('dt', '', { text: x[0] }), h('dd', '', { text: x[1] })]; }))));
          var x = box.querySelector('h1'); if (document.activeElement === document.body || document.activeElement.id === 'app') x.focus({ preventScroll: true });
        });
      }
    }

    /* ---------- 缺口清單 → 那一次照護 ---------- */
    function gap(a) {
      var id = a.split('~')[0], g = a.split('~')[1] || '', pg = 1, box = h('div', ''); body.appendChild(h('p', '', null, h('a', 'g5-l', { href: '#/outcome/m/' + id, text: '回這個指標' }))); body.appendChild(box); draw();
      function draw() {
        load(box, 'v5.drill', pay({ id: id, gap: g, page: pg }), function (r) {
          var names = { gap: '還沒達到', met: '已達到', pending: '還沒到期', missing: '缺資料', lost: '聯絡不上', unknown: '原因不明', other: '原因不同', refused: '病人不談', over: '超過觀察窗才量' };
          put(box, [h('h1', '', { tabindex: '-1', text: r.name }), h('p', 'a5-sub', { text: (names[r.gap] || '這一類') + ' ' + r.total + ' 筆，' + r.period.label.replace(/^(.+)～\1$/, '$1') + (r.other_roles ? '。另有 ' + r.other_roles + ' 筆是別的職類，您看不到內容' : '') })]);
          if (!r.rows.length) { box.appendChild(h('p', '', { text: r.other_roles ? '您的職類沒有這一類。' : '這段時間沒有。' })); return; }
          var L = h('ul', 'a5-list a5-gap', null); r.rows.forEach(function (x) { var more = h('div', 'a5-care', { hidden: true }), b = btn('看那一次', function () { if (more.hidden) { more.hidden = false; b.setAttribute('aria-expanded', 'true'); open(more, x); } else { more.hidden = true; b.setAttribute('aria-expanded', 'false'); } }, true); b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-label', '看那一次：' + who(x) + ' ' + day(x.date)); L.appendChild(h('li', '', null, h('div', '', null, h('b', '', { text: who(x) }), h('span', 'g5-m', { text: [x.place, day(x.date), x.role].filter(Boolean).join('　') }), x.why ? h('span', '', { text: x.why }) : null), b, more)); }); box.appendChild(L);
          if (r.pages > 1) box.appendChild(h('div', 'g5-row a5-pg', null, h('button', 'g5-b g5-b2', { type: 'button', disabled: pg <= 1 || null, text: '上一頁', click: function () { pg--; draw(); } }), h('span', '', { text: '第 ' + r.page + ' 頁，共 ' + r.pages + ' 頁' }), h('button', 'g5-b g5-b2', { type: 'button', disabled: pg >= r.pages || null, text: '下一頁', click: function () { pg++; draw(); } })));
        });
      }
      function open(m, x) {
        if (x.ticket) return care(m, x); C.clear(m); var a1 = h('input', 'g5-in', { type: 'text', autocomplete: 'off', required: true }), a2 = h('input', 'g5-in', { type: 'text', inputmode: 'numeric', maxlength: '4', autocomplete: 'off', required: true }), say = h('p', 'g5-m', { role: 'status' }), b = h('button', 'g5-b', { type: 'submit', text: '打開' });
        m.appendChild(h('form', 'a5-form', { submit: function (e) { e.preventDefault(); b.disabled = true; say.className = 'g5-m'; say.textContent = '核對中…'; C.api('openPatient', { mrn: a1.value, birthYear: a2.value, setting: '' }).then(function (r) { b.disabled = false; if (!alive()) return; if (!r.person) { say.className = 'g5-err'; say.textContent = '查無這位病人，請再看一次病歷號。'; return; } x.ticket = true; care(m, x, say); }, function (e2) { b.disabled = false; say.className = 'g5-err'; say.textContent = e2.message; }); } }, h('p', '', { text: '要看內容，請先用病歷號確認是哪一位。' }), fld('病歷號', a1), fld('出生年（西元）', a2), b, say)); a1.focus();
      }
      function care(m, x) {
        load(m, 'v5.drill', pay({ id: id, ref: x.ref }), function (r) {
          var e = r.enc; put(m, [e ? h('p', '', { text: [when(e.ts), e.setting, e.ward, e.role, e.result].filter(Boolean).join('　') }) : h('p', 'g5-m', { text: r.enc_note }), r.why ? h('p', '', null, h('b', '', { text: '為什麼算在這裡：' }), r.why) : null, r.flag ? h('p', 'g5-warn', { text: '安全旗標：' + r.flag.flag + (r.hidden ? '。另有 ' + r.hidden + ' 筆敏感內容不顯示' : '') }) : null]);
          var S = function (t, L) { if (L.length) put(m, [h('h3', '', { text: t }), h('ul', 'a5-rec', null, L.map(function (y) { return h('li', '', { text: y }); }))]); };
          S('談過的題', (r.learning || []).map(function (y) { return y.name + '：' + (y.result || '沒有記結果') + (y.proof ? '，' + y.proof.replace('（舊紀錄）', '，舊紀錄') : ''); })); S('記下的資料', (r.elements || []).map(function (y) { return y.name + '：' + y.value; })); S('待辦', (r.tasks || []).map(function (y) { return y.type + '給' + (y.to || '（沒有寫）') + '：' + (y.why || '沒寫原因') + '，' + y.state + (y.due ? '，' + day(y.due) + ' 前' : ''); }));
          if (!(r.learning || []).length && !(r.elements || []).length && !(r.tasks || []).length) (r.src || []).forEach(function (y) { var v = [y['值'], y.tb_result, y['狀態'], y['原因碼'], y['進度']].filter(Boolean).join('　'); if (v) m.appendChild(h('p', '', { text: v })); });
          m.appendChild(h('p', '', null, h('a', 'g5-l', { href: '#/p/' + r.person_id, text: '打開這位病人' })));
        });
      }
    }
    function who(x) { return (x.title || '沒有稱謂') + (x.tail ? '（末碼 ' + x.tail + '）' : ''); }

    /* ---------- 有沒有添麻煩 ---------- */
    function burden() {
      title('有沒有給同仁添麻煩', '只看分場域、分職類，不看個人。沒有資料不當成變好。'); var by = '場域', box = h('div', ''); put(body, [perPick(redo, fld('怎麼分', sel(['場域', '職類', '首次', '疾病數', '模式', '病房', '介面'].map(function (x) { return [x, { '首次': '第一次或追蹤', '疾病數': '幾種病', '模式': '快速或完整', '介面': '新舊畫面' }[x] || x]; }), by, function (v) { by = v; draw(); }))), box]); draw();
      function sec1(x) { return !x || x.sec === null ? '資料少' : Math.floor(x.sec / 60) ? Math.floor(x.sec / 60) + ' 分 ' + x.sec % 60 + ' 秒' : x.sec + ' 秒'; } function rate(x) { return !x ? '' : x.masked ? '資料少' : !x.den ? '沒有資料' : n1(x.value) + '%（' + x.num + ' / ' + x.den + '）'; }
      function draw() {
        load(box, 'v5.metric', pay({ id: 'BURDEN', by: by }), function (r) {
          var a = r.all, row = function (t, x) { return x.masked ? { c: [t], wide: x.why } : { c: [t, String(x.n), sec1(x.hands), sec1(x.wait), rate(x.after), rate(x.reask), rate(x.resent)] }; };
          if (a.masked && !r.rows.length) box.appendChild(h('p', '', { text: '這段時間還沒有足夠的紀錄。' })); else { box.appendChild(table(['', '#次數', '#動手時間', '#等系統', '#離開後才補', '#重複問', '#送出後再改'], [row('全部', a)].concat(r.rows.map(function (x) { return row(x.t, x); })))); if (by === '模式' && r.rows.some(function (x) { return x.t === '分不出來'; })) box.appendChild(h('p', 'g5-m', { text: '「分不出來」是改版以前的紀錄，當時沒有分快速或完整。這裡另外列，不算進其他兩類。' })); if (!a.masked && a.no_time) box.appendChild(h('p', 'g5-m', { text: '有 ' + a.no_time + ' 次沒有計到時間，沒算進去。' })); }
          box.appendChild(h('h2', 'a5-h2', { text: '快了，有沒有漏掉' })); box.appendChild(h('ul', 'a5-list', null, [[r.must, '出院前必會都會了'], [r.lang, '用聽得懂的話教'], [r.missed, '過期還沒人接']].filter(function (x) { return x[0]; }).map(function (x) { var f = fmt(Object.assign({ kind: '率' }, x[0]), r.masked_min); return h('li', '', null, h('span', '', null, h('b', '', { text: x[0].name || x[1] }), ' ' + f.big + (f.sub && !f.none ? '（' + f.sub + '）' : ''))); })));
        });
      }
    }

    /* ---------- 每週看什麼 ---------- */
    function week() {
      title('每週看什麼'); var box = h('div', ''); body.appendChild(box); draw();
      function draw() {
        load(box, 'v5.watch', prac ? { practice: true } : {}, function (r) {
          put(box, [h('p', 'a5-sub', { text: day(r.week.from) + ' 到 ' + day(r.week.to) + (r.unchecked ? '，有 ' + r.unchecked + ' 項還沒查' : '') })]);
          if (r.stop.length) box.appendChild(h('div', 'g5-warn a5-stop', { role: 'alert' }, h('b', '', { text: '今天就要處理' }), h('ul', '', null, r.stop.map(function (x) { return h('li', '', { text: x }); }))));
          box.appendChild(table(['看什麼', '現在', '', '過關', '超過就', '誰看'], r.rows.slice().sort(function (a, b) { var o = { '超過': 0, '未查': 1 }, k = function (y) { return o[y.state] === undefined ? 2 : o[y.state]; }; return k(a) - k(b); }).map(function (x) { return { cls: x.state === '超過' ? 'a5-hot' : '', c: [x.what, tag(x.state), h('span', '', { text: x.text }), x.line, x.over, x.who] }; })));
          var S = h('section', 'a5-sec', null, h('h2', '', { text: '記下這週查了什麼' })); box.appendChild(S); S.appendChild(h('div', 'a5-two', null, spot('急症抽查', '抽幾張印過的單子，對徵兆有沒有少、級別對不對', '看了幾張', '幾張有問題'), spot('同仁回饋', '問幾位同仁：這週加班或挫折有沒有變多', '問了幾位', '幾位說變差')));
          var K = r.weekly || {}; box.appendChild(h('section', 'a5-sec', null, h('h2', '', { text: '這週還掛著的' }), h('dl', 'a5-facts a5-hang', null, [['過期的待辦', K.overdue, 'gap/N-LATE', ' 件'], ['過期又沒有人接', K.untaken, 'gap/N-LATE', ' 件'], ['聯絡不上的病人', K.lost, 'gap/N-LOST', ' 位'], ['寫到一半沒送完', K.unsent, 'health', ' 件'], ['手上還是舊單', (r.sheets || []).length, 'source', ' 位']].map(function (x) { return h('div', '', null, h('dt', '', { text: x[0] }), h('dd', '', null, x[1] ? h('a', '', { href: '#/outcome/' + x[2], text: x[1] + x[3], 'aria-label': x[0] + ' ' + x[1] + x[3] + '，去看' }) : '0' + x[3])); }))));
          if ((r.reviews || []).length) box.appendChild(h('details', 'a5-det', null, h('summary', '', { text: '最近的複核紀錄' }), h('ul', 'a5-rec', null, r.reviews.map(function (x) { return h('li', '', { text: [day(x.ts), x.kind, x.key, x.result, x.why, x.by].filter(Boolean).join('　') }); }))));
        });
      }
      function spot(kind, how, a, b) {
        var n = h('input', 'g5-in', { type: 'number', min: '1', max: '1000', inputmode: 'numeric' }), k = h('input', 'g5-in', { type: 'number', min: '0', max: '1000', inputmode: 'numeric' }), y = h('input', 'g5-in', { type: 'text', maxlength: '120' }), say = h('p', 'g5-m', { role: 'status' }), s = h('button', 'g5-b g5-b2', { type: 'submit', text: '記下' });
        return h('form', 'a5-form', { submit: function (e) { e.preventDefault(); if (n.value === '' || k.value === '') { say.className = 'g5-err'; say.textContent = '兩格都要寫。沒有問題就寫 0。'; (n.value === '' ? n : k).focus(); return; } act(s, say, 'v5.review', { kind: kind, n: Number(n.value), bad: Number(k.value), why: y.value }, function () { C.toast('已記下'); draw(); }); } }, h('h3', '', { text: kind }), h('p', 'g5-m', { text: how }), h('div', 'a5-bar', null, fld(a, n), fld(b, k)), fld('有問題的話，是什麼', y), s, say);
      }
    }

    /* ---------- 院方資料 ---------- */
    function data() {
      title('院方資料', '院方每月給一次，貼上就好，不請床邊同仁填。'); var box = h('div', ''); body.appendChild(box); draw();
      function draw() {
        load(box, 'v5.importList', {}, function (r) {
          var LB = label(r.defs, DZ);
          var src = h('input', 'g5-in', { type: 'text', maxlength: '30', placeholder: '例如 病歷資訊' }), bat = h('input', 'g5-in', { type: 'text', maxlength: '40', value: 'M' + today().replace(/-/g, '').slice(2) + '-1' }), ta = h('textarea', 'g5-in a5-ta', { rows: '7', spellcheck: 'false', wrap: 'off' }), out = h('div', '', { 'aria-live': 'polite' }), say = h('p', 'g5-m', { role: 'status' }), cur = [];
          var S = h('section', 'a5-sec a5-first', null, h('h2', '', { text: '貼上這個月的表' })); put(S, [h('div', 'a5-bar', null, fld('資料從哪裡來', src), fld('批號', bat)), h('p', 'g5-m', { text: '同一批重貼不會加倍。更正請換批號。' }), fld('從 Excel 複製，貼在這裡', ta, '一列一項，依序是：指標、期間、分子、分母、單位（沒寫就是全院）、第幾版'), h('div', 'g5-row a5-do', null, btn('先檢查', check), h('button', 'g5-l', { type: 'button', text: '給我一張空表', click: blank })), say, out]); box.appendChild(S);
          try { src.value = localStorage.getItem('ct.v5src') || ''; } catch (e) { src.value = ''; } if (r.rows.length && !src.value) src.value = (r.rows.filter(function (x) { return !x.readonly; })[0] || {}).source || '';
          function blank() { var ym = ymAdd(ymNow(), -1), t = ['指標\t期間\t分子\t分母\t單位\t第幾版\t說明'].concat(r.defs.map(function (d) { return LB[d.id] + '\t' + ym + '\t\t\t全院\t\t'; })).join('\n'), done = function () { say.className = 'g5-m'; say.textContent = '已複製 ' + r.defs.length + ' 項的空表，請貼到 Excel 填。沒有資料的那一列刪掉，不要填 0。'; }; ta.value = t; if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, pick); else pick(); function pick() { ta.focus(); ta.select(); say.textContent = '空表放在上面的框裡，請按 Ctrl＋C 複製。'; } }
          function check() { say.textContent = ''; if (!ta.value.trim()) { say.className = 'g5-err'; say.textContent = '還沒有貼上資料。'; ta.focus(); return; } var P = parse(ta.value, { source: src.value.trim(), batch: bat.value.trim() }); if (P.rows.length > 500) { say.className = 'g5-err'; say.textContent = '一次最多 500 列，請分批貼。'; return; } cur = P.rows; try { localStorage.setItem('ct.v5src', src.value.trim()); } catch (e) { } trial(); }
          /** 先試跑：指標名稱和格式在這裡看，重複、拒收、新舊差由後端照帳本回答（dry:true，不寫入）。連不上就停在這裡，不讓他憑猜的送 */
          function trial() {
            var sp = function (t) { return String(t).replace(/(\d)\/(\d)/g, '$1 / $2'); }, loc = precheck(cur.map(function (x) { var y = Object.assign({}, x); delete y.ver; return y; }), r.defs, [], '', DZ), out0 = loc.map(function (x, i) { return x.act === '拒收' && !x.next ? x : null; }), idx = [], go = []; loc.forEach(function (x, i) { if (!out0[i]) { idx.push(i); go.push(Object.assign({}, x.row, cur[i].ver ? { ver: cur[i].ver } : {})); } });
            var fin = function (Z) { Z.forEach(function (y, k) { var i = idx[k]; out0[i] = Object.assign({}, y, { name: loc[i].name, row: go[k], from: sp(y.from || y.now || ''), to: sp(y.to || y.sent || go[k].num + '/' + go[k].den), why: sp(y.why || ''), batch: /批號/.test(y.why || '') }); }); C.clear(out); show(out0); }; if (!go.length) return fin([]);
            say.className = 'g5-m'; say.textContent = '和已經收的比對中，還沒有送出…'; C.api('v5.import', { rows: go, dry: true }).then(function (z) { if (!alive()) return; say.textContent = ''; fin(z.rows); }, function (e) { if (!alive()) return; C.clear(out); say.className = 'g5-err'; say.textContent = msg(e) + '。貼上的資料還在，請再按一次「先檢查」。'; });
          }
          function show(R) {
            var n = function (k) { return R.filter(function (x) { return x.act === k; }).length; }, go = R.filter(function (x) { return x.act === '新增' || x.act === '修正'; }); C.clear(out);
            put(out, [h('p', 'a5-sum', { text: '新增 ' + n('新增') + '、修正 ' + n('修正') + '、重複 ' + n('重複') + '、拒收 ' + n('拒收') }), rowsT(R.map(function (x, i) { return Object.assign({ fix: x.act === '拒收' && (x.next || x.batch) ? function () { if (x.next) cur[i].ver = String(x.next); if (x.batch) cur[i].batch = cur[i].batch + '-更正'; trial(); } : null }, x); }))]);
            var b = btn(go.length ? '送出 ' + go.length + ' 列' : '沒有要送的', function () { act(b, sy, 'v5.import', { rows: go.map(function (x) { return x.row; }) }, function (z) { C.toast('收了 ' + (z.added + z.fixed) + ' 列'); C.clear(out); put(out, [h('p', 'a5-sum', { text: '已送出：新增 ' + z.added + '、修正 ' + z.fixed + '、重複 ' + z.same + '、拒收 ' + z.refused }), rowsT(z.rows.map(function (y) { var g = go[y.i]; return Object.assign({ name: g.name, row: g.row }, y, { to: y.to || y.sent || g.to, from: y.from || y.now }); })), h('p', '', null, btn('好，看收到哪裡', draw, true))]); }); }), sy = h('p', 'g5-m', { role: 'status' }); b.disabled = !go.length; put(out, [h('div', 'g5-row a5-do', null, b), n('拒收') ? h('p', 'g5-m', { text: '拒收的不會送。照「為什麼」改好再貼一次，已經收的不會加倍。' }) : null, sy]);
          }
          function rowsT(R) { return table(['指標', '=結果', '=期間', '=單位', '#已經收的', '#這次', '#差', '為什麼'], R.map(function (x) { return { cls: x.act === '拒收' ? 'a5-hot' : '', c: [x.name, tag(x.act), x.row.period, x.row.unit || '全院', x.from || (x.act === '拒收' ? '' : '沒有'), x.to || [x.row.num === '' ? '空白' : x.row.num, x.row.den === '' ? '空白' : x.row.den].join(' / '), x.diff ? sign(x.diff.num) + ' / ' + sign(x.diff.den) : '', [x.why, x.fix ? h('div', '', null, link(x.next ? '當成更正（第 ' + x.next + ' 版）' : '換新批號再看一次', x.fix, (x.next ? '當成更正，第 ' + x.next + ' 版：' : '換新批號：') + x.name)) : null]] }; })); }
          function sign(n) { return n > 0 ? '+' + n : String(n); }
          var got = [], wait = {}; r.defs.forEach(function (d) { var L = r.rows.filter(function (x) { return x.indicator === d.id; }), t = L.filter(function (x) { return x.live; })[0]; if (t) got.push([LB[d.id], d.last || '', h('span', '', null, h('b', '', { text: t.num + ' / ' + t.den }), h('small', 'g5-m', { text: '　' + t.unit + '，第 ' + t.ver + ' 版' + (t.clash ? '，不同來源數字不同，請確認' : '') })), L.length > 1 ? hist(d, L) : '']); else { var k = d.hold ? '先不報：' + d.hold : d.state; (wait[k] = wait[k] || []).push(LB[d.id]); } });
          box.appendChild(h('section', 'a5-sec', null, h('h2', '', { text: '收到哪裡了' }), got.length ? table(['指標', '=最近一個月', '數字', ''], got) : null, Object.keys(wait).map(function (k) { return h('details', 'a5-det a5-grp', null, h('summary', '', { text: k + '（' + wait[k].length + ' 項）' }), h('ul', 'a5-rec', null, wait[k].map(function (x) { return h('li', '', { text: x }); }))); })));
          function hist(d, L) { return h('details', 'a5-det', null, h('summary', '', { text: '全部 ' + L.length + ' 筆', 'aria-label': LB[d.id] + '，全部 ' + L.length + ' 筆' }), h('ul', 'a5-rec', null, L.map(function (x) { return h('li', '', { text: [x.period, x.unit, '第 ' + x.ver + ' 版', x.num + ' / ' + x.den, x.live ? '採用' : '已被取代', x.source, x.by, day(x.ts)].filter(Boolean).join('　') }); }))); }
        });
      }
    }

    /* ---------- 內容來源 ---------- */
    function source(id) { return id ? one(id) : all(); }
    function all() {
      title('內容來源與複核'); var o = sec('手上還是舊單的人', '求助句改過以後，紙本要換掉。'), wn = sec('誰負責哪一類', '負責人不在時，由代理接手。'), l = sec('來源');
      load(o, 'v5.watch', prac ? { practice: true } : {}, function (r) { sheets(o, r.sheets || [], redo); if (r.sheets_vague) o.appendChild(h('p', 'g5-m', { text: '另有 ' + r.sheets_vague + ' 張更早的舊單，看不出是哪一版。下次見面換新的就好。' })); owners(wn, r.owners || []); }).then(function (r) { if (!r && alive()) wn.appendChild(h('p', 'g5-m', { text: '上面那一段讀到以後才看得到。' })); });
      load(l, 'v5.sources', prac ? { practice: true } : {}, function (r) {
        var q = '', only = r.open || r.late ? '要看的' : '全部', F = { '要看的': function (x) { return x.open || x.late; }, '全部': function () { return true; } }, inp = h('input', 'g5-in', { type: 'search', placeholder: '找來源，例如 NICE、GOLD', 'aria-label': '找來源', input: function () { q = inp.value.trim().toLowerCase(); draw(); } }), box = h('div', ''), ch = h('div', 'g5-chips', { role: 'group', 'aria-label': '看哪些' }, Object.keys(F).map(function (k) { return h('button', '', { type: 'button', 'aria-pressed': String(k === only), text: k + ' ' + r.rows.filter(F[k]).length, click: function (e) { only = k; [].forEach.call(ch.children, function (x) { x.setAttribute('aria-pressed', String(x === e.currentTarget)); }); draw(); } }); }));
        put(l, [h('p', '', { text: r.open ? '有 ' + r.open + ' 份改版或撤回，內容還沒重看。' : '目前沒有等著重看的來源。' }), h('div', 'a5-bar', null, inp, ch), box]); draw();
        function draw() { var L = r.rows.filter(function (x) { return F[only](x) && (!q || [x.name, x.id, x.org].join(' ').toLowerCase().indexOf(q) >= 0); }); C.clear(box); put(box, [L.length ? table(['來源', '=現在', '版本', '#上次查', '#下次查', '#引用'], L.slice(0, 20).map(function (x) { return { cls: x.open ? 'a5-hot' : '', c: [h('a', 'a5-a', { href: '#/outcome/source/' + encodeURIComponent(x.id), text: x.name || x.id }), x.open ? tag2('等重看：' + x.result, 'bad') : x.late ? tag2('該查了', 'wait') : x.result || x.state || '沒查過', x.ver || '', day(x.checked) || '沒查過', day(x.next) || '沒有訂', x.direct + ' 處'] }; })) : h('p', 'g5-m', { text: '沒有符合的。' }), L.length > 20 ? h('p', 'g5-m', { text: '共 ' + L.length + ' 份，先列 20 份，請用上面的框找。' }) : null]); }
      });
    }
    function tag2(t, k) { return h('span', 'a5-tag a5-' + k, { text: t }); }
    function sheets(box, L, after) {
      if (!L.length) { box.appendChild(h('p', '', { text: '目前沒有。' })); return; }
      box.appendChild(h('ul', 'a5-list a5-gap', null, L.map(function (x) {
        var y = h('input', 'g5-in', { type: 'text', maxlength: '120', placeholder: '例如 電話跟女兒說了，明天回診換', 'aria-label': '怎麼聯絡的：' + who(x) }), say = h('p', 'g5-m', { role: 'status' }), b1 = btn('已聯絡', function () { if (!y.value.trim()) { say.className = 'g5-err'; say.textContent = '請寫怎麼聯絡的。'; y.focus(); return; } act(b1, say, 'v5.review', { kind: '舊單聯絡', key: x.handout, result: '已聯絡', why: y.value }, function () { C.toast('已記下'); after(); }); }), b2 = btn('請主責聯絡', function () { act(b2, say, 'v5.review', { kind: '舊單聯絡', key: x.handout, result: '請主責聯絡' }, function () { say.className = 'g5-m'; say.textContent = '已交給' + (x.role_name || '主責') + '，明天前聯絡。'; b2.disabled = true; }); }, true);
        return h('li', '', null, h('div', '', null, h('b', '', { text: who(x) + (x.to ? '，給' + x.to + '的那張' : '') }), h('span', 'g5-m', { text: [x.place, day(x.printed) + ' 印', x.role_name].filter(Boolean).join('　') }), x.why ? h('span', '', { text: x.why }) : null), x.told ? h('span', '', { text: '已聯絡' }) : h('div', 'a5-care', null, h('div', 'a5-bar', null, y, b1, b2), say));
      })));
    }
    function owners(box, L) {
      C.clear(box); box.appendChild(table(['內容', '負責人', '代理', '現在找誰'].concat(L3 ? [''] : []), L.map(function (x) {
        var c = [x.cat, x.owner || (x.deputy ? '沒有指定' : ''), x.deputy || (x.owner ? '沒有指定' : ''), x.now === '空缺' ? tag2(x.state || '空缺', 'wait') : x.state ? h('span', '', null, h('b', '', { text: x.now }), h('small', 'g5-m', { text: '　' + x.state })) : x.now]; if (L3) { var d = h('details', 'a5-det', null, h('summary', '', { text: '指定', 'aria-label': '指定 ' + x.cat + ' 的負責人' })); d.addEventListener('toggle', function () { if (d.open && d.children.length < 2) { var a = h('input', 'g5-in', { type: 'email', autocomplete: 'off' }), b = h('input', 'g5-in', { type: 'email', autocomplete: 'off' }), say = h('p', 'g5-m', { role: 'status' }), s = btn('存', function () { act(s, say, 'v5.review', { kind: '負責人', result: '指定', key: x.cat, owner: a.value.trim(), deputy: b.value.trim() }, function () { C.toast('已指定'); redo(); }); }); put(d, h('div', 'a5-form', null, fld('負責人電郵', a), fld('代理人電郵', b), s, say)); } }); c.push(d); } return c;
      })));
    }
    function one(id) {
      body.appendChild(h('p', '', null, h('a', 'g5-l', { href: '#/outcome/source', text: '回全部來源' }))); var box = h('div', ''); body.appendChild(box); draw();
      function draw() {
        load(box, 'v5.sources', Object.assign({ source_id: id }, prac ? { practice: true } : {}), function (r) {
          put(box, [h('h1', '', { tabindex: '-1', text: r.name || id }), h('p', 'a5-sub', { text: [r.ver, r.watch && r.watch.d ? '上次查 ' + day(r.watch.d) + (r.watch.res ? '：' + r.watch.res : '') : '還沒有查過新版', r.watch && r.watch.note].filter(Boolean).join('　') })]); if (r.mark) box.appendChild(h('p', 'g5-warn', { text: '這份來源改版或撤回了。下面 ' + r.total + ' 處內容等重看。請今天就看，並聯絡手上還有舊單的人。' }));
          if (L3) box.appendChild(check(r)); var S = h('section', 'a5-sec', null, h('h2', '', { text: '用到它的內容，共 ' + r.total + ' 處' })); box.appendChild(S);
          r.groups.forEach(function (g) { S.appendChild(h('details', 'a5-det', null, h('summary', '', { text: (TABLE[g.t] || g.t.replace('Dict_', '')) + ' ' + g.n }), h('ul', 'a5-rec', null, r.rows.filter(function (x) { return x.t === g.t; }).map(function (x) { return h('li', '', null, h('span', '', { text: x.name || x.k }), h('small', 'g5-m', { text: '　' + x.k + '，' + x.via }), r.mark ? again(x) : null); })))); }); if (!r.total) S.appendChild(h('p', 'g5-m', { text: '沒有內容引用它。' }));
          var T = h('section', 'a5-sec', null, h('h2', '', { text: '拿著受影響單子的人' })); box.appendChild(T); if (r.mark) sheets(T, r.sheets, draw); else T.appendChild(h('p', 'g5-m', { text: r.sheets.length ? '現在有 ' + r.sheets.length + ' 位的單子用到它。改版時會在這裡列出來。' : '目前沒有。' }));
        });
      }
      function check(r) {
        var res = sel([['', '請選'], ['沒變', '沒變'], ['改版', '出新版了'], ['撤回', '撤回了'], ['打不開', '打不開']].concat(r.mark ? [['複核完成', '受影響的內容都重看完了']] : []), '', function (v) { ver.parentNode.hidden = v !== '改版'; note.textContent = { '改版': '會把 ' + r.total + ' 處內容標成等重看，並列出手上有舊單的人。', '撤回': '這份來源會停用，' + r.total + ' 處內容標成等重看。', '打不開': '維持原版，不當成查過。' }[v] || ''; }), ver = h('input', 'g5-in', { type: 'text', maxlength: '60' }), why = h('input', 'g5-in', { type: 'text', maxlength: '120' }), next = h('input', 'g5-in', { type: 'date', min: today() }), say = h('p', 'g5-m', { role: 'status' }), note = h('p', 'g5-m'), s = h('button', 'g5-b', { type: 'submit', text: '記下' }), f = h('form', 'a5-form', { submit: function (e) { e.preventDefault(); if (!res.value) { say.className = 'g5-err'; say.textContent = '請先選查到什麼。'; res.focus(); return; } act(s, say, 'v5.review', { kind: '來源', key: id, result: res.value, ver: ver.value, why: why.value, next: next.value }, function (z) { C.toast('已記下' + (z.impact !== undefined && res.value !== '沒變' && res.value !== '打不開' ? '，影響 ' + z.impact + ' 處、' + z.sheets + ' 張單子' : '')); draw(); }); } }, h('div', 'a5-bar', null, fld('查到什麼', res), fld('新版是哪一版', ver), fld('改了什麼', why), fld('下次查', next)), note, s, say); ver.parentNode.hidden = true; return h('section', 'a5-sec', null, h('h2', '', { text: '我今天查過了' }), f);
      }
      function again(x) { var say = h('small', 'g5-m', { role: 'status' }), k = x.t + ':' + x.k, mk = function (t, need) { var b = link(t, function () { var y = ''; if (need) { if (!inp.value.trim()) { inp.hidden = false; say.textContent = '請寫理由再按一次。'; inp.focus(); return; } y = inp.value; } act(b, say, 'v5.review', { kind: '內容', key: k, result: t, why: y }, function () { say.textContent = '已記：' + t; }); }, t + '：' + (x.name || x.k)); return b; }, inp = h('input', 'g5-in', { type: 'text', maxlength: '120', hidden: true, 'aria-label': '理由：' + (x.name || x.k) }); return h('div', 'g5-row a5-again', null, mk('照原文'), mk('要改', 1), mk('停用', 1), inp, say); }
    }

    /* ---------- 電話表 ---------- */
    function phone() {
      title('電話表', '單子上印的就是這裡的號碼。沒有撥測過的不會印。'); var box = h('div', ''); body.appendChild(box); var wards = []; C.api('v5.pkg', {}).then(function (r) { wards = (r.all_wards || []).map(function (x) { return x.name || x.code; }); var d = box.querySelector('datalist'); if (d) wards.forEach(function (x) { d.appendChild(h('option', '', { value: x })); }); }, function () { }); draw();
      function draw() {
        load(box, 'v5.phones', { act: 'list' }, function (r) {
          var n = r.now || {}; put(box, [h('datalist', '', { id: 'a5-units' }, ['全院'].concat(wards).map(function (x) { return h('option', '', { value: x }); })), h('div', 'a5-hero', null, h('p', 'g5-m', { text: '現在印出來的電話那一行' }), h('p', 'a5-line', { text: n.line || '' }), n.why ? h('p', 'g5-m', { text: n.why }) : null)]); (r.alerts || []).forEach(function (x) { box.appendChild(h('p', 'g5-warn', { text: x.why })); });
          var L = h('ul', 'a5-list a5-gap', null, r.rows.map(function (x) { return row(x); })), add = btn('加一支電話', function () { var li = row({ '單位': '全院', '星期': '平日', '開始': '08:00', '結束': '17:00', '狀態': '啟用' }, true); L.appendChild(li); li.querySelector('input').focus(); }, true); put(box, [r.rows.length ? L : h('div', 'a5-do', null, L), h('div', 'a5-do', null, add)]);
        });
      }
      function save(b, say, x) { return act(b, say, 'v5.phones', { act: 'save', rows: [x] }, function () { C.toast('已存'); draw(); }); }
      function row(x, edit) {
        var off = x['狀態'] === '停用', say = h('p', 'g5-m', { role: 'status' }), form = h('div', 'a5-care', { hidden: !edit }), name = [x['單位'], x['號碼']].filter(Boolean).join(' '), t1 = btn('剛撥過，接得通', function () { save(t1, say, { id: x.id, '上次撥測日': today(), '撥測結果': '接得通', '撥測人': me.name || '' }); }, true), t2 = link('打不通', function () { save(t2, say, { id: x.id, '上次撥測日': today(), '撥測結果': '打不通', '撥測人': me.name || '' }); }, '打不通：' + name), ed = link('改', function () { form.hidden = !form.hidden; ed.setAttribute('aria-expanded', String(!form.hidden)); }, '改：' + name), I = {};
        ed.setAttribute('aria-expanded', String(!!edit)); t1.setAttribute('aria-label', '剛撥過，接得通：' + name); [['單位', 'text'], ['星期', 'text'], ['開始', 'time'], ['結束', 'time'], ['號碼', 'tel'], ['接聽職類', 'text'], ['備註', 'text']].forEach(function (k) { I[k[0]] = h('input', 'g5-in', { type: k[1], value: x[k[0]] || '', list: k[0] === '單位' ? 'a5-units' : null, maxlength: '60' }); });
        var st = sel([['啟用', '在用'], ['停用', '停用']], x['狀態'] || '啟用'), s = btn('存', function () { var o = { '狀態': st.value }; if (x.id) o.id = x.id; Object.keys(I).forEach(function (k) { o[k] = I[k].value.trim(); }); save(s, sy, o); }), sy = h('p', 'g5-m', { role: 'status' }); put(form, [h('div', 'a5-bar a5-bart', null, fld('單位', I['單位']), fld('星期', I['星期'], '每天、平日、假日，或 一到五'), fld('從', I['開始']), fld('到', I['結束'], '跨半夜就寫 17:00 到 08:00'), fld('號碼', I['號碼'], '換號碼要重新撥測'), fld('誰接', I['接聽職類']), fld('備註', I['備註']), fld('狀態', st)), s, sy]);
        return h('li', off ? 'a5-off' : '', null, h('div', '', null, h('b', 'a5-no', { text: x['號碼'] || '（還沒有號碼）' }), h('span', '', { text: [x['單位'], x['星期'], (x['開始'] || '') + ' 到 ' + (x['結束'] || ''), x['接聽職類']].filter(Boolean).join('　') }), h('span', 'g5-m', null, off ? '停用' : x.light ? tag2(x.why, x.light === '紅' ? 'bad' : 'wait') : x['上次撥測日'] ? day(x['上次撥測日']) + ' 撥測，' + (x['撥測結果'] || '') : '')), h('div', 'g5-row', null, x.id && !off ? [t1, t2] : null, x.id ? ed : null), form, say);
      }
    }

    /* ---------- 開關 ---------- */
    function pkg() {
      title('開關', '出問題時關掉那一包，照護照常；已經存的資料都還在。'); var box = h('div', ''); body.appendChild(box); draw();
      function draw(note) {
        load(box, 'v5.pkg', {}, function (r) {
          if (note) box.appendChild(h('p', 'g5-warn', { role: 'status', text: note }));
          box.appendChild(h('ul', 'a5-list a5-gap', null, h('li', '', null, h('div', '', null, h('b', '', { text: '安全' }), h('span', 'g5-m', { text: r.safe.note })), h('span', 'a5-always', { text: '一直開著' })), r.pkgs.map(function (x) {
            var say = h('p', 'g5-m', { role: 'status' }), nm = function (k) { return (r.pkgs.filter(function (y) { return y.k === k; })[0] || {}).name || k; }, more = h('div', 'a5-care', { hidden: true }), why = h('input', 'g5-in', { type: 'text', maxlength: '80' }), send = function (b, v) { act(b, say, 'v5.pkg', { k: x.k, value: v, why: why.value }, function (z) { C.toast('「' + x.name + '」已' + (v === 'ON' ? '打開' : '關掉')); draw((z.warn || []).join('；')); }); }, b = btn(x.on ? '關掉' : '打開', function () { if (!x.on) return send(b, 'ON'); more.hidden = !more.hidden; b.setAttribute('aria-expanded', String(!more.hidden)); if (!more.hidden) why.focus(); }, x.on), ok = btn('確定關掉', function () { if (!why.value.trim()) { say.className = 'g5-err'; say.textContent = '請寫一句原因。'; why.focus(); return; } send(ok, 'OFF'); }); b.setAttribute('aria-label', (x.on ? '關掉' : '打開') + '：' + x.name); put(more, h('div', 'a5-bar', null, fld('為什麼要關', why), ok));
            return h('li', '', null, h('div', '', null, h('b', '', { text: x.name }), h('span', x.on ? 'g5-m' : 'g5-err', { text: x.on ? '開著' : '關著' }), x.need.length ? h('span', 'g5-m', { text: '要先有：' + x.need.map(nm).join('、') }) : null), b, more, say);
          })));
          var S = h('section', 'a5-sec', null, h('h2', '', { text: '哪些病房用新畫面' }), h('p', 'a5-sub', { text: r.wards.length ? '只有勾的病房用，其他病房照舊。' : '現在全部病房都用。勾了就只開勾的那幾個。' })), say = h('p', 'g5-m', { role: 'status' }), C1 = r.all_wards.map(function (x) { var c = h('input', '', { type: 'checkbox', value: x.code }); c.checked = r.wards.indexOf(x.code) >= 0; return c; }); box.appendChild(S);
          if (!C1.length) S.appendChild(h('p', '', { text: '病房清單還是空的。' })); else { var b = btn('存', function () { act(b, say, 'v5.pkg', { wards: C1.filter(function (c) { return c.checked; }).map(function (c) { return c.value; }) }, function () { C.toast('已存'); draw(); }); }); put(S, [h('div', 'a5-wards', { role: 'group', 'aria-label': '病房' }, C1.map(function (c, i) { return h('label', 'a5-ck', null, c, r.all_wards[i].name || r.all_wards[i].code); })), b, say]); }
          if (r.log.length) box.appendChild(h('details', 'a5-det', null, h('summary', '', { text: '誰改過' }), h('ul', 'a5-rec', null, r.log.map(function (x) { return h('li', '', { text: [when(x.ts), x.by, String(x.t).replace(/^(\w+)=(ON|OFF)/, function (_, k, v) { return k === 'wards' ? '病房' : (r.pkgs.filter(function (y) { return y.k === k; })[0] || {}).name + (v === 'ON' ? ' 打開' : ' 關掉'); }).replace(/^wards=/, '病房：')].filter(Boolean).join('　') }); }))));
        });
      }
    }

    /* ---------- 系統狀況 ---------- */
    function health() {
      title('系統狀況'); var box = h('div', ''); body.appendChild(box);
      load(box, 'v5.health', {}, function (r) {
        var red = r.rows.filter(function (x) { return x.red; }), y = r.rows.filter(function (x) { return !x.red; }); box.appendChild(h('p', 'a5-light a5-l-' + (red.length ? 'bad' : y.length ? 'wait' : 'ok'), { text: red.length ? '有 ' + red.length + ' 件要先修' : y.length ? '可以用，有 ' + y.length + ' 件要注意' : '都正常' }));
        if (red.length) box.appendChild(h('section', 'a5-sec', null, h('h2', '', { text: '先修' }), h('ul', 'a5-rec', null, red.map(function (x) { return h('li', '', null, plain(x.t), isSrc(x.t) ? [' ', h('a', 'g5-l', { href: '#/outcome/source', text: '看是哪幾份' })] : null); })))); if (y.length) box.appendChild(h('section', 'a5-sec', null, h('h2', '', { text: '要注意' }), h('ul', 'a5-rec', null, y.map(function (x) { return h('li', '', { text: plain(x.t) }); })))); put(box, [h('p', 'g5-m', { text: '版本 ' + r.ver + '，' + when(r.at) + ' 查的' }), L3 ? h('p', '', null, h('a', 'g5-l', { href: '#/admin', text: '系統設定與名單' })) : null]);
      });
    }
    var P = { '': main, burden: burden, week: week, data: data, source: source, phone: phone, pkg: pkg, health: health, m: metric, gap: gap }, go = function () { (P[tab] && (tab in UP || tabs.some(function (t) { return t[0] === tab; })) ? P[tab] : main)(arg); }; go();
  }
  window.V5Admin = { mount: mount, _: { three: three, label: label, parse: parse, precheck: precheck, fmt: fmt, month: month } };
})();
