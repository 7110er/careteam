/* CareTeam 前端（原生 JS；不拼接 HTML，所有文字以 textContent 輸出） */
var CLIENT_VERSION_ = '2.1.0'; // v1.37.2：版本隨網頁程式碼發佈（不再依 config.js 的 clientVersion，部署時不必改 config.js）；須與後端 APP_VERSION 主次版號一致（測試 b104）
(function () {
  'use strict';
  var CFG = window.CARETEAM_CONFIG || {};
  var S = { session: '', me: null, info: null, b: null, draft: null, handout: null, dash: null };

  /* ---------- DOM 工具 ---------- */
  function h(tag, attrs) {
    var el = document.createElementNS(/^(svg|path|rect|line|circle|text|g|polyline|title)$/.test(tag) ? 'http://www.w3.org/2000/svg' : 'http://www.w3.org/1999/xhtml', tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'text') el.textContent = v;
      else if (k === 'on') Object.keys(v).forEach(function (e) { el.addEventListener(e, v[e]); });
      else if (k === 'cls') el.setAttribute('class', v);
      else if (k === 'style') Object.keys(v).forEach(function (p) { el.style[p] = v[p]; });
      else el.setAttribute(k, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function add(el, c) { if (c === null || c === undefined || c === false) return; if (Array.isArray(c)) c.forEach(function (x) { add(el, x); }); else el.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c); }
  function $(id) { return document.getElementById(id); }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }
  /* v1.35.7 A73-03：路由憑證。非同步回應寫入畫面或全域狀態前，須確認仍在同一次路由 */
  function routeToken() { return S.rseq || 0; }
  function routeAlive(t) { return t === (S.rseq || 0); }
  function curView() { var m = $('app'); return (m && m.querySelector('.route-view')) || m; }
  function toast(msg) { var t = h('div', { cls: 'toast', role: 'status', text: msg }); document.body.appendChild(t); setTimeout(function () { t.remove(); }, 3500); }
  function uid() { return 'k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }
  function seg(options, value, onPick, cls, label) {
    var w = h('div', { cls: 'seg ' + (cls || ''), role: 'group', 'aria-label': label || '' });
    options.forEach(function (o) {
      var v = typeof o === 'string' ? o : o.v, t = typeof o === 'string' ? o : o.t;
      w.appendChild(h('button', { type: 'button', 'data-v': v, 'aria-pressed': String(value === v || (Array.isArray(value) && value.indexOf(v) >= 0)), text: t, on: { click: function () { onPick(v); } } }));
    });
    return w;
  }
  function ladder(L, target, teach) {
    var bars = h('span', { cls: 'ladder', 'aria-hidden': 'true' });
    // V13：層級以文字標示，不只靠顏色
    var w = h('span', { cls: 'ladder-wrap' }, bars, h('span', { cls: 'ladder-t', text: '現在「' + (LV[L] || L) + '」' + (target ? '，目標「' + (LV[target] || target) + '」' : '') }));
    for (var i = 0; i < 4; i++) {
      var c = i <= L && i > 0 ? 'on' : ''; if (i === 0 && L >= 0) c = 'on';
      if (teach && i === teach) c = 'teach';
      if (target && i === target) c += ' target';
      bars.appendChild(h('i', { cls: c }));
    }
    return w;
  }
  var LV = ['未知', '知道', '會做', '持續做到'];

  /* ---------- API ---------- */
  var busy = false;
  /** v1.36.1 A73-16：全站讀取提示。300 ms 後仍在等才顯示，避免閃爍；超過 15 秒改說明可先離開 */
  var BUSY = { n: 0, t0: 0, timer: null };
  function busyTick(d) {
    BUSY.n = Math.max(0, BUSY.n + d);
    var el = $('busy');
    if (!el) { el = h('div', { id: 'busy', cls: 'busy', role: 'status', 'aria-live': 'polite', hidden: true }); document.body.appendChild(el); }
    if (BUSY.n && !BUSY.timer) { BUSY.t0 = Date.now(); BUSY.timer = setInterval(function () { var s = (Date.now() - BUSY.t0) / 1000; if (s >= 0.3) { el.hidden = false; el.textContent = s >= 15 ? '仍在計算，可以先離開這一頁，完成後再回來看' : '讀取中…'; } }, 300); }
    if (!BUSY.n) { clearInterval(BUSY.timer); BUSY.timer = null; el.hidden = true; el.textContent = ''; }
  }
  function api(action, payload, opt) {
    opt = opt || {};
    var body = { action: action, payload: payload || {}, session: S.session, clientVersion: CLIENT_VERSION_ };
    if (opt.idemKey) body.idemKey = opt.idemKey;
    busyTick(1);
    var ac = opt.timeout && window.AbortController ? new AbortController() : null, to = ac ? setTimeout(function () { ac.abort(); }, opt.timeout) : 0;
    return fetch(CFG.apiUrl, { method: 'POST', signal: ac ? ac.signal : undefined, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), redirect: 'follow' })
      .then(function (r) { busyTick(-1); $('offline').hidden = true; return r.json(); }, function (e) { busyTick(-1); throw e; }).then(function (r) { clearTimeout(to); return r; }, function (e) { clearTimeout(to); throw e; })
      .catch(function () { $('offline').hidden = false; throw { code: 'NETWORK', message: '網路連線失敗，資料仍在這個分頁，請按重送' }; })
      .then(function (r) {
        if (r.ok) return r.data;
        var e = r.error || { code: 'SERVER_ERROR', message: '未知錯誤' };
        if (e.code === 'BUSY' && (opt.retry || 0) < 3) return new Promise(function (res) { setTimeout(res, 1200); }).then(function () { return api(action, payload, Object.assign({}, opt, { retry: (opt.retry || 0) + 1 })); });
        if (e.code === 'UNAUTHENTICATED' && action !== 'login') { S.session = ''; sessKeep(''); if (action === 'whoami') throw e; dropAllDrafts(); S.draft = null; if (window.CTV3) CTV3.reset(); showLogin(e.message); }
        if (e.code === 'VERSION_MISMATCH') { clear($('app')).appendChild(h('div', { cls: 'alert high', text: e.message })); }
        if (e.code === 'READONLY') { if (S.me) S.me.readonly = e.message; roBanner(); }
        throw e;
      });
  }
  function fail(e, where) { var m = (e && e.message) || String(e); toast(m); if (where) { clear(where).appendChild(h('p', { cls: 'err', role: 'alert', text: m })); } }

  /* ---------- 登入 ---------- */
  function showLogin(msg) {
    var app = clear($('app'));
    $('nav').hidden = true; $('who').hidden = true;
    document.body.classList.remove('v3p'); document.body.classList.add('atlogin'); try { document.body.classList.toggle('v3night', !!window.localStorage.getItem('ct.night')); } catch (e) { }
    var bead = function (t, c, x) { return h('span', { cls: 'lg-n ' + c + ' lg-x' + x, text: t }); };
    app.appendChild(h('div', { cls: 'lg-art', 'aria-hidden': 'true' }, h('p', { cls: 'lg-big' }, h('span', { text: '這一棒，' }), h('span', { text: '交給下一位。' })), h('div', { cls: 'lg-score' }, h('div', { cls: 'lg-r' }, h('i', { text: '藥師' }), bead('排', 'a', 1), bead('急', 'b', 2)), h('div', { cls: 'lg-r' }, h('i', { text: '護理師' }), bead('急', 'a', 3), bead('量', 'b', 4)), h('div', { cls: 'lg-r' }, h('i', { text: '個管師' }), bead('量', 'a', 5)))));
    app.appendChild(h('section', { cls: 'lg-in' },
      h('h1', { text: '登入 CareTeam' }),
      h('p', { cls: 'lede', text: '使用醫院授權名單中的 Google 帳號登入。未在名單內請洽您的職類管理員。' }),
      msg ? h('p', { cls: 'err', role: 'alert', text: msg }) : null,
      h('div', { id: 'gsi' }),
      CFG.devTokens ? devLogin() : null,
      S.draft ? h('p', { cls: 'alert mid', text: '未送出的紀錄仍保留在這個分頁，登入後會回到原畫面。' }) : null));
    if (!CFG.devTokens && window.google && google.accounts) initGsi();
    else if (!CFG.devTokens) loadGsi();
  }
  function loadGsi() {
    var s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.onload = initGsi;
    s.onerror = function () { var g = $('gsi'); if (g) g.appendChild(h('p', { cls: 'err', text: '無法載入 Google 登入，請確認網路。' })); };
    document.head.appendChild(s);
  }
  function initGsi() {
    google.accounts.id.initialize({ client_id: CFG.googleClientId, callback: function (r) { doLogin(r.credential); } });
    google.accounts.id.renderButton($('gsi'), { theme: 'outline', size: 'large', text: 'signin_with', locale: 'zh-TW', width: 280 }); // v1.36.2 A73-18：固定寬度，窄畫面不放大
  }
  /** 僅本機驗收伺服器提供 devTokens；正式 config.js 不含此欄 */
  function devLogin() {
    var sel = h('select', { 'aria-label': '測試帳號' }, Object.keys(CFG.devTokens).map(function (e) { return h('option', { value: e, text: e }); }));
    return h('div', { cls: 'panel', style: { marginTop: '16px' } }, h('p', { cls: 'muted', text: '本機驗收模式（正式部署不會出現）' }), sel, h('button', { cls: 'btn', type: 'button', style: { marginTop: '8px' }, text: '以測試帳號登入', on: { click: function () { doLogin(CFG.devTokens[sel.value]); } } }));
  }
  function doLogin(tok) {
    api('login', { idToken: tok }).then(function (d) { S.session = d.session; sessKeep(d.session); return api('whoami'); }).then(function (w) { S.info = w; S.me = w.me; document.body.classList.remove('atlogin'); sweepDrafts(); chrome(); hisAfterLogin(); route(); }).catch(function (e) { sessKeep(''); showLogin(e.message); });
  }
  /** v1.36.2 A73-15：重新整理不登出。憑證只存在本分頁 sessionStorage（關閉分頁即消失），伺服器端逾時與撤銷照舊生效 */
  var SESS_KEY = 'careteam.session';
  function sessKeep(v) { try { if (v) sessionStorage.setItem(SESS_KEY, v); else sessionStorage.removeItem(SESS_KEY); } catch (e) { } }
  function sessResume() {
    var v = ''; try { v = sessionStorage.getItem(SESS_KEY) || ''; } catch (e) { }
    if (!v) return false;
    S.session = v;
    clear($('app')).appendChild(h('p', { cls: 'muted', role: 'status', text: '恢復登入中…' }));
    api('whoami').then(function (w) { S.info = w; S.me = w.me; document.body.classList.remove('atlogin'); sweepDrafts(); chrome(); hisAfterLogin(); route(); }).catch(function (e) { S.session = ''; sessKeep(''); showLogin(e && e.code === 'UNAUTHENTICATED' ? '登入已逾時，請重新登入。' : ''); });
    return true;
  }

  /* ---------- 外框 ---------- */
  function chrome() {
    var me = S.me;
    $('hosp').textContent = S.info.hospital || CFG.hospitalName || '';
    var nav = clear($('nav')); nav.hidden = false;
    document.body.classList.toggle('v2', uiV2()); document.body.classList.toggle('v3', uiV3());
    if (uiV2()) { chromeNavV2(nav); startPoll(); } else {
    var items = [['#/', '今日'], ['#/notes', '本班病歷'], ['#/groups', '群組'], ['#/cal', '行事曆'], ['#/dash', '成效'], ['#/me', '我的']];
    if (S.info.his && S.info.his.enabled) items.splice(1, 0, ['#/his', 'MVAS 帶入']);
    if (me.novice || true) items.push(['#/teach', '教學']);
    if (me.permission !== 'L1') items.push(['#/roster', '名單']);
    if (me.permission === 'L3') items.push(['#/admin', '系統']);
    if (me.sign_scope && me.sign_scope.length) items.push(['#/sign', '簽核確認']);
    // v1.36.1 A73-17：窄畫面（<960 px）只顯示主要 5 項，其餘收進「更多」；寬畫面全部並列
    var PRIMARY = ['#/', '#/notes', '#/groups', '#/cal', '#/dash'];
    items.forEach(function (x) { nav.appendChild(h('a', { href: x[0], cls: PRIMARY.indexOf(x[0]) >= 0 ? 'nav-1' : 'nav-2', on: { click: function () { nav.classList.remove('open'); var mb = $('navmore'); if (mb) mb.setAttribute('aria-expanded', 'false'); } } }, x[1], h('span', { cls: 'badge', 'data-badge': x[0], hidden: true }))); });
    var moreBtn = h('button', { id: 'navmore', cls: 'btn quiet nav-more', type: 'button', 'aria-expanded': 'false', 'aria-controls': 'nav', text: '更多', on: { click: function () { var o = nav.classList.toggle('open'); moreBtn.setAttribute('aria-expanded', String(o)); } } });
    nav.appendChild(moreBtn);
    startPoll();
    }
    var who = clear($('who')); who.hidden = false;
    var roles = me.tester ? S.info.roles.map(function (r) { return r.id; }) : me.roles;
    var sel = h('select', { 'aria-label': '目前職類', on: { change: function () { api('switchRole', { role: sel.value }).then(function (d) { S.session = d.session; sessKeep(d.session); S.me = d.me; /* v1.49.0 CT-B-01：換職類後不得沿用前一職類的病人包 */ S.b = null; S.draft = null; chrome(); route(); }).catch(fail); } } },
      roles.map(function (r) { var nm = (S.info.roles.filter(function (x) { return x.id === r; })[0] || {}).name || r; return h('option', { value: r, selected: r === me.acting_role, text: nm }); }));
    who.appendChild(h('span', { text: me.name }));
    who.appendChild(h('button', { cls: 'btn quiet', type: 'button', id: 'logout', text: '登出', on: { click: function () { dropAllDrafts(); S.session = ''; sessKeep(''); S.me = null; S.b = null; S.draft = null; if (window.CTV3) CTV3.reset(); if (uiV3()) location.hash = '#/'; showLogin('已登出。'); } } }));
    if (roles.length > 1) who.appendChild(sel); else who.appendChild(h('span', { cls: 'chip', text: me.acting_role_name }));
    roBanner();
    var tb = $('testbar');
    tb.hidden = !(me.test_mode || me.mode !== '正式');
    tb.textContent = me.test_mode ? '測試身分：扮演' + me.acting_role_name + '。只能開啟 TEST 開頭的演練病歷號，資料不進任何指標。' : '演練模式：只接受 TEST 開頭的演練病歷號。';
    document.body.classList.remove('large');
  }
  /** 唯讀橫幅（8.6 fail-closed）：稽核鏈不一致或管理者設定時，所有寫入停止，畫面持續標示 */
  function roBanner() {
    var b = $('robanner'); if (!b) { b = h('div', { id: 'robanner', cls: 'robanner', role: 'alert' }); document.querySelector('.top').appendChild(b); }
    var r = S.me && S.me.readonly; b.hidden = !r; document.body.classList.toggle('ro', !!r);
    roLock();
    b.textContent = r ? '系統唯讀中：可以看今日名單、儀表板與我的數字；不能開啟病人、建檔或送出。請通知系統管理者。' : '';
  }
  /** N06：唯讀時真正停用寫入按鈕（disabled＋aria-disabled，鍵盤也無法觸發）；只讀按鈕以 data-read 標記保留 */
  var roObs = null;
  function roLock() {
    var on = !!(S.me && S.me.readonly);
    var apply = function () { if (!document.body.classList.contains('ro')) return; Array.prototype.forEach.call(document.querySelectorAll('#app button.btn:not([data-read]), #bar button.btn:not([data-read])'), function (x) { if (!x.disabled) { x.disabled = true; x.setAttribute('aria-disabled', 'true'); x.title = '系統唯讀中，暫停寫入'; } }); };
    if (on && !roObs && window.MutationObserver) { roObs = new MutationObserver(apply); ['app', 'bar'].forEach(function (id) { if ($(id)) roObs.observe($(id), { childList: true, subtree: true }); }); }
    if (!on && roObs) { roObs.disconnect(); roObs = null; }
    apply();
  }
  function navMark() { var cur = location.hash.split('/').slice(0, 2).join('/') || '#/'; if (uiV2() && ['#/cal', '#/notes', '#/his'].indexOf(cur) >= 0) cur = '#/'; if (uiV2() && ['#/me', '#/teach', '#/roster', '#/admin', '#/sign'].indexOf(cur) >= 0) { var mb = $('navmore'); if (mb) mb.setAttribute('aria-current', 'page'); } else { var mb2 = $('navmore'); if (mb2) mb2.removeAttribute('aria-current'); } Array.prototype.forEach.call($('nav').querySelectorAll('a'), function (a) { if (a.getAttribute('href') === cur || (cur === '#' && a.getAttribute('href') === '#/')) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }); }
  /** 底部操作列；頁面底部留出操作列高度，避免最後的內容被蓋住（窄螢幕操作列可能多行） */
  function setBar(node) {
    var b = clear($('bar')); if (node) b.appendChild(h('div', { cls: 'actionbar noprint' }, h('div', { cls: 'in' }, node)));
    var pad = function () { var a = b.firstChild; document.body.style.paddingBottom = a ? (a.offsetHeight + 16) + 'px' : ''; };
    pad(); if (window.requestAnimationFrame) requestAnimationFrame(pad);
  }
  window.addEventListener('resize', function () { var a = $('bar') && $('bar').firstChild; document.body.style.paddingBottom = a ? (a.offsetHeight + 16) + 'px' : ''; });

  /* ---------- 路由 ---------- */
  function route() {
    if (!S.session) return showLogin();
    var p = (location.hash || '#/').slice(2).split('/');
    navMark(); setBar(null);
    var pqs = $('pqsheet'); if (pqs) pqs.remove(); document.body.classList.remove('pq-open');
    if (p[0] !== 'p') { S.pview = null; document.body.classList.remove('pview'); }
    // v1.35.7 A73-03：每次換頁建立新的檢視容器；換頁後晚到的回應只會寫進已脫離畫面的舊容器
    S.rseq = (S.rseq || 0) + 1; S._vbShown = false;
    var main = clear($('app')); main.focus();
    var app = h('div', { cls: 'route-view', 'data-rseq': String(S.rseq) }); main.appendChild(app);
    document.body.classList.toggle('v3u', uiV3());
    if (p[0] === 'handout' && !window.qrcode && !S.qrMiss) { var qt = routeToken(), qgo = function (e) { S.qrMiss = !!e; if (routeAlive(qt)) route(); }; needQr().then(function () { qgo(); }, qgo); return; }
    if (route5(app, p)) return;
    if (uiV3() && window.CTV3.route(app, p)) return;
    document.body.classList.remove('v3p'); var nt = ''; try { nt = localStorage.getItem('ct.night'); } catch (e) { nt = ''; } document.body.classList.toggle('v3night', !!nt && uiV3());
    if (['', 'cal', 'notes', 'his'].indexOf(p[0]) >= 0) todayTabs(main);
    if (S.draft && p[0] !== 'p' && p[0] !== 'handout') { /* 保留草稿 */ }
    switch (p[0]) {
      case '': return home(app);
      case 'prep': return prep(app, p[1]);
      case 'p': return patient(app, p[1]);
      case 'handout': return handoutPage(app);
      case 'wallet': return wallet(app, p[1]);
      case 'dash': return dashboard(app);
      case 'me': return mine(app);
      case 'teach': return teaching(app);
      case 'roster': return roster(app);
      case 'admin': return admin(app);
      case 'sign': return signPage(app);
      case 'notes': return notesPage(app);
      case 'groups': return groupsPage(app, p[1] ? decodeURIComponent(p[1]) : '');
      case 'cal': return calendarPage(app);
      case 'report': return reportPage(app);
      case 'quarter': return quarterPage(app);
      case 'his': return hisPage(app);
      default: location.hash = '#/';
    }
  }
  /* v2.0.0：單子、教具、管理頁。開到才載；載不到就回到原本的畫面，照護不中斷 */
  var got5 = {};
  function need5(f) {
    var get = function (k, tag, at) { return got5[k] || (got5[k] = new Promise(function (ok, no) { var s = h(tag, at); s.onload = ok; s.onerror = function () { got5[k] = null; s.remove(); no({ message: '畫面檔載不到，請檢查網路' }); }; document.head.appendChild(s); })); };
    return Promise.all([get('css', 'link', { rel: 'stylesheet', href: 'v5_g.css' }), get(f, 'script', { src: f })]); // 先有樣式才量得準一頁放不放得下
  }
  /* QR 碼程式 57 KB，只有單張用得到：進單張前才下載；登入後有空時也先抓好 */
  function needQr() { return window.qrcode ? Promise.resolve() : got5.qr || (got5.qr = new Promise(function (ok, no) { var s = h('script', { src: 'vendor/qrcode.js' }); s.onload = ok; s.onerror = function () { got5.qr = null; s.remove(); no({ message: 'QR 碼載不到，請檢查網路後再按一次。紙本照常可以印' }); }; document.head.appendChild(s); })); }
  function route5(app, p) {
    var tok = routeToken(), old = function () { if (routeAlive(tok) && !(uiV3() && window.CTV3.route(clear(app), p))) location.hash = '#/'; };
    if (p[0] === 'outcome' && S.me && S.me.permission !== 'L1') { need5('v5_admin.js').then(function () { if (routeAlive(tok)) window.V5Admin.mount(app, window.CTCORE, p[1] || '', p[2] || ''); }, function (e) { app.appendChild(h('p', { cls: 'err', role: 'alert', text: e.message })); }); return true; }
    if (p[0] !== 'handout' || p[1] || !uiV3()) return false;
    var H = S.handout ? [S.handout.pid, S.handout.id] : null; try { if (H) sessionStorage.setItem('ct.v3sheet', JSON.stringify(H)); else H = JSON.parse(sessionStorage.getItem('ct.v3sheet') || 'null'); } catch (e) { H = H || null; }
    if (!H) return false;
    need5('v5_sheet.js').then(function () { if (routeAlive(tok)) window.V5Sheet.mount(app, window.CTCORE, H[0], H[1], old); }, old);
    return true;
  }
  /* 床邊畫面直接呼叫 V5Tools.mount：第一次用到才下載；載不到就顯示同一題的文字 */
  if (!window.V5Tools) window.V5Tools = { mount: function (el, spec, opt) {
    var live = null, dead = false, t = spec || {}; el.textContent = '載入中…';
    var ready = need5('v5_tools.js').then(function () { if (dead) return null; clear(el); return (live = window.V5Tools.mount(el, spec, opt)); }, function () { if (!dead) { clear(el); [t.first, t.act, t.paper].forEach(function (x) { if (x) el.appendChild(h('p', { text: x })); }); } return null; });
    return { ready: ready, value: function () { return live ? live.value() : null; }, phone: function (on) { ready.then(function () { if (live) live.phone(on); }); }, stop: function (why) { ready.then(function () { if (live) live.stop(why); }); }, destroy: function () { dead = true; if (live) live.destroy(); clear(el); } };
  } };
  window.addEventListener('hashchange', route);
  window.addEventListener('beforeunload', function (e) { if (S.draft && S.draft.dirty) { e.preventDefault(); e.returnValue = ''; } });

  /* ---------- 今日 ---------- */
  function home(app) {
    var V2 = uiV2();
    app.appendChild(h('h1', { text: '今日名單' }));
    if (!V2) app.appendChild(h('p', { cls: 'lede', text: '貼上病歷號與出生年（每行一位），先在電腦前備診，到床邊再開啟。' }));
    var grid = h('div', { cls: 'grid2' }); app.appendChild(grid);
    var left = h('div'), right = h('aside');
    grid.appendChild(left); grid.appendChild(right);
    var pasteHost = left;
    if (V2) { quickOpen(left, left); pasteHost = h('details', { cls: 'panel paste-many' }, h('summary', { text: '貼多筆加入名單／新病人建檔' })); left.appendChild(pasteHost); }
    var ta = h('textarea', { id: 'paste', 'aria-describedby': 'paste-hint', placeholder: 'TEST0001 1950\nTEST0002 1962' });
    var out = h('div');
    pasteHost.appendChild(h('div', { cls: 'field' }, h('label', { for: 'paste', text: '加入今日名單' }), ta, h('div', { id: 'paste-hint', cls: 'hint', text: '格式：病歷號 空格 西元出生年。名單只有您自己看得到。' })));
    pasteHost.appendChild(h('div', { cls: 'inline' }, h('button', { cls: 'btn', type: 'button', text: '加入名單', on: { click: function () { api('addToToday', { text: ta.value }).then(function (d) { ta.value = ''; renderList(d); if (d.notFound.length || d.errors.length) out.appendChild(addResult(d)); }).catch(function (e) { fail(e, out); }); } } }),
      h('button', { cls: 'btn ghost', type: 'button', text: '新病人建檔', on: { click: function () { createForm(left); } } })));
    left.appendChild(out);
    var listBox = h('div'); left.appendChild(listBox);
    var openBox = h('div', { cls: 'panel' }); if (!V2) right.appendChild(openBox);
    var mrn = h('input', { type: 'text', id: 'omrn', autocomplete: 'off' }), by = h('input', { type: 'text', id: 'oby', inputmode: 'numeric', maxlength: '4' });
    var setting = 'select';
    // 預設「不改變場域」：直接開啟不會另開照護段落（R-10）
    var sSel = h('select', { id: 'oset' }, [h('option', { value: '', text: '沿用目前場域' })].concat(S.info.enums.SETTING.map(function (s) { return h('option', { value: s, text: s }); })));
    openBox.appendChild(h('h3', { text: '直接開啟病人' }));
    openBox.appendChild(h('div', { cls: 'field' }, h('label', { for: 'omrn', text: '病歷號' }), mrn));
    openBox.appendChild(h('div', { cls: 'field' }, h('label', { for: 'oby', text: '出生年（西元）' }), by));
    openBox.appendChild(h('div', { cls: 'field' }, h('label', { for: 'oset', text: '場域' }), sSel));
    openBox.appendChild(h('button', { cls: 'btn', type: 'button', text: '開啟', on: { click: function () { openByMrn(mrn.value, by.value, sSel.value, openBox); } } }));
    var taskBox = h('div', { cls: 'panel' }); right.appendChild(taskBox);
    var inboxBox = h('div', { cls: 'panel' }); right.appendChild(inboxBox);
    api('msg.inbox', {}).then(function (d) { S.inbox = d; inboxPanel(inboxBox, d); }).catch(function () {});
    function renderList(d) {
      clear(listBox);
      listBox.appendChild(h('h2', { text: '今天（' + d.date + '）' }));
      if (!d.patients.length) listBox.appendChild(h('p', { cls: 'muted', text: '名單是空的。貼上病歷號與出生年後按「加入名單」。' }));
      // 第 72 章 R2（D-14）：依病房、科別篩選與分組；預設我的單位對應病房，可切全部
      var PL = d.places || { wards: [], depts: [] };
      if (S.listWard === undefined) S.listWard = PL.my_ward || '';
      var shownPts = d.patients.filter(function (p) { return (!S.listWard || p.ward === S.listWard) && (!S.listDept || p.dept === S.listDept); });
      if (PL.wards.length || PL.depts.length) {
        var fw = h('select', { id: 'lward', on: { change: function () { S.listWard = fw.value; renderList(d); } } }, [h('option', { value: '', text: '全部病房' })].concat(PL.wards.map(function (w) { return h('option', { value: w.code, text: w.name + (w.code === PL.my_ward ? '（我的單位）' : ''), selected: w.code === S.listWard }); })));
        var fd = h('select', { id: 'ldept', on: { change: function () { S.listDept = fd.value; renderList(d); } } }, [h('option', { value: '', text: '全部科別' })].concat(PL.depts.map(function (x) { return h('option', { value: x.code, text: x.name, selected: x.code === S.listDept }); })));
        listBox.appendChild(h('div', { cls: 'inline list-filter' }, PL.wards.length ? h('div', { cls: 'field' }, h('label', { for: 'lward', text: '病房' }), fw) : null, PL.depts.length ? h('div', { cls: 'field' }, h('label', { for: 'ldept', text: '科別' }), fd) : null,
          shownPts.length < d.patients.length ? h('span', { cls: 'muted', text: '顯示 ' + shownPts.length + '／' + d.patients.length + ' 位' }) : null));
      }
      // 同末 4 碼多人：列出病房、科別供辨識
      var tailN = {}; d.patients.forEach(function (p) { tailN[p.tail] = (tailN[p.tail] || 0) + 1; });
      var ul = h('ul', { cls: 'list' });
      // D48 M13 巡房：勾選多位後連續完成，最後到本班病歷逐床複製
      var pick = {};
      var roundBtn = h('button', { cls: 'btn', type: 'button', text: '開始巡房', disabled: true, on: { click: function () { var ids = d.patients.filter(function (p) { return pick[p.person_id]; }).map(function (p) { return { pid: p.person_id, title: p.title || '', tail: p.tail }; }); S.round = { list: ids, i: 0 }; S.b = null; S.draft = null; location.hash = '#/p/' + ids[0].pid; } } });
      var syncRound = function () { var n = Object.keys(pick).filter(function (k) { return pick[k]; }).length; roundBtn.disabled = !n; roundBtn.textContent = n ? '開始巡房（' + n + ' 位）' : '開始巡房'; };
      if (d.patients.length) listBox.appendChild(h('div', { cls: 'inline round-bar' }, roundBtn, h('a', { cls: 'btn ghost', href: '#/notes', text: '本班病歷' + (d.notes_unpasted ? '（' + d.notes_unpasted + ' 位未貼）' : '') }), h('span', { cls: 'hint', text: '勾選要巡的病人，依序完成後到本班病歷逐床複製。' })));
      shownPts.slice().sort(function (a, b) { return String(a.ward_name || '').localeCompare(String(b.ward_name || '')) || String(a.bed || '').localeCompare(String(b.bed || ''), 'zh-Hant', { numeric: true }); }).forEach(function (p) {
        ul.appendChild(h('li', null,
          h('label', { cls: 'round-pick' }, h('input', { type: 'checkbox', 'aria-label': '加入巡房：' + (p.title || '未填稱謂') + ' ' + p.tail, on: { change: function (e) { pick[p.person_id] = e.target.checked; syncRound(); } } })),
          h('div', { cls: 'main' }, h('div', { cls: 't', text: (p.ward_name ? p.ward_name + (p.bed ? '-' + p.bed : '') + '　' : (p.bed ? p.bed + '床　' : '')) + (p.title || '未填稱謂') + '　' + p.tail + (p.dept_name ? '　' + p.dept_name : '') }), tailN[p.tail] > 1 ? h('div', { cls: 'chip warn', text: '同末 4 碼有 ' + tailN[p.tail] + ' 位，請核對病房、科別與出生年' }) : null, h('div', { cls: 'chips' }, p.diseases.map(function (x) { return h('span', { cls: 'chip', text: dzName(x) }); }), p.in_scope ? null : h('span', { cls: 'chip warn', text: '非我的專責範圍' }))),
          p.unread ? h('span', { cls: 'chip warn', text: '留言 ' + p.unread }) : null,
          p.pq_tell ? h('span', { cls: 'chip new', text: '待告知病人 ' + p.pq_tell }) : null,
          h('span', { cls: 'chip ' + (p.status === '已完成' ? 'ok' : p.status === '已備診' ? 'new' : ''), text: p.status }),
          h('a', { cls: 'btn quiet', href: '#/prep/' + p.person_id, text: '備診' }),
          h('a', { cls: 'btn', href: '#/p/' + p.person_id, text: '床邊' })));
      });
      listBox.appendChild(ul);
      if (d.appts && (d.appts.today.length || d.appts.tomorrow.length)) listBox.appendChild(h('div', { cls: 'panel appt-today' }, h('h3', { text: '照護預定' }),
        d.appts.today.length ? h('ul', { cls: 'list' }, d.appts.today.map(function (a) { return h('li', null, h('div', { cls: 'main' }, h('div', { cls: 't', text: '今天' + a.slot + (a.time ? ' ' + a.time : '') + '　' + (a.title || '未填稱謂') + '　' + a.tail }), h('div', { cls: 'muted', text: a.type + (a.place ? '｜' + a.place : '') + '｜由' + a.by_role + '建立' }))); })) : null,
        d.appts.tomorrow.length ? h('p', { cls: 'muted', text: '明天 ' + d.appts.tomorrow.length + ' 位預定：' + d.appts.tomorrow.map(function (a) { return (a.title || '') + a.tail; }).join('、') + '（可先備診）' }) : null,
        h('p', { cls: 'hint', text: '仍須以病歷號＋出生年加入名單才能開啟。' })));
      clear(taskBox).appendChild(h('h3', { text: '交給我與待處理' }));
      if (!d.tasks.length) taskBox.appendChild(h('p', { cls: 'muted', text: '目前沒有交班、轉介或待裁決。' }));
      var tl = h('ul', { cls: 'list' });
      d.tasks.forEach(function (t) {
        tl.appendChild(h('li', null, h('div', { cls: 'main' }, h('div', { cls: 't', text: t.type + '：' + (t.title || '') + ' ' + t.tail + (t.place ? '｜' + t.place : '') }), h('div', { cls: 'muted', text: (t.mine_out ? '我交出 → ' + t.to_role_name : '來自' + t.from) + (t.reason ? '｜' + t.reason : '') + '｜' + t.status })),
          taskActions(t)));
      });
      taskBox.appendChild(tl);
    }
    api('todayList', {}).then(renderList).catch(function (e) { fail(e, listBox); });
  }
  /** D49 收件匣：要我回的、我發出還沒回的、知會、群組 */
  function inboxPanel(box, d) {
    clear(box).appendChild(h('h3', { text: '收件匣' }));
    var tab = S.inboxTab || 'need_reply';
    var tabs = [['need_reply', '要我回的', d.need_reply.length], ['mine_open', '我發出還沒回的', d.mine_open.length], ['fyi', '知會', d.fyi.length], ['groups', '群組', d.groups_unread]];
    box.appendChild(h('div', { cls: 'tabs', role: 'tablist' }, tabs.map(function (t) { return h('button', { type: 'button', role: 'tab', 'aria-selected': String(tab === t[0]), text: t[1] + (t[2] ? '（' + t[2] + '）' : ''), on: { click: function () { S.inboxTab = t[0]; inboxPanel(box, d); } } }); })));
    if (tab === 'groups') { var gs = d.groups.filter(function (g) { return g.joined; }); box.appendChild(gs.length ? h('ul', { cls: 'list' }, gs.map(function (g) { return h('li', null, h('div', { cls: 'main' }, h('div', { cls: 't', text: g.name + '（' + g.kind + '）' }), h('div', { cls: 'muted', text: g.last ? g.last.from + '：' + g.last.text : '尚無訊息' })), g.unread ? h('span', { cls: 'chip warn', text: '未讀 ' + g.unread }) : null, h('a', { cls: 'btn quiet', href: '#/groups/' + encodeURIComponent(g.id), text: '開啟' })); })) : h('p', { cls: 'muted', text: '尚未加入群組。' })); return; }
    var arr = d[tab];
    if (!arr.length) { box.appendChild(h('p', { cls: 'muted', text: '沒有留言。' })); return; }
    box.appendChild(h('ul', { cls: 'list' }, arr.slice().reverse().map(function (m) { return h('li', null, h('div', { cls: 'main' }, h('div', { cls: 't', text: (m.title || '') + ' ' + (m.tail || '') + (m.place ? '｜' + m.place : '') + '｜' + m.type }), h('div', { cls: 'muted', text: m.from + (m.to ? ' → ' + m.to : '') + '：' + m.text })), h('a', { cls: 'btn quiet', href: '#/p/' + m.person_id, text: '開啟' })); })));
  }
  /* ---------- 13.12 群組（依職類、依疾病） ---------- */
  function groupsPage(app, gid) {
    if (uiV2() && !gid) { app.appendChild(h('h1', { text: '訊息' })); var ib = h('div', { cls: 'panel inbox-top' }); app.appendChild(ib); api('msg.inbox', {}).then(function (d) { S.inbox = d; inboxPanel(ib, d); }).catch(function () {}); app.appendChild(h('h2', { text: '群組' })); } else
    app.appendChild(h('h1', { text: '群組' }));
    app.appendChild(h('p', { cls: 'lede', text: '職類群組依名單職類；疾病群組依照護範圍。群組不談個別病人：不要寫姓名、病歷號、電話或日期；要談病人請到該病人的對話串。' }));
    var grid = h('div', { cls: 'grid2 groups' + (gid ? ' has-sel' : '') }); app.appendChild(grid);
    var left = h('div', { cls: 'glist' }), right = h('div', { cls: 'gmain' }); grid.appendChild(left); grid.appendChild(right);
    api('group.list', {}).then(function (d) {
      // VR11-17：已加入的群組直接列；可加入的群組收合（目前開啟者在其中時展開）
      var gli = function (g) { return h('li', { cls: g.id === gid ? 'sel' : '' }, h('a', { cls: 'main glink', href: '#/groups/' + encodeURIComponent(g.id) }, h('div', { cls: 't', text: g.name }), h('div', { cls: 'muted', text: g.last ? g.last.text : (g.joined ? '尚無訊息' : '未加入') })), g.unread && g.joined ? h('span', { cls: 'chip warn', text: '未讀 ' + g.unread }) : null); };
      var sec = function (kind) {
        var gs = d.groups.filter(function (g) { return g.kind === kind; }); if (!gs.length) return null;
        var j = gs.filter(function (g) { return g.joined; }), o = gs.filter(function (g) { return !g.joined; });
        var more = o.length ? h('details', { cls: 'gmore' }, h('summary', { text: '可加入的' + kind + '群組（' + o.length + '）' }), h('p', { cls: 'hint', text: '點群組名稱進入後可加入。' }), h('ul', { cls: 'list' }, o.map(gli))) : null;
        if (more && (o.some(function (g) { return g.id === gid; }) || !j.length && !uiV3())) more.open = true; // v1.36.1 A73-21：尚未加入時直接展開可加入清單
        return h('section', null, h('h2', { text: kind + '群組' }), j.length ? h('ul', { cls: 'list' }, j.map(gli)) : h('p', { cls: 'muted', text: '尚未加入' + kind + '群組' + (o.length ? '：點下方群組名稱進入後按「加入收件匣」。' : '。') }), more);
      };
      left.appendChild(sec('職類')); left.appendChild(sec('疾病'));
    }).catch(function (e) { fail(e, left); });
    if (!gid) { if (uiV3()) { right.remove(); grid.classList.remove('grid2'); } else right.appendChild(h('p', { cls: 'muted', text: '選一個群組。' })); return; }
    var v = { type: '知會', text: '', pin: false };
    var draw = function (d) {
      clear(right);
      right.appendChild(h('div', { cls: 'inline' }, h('a', { cls: 'btn quiet back', href: '#/groups', text: '群組清單' }), h('h2', { text: d.group.name + '（' + d.group.kind + '，' + d.group.member_n + ' 人）' }),
        d.group.kind === '疾病' ? h('button', { cls: 'btn quiet', type: 'button', text: d.group.joined ? '退出收件匣' : '加入收件匣', on: { click: function () { api(d.group.joined ? 'group.leave' : 'group.join', { groupId: gid }).then(function () { route(); }).catch(fail); } } }) : null));
      if (d.pinned.length) right.appendChild(h('div', { cls: 'alert info pinned' }, d.pinned.map(function (m) { return h('div', null, h('b', { text: '置頂公告：' }), m.text); })));
      var list = h('div', { cls: 'tl', role: 'log', 'aria-label': '群組訊息' });
      if (!d.msgs.length) list.appendChild(h('p', { cls: 'muted', text: '還沒有訊息。' }));
      d.msgs.forEach(function (m) {
        var bub = h('div', { cls: 'bub' + (m.mine ? ' mine' : '') + (m.recalled ? ' recalled' : '') }, h('div', { cls: 'meta' }, h('span', { cls: 'chip', text: m.recalled ? '已收回' : m.type }), ' ', h('span', { cls: 'nw', text: m.mine ? '我' : m.from_role }), m.mine ? '' : h('span', { cls: 'nw', text: ' ' + m.from_name }), '｜' + String(m.ts).slice(5, 16).replace('T', ' ')), m.ref ? h('div', { cls: 'ref', text: '引用：' + m.ref.label }) : null, h('div', { cls: 'txt', text: m.recalled ? '（已收回）' : m.text }));
        if (m.type === '公告' && m.member_n !== undefined) bub.appendChild(h('div', { cls: 'muted', text: '已讀 ' + m.read_n + '／' + m.member_n }));
        if (m.mine && !m.recalled) bub.appendChild(h('button', { cls: 'btn quiet', type: 'button', text: '收回', on: { click: function () { api('group.recall', { groupId: gid, msgId: m.id }).then(draw).catch(fail); } } }));
        if (!m.recalled && d.group.kind === '職類' && gid === 'ROLE:' + S.me.acting_role && m.type !== '公告') bub.appendChild(h('button', { cls: 'btn quiet', type: 'button', text: '整理成院內問答', on: { click: function () { var f = $('faqq'); if (f) { $('faqa').value = m.text.slice(0, 300); S.faqFrom = m.id; f.focus(); f.scrollIntoView({ block: 'center' }); } } } }));
        if (d.group.can_announce && m.type === '公告' && !m.recalled) bub.appendChild(h('button', { cls: 'btn quiet', type: 'button', text: m.pinned ? '取消置頂' : '置頂', on: { click: function () { api('group.pin', { groupId: gid, msgId: m.id, pin: !m.pinned }).then(draw).catch(fail); } } }));
        list.appendChild(bub);
      });
      right.appendChild(list);
      var types = d.types.filter(function (t) { return t !== '公告' || d.group.can_announce; });
      var ta = h('textarea', { id: 'gtxt', maxlength: '300', on: { input: function () { v.text = ta.value; } } }); ta.value = v.text;
      right.appendChild(h('div', { cls: 'composer' }, h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '類型' }), seg(types, v.type, function (t) { v.type = t; draw(d); }, '', '訊息類型')),
        h('div', { cls: 'field' }, h('label', { for: 'gtxt', text: '訊息（300 字內，不談個別病人）' }), ta),
        v.type === '公告' ? h('label', { cls: 'chk' }, h('input', { type: 'checkbox', checked: v.pin, on: { change: function (e) { v.pin = e.target.checked; } } }), ' 置頂') : null,
        h('button', { cls: 'btn', type: 'button', text: '送出', on: { click: function () { api('group.send', { groupId: gid, type: v.type, text: v.text, pin: v.pin }).then(function (nd) { v.text = ''; draw(nd); }).catch(fail); } } })));
      list.scrollTop = list.scrollHeight;
      if (d.group.kind === '職類' && gid === 'ROLE:' + S.me.acting_role) right.appendChild(faqPanel(gid));
      api('group.read', { groupId: gid }).then(pollInbox).catch(function () {});
    };
    api('group.msgs', { groupId: gid }).then(draw).catch(function (e) { fail(e, right); });
  }
  /** 任務動作：收到的可承接或退回（須原因）；我交出且被退回的可改派 */
  function taskActions(t) {
    var box = h('div', { cls: 'inline' });
    if (t.mine_out) {
      if (t.status !== '退回') return null;
      var sel = h('select', { 'aria-label': '改派職類' }, S.info.roles.map(function (r) { return h('option', { value: r.id, text: r.name }); }));
      box.appendChild(sel);
      box.appendChild(h('button', { cls: 'btn quiet', type: 'button', text: '改派', on: { click: function () { api('handoffRespond', { taskId: t.id, action: '改派', toRole: sel.value }).then(function () { toast('已改派'); route(); }).catch(fail); } } }));
      return box;
    }
    box.appendChild(h('button', { cls: 'btn quiet', type: 'button', text: '承接', on: { click: function () { api('handoffRespond', { taskId: t.id, action: '承接' }).then(function (r) { location.hash = '#/p/' + r.person_id; }).catch(fail); } } }));
    if (t.type === '交班') {
      var why = h('div');
      box.appendChild(h('button', { cls: 'btn quiet', type: 'button', text: '退回', on: { click: function () {
        clear(why).appendChild(seg(S.info.enums.HANDOFF_REJECT, null, function (v) { api('handoffRespond', { taskId: t.id, action: '退回', reason: v }).then(function () { toast('已退回：' + v); route(); }).catch(fail); }, '', '退回原因'));
      } } }));
      box.appendChild(why);
    }
    return box;
  }
  function addResult(d) {
    return h('div', { cls: 'alert mid', role: 'status' },
      d.notFound.length ? h('p', { text: '尚未建檔 ' + d.notFound.length + ' 位（末四碼 ' + d.notFound.map(function (x) { return x.mrn_tail; }).join('、') + '），請按「新病人建檔」。' }) : null,
      d.errors.map(function (e) { return h('div', { text: e }); }));
  }
  function openByMrn(mrn, by, setting, box) {
    api('openPatient', { mrn: mrn, birthYear: by, setting: setting }).then(function (b) {
      if (!b.found && !b.person) { box.appendChild(h('p', { cls: 'alert mid', text: '查無此病人，請建檔。' })); return; }
      S.b = b; S.draft = null; location.hash = '#/p/' + b.person.person_id;
    }).catch(function (e) { box.appendChild(h('p', { cls: 'err', role: 'alert', text: e.message })); });
  }
  function dzName(id) { var d = (S.info.diseases || []).filter(function (x) { return x.id === id; })[0]; return d ? d.name : id; }

  function createForm(parent, preset) {
    preset = preset || {};
    var f = h('section', { cls: 'panel' });
    var v = { sex: preset.sex || '', setting: preset.setting || '門診', learner: '', literacy: '未評估', diseases: [], ward: preset.ward || '', dept: preset.dept || '' };
    var plw = h('div');
    var mrn = h('input', { type: 'text', id: 'cmrn' }), by = h('input', { type: 'text', id: 'cby', inputmode: 'numeric', maxlength: '4' }), title = h('input', { type: 'text', id: 'ctitle', placeholder: '例：陳先生' });
    var med = h('textarea', { id: 'cmed', placeholder: '可貼上藥單（藥師、醫師）' });
    var dzWrap = h('div');
    function draw() {
      if (uiV2()) clear(dzWrap).appendChild(diseaseGroups(v, draw)); else
      clear(dzWrap).appendChild(seg(S.info.diseases.filter(function (d) { return d.level !== '共病標記'; }).map(function (d) { return { v: d.id, t: d.name }; }), v.diseases, function (id) { var i = v.diseases.indexOf(id); if (i >= 0) v.diseases.splice(i, 1); else v.diseases.push(id); draw(); }, '', '疾病'));
      dzWrap.appendChild(h('div', { cls: 'hint', text: S.me.caps.indexOf('confirm_disease') >= 0 ? '您的職類可確認疾病。' : '您的職類勾選後記為「病人自述、未確認」，只啟動共通與安全內容。' }));
      dzWrap.appendChild(h('details', null, h('summary', { text: '共病標記' }), seg(S.info.diseases.filter(function (d) { return d.level === '共病標記'; }).map(function (d) { return { v: d.id, t: d.name }; }), v.diseases, function (id) { var i = v.diseases.indexOf(id); if (i >= 0) v.diseases.splice(i, 1); else v.diseases.push(id); draw(); })));
    }
    draw();
    var sx = h('div'), st = h('div'), lt = h('div'), li = h('div');
    function re() { clear(sx).appendChild(seg(['女', '男', '其他'], v.sex, function (x) { v.sex = x; re(); }, '', '性別')); clear(st).appendChild(seg(S.info.enums.SETTING, v.setting, function (x) { v.setting = x; re(); }, '', '場域')); clear(plw); var pf = placeFields(v.setting, v, null, 'c'); if (pf) plw.appendChild(pf); clear(lt).appendChild(seg(S.info.enums.LEARNER_TYPE, v.learner, function (x) { v.learner = x; re(); }, '', '主要學習者')); clear(li).appendChild(seg(S.info.enums.LITERACY, v.literacy, function (x) { v.literacy = x; re(); }, '', '識能')); }
    re();
    var err = h('div');
    f.appendChild(h('h2', { text: '新病人建檔' }));
    // v1.36.0 A73-28：稱謂一鍵選（姓氏可另打 1 字），不需整句輸入
    var TITLE_PICKS = ['先生', '女士', '伯伯', '阿姨', '阿公', '阿嬤', '小朋友'];
    var titlePick = h('div', { cls: 'inline title-picks', role: 'group', 'aria-label': '常用稱謂' }, TITLE_PICKS.map(function (x) { return h('button', { cls: 'btn quiet', type: 'button', text: x, on: { click: function () { var sur = (title.value || '').replace(new RegExp('(' + TITLE_PICKS.join('|') + ')$'), ''); title.value = sur.slice(0, 1) + x; title.focus(); } } }); }));
    f.appendChild(h('div', { cls: 'inline' }, h('div', { cls: 'field' }, h('label', { for: 'cmrn', text: '病歷號' }), mrn), h('div', { cls: 'field' }, h('label', { for: 'cby', text: '出生年（西元）' }), by), h('div', { cls: 'field' }, h('label', { for: 'ctitle', text: '稱謂（單張與畫面使用）' }), title, titlePick, h('div', { cls: 'hint', text: '可先打姓氏一個字再按稱謂；不要寫全名。' }))));
    f.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '性別' }), sx));
    f.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '場域' }), st));
    f.appendChild(plw);
    f.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '疾病' }), dzWrap));
    f.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '主要學習者' }), lt));
    f.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '健康識能（簡短篩檢）' }), li, h('div', { cls: 'hint', text: '篩檢題目與中文版依據見部署指南；未評估者照一般原則。' })));
    if (S.me.caps.indexOf('med_list') >= 0) f.appendChild(h('div', { cls: 'field' }, h('label', { for: 'cmed', text: '藥單' }), med));
    f.appendChild(h('button', { cls: 'btn', type: 'button', text: '建檔並開啟', on: { click: function () {
      var conf = S.me.caps.indexOf('confirm_disease') >= 0;
      // 性別必選，不給預設（V15）
      if (!v.sex) { clear(err).appendChild(h('p', { cls: 'err', role: 'alert', text: '請選性別' })); return; }
      api('createPatient', { mrn: mrn.value, birthYear: by.value, sex: v.sex, title: title.value, setting: v.setting, ward: v.ward, dept: v.dept, learners: v.learner ? [{ type: v.learner, literacy: v.literacy, giver: true }] : [], literacy: v.literacy, diseases: v.diseases.map(function (d) { return { id: d, status: conf ? '已確認' : '自述未確認' }; }), medText: S.me.caps.indexOf('med_list') >= 0 ? med.value : '' })
        .then(function (b) { S.b = b; S.draft = null; if (b.med_import && (b.med_import.unparsed.length || b.med_import.over.length)) { S.medDraft = { pid: b.person.person_id, text: b.med_import.unparsed.concat(b.med_import.over).join('\n'), result: null }; toast('藥單：辨識 ' + b.med_import.parsed + ' 個成分；' + (b.med_import.unparsed.length + b.med_import.over.length) + ' 行未對照，已放回用藥核對框'); } if (preset.onCreated) return preset.onCreated(b); location.hash = '#/p/' + b.person.person_id; }).catch(function (e) { fail(e, err); });
    } } }));
    f.appendChild(err);
    if (preset.mrn) { mrn.value = preset.mrn; by.value = preset.by || ''; f.appendChild(h('p', { cls: 'hint', text: '病歷號、出生年與性別由 MVAS 帶入，請核對。' })); }
    parent.insertBefore(f, parent.firstChild);
    (preset.mrn ? title : mrn).focus();
  }

  /* ---------- 備診（電腦前查病歷） ---------- */
  function prep(app, pid) {
    app.appendChild(h('p', { cls: 'muted', text: '讀取中…' }));
    api('recomputeQueue', { personId: pid }).then(function (b) {
      S.b = b; clear(app);
      app.appendChild(ptitle(b));
      app.appendChild(h('p', { cls: 'lede', text: '只列出這次要從病歷查、而且已過期或從未填過的項目。有效期內的資料已折疊。' }));
      // v1.7.0 W01-B04（SYS-11）：本系統不接收檢驗數值，固定提示，不可關閉
      app.appendChild(h('p', { cls: 'hint', role: 'note', 'data-fixed': 'critical', text: '本系統不儲存檢驗數值、不做危急值通報；MVAS 帶入的數值只在這個分頁換算成選項。危急值依院內危急值通報流程處理。' }));
      var vals = {}, medChanges = null, dz = [], medSource = '';
      var due = b.elements_prep.filter(function (e) { return e.due; }), ok = b.elements_prep.filter(function (e) { return !e.due; });
      var form = h('div');
      function drawForm() {
        clear(form);
        if (!due.length) form.appendChild(h('p', { cls: 'alert info', text: '這次沒有要從病歷查的項目。' }));
        due.forEach(function (e) { form.appendChild(elementField(e, vals, null)); });
        if (ok.length) form.appendChild(h('details', null, h('summary', { text: '已有資料（' + ok.length + '）' }), h('ul', null, ok.map(function (e) { return h('li', { text: e.name + '：' + e.current.value + '（' + roleNm(e.current.by_role) + ' ' + String(e.current.ts).slice(0, 10) + '）' }); }))));
      }
      drawForm();
      var mb = null;
      if (S.his && S.his.pid === pid) app.appendChild(hisPanel(b, { vals: vals, dz: dz, redraw: drawForm, med: function (text, label) { medSource = label; if (mb && mb._fill) mb._fill(text, label); else toast('您的職類不做用藥核對；藥單請由藥師或醫師帶入'); } }));
      app.appendChild(form);
      var sus = b.diseases.filter(function (d) { return d.status === '疑似' || d.status === '自述未確認'; });
      if (sus.length && S.me.caps.indexOf('confirm_disease') >= 0) {
        app.appendChild(h('h2', { text: '待確認的疾病' }));
        sus.forEach(function (d) {
          var c = { id: d.id, status: null };
          app.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: d.name + '（' + d.status + (d.src ? '｜' + d.src : '') + '）' }), seg(['已確認', '排除'], null, function (s) { c.status = s; dz = dz.filter(function (x) { return x.id !== d.id; }).concat([c]); toast(d.name + '：' + s); })));
        });
      }
      if (S.me.caps.indexOf('med_list') >= 0) app.appendChild(mb = medBox(b, function (mc) { medChanges = mc; }));
      var err = h('div'); app.appendChild(err);
      setBar([h('div', { cls: 'msg', text: '備診資料只存為暫存，面對病人送出時才寫入；' + (b.prep ? '目前已有暫存。' : '72 小時未使用自動作廢。') }),
        h('button', { cls: 'btn', type: 'button', text: '存為暫存', on: { click: function () {
          api('savePrep', { personId: pid, elements: vals, diseases: dz.filter(function (x) { return x.status; }), medChanges: medChanges || [], medSource: medChanges && medChanges.length ? medSource : '' }).then(function () { toast('已存為暫存'); if (S.his && S.his.pid === pid) hisClear('已存為暫存，MVAS 帶入資料已清除'); location.hash = '#/'; }).catch(function (e) { fail(e, err); });
        } } })]);
    }).catch(function (e) { fail(e, app); });
  }
  function elementField(e, vals, onChange) {
    var w = h('div', { cls: 'field', 'data-el': e.id }), box = h('div');
    function draw() {
      clear(box);
      var multi = e.type === '多選';
      var cur = vals[e.id] !== undefined ? (vals[e.id].value !== undefined ? vals[e.id].value : vals[e.id]) : null;
      var arr = multi ? String(cur || '').split('|').filter(Boolean) : cur;
      box.appendChild(seg(e.options, arr, function (o) {
        if (multi) { var a = String(cur || '').split('|').filter(Boolean); var i = a.indexOf(o); if (i >= 0) a.splice(i, 1); else a.push(o); vals[e.id] = a.join('|'); }
        else vals[e.id] = o;
        draw(); if (onChange) onChange();
      }, '', e.name));
      if (e.numeric) { var n = h('input', { type: 'number', 'aria-label': e.name + ' 數值（選填）', placeholder: '數值（選填）', style: { maxWidth: '180px', marginTop: '6px' }, on: { change: function () { var v = vals[e.id]; vals[e.id] = { value: v && v.value !== undefined ? v.value : v, num: n.value }; } } }); box.appendChild(n); }
    }
    draw();
    w.appendChild(h('span', { cls: 'lab', text: e.name + (e.required ? '' : '（選填）') + (e.followup ? '　依評估追問' : '') }));
    w.appendChild(box);
    if (S.b && S.b.person && location.hash.indexOf('#/p/') === 0) w.appendChild(refBadge('element', e.id, e.name));
    var hint = [];
    if (e.current) hint.push('上次：' + e.current.value + '（' + roleNm(e.current.by_role) + ' ' + String(e.current.ts).slice(0, 10) + (e.current.reason ? '，' + e.current.reason : '') + '）');
    // v1.36.2 A73-40：同頁只說一次
    if (e.validity_basis === '設計預設' && S.me && S.me.permission !== 'L1' && !S._vbShown) { hint.push('本區資料多久要重問，是本系統預設，不是指引規定'); S._vbShown = true; }
    if (e.outcome) hint.push('成效追蹤用：只在基線與追蹤時點出現，可略過');
    if (hint.length) w.appendChild(h('div', { cls: 'hint', text: hint.join('；') }));
    return w;
  }
  // v1.47.0 W18：院內必擋（X）置頂、考慮調整（D）第二層不中斷；附 Lexidrug 連結
  var LEXI_IX = 'https://online.lexi.com/lco/action/interact';
  function ixLine(r) { return r.a.join('／') + ' × ' + r.b.join('／') + (r.conditional ? '（條件式：' + (r.note || '請核對劑型') + '）' : (r.note ? '（' + r.note + '）' : '')); }
  function ixBlock(box, ix, open) {
    var xs = ix.filter(function (r) { return r.level === 'X'; }), ds = ix.filter(function (r) { return r.level === 'D'; });
    if (xs.length) box.appendChild(h('div', { cls: 'alert high ix-x', role: 'alert' }, h('strong', { text: '院內必擋（Lexidrug X，避免合併）' + (open ? (open.length ? '：' + open.length + ' 對未處置，請於「Lexidrug 查詢紀錄」填處置' : '：已記錄處置') : '：核對後請於「Lexidrug 查詢紀錄」填處置') }),
      h('ul', null, xs.map(function (r) { return h('li', { text: ixLine(r) + (open && open.indexOf(r.id) >= 0 ? '｜未處置' : '') }); })),
      h('a', { href: LEXI_IX, target: '_blank', rel: 'noopener', text: '開啟 Lexidrug 相互作用分析' })));
    if (ds.length) box.appendChild(h('details', { cls: 'ix-d' }, h('summary', { text: '考慮調整（Lexidrug D）' + ds.length + ' 對' }), h('ul', null, ds.map(function (r) { return h('li', { text: ixLine(r) }); }))));
  }
  // v1.47.0 J12：拼字建議改為按鈕；點選須二次確認（顯示成分與 ATC，跨藥理大類加警示）並留紀錄，確認後改寫該行再比對
  // v1.47.0 J08：腎功能三級（醫事端）；不顯示切點與劑量，附 Lexidrug 連結
  function renalTag(r) { return h('a', { cls: 'renal-tag ' + (r.tier === '需調整' ? 'adj' : 'ok'), href: r.lexi, target: '_blank', rel: 'noopener', title: '切點與劑量以 Lexidrug 專論為準', text: '｜腎：' + r.tier + (r.note ? '（' + r.note + '）' : '') }); }
  function sugPick(raw, list) {
    var box = h('span', { cls: 'med-sug' }, h('span', { cls: 'muted', text: '｜是否為：' }));
    list.forEach(function (x) {
      box.appendChild(h('button', { cls: 'chip-btn' + (x.atc_conflict ? ' warn' : ''), type: 'button', text: x.text + (x.atc ? '［' + x.atc + '］' : ''), on: { click: function () {
        var cf = h('span', { cls: 'alert ' + (x.atc_conflict ? 'high' : 'mid') + ' med-sug-confirm', role: 'alert' },
          (x.atc_conflict ? '建議分屬不同藥理大類（ATC 第一層不同），可能是不同藥。' : '') + '確定原字串「' + raw + '」是 ' + x.text + '？請核對原處方。',
          h('button', { cls: 'btn', type: 'button', text: '確定改寫並重新比對', on: { click: function () {
            var ta = document.querySelector('#medbox textarea'); if (!ta) return;
            ta.value = ta.value.split('\n').map(function (l) { return l.trim() === raw.trim() ? (x.label || x.text) : l; }).join('\n'); ta.dispatchEvent(new Event('input'));
            api('medSuggestPick', { personId: S.b.person.person_id, raw: raw, pick: x.text, atcConflict: !!x.atc_conflict }).catch(function () { });
            var bt = [].filter.call(document.querySelectorAll('#medbox button'), function (q) { return q.textContent === '比對變更'; })[0]; if (bt) bt.click();
          } } }),
          h('button', { cls: 'btn quiet', type: 'button', text: '取消', on: { click: function () { cf.remove(); } } }));
        box.appendChild(cf);
      } } }));
    });
    return box;
  }
  // v1.47.0 W17：Lexidrug 查詢紀錄（K 分冊；藥師填，醫師可看；病人端不出現）
  function lexiPanel(b) {
    var L = b.lexi, w = h('div', { cls: 'lexi-panel' }, h('h3', { text: 'Lexidrug 查詢紀錄' }));
    ixBlock(w, L.ix || [], L.open_x || []);
    var st = L.last ? '最近查詢 ' + String(L.last.ts).slice(0, 16).replace('T', ' ') + '｜最高等級 ' + L.last.highest + (L.last.notify === '已通知' ? '｜已通知醫師 ' + L.last.notify_ts : '') : '尚無 Lexidrug 查詢紀錄';
    if (L.stale) st += '｜藥單已變更，需重查'; else if (L.recheck) st += '｜跨住院或門診段落，建議重查';
    w.appendChild(h('p', { cls: (L.stale || L.recheck || (!L.last && (L.ix || []).length)) ? 'alert mid lexi-status' : 'muted lexi-status', role: 'note', text: st }));
    if (L.last && L.last.pairs.length) w.appendChild(h('ul', { cls: 'lexi-last' }, L.last.pairs.map(function (x) { return h('li', { text: x.a + ' × ' + x.b + '（' + x.level + '）' + (x.action ? '：' + x.action : '') + (x.monitor ? '，監測' + x.monitor : '') + (x.notify_ts ? '，通知 ' + x.notify_ts : '') }); })));
    if (b.role === 'PH' && (b.meds || []).length) w.appendChild(lexiForm(b));
    return w;
  }
  function lexiForm(b) {
    var L = b.lexi, ACT = ['', '暫停', '換藥', '調整劑量或間隔', '加監測', '經醫師同意續用', '不需處置'];
    var f = { highest: '', notify: '', edu: '' }, rows = [];
    var sel = function (opts, v) { var s = h('select'); opts.forEach(function (o) { s.appendChild(h('option', { value: o, text: o || '（選）' })); }); s.value = v || ''; return s; };
    var tbl = h('table', { cls: 't lexi-pairs' }, h('tr', null, ['藥 A', '藥 B', '等級', '處置', '監測', '通知時間'].map(function (t) { return h('th', { text: t }); })));
    var addRow = function (r) {
      var a = h('input', { value: r.a || '', 'aria-label': '藥 A' }), bb = h('input', { value: r.b || '', 'aria-label': '藥 B' });
      var lv = sel(['X', 'D', 'C', 'B', 'A'], r.level || 'C'), ac = sel(r.id === 'B014' ? ACT.concat(['轉換中，依醫囑']) : ACT, ''), mo = h('input', { 'aria-label': '監測', placeholder: '續用必填' }), nt = h('input', { 'aria-label': '通知時間', placeholder: 'HH:MM' });
      if (r.id) { a.readOnly = bb.readOnly = true; lv.disabled = true; }
      rows.push({ id: r.id || '', a: a, b: bb, lv: lv, ac: ac, mo: mo, nt: nt });
      tbl.appendChild(h('tr', null, h('td', null, a), h('td', null, bb), h('td', null, lv), h('td', null, ac), h('td', null, mo), h('td', null, nt)));
    };
    (L.ix || []).forEach(function (r) { addRow({ id: r.id, a: r.a.join('／'), b: r.b.join('／'), level: r.level }); });
    var nts = h('input', { 'aria-label': '通知醫師時間', placeholder: 'HH:MM' }), sum = h('textarea', { 'aria-label': 'Lexidrug 處置摘要', placeholder: '中文改寫；英文摘錄 ≤15 字' });
    var d = h('details', { cls: 'lexi-form' }, h('summary', { text: L.last && !L.stale ? '再記錄一次 Lexidrug 查詢' : '記錄 Lexidrug 查詢' }),
      h('p', { cls: 'hint', text: '1. 複製學名清單 → 2. 在 Lexidrug 相互作用分析貼上並分析 → 3. 回來記錄最高等級、X 與 D 藥對及處置。院內必擋已自動帶入，須逐對填處置。' }),
      h('div', { cls: 'row' }, h('button', { cls: 'btn quiet', type: 'button', text: '複製學名清單（' + L.gens.length + '）', on: { click: function () { var t = L.gens.join('\n'); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { toast('已複製，可貼到 Lexidrug'); }).catch(function () { prompt('複製下列學名', t); }); } } }),
        h('a', { href: LEXI_IX, target: '_blank', rel: 'noopener', text: '開啟 Lexidrug 相互作用分析' })),
      h('div', { cls: 'field' }, h('span', { cls: 'lab', text: 'Lexidrug 最高等級' }), seg(['X', 'D', 'C', 'B', 'A', '無交互作用'].map(function (v) { return { v: v, t: v }; }), '', function (v) { f.highest = v; }, '', 'Lexidrug 最高等級')),
      tbl, h('button', { cls: 'btn quiet', type: 'button', text: '新增藥對', on: { click: function () { addRow({}); } } }),
      h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '通知醫師（X 必填）' }), seg([{ v: '已通知', t: '已通知' }, { v: '不需', t: '不需' }], '', function (v) { f.notify = v; }, '', '通知醫師'), nts),
      h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '病人衛教需要' }), seg([{ v: '是', t: '是' }, { v: '否', t: '否' }], '', function (v) { f.edu = v; }, '', '病人衛教需要')),
      sum,
      h('button', { cls: 'btn', type: 'button', text: '送出 Lexidrug 查詢紀錄', on: { click: function () {
        var pairs = rows.filter(function (r) { return r.a.value.trim() && r.b.value.trim(); }).map(function (r) { return { ix_id: r.id, a: r.a.value.trim(), b: r.b.value.trim(), level: r.lv.value, action: r.ac.value, monitor: r.mo.value.trim(), notify_ts: r.nt.value.trim() }; });
        api('lexiLog', { personId: b.person.person_id, setting: b.setting, listHash: L.list_hash, highest: f.highest, pairs: pairs, notify: f.notify, notifyTs: nts.value.trim(), edu: f.edu, summary: sum.value.trim() })
          .then(function (nb) { S.b = nb; toast('已記錄 Lexidrug 查詢'); renderPatient($('app')); }).catch(fail);
      } } }));
    return d;
  }
  function medBox(b, onSet) {
    var w = h('section', { id: 'medbox' }, h('h2', { text: '用藥核對' }));
    var ta = h('textarea', { 'aria-label': '貼上目前藥單', placeholder: '貼上目前藥單，每行一個品項' });
    var res = h('div');
    w.appendChild(h('p', { cls: 'muted', text: '目前 ' + b.meds.length + ' 項；' + (b.med_list_age_days === null ? '尚未核對' : '距上次核對 ' + Math.round(b.med_list_age_days) + ' 天') + (b.med_list_stale ? '（已過期）' : '') }));
    // v2.0.0 反證 2：上次核對認不出的那幾行，認得出以前一直列在最上面
    var X5 = window.CTV3 && CTV3._x && CTV3._x(), M5 = X5 && X5.d && X5.pid === b.person.person_id && window.CTV5 ? CTV5.missMed() : S.draft && S.draft.pid === b.person.person_id && S.draft.medMiss || b.med_miss;
    if (M5 && M5.n) w.appendChild(h('div', { cls: 'alert high med-miss', role: 'alert' }, h('strong', { text: '還有 ' + M5.n + ' 行藥名認不出。' }), '可能是高警訊藥，請藥師對藥袋，改用學名再貼一次。', (M5.lines || []).length ? h('ul', null, M5.lines.map(function (t) { return h('li', { text: t }); })) : null));
    // v1.7.0 W01-B03：歷史補登用藥只列出供核對，不算現行用藥
    if (b.med_hist_only && b.med_hist_only.length) w.appendChild(h('p', { cls: 'hint', role: 'note', text: '歷史補登（未核對是否仍在使用）：' + b.med_hist_only.map(function (m) { return m.name; }).join('、') + '。貼上目前藥單核對後才會出現對應藥品卡。' }));
    // v1.8.1 W01-B06：多用途藥由藥師或醫師確認用途（只列病人已確認的疾病）；用途決定藥品衛教歸屬到哪個疾病
    if (b.meds && b.meds.length) {
      var dzOk = (b.diseases || []).filter(function (d) { return d.status === '已確認'; });
      var ml = h('ul', { cls: 'list' });
      // v1.36.0 A73-06：用途未填者依「藥品證據 ∩ 已確認疾病」預選；一鍵確認全部建議
      var sug = b.can_set_use ? b.meds.filter(function (m) { return !(m.use || []).length && (m.inferred || []).length !== 1 && (m.suggest || []).length; }) : [];
      if (sug.length) {
        var dzName = function (id) { var d = dzOk.filter(function (x) { return x.id === id; })[0]; return d ? d.name : id; };
        var sb = h('button', { cls: 'btn', type: 'button', text: '確認建議用途（' + sug.length + ' 項）', on: { click: function () {
          sb.disabled = true;
          sug.reduce(function (pr, m) { return pr.then(function () { return api('setMedUse', { personId: b.person.person_id, medId: m.med_id, use: m.suggest, source: '建議' }).then(function (r) { m.use = r.use.split('|'); }); }); }, Promise.resolve())
            .then(function () { toast('已確認 ' + sug.length + ' 項用途'); renderPatient($('app')); }).catch(function (e) { sb.disabled = false; toast(e.message || '失敗'); });
        } } });
        w.appendChild(h('div', { cls: 'med-suggest' }, h('p', { cls: 'hint', text: '建議用途（依藥品證據與已確認疾病）：' + sug.map(function (m) { return m.name + '→' + m.suggest.map(dzName).join('、'); }).join('；') + '。不對的話，展開下方逐項改。' }), sb));
      }
      b.meds.forEach(function (m) {
        var single = (m.inferred || []).length === 1;
        var useTxt = (m.use || []).length ? m.use.map(function (id) { var d = dzOk.filter(function (x) { return x.id === id; })[0]; return d ? d.name : id; }).join('、') : (single ? '依字典推導' : '用途未確認');
        var li = h('li', null, h('div', { cls: 'main' }, h('div', { cls: 't', text: m.name }), h('div', { cls: 'muted', text: '用途：' + useTxt })));
        if (b.can_set_use && !single && dzOk.length) li.appendChild(seg(dzOk.map(function (d) { return { v: d.id, t: d.name }; }).concat([{ v: '不確定', t: '不確定' }]), m.use || [], function (v) {
          var cur = (m.use || []).filter(function (x) { return x !== '不確定'; }), nx = v === '不確定' ? ['不確定'] : (cur.indexOf(v) >= 0 ? cur.filter(function (x) { return x !== v; }) : cur.concat([v]));
          if (!nx.length) nx = ['不確定'];
          api('setMedUse', { personId: b.person.person_id, medId: m.med_id, use: nx }).then(function (r) { m.use = r.use === '不確定' ? ['不確定'] : r.use.split('|'); toast('已記錄用途'); renderPatient($('app')); }).catch(function (e) { toast(e.message || '失敗'); });
        }, '', m.name + '用途'));
        ml.appendChild(li);
      });
      w.appendChild(h('details', null, h('summary', { text: '現行用藥與用途（' + b.meds.length + '）' }), ml));
    }
    if (b.lexi) w.appendChild(lexiPanel(b));
    // v1.46.0 W35：貼上內容與比對結果存在草稿（重繪不清空）
    var MD = S.medDraft = (S.medDraft && S.medDraft.pid === b.person.person_id) ? S.medDraft : { pid: b.person.person_id, text: '', result: null };
    ta.value = MD.text; ta.addEventListener('input', function () { MD.text = ta.value; });
    w.appendChild(ta);
    var cmp;
    w.appendChild(cmp = h('button', { cls: 'btn ghost', type: 'button', text: '比對變更', on: { click: function () {
      api('importMeds', { personId: b.person.person_id, text: ta.value }).then(function (d) {
        MD.result = d;
        var ch = d.parsed.filter(function (m) { return m.change === '新增' || m.change === '劑量變'; }).map(function (m) { return { med_id: m.med_id, change: m.change, raw: m.raw }; })
          .concat(d.stopped.map(function (m) { return { med_id: m.med_id, change: '停用' }; }))
          .concat(d.parsed.filter(function (m) { return m.change === '無變動'; }).map(function (m) { return { med_id: m.med_id, change: '無變動', raw: m.raw }; }));
        var had = {}; (MD.changes || []).forEach(function (m) { if (m.rx) had[m.med_id] = m.rx; }); ch.forEach(function (m) { if (had[m.med_id] && m.change !== '停用') m.rx = had[m.med_id]; });
        MD.changes = ch; onSet(ch, { n: d.unparsed.length + (d.over || []).length, out: (d.outside || []).length, lines: d.unparsed.concat(d.over || []).slice(0, 10).map(function (x) { return String(x).slice(0, 60); }) });
        drawMedResult(d);
      }).catch(function (e) { fail(e, res); });
    } } }));
    function drawMedResult(d) {
        clear(res);
        // v1.46.0 W31：系統邊界明示（錯誤安心防護）＋一鍵複製學名到 Lexidrug
        var gens = d.parsed.map(function (m) { return m.name; });
        res.appendChild(h('div', { cls: 'alert mid med-boundary', role: 'note' },
          h('strong', { text: '本系統只比對院內必擋與考慮調整清單（X ' + ((d.ix_count || {}).X || 0) + ' 對、D ' + ((d.ix_count || {}).D || 0) + ' 對），未檢查其他交互作用與劑量。' }), '沒有提示不代表沒有交互作用；請以 Lexidrug 相互作用分析與腎劑量工具核對。',
          gens.length ? h('button', { cls: 'btn quiet', type: 'button', 'data-read': '1', text: '複製學名清單（' + gens.length + '）', on: { click: function () { var txt = gens.join('\n'); (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () { toast('已複製，可貼到 Lexidrug'); }).catch(function () { prompt('複製下列學名', gens.join('、')); }); } } }) : null));
        ixBlock(res, d.ix || [], null);
        res.appendChild(h('p', { cls: 'muted med-count', text: '共 ' + d.total + ' 行：辨識 ' + d.parsed.length + ' 個成分；未對照 ' + d.unparsed.length + ' 行' + (d.formulary ? '（依院內藥品手冊 ' + d.formulary.replace(/\.xls$/, '') + '）' : '') }));
        if (d.over && d.over.length) res.appendChild(h('p', { cls: 'alert high', role: 'alert', text: '超過單次上限，以下 ' + d.over.length + ' 行未處理，請分批貼上：' + d.over.slice(0, 10).join('、') + (d.over.length > 10 ? '…' : '') }));
        if (d.dups && d.dups.length) res.appendChild(h('p', { cls: 'alert mid', role: 'note', text: '同一成分出現在多行（可能重複用藥）：' + d.dups.map(function (x) { return x.name + '（' + x.lines.join('／') + '）'; }).join('；') }));
        res.appendChild(h('table', { cls: 't' }, h('tr', null, h('th', { text: '成分' }), h('th', { text: '來源行' }), h('th', { text: '變更' })), d.parsed.concat(d.stopped).map(function (m) { return h('tr', null, h('td', { text: m.name + (m.route && m.route !== '口服' ? '（' + m.route + '）' : '') + (m.in_dict === false && m.change !== '停用' ? '｜無類別衛教' : '') }, m.renal ? renalTag(m.renal) : null), h('td', { cls: 'muted', text: (m.product ? m.product + '｜' : '') + (m.via || '') }, m.confusable ? h('span', { cls: 'med-confusable', role: 'note', text: '｜易混淆：' + m.confusable + '，請核對原處方' }) : null), h('td', null, m.change === '劑量變' ? h('span', null, h('b', { text: '用法不同，請確認' }), h('br'), '上次：' + (m.was || '沒有記用法')) : m.change)); })));
        if (d.unparsed.length) res.appendChild(h('div', { cls: 'alert mid', role: 'note' }, h('p', { text: '未對照 ' + d.unparsed.length + ' 行，未帶入，請人工確認：' }), h('ul', null, d.unparsed.map(function (u) { var sg = (d.suggest || {})[u], bk = (d.blocked || {})[u]; return h('li', null, u, bk ? h('span', { cls: 'med-blocked', text: '｜不建議代換：' + bk.join('；') + '。請依原處方確認' }) : (sg ? sugPick(u, (d.suggest_x || {})[u] || sg.map(function (t) { return { text: t }; })) : null)); }))));
        if (d.outside && d.outside.length) res.appendChild(h('details', { cls: 'med-outside' }, h('summary', { text: '院內品項、不在 CareTeam 藥品字典 ' + d.outside.length + ' 行（不影響類別卡與衛教）' }), h('ul', null, d.outside.map(function (o) { return h('li', null, o.name + '：' + o.raw + (o.why.indexOf('重複') >= 0 ? '（' + o.why + '）' : ''), o.renal ? renalTag(o.renal) : null); }))));
        if (uiV3()) { var x5 = rxBox(d); if (x5) res.appendChild(x5); }
    }
    /* v2.0.0 CT-D08：醫師開的、藥局給的、他實際吃的，三樣對一下。沒問就空白，不補字 */
    function rxBox(d) {
      var L = (MD.changes || []).filter(function (m) { return m.change !== '停用'; }), nm = {}; if (!L.length) return null; d.parsed.forEach(function (m) { nm[m.med_id] = m.name; });
      var keep = function () { if (typeof saveDraft === 'function' && S.draft) { S.draft.dirty = true; saveDraft(); } }, one = function (m) {
        var li = h('li'), rx = m.rx, same = !!rx && rx.used !== undefined && rx.used === rx.ordered && rx.got === rx.ordered, diff = !!rx && !same, set = function (o) { m.rx = o; keep(); var n = one(m); li.replaceWith(n); var b = n.querySelector('[aria-pressed=true]'); if (b) b.focus(); };
        var pick = function (t, on, fn) { return h('button', { type: 'button', 'aria-pressed': String(on), text: t, on: { click: fn } }); }, src = rx && rx.src || '藥袋';
        li.appendChild(h('b', { text: nm[m.med_id] || m.med_id })); li.appendChild(h('div', { cls: 'rx5-c', role: 'group', 'aria-label': nm[m.med_id] + '，三樣一樣嗎' }, pick('照開的吃', same, function () { set(same ? undefined : { ordered: m.raw || '', got: m.raw || '', used: m.raw || '', src: src }); }), pick('不一樣', diff, function () { set(diff ? undefined : { ordered: m.raw || '', got: '', used: '', last: '', src: src }); })));
        if (diff) li.appendChild(h('div', { cls: 'rx5-f' }, [['ordered', '醫師開的'], ['got', '藥局給的'], ['used', '他實際怎麼吃']].map(function (f) { var i = h('input', { type: 'text', maxlength: '120', autocomplete: 'off' }); i.value = rx[f[0]] || ''; i.addEventListener('input', function () { rx[f[0]] = i.value.trim(); keep(); }); return h('label', null, f[1], i); })));
        if (rx) li.appendChild(h('div', { cls: 'rx5-w' }, diff ? [h('span', { text: '最後一次' }), h('div', { cls: 'rx5-c', role: 'group', 'aria-label': '最後一次什麼時候吃' }, ['今天', '昨天', '更早', '說不清楚'].map(function (t) { return pick(t, rx.last === t, function () { rx.last = rx.last === t ? '' : t; set(rx); }); }))] : null, h('span', { text: '從哪裡知道' }), h('div', { cls: 'rx5-c', role: 'group', 'aria-label': '從哪裡知道' }, ['藥袋', '本人說', '家人說', '雲端藥歷'].map(function (t) { return pick(t, src === t, function () { rx.src = t; set(rx); }); }))));
        return li;
      };
      return h('section', { cls: 'rx5', 'aria-label': '跟藥袋對一下' }, h('h3', { text: '跟藥袋對一下' }), h('p', { text: '選填。沒問到的就空著。' }), h('ul', null, L.map(one)));
    }
    w.appendChild(res);
    if (MD.result) drawMedResult(MD.result);
    // v1.32.0：HIS 帶入藥單 → 放進同一個核對框並比對（仍由使用者確認新增與停用）
    w._fill = function (text, label) { ta.value = text; w.setAttribute('data-src', label || ''); cmp.click(); w.scrollIntoView({ block: 'start' }); };
    return w;
  }
  function ptitle(b) {
    var p = b.person;
    // v1.36.2 A73-22：病人稱謂＋末四碼為頁面 H1（樣式不變）
    return h('div', { cls: 'ptitle' }, h('h1', { cls: 'pt-h1' }, h('span', { cls: 'name', text: p.title || '未填稱謂' }), ' ', h('span', { cls: 'tail', 'aria-label': '病歷號末四碼', text: p.tail })),
      h('span', { cls: 'meta', text: p.sex + '｜' + p.age_band + '｜' + b.setting + (b.episode && b.episode.readmit ? '｜30 天內再入院' : '') + (p.care_goal !== '一般' ? '｜' + p.care_goal : '') + '｜' + b.role_name + '：' + b.stage }),
      // v1.36.0 A73-07：診斷狀態與病人知情分兩段顯示，避免「未確認」一詞兩義
      h('div', { cls: 'chips' }, b.diseases.map(function (d) {
        var dx = d.status === '已確認' ? '' : '（' + d.status + '）';
        var kn = d.disclosure === '已知情' ? '' : (d.disclosure === '未知情' ? '病人不知道' : '病人知情：未問');
        return h('span', { cls: 'chip ' + (d.status === '已確認' ? 'ok' : 'warn'), 'aria-label': d.name + dx + (kn ? '，' + kn : '') }, d.name + dx, kn ? h('small', { cls: 'chip-sub', text: kn }) : null);
      })));
  }

  /* ---------- 床邊 ---------- */
  function patient(app, pid) {
    // v1.49.0 CT-F-01／F-02／F-03：先畫骨架（預留高度，減少版面位移）；8 秒仍未回應顯示說明，30 秒可重試
    var stat = h('p', { cls: 'muted', role: 'status', 'aria-live': 'polite', text: '讀取中…' });
    var skel = h('div', { cls: 'p-skeleton', 'aria-hidden': 'true' }, h('div', { cls: 'sk sk-title' }), h('div', { cls: 'sk sk-steps' }), h('div', { cls: 'sk sk-block' }), h('div', { cls: 'sk sk-block' }));
    app.appendChild(stat); app.appendChild(skel);
    var t8 = setTimeout(function () { stat.textContent = '仍在讀取：伺服器回應較慢，請稍候。'; }, 8000);
    var t30 = setTimeout(function () { clear(stat).appendChild(h('span', null, '讀取超過 30 秒。', h('button', { cls: 'btn quiet', type: 'button', text: '重試', on: { click: function () { S.b = null; route(); } } }))); }, 30000);
    var load = S.b && S.b.person.person_id === pid && S.b.role === S.me.acting_role ? Promise.resolve(S.b) : api('recomputeQueue', { personId: pid });
    var tok = routeToken();
    load.then(function (b) {
      clearTimeout(t8); clearTimeout(t30);
      if (!routeAlive(tok)) return; // A73-03：換頁後晚到的病人資料不得覆寫 S.b
      if (!S.b || S.b !== b) S.pqTri = {};
      S.b = b;
      if (!S.draft || S.draft.pid !== pid) { S.draft = newDraft(b); var saved = loadDraft(pid); if (saved) S.draft.resume = saved; }
      renderPatient(app);
    }).catch(function (e) { clearTimeout(t8); clearTimeout(t30); fail(e, app); });
  }
  function newDraft(b) {
    var prevAck = b.handover ? [] : ['S', 'B', 'A', 'R'];
    return {
      pid: b.person.person_id, openTs: Date.now(), ackStart: null, ackSeconds: 0, ack: prevAck, clicks: 0, dirty: false, idemKey: uid(),
      events: [], learnerIds: b.learners.filter(function (l) { return l.present; }).map(function (l) { return l.id; }),
      communication: '無困難', time: '一般', curiosity: b.curiosity || '一般', primary: b.primary || '', wanted: '',
      elements: {}, results: {}, added: [], commits: {}, followups: {}, overrideReason: '', nextRoles: [], nextNote: '', refer: [], nextAppt: null, readmitBarrier: '', decisions: [], medChanges: null, notDone: '',
      certainty: b.certainty || '', continuity: '', resAck: {}, residuals: [], bed: b.bed && b.bed.value || '', ward: b.place ? b.place.ward : '', dept: b.place ? b.place.dept : '', deliverSkip: {}
    };
  }
  function touch() { S.draft.clicks++; S.draft.dirty = true; }
  /* ---------- D51 病人提問（14.12、14.17：典型兩下到答案；搜尋與排序在本機） ---------- */
  /** 選項列：點選即更新按下狀態（不需重繪整張卡） */
  function liveSeg(options, value, onPick, cls, label) {
    var w = seg(options, value, function (v) { Array.prototype.forEach.call(w.querySelectorAll('button'), function (x) { x.setAttribute('aria-pressed', String(x.getAttribute('data-v') === v)); }); onPick(v); }, cls, label);
    return w;
  }
  /** 三層求助句（與單張同一套標題與配色）；related＝只展開撥 119 與立刻去急診，當天層收合 */
  function helpTiers(H, heads, collapseDay) {
    heads = heads || {};
    var tier = function (cls, head, list) { return list && list.length ? h('div', { cls: 'tier ' + cls }, h('div', { cls: 'tier-head', text: head }), h('ul', null, list.map(function (x) { return h('li', { text: x.text || x }); }))) : null; };
    var day = tier('lday', heads.lday || '當天就要處理', H.lday);
    return h('div', { cls: 'pq-help' }, tier('l119', heads.l119 || '立刻撥 119', H.l119), tier('led', heads.led || '立刻去急診', H.led),
      collapseDay && day ? h('details', null, h('summary', { text: '其他求助句（當天處理）' }), day) : day);
  }
  function pqNorm(s) { return String(s || '').replace(/\s+/g, '').toLowerCase(); }
  function pqSearch(P, q) {
    var k = pqNorm(q); if (!k) return [];
    var topicHit = {}; P.topics.forEach(function (t) { if ([t.name, t.lay].concat(t.keywords).some(function (w) { return w && (pqNorm(w).indexOf(k) >= 0 || k.indexOf(pqNorm(w)) >= 0); })) topicHit[t.id] = 1; });
    var typeHit = {}; P.qtypes.forEach(function (t) { if ([t.name].concat(t.keywords).some(function (w) { return w && (k.indexOf(pqNorm(w)) >= 0 || pqNorm(w).indexOf(k) >= 0); })) typeHit[t.id] = 1; });
    // v1.5（D55-05）同義詞：藥名、成分、院內商品名、藥品類別白話名、疾病名稱與口語名（大小寫不拘）
    var synItem = {}, synDz = {};
    (P.syn || []).forEach(function (s) { var w = pqNorm(s[0]); if (w && w.length >= 2 && (k.indexOf(w) >= 0 || (k.length >= 3 && w.indexOf(k) >= 0))) { if (s[1].indexOf('item:') === 0) synItem[s[1].slice(5)] = 1; else synDz[s[1].slice(3)] = 1; } });
    var score = function (x, fuzzy) {
      var sc = 0;
      if (pqNorm(x.ask).indexOf(k) >= 0) sc += 3;
      x.keywords.forEach(function (w) { if (w && (k.indexOf(pqNorm(w)) >= 0 || pqNorm(w).indexOf(k) >= 0)) sc += 2; });
      if (x.item_id && synItem[x.item_id]) sc += 3;
      if ((x.diseases || []).some(function (d) { return synDz[d]; })) sc += 1;
      if (fuzzy && !sc) { var best = Math.max(pqDice(k, x.ask), Math.max.apply(null, [0].concat(x.keywords.map(function (w) { return pqDice(k, w); })))); if (best >= 0.5) sc = 1 + best; }
      var direct = sc > 0 || topicHit[x.topic_id];
      if (topicHit[x.topic_id]) sc += 1; if (typeHit[x.qtype] && direct) sc += 1;
      return direct ? sc : 0;
    };
    var run = function (fuzzy) { return P.qa.filter(function (x) { return x.ask; }).map(function (x) { return { x: x, sc: score(x, fuzzy) }; }).filter(function (o) { return o.sc > 0; }).sort(function (a, b) { return b.sc - a.sc; }).slice(0, 8).map(function (o) { return o.x; }); };
    var L = run(false);
    // 錯字容錯：找不到時才用字元雙字組相似度（只比題目與關鍵字，不比答案）
    return L.length ? L : run(true);
  }
  function pqDice(a, b) {
    a = pqNorm(a); b = pqNorm(b); if (!a || !b) return 0; if (a.length < 2 || b.length < 2) return a === b ? 1 : 0;
    var bg = function (s) { var o = {}; for (var i = 0; i < s.length - 1; i++) { var g = s.substr(i, 2); o[g] = (o[g] || 0) + 1; } return o; };
    var A = bg(a), B = bg(b), inter = 0, na = a.length - 1, nb = b.length - 1;
    Object.keys(A).forEach(function (g) { if (B[g]) inter += Math.min(A[g], B[g]); });
    return 2 * inter / (na + nb);
  }
  /** v1.5（D55-05）答案狀態五類：可直接使用／需要補問／需轉介／內容未核准／資料不足 */
  function pqStatus(b, x) {
    if (!x.answer) return ['資料不足', 'st-none'];
    if (x.pilot) return ['試行・請核閱後使用', 'st-unsigned'];
    if (x.signed === false) return ['內容未核准', 'st-unsigned'];
    var d = S.draft, e = x.ask_element && (b.elements_bedside || []).filter(function (y) { return y.id === x.ask_element && y.mine && y.due; })[0];
    if (e && !(d && d.elements && d.elements[e.id] !== undefined)) return ['需要補問', 'st-ask'];
    if (x.owner && String(x.owner).split(/[|｜、,，]/).indexOf(S.me.acting_role) < 0) return ['需轉介', 'st-refer'];
    return ['可直接使用', 'st-ok'];
  }
  function pqClose() { if (S.pqMiss && S.pqMiss.length >= 2) { api('pq.miss', { word: S.pqMiss }).catch(function () { }); S.pqMiss = ''; } var o = $('pqsheet'); if (o) o.remove(); document.body.classList.remove('pq-open'); var y = S.pqScroll || 0; var f = $('pqopen'); if (f) f.focus(); window.scrollTo(0, y); }
  function pqTriKey(b, qtype, qaId, topic) { return b.person.person_id + '|' + qtype + '|' + qaId + '|' + (topic || ''); }
  function pqPrefetch(b, list) {
    S.pqTri = S.pqTri || {};
    list.reduce(function (pr, x) {
      var k = pqTriKey(b, x.qtype, x.qa_id, x.topic_id);
      if (S.pqTri[k]) return pr;
      return pr.then(function () { if (!$('pqsheet')) return; return api('pq.triage', { personId: b.person.person_id, qtype: x.qtype, qaId: x.qa_id, topicId: x.topic_id || '', text: '' }).then(function (r) { S.pqTri[k] = r; }).catch(function () { }); });
    }, Promise.resolve());
  }
  function pqOpen(b, preset) {
    var P = b.pq; if (!P) return;
    S.pqScroll = window.scrollY; S.pqOpenTs = Date.now(); S.pqMiss = '';
    var old = $('pqsheet'); if (old) old.remove();
    var body = h('div', { cls: 'pq-body' });
    var dlg = h('div', { id: 'pqsheet', cls: 'pqsheet', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'pqh' },
      h('div', { cls: 'pq-head' }, h('h2', { id: 'pqh', text: '病人問了問題' }), h('button', { cls: 'btn quiet', type: 'button', text: '回到原畫面', on: { click: pqClose } })), body);
    dlg.addEventListener('keydown', function (e) { if (e.key === 'Escape') pqClose(); });
    document.body.appendChild(dlg); document.body.classList.add('pq-open');
    if (preset) pqCard(b, body, preset); else pqHome(b, body);
    var f = dlg.querySelector('input, button'); if (f) f.focus();
  }
  /** v1.4（D52）網路不穩時的本機分流：只用病人頁已載入的已簽核答案與求助句；不新增任何內容 */
  function pqOfflineTri(b, qt, qa) {
    var owner = String(qa.owner || '').split('|')[0];
    return { route: '有內容', answer: qa.answer, offline: true, owner: owner, owner_name: roleNm(owner), will_followup: false,
      help: qt.help_first ? (b.pq.pv_help || b.pq.help) : null, heads: b.pq.heads || {}, actions: ['已照答', '轉問'], due_text: '' };
  }
  /** v1.4（D52）提問順便帶出一題相關評估：本職類、本次到期、尚未填，且每次照護最多一題 */
  function pqAskElement(b, qa) {
    var d = S.draft; if (!qa || !qa.ask_element || !d || d.pqElAsked) return null;
    var e = (b.elements_bedside || []).filter(function (x) { return x.id === qa.ask_element && x.mine && x.due && d.elements[x.id] === undefined; })[0];
    if (!e) return null;
    return h('div', { cls: 'pq-el' }, h('span', { cls: 'lab', text: '順便問一題（選填）' }), h('span', { text: e.name }),
      h('button', { cls: 'btn quiet', type: 'button', text: '去填這題', on: { click: function () {
        d.pqElAsked = qa.qa_id; touch(); pqClose(); renderPatient($('app'));
        var t = document.querySelector('[data-el="' + e.id + '"]'); if (t) { t.scrollIntoView({ block: 'center' }); var f = t.querySelector('button, input, select'); if (f) f.focus(); }
      } } }));
  }
  /* v1.4 離線待送（v1.47.0 H16 起不再新增；只為清空舊版已存於裝置的待送，仍可重送或於登出時清除）：不自動重送 */
  function pqOutKey() { return S.me ? DRAFT_PREFIX + 'pqout.' + S.me.person_id + '.' + S.me.acting_role : ''; }
  function pqOutGet() { var ls = store(), k = pqOutKey(); if (!ls || !k) return []; try { return JSON.parse(ls.getItem(k) || '[]') || []; } catch (e) { return []; } }
  function pqOutSet(L) { var ls = store(), k = pqOutKey(); if (!ls || !k) return; try { if (L.length) ls.setItem(k, JSON.stringify(L)); else ls.removeItem(k); } catch (e) { } }
  /** 不重繪整頁（保留捲動與草稿畫面），只換掉或補上病人頁頂端的待送列 */
  function pqOutRefresh(pid) { var app = curView(), old = app && app.querySelector('.pq-out'), nb = pqOutBanner(pid); if (old) old.remove(); if (nb && app) app.insertBefore(nb, app.firstChild); }
  function pqOutBanner(pid) {
    var L = pqOutGet().filter(function (o) { return o.pid === pid; }); if (!L.length) return null;
    var btn = h('button', { cls: 'btn', type: 'button', text: '重送', on: { click: function () {
      btn.disabled = true;
      L.reduce(function (p, o) { return p.then(function () { return api('pq.submit', o.payload, { idemKey: o.idemKey }).then(function () { pqOutSet(pqOutGet().filter(function (x) { return x.idemKey !== o.idemKey; })); }); }); }, Promise.resolve())
        .then(function () { toast('已全部送出'); renderPatient($('app')); }).catch(function (e) { btn.disabled = false; toast(e.code === 'NETWORK' ? '仍無法連線，資料還在這台裝置' : e.message); renderPatient($('app')); });
    } } });
    return h('div', { cls: 'alert mid pq-out', role: 'status' }, h('span', { text: '有 ' + L.length + ' 筆提問處置待送（' + L.map(function (o) { return o.action; }).join('、') + '）' }), btn);
  }
  function pqForItem(b, q) {
    if (!b.pq || !q || q.item_id === 'HELP') return [];
    var L = (b.pq.qa || []).filter(function (x) { return x.ask && x.answer; });
    var same = L.filter(function (x) { return x.item_id && x.item_id === q.item_id; });
    var topic = L.filter(function (x) { return same.indexOf(x) < 0 && q.topic_id && x.topic_id === q.topic_id; });
    return same.concat(topic).slice(0, 3);
  }
  function pqItemBtn(b, body, x) {
    return h('button', { cls: 'pq-item', type: 'button', 'data-qa': x.qa_id, on: { click: function () { pqCard(b, body, { qa: x }); } } },
      h('span', { cls: 't', text: x.ask }), h('span', { cls: 'muted', text: roleNm(String(x.owner || '').split('|')[0]) + (x.diseases && x.diseases.length ? '｜' + x.diseases.map(dzName).join('、') : '') }),
      (function () { var st = pqStatus(b, x); return h('span', { cls: 'pq-st ' + st[1], text: st[0] }); })());
  }
  function pqHome(b, body) {
    var P = b.pq; clear(body);
    var res = h('div', { cls: 'pq-res', 'aria-live': 'polite' });
    var inp = h('input', { type: 'search', id: 'pqq', 'aria-label': '搜尋病人的問題', placeholder: '打病人說的話，例如：腳腫、保健品（不要打姓名）', maxlength: '40', autocomplete: 'off', on: { input: function () {
      clear(res); var L = pqSearch(P, inp.value);
      if (!inp.value.trim()) return;
      if (!L.length) { S.pqMiss = inp.value.trim().slice(0, 20); res.appendChild(h('p', { cls: 'muted', text: '找不到相符的題目。可以從下面的問題類型轉問。' })); return; }
      S.pqMiss = '';
      res.appendChild(h('div', { cls: 'pq-list' }, L.map(function (x) { return pqItemBtn(b, body, x); })));
    } } });
    body.appendChild(h('div', { cls: 'field' }, inp)); body.appendChild(res);
    var pred = P.predict.map(function (id) { return P.qa.filter(function (x) { return x.qa_id === id; })[0]; }).filter(Boolean);
    body.appendChild(h('h3', { text: '這位病人可能會問' }));
    body.appendChild(pred.length ? h('div', { cls: 'pq-list' }, pred.map(function (x) { return pqItemBtn(b, body, x); })) : h('p', { cls: 'muted', text: '目前沒有已簽核的題目；請用下面的問題類型轉問。' }));
    // v1.36.1 A73-23：預先判斷「可能會問」的題目（選定題目、無自由文字時結果固定），點題即顯示
    pqPrefetch(b, pred.slice(0, 8));
    body.appendChild(h('h3', { text: '依問題類型' }));
    body.appendChild(h('div', { cls: 'pq-grid' }, P.qtypes.map(function (t) {
      var L = P.qa.filter(function (x) { return x.qtype === t.id && x.ask; });
      var det = h('details', { cls: 'pq-type' + (L.length ? '' : ' empty') }, h('summary', null, h('span', { text: t.name }), h('span', { cls: 'muted', text: L.length ? L.length + ' 題' : (t.boundary === '可初答' ? '轉問' : '轉主責') })));
      if (L.length) det.appendChild(h('div', { cls: 'pq-list' }, L.map(function (x) { return pqItemBtn(b, body, x); })));
      det.appendChild(h('button', { cls: 'btn quiet', type: 'button', text: '其他「' + t.name + '」的問題', on: { click: function () { pqCard(b, body, { qtype: t }); } } }));
      return det;
    })));
  }
  function pqCard(b, body, sel) {
    var P = b.pq; clear(body);
    var qt = sel.qtype || P.qtypes.filter(function (t) { return t.id === sel.qa.qtype; })[0] || {};
    var st = { text: '', topic: sel.qa ? sel.qa.topic_id : '', familiar: '', mode: b.setting === '住院' ? '住院期限' : '', date: '', tri: null };
    var back = h('button', { cls: 'btn quiet', type: 'button', text: '換一題', on: { click: function () { pqHome(b, body); } } });
    var card = h('article', { cls: 'pq-card', 'aria-live': 'polite' });
    body.appendChild(h('div', { cls: 'pq-top' }, back, h('span', { cls: 'chip', text: qt.name || '' })));
    body.appendChild(h('p', { cls: 'pq-ask', text: sel.qa ? sel.qa.ask : '其他「' + (qt.name || '') + '」的問題' }));
    if (!sel.qa) {
      body.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '主題' }), liveSeg(P.topics.filter(function (t) { return t.id !== 'TP_HELP'; }).map(function (t) { return { v: t.id, t: t.lay || t.name }; }), st.topic, function (v) { st.topic = v; }, 'wrap', '主題')));
      var ta = h('input', { type: 'text', 'aria-label': '病人或家屬怎麼說（選填，80 字內）', maxlength: '80', placeholder: '病人或家屬怎麼說（選填；不要寫姓名、電話、病歷號）', on: { change: function () { st.text = ta.value; } } });
      body.appendChild(h('div', { cls: 'field' }, ta));
      body.appendChild(h('button', { cls: 'btn', type: 'button', text: '看怎麼回答', on: { click: function () { st.text = ta.value; run(); } } }));
    }
    body.appendChild(card);
    if (b.kit && b.kit.l3 && !b.kit.hidden && sel.qa && (sel.qa.item_id || sel.qa.med_class)) {
      var cid = (b.kit.claims || []).filter(function (c) { return c.items.indexOf(sel.qa.item_id) >= 0 || (sel.qa.med_class && c.items.indexOf('MC_' + sel.qa.med_class) >= 0); }).map(function (c) { return c.id; });
      var kc = kitClaimList(b.kit, cid); if (kc) body.appendChild(h('details', { cls: 'kit' }, h('summary', { text: '臨床事實（醫事端，' + cid.length + '）' }), kc));
    }
    function run() {
      var ck = sel.qa && !st.text ? pqTriKey(b, qt.id, sel.qa.qa_id, st.topic) : '';
      if (ck && S.pqTri && S.pqTri[ck]) { st.tri = S.pqTri[ck]; draw(); return; }
      clear(card).appendChild(h('p', { cls: 'muted', role: 'status', text: '判斷中…' }));
      api('pq.triage', { personId: b.person.person_id, qtype: qt.id, qaId: sel.qa ? sel.qa.qa_id : '', topicId: st.topic, text: st.text }).then(function (r) { if (ck) (S.pqTri = S.pqTri || {})[ck] = r; st.tri = r; draw(); }).catch(function (e) {
        // v1.4（D52）：網路不穩時，已載入的題目仍可查——用病人頁已載入的答案與求助句在本機顯示；不做紅旗分流（只對自由文字），所以只限選定題目
        if (e && e.code === 'NETWORK' && sel.qa && sel.qa.answer && !st.text) { st.tri = pqOfflineTri(b, qt, sel.qa); draw(); } else fail(e, card);
      });
    }
    function draw() {
      var r = st.tri; clear(card);
      var red = r.route === '紅旗', day = r.route === '當天';
      // v1.36.0 A73-04：目前職類就是主責時，不叫他「去問自己」：改給主責提示與本病人的藥品用途句
      var mineOwner = String(r.owner || '') === S.me.acting_role;
      if (mineOwner && r.answer && /請問(藥師|醫師|護理師|營養師)/.test(r.answer)) r = Object.assign({}, r, { answer: '', owner_self: true });
      var acts = h('div', { cls: 'inline pq-acts' });
      if (red) card.appendChild(h('p', { cls: 'alert high', role: 'alert', text: '病人描述的情況可能需要立即求助，先照下面的求助句處理。' }));
      // v1.33.0 B00（WO-005／WO-006）：當天層級——先給求助句（當天層展開），可初答時再給一般答案
      if (day) card.appendChild(h('p', { cls: 'alert mid', role: 'alert', text: '病人描述的情況今天就要處理：先照下面的求助句，當天聯絡' + (r.owner_name || '主責') + '。' }));
      if ((red || day) && r.help) card.appendChild(helpTiers(r.help, r.heads, red));
      if (r.offline) card.appendChild(h('p', { cls: 'alert mid', role: 'status', text: '網路不穩：顯示的是開啟病人頁時載入的內容。按鈕會先存在這台裝置，連線後按「重送」。' }));
      if (r.owner_self || (mineOwner && !r.answer && !red && !day)) {
        var mcq = sel.qa && sel.qa.med_class ? (b.queue || []).filter(function (q) { return q.med_card && q.med_card.med_class === sel.qa.med_class; })[0] : null;
        card.appendChild(h('div', { cls: 'pq-say' }, h('span', { cls: 'lab', text: '您是這一題的主責' }),
          mcq ? h('p', { cls: 'pq-answer', text: (mcq.med_card.meds.join('、') || mcq.med_card.name) + '：' + mcq.med_card.why }) : null,
          h('p', { cls: 'pq-hint', text: '請依處方與病人狀況直接說明；說明後按「我是主責，已當面說明」。' })));
        if (r.actions.indexOf('主責已說明') < 0) r.actions = r.actions.concat(['主責已說明']);
      }
      if (r.answer) card.appendChild(h('div', { cls: 'pq-say' }, h('span', { cls: 'lab', text: '可以這樣回答' }), h('p', { cls: 'pq-answer', text: r.answer }), r.will_followup ? h('p', { cls: 'pq-next', text: '我能說到這裡，' + r.owner_name + (P.texts.will_reply || '會再和您說明') + '。' }) : null));
      // v1.2.2（三視窗複審 CW01-014）：接球句是承諾，只在「轉問」已寫入（有主責、期限、逾期保底）後才給醫事人員說出
      else if (r.catch_text && !red && !day && !mineOwner) card.appendChild(h('div', { cls: 'pq-say' }, h('span', { cls: 'lab', text: r.route === '不代答' || r.route === '知情' ? '這一題由' + r.owner_name + '回答' : '目前沒有可直接回答的內容' }), h('p', { cls: 'pq-hint', text: '請按「轉問' + r.owner_name + '」，送出後畫面會給您要告訴病人的話。主責本人可當面說明。' })));
      if (red || day) card.appendChild(acts);
      if (r.help && !red && !day) card.appendChild(helpTiers(r.help, r.heads, false));
      if (r.answer && !red && !day) { var chip = pqAskElement(b, sel.qa); if (chip) card.appendChild(chip); }
      if (r.answer && (sel.qa && sel.qa.limit || r.due_text)) card.appendChild(h('p', { cls: 'pq-staff' }, h('span', { cls: 'chip', text: '醫事端' }), ' ' + [sel.qa && sel.qa.limit ? '說到哪：' + sel.qa.limit : '', '轉問期限：' + r.due_text].filter(Boolean).join('｜')));
      if (sel.qa && (sel.qa.pro.length || sel.qa.sources.length)) card.appendChild(h('details', { cls: 'pq-pro' }, h('summary', { text: '專業要點與依據（醫事端）' }),
        sel.qa.pro.length ? h('ul', null, sel.qa.pro.map(function (x) { return h('li', { text: x }); })) : null,
        h('div', { cls: 'muted', text: '建議強度：' + (sel.qa.strength || '未分級') + (sel.qa.loc ? '｜' + sel.qa.loc : '') }),
        h('div', null, sel.qa.sources.map(function (s) { return h('div', { cls: 'muted', text: s.label + (s.verified ? '' : '【未經查證】') }); }))));
      else if (sel.qa && P.undisclosed) card.appendChild(h('p', { cls: 'muted', text: '病人尚未確認知道診斷：專業要點不在這裡顯示，請在病人不在場時看焦點卡。' }));
      var faqs = st.faqs = (P.faq || []).filter(function (f) { return (f.qtype && f.qtype === qt.id) && (!f.topic_id || f.topic_id === st.topic) || (sel.qa && f.med_class && f.med_class === sel.qa.med_class); });
      if (faqs.length && !P.undisclosed) card.appendChild(h('details', { cls: 'pq-pro' }, h('summary', { text: '院內問答（醫事端參考，' + faqs.length + ' 則）' }), faqs.map(function (f) { return h('div', { cls: 'faq-row' }, h('b', { text: f.q }), h('div', { text: f.a }), h('div', { cls: 'muted', text: f.role_name + '｜' + f.sources.map(function (s) { return s.label; }).join('、') + '｜' + f.loc }), h('div', { cls: 'muted', text: '不要照念給病人；病人端只說上面那句。' })); })));
      var mine = String(r.owner || '') === S.me.acting_role;
      st.familiar = mine ? st.familiar : '非本職類';
      if (mine) card.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '這題對您（選填，只有您與指導者看得到）' }), liveSeg(['本職類熟', '本職類不熟'], st.familiar, function (v) { st.familiar = v; }, '', '熟悉度')));

      if (r.actions.indexOf('已照答') >= 0) acts.appendChild(h('button', { cls: 'btn', type: 'button', text: '已照這句回答', on: { click: function () { submit('已照答'); } } }));
      if (r.actions.indexOf('依求助句') >= 0) acts.appendChild(h('button', { cls: 'btn danger', type: 'button', text: '依求助句處理', on: { click: function () { submit('依求助句'); } } }));
      if (r.actions.indexOf('主責已說明') >= 0) acts.appendChild(h('button', { cls: 'btn', type: 'button', text: '我是主責，已當面說明', on: { click: function () { submit('主責已說明'); } } }));
      if (r.actions.indexOf('轉問') >= 0 && !mineOwner) acts.appendChild(h('button', { cls: 'btn' + (r.actions.length > 1 ? ' quiet' : ''), type: 'button', text: '轉問' + r.owner_name, on: { click: function () { if (b.setting === '住院') submit('轉問'); else drawReply(); } } }));
      acts.appendChild(h('button', { cls: 'btn quiet', type: 'button', text: '問同職類', title: '送到本職類群組，只帶主題與問題類型，不帶病人', on: { click: function () {
        var topicName = (P.topics.filter(function (t) { return t.id === st.topic; })[0] || {}).name || '';
        var txt = '［病人提問，不含病人資訊］' + (qt.name || '') + (topicName ? '／' + topicName : '') + (sel.qa ? '：' + sel.qa.ask : '') + '。有人熟悉嗎？';
        api('group.send', { groupId: 'ROLE:' + S.me.acting_role, type: '提問', text: txt }).then(function () { toast('已送到本職類群組'); }).catch(fail);
      } } }));
      if (!red && !day) card.appendChild(acts);
    }
    function drawReply() {
      var box = h('div', { cls: 'panel pq-reply' }, h('h3', { text: '和病人約好的回覆方式' }));
      var nextAppt = (b.appts && b.appts.upcoming || [])[0];
      var date = h('input', { type: 'date', 'aria-label': '回覆日期', min: ymdLocal(new Date()), value: nextAppt ? nextAppt.date : '' });
      box.appendChild(liveSeg(['下次回診', '約定電話', '病人自己來問'], st.mode, function (v) { st.mode = v; drawReplyRest(); }, '', '回覆方式'));
      var rest = h('div'); box.appendChild(rest);
      function drawReplyRest() {
        clear(rest);
        if (st.mode === '下次回診' || st.mode === '約定電話') rest.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: st.mode === '下次回診' ? '下次回診日' : '約好打電話的日期' }), date));
        if (st.mode) rest.appendChild(h('button', { cls: 'btn', type: 'button', text: '轉問並告訴病人', on: { click: function () { st.date = date.value; submit('轉問'); } } }));
      }
      card.appendChild(box); var f = box.querySelector('button'); if (f) f.focus();
    }
    function submit(action) {
      var payload = { personId: b.person.person_id, qtype: qt.id, qaId: sel.qa ? sel.qa.qa_id : '', topicId: st.topic, text: st.text, action: action, familiar: st.familiar, replyMode: action === '轉問' ? st.mode : '', replyDate: st.date, seconds: Math.round((Date.now() - (S.pqOpenTs || Date.now())) / 1000), faqShown: !!(st.faqs && st.faqs.length) };
      // v1.4：每次按下給一把防重複鍵；重送沿用同一把，伺服器只記一次
      var key = uid();
      (function send() { api('pq.submit', payload, { idemKey: key })
        .then(function (r) {
          clear(card);
          if (action === '已照答' && st.tri && st.tri.answer) (S.pqAnswered = S.pqAnswered || []).push({ pid: b.person.person_id, answer: st.tri.answer });
          var fam = st.familiar && st.familiar !== '非本職類' ? '（自評：' + st.familiar + '）' : '';
          card.appendChild(h('p', { cls: 'alert info', role: 'status', text: action === '已照答' ? '已記錄：您照這句回答了' + fam + '。' + (r.pq.task_id ? '已自動轉介' + r.owner_name + '，會出現在對方的待辦。' : '') + '單張會印在「您問的問題」。'
            : action === '主責已說明' ? '已記錄：您以主責身分當面說明，這題已結案。'
            : action === '依求助句' ? '已記錄求助處理。需要時請通報事件。'
            : '已轉問' + r.owner_name + fam + '。回覆後，下一位見到病人的人會在病人頁最上方看到。' }));
          if (action === '轉問') card.appendChild(h('div', { cls: 'pq-say' }, h('span', { cls: 'lab', text: '告訴病人' }), h('p', { cls: 'pq-answer', text: [r.catch_text, r.reply_text].filter(Boolean).join('') })));
          card.appendChild(h('button', { cls: 'btn', type: 'button', text: '回到原畫面', on: { click: function () { pqClose(); S.b.pq.open = (S.b.pq.open || []).concat(r.pq.status === '待回覆' ? [r.pq] : []); renderPatient($('app')); } } }));
          var f = card.querySelector('button'); if (f) f.focus();
        }).catch(function (e) {
          if (!(e && e.code === 'NETWORK')) { toast(e.message); return; }
          // v1.47.0 H16（Fu 醫師簽核之 H 分冊；依 D28「不做離線儲存」）：離線不存裝置，只留在本頁記憶體；恢復連線後以同一冪等鍵重試
          clear(card);
          card.appendChild(h('p', { cls: 'alert mid', role: 'status', text: '網路不通：這筆「' + action + '」尚未送出，也不會存在這台裝置。恢復連線後按「重試送出」；關閉此畫面即放棄。' + (action === '轉問' ? '還沒有回覆約定，先不要答應病人回覆日期。' : '') }));
          card.appendChild(h('button', { cls: 'btn', type: 'button', text: '重試送出', on: { click: function () { send(); } } }));
          card.appendChild(h('button', { cls: 'btn quiet', type: 'button', text: '放棄並回到原畫面', on: { click: function () { pqClose(); renderPatient($('app')); } } }));
        }); })();
    }
    if (sel.qa) run();
  }
  /** v1.5.0 B01：醫事端職類卡（我的職類卡）與臨床事實；只讀，不記錄任何衛教 */
  function kitClaimList(K, ids) {
    var by = {}; (K.claims || []).forEach(function (c) { by[c.id] = c; });
    var L = ids.map(function (i) { return by[i]; }).filter(Boolean); if (!L.length) return null;
    return h('ul', { cls: 'kit-claims' }, L.map(function (c) {
      return h('li', null, h('span', { cls: 'chip' + (c.signed ? '' : ' warn'), text: c.facet + (c.pilot ? '・試行（待簽核）' : (c.signed ? '' : '・內容未核准')) }), h('span', { text: ' ' + c.text }),
        h('div', { cls: 'hint', text: '強度 ' + c.strength + '｜' + c.loc + (c.not_for ? '｜不適用：' + c.not_for : '') + (c.tw ? '｜台灣適用性：' + c.tw : '') }));
    }));
  }
  function kitPanel(b) {
    var K = b.kit; if (!K) return null;
    var box = h('details', { cls: 'kit noprint' }, h('summary', { text: '我的職類卡' + (K.cards && K.cards.length ? '（' + K.cards.length + '）' : '') }));
    if (K.hidden) { box.appendChild(h('p', { cls: 'muted', text: K.reason })); return box; }
    if (K.undisclosed) box.appendChild(h('p', { cls: 'alert mid', role: 'note', text: '病人尚未知情：' + K.undisclosed.join('、') + '。本區為醫事端內容，請勿讓病人看；單張與「給病人看」不會出現病名。' }));
    if (!K.cards.length) box.appendChild(h('p', { cls: 'muted', text: '本職類在本病人現有疾病沒有已核准的工作卡。' }));
    K.cards.forEach(function (k) {
      var art = h('article', { cls: 'kit-card' }, h('h3', { text: k.disease_name + '｜' + k.triage + (k.pilot ? '（試行，待簽核）' : (k.signed ? '' : '（內容未核准）')) }));
      // v1.16.0：實質能力欄；空白者標「待補」
      [['必要輸入', k.need || (k.triage !== '僅辨識轉介' ? '（待補）' : '')], ['判斷邊界', k.boundary || (k.triage !== '僅辨識轉介' ? '（待補）' : '')], ['轉介時機', k.when || (k.triage === '僅辨識轉介' ? '（待補）' : '')], ['交接資料', k.handoff || (k.triage === '僅辨識轉介' ? '（待補）' : '')]].forEach(function (x) { if (x[1]) art.appendChild(h('p', { cls: /待補/.test(x[1]) ? 'muted' : '' }, h('b', { text: x[0] + '：' }), h('span', { text: x[1] }))); });
      [['先問', k.ask], ['先做', k.act], ['轉介', k.refer], ['追蹤升級', k.follow]].forEach(function (x) { if (x[1]) art.appendChild(h('p', null, h('b', { text: x[0] + '：' }), h('span', { text: x[1] }))); });
      if (k.say_items.length) art.appendChild(h('p', { cls: 'hint', text: '怎麼說：用已核准的衛教項目——' + k.say_items.map(function (x) { return x.title; }).join('；') }));
      var cl = kitClaimList(K, k.claims); if (cl) art.appendChild(h('details', null, h('summary', { text: '依據（臨床事實 ' + k.claims.length + '）' }), cl));
      box.appendChild(art);
    });
    if (K.specs && K.specs.length) box.appendChild(h('details', null, h('summary', { text: '共病衝突規格（' + K.specs.length + '）' }), h('ul', null, K.specs.map(function (x) {
      return h('li', null, h('b', { text: x.title }), h('div', { text: '衝突：' + x.conflict }), h('div', { text: '替代：' + x.alt }), h('div', { text: '責任：' + x.owner + '｜例外：' + x.exception }), h('div', { cls: 'hint', text: '需要資料：' + x.need }));
    }))));
    if (K.l3) { var all = (K.claims || []).map(function (c) { return c.id; }); var cl = kitClaimList(K, all); if (cl) box.appendChild(h('details', null, h('summary', { text: '臨床事實（本病人疾病，全部 ' + all.length + '）' }), cl)); }
    return box;
  }
  /** 承接：病人的提問待回覆／待告知（14.2 閉環） */
  function pqOpenPanel(b) {
    var L = (b.pq && b.pq.open) || [], R = (b.pq && b.pq.recent) || []; if (!L.length && !R.length) return null;
    var name = function (x) { var q = b.pq.qa.filter(function (y) { return y.qa_id === x.qa_id; })[0]; var t = b.pq.qtypes.filter(function (y) { return y.id === x.qtype; })[0]; return ((q && q.ask) || ((t ? t.name : x.qtype) + (x.text ? '：' + x.text : ''))) + (x.asker === '照顧者' ? '（照顧者提問）' : ''); }; // v1.34.1 C-D13
    var recentBox = R.length ? h('div', null, h('ul', null, R.map(function (x) { return h('li', null, name(x), h('span', { cls: 'muted', text: '｜' + x.by_role_name + ' ' + String(x.ts).slice(5, 10) + ' ' + x.status })); }))) : null;
    if (!L.length) return h('details', { cls: 'panel pq-recent' }, h('summary', { text: '病人上次問過（' + R.length + '）' }), recentBox);
    return h('section', { cls: 'panel pq-open', 'aria-label': '病人的提問' }, h('h2', { text: '病人問過、還沒告訴病人（' + L.length + '）' }), h('ul', { cls: 'list' }, L.map(function (x) {
      var li = h('li', null, h('div', { cls: 'main' }, h('div', { cls: 't', text: name(x) }),
        x.reply ? h('p', { cls: 'pq-reply-text' }, h('b', { text: x.reply.role + (x.reply.name ? ' ' + x.reply.name : '') + ' 回覆：' }), x.reply.text) : null,
        h('div', { cls: 'muted', text: (x.status === '已回覆' ? '請告訴病人' : '等' + roleNm(x.owner) + '回覆') + (x.due ? '｜期限 ' + x.due.slice(5) : '') + (x.overdue ? '（已逾期）' : '') })));
      if (x.status === '已回覆') { var tbv = { v: '' }; li.appendChild(h('div', { cls: 'pq-told' }, h('span', { cls: 'lab', text: '告知後請病人說一次（選填）' }), liveSeg(['通過', '提示後通過', '未通過'], '', function (v) { tbv.v = tbv.v === v ? '' : v; }, '', '告知後教回（選填）'),
        h('button', { cls: 'btn', type: 'button', text: '已告訴病人', on: { click: function () { api('pq.told', { personId: b.person.person_id, pqId: x.pq_id, how: b.setting === '電訪' ? '電話' : '當面', tb: tbv.v }).then(function () { b.pq.open = b.pq.open.filter(function (y) { return y.pq_id !== x.pq_id; }); toast('已結案'); renderPatient($('app')); }).catch(fail); } } }))); }
      return li;
    })), recentBox ? h('details', null, h('summary', { text: '病人上次問過' }), recentBox) : null);
  }
  function renderPatientView(app, b, d) {
    document.body.classList.add('pview');
    var back = h('button', { cls: 'btn', type: 'button', id: 'pvoff', text: '回到專業畫面', on: { click: function () { S.pview = null; document.body.classList.remove('pview'); renderPatient($('app')); window.scrollTo(0, S.pvScroll || 0); } } });
    var wrap = h('section', { cls: 'pv', 'aria-label': '給病人看的畫面' }, h('div', { cls: 'pv-head' }, h('h1', { text: (b.person.title || '') + '，今天的重點' }), back));
    var cards = b.queue.filter(function (q) { return q.item_id !== 'HELP' && q.patient && (q.patient.core || q.patient.keypoint || q.patient.text); });
    // v1.36.2 A73-30：病人看得到自己的進度（三格；不用動畫、不用表情符號）
    var cm = d && d.commits ? Object.keys(d.commits).map(function (k) { return d.commits[k]; }).filter(Boolean)[0] : '';
    wrap.appendChild(h('div', { cls: 'pv-progress', role: 'group', 'aria-label': '您的進度' },
      h('div', { cls: 'pvp' }, h('b', { text: String(b.progress ? b.progress.known : 0) }), h('span', { text: '已經會的' })),
      h('div', { cls: 'pvp' }, h('b', { text: String(cards.length) }), h('span', { text: '今天學的' })),
      h('div', { cls: 'pvp' }, h('b', { text: '1' }), h('span', { text: cm ? '回家做：' + (typeof cm === 'string' ? cm : (cm.text || '')) : '回家做的事，等一下一起決定' }))));
    // VR12-8：說明句以重點開頭時只印一次
    if (cards.length) wrap.appendChild(h('ol', { cls: 'pv-list' }, cards.map(function (q) {
      var core = q.patient.core || q.patient.keypoint, txt = q.patient.text || '';
      var lead = String(core).replace(/[。！？]$/, '').slice(0, 6);
      if (txt && lead && txt.indexOf(lead) === 0) return h('li', null, h('p', { cls: 'pv-core', text: txt }));
      return h('li', null, h('p', { cls: 'pv-core', text: core }), txt ? h('p', { text: txt }) : null);
    })));
    var H = b.pq && (b.pq.pv_help || b.pq.help);
    if (H && (H.l119.length || H.led.length || H.lday.length)) wrap.appendChild(h('div', { cls: 'pv-help' }, h('h2', { text: '什麼時候要求助' }), helpTiers(H, b.pq.heads, false)));
    var asked = (S.pqAnswered || []).filter(function (x) { return x.pid === b.person.person_id && x.answer; });
    if (asked.length) wrap.appendChild(h('div', { cls: 'pv-asked' }, h('h2', { text: '您問的問題' }), h('ul', null, asked.map(function (x) { return h('li', { text: x.answer }); }))));
    app.appendChild(wrap);
    setBar(null);
    back.focus();
  }

  /* ---------- B35 院內問答庫（醫事端參考；上架須來源已查證、依據定位、作者具名、同職類另一人複閱、到期重審） ---------- */
  function faqPanel(gid) {
    var box = h('section', { cls: 'panel faq', 'aria-labelledby': 'faqh' }, h('h2', { id: 'faqh', text: '院內問答庫（本職類）' }), h('p', { cls: 'muted', text: '醫事端參考，不會印在單張、不會出現在給病人看的畫面。上架須來源已查證並寫明依據位置，再由同職類另一位同仁複閱；到期須重審。' }));
    var body = h('div'); box.appendChild(body);
    api('faq.list', {}).then(function (F) {
      var v = { src: '' };
      var q = h('input', { type: 'text', id: 'faqq', maxlength: '80', 'aria-label': '問題' });
      var a = h('textarea', { id: 'faqa', maxlength: '300', 'aria-label': '回答' });
      var loc = h('input', { type: 'text', id: 'faql', maxlength: '120', 'aria-label': '依據定位（章節、條號或頁碼）' });
      var sel = h('select', { 'aria-label': '來源（已查證）', on: { change: function () { v.src = sel.value; } } }, [h('option', { value: '', text: '選來源（只列已查證）' })].concat(F.sources.map(function (x) { return h('option', { value: x.id, text: x.label }); })));
      body.appendChild(h('h3', { text: '新增問答' }));
      body.appendChild(h('div', { cls: 'field' }, h('label', { for: 'faqq', text: '問題（80 字內，不談個別病人）' }), q));
      body.appendChild(h('div', { cls: 'field' }, h('label', { for: 'faqa', text: '回答（300 字內）' }), a));
      body.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '來源' }), sel));
      body.appendChild(h('div', { cls: 'field' }, h('label', { for: 'faql', text: '依據定位' }), loc));
      body.appendChild(h('button', { cls: 'btn', type: 'button', text: '送同職類複閱', on: { click: function () { api('faq.propose', { q: q.value, a: a.value, sourceIds: v.src, loc: loc.value, fromMsg: S.faqFrom || '' }).then(function () { toast('已送複閱'); S.faqFrom = null; clear(body); box.replaceWith(faqPanel(gid)); }).catch(fail); } } }));
      if (F.pending.length) { body.appendChild(h('h3', { text: '待複閱（' + F.pending.length + '）' })); body.appendChild(h('ul', { cls: 'list' }, F.pending.map(function (x) {
        return h('li', null, h('div', { cls: 'main' }, h('div', { cls: 't', text: x.q }), h('div', { text: x.a }), h('div', { cls: 'muted', text: x.author + '｜' + x.sources.map(function (s) { return s.label; }).join('、') + '｜' + x.loc })),
          x.mine ? h('span', { cls: 'muted', text: '等他人複閱' }) : h('div', { cls: 'inline' }, ['上架', '退回'].map(function (act) { return h('button', { cls: 'btn quiet', type: 'button', text: act === '上架' ? '複閱通過，上架' : '退回', on: { click: function () { api('faq.review', { faqId: x.id, action: act }).then(function () { toast(act === '上架' ? '已上架' : '已退回'); box.replaceWith(faqPanel(gid)); }).catch(fail); } } }); })));
      }))); }
      var mineLive = F.live.filter(function (x) { return x.role === S.me.acting_role; });
      if (mineLive.length) { body.appendChild(h('h3', { text: '已上架（' + mineLive.length + '）' })); body.appendChild(h('ul', { cls: 'list' }, mineLive.map(function (x) { return h('li', null, h('div', { cls: 'main' }, h('div', { cls: 't', text: x.q }), h('div', { text: x.a }), h('div', { cls: 'muted', text: '作者 ' + x.author + '、複閱 ' + x.reviewer + '｜到期 ' + x.expires }))); }))); }
    }).catch(function (e) { fail(e, body); });
    return box;
  }
  /* ---------- UXA3 暫停與繼續（14.20）：草稿存本機，綁使用者、病人；只存點選與項目代碼，不存自由文字與識別資料 ---------- */
  var DRAFT_PREFIX = 'careteam.draft.';
  var DRAFT_KEEP = ['ack', 'events', 'learnerIds', 'communication', 'time', 'curiosity', 'overrideReason', 'nextRoles', 'readmitBarrier', 'notDone', 'certainty', 'continuity', 'medMiss'];
  function draftKey(pid) { return S.me ? DRAFT_PREFIX + S.me.person_id + '.' + S.me.acting_role + '.' + pid : ''; }
  function store() { try { var ls = window.localStorage; var k = '__ct_t'; ls.setItem(k, '1'); ls.removeItem(k); return ls; } catch (e) { return null; } }
  function saveDraft() {
    var d = S.draft, ls = store(), k = d && draftKey(d.pid); if (!ls || !k || !d.dirty || d.resume) return;
    var o = { v: 1, ts: Date.now(), openTs: d.openTs, clicks: d.clicks, idemKey: d.idemKey, results: {}, commits: Object.keys(d.commits), deliverSkip: Object.keys(d.deliverSkip), refer: (d.refer || []).map(function (r) { return { to_role: r.to_role, reason: r.reason }; }), elements: {} };
    DRAFT_KEEP.forEach(function (f) { o[f] = d[f]; });
    Object.keys(d.results).forEach(function (x) { var r = d.results[x]; if (r.tb_result) o.results[x] = { learner_id: r.learner_id, item_id: r.item_id, variant_id: r.variant_id, tb_result: r.tb_result, tb_mode: r.tb_mode, barrier: r.barrier || '', fail_reason: r.fail_reason || '', direct: r.direct }; });
    Object.keys(d.elements).forEach(function (x) { var v = d.elements[x]; o.elements[x] = v && typeof v === 'object' ? String(v.value) : String(v); });
    if ((d.medChanges || []).length) o.medChanges = d.medChanges.map(function (m) { return { med_id: m.med_id, change: m.change }; }); try { if ((d.medChanges || []).length) sessionStorage.setItem('ct.v3d.med.' + d.pid, JSON.stringify(d.medChanges)); } catch (e1) { }
    try { ls.setItem(k, JSON.stringify(o)); } catch (e) { /* 儲存空間不可用時不影響送出 */ }
  }
  function loadDraft(pid) {
    var ls = store(), k = draftKey(pid); if (!ls || !k) return null;
    try { var o = JSON.parse(ls.getItem(k) || 'null'); if (!o || o.v !== 1) return null; if (Date.now() - o.ts > ((S.info && S.info.session_hours) || 12) * 3600000) { ls.removeItem(k); return null; } return o; } catch (e) { return null; }
  }
  function dropDraft(pid) { var ls = store(), k = draftKey(pid); if (ls && k) try { ls.removeItem(k); } catch (e) { } }
  /** V12-14：登入時清掉不屬於本人或逾時的草稿 */
  function sweepDrafts() { var ls = store(); if (!ls || !S.me) return; var mine = DRAFT_PREFIX + S.me.person_id + '.', maxMs = ((S.info && S.info.session_hours) || 12) * 3600000; try { Object.keys(ls).filter(function (k) { return k.indexOf(DRAFT_PREFIX) === 0; }).forEach(function (k) { var o = null; try { o = JSON.parse(ls.getItem(k)); } catch (e) { } if (k.indexOf(mine) !== 0 || !o || Date.now() - o.ts > maxMs) ls.removeItem(k); }); } catch (e) { } }
  /* 共用電腦：30 分鐘沒有動作就登出。還沒送出的答案留在這個分頁，同一個人兩小時內登入接得回來，別人登入看不到 */
  var idleAt = Date.now(); ['pointerdown', 'keydown', 'touchstart', 'wheel'].forEach(function (k) { document.addEventListener(k, function () { idleAt = Date.now(); }, { passive: true, capture: true }); });
  setInterval(function () { if (!S.me || !S.session || Date.now() - idleAt < 1800000) return; S.session = ''; sessKeep(''); S.me = null; S.b = null; S.draft = null; if (window.CTV3) CTV3.reset(); showLogin('30 分鐘沒有動作，已登出。還沒送出的答案留著，請同一個人登入接回來。'); }, 30000);
  function dropAllDrafts() { try { Object.keys(sessionStorage).filter(function (k) { return k.indexOf('ct.v3d.') === 0; }).forEach(function (k) { sessionStorage.removeItem(k); }); } catch (e0) { } var ls = store(); if (!ls) return; try { Object.keys(ls).filter(function (k) { return k.indexOf(DRAFT_PREFIX) === 0; }).forEach(function (k) { ls.removeItem(k); }); } catch (e) { } }
  /** 把本機草稿套回目前名單：名單已變者保留仍在名單上的結果，回報被略過的數目 */
  function restoreDraft(b, o) {
    var d = newDraft(b); var keys = {}; b.queue.concat(b.alternatives || []).forEach(function (q) { keys[q.learner_id + '|' + q.item_id] = q; });
    var dropped = 0;
    DRAFT_KEEP.forEach(function (f) { if (o[f] !== undefined) d[f] = o[f]; });
    d.openTs = o.openTs || d.openTs; d.clicks = o.clicks || 0; d.idemKey = o.idemKey || d.idemKey; d.dirty = true;
    Object.keys(o.results || {}).forEach(function (k) { if (keys[k]) d.results[k] = o.results[k]; else dropped++; });
    (o.commits || []).forEach(function (k) { var q = keys[k]; if (q && q.variant && q.variant.commit) d.commits[k] = { learner_id: q.learner_id, item_id: q.item_id, text: q.variant.commit }; });
    (o.deliverSkip || []).forEach(function (k) { d.deliverSkip[k] = 1; });
    d.refer = o.refer || []; d.elements = o.elements || {}; var mr = null; try { mr = JSON.parse(sessionStorage.getItem('ct.v3d.med.' + d.pid) || 'null'); } catch (e2) { } /* 藥單原文只留在這個分頁；換了分頁就要重新核對，不拿少了用法的那一份送出 */ if (o.medChanges && mr) d.medChanges = mr;
    d.restored = { dropped: dropped };
    return d;
  }
  /* ---------- D49 收件匣輪詢（無推播；網頁開著時每 60 秒） ---------- */
  var pollTimer = null;
  function setBadge(href, n, label) { var b = document.querySelector('[data-badge="' + href + '"]'); if (!b) return; b.hidden = !n; b.textContent = n ? String(n) : ''; b.setAttribute('aria-label', n ? n + ' ' + label : ''); }
  function pollInbox() {
    if (!S.session || document.hidden) return;
    api('msg.inbox', {}).then(function (d) { S.inbox = d; setBadge('#/', d.need_reply.length, '則留言待回'); setBadge('#/groups', d.groups_unread, '則群組未讀'); }).catch(function () {});
  }
  function startPoll() { if (pollTimer) return; pollInbox(); pollTimer = setInterval(pollInbox, (CFG.pollSeconds || 60) * 1000); }
  /* ---------- D49 病人對話串（側欄） ---------- */
  /** VR11-10：承接區「給我的留言」與對話串同一狀態：在對話串處理後同步本機資料 */
  function syncForMe(id, st) { var b = S.b; if (!b || !b.messages_for_me) return; b.messages_for_me.forEach(function (m) { if (m.id === id) { m.taken = st; m.need_reply = false; } }); }
  function threadPanel(b) {
    var pid = b.person.person_id, box = h('div', { cls: 'panel thread', id: 'thread' });
    var list = h('div', { cls: 'tl', role: 'log', 'aria-live': 'polite', 'aria-label': '對話串' });
    var v = S.threadDraft && S.threadDraft.pid === pid ? S.threadDraft : (S.threadDraft = { pid: pid, type: '知會', toRole: null, text: '', ref: null });
    box.appendChild(h('h3', { text: '對話串' }));
    box.appendChild(h('p', { cls: 'hint', text: '急事請直接打電話。不要寫姓名與病歷號；留言不會寫進病歷。' }));
    box.appendChild(list);
    var comp = h('div', { cls: 'composer' });
    box.appendChild(comp);
    var draw = function (d) {
      S.thread = d; S.threadAt = Date.now();
      clear(list);
      // M12 醫師摘要（由紀錄計算，不是留言）
      var sm = d.summary;
      if (sm && (sm.roles.length || sm.fails.length || sm.pending.length)) list.appendChild(h('div', { cls: 'thread-sum', role: 'note', 'aria-label': '30 秒摘要' },
        h('div', { cls: 'lab', text: '30 秒摘要（近 14 天，由紀錄計算）' }),
        sm.roles.length ? h('ul', null, sm.roles.map(function (r) { return h('li', { text: r.role + ' ' + String(r.last_ts).slice(5, 10) + '：' + r.items.join('、') }); })) : h('div', { cls: 'muted', text: '近 14 天沒有教學紀錄' }),
        sm.fails.length ? h('div', null, h('b', { text: '未通過：' }), sm.fails.join('、')) : null,
        sm.pending.length ? h('div', null, h('b', { text: '待決：' }), sm.pending.join('；')) : null));
      if (!d.items.length) list.appendChild(h('p', { cls: 'muted', text: '還沒有留言。' }));
      // UX11-5：系統事件與系統訊息收進可展開的「系統紀錄」，人寫的留言不被淹沒
      var evs = d.items.slice(-40).filter(function (x) { return x.kind === 'event' || x.type === '系統'; });
      if (evs.length) list.appendChild(h('details', { cls: 'evlog' }, h('summary', { text: '系統紀錄（' + evs.length + '）' }), h('ul', null, evs.map(function (x) { return h('li', { cls: 'muted', text: String(x.ts).slice(5, 16).replace('T', ' ') + '　' + (x.kind === 'event' ? x.text : x.text) }); }))));
      d.items.slice(-40).forEach(function (x) {
        if (x.kind === 'event' || x.type === '系統') return;
        var cls = 'bub' + (x.mine ? ' mine' : '') + (x.type === '系統' ? ' sys' : '') + (x.unread ? ' unread' : '') + (x.recalled ? ' recalled' : '');
        var meta = h('span', null, h('span', { cls: 'nw', text: x.mine ? x.from_role + '（我）' : x.from_role }), x.mine || !x.from_name ? '' : h('span', { cls: 'nw', text: ' ' + x.from_name }), x.to_role_name ? h('span', { cls: 'nw', text: ' → ' + (x.to_role_name === x.from_role ? '本職類' : x.to_role_name) }) : null, '｜' + String(x.ts).slice(5, 16).replace('T', ' '));
        var bub = h('div', { cls: cls }, h('div', { cls: 'meta' }, h('span', { cls: 'chip', text: x.recalled ? '已收回' : x.type }), x.need_reply && !x.recalled ? h('span', { cls: 'chip ' + (x.closed || x.converted ? 'ok' : 'warn'), text: x.converted ? '已承接' : x.closed ? '已回' : '待回' }) : null, ' ', meta), x.ref ? h('div', { cls: 'ref', text: '引用：' + (x.ref.label || x.ref.key) }) : null, h('div', { cls: 'txt', text: x.recalled ? '（已收回）' : x.text }));
        if (x.status) bub.appendChild(h('div', { cls: 'muted', text: x.status }));
        if (!x.mine && x.type === '請協助' && !x.closed && !x.converted && (!x.to_role || x.to_role === S.me.acting_role)) {
          var dd = h('input', { type: 'date', 'aria-label': '承接期限' }), why = h('div');
          bub.appendChild(h('div', { cls: 'inline' }, dd, h('button', { cls: 'btn quiet', type: 'button', text: '承接', on: { click: function () { api('msg.respond', { personId: pid, msgId: x.id, action: '承接', due: dd.value }).then(function (nd) { syncForMe(x.id, '已承接'); S.thread = nd; S.threadAt = Date.now(); renderPatient($('app')); }).catch(fail); } } }),
            h('button', { cls: 'btn quiet', type: 'button', text: '退回', on: { click: function () { clear(why).appendChild(seg(S.info.enums.HANDOFF_REJECT, null, function (r) { api('msg.respond', { personId: pid, msgId: x.id, action: '退回', reason: r }).then(function (nd) { syncForMe(x.id, '已退回'); S.thread = nd; S.threadAt = Date.now(); renderPatient($('app')); }).catch(fail); }, '', '退回原因')); } } })), why);
        }
        if (!x.mine && x.need_reply && !x.closed) bub.appendChild(h('button', { cls: 'btn quiet', type: 'button', text: '回覆', on: { click: function () { v.replyTo = x.id; v.type = '回報完成'; v.toRole = x.from_role_id; drawComp(d); comp.querySelector('textarea').focus(); } } }));
        if (x.mine && !x.recalled && x.type !== '系統') bub.appendChild(h('button', { cls: 'btn quiet', type: 'button', text: '收回', on: { click: function () { api('msg.recall', { personId: pid, msgId: x.id }).then(draw).catch(fail); } } }));
        list.appendChild(bub);
      });
      list.scrollTop = list.scrollHeight;
      refreshRefBadges();
      drawComp(d);
      if (d.unread) { d.unread = 0; api('msg.read', { personId: pid }).then(pollInbox).catch(function () {}); }
    };
    var drawComp = function (d) {
      clear(comp);
      if (v.ref) comp.appendChild(h('div', { cls: 'inline' }, h('span', { cls: 'chip new', text: '引用：' + (v.ref.label || v.ref.key) }), h('button', { cls: 'btn quiet', type: 'button', text: '取消引用', on: { click: function () { v.ref = null; drawComp(d); } } })));
      if (v.replyTo) comp.appendChild(h('div', { cls: 'inline' }, h('span', { cls: 'chip ok', text: '回覆中' }), h('button', { cls: 'btn quiet', type: 'button', text: '取消回覆', on: { click: function () { v.replyTo = ''; v.type = '知會'; v.toRole = null; drawComp(d); } } })));
      comp.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '類型' }), seg((d.types || []).filter(function (t) { return t !== '回報完成' || v.replyTo; }), v.type, function (t) { v.type = t; drawComp(d); }, '', '留言類型')));
      // UX11-9：「給誰」沒有預設，必選；選「全部職類」才廣播
      var to = h('select', { id: 'msgto', required: true, on: { change: function () { v.toRole = to.value || null; } } }, [h('option', { value: '', text: '請選擇', selected: !v.toRole, disabled: true }), h('option', { value: 'ALL', text: '全部職類', selected: v.toRole === 'ALL' })].concat(S.info.roles.map(function (r) { return h('option', { value: r.id, selected: r.id === v.toRole, text: r.name }); })));
      comp.appendChild(h('div', { cls: 'field' }, h('label', { for: 'msgto', text: '給誰' }), to));
      var ta = h('textarea', { id: 'msgtxt', maxlength: '200', on: { input: function () { v.text = ta.value; } } }); ta.value = v.text;
      comp.appendChild(h('div', { cls: 'field' }, h('label', { for: 'msgtxt', text: '留言（200 字內）' }), ta));
      if (d.templates && d.templates.length) comp.appendChild(h('div', { cls: 'chips' }, d.templates.map(function (t) { return h('button', { cls: 'btn quiet tpl', type: 'button', text: t, on: { click: function () { v.text = t; ta.value = t; } } }); })));
      comp.appendChild(h('button', { cls: 'btn', type: 'button', text: '送出留言', on: { click: function () {
        if (!v.toRole) { toast('請先選「給誰」'); to.focus(); return; }
        api('msg.send', { personId: pid, type: v.type, toRole: v.toRole === 'ALL' ? '' : v.toRole, text: v.text, ref: v.ref, replyTo: v.replyTo || '' }).then(function (nd) { v.text = ''; v.ref = null; v.replyTo = ''; v.type = '知會'; v.toRole = null; draw(nd); toast('已送出'); }).catch(fail);
      } } }));
    };
    // 床邊每次點選都會重繪：對話串 60 秒內用快取，送出、回覆、收回時才重取
    if (S.thread && S.thread.person_id === pid && Date.now() - (S.threadAt || 0) < 60000) draw(S.thread);
    // v1.49.0 CT-F-01：對話串延後 1.2 秒再取，讓病人包先回來（首屏只等一個請求）
    else { list.appendChild(h('p', { cls: 'muted', text: '對話串讀取中…' })); setTimeout(function () { if (!document.body.contains(list)) return; api('msg.list', { personId: pid }).then(function (d) { S.thread = d; S.threadAt = Date.now(); draw(d); }).catch(function (e) { fail(e, list); }); }, 1200); }
    return box;
  }
  /** 從照護物件就地留言：帶引用並捲到對話串 */
  /** D49 就地留言：物件上的「留言」入口＋留言數與最近一則；提問未回者標「有未回覆留言」（只顯示，不改排序） */
  function refMsgs(kind, key) { var t = S.thread; if (!t || !S.b || t.person_id !== S.b.person.person_id) return []; return (t.items || []).filter(function (x) { return x.kind !== 'event' && !x.recalled && x.ref && x.ref.kind === kind && String(x.ref.key) === String(key); }); }
  function refBadge(kind, key, label) {
    var w = h('span', { cls: 'refmsg', 'data-ref': kind + '|' + key, 'data-label': label || '' });
    fillRefBadge(w); return w;
  }
  function fillRefBadge(w) {
    var p = String(w.getAttribute('data-ref')).split('|'), kind = p[0], key = p.slice(1).join('|'), label = w.getAttribute('data-label');
    var arr = refMsgs(kind, key), open = arr.filter(function (x) { return x.type === '提問' && !x.closed; }).length, last = arr[arr.length - 1];
    clear(w);
    w.appendChild(h('button', { cls: 'btn quiet', type: 'button', text: '留言' + (arr.length ? '（' + arr.length + '）' : ''), 'aria-label': '就「' + (label || key) + '」留言', on: { click: function () { leaveMsg({ kind: kind, key: key, label: label }); } } }));
    if (open) w.appendChild(h('span', { cls: 'chip warn', text: '有未回覆留言' }));
    if (last) w.appendChild(h('span', { cls: 'muted refmsg-last', text: '最近：' + last.from_role + '「' + String(last.text || '').slice(0, 24) + (String(last.text || '').length > 24 ? '…' : '') + '」' }));
  }
  function refreshRefBadges() { Array.prototype.forEach.call(document.querySelectorAll('.refmsg[data-ref]'), fillRefBadge); }
  function leaveMsg(ref) { if (!S.threadDraft) return; S.threadDraft.ref = ref; var t = $('thread'); if (t) { renderPatient($('app')); setTimeout(function () { var th = $('thread'); if (th) { th.scrollIntoView({ block: 'start' }); var x = th.querySelector('textarea'); if (x) x.focus(); } }, 50); } }
  function roundIndex(pid) { if (!S.round) return -1; for (var i = 0; i < S.round.list.length; i++) if (S.round.list[i].pid === pid) return i; return -1; }
  function roundNextButtons(pid) {
    var i = roundIndex(pid); if (i < 0) return [];
    var nx = S.round.list[i + 1];
    if (nx) return [h('button', { cls: 'btn', type: 'button', 'data-read': '1', text: '下一位：' + (nx.title || '') + ' ' + nx.tail, on: { click: function () { S.round.i = i + 1; S.b = null; S.draft = null; S.handout = null; location.hash = '#/p/' + nx.pid; } } })];
    return [h('a', { cls: 'btn', href: '#/notes', text: '巡房完成：到本班病歷', on: { click: function () { S.round = null; } } })];
  }
  var recomputeTimer = null;
  function recompute() {
    clearTimeout(recomputeTimer);
    recomputeTimer = setTimeout(function () {
      var d = S.draft, b = S.b;
      var draftEls = {}; Object.keys(d.elements).forEach(function (k) { draftEls[k] = d.elements[k]; });
      api('recomputeQueue', { personId: b.person.person_id, setting: b.setting, learnerIds: d.learnerIds, draftElements: draftEls, draftEvents: d.events, curiosity: d.curiosity, time: d.time, primary: d.primary, wanted: d.wanted, certainty: d.certainty })
        .then(function (nb) { S.b = nb; renderPatient($('app')); }).catch(fail);
    }, 350);
  }
  /** v1.36.0 A73-27 接手摘要：任一職類、任一階段打開就知道「到哪了、還缺什麼、這次做哪 3 件事」。只用本頁既有資料，不新增輸入 */
  function handoverSummary(b, slim) {
    var box = h('section', { cls: 'panel handover-summary', 'aria-labelledby': 'hsum' });
    var first = !(b.care_map && b.care_map.length) && !b.handover;
    box.appendChild(h('h2', { id: 'hsum', text: first ? '接手摘要：您是第一位接觸者' : '接手摘要' }));
    var rows = [];
    rows.push(['階段', (b.stage || '—') + (b.certainty ? '｜' + b.certainty : '')]);
    if (!first) {
      var byRole = {};
      (b.care_map || []).forEach(function (g) { (g.rows || [g]).forEach(function (c) { if (!c.last_role) return; var k = c.last_role; if (!byRole[k] || String(c.last) > String(byRole[k].last)) byRole[k] = { last: c.last, core: c.core, L: c.L }; }); });
      var lastTxt = Object.keys(byRole).map(function (r) { return roleNm(r) + ' ' + String(byRole[r].last || '').slice(5, 10); }).join('、');
      rows.push(['已接觸', lastTxt || '有紀錄，見下方全人照護地圖']);
      var hl = !slim && b.handover && b.handover.S && b.handover.S.last;
      if (hl) rows.push(['上一位', hl.role + (hl.name ? ' ' + hl.name : '') + ' ' + hl.date.slice(5) + (b.handover.A && b.handover.A.note ? '：「' + b.handover.A.note + '」' : '')]);
      var fl = !slim && b.handover && b.handover.A ? b.handover.A.fails : [];
      if (fl && fl.length) rows.push(['上次沒過', fl.slice(0, 3).map(function (f) { return f.title + '（' + f.result + '）'; }).join('；')]);
    }
    var open = [];
    var bl = b.backlog && b.backlog.by_grade ? b.backlog.by_grade['生存必需'] : 0;
    if (bl) open.push('生存必需待教 ' + bl + ' 項');
    if ((b.fallback || []).length) open.push('逾期未確認 ' + b.fallback.length + ' 項');
    if ((b.tasks || []).length) open.push('待辦 ' + b.tasks.length + ' 件');
    var cf = (b.conflicts || []).filter(function (c) { return !c.resolved; }); if (cf.length) open.push('待裁決衝突 ' + cf.length + ' 項（' + uniqArr(cf.map(function (c) { return roleNm(c.role); })).join('、') + '）');
    var pqo = b.pq && b.pq.open ? b.pq.open.length : 0; if (pqo) open.push('病人提問未結 ' + pqo + ' 則');
    var nd = (b.needs_data || []).filter(function (n) { return n.mine && !n.current; }); if (nd.length) open.push('您可補的資料：' + nd.map(function (n) { return n.name; }).join('、'));
    rows.push(['還沒完成', open.join('；') || '無']);
    var todo = (b.queue || []).filter(function (q) { return q.item_id !== 'HELP'; }).slice(0, 3).map(function (q) { return q.core; });
    if (first) todo = [slim ? '② 只填有變化的評估' : '先完成下方「評估」（只選有變化的）', '教「什麼時候要求助」並請病人說一次'].concat(todo.slice(0, 1));
    rows.push(['建議您這次做', todo.join('；') || '依下方本次焦點']);
    rows.push(['病人已經會的', (b.progress ? b.progress.known : 0) + ' 項']);
    box.appendChild(h('dl', { cls: 'hsum' }, rows.map(function (r) { return [h('dt', { text: r[0] }), h('dd', { text: r[1] })]; })));
    return box;
  }
  function uniqArr(a) { return a.filter(function (x, i) { return x && a.indexOf(x) === i; }); }
  function renderPatient(app) {
    var b = S.b, d = S.draft; S._vbShown = false;
    // v1.35.7 A73-03：晚到的回呼（例：用途存檔、離線重送）只可重繪目前正在看的同一位病人
    if (!b || location.hash.split('/')[2] !== b.person.person_id || ['p'].indexOf(location.hash.split('/')[1]) < 0) return;
    if (uiV3() && !S.pview && location.hash.split('/')[3] !== 'more') return; /* 新版：晚到的回應不可以把舊頁畫到病人頁上 */
    if (app && app.id === 'app') { var rv = app.querySelector('.route-view'); if (rv) { Array.prototype.slice.call(app.children).forEach(function (ch) { if (ch !== rv) ch.remove(); }); app = rv; } }
    clear(app);
    if (S.pview && S.pview === b.person.person_id) return renderPatientView(app, b, d);
    if (S.me.novice) document.body.classList.add('novice');
    if (uiV2()) return renderPatientV2(app, b, d);
    var ri = roundIndex(b.person.person_id);
    if (ri >= 0) app.appendChild(h('p', { cls: 'alert info round-progress', role: 'status', text: '巡房：第 ' + (ri + 1) + ' 位／共 ' + S.round.list.length + ' 位' + (b.bed && b.bed.value ? '｜' + b.bed.value + '床' : '') }));
    var pqo = pqOutBanner(b.person.person_id); if (pqo) app.appendChild(pqo);
    app.appendChild(ptitle(b));
    if (b.v3 && b.v3.banner) app.appendChild(h('div', { cls: 'alert ' + (b.v3.red ? 'high' : 'mid') + ' v3-banner', role: 'alert', text: b.v3.banner }));
    app.appendChild(h('div', { cls: 'pv-toggle' }, h('button', { cls: 'btn quiet', type: 'button', id: 'pvon', text: '給病人看', 'aria-label': '切換到給病人看的畫面', on: { click: function () { S.pview = b.person.person_id; S.pvScroll = window.scrollY; renderPatient($('app')); window.scrollTo(0, 0); } } })));
    app.appendChild(handoverSummary(b));
    // v1.36.2 A73-29：處理歷程（展開時才讀取）
    var tl = h('details', { cls: 'panel timeline' }, h('summary', { text: '處理歷程（誰、何時、做了什麼）' }));
    tl.addEventListener('toggle', function () {
      if (!tl.open || tl.dataset.loaded) return; tl.dataset.loaded = '1';
      var box = h('div', null, h('p', { cls: 'muted', text: '讀取中…' })); tl.appendChild(box);
      api('patient.timeline', { personId: b.person.person_id }).then(function (d) {
        clear(box).appendChild(d.events.length ? h('ol', { cls: 'tl-list' }, d.events.map(function (x) { return h('li', null, h('span', { cls: 'muted nw', text: String(x.ts).slice(0, 16).replace('T', ' ') + '｜' + (x.role || '') + '｜' + x.kind + '　' }), x.text); })) : h('p', { cls: 'muted', text: '還沒有紀錄。' }));
        if (d.total > d.events.length) box.appendChild(h('p', { cls: 'muted', text: '只列最近 ' + d.events.length + ' 筆（共 ' + d.total + ' 筆）。' }));
      }).catch(function (e) { fail(e, box); });
    });
    app.appendChild(tl);
    if (d.resume) app.appendChild(h('div', { cls: 'alert info resume', role: 'region', 'aria-label': '未送出的接觸' },
      h('span', { text: '有一筆上次未送出的接觸（' + new Date(d.resume.ts).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' }) + '）。要繼續嗎？' }),
      h('button', { cls: 'btn', type: 'button', text: '繼續上次', on: { click: function () { S.draft = restoreDraft(b, d.resume); recompute(); renderPatient($('app')); } } }),
      h('button', { cls: 'btn quiet', type: 'button', text: '重新開始', on: { click: function () { dropDraft(b.person.person_id); delete d.resume; renderPatient($('app')); } } })));
    if (d.restored) app.appendChild(h('p', { cls: 'alert ' + (d.restored.dropped ? 'mid' : 'info'), role: 'status', text: d.restored.dropped ? '已接續上次的紀錄。名單已由他人更新，' + d.restored.dropped + ' 項不在目前名單上，已略過；其餘保留。' : '已接續上次的紀錄。' }));
    var grid = h('div', { cls: 'grid2' }); app.appendChild(grid);
    var main = h('div'), side = h('aside'); grid.appendChild(main); grid.appendChild(side);
    var cpp = carePlanPanel(b); if (cpp) main.appendChild(cpp);
    var pqp = pqOpenPanel(b); if (pqp) main.appendChild(pqp);
    var kp = kitPanel(b); if (kp) side.appendChild(kp);
    var n = 0;
    var ackDone = d.ack.length >= 4;
    if (b.handover) main.appendChild(stepHandover(++n, b, d));
    main.appendChild(stepAssess(++n, b, d, !ackDone));
    if (b.continuation) main.appendChild(h('p', { cls: 'alert info', role: 'note', text: '延續前一班：' + b.continuation.role + ' ' + String(b.continuation.ts).slice(11, 16) + ' 已完成指導；本班只做確認與新變化' + (b.continuation.skipped ? '（略過 ' + b.continuation.skipped + ' 項前一班已通過者）' : '') + '。' }));
    main.appendChild(stepFocus(++n, b, d, !ackDone));
    if (b.deliver && b.deliver.length) main.appendChild(stepDeliver(++n, b, d, !ackDone));
    main.appendChild(stepWrap(++n, b, d, !ackDone));
    renderSide(side, b, d);
    renderSubmitBar(b, d);
    saveDraft();
  }
  /** v1.11.0 W05-B05：整合照護計畫摘要（固定七段；空段顯示「無」以免誤以為漏看） */
  function carePlanPanel(b) {
    if (!b.care_plan) return null;
    var tot = b.care_plan.reduce(function (n, sec) { return n + sec.lines.length; }, 0);
    var hasConf = b.care_plan.some(function (sec) { return sec.key === 'conflict' && sec.lines.length; });
    var box0 = h('section', { cls: 'panel careplan', 'aria-labelledby': 'cph' });
    var box = h('details', { open: (hasConf && !uiV2()) || S.me.novice ? true : null }, h('summary', null, h('h2', { id: 'cph', style: { display: 'inline' }, text: '整合照護計畫' }), h('span', { cls: 'muted', text: '　七段共 ' + tot + ' 項' + (hasConf ? '｜有待裁決衝突' : '｜展開') })));
    box0.appendChild(box);
    var ol = h('ol', { cls: 'cp-list' });
    b.care_plan.forEach(function (sec) {
      var li = h('li', { cls: 'cp-' + sec.key }, h('div', { cls: 'cp-head' }, h('strong', { text: sec.label + '（' + sec.lines.length + '）' }), sec.handout.length ? h('span', { cls: 'muted', text: '　單張：' + sec.handout.join('、') } ) : h('span', { cls: 'muted', text: '　醫事端，不印' })));
      if (!sec.lines.length) li.appendChild(h('p', { cls: 'muted', text: '無' }));
      else li.appendChild(h('ul', null, sec.lines.slice(0, 6).map(function (x) {
        var tail = [x.owner ? '主責 ' + roleNm(x.owner) : '', x.severity ? '嚴重度 ' + x.severity : '', x.learner || '', x.helps && x.helps.length ? '可協助：' + x.helps.join('、') : '', x.ask_first ? '先問再教' : ''].filter(Boolean).join('｜');
        return h('li', { text: x.text + (tail ? '　' + tail : '') });
      }).concat(sec.lines.length > 6 ? [h('li', { cls: 'muted', text: '另 ' + (sec.lines.length - 6) + ' 項見下方' })] : [])));
      ol.appendChild(li);
    });
    box.appendChild(ol);
    // v1.16.0 W01-B11：暫不宜衛教（適用但本次不教）與原因
    if ((b.deferred_items || []).length) {
      box.appendChild(h('details', { cls: 'cp-deferred' }, h('summary', { text: '暫不宜衛教 ' + b.deferred_items.length + ' 項（原因）' }), h('ul', null, b.deferred_items.map(function (x) { return h('li', { text: x.text + '：' + x.reasons.join('；') }); }))));
    }
    return box0;
  }
  function stepHandover(n, b, d) {
    var H = b.handover; if (!d.ackStart) d.ackStart = Date.now();
    var acked = function (k) { return d.ack.indexOf(k) >= 0; };
    var ack = function (k) { if (!acked(k)) d.ack.push(k); touch(); if (d.ack.length >= 4) d.ackSeconds = Math.round((Date.now() - d.ackStart) / 1000); renderPatient($('app')); };
    var row = function (k, title, body) { return h('div', { cls: 'row' + (acked(k) ? ' acked' : '') }, h('div', { cls: 'k', text: k }), h('div', null, h('div', { style: { fontWeight: '700' }, text: title }), body), acked(k) ? h('span', { cls: 'chip ok', text: '已知道' }) : h('button', { cls: 'btn quiet', type: 'button', text: '已知道', on: { click: function () { ack(k); } } })); };
    var li = function (arr) { return arr && arr.length ? h('ul', null, arr.map(function (x) { return h('li', { text: x }); })) : h('div', { cls: 'muted', text: '無' }); };
    var m = H.B.mastery;
    return h('section', { cls: 'step' + (d.ack.length >= 4 ? ' done' : '') }, h('span', { cls: 'n', text: n }), h('h2', { text: '承接' }),
      h('p', { cls: 'muted', text: '由紀錄自動整理；四段都看過才能開始評估。' }),
      d.ack.length < 4 ? h('button', { cls: 'btn quiet', type: 'button', text: '四段都看過了', on: { click: function () { ['S', 'B', 'A', 'R'].forEach(function (k) { if (!acked(k)) d.ack.push(k); }); touch(); d.ackSeconds = Math.round((Date.now() - d.ackStart) / 1000); if ((b.messages_for_me || []).length) api('msg.read', { personId: b.person.person_id }).then(pollInbox).catch(function () {}); renderPatient($('app')); } } }) : null,
      // D49：承接第五段「給我或本職類的留言」，未讀與需回覆者列最上
      (b.messages_for_me || []).length ? h('div', { cls: 'msg-for-me', role: 'region', 'aria-label': '給我的留言' }, h('h3', { text: '給我或本職類的留言（' + b.messages_for_me.length + '）' }), h('ul', null, b.messages_for_me.map(function (m) { return h('li', null, h('span', { cls: 'chip ' + (m.need_reply ? 'warn' : '') , text: m.type + (m.taken ? '・' + m.taken : (m.need_reply ? '・待回' : '')) }), ' ' + m.from + '：' + m.text + (m.ref ? '（' + (m.ref.label || m.ref.key) + '）' : '')); })), h('p', { cls: 'hint', text: '需回覆者請在側欄對話串回覆；送出時會再提醒。' })) : null,
residualAckBlock(b, d),
foldDone(d.ack.length >= 4, '承接（四段已確認，展開重看）',       h('div', { cls: 'sbar' },
        row('S', '狀況', h('div', { text: H.S.diseases.join('、') + '｜' + H.S.setting + '｜' + H.S.stage + (H.S.last ? '｜上次 ' + H.S.last.date + ' ' + H.S.last.role + ' ' + H.S.last.name : '') })),
        row('B', '掌握與面向', h('div', null, h('div', { text: '未知 ' + m[0] + '｜知道 ' + m[1] + '｜會做 ' + m[2] + '｜持續做到 ' + m[3] }), H.B.lens.length ? h('div', { cls: 'muted', text: '面向涵蓋：' + H.B.lens.map(function (x) { return x.role + ' ' + x.n; }).join('、') }) : null)),
        row('A', '上次結果與承諾', h('div', null, H.A.fails.length ? h('div', null, h('b', { text: '未通過或需提示：' }), li(H.A.fails.map(function (f) { return f.title + '（' + f.result + (f.reason ? '｜原因：' + f.reason : '') + (f.role ? '｜' + f.role : '') + '）'; }))) : null, h('div', null, h('b', { text: '上次承諾：' }), li(H.A.commits)), H.A.conflicts.length ? h('div', { cls: 'alert mid', text: '待裁決：' + H.A.conflicts.join('；') }) : null, H.A.note ? h('div', { text: '給下一位：「' + H.A.note + '」' }) : null, H.A.suspect.length ? h('div', { cls: 'muted', text: '疑似疾病待確認：' + H.A.suspect.map(dzName).join('、') }) : null)),
        row('R', '建議', h('div', null, li(H.R.focus), H.R.others.length ? h('div', { cls: 'muted', text: '其他職類待談：' + H.R.others.join('、') }) : null, H.R.referrals.length ? h('div', { cls: 'muted', text: '待轉介：' + H.R.referrals.join('、') }) : null, h('div', { cls: 'muted', text: '待教 ' + H.R.backlog.total + ' 項，依目前上限約需 ' + H.R.backlog.est_encounters + ' 次' }))))));
  }
  /** 第 72 章 R2：病房、科別只能由院方清單選；清單空白時不顯示 */
  function placeFields(setting, val, onChange, idp) {
    var P = (S.info && S.info.places) || { wards: [], depts: [] }, inpt = setting === '住院' || setting === '出院', w = h('div', { cls: 'inline place-fields' });
    var sel = function (id, lab, list, cur, need, key) {
      var s0 = h('select', { id: id, on: { change: function () { val[key] = s0.value; if (onChange) onChange(); } } }, [h('option', { value: '', text: need ? '請選擇' : '未填', selected: !cur })].concat(list.map(function (x) { return h('option', { value: x.code, text: x.name + (x.type && x.type !== '一般' ? '（' + x.type + '）' : ''), selected: x.code === cur }); })));
      return h('div', { cls: 'field' }, h('label', { for: id, text: lab + (need ? '' : '（選填）') }), s0);
    };
    if (inpt && P.wards.length) w.appendChild(sel(idp + 'ward', '病房', P.wards, val.ward, true, 'ward'));
    if ((inpt || setting === '門診') && P.depts.length) w.appendChild(sel(idp + 'dept', '科別', P.depts, val.dept, true, 'dept'));
    else if (P.depts.length && val.dept) w.appendChild(h('span', { cls: 'muted', text: '科別：' + placeLabel('dept', val.dept) }));
    return w.children.length ? w : null;
  }
  /** MVAS 床號前段對應病房清單（代碼或名稱完全相同才帶入；對不到留空請同仁選）；科別【未經查證】不帶 */
  function hisWard(unit) { var P = (S.info && S.info.places) || { wards: [] }; unit = String(unit || '').trim(); var r = unit ? P.wards.filter(function (w) { return w.code === unit || w.name === unit; })[0] : null; return r ? r.code : ''; }
  function placeLabel(kind, code) { var P = (S.info && S.info.places) || { wards: [], depts: [] }; var r = (kind === 'ward' ? P.wards : P.depts).filter(function (x) { return x.code === code; })[0]; return r ? r.name : (code || ''); }
  function foldDone(done, label, node) { return done ? h('details', { cls: 'fold-done' }, h('summary', { text: label }), node) : node; }
  function stepAssess(n, b, d, locked) {
    var s = h('section', { cls: 'step' + (locked ? ' locked' : ''), 'aria-disabled': String(locked) }, h('span', { cls: 'n', text: n }), h('h2', { text: '評估' }));
    var set = function (k, v) { d[k] = v; touch(); recompute(); };
    // D45 M2：後續確定性（預設由場域帶出，一鍵可改）
    s.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '還會再見到這位病人嗎' }), seg(S.info.enums.CERTAINTY, d.certainty, function (v) { set('certainty', v); }, '', '後續確定性'),
      h('div', { cls: 'hint', text: d.certainty === '已約下次' ? '其餘主題列入交付，下次先請病人說說看。' : '系統會把本職類該講的全部交付並印進單張；生存必需未教回者自動開保底待辦。' })));
    // 13.8 床號：屬於這一次住院
    // 第 72 章 R2：病房、科別（預帶本段落值；改了即視為轉床或轉科）
    if (b.place && b.place.lists_ready) { var pf = placeFields(b.setting, d, function () { touch(); renderSubmitBar(b, d); }, 'p'); if (pf) s.appendChild(pf); }
    if (b.bed && b.bed.show) {
      var bed = h('input', { type: 'text', id: 'bedno', maxlength: '8', value: d.bed, autocomplete: 'off', inputmode: 'text', pattern: '[A-Za-z0-9-]{1,8}', title: '只填英數字與「-」', on: { input: function () { bed.value = bed.value.replace(/[^A-Za-z0-9-]/g, '').toUpperCase(); d.bed = bed.value.trim(); } } });
      s.appendChild(h('div', { cls: 'field' }, h('label', { for: 'bedno', text: '床號（選填）' }), bed, h('div', { cls: 'hint', text: b.bed.readmit ? '再次入院，請重新填床號。' : (b.bed.carried ? '沿用本次住院的床號；轉床請直接改。' : '只填床號，不要填姓名或病歷號。') })));
    }
    if (!b.first) s.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '自上次以來的變化' }), seg(['無'].concat(S.info.enums.EVENTS), d.events.length ? d.events : ['無'], function (v) { if (v === '無') d.events = []; else { var i = d.events.indexOf(v); if (i >= 0) d.events.splice(i, 1); else d.events.push(v); } touch(); recompute(); renderPatient($('app')); }, '', '變化')));
    s.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '誰在場' }), seg(b.learners.map(function (l) { return { v: l.id, t: l.type + (l.title ? ' ' + l.title : '') + (l.literacy === '低' ? '（低識能）' : '') }; }), d.learnerIds, function (id) { var i = d.learnerIds.indexOf(id); if (i >= 0 && d.learnerIds.length > 1) d.learnerIds.splice(i, 1); else if (i < 0) d.learnerIds.push(id); touch(); recompute(); }, '', '在場學習者')));
    // V25：溝通與可用時間各自一列，標籤與按鈕左緣對齊
    s.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '溝通' }), seg(S.info.enums.COMMUNICATION, d.communication, function (v) { d.communication = v; touch(); renderPatient($('app')); }, '', '溝通')));
    s.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '可用時間' }), seg(S.info.enums.TIME, d.time, function (v) { set('time', v); }, '', '時間')));
    s.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '想知道多少' }), seg(S.info.enums.CURIOSITY, d.curiosity, function (v) { set('curiosity', v); }, '', '求知慾'), h('div', { cls: 'hint', text: '安全相關內容不會因此減少。' })));
    var conf = b.diseases.filter(function (x) { return x.status === '已確認' && x.level !== '共病標記'; });
    if (conf.length > 1) s.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '這次主要問題' }), seg(conf.map(function (x) { return { v: x.id, t: x.name }; }), d.primary, function (v) { set('primary', v); }, '', '主要問題'),
      // v1.49.0 CT-C-01：選了看得出效果
      d.primary ? h('div', { cls: 'hint', text: b.queue.some(function (q) { return (q.reasons || []).indexOf('本次主要問題') >= 0; }) ? '焦點卡標「本次主要問題」者因此排前。' : '這個病目前沒有您職類的待教項目，焦點不變。' }) : null));
    var topics = uniqTopics(b);
    if (topics.length) s.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '今天最想談（選填）' }), seg(topics, d.wanted, function (v) { set('wanted', d.wanted === v ? '' : v); }, '', '最想談')));
    // v1.30.0 X09：資料未知而保留之個別化卡（醫事端先核實清單；不給病人看）
    if ((b.held || []).length || b.med_stale) s.appendChild(h('div', { cls: 'field held' }, h('span', { cls: 'lab', text: '先核實（資料未知，卡片暫不顯示）' }), h('ul', null, (b.med_stale ? [h('li', { text: '用藥清單未核對或已逾期：類別卡照常顯示共通安全句，請先完成用藥核對' })] : []).concat((b.held || []).map(function (x) { return h('li', { text: x.name + '：' + (x.reasons || []).join('、') + '（' + x.behavior + '）' }); })))));
    if (b.readmit_question) s.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '回家後沒做到的原因' }), seg(S.info.enums.READMIT_BARRIER, d.readmitBarrier, function (v) { d.readmitBarrier = v; touch(); renderPatient($('app')); }, '', '再入院障礙')));
    b.pending_commits.forEach(function (c) {
      var k = c.learner_id + '|' + c.item_id, f = d.followups[k] || {};
      s.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '上次承諾：「' + c.text + '」做到了嗎' }), seg(S.info.enums.COMMIT_STATUS, f.status, function (v) { d.followups[k] = { learner_id: c.learner_id, item_id: c.item_id, status: v, barrier: f.barrier }; touch(); renderPatient($('app')); }, '', '承諾追問'),
        f.status === '沒做' ? seg(S.info.enums.BARRIER, f.barrier, function (v) { f.barrier = v; d.followups[k] = Object.assign({ learner_id: c.learner_id, item_id: c.item_id, status: '沒做' }, f, { barrier: v }); renderPatient($('app')); }, '', '障礙') : null));
      s.appendChild(refBadge('commit', c.learner_id + '|' + c.item_id, '承諾：' + c.text));
    });
    var mine = b.elements_bedside.filter(function (e) { return e.mine && (e.due || d.elements[e.id] !== undefined); });
    mine.forEach(function (e) { s.appendChild(elementField(e, d.elements, function () { touch(); recompute(); })); });
    var others = b.elements_bedside.filter(function (e) { return !e.mine && e.current; });
    if (others.length) s.appendChild(h('details', null, h('summary', { text: '其他職類填的評估（' + others.length + '）' }), h('ul', null, others.map(function (e) { return h('li', null, e.name + '：' + e.current.value + '（' + roleNm(e.current.by_role) + '）', h('button', { cls: 'btn quiet', type: 'button', text: '我觀察到不同', on: { click: function () { var note = prompt('您觀察到什麼不同？（80 字內）'); if (note) api('disagree', { personId: b.person.person_id, elementId: e.id, note: note }).then(function () { toast('已送給' + e.filler.join('、') + '處理'); }).catch(fail); } } })); }))));
    return s;
  }
  function uniqTopics(b) { var seen = {}, out = []; b.queue.concat(b.alternatives).forEach(function (q) { if (q.topic_id && q.topic_id !== 'HELP' && !seen[q.topic_id]) { seen[q.topic_id] = 1; out.push({ v: q.topic_id, t: q.topic || q.topic_id }); } }); return out.slice(0, 8); }

  function stepFocus(n, b, d, locked) {
    var s = h('section', { cls: 'step' + (locked ? ' locked' : '') }, h('span', { cls: 'n', text: n }), h('h2', { text: '本次焦點' }));
    var info = [];
    info.push(b.stage + '｜上限 ' + b.N + ' 項（安全級另計）');
    if (b.daily.hit) info.push('今日已教 ' + b.daily.taught_today + ' 項，已達每日總量，新項目改為確認');
    if (b.deferred_safety) info.push('另有 ' + b.deferred_safety + ' 項安全級排到下次');
    if (b.out_of_scope) info.push('其他疾病待教 ' + b.out_of_scope + ' 項，可轉介');
    s.appendChild(h('p', { cls: 'muted', text: info.join('；') }));
    // v1.8.2 W01-B09：必要評估缺或過期 → 相關項目先不出，顯示缺什麼、誰負責
    (b.needs_data || []).forEach(function (n) {
      if (n.mine && !n.hold.length && !n.maybe.length) return; // 本人可填且不影響項目：已在評估欄位，不重複提示
      var parts = ['先補確認：' + n.name + '（' + (n.filler || []).map(roleNm).join('、') + (n.mine ? '，可由您填' : '') + '）'];
      if (n.hold.length) parts.push('補齊前先不教：' + n.hold.map(function (x) { return x.core; }).join('、'));
      if (n.maybe.length) parts.push('補齊後才能判斷是否需要：' + n.maybe.map(function (x) { return x.core; }).join('、'));
      s.appendChild(h('p', { cls: 'alert mid', 'data-needs': n.element_id, text: parts.join('；') }));
    });
    if (b.no_new) s.appendChild(h('p', { cls: 'alert info', text: '本次沒有新項目：做確認、給回饋、回答病人的問題即可。' }));
    if (b.backlog.split_hint) s.appendChild(h('p', { cls: 'alert mid', text: '生存必需待教 ' + b.backlog.by_grade['生存必需'] + ' 項，超過單次上限，建議用「交班」或「轉介」分給其他同仁。' }));
    var shown = b.queue.concat(d.added);
    shown.forEach(function (q) { s.appendChild(focusCard(q, b, d)); });
    if (b.alternatives.length) {
      s.appendChild(h('details', null, h('summary', { text: '加選其他項目（' + b.alternatives.length + '）' }), h('ul', { cls: 'list' }, b.alternatives.filter(function (a) { return !d.added.some(function (x) { return x.item_id === a.item_id && x.learner_id === a.learner_id; }); }).map(function (a) {
        return h('li', null, ladder(a.current_level, a.target), h('div', { cls: 'main' }, h('div', { cls: 't', text: a.core }), h('div', { cls: 'muted', text: a.grade + '｜' + a.cat + (a.reasons.length ? '｜' + a.reasons.join('、') : '') + (a.helps && a.helps.length >= 2 ? '｜可協助 ' + a.helps.map(function (x) { return x.name; }).join('、') : '') })),
          h('button', { cls: 'btn quiet', type: 'button', text: '加選', on: { click: function () { api('recomputeQueue', { personId: b.person.person_id, setting: b.setting, learnerIds: d.learnerIds, curiosity: d.curiosity, time: d.time, primary: d.primary, wanted: a.topic_id }).then(function (nb) { var full = nb.queue.concat(nb.alternatives).filter(function (x) { return x.item_id === a.item_id; })[0]; d.added.push(full && full.variant !== undefined ? full : a); touch(); renderPatient($('app')); }).catch(fail); } } }),
          a.current_level < 2 ? h('button', { cls: 'btn quiet', type: 'button', text: '直接教回', title: '病人已在別處學會：直接做教回，通過即登記，最多到「會做」', on: { click: function () { d.added.push(Object.assign({}, a, { direct: true })); touch(); renderPatient($('app')); } } }) : null);
      }))));
    }
    if (isChanged(b, d)) s.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '您改選了系統建議，請點理由' }), seg(S.info.enums.OVERRIDE, d.overrideReason, function (v) { d.overrideReason = v; renderPatient($('app')); }, '', '改選理由')));
    return s;
  }
  function focusCard(q, b, d) {
    var k = q.learner_id + '|' + q.item_id, r = d.results[k] || (d.results[k] = { learner_id: q.learner_id, item_id: q.item_id, variant_id: q.variant ? q.variant.id : '', tb_result: '', tb_mode: q.tb_mode || '口述', direct: !!q.direct });
    var card = h('article', { cls: 'focus' + (q.item_id === 'HELP' ? ' help' : q.safety ? ' safety' : ''), 'data-key': q.learner_id + '|' + q.item_id });
    var tag = q.direct ? '直接教回' : q.cat;
    card.appendChild(h('div', { cls: 'head' }, ladder(q.current_level !== undefined ? q.current_level : 0, q.target, q.teach_level), h('div', { cls: 'core', text: q.item_id === 'HELP' ? q.title : q.core }),
      h('span', { cls: 'chip ' + (q.safety ? 'risk' : (['新', '升階', '差額'].indexOf(q.cat) >= 0 ? 'new' : 'ok')), text: tag + '：教到「' + (LV[q.teach_level] || ('L' + q.teach_level)) + '」' })));
    if (q.highrisk) card.appendChild(h('p', { cls: 'alert info', role: 'note', text: '高風險用藥首次衛教：不佔本次上限。' }));
    if (q.pilot) card.appendChild(h('p', { cls: 'alert mid', text: '試行內容（AI 依 DynaMed／Lexidrug 草擬，待團隊簽核）：請確認正確且適用這位病人後再教；不適用請跳過並於交班留言回報。' }));
    card.appendChild(h('div', { cls: 'why', 'data-more': '1', text: [q.learner, q.grade].concat(q.reasons || []).filter(Boolean).join('｜') }));
    if (q.helps && q.helps.length >= 2) card.appendChild(h('div', { cls: 'muted', 'data-helps': '1', 'data-more': '1', text: '一次衛教可協助：' + q.helps.map(function (x) { return x.name; }).join('、') + '（各疾病特有內容仍須另確認）' }));
    if (q.item_id === 'HELP') {
      if (q.new_lines && q.new_lines.length && (q.current_level || 0) >= 1) card.appendChild(h('p', { cls: 'alert mid', text: '新增：' + q.new_lines.join('、') }));
      card.appendChild(h('ul', { cls: 'l119' }, q.l119.map(function (x) { return h('li', { text: x + (q.highlight.indexOf(x) >= 0 ? '' : '') }); })));
      if ((q.led || []).length) card.appendChild(h('ul', { cls: 'led' }, q.led.map(function (x) { return h('li', { text: x }); })));
      card.appendChild(h('ul', { cls: 'lday' }, q.lday.map(function (x) { return h('li', { text: x }); })));
      card.appendChild(h('p', { cls: 'muted', text: '教回時強調前 ' + q.highlight.length + ' 項；其餘印在單張。' }));
    } else {
      if (q.behavior) card.appendChild(h('div', { cls: 'pass-crit', 'data-more': '1', text: '本層目標：' + q.behavior }));
      if (q.ask_first) card.appendChild(h('p', { cls: 'alert info', text: '上次已書面交付：先問教回問句。答對直接登記通過；答不出來再展開講法。' }));
      if (q.variant && q.ask_first) {
        card.appendChild(h('details', null, h('summary', { text: '答不出來時的講法：' + q.variant.keypoint }), h('div', { cls: 'text', text: q.variant.text })));
      } else if (q.variant) {
        card.appendChild(h('div', { cls: 'text' }, h('div', { style: { fontWeight: '700' }, text: q.variant.keypoint }), h('div', { text: q.variant.text })));
        if (q.variants_available && q.variants_available.length > 1) card.appendChild(h('div', { cls: 'field', 'data-more': '1' }, h('span', { cls: 'lab', text: '講法' }), seg(q.variants_available.map(function (v) { return { v: v.id, t: v.kind }; }), r.variant_id, function (v) { r.variant_id = v; toast('已換講法，單張會跟著換'); renderPatient($('app')); }, '', '講法')));
      } else card.appendChild(h('p', { cls: 'alert mid', text: '此層講法尚未簽核，請口頭說明。' }));
      if (q.lens) card.appendChild(h('div', { cls: 'text', 'data-more': '1' }, h('b', { text: '您的職類面向：' }), q.lens.depth, h('div', { text: q.lens.text })));
      if (q.advanced) card.appendChild(h('div', { cls: 'muted', 'data-more': '1', text: '進階：' + q.advanced }));
      if (q.med_card) { card.appendChild(h('details', { cls: 'medfold', open: S.me.novice || ['OAC', 'INSULIN', 'SU', 'OPIOID'].indexOf(q.med_card.med_class) >= 0 || null }, h('summary', { text: '用藥說明七欄：' + (q.med_card.name || '') + '（為什麼吃、怎麼吃、不舒服時…）' }), medCard(q.med_card))); if (q.med_card.med_class) card.appendChild(moreTag(refBadge('medclass', q.med_card.med_class, q.med_card.name || q.med_card.med_class))); }
      if (q.device) card.appendChild(h('div', null, h('b', { text: q.device.name + '步驟（★為關鍵）' }), h('ol', null, q.device.steps.map(function (s) { return h('li', { text: s + (q.device.critical.indexOf(s) >= 0 ? ' ★' : '') }); }))));
      if (q.proxy_script) card.appendChild(h('p', { cls: 'alert info', text: '代講講稿：' + q.proxy_script }));
    }
    // v1.4（D52）焦點卡直接掛「病人常問」最多 3 條：同項目優先，再同主題；點一下開該題答案
    var pqs = pqForItem(b, q); if (pqs.length) card.appendChild(h('div', { cls: 'pq-oft', 'data-more': '1' }, h('span', { cls: 'lab', text: '病人常問' }),
      pqs.map(function (x) { return h('button', { cls: 'btn quiet pq-oft-q', type: 'button', 'data-qa': x.qa_id, text: x.ask, on: { click: function () { pqOpen(b, { qa: x }); } } }); })));
    var tbq = q.lens && q.lens.tb_question || (q.variant && q.variant.tb_question) || q.tb_question;
    card.appendChild(h('div', { cls: 'tbq', text: '教回：' + (tbq || '') }));
    if (q.pass_criteria) card.appendChild(h('div', { cls: 'pass-crit', text: '通過判準：' + q.pass_criteria }));
    if (q.tb_misaligned && q.tb_misaligned.length) card.appendChild(h('div', { cls: 'hint', text: '提醒：這一題問到「' + q.tb_misaligned.join('、') + '」，但本層講法沒有說到；請先補說明再問，或改用說得出本層重點即算通過。' }));
    // v1.18.0 W05-B07：證據狀態與主張（醫事端）；未達 EV4 者標示
    if (q.ev) {
      var evd = h('details', { cls: 'ev-detail', 'data-more': '1' }, h('summary', { cls: /^EV[45]/.test(q.ev) ? 'muted' : 'ev-low', text: '證據 ' + q.ev + (/^EV[45]/.test(q.ev) ? '' : '（未完成原文對照）') + (q.ev_claims && q.ev_claims.length ? '｜主張 ' + q.ev_claims.length : '') }));
      (q.ev_claims || []).forEach(function (c) { evd.appendChild(h('p', { cls: 'muted', text: c.ev + '｜' + c.text + '｜' + (c.source || '') + ' ' + (c.loc || '') })); });
      card.appendChild(evd);
    }
    card.appendChild(seg(S.info.enums.TB_RESULT, r.tb_result, function (v) { r.tb_result = v; touch(); renderPatient($('app')); renderSubmitBar(S.b, d); }, 'tb', '教回結果'));
    // UX11-14：溝通有困難時每張卡都可改用示範（Show-me）教回，並提示可請在場照顧者協助
    var commHard = d.communication && d.communication !== '無困難';
    if (q.tb_mode === '示範' || commHard) card.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '教回方式' }), seg(S.info.enums.TB_MODE, r.tb_mode, function (v) { r.tb_mode = v; renderPatient($('app')); }, '', '教回方式'), commHard && q.tb_mode !== '示範' ? h('span', { cls: 'hint', text: '溝通：' + d.communication + '。無法口述時可改請病人示範或指認，或由在場照顧者協助回答。' }) : null));
    // v1.49.0 CT-A-04：沒通過的原因必選，下一位才知道要換什麼方法
    if (r.tb_result === '未通過' || r.tb_result === '提示後通過') card.appendChild(h('div', { cls: 'field fail-reason' }, h('span', { cls: 'lab', text: '沒通過的原因（必選）' }), seg(S.info.enums.TB_FAIL || [], r.fail_reason, function (v) { r.fail_reason = v; touch(); renderPatient($('app')); renderSubmitBar(S.b, d); }, '', '沒通過的原因')));
    if (r.tb_result === '未通過' || r.tb_result === '提示後通過') card.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '障礙（選填）' }), seg(S.info.enums.BARRIER, r.barrier, function (v) { r.barrier = v; renderPatient($('app')); }, '', '障礙')));
    if (q.variant && q.variant.commit && r.tb_result && r.tb_result !== '未處理') {
      var on = d.commits[k] !== undefined;
      card.appendChild(h('label', { style: { display: 'flex', gap: '8px', alignItems: 'center', minHeight: '44px' } }, h('input', { type: 'checkbox', checked: on, on: { change: function (e) { if (e.target.checked) { Object.keys(d.commits).forEach(function (x) { delete d.commits[x]; }); d.commits[k] = { learner_id: q.learner_id, item_id: q.item_id, text: q.variant.commit }; } else delete d.commits[k]; } } }), '回家做的一件事：' + q.variant.commit));
    }
    if (q.evidence) card.appendChild(h('details', { open: S.me.novice || null, 'data-more': '1' }, h('summary', { text: '專業依據' }),
      h('div', { text: (q.evidence.type || '') + '｜建議強度：' + (q.evidence.strength || '未分級') + (q.evidence.complete ? '' : '｜依據不完整') }),
      q.evidence.note ? h('div', { text: q.evidence.note }) : null, q.evidence.not_applicable ? h('div', { text: '不適用：' + q.evidence.not_applicable }) : null,
      h('div', null, (q.evidence.sources || []).map(function (s) { return h('div', { text: s.label + (s.verified ? '' : '【未經查證】') }); })),
      q.why ? h('div', { text: '為什麼：' + q.why }) : null));
    card.appendChild(moreTag(refBadge('item', q.item_id, q.item_id === 'HELP' ? '什麼時候要求助' : q.core)));
    if (q.relation !== 'O' && q.cat !== '代講') card.appendChild(h('button', { cls: 'btn quiet', 'data-more': '1', type: 'button', text: '說法不一致', on: { click: function () { var note = prompt('哪裡不一致？（80 字內）'); if (note) api('disagree', { personId: b.person.person_id, itemId: q.item_id, note: note }).then(function () { toast('已送主責職類'); }).catch(fail); } } }));
    if (uiV2()) slimCard(card, q, b, r);
    // 7.4 頁長：已登錄教回結果的卡，把講法收合（教回、障礙、承諾仍在外面）
    var v2Idle = uiV2() && S._activeCard && S._activeCard !== k && !r.tb_result;
    // v1.45.0 D-04 團隊裁決：新版中生存必需與求助警訊卡一律不收合
    var v2Keep = uiV2() && (q.grade === '生存必需' || /^HELP/.test(q.item_id) || ((q.l119 || []).length || (q.led || []).length));
    if ((r.tb_result || v2Idle) && !v2Keep && !(S.cardOpen || {})[k]) {
      var kids = Array.prototype.slice.call(card.children), ti = kids.findIndex(function (x) { return x.classList && x.classList.contains('tbq'); });
      var st0 = uiV2() ? 1 : 2, mv = kids.slice(st0, ti < 0 ? st0 : ti).filter(function (x) { return !x.classList.contains('pq-oft') && !(st0 === 1 && (x.classList.contains('alert') || x.classList.contains('today-done'))); });
      if (mv.length) { var fold = h('details', { cls: 'teach-fold' }, h('summary', { text: r.tb_result ? '講法與內容（已登錄結果，展開重看）' : '講法與內容（輪到這張時展開）' })); mv.forEach(function (x) { fold.appendChild(x); }); fold.addEventListener('toggle', function () { (S.cardOpen = S.cardOpen || {})[k] = fold.open; }); card.insertBefore(fold, kids[ti < 0 ? st0 : ti]); }
    }
    return card;
  }
  function medCard(m) {
    var row = function (k, v) { return v ? h('tr', null, h('th', { text: k }), h('td', { text: v })) : null; };
    return h('table', { cls: 't kv' }, row('為什麼吃', m.why), row('怎麼吃', m.how), row('可能不舒服', m.discomfort), row('自己處理', m.selfcare), row('立即聯絡', m.urgent), row('生病時', m.sickday), row('忘記吃', m.missed), row('要避免', m.avoid), row('品項', m.meds.join('、')), m.complete ? null : h('tr', null, h('td', { colspan: '2', cls: 'err', text: '藥品卡必備欄不完整' })));
  }
  function isChanged(b, d) {
    var planned = b.queue.map(function (q) { return q.learner_id + '|' + q.item_id; });
    var actual = Object.keys(d.results).filter(function (k) { return d.results[k].tb_result && d.results[k].tb_result !== '未處理'; });
    return d.added.length > 0 || planned.some(function (k) { return d.results[k] && d.results[k].tb_result === '未處理'; }) || actual.some(function (k) { return planned.indexOf(k) < 0; });
  }
  /** D45 交付段：本職類其餘主題各一句核心訊息，印進單張「帶回家看的」，不教回、不升層級 */
  function stepDeliver(n, b, d, locked) {
    var s = h('section', { cls: 'step' + (locked ? ' locked' : '') }, h('span', { cls: 'n', text: n }), h('h2', { text: '交付（帶回家看的）' }));
    s.appendChild(h('p', { cls: 'muted', text: '以下各一句印在單張，不需教回；下次會先請病人說說看。預設全部交付，取消勾選即不印。' }));
    s.appendChild(h('p', { id: 'dl-lock', cls: 'hint', text: '生存必需不能取消：一定印在單張，逾期未確認會開保底；只交付不算安全底線完成，要教回通過才算。' }));
    var seen = {};
    b.deliver.forEach(function (x) {
      var k = x.learner_id + '|' + x.item_id; if (seen[k]) return; seen[k] = 1;
      var on = !d.deliverSkip[k];
      s.appendChild(h('label', { cls: 'chk deliver-row' }, h('input', { type: 'checkbox', checked: x.locked ? true : on, disabled: x.locked ? true : null, 'aria-describedby': x.locked ? 'dl-lock' : null, on: { change: function (e) { if (e.target.checked) delete d.deliverSkip[k]; else d.deliverSkip[k] = 1; } } }),
        h('span', null, h('b', { text: x.core }), h('span', { cls: 'muted', text: '｜' + x.learner + (x.locked ? '' : '｜' + x.grade) + (x.absent ? '｜學習者不在場，印照顧者版' : '') + (x.exhausted ? '｜已交付 ' + x.times + ' 次仍未確認，送出即開保底待辦' : x.needFallback ? '｜送出即開保底待辦' : x.locked ? '｜生存必需' : '') + (x.times ? '｜已交付 ' + x.times + ' 次' : '') }))));
    });
    return s;
  }
  function stepWrap(n, b, d, locked) {
    var s = h('section', { cls: 'step' + (locked ? ' locked' : '') }, h('span', { cls: 'n', text: n }), h('h2', { text: '收尾' }));
    s.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '接續安排' }), seg(S.info.enums.CONTINUITY, d.continuity, function (v) { d.continuity = d.continuity === v ? '' : v; touch(); renderPatient($('app')); }, '', '接續'),
      h('div', { cls: 'hint', text: d.certainty === '最後一次' ? '最後一次：請選交班、轉介或結案；出院時承接包會自動交給下一位。' : '選一項；交班與轉介的對象在下方或側欄設定。' })));
    if (d.continuity === '下次見面') s.appendChild(apptForm(b, d));
    if (b.zero_teach) s.appendChild(h('button', { cls: 'btn quiet', type: 'button', text: '本次只做評估或轉介', on: { click: function () { b.queue.concat(d.added).forEach(function (q) { var r = d.results[q.learner_id + '|' + q.item_id]; if (r && !r.tb_result) r.tb_result = '未處理'; }); d.zeroTeach = true; touch(); renderPatient($('app')); } } }));
    var mwb = medWrapBlock(b, d); if (mwb) s.appendChild(mwb);
    s.appendChild(residualForm(b, d));
    s.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '下次建議職類（' + (d.continuity === '交班' ? '必選' : '選填') + '）' }), seg(S.info.roles.map(function (r) { return { v: r.id, t: r.name }; }), d.nextRoles, function (v) { var i = d.nextRoles.indexOf(v); if (i >= 0) d.nextRoles.splice(i, 1); else d.nextRoles.push(v); renderPatient($('app')); }, '', '下次職類')));
    // v1.36.0 A73-28：常用交接句一鍵帶入，仍可改寫（選填）
    var note = h('input', { type: 'text', id: 'nnote', maxlength: '80', value: d.nextNote, list: 'nnote-list', on: { input: function () { d.nextNote = note.value; } } });
    var NOTE_PICKS = ['生存必需還沒教回，請先問教回問句', '病人想多了解用藥，請藥師接續', '照顧者下次才會在場，請對照顧者再講一次', '已約回診，請確認病人帶藥袋', '病人很累，今天只講了求助'];
    s.appendChild(h('div', { cls: 'field' }, h('label', { for: 'nnote', text: '給下一位的一句話（選填）' }), note, h('datalist', { id: 'nnote-list' }, NOTE_PICKS.map(function (x) { return h('option', { value: x }); })),
      h('div', { cls: 'inline note-picks' }, NOTE_PICKS.slice(0, 3).map(function (x) { return h('button', { cls: 'btn quiet', type: 'button', text: x, on: { click: function () { note.value = x; d.nextNote = x; } } }); }))));
    b.others.forEach(function (o) {
      var on = d.refer.some(function (r) { return r.to_role === o.role; });
      s.appendChild(h('label', { style: { display: 'flex', gap: '8px', alignItems: 'center', minHeight: '44px' } }, h('input', { type: 'checkbox', checked: on, on: { change: function (e) { if (e.target.checked) d.refer.push({ to_role: o.role, reason: '需專業深度' }); else d.refer = d.refer.filter(function (r) { return r.to_role !== o.role; }); } } }), '轉介' + o.role_name + '（' + o.count + ' 項：' + o.titles.join('、') + '）'));
    });
    var notDone = h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '今天無法進行？' }), seg(S.info.enums.NOT_DONE, d.notDone, function (v) { d.notDone = d.notDone === v ? '' : v; renderPatient($('app')); renderSubmitBar(b, d); }, '', '未能進行'), h('div', { cls: 'hint', text: '選了就只記錄這次未能進行，不算教學未通過，下次排序不受影響。' }));
    s.appendChild(notDone);
    return s;
  }
  /* ---------- v1.49.0 殘存問題（施工建議書 CT-A-01／A-02；專案負責人 2026-12-09 裁決） ---------- */
  function quickEssential(q) { return q.item_id === 'HELP' || /^HELP/.test(q.item_id) || q.safety || q.highrisk || q.grade === '生存必需'; }
  function quickApply(b, d) {
    d.quickAuto = d.quickAuto || {};
    b.queue.forEach(function (q) { if (quickEssential(q)) return; var k = q.learner_id + '|' + q.item_id, r = d.results[k]; if (!r || !r.tb_result) { d.results[k] = { learner_id: q.learner_id, item_id: q.item_id, variant_id: q.variant ? q.variant.id : '', tb_result: '未處理', tb_mode: q.tb_mode || '口述' }; d.quickAuto[k] = 1; } });
    if (Object.keys(d.quickAuto).length && !d.overrideReason) { d.overrideReason = '時間不足'; d.quickOverride = true; }
  }
  function quickToggle(b, d, on) {
    d.quick = on;
    if (!on) { Object.keys(d.quickAuto || {}).forEach(function (k) { if (d.results[k] && d.results[k].tb_result === '未處理') delete d.results[k]; }); d.quickAuto = {}; if (d.quickOverride) { d.overrideReason = ''; d.quickOverride = false; } }
  }
  function medCheckNeeded(b, d) {
    if (!b.verify_meds) return false;
    var held = {}; (b.held || []).forEach(function (x) { held[x.item_id] = 1; });
    return Object.keys(d.results).some(function (k) { var r = d.results[k]; return held[r.item_id] && r.tb_result && r.tb_result !== '未處理'; });
  }
  /** v1.49.0 CT-A-06／B-02：收尾的用藥兩件事——未核對的處理、本次未談的藥 */
  function medWrapBlock(b, d) {
    var box = h('div', { cls: 'med-wrap' });
    if (medCheckNeeded(b, d)) box.appendChild(h('label', { cls: 'chk med-unverified' }, h('input', { type: 'checkbox', checked: !!d.medUnverified, on: { change: function (e) { d.medUnverified = e.target.checked; touch(); renderSubmitBar(b, d); } } }), '用藥清單逾期或本次有換藥，今天無法核對：先教共通安全句（送出後自動留給藥師，期限 3 天）'));
    var U = b.meds_untalked || [];
    if (U.length) box.appendChild(h('p', { cls: 'hint meds-untalked', text: '本次未談的藥：' + U.map(function (x) { return (x.names.join('、') || x.med_class) + (x.high_risk ? '（高風險）' : ''); }).join('；') + '。下次接觸會優先排入；高風險類別首次衛教不佔本次上限。' }));
    return box.children.length ? box : null;
  }
  function residualsDone(b, d) {
    var R = b.residuals || []; if (!R.length) return true;
    return R.every(function (x) { var a = (d.resAck || {})[x.id]; return a && a.action && (a.action !== '已解決' || a.note) && (a.action !== '轉交' || a.to_role); });
  }
  function needNext(d) {
    var f = Object.keys(d.results).some(function (k) { var r = d.results[k]; return r.tb_result === '未通過' || r.tb_result === '提示後通過'; });
    return f || (d.residuals || []).length > 0;
  }
  /** 承接：上一位留下的問題逐筆處置；非主責職類只能「續追」 */
  function residualAckBlock(b, d) {
    var R = b.residuals || []; if (!R.length) return null;
    d.resAck = d.resAck || {};
    var box = h('div', { cls: 'residual-ack', role: 'region', 'aria-label': '上一位留下的問題' }, h('h3', { text: '上一位留下的問題（' + R.length + '）：每筆都要選一個處置' }));
    R.forEach(function (x) {
      var a = d.resAck[x.id] || {};
      var opts = x.mine ? ['續追', '已解決', '轉交', '不適用'] : ['續追'];
      var head = '［' + x.kind + (x.severity === '需當天處理' ? '｜需當天處理' : '') + '］' + (x.target_name ? x.target_name + '：' : '') + x.note;
      var meta = '主責 ' + x.owner_name + '｜期限 ' + (x.due || '未定') + (x.overdue ? '（逾期 ' + x.overdue + ' 天）' : '') + '｜' + x.from_role + ' ' + x.from_date + ' 留下' + (x.pcne_p ? '｜' + x.pcne_p + (x.pcne_c ? '、' + x.pcne_c : '') : '') + (x.last_ack ? '｜最近：' + x.last_ack.role + ' ' + x.last_ack.date + ' ' + x.last_ack.action : '');
      var row = h('div', { cls: 'res-row' + (a.action ? ' acked' : '') + (x.overdue ? ' overdue' : '') }, h('div', { cls: 't', text: head }), h('div', { cls: 'muted', text: meta }),
        seg(opts, a.action, function (v) { d.resAck[x.id] = { action: v, note: a.note || '', to_role: a.to_role || '' }; touch(); renderPatient($('app')); renderSubmitBar(b, d); }, '', '問題處置'),
        x.mine ? null : h('div', { cls: 'hint', text: '這筆由' + x.owner_name + '主責；您選「續追」表示已讀，仍由主責處理。' }));
      if (a.action === '已解決' || a.action === '不適用') {
        var inp = h('input', { type: 'text', maxlength: '40', value: a.note || '', 'aria-label': '處置結果', placeholder: a.action === '已解決' ? '結果（必填，40 字內）' : '原因（選填）', on: { input: function () { d.resAck[x.id].note = inp.value.trim(); renderSubmitBar(b, d); } } });
        row.appendChild(inp);
      }
      if (a.action === '轉交') row.appendChild(seg(S.info.roles.filter(function (r) { return r.id !== x.owner; }).map(function (r) { return { v: r.id, t: r.name }; }), a.to_role, function (v) { d.resAck[x.id].to_role = v; renderPatient($('app')); renderSubmitBar(b, d); }, '', '轉交職類'));
      box.appendChild(row);
    });
    return box;
  }
  /** 收尾：留給下一位的問題（0–3 筆；有主責、期限、PCNE 主碼） */
  function residualForm(b, d) {
    d.residuals = d.residuals || [];
    var E = S.info.enums, box = h('div', { cls: 'field residual-form' }, h('span', { cls: 'lab', text: '留給下一位的問題（' + d.residuals.length + '／3，選填）' }),
      h('div', { cls: 'hint', text: '還沒解決、需要人接手的事才寫；會進入主責職類的待辦，下一位承接時一定要處置。' }));
    d.residuals.forEach(function (r, i) {
      var med = r.kind === '用藥相關' || r.kind === '疑似藥物不良反應';
      var card = h('div', { cls: 'res-new' }, h('div', { cls: 'inline' }, h('b', { text: '第 ' + (i + 1) + ' 筆' }), h('button', { cls: 'btn quiet', type: 'button', text: '刪除', on: { click: function () { d.residuals.splice(i, 1); touch(); renderPatient($('app')); renderSubmitBar(b, d); } } })));
      card.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '類型' }), seg(E.RESIDUAL_KIND, r.kind, function (v) { r.kind = v; if (v === '疑似藥物不良反應' && !r.pcne_p) r.pcne_p = 'P2 治療安全'; touch(); renderPatient($('app')); renderSubmitBar(b, d); }, '', '問題類型')));
      if (r.kind === '疑似藥物不良反應') card.appendChild(h('p', { cls: 'alert mid', role: 'note', text: '本系統不取代院內藥物不良反應通報：請依院內流程通報，並在這裡留下追蹤。需當天處理者請直接電話聯絡主責。' }));
      if (med && b.meds.length) {
        var sel = h('select', { 'aria-label': '相關藥品', on: { change: function () { r.target = sel.value; } } }, [h('option', { value: '', text: '相關藥品（選填）' })].concat(b.meds.map(function (m) { return h('option', { value: m.med_id, text: m.name, selected: m.med_id === r.target }); })));
        card.appendChild(sel);
      }
      var nt = h('input', { type: 'text', maxlength: '40', value: r.note || '', 'aria-label': '一句說明', placeholder: '一句說明（必填，40 字內，不寫姓名病歷號）', on: { input: function () { r.note = nt.value.trim(); renderSubmitBar(b, d); } } });
      card.appendChild(nt);
      card.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '主責職類' }), seg(S.info.roles.map(function (x) { return { v: x.id, t: x.name }; }), r.owner_role, function (v) { r.owner_role = v; renderPatient($('app')); renderSubmitBar(b, d); }, '', '主責職類')));
      card.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '期限（天）' }), seg(E.RESIDUAL_DUE_DAYS.map(String), String(r.due_days || 7), function (v) { r.due_days = Number(v); renderPatient($('app')); }, '', '期限'),
        seg(E.RESIDUAL_SEVERITY, r.severity || '一般', function (v) { r.severity = v; renderPatient($('app')); }, '', '急迫性')));
      if (med) {
        card.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '問題類型（PCNE' + (r.kind === '用藥相關' ? '，必選' : '') + '）' }), seg(E.PCNE_P, r.pcne_p, function (v) { r.pcne_p = v; renderPatient($('app')); renderSubmitBar(b, d); }, '', 'PCNE 問題')));
        card.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '原因類型（PCNE，選填）' }), seg(E.PCNE_C, r.pcne_c, function (v) { r.pcne_c = r.pcne_c === v ? '' : v; renderPatient($('app')); }, '', 'PCNE 原因')));
      }
      box.appendChild(card);
    });
    if (d.residuals.length < 3) box.appendChild(h('button', { cls: 'btn quiet', type: 'button', text: '＋ 新增一筆', on: { click: function () { d.residuals.push({ kind: '', note: '', owner_role: S.me.acting_role, due_days: 7, severity: '一般', pcne_p: '', pcne_c: '', target: '' }); touch(); renderPatient($('app')); renderSubmitBar(b, d); } } }));
    return box;
  }
  function missing(b, d) {
    if (d.notDone) return [];
    var m = [];
    if (d.ack.length < 4) m.push('承接確認');
    if (!residualsDone(b, d)) m.push('上一位留下的問題');
    if (b.place && b.place.need_ward && !d.ward) m.push('病房');
    if (b.place && b.place.need_dept && !d.dept) m.push('科別');
    b.queue.concat(d.added).forEach(function (q) { var r = d.results[q.learner_id + '|' + q.item_id]; if (!r || !r.tb_result) m.push('教回結果'); });
    if (isChanged(b, d) && !d.overrideReason && !(d.zeroTeach && b.zero_teach)) m.push('改選理由');
    b.pending_commits.forEach(function (c) { if (!d.followups[c.learner_id + '|' + c.item_id]) m.push('承諾追問'); });
    b.elements_bedside.filter(function (e) { return e.mine && e.required && e.due; }).forEach(function (e) { if (d.elements[e.id] === undefined) m.push(e.name); });
    // v1.49.0 CT-A-03／A-04：沒通過的原因、接續必選、交班或轉介對象、留給下一位的問題要填完
    var anyFail = false; Object.keys(d.results).forEach(function (k) { var r = d.results[k]; if (r.tb_result === '未通過' || r.tb_result === '提示後通過') { anyFail = true; if (!r.fail_reason) m.push('沒通過的原因'); } });
    var resN = (d.residuals || []).length;
    (d.residuals || []).forEach(function (r) { if (!r.kind || !r.note || !r.owner_role || ((r.kind === '用藥相關') && !r.pcne_p)) m.push('留給下一位的問題未填完'); });
    // v1.49.0 CT-A-06：教了「先核實」中的藥物類別卡，須先核對或勾「今天無法核對」
    if (medCheckNeeded(b, d) && !d.medUnverified) m.push('用藥核對（或勾今天無法核對）');
    if ((anyFail || resN || (medCheckNeeded(b, d) && d.medUnverified)) && !d.continuity) m.push('接下來');
    if (d.continuity === '交班' && !(d.nextRoles || []).length) m.push('交給哪個職類');
    if (d.continuity === '轉介' && !(d.refer || []).length) m.push('轉介職類');
    return m.filter(function (x, i) { return m.indexOf(x) === i; });
  }
  /** v1.46.0 D14：尚缺清單可點，跳到第一張未登錄教回結果的卡 */
  function missJump(b, d, m) {
    if (m.indexOf('教回結果') < 0) return null;
    var q = b.queue.concat(d.added).filter(function (x) { var r = d.results[x.learner_id + '|' + x.item_id]; return !(r && r.tb_result); })[0];
    if (!q) return null;
    return h('button', { cls: 'btn quiet', type: 'button', 'data-read': '1', text: '到「' + String(q.core || '').slice(0, 12) + '」', on: { click: function () { var el = document.querySelector('article.focus[data-key="' + q.learner_id + '|' + q.item_id + '"]'); if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('flash'); setTimeout(function () { el.classList.remove('flash'); }, 1500); } } } });
  }
  function renderSubmitBar(b, d) {
    var m = missing(b, d);
    var btn = h('button', { cls: 'btn', type: 'button', disabled: m.length ? true : null, text: d.notDone ? '記錄未能進行' : '送出並產生單張', on: { click: function () { submitEncounter(btn); } } });
    var oq = S.thread && S.thread.person_id === b.person.person_id ? S.thread.open_questions : 0;
    // 13.9 送出檢核：指定給本人或本職類的「提問」未回 → 可一鍵回「稍後回覆」，不阻擋送出
    var myQ = oq && !(S.laterSent || {})[b.person.person_id] ? (S.thread.items || []).filter(function (x) { return x.kind === 'msg' && x.type === '提問' && !x.mine && !x.closed && !x.recalled && (!x.to_role || x.to_role === S.me.acting_role); }) : [];
    var laterBtn = myQ.length ? h('button', { cls: 'btn quiet', type: 'button', text: '一鍵回「稍後回覆」（' + myQ.length + '）', on: { click: function () {
      laterBtn.disabled = true;
      myQ.reduce(function (pr, x) { return pr.then(function () { return api('msg.send', { personId: b.person.person_id, type: '知會', toRole: x.from_role_id || '', text: '收到，稍後回覆。', ref: x.ref || null }); }); }, Promise.resolve())
        .then(function () { (S.laterSent = S.laterSent || {})[b.person.person_id] = 1; S.threadAt = 0; toast('已回覆稍後處理'); renderSubmitBar(b, d); }).catch(function (e) { laterBtn.disabled = false; fail(e); });
    } } }) : null;
    var pqBtn = b.pq ? h('button', { cls: 'btn pqbtn', type: 'button', id: 'pqopen', 'aria-haspopup': 'dialog', text: '病人問了問題', on: { click: function () { pqOpen(b); } } }) : null;
    setBar([pqBtn, laterBtn, h('div', { cls: 'msg', 'aria-live': 'polite' }, m.length ? [h('span', { text: '尚缺：' }), h('b', { text: m.join('、') }), missJump(b, d, m)] : '可以送出', oq ? h('span', { cls: 'oq', text: '｜有 ' + oq + ' 則留言待您回覆（不影響送出）' }) : null), btn]);
  }
  function submitEncounter(btn) {
    var b = S.b, d = S.draft; btn.disabled = true;
    var results = Object.keys(d.results).map(function (k) { return d.results[k]; }).filter(function (r) { return r.tb_result; });
    var payload = {
      personId: d.pid, setting: b.setting, learnerIds: d.learnerIds, handoverAck: d.ack, ackSeconds: d.ackSeconds, fillSeconds: Math.round((Date.now() - d.openTs) / 1000), clicks: d.clicks,
      events: d.events, result: d.notDone ? '未能進行' : '完成', notDoneReason: d.notDone || '', curiosity: d.curiosity, time: d.time, primary: d.primary, wanted: d.wanted, communication: d.communication,
      elements: d.elements, prepId: b.prep ? b.prep.id : '', readmitBarrier: d.readmitBarrier,
      commitFollowups: Object.keys(d.followups).map(function (k) { return d.followups[k]; }),
      results: d.notDone ? [] : results, commits: Object.keys(d.commits).map(function (k) { return d.commits[k]; }),
      overrideReason: d.overrideReason, nextNote: d.nextNote, nextRoles: d.nextRoles, refer: d.refer, medChanges: d.medChanges || [],
      certainty: d.certainty, continuity: d.continuity, bed: d.bed, ward: d.ward || '', dept: d.dept || '', deliverSkip: Object.keys(d.deliverSkip),
      nextAppt: d.continuity === '下次見面' && d.nextAppt && d.nextAppt.date ? d.nextAppt : null,
      // v1.49.0 CT-A-01／A-02：處置上一位的問題、留給下一位的問題
      residualAcks: Object.keys(d.resAck || {}).map(function (k) { var a = d.resAck[k]; return { id: k, action: a.action, note: a.note || '', to_role: a.to_role || '' }; }),
      residuals: (d.residuals || []).filter(function (r) { return r.kind; }),
      medUnverified: !!d.medUnverified, quick: !!d.quick,
      medMiss: d.medMiss || undefined, toPH: d.toPH && d.toPH.length ? d.toPH : undefined
    };
    api('submitEncounter', payload, { idemKey: d.idemKey }).then(function (r) {
      d.dirty = false; dropDraft(d.pid); S.medDraft = null; if (r.high_note) highSay(r.high_note, r.high_to_ph || []);
      if (r.replay) { toast('已送出過，不會重複寫入'); location.hash = '#/'; return; }
      if (!r.handout) { toast('已記錄'); S.draft = null; S.b = null; location.hash = '#/'; return; }
      S.handout = { pid: d.pid, id: r.handout.handout_id, draft: r.handout.draft, sections: r.handout.sections, note: r.note, comm: d.communication, completeness: r.completeness, edits: { points: [], hidden: {}, selfWritten: [] } };
      S.draft = null; S.b = null;
      location.hash = '#/handout';
    }).catch(function (e) {
      btn.disabled = false; if (e.code === 'HIGH_MED_REQUIRED') return highAsk(e, d, btn); toast(e.message);
      // v1.6.5 D-02：送出失敗須持續可見，直到成功或離開；草稿保留在本分頁
      var bar = btn.parentNode, old = bar && bar.querySelector('.submit-err'); if (old) old.remove();
      if (bar) bar.insertBefore(h('p', { cls: 'err submit-err', role: 'alert', text: '尚未送出（' + new Date().toTimeString().slice(0, 5) + '）：' + e.message + '。紀錄仍在這個分頁，請再按一次送出。' }), btn);
    });
  }

  /** 舊畫面送出後：後端自動把沒談的高警訊藥交給藥師，要讓同仁看到是哪幾顆 */
  function highSay(t, L) {
    var old = document.getElementById('hi5'); if (old) old.remove(); var b = h('button', { cls: 'btn', type: 'button', text: '知道了', on: { click: function () { box.remove(); } } });
    var box = h('section', { id: 'hi5', cls: 'alert high hi5', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'hi5t' }, h('h2', { id: 'hi5t', text: '已經送出。高警訊藥還沒談，交給藥師了' }), L.length ? h('ul', null, L.map(function (n) { return h('li', null, h('strong', { text: n })); })) : null, h('p', { text: t }), h('p', { text: '病人還在的話，請現在打電話請藥師過來。' }), h('div', { cls: 'hi5-b' }, b));
    document.body.appendChild(box); b.focus(); box.addEventListener('keydown', function (e) { if (e.key === 'Escape') box.remove(); if (e.key === 'Tab') { e.preventDefault(); b.focus(); } });
  }
  /** v2.0.0 反證 16：舊畫面出院時，高警訊藥還沒談。說清楚是哪幾顆，給兩條路；答案都留著 */
  function highAsk(e, d, btn) {
    var L = ((e.extra || {}).meds || []).map(function (m) { return m.name; }).filter(Boolean), q = S.b.queue.concat(d.added).filter(function (x) { return ((e.extra || {}).meds || []).some(function (m) { return m.item_id && m.item_id === x.item_id; }); })[0], old = document.getElementById('hi5'); if (old) old.remove();
    var go = function (x) { var el = document.querySelector('article.focus[data-key="' + x.learner_id + '|' + x.item_id + '"]'); if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('flash'); setTimeout(function () { el.classList.remove('flash'); }, 1500); } else toast('請用「加選項目」把這顆藥加進來'); };
    var box = h('section', { id: 'hi5', cls: 'alert high hi5', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'hi5t', tabindex: '-1' }, h('h2', { id: 'hi5t', text: '還沒送出：今天要出院，高警訊藥還沒談' }), h('ul', null, (L.length ? L : [e.message]).map(function (t) { return h('li', null, h('strong', { text: t })); })), h('p', { text: '這種藥吃錯或突然停，會馬上出事。選一個，填過的都還在。' }),
      h('div', { cls: 'hi5-b' }, h('button', { cls: 'btn', type: 'button', text: q ? '現在談' : '沒有題目，請藥師到床邊', on: { click: function () { box.remove(); if (q) go(q); else toast('請先打電話請藥師到床邊，談過再送出'); } } }), h('button', { cls: 'btn quiet', type: 'button', text: '交給藥師今天完成，送出', on: { click: function () { d.toPH = L.slice(); saveDraft(); box.remove(); submitEncounter(btn); } } })));
    document.body.appendChild(box); box.focus({ preventScroll: true });
    box.addEventListener('keydown', function (ev) { var f = box.querySelectorAll('button'); if (ev.key === 'Escape') { box.remove(); btn.focus(); } if (ev.key === 'Tab') { if (!ev.shiftKey && document.activeElement === f[f.length - 1]) { ev.preventDefault(); f[0].focus(); } else if (ev.shiftKey && (document.activeElement === f[0] || document.activeElement === box)) { ev.preventDefault(); f[f.length - 1].focus(); } } });
    window.addEventListener('hashchange', function off() { window.removeEventListener('hashchange', off); box.remove(); });
  }

  /** 停復藥紀錄（R-09）：暫停或預定停藥，含吃回條件與日期；伺服器驗證 */
  function holdForm(b) {
    var v = { type: '' }, box = h('div');
    var med = h('select', { 'aria-label': '暫停的藥' }, b.meds.map(function (m) { return h('option', { value: m.med_id, text: m.name }); }));
    var cond = h('input', { type: 'text', id: 'hcond', maxlength: '60', placeholder: '例：可以正常吃飯後' });
    var date = h('input', { type: 'date', id: 'hdate' });
    var dl = h('label', { for: 'hdate', text: '確認日' });
    var draw = function () { clear(box).appendChild(seg(S.info.enums.HOLD_TYPE, v.type, function (x) { v.type = x; dl.textContent = x === '預定停藥' ? '預定停藥日' : '確認日（何時再確認能否吃回）'; draw(); }, '', '暫停類型')); };
    draw();
    med.id = 'hmed';
    return h('details', { cls: 'noprint' }, h('summary', { text: '登錄暫停或預定停藥' }),
      h('div', { cls: 'field' }, h('label', { for: 'hmed', text: '藥' }), med), h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '類型' }), box),
      h('div', { cls: 'field' }, h('label', { for: 'hcond', text: '吃回條件' }), cond), h('div', { cls: 'field' }, dl, date),
      h('button', { cls: 'btn quiet', type: 'button', text: '登錄', on: { click: function () {
        api('setMedHold', { personId: b.person.person_id, setting: b.setting, medId: med.value, type: v.type, resumeCondition: cond.value, date: date.value }).then(function (nb) { S.b = nb; toast('已登錄'); renderPatient($('app')); }).catch(fail);
      } } }));
  }
  /** 新增學習者（R-09）：例如照顧者第二次才出現 */
  function learnerForm(b) {
    var v = { type: '', literacy: '未評估', language: '國語' }, box = h('div');
    var draw = function () { clear(box).appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '學習者類型' }), seg(S.info.enums.LEARNER_TYPE.filter(function (x) { return x !== '本人'; }), v.type, function (x) { v.type = x; draw(); }, '', '學習者類型'))); box.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '識能' }), seg(S.info.enums.LITERACY, v.literacy, function (x) { v.literacy = x; draw(); }, '', '學習者識能'))); if (S.info.enums.LANGUAGE) box.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '慣用語言' }), seg(S.info.enums.LANGUAGE, v.language, function (x) { v.language = x; draw(); }, '', '學習者慣用語言'), h('div', { cls: 'hint', text: '單張目前只有中文；非國語者請改用口說或示範確認。' }))); };
    draw();
    return h('details', { cls: 'noprint' }, h('summary', { text: '新增學習者（家屬或照顧者）' }), box,
      h('button', { cls: 'btn quiet', type: 'button', text: '新增', on: { click: function () {
        if (!v.type) { toast('請選學習者類型'); return; }
        api('addLearner', { personId: b.person.person_id, setting: b.setting, learner: { type: v.type, literacy: v.literacy, language: v.language, giver: v.type === '主要照顧者' } }).then(function (r) { S.b = r.bundle; toast('已新增'); renderPatient($('app')); }).catch(fail);
      } } }));
  }
  /** 照護設定：照護目標（care_goal）、疾病知情（disclosure）；只對有該能力的職類顯示 */
  function carePanel(b) {
    var caps = S.me.caps, p = h('div', { cls: 'panel' }, h('h3', { text: '照護設定' }));
    var refresh = function (nb) { S.b = nb; renderPatient($('app')); };
    // N09：照護目標改變會改變全部職類的教學佇列，點選後須再按「確認變更」才寫入
    if (caps.indexOf('care_goal') >= 0) {
      var cur = b.person.care_goal || '一般', cg = h('div'), cgBox = h('div');
      var drawCg = function (pick) {
        clear(cgBox).appendChild(seg(S.info.enums.CARE_GOAL, pick, function (v) { drawCg(v); }, '', '照護目標'));
        clear(cg); if (pick !== cur) cg.appendChild(h('div', { cls: 'inline' }, h('p', { cls: 'hint', text: '將由「' + cur + '」改為「' + pick + '」，所有職類的教學項目會重排。' }),
          h('button', { cls: 'btn', type: 'button', text: '確認變更', on: { click: function () { api('setCareGoal', { personId: b.person.person_id, goal: pick, setting: b.setting }).then(function (nb) { toast('照護目標：' + pick); refresh(nb); }).catch(fail); } } }),
          h('button', { cls: 'btn ghost', type: 'button', text: '取消', on: { click: function () { drawCg(cur); } } })));
      };
      drawCg(cur);
      p.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '照護目標' }), cgBox, cg));
    }
    if (caps.indexOf('disclosure') >= 0) b.diseases.filter(function (x) { return x.level !== '共病標記'; }).forEach(function (x) {
      p.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: x.name + '：病人是否知道診斷' + (x.disclosure ? '' : '（尚無紀錄）') }), seg(S.info.enums.DISCLOSURE, x.disclosure || null, function (v) { api('setDisclosure', { personId: b.person.person_id, diseaseId: x.id, disclosure: v }).then(function () { return api('recomputeQueue', { personId: b.person.person_id, setting: b.setting }); }).then(function (nb) { toast(x.name + '：' + v); refresh(nb); }).catch(fail); }, '', x.name + '知情')));
    });
    return p.childNodes.length > 1 ? p : null;
  }
  /** 異常通報：內容錯誤、與醫囑不符等，送 L3 處理 */
  function incidentForm(ctx) {
    var v = { type: '' }, box = h('div'), desc = h('textarea', { id: 'incdesc', maxlength: '300' });
    var draw = function () { clear(box).appendChild(seg(S.info.enums.INCIDENT_TYPE, v.type, function (x) { v.type = x; draw(); }, '', '通報類型')); };
    draw();
    return h('details', { cls: 'noprint' }, h('summary', { text: '異常通報' }), h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '類型' }), box),
      h('div', { cls: 'field' }, h('label', { for: 'incdesc', text: '發生什麼事（300 字內）' }), h('div', { cls: 'hint', text: '不要寫病人姓名或病歷號。' }), desc), h('button', { cls: 'btn quiet', type: 'button', text: '送出通報', on: { click: function () {
      api('incident.report', Object.assign({ type: v.type, desc: desc.value }, ctx)).then(function () { toast('已通報，系統管理者會處理'); desc.value = ''; }).catch(fail);
    } } }));
  }
  /* ---------- D50 照護預定 ---------- */
  var WD = ['日', '一', '二', '三', '四', '五', '六'];
  /** H14：病人端系統字句由後端字典帶入（舊草稿無 ui 時用同字預設） */
  function U(k, d) { var D0 = (S.handout && S.handout.draft) || {}; return (D0.ui && D0.ui[k]) || d; }
  /** M6：合成卡在前（同主題跨疾病），其餘逐句 */
  function deliverBody(D, liFor) {
    liFor = liFor || function (t) { return h('li', { text: t }); };
    var cards = D.deliver_cards || [], used = {};
    cards.forEach(function (c) { c.lines.forEach(function (l) { used[l] = 1; }); });
    var wrap = h('div');
    cards.forEach(function (c) { wrap.appendChild(h('div', { cls: 'm6card' }, c.title ? h('div', { cls: 'm6t', text: c.title }) : null, h('ul', null, c.lines.map(function (l) { return D.deliver.indexOf(l) >= 0 ? liFor(l) : h('li', { text: l }); })))); });
    var rest = (D.deliver || []).filter(function (l) { return !used[l]; });
    if (rest.length) wrap.appendChild(h('ul', null, rest.map(liFor)));
    return wrap;
  }
  function fmtDate(ymd) { var t = new Date(ymd + 'T00:00:00'); return (t.getMonth() + 1) + '月' + t.getDate() + '日（' + WD[t.getDay()] + '）'; }
  function ymdLocal(t) { return t.getFullYear() + '-' + ('0' + (t.getMonth() + 1)).slice(-2) + '-' + ('0' + t.getDate()).slice(-2); }
  function addDaysL(ymd, n) { var t = new Date(ymd + 'T00:00:00'); t.setDate(t.getDate() + n); return ymdLocal(t); }
  /** 病人用行事曆檔：只有日期、時段、地點、職類；不含疾病名、姓名、病歷號 */
  function downloadIcs(NA) {
    var d = NA.date.replace(/-/g, ''), st = NA.time ? NA.time.replace(':', '') : NA.ics.start, en = NA.time ? ('0' + (Number(NA.time.slice(0, 2)) + 1)).slice(-2) + NA.time.slice(3) : NA.ics.end;
    var esc = function (x) { return String(x || '').replace(/[\\,;]/g, function (c) { return '\\' + c; }); };
    var ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//CareTeam//ZH-TW', 'BEGIN:VEVENT', 'UID:' + d + st + '-' + Math.random().toString(36).slice(2) + '@careteam', 'DTSTAMP:' + new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z',
      'DTSTART:' + d + 'T' + st + '00', 'DTEND:' + d + 'T' + en + '00', 'SUMMARY:' + esc(NA.role + (NA.phone ? '電話聯絡' : '見面')), NA.place ? 'LOCATION:' + esc(NA.place) : '', 'DESCRIPTION:' + esc((NA.bring.length ? U('BRING_LEAD', '請帶：') + NA.bring.join('、') + '。' : '') + (NA.note || '')), 'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).join('\r\n');
    var a = h('a', { href: URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })), download: 'next-visit.ics' }); document.body.appendChild(a); a.click(); a.remove();
  }
  function apptForm(b, d) {
    var A = b.appts || { types: [], slots: [], places: [] };
    if (!d.nextAppt) d.nextAppt = { type: A.types[1] || A.types[0], date: '', slot: A.slots[0], place: '', time: '', fromSuggestion: false };
    var na = d.nextAppt, box = h('div', { cls: 'appt-form' });
    var setDate = function (v, sug) { na.date = v; na.fromSuggestion = !!sug; if (sug) na.link = { kind: 'suggest', key: sug.key }; else delete na.link; d.certainty = v ? '已約下次' : d.certainty; touch(); renderPatient($('app')); };
    if ((b.appt_suggestions || []).length) box.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '系統建議日（按下才採用；依紀錄計算的聯絡建議，不是醫囑，停藥或復藥日以醫囑為準）' }), h('div', { cls: 'chips sug' }, b.appt_suggestions.slice(0, 4).map(function (x) { return h('button', { type: 'button', cls: 'chip-btn', 'aria-pressed': String(na.date === x.date && na.fromSuggestion), title: x.reason, on: { click: function () { setDate(x.date, x); } } }, fmtDate(x.date), h('span', { cls: 'muted', text: '｜' + x.reason })); }))));
    var di = h('input', { type: 'date', id: 'adate', min: A.today, value: na.date, on: { change: function () { setDate(di.value, null); } } });
    // 13.10 接續段：快選一週、兩週、一個月、三個月或選日期
    var qd = function (days, months) { var t = new Date(A.today + 'T00:00:00'); if (months) t.setMonth(t.getMonth() + months); else t.setDate(t.getDate() + days); return ymdLocal(t); };
    var quick = [['一週', qd(7)], ['兩週', qd(14)], ['一個月', qd(0, 1)], ['三個月', qd(0, 3)]];
    box.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '快選' }), seg(quick.map(function (x) { return { v: x[1], t: x[0] + '（' + fmtDate(x[1]) + '）' }; }), na.date, function (v) { setDate(v, null); }, '', '快選下次見面')));
    box.appendChild(h('div', { cls: 'field' }, h('label', { for: 'adate', text: '下次見面日期' }), di));
    box.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '時段' }), seg(A.slots, na.slot, function (v) { na.slot = v; renderPatient($('app')); }, '', '時段')));
    box.appendChild(h('details', null, h('summary', { text: '類型、地點、時刻（選填）：' + na.type + (na.place ? '｜' + na.place : '') }),
      h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '類型' }), seg(A.types, na.type, function (v) { na.type = v; renderPatient($('app')); }, '', '預定類型')),
      h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '地點' }), seg(A.places, na.place, function (v) { na.place = na.place === v ? '' : v; renderPatient($('app')); }, '', '地點')),
      h('div', { cls: 'field' }, h('label', { for: 'atime', text: '時刻' }), h('input', { type: 'time', id: 'atime', value: na.time, on: { change: function (e) { na.time = e.target.value; } } }))));
    var same = (A.upcoming || []).filter(function (a) { return na.date && Math.abs((new Date(a.date) - new Date(na.date)) / 86400000) <= 7; });
    if (same.length) box.appendChild(h('p', { cls: 'hint', text: '前後 7 天已有：' + same.map(function (a) { return fmtDate(a.date) + ' ' + a.role_name + a.type; }).join('、') + '。可考慮同日見面，減少病人往返。' }));
    box.appendChild(h('p', { cls: 'hint', text: '這是團隊的照護預定，不是門診掛號；不會通知病人。日期會印在單張上。' }));
    return box;
  }
  function apptSidePanel(b) {
    var A = b.appts, box = h('div', { cls: 'panel appt-side' }, h('h3', { text: '照護預定' }));
    if (!A.upcoming.length) box.appendChild(h('p', { cls: 'muted', text: '沒有未來的預定。' }));
    A.upcoming.forEach(function (a) {
      var act = h('div', { cls: 'inline' });
      var pickReason = function (action) {
        clear(act);
        var nd = h('input', { type: 'date', 'aria-label': '新日期', min: A.today, value: a.date });
        if (action === '改期') act.appendChild(nd);
        act.appendChild(seg(A.reasons, '', function (r) { api('appt.update', { personId: b.person.person_id, apptId: a.id, action: action, reason: r, date: nd.value }).then(function (d) { b.appts = d.list; S.threadAt = 0; /* VR11-12：預定變更後對話串立即重取 */ toast(action === '改期' ? '已改期' : '已取消'); renderPatient($('app')); }).catch(fail); }, '', action + '原因'));
      };
      if (a.status === '預定') { act.appendChild(h('button', { cls: 'btn quiet', type: 'button', text: '改期', on: { click: function () { pickReason('改期'); } } })); act.appendChild(h('button', { cls: 'btn quiet', type: 'button', text: '取消', on: { click: function () { pickReason('取消'); } } })); }
      box.appendChild(h('div', { cls: 'appt-row' }, h('div', null, h('b', { text: fmtDate(a.date) + ' ' + a.slot }), h('span', { cls: 'muted', text: '｜' + a.role_name + ' ' + a.type + (a.place ? '｜' + a.place : '') + (a.source === '系統建議' ? '｜系統建議' : '') })), act, refBadge('appt', a.id, fmtDate(a.date) + ' ' + a.role_name + a.type)));
    });
    if (A.recent.length) box.appendChild(h('details', null, h('summary', { text: '近 30 天紀錄 ' + A.recent.length + ' 筆' }), h('ul', null, A.recent.map(function (a) { return h('li', { text: a.date + ' ' + a.role_name + a.type + '｜' + a.status + (a.reason ? '（' + a.reason + '）' : '') }); }))));
    return box;
  }
  function calendarPage(app) {
    var st = S.cal || (S.cal = { scope: 'mine', view: '清單', from: '', today: '' });
    // 以伺服器日期為準（瀏覽器時鐘可能不同）
    if (!st.from) { api('appt.list', { scope: st.scope }).then(function (d) { st.today = d.from; st.from = st.view === '月' ? d.from.slice(0, 8) + '01' : d.from; route(); }).catch(function (e) { fail(e, app); }); return; }
    var TODAY = st.today;
    app.appendChild(h('h1', { text: '行事曆' }));
    app.appendChild(h('p', { cls: 'lede', text: '團隊的照護預定：自己的、本職類的' + (S.me.acting_role === 'CM' ? '、收案病人的' : '') + '。只顯示稱謂與病歷號末四碼，時段只算人數不設名額。' }));
    var scopes = [{ v: 'mine', t: '我的' }, { v: 'role', t: '本職類' }]; if (S.me.acting_role === 'CM') scopes.push({ v: 'case', t: '收案病人' });
    var bar = h('div', { cls: 'inline cal-bar' }, seg(scopes, st.scope, function (v) { st.scope = v; route(); }, '', '範圍'), seg(['清單', '週', '月'], st.view, function (v) { st.view = v; if (v === '月') st.from = st.from.slice(0, 8) + '01'; route(); }, '', '檢視'),
      h('button', { cls: 'btn quiet', type: 'button', text: '往前', on: { click: function () { st.from = st.view === '月' ? addMonth(st.from, -1) : addDaysL(st.from, st.view === '週' ? -7 : -28); route(); } } }),
      h('button', { cls: 'btn quiet', type: 'button', text: '今天', on: { click: function () { st.from = ''; route(); } } }),
      h('button', { cls: 'btn quiet', type: 'button', text: '往後', on: { click: function () { st.from = st.view === '月' ? addMonth(st.from, 1) : addDaysL(st.from, st.view === '週' ? 7 : 28); route(); } } }));
    app.appendChild(bar);
    var out = h('div', { cls: 'cal-out', 'aria-live': 'polite' }); app.appendChild(out);
    var to = st.view === '月' ? addDaysL(addMonth(st.from, 1), -1) : addDaysL(st.from, st.view === '週' ? 6 : 27);
    api('appt.list', { scope: st.scope, from: st.from, to: to }).then(function (d) {
      var byDate = {}; d.rows.forEach(function (a) { (byDate[a.date] = byDate[a.date] || []).push(a); });
      var row = function (a) { return h('li', { cls: 'st-' + a.status }, h('div', { cls: 'main' }, h('div', { cls: 't', text: a.slot + (a.time ? ' ' + a.time : '') + '　' + (a.title || '未填稱謂') + '　' + a.tail }), h('div', { cls: 'muted', text: a.role_name + ' ' + a.type + (a.place ? '｜' + a.place : '') + (a.to_name ? '｜' + a.to_name : '') })), h('span', { cls: 'chip ' + (a.status === '已完成' ? 'ok' : a.status === '未到' ? 'warn' : ''), text: a.status })); };
      if (!d.rows.length) out.appendChild(h('p', { cls: 'muted', text: d.from + ' 到 ' + d.to + ' 沒有照護預定。到病人收尾選「下次見面」即可建立。' }));
      if (st.view === '月') {
        var first = new Date(st.from + 'T00:00:00'), grid = h('div', { cls: 'cal-month', role: 'group', 'aria-label': st.from.slice(0, 7) + ' 月曆' });
        WD.forEach(function (w) { grid.appendChild(h('div', { cls: 'wd', 'aria-hidden': 'true', text: w })); });
        for (var i = 0; i < first.getDay(); i++) grid.appendChild(h('div', { cls: 'cell empty' }));
        for (var day = st.from; day <= d.to; day = addDaysL(day, 1)) { (function (day) { var n = (byDate[day] || []).length; grid.appendChild(h('button', { type: 'button', cls: 'cell' + (n ? ' has' : '') + (day === TODAY ? ' today' : ''), 'aria-label': fmtDate(day) + ' ' + n + ' 位', on: { click: function () { st.view = '清單'; st.from = day; route(); } } }, h('span', { cls: 'dn', text: String(Number(day.slice(8))) }), n ? h('span', { cls: 'cnt', text: n + ' 位' }) : null)); })(day); }
        out.appendChild(h('h2', { text: st.from.slice(0, 4) + ' 年 ' + Number(st.from.slice(5, 7)) + ' 月' })); out.appendChild(grid); return;
      }
      for (var dd = d.from; dd <= d.to; dd = addDaysL(dd, 1)) {
        var list = byDate[dd] || [];
        if (st.view === '清單' && !list.length) continue;
        var load = (d.slots || []).map(function (sl) { var n = d.load[dd + '|' + sl]; return n ? sl + ' ' + n + ' 位' : ''; }).filter(Boolean).join('、');
        out.appendChild(h('section', { cls: 'cal-day' + (dd === TODAY ? ' today' : '') }, h('h2', null, fmtDate(dd), load ? h('span', { cls: 'muted', text: '　' + load }) : null), list.length ? h('ul', { cls: 'list' }, list.map(row)) : h('p', { cls: 'muted', text: '無' })));
      }
    }).catch(function (e) { fail(e, out); });
  }
  function addMonth(ymd, n) { var t = new Date(ymd.slice(0, 8) + '01T00:00:00'); t.setMonth(t.getMonth() + n); return ymdLocal(t); }
  function renderSide(side, b, d) {
    var cp = carePanel(b); if (cp) side.appendChild(cp);
    if (b.fallback && b.fallback.length) side.appendChild(h('div', { cls: 'panel' }, h('h3', { text: '保底中的項目' }), h('ul', null, b.fallback.map(function (f) {
      // UX11-2：寫出原轉介日與逾期天數；保底待辦交給本職類時可直接承接或完成
      var li = h('li', null, h('div', { text: f.core }), h('div', { cls: 'muted', text: ((f.kind || '轉介') === '保底' ? '保底待辦，' + f.since + ' 開立' : (f.kind || '轉介') + '給' + f.from_role + '，' + f.since + ' 起') + (f.overdue ? '，逾期 ' + f.overdue + ' 天' : '') + '未接手' + (f.teach_open ? '；本職類可教到「會做」' : '；已開保底待辦') }));
      if (f.task) li.appendChild(refBadge('task', f.task, f.core));
      if (f.task && f.task_role === S.me.acting_role) li.appendChild(h('div', { cls: 'inline' }, ['承接', '完成'].map(function (a) { return h('button', { cls: 'btn quiet', type: 'button', text: a === '承接' ? '已聯絡，由我接手' : '已處理，結案', on: { click: function () { api('handoffRespond', { taskId: f.task, action: a }).then(function () { toast(a === '承接' ? '已接手' : '已結案'); S.b = null; route(); }).catch(fail); } } }); })));
      return li;
    }))));
    if (b.progress) side.appendChild(h('p', { cls: 'muted', text: '已學會（到上次為止，全部職類；層級達「知道」）：' + ((b.progress.by_learner || []).length ? b.progress.by_learner.map(function (x) { return x.type + ' ' + x.known + ' 項'; }).join('、') : b.progress.known + ' 項') + '。單張的數字會含這次。' }));
    if (b.appts && (b.appts.upcoming.length || b.appts.recent.length)) side.appendChild(apptSidePanel(b));
    // 第 72 章 R1：最近單張與另開修訂版
    if ((b.handouts || []).length) { var rvb = h('div'); side.appendChild(h('details', { cls: 'panel' }, h('summary', { text: '最近的單張（' + b.handouts.length + '）' }), h('ul', { cls: 'list' }, b.handouts.map(function (x) { return h('li', null, h('div', { cls: 'main', text: x.date + ' ' + x.role + (x.rev > 1 ? '｜第 ' + x.rev + ' 版' : '') + (x.individualized ? '｜含個別化內容' : '') + (x.revised ? '｜已有修訂版（' + x.revised + '）' : '') }), x.revised ? null : h('button', { cls: 'btn quiet', type: 'button', text: '另開修訂版', on: { click: function () { reviseFlow(b.person.person_id, x.id, rvb); } } })); })), rvb)); }
    side.appendChild(threadPanel(b));
    side.appendChild(h('div', { cls: 'panel' }, learnerForm(b)));
    // v1.8.2 W01-B07：資料來源與時效（推論、自述、補登不當已確認事實）
    if (b.facts && b.facts.length) side.appendChild(h('details', { cls: 'panel' }, h('summary', { text: '資料來源與時效（' + b.facts.length + '）' }), h('ul', { cls: 'list' }, b.facts.map(function (f) {
      return h('li', null, h('span', { cls: 'chip ' + (f.cls === '專業確認' ? 'ok' : 'warn'), text: f.cls }), ' ' + f.kind + '｜' + f.label + '：' + f.value + (f.by_role ? '（' + roleNm(f.by_role) + '）' : '') + (f.age_days !== null && f.age_days !== undefined ? '｜' + f.age_days + ' 天前' : '') + (f.stale ? '｜清單已過期' : ''));
    }))));
    // v1.8.3 W05-B03：病人層級照護面板——學到哪、誰教的、誰確認的、可協助哪些疾病、何時再確認
    if (b.learning_panel && b.learning_panel.length) side.appendChild(h('details', { cls: 'panel' }, h('summary', { text: '學習紀錄（' + b.learning_panel.length + '）' }), stackTable(rtable(['學習者', '項目', '層級', '教的人', '確認的人', '可協助', '再確認'], b.learning_panel.map(function (x) {
      return h('tr', null, h('td', { text: x.learner }), h('td', { text: x.core }), h('td', { text: (LV[x.level] || x.level) + (x.last_result ? '｜' + x.last_result : '') }), h('td', { text: x.taught_by ? roleNm(x.taught_by) + ' ' + String(x.taught_ts).slice(0, 10) + (x.backfill ? '（補登）' : '') : '—' }), h('td', { text: x.confirmed_by ? roleNm(x.confirmed_by) + ' ' + String(x.confirmed_ts).slice(0, 10) : '—' }), h('td', { text: (x.helps || []).map(function (d) { return d.name; }).join('、') || '—' }), h('td', { text: x.recheck || '—' }));
    })))));
    var sp = safetyPanel(b); if (sp) side.appendChild(sp);
    // v1.10.0 W05-B06：衝突面板——涉及項目、成立條件、嚴重度、兩方依據、尚缺資料、主責、裁決狀態與到期；裁決只記選項
    conflictPanels(b).forEach(function (pn) { side.appendChild(pn); });
    if (b.decisions.length) side.appendChild(sdmPanel(b));
    var mp = h('div', { cls: 'panel' }, h('h3', { text: '全人照護地圖' }));
    if (!b.care_map.length) mp.appendChild(h('p', { cls: 'muted', text: '尚無教學紀錄。' }));
    // VR11-3／UX11-13：同主題合併為一組，組內逐品項（品項句＋層級＋最後教的職類）
    var mapGroups = [], mapBy = {};
    b.care_map.slice(0, 30).forEach(function (c) { var k = (c.topic || c.title) + '|' + (c.learner || ''); if (!mapBy[k]) { mapBy[k] = { topic: c.topic || c.title, learner: c.learner, rows: [] }; mapGroups.push(mapBy[k]); } mapBy[k].rows.push(c); });
    var multiLearner = mapGroups.some(function (g) { return g.learner && g.learner !== '本人'; }) || (b.learners || []).filter(function (l) { return l.present; }).length > 1;
    mapGroups.forEach(function (g) {
      var best = Math.max.apply(null, g.rows.map(function (c) { return c.L; }));
      mp.appendChild(h('div', { cls: 'map-group' }, h('div', { cls: 'map-head' }, ladder(best), h('b', { text: g.topic + (multiLearner && g.learner ? '（' + g.learner + '）' : '') })),
        g.rows.length > 1 || (g.rows[0].core && g.rows[0].core !== g.topic) ? h('ul', { cls: 'map-items' }, g.rows.map(function (c) { var by = [roleNm(c.last_role), c.last].filter(Boolean).join(' '); return h('li', null, h('span', { text: c.core || ('（' + c.item_id + '）') }), h('span', { cls: 'muted nw', text: '｜' + (LV[c.L] || c.L) + (by ? '｜' + by : '') })); })) : h('div', { cls: 'muted', text: [roleNm(g.rows[0].last_role), g.rows[0].last].filter(Boolean).join(' ') || '尚無教學紀錄' })));
    });
    side.appendChild(mp);
    side.appendChild(backlogPanel(b, true));
    if (b.others.length) side.appendChild(h('div', { cls: 'panel' }, h('h3', { text: '接下來會有誰跟病人談' }), b.others.map(function (o) { return h('div', { text: o.role_name + '：' + o.titles.join('、') + (o.last ? '（上次 ' + o.last + '）' : '（近期無接觸）') + (o.proxy_ok ? '｜可由您先代為說明到「知道」' : '') }); }),
      (b.proxy || []).filter(function (q) { return !d.added.some(function (x) { return x.item_id === q.item_id && x.learner_id === q.learner_id; }); }).map(function (q) {
        return h('button', { cls: 'btn quiet', type: 'button', text: '代講：' + q.core, title: '代講只到「知道」層，送出後自動轉介主責職類', on: { click: function () { d.added.push(q); touch(); renderPatient($('app')); } } });
      })));
    side.appendChild(h('div', { cls: 'panel' }, incidentForm({ personId: b.person.person_id })));
    if (b.goals.length) side.appendChild(h('div', { cls: 'panel' }, h('h3', { text: '目標' }), b.goals.map(function (g) { return h('div', { text: g.param + '：' + (g.conflict ? (g.blocked_by ? '數值目標暫停顯示，等待共病衝突裁決' : '目標待醫師決定') : g.text) }); })));
    side.appendChild(medsPanel(b, d));
    if (S.me.scope[0] !== 'ALL') S.me.scope.forEach(function (dz) {
      if (!b.diseases.some(function (x) { return x.id === dz && x.status === '已確認'; })) return;
      var mine = b.specialist.some(function (s) { return s.disease === dz && s.person === S.me.person_id; });
      side.appendChild(h('button', { cls: 'btn ghost', type: 'button', text: (mine ? '釋出' : '專責收案：') + dzName(dz), on: { click: function () { api('claim', { personId: b.person.person_id, diseaseId: dz, release: mine }).then(function (nb) { S.b = nb; renderPatient($('app')); }).catch(fail); } } }));
    });
    if (b.specialist.length) side.appendChild(h('p', { cls: 'muted', text: '專責：' + b.specialist.map(function (s) { return dzName(s.disease) + ' ' + s.name; }).join('、') }));
    if (b.notes.length) side.appendChild(h('div', { cls: 'panel' }, h('h3', { text: '交接留言' }), b.notes.map(function (x) { return h('div', { text: x.ts.slice(0, 10) + ' ' + x.role + '：' + x.text }); })));
  }
  function safetyPanel(b) { return b.safety_alerts.length ? h('div', { cls: 'panel' }, h('h3', { text: '安全提示' }), b.safety_alerts.map(function (a) { var parts = String(a.message || '').split(/；/).map(function (x) { return x.trim(); }).filter(Boolean); /* v1.37.0 D73-09：長訊息依「；」分行顯示，不改文字 */ return h('div', { cls: 'alert ' + (a.severity === '高' ? 'high' : 'mid') }, parts.length > 1 ? h('ul', { cls: 'alert-lines' }, parts.map(function (x, i) { return h('li', { text: x + (i < parts.length - 1 ? '；' : '') }); })) : (a.message || ''), a.unsigned ? '（規則待簽核）' : ''); })) : null; }
  function conflictPanels(b) {
    return b.conflicts.filter(function (c) { return !c.resolved; }).map(function (c) {
      var nameOf = function (id) { var q = b.queue.concat(b.alternatives || []).filter(function (x) { return x.item_id === id; })[0]; var hd = (b.deferred_items || []).filter(function (x) { return x.item_id === id; })[0]; return q ? q.core : (hd && hd.text ? hd.text : (c.item_names && c.item_names[id]) || '一項暫緩的衛教'); };
      var pn = h('div', { cls: 'panel', 'data-conflict': c.id }, h('h3', { text: '待裁決的建議衝突（' + (c.severity || '中') + '）' + (c.unsigned ? '｜衝突規則待簽核' : '') }));
      pn.appendChild(h('p', { text: '暫緩的項目：' + (c.items || []).map(nameOf).join('、') }));
      if (c.cond) pn.appendChild(h('div', { cls: 'muted', text: '成立條件：' + condText(c.cond) }));
      // v1.17.0 W06-B14：證據狀態與仲裁欄（指令 25）；未登錄者如實顯示
      pn.appendChild(h('div', { cls: 'muted', text: '證據狀態：' + (c.ev || '未登錄') + (/^EV[45]/.test(c.ev || '') ? '' : '（雙方原文未完成對照）') }));
      [['替代方案', c.alt], ['例外', c.exception], ['監測', c.monitor], ['停止或升級', c.escalate]].forEach(function (x) { if (x[1]) pn.appendChild(h('div', { cls: 'muted', text: x[0] + '：' + x[1] })); });
      if (c.aBasis || c.bBasis) pn.appendChild(h('div', { cls: 'muted', text: (c.list ? '依據：' : '甲：') + (c.aBasis || '') + (c.bBasis ? (c.list ? '；' : '｜乙：') + c.bBasis : '') }));
      if (c.needs && c.needs.length) pn.appendChild(h('p', { cls: 'alert mid', text: '尚缺資料：' + c.needs.join('、') + '（補齊前維持暫緩）' }));
      if (c.expired) pn.appendChild(h('p', { cls: 'alert mid', text: '前次裁決失效：' + c.expired + '，請重新裁決' }));
      if (c.keep_block) pn.appendChild(h('p', { cls: 'muted', text: '前次裁決：' + c.ruling.choice + '（維持暫緩）' }));
      pn.appendChild(h('p', { cls: 'muted', text: c.neutral ? '單張先印：「' + c.neutral + '」' : '單張不印此主題（中性句未簽核）' }));
      var opts = c.list ? ['可教', '整合', '分流', '皆不適用', '暫緩轉專業', '證據不足'] : ['A', 'B', '整合', '分流', '皆不適用', '暫緩轉專業', '證據不足'];
      var lab = { A: '採甲', B: '採乙' };
      pn.appendChild(S.me.acting_role === c.role ? seg(opts.map(function (v) { return { v: v, t: lab[v] || v }; }), null, function (v) { api('adjudicate', { personId: b.person.person_id, conflictId: c.id, choice: v }, { idemKey: 'ADJ-' + uid() }).then(function (nb) { S.b = nb; renderPatient($('app')); toast('已記錄裁決'); }).catch(fail); }, '', '裁決') : h('div', { cls: 'muted', text: '由' + roleNm(c.role) + '裁決' }));
      return pn;
    });
  }
  function backlogPanel(b, withHandoff) { return h('div', { cls: 'panel' }, h('h3', { text: '待教量' }), h('p', { text: '生存必需 ' + b.backlog.by_grade['生存必需'] + '｜自我管理 ' + b.backlog.by_grade['自我管理'] + '｜最佳化 ' + b.backlog.by_grade['最佳化'] }), h('p', { cls: 'muted', text: '依目前上限約需 ' + b.backlog.est_encounters + ' 次；' + b.backlog.by_role.map(function (x) { return x.role_name + ' ' + x.n; }).join('、') }),
      withHandoff ? handoffForm(b) : null); }
  function medsPanel(b, d) {
    var meds = h('div', { cls: 'panel' }, h('h3', { text: '用藥（' + b.meds.length + '）' }), h('ul', null, b.meds.map(function (m) { return h('li', { text: m.name }); })),
      b.holds.length ? h('div', null, b.holds.map(function (x) { return h('div', { cls: x.overdue ? 'alert high' : 'muted', text: x.type + '：' + x.med_id + '（' + x.status + '，' + (x.due || '') + '）' }); })) : null,
      uiV3() ? null : h('a', { cls: 'btn quiet', href: '#/wallet/' + b.person.person_id, text: '隨身卡' }));
    if (S.me.caps.indexOf('med_list') >= 0) meds.appendChild(medBox(b, function (mc, mm) { d.medChanges = mc; d.medMiss = mm || null; touch(); saveDraft(); toast(d.medMiss && d.medMiss.n ? '有 ' + d.medMiss.n + ' 行對不到藥名，還不算核對完' : '送出時一併更新用藥'); }));
    if (S.me.caps.indexOf('med_hold') >= 0 && b.meds.length) meds.appendChild(holdForm(b));
    if (S.me.caps.indexOf('med_hold') >= 0) meds.appendChild(h('button', { cls: 'btn quiet', type: 'button', text: b.sickday ? '重新確認生病日藥單' : '確認生病日藥單', on: { click: function () { api('setMedHold', { personId: b.person.person_id, sickDayConfirm: true }).then(function (nb) { S.b = nb; toast('已確認，隨身卡會列出藥名'); renderPatient($('app')); }).catch(fail); } } }));
    return meds;
  }
  function handoffForm(b) {
    var role = h('select', { id: 'hfrole', 'aria-label': '交班職類' }, S.info.roles.map(function (r) { return h('option', { value: r.id, selected: r.id === S.me.acting_role, text: r.name }); }));
    var email = h('input', { type: 'email', id: 'hfemail', 'aria-label': '指定同仁電郵（選填）' });
    var note = h('input', { type: 'text', id: 'hfnote', maxlength: '80', 'aria-label': '交班事項' });
    return h('details', null, h('summary', { text: '交班給同仁或職類' }),
      h('div', { cls: 'field' }, h('label', { for: 'hfrole', text: '交班職類' }), role),
      h('div', { cls: 'field' }, h('label', { for: 'hfemail', text: '指定同仁電郵（選填）' }), email),
      h('div', { cls: 'field' }, h('label', { for: 'hfnote', text: '交班事項（80 字內）' }), note), h('button', { cls: 'btn quiet', type: 'button', text: '送出交班', on: { click: function () { var hb = this; hb.disabled = true; api('handoff', { personId: b.person.person_id, toRole: role.value, toEmail: email.value.trim(), note: note.value }).then(function () { hb.disabled = false; toast('已交班'); var ok = h('p', { cls: 'alert info', role: 'status', text: '已交班給' + (role.options[role.selectedIndex] ? role.options[role.selectedIndex].text : role.value) + '（' + new Date().toTimeString().slice(0, 5) + '）' }); hb.parentNode.insertBefore(ok, hb.nextSibling); note.value = ''; email.value = ''; }).catch(function (e) { hb.disabled = false; fail(e); }); } } }));
  }
  function sdmPanel(b) {
    var p = h('div', { cls: 'panel' }, h('h3', { text: '共享決策' }));
    b.decisions.forEach(function (dc) {
      var box = h('div', { style: { borderTop: '1px solid var(--line)', paddingTop: '8px' } }, h('b', { text: dc.name }), h('div', { cls: 'muted', text: '階段：' + dc.stage + '｜證據確定性：' + (dc.certainty || '未載') + (dc.chosen ? '｜決定：' + dc.chosen : '') }));
      box.appendChild(h('table', { cls: 't' }, h('tr', null, h('th', { text: '選項' }), h('th', { text: '可能好處' }), h('th', { text: '可能壞處' }), h('th', { text: '數字' })), dc.aid.rows.map(function (r) { return h('tr', null, h('td', { text: r.option }), h('td', { text: r.benefit }), h('td', { text: r.harm }), h('td', { text: r.freq })); })));
      var next = { '待啟動': '已告知選項', '已告知選項': '已說明選項', '已說明選項': '已釐清價值' }[dc.stage];
      if (next) box.appendChild(h('button', { cls: 'btn quiet', type: 'button', text: '記錄：' + next, on: { click: function () { api('decision.update', { personId: b.person.person_id, decisionId: dc.id, stage: next, explained: next === '已說明選項' ? dc.options.map(function (o) { return o.name; }) : [] }).then(function (nb) { S.b = nb; renderPatient($('app')); }).catch(fail); } } }));
      if (dc.can_decide && ['已說明選項', '已釐清價值', '延後'].indexOf(dc.stage) >= 0) {
        var sc = dc.screen_items.map(function () { return null; }), ch = null;
        var form = h('div'); var redraw = function () {
          clear(form);
          form.appendChild(seg(dc.options.map(function (o) { return o.name; }), ch, function (v) { ch = v; redraw(); }, '', '選定選項'));
          dc.screen_items.forEach(function (q, i) { form.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: q }), seg(['是', '否'], sc[i] === null ? null : (sc[i] ? '是' : '否'), function (v) { sc[i] = v === '是'; redraw(); }))); });
          form.appendChild(h('button', { cls: 'btn', type: 'button', disabled: (!ch || sc.some(function (x) { return x === null; })) || null, text: '記錄決定', on: { click: function () { api('decision.update', { personId: b.person.person_id, decisionId: dc.id, stage: '已決定', chosen: ch, screen: sc, recheck: '下次回診' }).then(function (nb) { S.b = nb; renderPatient($('app')); toast(nb.decisions.filter(function (x) { return x.id === dc.id; })[0].stage === '延後' ? '篩檢未全通過，已記為延後' : '已記錄決定'); }).catch(fail); } } }));
        };
        redraw(); box.appendChild(h('details', null, h('summary', { text: '記錄決定' }), form));
      }
      p.appendChild(box);
    });
    return p;
  }

  /* ---------- 單張 ---------- */
  /** 第 72 章 R1（D-02）：確認後另開修訂版；選原因後進入編輯 */
  function reviseFlow(pid, hid, mount, note) {
    clear(mount).appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '修訂原因' }), seg(S.info.enums.REVISE_REASON || ['內容更正'], '', function (r) {
      api('reviseHandout', { personId: pid, handoutId: hid, reason: r }).then(function (d) {
        S.handout = { pid: pid, id: d.handout_id, draft: d.draft, sections: d.sections, note: note || '', revise_of: d.revise_of, rev: d.rev, author_role: d.author_role, edits: { points: [], hidden: d.hidden || {}, selfWritten: [] } };
        if (location.hash === '#/handout') route(); else location.hash = '#/handout';
      }).catch(function (e) { fail(e, mount); });
    }, '', '修訂原因')));
  }
  function handoutPage(app) {
    var H = S.handout; if (!H) { location.hash = '#/'; return; }
    var D = H.draft, E = H.edits;
    if ((D.pt_unsigned || []).length) app.appendChild(h('div', { cls: 'alert high noprint', role: 'alert', text: '單張含未簽核的病人端系統字句（' + D.pt_unsigned.join('、') + '），正式病人無法確認；請內容授權人簽核。' }));
    var large = H.comm && H.comm !== '無困難';
    app.appendChild(h('div', { cls: 'noprint' }, h('h1', { text: '確認單張' }), h('p', { cls: 'lede', text: '重點與清單可改寫、刪除單一條目（選原因）、上下移、由題庫加入；回家做的一件事改寫須選理由；求助段只能加一行院內聯絡方式。存檔前做健康識能檢查：禁用詞擋，其餘為提醒。' })));
    // D45 完整照護檢核：三個勾（不阻擋，列缺口）
    if (H.completeness) {
      var C = H.completeness, tick = function (ok, t) { return h('li', { cls: ok ? 'ok' : 'gap', text: (ok ? '已完成：' : '未完成：') + t }); };
      app.appendChild(h('section', { cls: 'panel noprint check3', 'aria-label': '完整照護檢核' }, h('h2', { text: C.safety && C.coverage && C.continuity ? '本次照護完整' : '本次照護尚有缺口' }),
        h('ul', null, tick(C.safety, '安全底線（求助與生存必需）'), tick(C.coverage, '全貌交付（本職類主題皆已教回或交付）'), tick(C.continuity, '接續安排')),
        C.gaps && C.gaps.length ? h('p', { cls: 'muted', text: '缺口：' + C.gaps.join('；') + '。可回今日名單用交班或轉介補上。' }) : null));
    }
    // v1.42.0 試行核閱：正式病人單張含尚未經團隊簽核之試行內容時，確認者須逐段核閱勾選（後端比對清單完全一致才放行）
    E.pilotAck = E.pilotAck || {};
    if ((D.pilot || []).length) {
      var pbox = h('section', { cls: 'panel noprint pilot-review', 'aria-label': '試行內容核閱' }, h('h2', { text: '試行內容核閱（' + D.pilot.length + ' 段，尚未經團隊簽核）' }),
        h('p', { cls: 'muted', text: '以下內容為 AI 依 DynaMed／Lexidrug 草擬、待團隊簽核的試行句。請逐段確認正確且適用這位病人後勾選；不適用者請在單張上刪除該條目。求助、停藥、劑量相關內容不會出現在試行範圍。' }));
      D.pilot.forEach(function (x) {
        var key = x.t + ':' + x.k, id = 'pk_' + key.replace(/[^A-Za-z0-9_]/g, '_');
        var cb = h('input', { type: 'checkbox', id: id, checked: !!E.pilotAck[key] || null, on: { change: function (e) { if (e.target.checked) E.pilotAck[key] = 1; else delete E.pilotAck[key]; } } });
        pbox.appendChild(h('label', { cls: 'inline pilot-row', for: id }, cb, h('span', { text: x.text || x.k })));
      });
      app.appendChild(pbox);
    }
    var sheet = h('article', { cls: 'sheet' + (large ? ' large' : ''), id: 'sheet' });
    var layerField = h('div', { cls: 'field noprint layer-field' }, h('span', { cls: 'lab', text: '列印範圍' }));
    app.appendChild(layerField);
    app.appendChild(sheet);
    var err = h('div', { cls: 'noprint' }); app.appendChild(err);
    var layer = D.layer_default || '展開';
    function lit(text) { var r = window.literacyCheck ? window.literacyCheck(text, 'sentence', {}) : { errors: [] }; return r.errors; }
    // 第 72 章 R1 三區編輯：自由區（改寫、刪除單一條目、排序、加入題庫）；受控區（須選理由）；鎖定區（求助段只能加院內聯絡行）
    if (!E.order) E.order = D.points.map(function (x, i) { return i; });
    E.remove = E.remove || { points: {} }; E.items = E.items || {}; E.add = E.add || []; E.medNotes = E.medNotes || {};
    var REASONS = (S.info.enums.HIDE_REASON || []), EDR = (S.info.enums.EDIT_REASON || ['個別化']);
    function delSel(sec, i, label) { return h('select', { cls: 'noprint del-sel', 'aria-label': '刪除「' + label + '」的原因', on: { change: function (e) { if (!e.target.value) return; (E.remove[sec] = E.remove[sec] || {})[i] = e.target.value; draw(); } } }, [h('option', { value: '', text: '刪除…' })].concat(REASONS.map(function (r) { return h('option', { value: r, text: '刪除：' + r }); }))); }
    function ptTools(i, pos, n, p) {
      var mv = function (d) { var k = E.order.indexOf(i), j = k + d; if (j < 0 || j >= E.order.length) return; var t = E.order[j]; E.order[j] = i; E.order[k] = t; draw(); };
      return h('div', { cls: 'pt-tools noprint inline' }, h('button', { cls: 'btn quiet', type: 'button', text: '上移', disabled: pos === 0 ? true : null, 'aria-label': '上移這一項', on: { click: function () { mv(-1); } } }), h('button', { cls: 'btn quiet', type: 'button', text: '下移', disabled: pos === n - 1 ? true : null, 'aria-label': '下移這一項', on: { click: function () { mv(1); } } }), p.added ? h('span', { cls: 'chip new', text: '由題庫加入' }) : null, delSel('points', i, p.core || ''));
    }
    function editLi(sec, i, text) {
      if (i < 0) return h('li', { text: text });
      if ((E.remove[sec] || {})[i]) return h('li', { cls: 'noprint removed', text: '（已刪除：' + E.remove[sec][i] + '）' }, h('button', { cls: 'btn quiet', type: 'button', text: '復原', on: { click: function () { delete E.remove[sec][i]; draw(); } } }));
      var cur = (E.items[sec] || {})[i];
      var li = h('li', null, h('span', { contenteditable: 'true', role: 'textbox', 'aria-label': '條目文字', text: cur !== undefined ? cur : text, on: { blur: function (e) { var v = e.target.textContent.trim(); if (v && v !== text) { (E.items[sec] = E.items[sec] || {})[i] = v; var er = lit(v); if (er.length) toast(er[0]); } } } }), ' ', delSel(sec, i, text));
      return li;
    }
    function todoEdit() {
      var cur = E.todo ? E.todo.text : D.todo[0];
      var rs = h('select', { cls: 'noprint', 'aria-label': '改寫理由', on: { change: function (e) { E.todo = Object.assign(E.todo || { text: D.todo[0] }, { reason: e.target.value }); } } }, [h('option', { value: '', text: '改寫須選理由' })].concat(EDR.map(function (r) { return h('option', { value: r, text: r, selected: E.todo && E.todo.reason === r }); })));
      return h('div', null, h('p', { cls: 'core', contenteditable: 'true', role: 'textbox', 'aria-label': '回家做的一件事', text: cur, on: { blur: function (e) { var v = e.target.textContent.trim(); if (v && v !== D.todo[0]) E.todo = Object.assign(E.todo || {}, { text: v }); } } }), E.todo ? rs : h('span', { cls: 'muted noprint', text: '（受控區：改寫後須選理由）' }));
    }
    var canClin = ['MD', 'PH'].indexOf(S.me.acting_role) >= 0;
    function medNoteField(m, mi) { var v = E.medNotes[mi] !== undefined ? E.medNotes[mi] : (m.note || ''); if (!canClin) return v ? h('div', { text: '提醒：' + v }) : null; return h('div', null, v ? h('div', { cls: 'print-only', text: '提醒：' + v }) : null, h('input', { type: 'text', cls: 'noprint', maxlength: '60', 'aria-label': m.name + ' 怎麼吃的提醒（醫師、藥師）', placeholder: '加一句怎麼吃的提醒（藥名、劑量不可改）', value: v, on: { change: function (e) { E.medNotes[mi] = e.target.value.trim(); } } })); }
    function sec(key, title, body) {
      var def = H.sections.filter(function (s) { return s.key === key; })[0] || {};
      var hidden = E.hidden[key];
      var off = (layer === '必印' && def.layer !== '必印') || (layer === '展開' && def.layer === '選印');
      var s = h('section', { cls: (hidden ? 'hidden-sec ' : '') + (off ? 'layer-off' : '') });
      var tools = h('span', { cls: 'sec-tools noprint' });
      if (def.hideable) tools.appendChild(hidden ? h('button', { cls: 'btn quiet', type: 'button', text: '恢復', on: { click: function () { delete E.hidden[key]; draw(); } } }) : h('select', { 'aria-label': '隱藏「' + title + '」的原因', on: { change: function (e) { if (e.target.value) { E.hidden[key] = e.target.value; draw(); } } } }, h('option', { value: '', text: '隱藏…' }), S.info.enums.HIDE_REASON.map(function (r) { return h('option', { value: r, text: r }); })));
      s.appendChild(h('h2', null, title, tools));
      add(s, body);
      return s;
    }
    function dangerSec(D) {
      var T = D.v3 || {}, L = D.danger || [], hold = D.hold || [], s = h('section', { id: 'dangerSec' }, h('h2', { text: T.TX_DGH || '您的藥，要注意的身體變化' }), h('p', { cls: 'help119', text: T.TX_SOS || '昏倒、叫不醒、呼吸困難、胸痛、臉或嘴唇腫、解黑便或吐血：撥打 119。' }));
      L.forEach(function (x) { s.appendChild(h('p', null, h('b', { text: x.name + '：' }), x.sents.length ? '' : (x.text || (T.TX_ASK || '這個藥還有其他要注意的身體變化，請問藥師（院內查詢）。')))); // 三級各在自己的標題下，提醒放最後（和單張同一規則）
        var lvOf = function (d) { return /附於立即就醫級/.test(d.level) ? '立即就醫或119' : d.level; }, K = [['停藥', T.TX_L1 || '先停藥，再照每句寫的做'], ['立即就醫或119', T.TX_L2 || '馬上就醫，或打 119'], ['打電話或回診', T.TX_L3 || '打電話問，或回診']], put = function (t, S0) { if (S0.length) { s.appendChild(h('p', null, h('b', { text: t }))); s.appendChild(h('ul', null, S0.map(function (d) { return h('li', { text: d.text + (d.tag ? '（' + d.tag + '）' : '') + (d.draft ? '（草稿，待藥師簽核）' : '') }); }))); } };
        K.forEach(function (k) { put(k[1], x.sents.filter(function (d) { return lvOf(d) === k[0]; })); }); put(T.TX_L4 || '其他提醒', x.sents.filter(function (d) { return !K.some(function (k) { return k[0] === lvOf(d); }); })); });
      if (hold.length) s.appendChild(h('p', { text: hold.join('、') + '：' + (T.TX_HOLD || '藥師核對中。先照藥袋吃，有問題打電話。') })); if (D.paper_only) s.appendChild(h('p', { text: T.TX_LIC || '還有幾項提醒，請問藥師或照護人員（院內查詢）。' })); return s;
    }
    function draw() {
      clear(sheet); if (S.me.mode !== '正式' || S.me.test_mode) sheet.appendChild(h('p', { cls: 'drill', text: '演練用，不能給真的病人。裡面有還沒簽核的文字。' }));
      sheet.appendChild(h('h1', { text: (D.address === '您的孩子' ? '照顧孩子的' : '') + '今天的照護重點' }));
      sheet.appendChild(h('div', { cls: 'muted', text: [D.hospital, D.date, D.role, D.version !== '一般' ? D.version + '版' : ''].filter(Boolean).join('｜') }));
      // M9 我的進度
      if (D.progress) sheet.appendChild(h('p', { cls: 'progress', text: '我的進度：到今天已學會 ' + D.progress.known + ' 項' + (D.progress.new_now ? '（含這次新學會 ' + D.progress.new_now + ' 項）' : '') }));
      sheet.appendChild(sec('points', '這次的重點', E.order.filter(function (i) { return !E.remove.points[i]; }).map(function (i, pos, arr) { var p = D.points[i];
        var pe = E.points.filter(function (x) { return x.i === i; })[0] || (E.points.push({ i: i }), E.points[E.points.length - 1]);
        var core = h('div', { cls: 'core', contenteditable: 'true', role: 'textbox', 'aria-multiline': 'true', 'aria-label': '核心訊息', text: pe.core !== undefined ? pe.core : p.core, on: { blur: function (e) { var v = e.target.textContent.trim(); if (v !== p.core) { pe.core = v; if (!pe.coreReason) { pe.coreReason = '個別化'; } } } } });
        var txt = h('div', { contenteditable: 'true', role: 'textbox', 'aria-multiline': 'true', 'aria-label': '說明', text: pe.text !== undefined ? pe.text : p.text, on: { blur: function (e) { var v = e.target.textContent.trim(); if (v !== p.text) { pe.text = v; var er = lit(v); if (er.length) toast(er[0]); } } } });
        return h('div', { style: { marginBottom: '12px' }, cls: 'pt-wrap' + (p.added ? ' added' : '') }, ptTools(i, pos, arr.length, p), core, /* VR11R4-2：有講法全文時不再加印一句話重點，避免三行同義 */ p.keypoint && !p.text && p.keypoint !== (pe.core !== undefined ? pe.core : p.core) ? h('div', { text: p.keypoint }) : null, txt, p.also ? h('div', { cls: 'muted', text: p.also }) : null, p.advanced ? h('div', { cls: 'muted', text: p.advanced }) : null,
          p.alts && p.alts.length > 1 ? h('div', { cls: 'noprint' }, h('button', { cls: 'btn quiet', type: 'button', text: '換說法', on: { click: function () { var cur = pe.variant_id || p.variant_id; var nx = p.alts[(p.alts.indexOf(cur) + 1) % p.alts.length]; pe.variant_id = nx; toast('存檔時套用另一種已簽核說法'); } } })) : null);
      })));
      if (D.known.length) sheet.appendChild(sec('known', '您已經會的', h('ul', null, D.known.map(function (k, i) { return editLi('known', i, k); }))));
      if (D.meds.length) sheet.appendChild(sec('meds', '我的藥', D.meds.map(function (m, mi) { return h('div', { style: { marginBottom: '10px' } }, h('div', { cls: 'core', text: m.name }), medNoteField(m, mi), m.why ? h('div', { text: '為什麼吃：' + m.why }) : null, m.how ? h('div', { text: '怎麼吃：' + m.how }) : null, D.v3 && (m.hold || !m.how) ? h('div', { text: (D.v3 || {}).TX_HOLD }) : null, m.discomfort ? h('div', { text: '可能不舒服：' + String(m.discomfort).replace(/[。；]+$/, '') + (m.selfcare ? '；' + m.selfcare : '') }) : null, m.urgent ? h('div', { cls: 'help119', text: m.urgent }) : null, m.sickday ? h('div', { text: '生病時：' + m.sickday }) : null, m.missed ? h('div', { text: '忘記吃：' + m.missed }) : null, m.avoid ? h('div', { text: '要避免：' + m.avoid }) : null); }).concat(D.meds_later.length ? [h('div', { cls: 'muted', text: '下次再談：' + D.meds_later.join('、') })] : [])));
      if (D.life.length) sheet.appendChild(sec('life', '吃喝與活動', h('ul', null, D.life.map(function (l, i) { return editLi('life', i, (l.core ? l.core + '：' : '') + l.text); }))));
      if (D.asked && D.asked.length) sheet.appendChild(sec('asked', U('PQ_HANDOUT_HEAD', '您問的問題'), h('ul', { cls: 'asked' }, D.asked.map(function (x) { return h('li', null, x.q ? h('span', { cls: 'asked-q', text: x.q }) : null, h('span', { text: [x.a, x.next].filter(Boolean).join('') })); }))));
      if (D.deliver && D.deliver.length) sheet.appendChild(sec('deliver', D.certainty === '已約下次' ? '帶回家看，下次請您說說看' : '帶回家看的', deliverBody(D, function (t) { return editLi('deliver', D.deliver.indexOf(t), t); })));
      if (D.ask_next && D.ask_next.length) sheet.appendChild(sec('ask_next', '下次我們會請您說說看的', h('ul', null, D.ask_next.map(function (k, i) { return editLi('ask_next', i, k); }))));
      sheet.appendChild(sec('todo', '回家做的一件事', D.todo.length ? todoEdit() : h('p', { cls: 'write-in' }, h('span', { cls: 'nw', text: '和工作人員一起寫下：' }), h('span', { cls: 'blank', 'aria-hidden': 'true' }))));
      if (D.others.length) sheet.appendChild(sec('others', '接下來會有誰跟您談', h('ul', null, D.others.map(function (o, i) { return editLi('others', i, o); }))));
      sheet.appendChild(sec('help', '什麼時候要求助', h('div', null, D.help.l119.length ? h('div', null, h('div', { cls: 'help119', text: U('HEAD_119', '立刻撥 119') }), h('ul', null, D.help.l119.map(function (x) { return h('li', { cls: 'help119', text: x }); }))) : null,
        (D.help.led || []).length ? h('div', null, h('div', { cls: 'helped', text: U('HEAD_ED', '立刻去急診') }), h('ul', null, D.help.led.map(function (x) { return h('li', { cls: 'helped', text: x }); }))) : null,
        h('div', { cls: 'helpday' }, U('HEAD_DAY', '當天就要處理') + '（電話 ', h('span', { cls: 'phone', text: D.phone }), '）'), h('ul', null, D.help.lday.map(function (x) { return h('li', { text: x }); })), (E.helpContact !== undefined ? E.helpContact : D.help.contact) ? h('p', { cls: 'help-contact', text: E.helpContact !== undefined ? E.helpContact : D.help.contact }) : null, h('input', { type: 'text', cls: 'noprint', maxlength: '40', 'aria-label': '求助段加一行院內聯絡方式', placeholder: '鎖定區：只能加一行院內聯絡方式（例：夜間請撥總機轉值班護理站）', value: E.helpContact !== undefined ? E.helpContact : (D.help.contact || ''), on: { change: function (e) { E.helpContact = e.target.value.trim(); draw(); } } }))));
      if (D.v3) sheet.appendChild(dangerSec(D)); // 從舊畫面修改或列印，藥的危險徵兆也一定在（不能隱藏）
      var NA = D.next.appt;
      sheet.appendChild(sec('next', '下次見面', h('div', null,
        NA ? h('p', { cls: 'core appt-date', text: fmtDate(NA.date) + ' ' + NA.slot + (NA.time ? ' ' + NA.time : '') + (NA.place && !NA.phone ? '，' + NA.place : '') + '，' + NA.role + (NA.how || '和您見面') }) : h('p', { text: D.next.roles.length ? D.next.roles.join('、') + U('NEXT_ROLES', '會再和您談') : U('NEXT_NONE', '依醫師安排回診') }),
        NA && NA.bring.length ? h('p', null, U('BRING_LEAD', '請帶：') + NA.bring.join('、')) : null,
        D.next.note ? h('p', { cls: 'core', text: D.next.note }) : null,
        NA && NA.note ? h('p', { text: NA.note }) : null,
        NA ? h('button', { cls: 'btn quiet noprint', type: 'button', text: '下載行事曆檔', on: { click: function () { downloadIcs(NA); } } }) : null)));
      (D.self || []).forEach(function (x) { sheet.appendChild(h('p', { cls: 'edit-line', text: x })); });
      E.selfWritten.forEach(function (x, i) { sheet.appendChild(h('p', { cls: 'edit-line', text: x })); });
      var self = h('input', { type: 'text', cls: 'noprint', 'aria-label': '新增自寫說明', placeholder: '新增一句自寫說明（會加註「含照護者補充說明」）', on: { change: function (e) { var v = e.target.value.trim(); if (!v) return; var er = lit(v); if (er.length) { toast(er[0]); return; } E.selfWritten.push(v); draw(); } } });
      sheet.appendChild(self);
      sheet.appendChild(h('div', { cls: 'foot', text: '依據：' + (D.footer.sources.join('、') || '院內簽核內容') + (E.selfWritten.length || (D.self || []).length ? '｜含照護者補充說明（未經內容庫簽核）' : '') + ((D.pilot || []).length ? '｜部分內容為試行版，已由本院照護人員當次核閱' : '') + (D.footer.individualized ? '｜含照護者個別化內容' : '') + '｜本單張不含姓名與病歷號' }));
    }
    draw();
    // 由題庫加入（同病人適用、已簽核；存檔時後端再驗）
    var bank = (S.b && S.b.person && S.b.person.person_id === H.pid ? (S.b.alternatives || []).concat(S.b.queue || []) : []).filter(function (q, k, a) { return q.item_id && q.item_id !== 'HELP' && a.findIndex(function (z) { return z.item_id === q.item_id; }) === k && !D.points.some(function (x) { return x.item_id === q.item_id; }); });
    var tools = h('section', { cls: 'panel noprint ho-tools' }, h('h2', { text: '編輯工具' }));
    if (bank.some(function (q) { return q.pilot; })) { var paa = h('input', { type: 'checkbox', id: 'pilotadd', checked: E.pilotAddAck || null, on: { change: function () { E.pilotAddAck = paa.checked; } } }); tools.appendChild(h('label', { cls: 'inline', for: 'pilotadd' }, paa, '加入的試行項目已核閱、適用這位病人')); }
    if (bank.length) tools.appendChild(h('details', null, h('summary', { text: '由題庫加入其他已簽核項目（' + bank.length + '）' }), h('ul', { cls: 'list' }, bank.slice(0, 15).map(function (q) { var on = E.add.indexOf(q.item_id) >= 0; return h('li', null, h('div', { cls: 'main', text: q.core }), h('button', { cls: 'btn quiet', type: 'button', text: on ? '取消加入' : '加入', on: { click: function (ev) { var k = E.add.indexOf(q.item_id); if (k >= 0) E.add.splice(k, 1); else E.add.push(q.item_id); ev.target.textContent = E.add.indexOf(q.item_id) >= 0 ? '取消加入' : '加入'; toast(E.add.indexOf(q.item_id) >= 0 ? '存檔時加入重點段' : '已取消'); } } })); }))));
    var phBox = h('div');
    tools.appendChild(h('details', { on: { toggle: function (e) { if (e.target.open && !phBox.dataset.loaded) { phBox.dataset.loaded = '1'; loadPhrases(); } } } }, h('summary', { text: '常用句（個人／單位共用）' }), phBox));
    function loadPhrases(d0) {
      (d0 ? Promise.resolve(d0) : api('phrase.list', {})).then(function (d) {
        clear(phBox);
        phBox.appendChild(d.phrases.length ? h('ul', { cls: 'list' }, d.phrases.map(function (x) { return h('li', null, h('div', { cls: 'main', text: x.text + '（' + (x.scope === '單位' ? '單位共用' : '個人') + (x.status === '待核准' ? '，待核准' : '') + '）' }), x.status !== '待核准' ? h('button', { cls: 'btn quiet', type: 'button', text: '插入', on: { click: function () { E.selfWritten.push(x.text); draw(); } } }) : null, x.mine ? h('button', { cls: 'btn quiet', type: 'button', text: '停用', on: { click: function () { api('phrase.decide', { id: x.id, action: '停用' }).then(loadPhrases).catch(fail); } } }) : null); })) : h('p', { cls: 'muted', text: '還沒有常用句。' }));
        var nt = h('input', { type: 'text', maxlength: '200', 'aria-label': '新增常用句', placeholder: '新增一句常用句' }), sc = '個人';
        phBox.appendChild(h('div', { cls: 'inline' }, nt, seg(['個人', '單位'], sc, function (v) { sc = v; }, '', '常用句範圍'), h('button', { cls: 'btn quiet', type: 'button', text: '存成常用句', on: { click: function () { api('phrase.save', { text: nt.value, scope: sc }).then(function (d2) { toast(sc === '單位' ? '已送職類管理員核准' : '已存'); loadPhrases(d2); }).catch(fail); } } })));
        if (d.pending.length) phBox.appendChild(h('div', null, h('h3', { text: '待核准的單位共用句' }), h('ul', { cls: 'list' }, d.pending.map(function (x) { return h('li', null, h('div', { cls: 'main', text: x.text + '（' + x.unit + '）' }), ['核准', '退回'].map(function (a) { return h('button', { cls: 'btn quiet', type: 'button', text: a, on: { click: function () { api('phrase.decide', { id: x.id, action: a }).then(loadPhrases).catch(fail); } } }); })); }))));
      }).catch(function (e) { fail(e, phBox); });
    }
    var lg = h('input', { type: 'checkbox', id: 'holarge', checked: E.large !== undefined ? E.large : large, on: { change: function () { E.large = lg.checked; sheet.classList.toggle('large', lg.checked); } } });
    tools.appendChild(h('label', { cls: 'inline', for: 'holarge' }, lg, '大字列印（不改內容）'));
    if (E.large !== undefined) sheet.classList.toggle('large', E.large);
    app.insertBefore(tools, err);
    if (H.revise_of) app.insertBefore(h('p', { cls: 'alert info noprint', text: '修訂版 ' + H.rev + '（原單張由' + (H.author_role || '其他同仁') + '產生；存檔後舊 QR 連結改指本版）' }), sheet);
    var layerBox = h('span');
    function pickLayer(v) { layer = v; E.layer = v; clear(layerBox).appendChild(seg(['必印', '展開', '全部'], layer, pickLayer, '', '列印層別')); draw(); }
    layerBox.appendChild(seg(['必印', '展開', '全部'], layer, pickLayer, '', '列印層別'));
    layerField.appendChild(layerBox);
    var qrBox = h('div', { cls: 'qr noprint' });
    var noteBox = h('details', { cls: 'noprint' }, h('summary', { text: '病歷文字（複製貼到院內系統）' }), h('textarea', { readonly: true, text: H.note, 'aria-label': '病歷文字' }), h('button', { cls: 'btn quiet', type: 'button', text: '複製', on: { click: function () { navigator.clipboard && navigator.clipboard.writeText(H.note).then(function () { toast('已複製'); }); } } }));
    app.appendChild(noteBox); app.appendChild(qrBox); app.appendChild(incidentForm({ personId: H.pid, handoutId: H.id }));
    setBar([h('div', { cls: 'msg', text: '列印範圍在單張上方選擇。' }), h('button', { cls: 'btn ghost', type: 'button', text: '存檔並產生 QR', on: { click: function () { save(true); } } }), h('button', { cls: 'btn', type: 'button', text: '存檔並列印', on: { click: function () { save(false, true); } } })]);
    function editsPayload() {
      var rm = {}; Object.keys(E.remove).forEach(function (sec) { var a = Object.keys(E.remove[sec]).map(function (i) { return { i: Number(i), reason: E.remove[sec][i] }; }); if (a.length) rm[sec] = a; });
      var it = {}; Object.keys(E.items).forEach(function (sec) { it[sec] = Object.keys(E.items[sec]).map(function (i) { return { i: Number(i), text: E.items[sec][i] }; }); });
      var o = { points: E.points.filter(function (p) { return p.variant_id || p.text !== undefined || p.core !== undefined; }), hidden: E.hidden, selfWritten: E.selfWritten, layer: E.layer, order: E.order, remove: rm, items: it, add: E.add,
        medNotes: Object.keys(E.medNotes).map(function (i) { return { i: Number(i), text: E.medNotes[i] }; }) };
      if (E.todo && E.todo.text !== undefined && E.todo.text !== D.todo[0]) o.todo = E.todo;
      if (E.helpContact !== undefined) o.helpContact = E.helpContact;
      if (E.large !== undefined) o.large = E.large;
      if (E.litOk) o.litOk = E.litOk;
      o.pilotAck = Object.keys(E.pilotAck || {});
      if (E.pilotAddAck) o.pilotAddAck = true;
      return o;
    }
    function save(qr, print) {
      api('saveHandout', { personId: H.pid, handoutId: H.id, edits: editsPayload(), wantQr: qr })
        .then(function (r) {
          if (r.changed) { H.draft = r.draft; H.sections = r.sections; H.edits = { points: [], hidden: {}, selfWritten: [] }; H.changed = true; toast('手冊剛改過，已換成新的內容，請再看一次'); route(); return; }
          toast(r.similar_warning ? '已存檔；提醒：與上一張單張相似度偏高' : '已存檔');
          H.saved = true;
          if (r.token) {
            var url = location.origin + location.pathname.replace(/index\.html$/, '') + 'h.html' + (S.me.mode !== '正式' || S.me.test_mode ? '?drill=1' : '') + '#' + r.token;
            needQr().then(function () { var q = qrcode(0, 'M'); q.addData(url); q.make();
            clear(qrBox).appendChild(h('img', { src: q.createDataURL(5, 8), alt: '手機版單張 QR 碼，' + Math.round((new Date(r.token_exp) - new Date()) / 60000) + ' 分鐘內有效' }));
            qrBox.appendChild(h('div', { cls: 'muted', text: '請病人用手機掃描並截圖保存；15 分鐘後失效。' }));
            qrBox.setAttribute('tabindex', '-1'); qrBox.scrollIntoView({ block: 'center' }); qrBox.focus({ preventScroll: true }); }).catch(function (e) { fail(e, err); });
          }
          if (print) setTimeout(function () { window.print(); }, 50);
          var rn = roundNextButtons(H.pid);
          var rvBox = h('div', { cls: 'noprint' }); app.appendChild(rvBox);
          setBar([h('div', { cls: 'msg', text: '單張已存檔。' }), h('button', { cls: 'btn quiet', type: 'button', text: '另開修訂版', on: { click: function () { reviseFlow(H.pid, H.id, rvBox, H.note); rvBox.scrollIntoView({ block: 'center' }); } } }), h('button', { cls: 'btn quiet', type: 'button', 'data-read': '1', text: '列印', on: { click: function () { window.print(); } } }), h('a', { cls: 'btn ghost', href: '#/wallet/' + H.pid, text: '隨身卡' })].concat(rn.length ? rn : [h('a', { cls: 'btn', href: '#/', text: '回今日名單' })]));
        }).catch(function (e) { fail(e, err); if (e.extra && e.extra.blocked) err.appendChild(h('button', { cls: 'btn', type: 'button', text: '這張印不出來，改用口頭說明', on: { click: function () { location.hash = '#/handout'; } } })); if (e.extra && e.extra.errors) err.appendChild(h('ul', null, e.extra.errors.map(function (x) { return h('li', { cls: 'err', text: x }); }))); if (e.extra && e.extra.warn) err.appendChild(h('button', { cls: 'btn ghost', type: 'button', text: '個別化需要，照此存檔（留紀錄）', on: { click: function () { E.litOk = '個別化需要'; save(qr, print); } } })); });
    }
  }
  /** D48 本班病歷：逐床一段病歷文字，複製後勾已貼 */
  function notesPage(app) {
    app.appendChild(h('h1', { text: '本班病歷' }));
    app.appendChild(h('p', { cls: 'lede', text: '每位病人一段，由今天的紀錄自動產生。按「複製」後貼到院內病歷，再勾「已貼」。' }));
    var box = h('div'); app.appendChild(box);
    api('round.notes', {}).then(function (d) {
      if (d.draft_template && S.me.permission === 'L3') box.appendChild(h('p', { cls: 'alert mid', text: '草稿模板：病歷樣式（' + d.style + '）尚待本職類代表確認。' }));
      if (!d.notes.length) { box.appendChild(h('p', { cls: 'muted' }, '今天還沒有完成的接觸。到', h('a', { href: '#/', text: '今日名單' }), '開啟病人，床邊按「送出」後，這裡會自動產生病歷段落。')); return; }
      var all = d.notes.map(function (n) { return '＝＝＝ ' + (n.ward ? n.ward + (n.bed ? '-' + n.bed : '') + ' ' : (n.bed ? n.bed + '床 ' : '')) + (n.title || '') + ' ' + n.tail + ' ＝＝＝\n' + n.text; }).join('\n\n');
      var copy = function (t, then) { (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject(new Error('此瀏覽器不支援自動複製，請手動選取'))).then(function () { toast('已複製'); if (then) then(); }).catch(function (e) { toast(e.message); }); };
      var left = d.notes.filter(function (n) { return n.mark !== '已貼'; }).length;
      var sumNote = h('input', { type: 'text', id: 'sumnote', maxlength: '80' });
      box.appendChild(h('details', { cls: 'panel' }, h('summary', { text: '貼本班摘要到本職類群組（給下一班）' }), h('div', { cls: 'field' }, h('label', { for: 'sumnote', text: '補一句（選填，80 字內，不寫姓名病歷號）' }), sumNote),
        h('button', { cls: 'btn quiet', type: 'button', text: '貼到群組', on: { click: function () { api('round.summary', { note: sumNote.value }).then(function (r) { toast('已貼：' + r.text.slice(0, 30) + '…'); }).catch(fail); } } })));
      box.appendChild(h('div', { cls: 'inline' }, h('p', { cls: 'core', text: '共 ' + d.notes.length + ' 位，未貼 ' + left + ' 位' }), h('button', { cls: 'btn ghost', type: 'button', 'data-read': '1', text: '全部複製（交班用）', on: { click: function () { copy(all); } } })));
      // CL11-11：全部複製含稱謂與病歷號末四碼，貼入病歷前須逐床核對
      box.appendChild(h('p', { cls: 'hint', text: '全部複製含稱謂與病歷號末四碼，只供交班。貼入病歷時請逐位複製，並先核對床號與病人。' }));
      d.notes.forEach(function (n) {
        var ta = h('textarea', { readonly: true, cls: 'note-text', 'aria-label': '病歷文字：' + (n.title || '') + ' ' + n.tail, text: n.text });
        var mark = function (st) { api('note.mark', { encounterId: n.encounter_id, status: st }).then(function () { n.mark = st; route(); }).catch(fail); };
        box.appendChild(h('section', { cls: 'panel note-card' + (n.mark === '已貼' ? ' pasted' : '') },
          h('h2', { text: (n.ward ? n.ward + (n.bed ? '-' + n.bed : '') + '　' : (n.bed ? n.bed + '床　' : '')) + (n.title || '未填稱謂') + '　' + n.tail + '　' + n.setting + (n.dept ? '　' + n.dept : '') + (n.result === '未能進行' ? '（未能進行）' : '') }),
          ta,
          h('div', { cls: 'inline' }, h('button', { cls: 'btn', type: 'button', text: '複製', on: { click: function () { copy(n.text, function () { if (!n.mark) mark('已複製'); }); } } }),
            h('label', { cls: 'chk' }, h('input', { type: 'checkbox', checked: n.mark === '已貼', disabled: n.mark === '已貼' ? true : null, on: { change: function (e) { if (e.target.checked) mark('已貼'); } } }), ' 已貼到院內病歷'),
            h('span', { cls: 'chip ' + (n.mark === '已貼' ? 'ok' : (n.mark ? 'new' : '')), text: n.mark || '未複製' }))));
      });
    }).catch(function (e) { fail(e, box); });
  }
  function wallet(app, pid) {
    api('walletCard', { personId: pid }).then(function (w) {
      var card = function (title, body) { return h('section', { cls: 'sheet wallet-card' }, h('h2', { text: title }), body); };
      app.appendChild(h('h1', { cls: 'noprint', text: '隨身卡' }));
      app.appendChild(card('提醒卡', h('ul', null, w.reminder.map(function (x) { return h('li', { text: x }); }))));
      if (w.goals.length) app.appendChild(card('我的目標', h('ul', null, w.goals.map(function (x) { return h('li', { text: x }); }))));
      if (w.commits && w.commits.length) app.appendChild(card('我答應自己要做的', h('ul', { cls: 'checklist' }, w.commits.map(function (x) { return h('li', null, h('span', { cls: 'box', 'aria-hidden': 'true', text: '☐' }), ' ' + x); })))); // v1.36.2 A73-30
      // V30：未確認時病人端只印行政句（不新增臨床指示，臨床字句只來自內容庫）；給工作人員的提示不列印
      app.appendChild(card('生病日藥單', w.sickday.confirmed ? h('ul', null, w.sickday.items.map(function (x) { return h('li', { text: x.med + '：' + String(x.text).replace(/[。；]+$/, '') + '；' + x.resume }); })) : h('div', null, h('p', null, '這一欄還沒填寫。有問題請打電話：', h('span', { cls: 'phone', text: w.phone })), w.sickday.note ? h('p', { cls: 'hint noprint', text: '給工作人員：' + w.sickday.note }) : null)));
      // v1.37.0：「暫停的藥」欄（工作人員在用藥頁登錄的暫停中藥品；藥品卡過渡句指向本欄）
      app.appendChild(card('暫停的藥', (w.paused || []).length ? h('ul', null, w.paused.map(function (x) { return h('li', { text: x.med + '：恢復條件　' + (x.resume || '打電話問') + (x.date ? '；' + x.date + ' 前再確認一次' : '') }); })) : h('p', null, '目前沒有暫停的藥。')));
      app.appendChild(card('緊急聯絡', h('div', null, h('ul', null, w.emergency.l119.map(function (x) { return h('li', { cls: 'help119', text: x }); }).concat((w.emergency.led || []).map(function (x) { return h('li', { cls: 'helped', text: x }); }))), h('p', { cls: 'helpday' }, '當天聯絡：', h('span', { cls: 'phone', text: w.phone }), '（' + w.hospital + '）'), w.hours ? h('p', { cls: 'helpday' }, '電話服務時段：' + w.hours) : null, w.after_hours ? h('p', { cls: 'helpday' }, '其他時段：' + w.after_hours) : null)));
      setBar([h('div', { cls: 'msg', text: '列印後剪下隨身攜帶。' }), h('button', { cls: 'btn', type: 'button', 'data-read': '1', text: '列印', on: { click: function () { window.print(); } } })]);
    }).catch(function (e) { fail(e, app); });
  }

  /* ---------- 成效儀表板 ---------- */
  var DV = { view: '群體', disease: '', role: '', medClass: '', from: '', to: '', stratum: '', practice: false };
  function residualPanel(D) {
    var R = D.residual, pct = function (v) { return v === null || v === undefined ? '樣本不足' : v + '%'; };
    var box = h('section', { cls: 'panel residual-dash', 'aria-labelledby': 'rd-h' }, h('h2', { id: 'rd-h', text: '留給下一位的問題（' + D.period.label + '）' }));
    box.appendChild(stackTable(h('table', { cls: 't' }, h('tr', null, h('th', { text: '指標' }), h('th', { cls: 'num', text: '分子' }), h('th', { cls: 'num', text: '分母' }), h('th', { cls: 'num', text: '比率' })),
      h('tr', null, h('td', { text: '期限內結案率' }), h('td', { cls: 'num', text: String(R.closed_in_due) }), h('td', { cls: 'num', text: String(R.opened) }), h('td', { cls: 'num', text: pct(R.in_due_rate) })),
      h('tr', null, h('td', { text: '目前未結案（其中逾期）' }), h('td', { cls: 'num', text: R.open_now + '（' + R.overdue_now + '）' }), h('td', { cls: 'num', text: '—' }), h('td', { cls: 'num', text: '—' })),
      R.mode.map(function (m) { return h('tr', null, h('td', { text: (m.mode === '分不出來' ? '分不出快速或完整的舊紀錄' : m.mode + '紀錄') + '：有留下問題的接觸' }), h('td', { cls: 'num', text: String(m.with_residual) }), h('td', { cls: 'num', text: String(m.encounters) }), h('td', { cls: 'num', text: pct(m.rate) })); }))));
    var kv = function (o) { return Object.keys(o).map(function (k) { return k + ' ' + o[k]; }).join('、') || '無'; };
    box.appendChild(h('p', { cls: 'muted small', text: '類型：' + kv(R.kinds) + '｜PCNE 問題類型：' + kv(R.pcne) + '｜目前主責：' + (R.owners.map(function (x) { return x.role + ' ' + x.n; }).join('、') || '無') }));
    box.appendChild(h('p', { cls: 'muted small', text: '分子：' + R.defs.num + '。分母：' + R.defs.den + '。' + R.defs.note + '。分母少於 ' + D.masked_min + ' 不顯示比率。' }));
    return box;
  }
  function dashboard(app) {
    app.appendChild(h('h1', { text: '照護成效' }));
    var tabs = h('div', { cls: 'tabs', role: 'tablist' });
    ['總覽', '群體', '疾病', '藥物類別', '用藥安全', '職類', '單位', '雙軸', '內容治理'].forEach(function (v) { if (v === '藥物類別' && !(S.info.med_classes || []).length) return; if ((v === '總覽' || v === '職類' || v === '單位' || v === '雙軸' || v === '內容治理') && S.me.permission === 'L1') return; tabs.appendChild(h('button', { role: 'tab', type: 'button', 'aria-selected': String(DV.view === v), text: v, on: { click: function () { DV.view = v; route(); } } })); });
    app.appendChild(tabs);
    // v1.36.1 A73-10：每個分頁先說它回答什麼問題
    var Q = { 總覽: '這個月整體如何？哪裡要處理、誰負責、上次決議做了沒？', 用藥安全: '用高風險藥的病人教到了嗎？用藥問題有沒有解決？', 群體: '全院這一期做得如何？不同族群有沒有落差？', 疾病: '這個病的衛教缺在哪個面向？病人在哪一環流失？', 藥物類別: '用這類藥的病人教到哪裡？', 職類: '本職類的工作量與能力', 單位: '各病房、單位之間的差異', 雙軸: '哪個疾病×職類的組合最弱？', 內容治理: '內容是否可以上線：證據、來源、簽核進度' };
    if (Q[DV.view]) app.appendChild(h('p', { cls: 'lede dash-q', text: '這一頁回答：' + Q[DV.view] }));
    var ctl = h('div', { cls: 'inline filters' });
    if (DV.view === '疾病') { if (!DV.disease) DV.disease = S.info.diseases[0] && S.info.diseases[0].id; ctl.appendChild(h('div', { cls: 'field' }, h('label', { for: 'dz', text: '疾病' }), h('select', { id: 'dz', on: { change: function (e) { DV.disease = e.target.value; route(); } } }, S.info.diseases.filter(function (d) { return d.level !== '共病標記'; }).map(function (d) { return h('option', { value: d.id, selected: d.id === DV.disease, text: d.name }); })))); }
    // v1.6.6 藥物類別：期間結束時使用該類藥的病人，其藥物類別卡衛教進度（補登另列）
    if (DV.view === '藥物類別') { if (!DV.medClass) DV.medClass = S.info.med_classes[0].id; ctl.appendChild(h('div', { cls: 'field' }, h('label', { for: 'mc', text: '藥物類別' }), h('select', { id: 'mc', on: { change: function (e) { DV.medClass = e.target.value; route(); } } }, S.info.med_classes.map(function (m) { return h('option', { value: m.id, selected: m.id === DV.medClass, text: m.name }); })))); }
    if (DV.view === '職類') { if (!DV.role) DV.role = S.me.acting_role; ctl.appendChild(h('div', { cls: 'field' }, h('label', { for: 'rl', text: '職類' }), h('select', { id: 'rl', on: { change: function (e) { DV.role = e.target.value; route(); } } }, S.info.roles.filter(function (r) { return S.me.permission === 'L3' || S.me.roles.indexOf(r.id) >= 0; }).map(function (r) { return h('option', { value: r.id, selected: r.id === DV.role, text: r.name }); })))); }
    var f = h('input', { type: 'month', id: 'pf', value: DV.from }), t = h('input', { type: 'month', id: 'pt', value: DV.to });
    ctl.appendChild(h('div', { cls: 'field' }, h('label', { for: 'pf', text: '起' }), f));
    ctl.appendChild(h('div', { cls: 'field' }, h('label', { for: 'pt', text: '迄' }), t));
    ctl.appendChild(h('div', { cls: 'field' }, h('label', { for: 'st', text: '分層' }), h('select', { id: 'st', on: { change: function (e) { DV.stratum = e.target.value; route(); } } }, ['', '低識能', '65歲以上', '只有照顧者', '非國語', '疾病數1', '疾病數2', '疾病數3+'].map(function (s) { return h('option', { value: s, selected: s === DV.stratum, text: s || '全部' }); }))));
    // 第 72 章 R2：依病人病房、科別分層（接觸當下快照）；人數低於遮蔽門檻不顯示數值
    var PLD = (S.info && S.info.places) || { wards: [], depts: [] };
    if (PLD.wards.length) ctl.appendChild(h('div', { cls: 'field' }, h('label', { for: 'dw', text: '病房' }), h('select', { id: 'dw', on: { change: function (e) { DV.ward = e.target.value; route(); } } }, [h('option', { value: '', text: '全部' })].concat(PLD.wards.map(function (w) { return h('option', { value: w.code, text: w.name, selected: w.code === DV.ward }); })))));
    if (PLD.depts.length) ctl.appendChild(h('div', { cls: 'field' }, h('label', { for: 'dd', text: '科別' }), h('select', { id: 'dd', on: { change: function (e) { DV.dept = e.target.value; route(); } } }, [h('option', { value: '', text: '全部' })].concat(PLD.depts.map(function (w) { return h('option', { value: w.code, text: w.name, selected: w.code === DV.dept }); })))));
    if (S.me.tester || S.me.test_mode || S.me.mode !== '正式') ctl.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '資料' }), seg([{ v: '正式', t: '正式資料' }, { v: '演練', t: '演練預覽' }], DV.practice ? '演練' : '正式', function (v) { DV.practice = v === '演練'; route(); }, '', '資料來源')));
    ctl.appendChild(h('button', { cls: 'btn quiet', type: 'button', text: '套用期間', 'data-read': '1', on: { click: function () { DV.from = f.value; DV.to = t.value; route(); } } }));
    // v1.45.0 D-01（部分）：新版把期間與篩選收合，首屏留給指標本身；「本期三件事」判讀門檻待團隊裁決，不自行判定
    // v1.50.0 SI-01／SI-02：期間快選與上一期／下一期放在外面（一次點擊）；← → 鍵也可切換
    app.appendChild(periodBar());
    if (uiV2()) app.appendChild(keepOpen(h('details', { cls: 'panel dash-filters' }, h('summary', { text: '更多篩選：' + (DV.from || '') + '～' + (DV.to || '') + (DV.stratum ? '｜' + DV.stratum : '') + (DV.ward ? '｜病房' : '') + (DV.dept ? '｜科別' : '') + (DV.practice ? '｜演練預覽' : '') }), ctl), 'dash-filters')); else
    app.appendChild(ctl);
    ctl.appendChild(h('a', { cls: 'btn ghost', href: '#/report', text: '檢討會月報' }));
    if (S.me.permission !== 'L1') ctl.appendChild(h('a', { cls: 'btn ghost', href: '#/quarter', text: '季品質檢討' }));
    var body = h('div', null, h('p', { cls: 'muted', text: '計算中…' })); app.appendChild(body);
    if (DV.view === '總覽') { overviewView(body); return; }
    if (DV.view === '用藥安全') { medSafetyView(body); return; }
    if (DV.view === '單位') { unitsView(body); return; }
    if (DV.view === '雙軸') { dualView(body); return; }
    if (DV.view === '內容治理') { govView(body); return; }
    api('dashboard', { view: DV.view, disease: DV.disease, role: DV.role, medClass: DV.medClass, from: DV.from, to: DV.to, stratum: DV.stratum, ward: DV.ward || '', dept: DV.dept || '', practice: DV.practice, fresh: DV.fresh || false }).then(function (D) { DV.fresh = false; renderDash(clear(body), D); }).catch(function (e) { DV.fresh = false; fail(e, body); });
  }
  /** 空值只用三種寫法（9.4 第 5 點；V10） */
  function emptyText(c) { c = c || {}; if (c.unbuilt) return '字典未建'; if (!c.den) return c.pending ? '觀察期未屆滿' : '尚無紀錄'; if (c.masked) return '樣本不足（' + c.den + '）'; return '尚無紀錄'; }
  /** VR11R2-7：分數與空值單一寫法（「a / b」「n = b」「尚無紀錄」「樣本不足（n）」） */
  function fracText(c) { c = c || {}; var has = function (v) { return v !== null && v !== undefined; }; return has(c.num) && has(c.den) ? c.num + ' / ' + c.den : (has(c.den) ? 'n = ' + c.den : '—'); }
  function valText(c) { c = c || {}; return c.masked || c.value === null || c.value === undefined ? emptyText(c) : c.value + (c.unit === '率' ? '%' : ''); }
  function maskNote(D) { return D.masked_min > 1 ? '分母少於 ' + D.masked_min + ' 人不顯示數值' : '沒有分母時不顯示數值'; }
  /** 月報表格：表頭放 thead（跨頁重複），小表不拆頁 */
  function rtable(heads, rows, keep) { return h('table', { cls: 't' + (keep ? ' keep' : '') }, h('thead', null, h('tr', null, heads.map(function (x, i) { return h('th', { cls: i ? 'num' : '', text: x }); }))), h('tbody', null, rows)); }
  function fmt(c) { if (c.masked || c.value === null || c.value === undefined) return emptyText(c); return String(c.value); }
  /** V16：圖表標題寫發現（最大流失環節＋人數＋期間）；樣本不足時照實寫 */
  function funnelHeadline(D) {
    var f = D.funnel || [], n0 = (f[0] || {}).n || 0, w = null;
    if (n0 < D.masked_min) return '照護鏈：' + D.period.label + ' 收案 ' + n0 + ' 人，樣本不足，不判讀流失環節';
    for (var i = 1; i < f.length; i++) { var d = f[i - 1].n - f[i].n; if (d > 0 && (!w || d > w.d)) w = { d: d, a: f[i - 1], b: f[i] }; }
    return w ? '照護鏈：「' + w.a.stage + '」到「' + w.b.stage + '」流失最多（' + w.a.n + ' → ' + w.b.n + ' 人，' + D.period.label + '）' : '照護鏈：' + D.period.label + ' 收案 ' + n0 + ' 人，各環節未見流失';
  }
  function roleNm(id) {
    // v1.36.0 A73-08：複合主責（MD|RD）逐一換成職類名稱
    if (id && /[|｜]/.test(String(id))) return String(id).split(/[|｜]/).map(roleNm).join('、');
    var r = ((S.info && S.info.roles) || []).filter(function (x) { return x.id === id; })[0]; return r ? r.name : (id || '');
  }
  /** v1.36.0 A73-08：條件式代碼（C:HF&C:CKD;C:HF&C:DM）換成疾病名稱 */
  function condText(c) {
    var dz = {}; ((S.info && S.info.diseases) || []).forEach(function (d) { dz[d.id] = d.name; });
    return String(c || '').split(';').map(function (alt) { return alt.split('&').map(function (t) { var m = /^C:(.+)$/.exec(t); return m ? (dz[m[1]] || m[1]) : t; }).join('且'); }).join('；或 ');
  }
  /** 窄螢幕表格改卡片：每格帶欄名（17_roster_390、公平性表） */
  function stackTable(t) { var hd = Array.prototype.map.call(t.querySelectorAll('tr:first-child th'), function (x) { return x.textContent; }); t.classList.add('stack'); Array.prototype.forEach.call(t.querySelectorAll('tr'), function (tr, i) { if (!i) return; Array.prototype.forEach.call(tr.children, function (td, j) { if (hd[j]) td.setAttribute('data-label', hd[j]); }); }); return t; }
  function unitOf(c) { return c.unit === '率' ? '%' : (c.unit === '數' ? '' : c.unit); }
  function renderDash(box, D) {
    S.minN = D.masked_min; S.indNames = S.indNames || {}; Object.keys(D.cards).forEach(function (id) { S.indNames[id] = D.cards[id].name; });
    if (D.practice) box.appendChild(h('p', { cls: 'alert practice', role: 'note', text: '演練預覽：以下只用演練病人計算，用來檢查畫面與定義，不是正式數字。' }));
    box.appendChild(layer1Panel(D));
    if ((D.signals || []).length) box.appendChild(signalsPanel(D.signals, D));
    box.appendChild(h('p', { cls: 'muted' }, '期間 ' + D.period.label + '｜資料時間 ' + new Date(D.generated_at || D.updated).toLocaleString('zh-TW', { hour12: false }).slice(0, -3) + (D.from_cache ? '（最多 1 小時前）' : '') + '｜' + maskNote(D) + (D.practice ? '｜只含演練病人' : (S.me.mode !== '正式' ? '｜正式資料（演練病人不計入）' : '')),
      D.can_action ? h('button', { cls: 'btn quiet', type: 'button', text: '重新計算', style: { marginLeft: '8px' }, on: { click: function () { DV.fresh = true; route(); } } }) : null));
    var kp = h('div', { cls: 'kpis' });
    // VR11-17：尚無紀錄的卡收合成一列，不與有值卡等高並排
    var emptyCard = function (c) { var x = c.extra || {}; return (c.value === null || c.value === undefined) && !c.den && !(x.missing && x.missing.den) && !c.pending && !c.unbuilt; };
    var tiles = function (ids, into) { var empties = []; ids.forEach(function (id) { var c = D.cards[id]; if (!c) return; if (emptyCard(c)) empties.push(c.name); else into.appendChild(kpiTile(c)); }); return empties; };
    var emH = tiles(D.home, kp);
    // v1.50.0 GL-04：上線初期首屏全部尚無紀錄時仍畫出卡片（寫「尚無紀錄」與還差幾人），不讓首屏只剩一行字
    if (emH.length && !kp.querySelector('.kpi')) D.home.forEach(function (id) { if (D.cards[id]) kp.appendChild(kpiTile(D.cards[id])); });
    else if (emH.length) kp.appendChild(h('p', { cls: 'muted kpi-empty', text: '尚無紀錄：' + emH.join('、') }));
    box.appendChild(kp);
    if (D.main_chart) { box.appendChild(h('h2', { text: D.main_chart.title + '（' + D.period.label + '）' })); box.appendChild(mainChart(D.main_chart)); if (D.main_chart.den_note) box.appendChild(h('p', { cls: 'muted small den-note', text: D.main_chart.den_note })); }
    box.appendChild(h('h2', { text: funnelHeadline(D) }));
    box.appendChild(funnelChart(D.funnel));
    box.appendChild(h('p', { cls: 'muted small den-note', text: '照護鏈分母＝本系統收案的病人（不含歷史補登' + (D.practice ? '；本頁只含演練病人' : '') + '）；上方指標卡的分母寫在各卡「定義與逐月數字」。' }));
    if (D.funnel && D.funnel[0] && D.funnel[0].excluded_new) box.appendChild(h('p', { cls: 'muted small', text: '另有 ' + D.funnel[0].excluded_new + ' 位收案未滿 ' + D.funnel[0].min_days + ' 天，尚未列入照護鏈（避免把剛收案當成流失）。各環節為巢狀計數：每一環只算通過前一環的人。' }));
    // v1.49.0 CT-A-07／G-03：殘存問題（連貫性）與紀錄模式
    if (D.residual) box.appendChild(residualPanel(D));
    // v1.36.1 A73-10：非群體頁把公平性、資料可信度、平衡、病人提問收進一個展開區，首屏只留本頁要回答的問題
    var outerBox = box;
    if (DV.view !== '群體') { var more = h('details', { cls: 'dash-more' }, h('summary', { text: '本範圍的公平性、資料可信度與平衡指標（展開）' })); outerBox.appendChild(more); box = more; }
    box.appendChild(h('h2', { text: '公平性：' + D.period.label + ' 主要指標分層比較（括號內 n＝分母）' }));
    box.appendChild(dumbbell(D.equity, D.cards));
    box.appendChild(stackTable(h('table', { cls: 't' }, h('tr', null, h('th', { text: '指標' }), h('th', { cls: 'num', text: '全部' }), h('th', { cls: 'num', text: '低識能' }), h('th', { cls: 'num', text: '65 歲以上' }), h('th', { cls: 'num', text: '只有照顧者' }), h('th', { cls: 'num', text: '非國語學習者' })),
      D.equity.map(function (r) { var nm = (D.cards[r.id] || { name: r.id }).name; return h('tr', null, h('td', { text: nm }), h('td', { cls: 'num', text: r.all === null ? (r.all_den ? '樣本不足（' + r.all_den + '）' : '尚無紀錄') : r.all + '%（n=' + r.all_den + '）' }), r.rows.map(function (x) { return h('td', { cls: 'num', text: x.masked || x.value === null ? emptyText(x) : x.value + '%（n=' + x.den + '）' }); })); }))));
    // v1.50.0 SI-03／DB-F-06：各區預設收合，標題寫發現（幾項未達、幾項樣本不足）；樣本不足卡收在區尾
    var group = function (title, ids) {
      if (!ids.length) return; var cs = ids.map(function (id) { return D.cards[id]; }).filter(Boolean);
      var nBelow = cs.filter(function (c) { return c.state === '未達'; }).length, nNa = cs.filter(function (c) { return c.state === '樣本不足'; }).length, nND = cs.filter(function (c) { return c.nodata; }).length;
      var sum = title + '：' + cs.length + ' 項' + (nBelow ? '，' + nBelow + ' 項未達目標' : '') + (nND ? '，' + nND + ' 項尚未接資料' : '') + (nNa ? '，' + nNa + ' 項樣本不足' : '');
      var det = keepOpen(h('details', { cls: 'dash-sec' }, h('summary', null, h('h2', { text: sum }))), 'sec:' + title);
      var g = h('div', { cls: 'kpis' }), hid = h('div', { cls: 'kpis' }), nh = 0;
      cs.forEach(function (c) { if (c.state === '樣本不足' && !c.nodata) { hid.appendChild(kpiTile(c)); nh++; } else g.appendChild(kpiTile(c)); });
      det.appendChild(g);
      if (nh) det.appendChild(keepOpen(h('details', { cls: 'kpi-hidden' }, h('summary', { text: '另有 ' + nh + ' 項樣本不足（展開）' }), hid), 'hid:' + title));
      box.appendChild(det);
    };
    group('疾病專屬成效', D.outcomes || []);
    group('資料可信度', D.quality);
    group('平衡：指標變好的代價', D.balance);
    var pqIds = Object.keys(D.cards).filter(function (id) { return D.cards[id].family === '提問' && D.home.indexOf(id) < 0; });
    group('病人提問：病人有沒有得到答案', pqIds);
    var rest = Object.keys(D.cards).filter(function (id) { return D.home.indexOf(id) < 0 && D.quality.indexOf(id) < 0 && D.balance.indexOf(id) < 0 && (D.outcomes || []).indexOf(id) < 0 && pqIds.indexOf(id) < 0; });
    group('其他指標', rest);
    box = outerBox;
    box.appendChild(actionsPanel(D));
  }
  /* ---------- D47 第一層、單位視角、改善對策、月報 ---------- */
  function layer1Panel(D) {
    var L = D.layer1 || { good: '', watch: '', trust: '', reviews: [] };
    var p = h('section', { cls: 'conc l1', 'aria-label': '本期結論' },
      h('p', null, h('b', { text: '做得好的　' }), L.good), h('p', null, h('b', { text: '要注意的　' }), L.watch), h('p', null, h('b', { text: '資料可信度　' }), L.trust));
    var rv = h('div', { cls: 'reviews' }, h('h2', { text: '建議檢討' + (L.reviews.length ? '（' + L.reviews.length + '）' : '') }));
    if (!L.reviews.length) rv.appendChild(h('p', { cls: 'muted', text: L.none || '本期沒有符合檢討規則的項目' }));
    else rv.appendChild(h('ol', null, L.reviews.map(function (r) { return h('li', null, h('div', { cls: 'rt' }, h('b', { text: r.title }), h('span', { cls: 'chip', text: ({ '照護鏈': '流失最多的環節', '推移圖訊號': '連續變化', '低於目標': '未達目標', '公平性': '族群差距' })[r.kind] || r.kind })), h('div', { text: r.text }), h('div', { cls: 'who', text: '建議找' + r.who + '討論' + (r.topic ? '：' + r.topic : '') })); })));
    rv.appendChild(h('p', { cls: 'hint', text: '建議由固定規則挑出：流失最多的環節、連續往不好方向變化的指標、未達目標的指標、不同族群差距大的指標。只指出在哪裡，不判斷原因。' }));
    return h('div', { cls: 'layer1' }, p, rv);
  }
  /** v1.18.0 W07-B09：內容治理（九項分列，不設總分） */
  function editStatsPanel() {
    var box = h('div');
    // 第 72 章 R1（v1.50.0 SI-04 移到內容治理頁）（3.1-4）：單張改寫回饋內容負責人（L2 以上）
    { var ed = h('div'); var dt = h('details', { cls: 'panel dash-edit' }, h('summary', { text: '單張改寫率與常被改寫的項目（回饋內容負責人）' }), ed); dt.addEventListener('toggle', function () { if (!dt.open || ed.dataset.loaded) return; ed.dataset.loaded = '1'; api('handout.editStats', { from: DV.from, to: DV.to }).then(function (r) {
      ed.appendChild(stackTable(rtable(['職類', '已確認單張', '有改寫', '改寫率'], r.roles.map(function (x) { return h('tr', null, h('td', { text: x.role }), h('td', { cls: 'num', text: String(x.n) }), h('td', { cls: 'num', text: x.masked ? '—' : String(x.edited) }), h('td', { cls: 'num', text: x.masked ? '樣本不足' : x.rate + '%' })); }))));
      ed.appendChild(r.items.length ? h('ol', null, r.items.map(function (x) { return h('li', { text: x.core + '：改寫 ' + x.rewrite + '、刪除 ' + x.remove }); })) : h('p', { cls: 'muted', text: '期間內沒有改寫紀錄。' }));
    }).catch(function (e) { fail(e, ed); }); }); box.appendChild(dt); }
    return box;
  }
  function govView(body) {
    api('content.governance', {}).then(function (G) {
      clear(body);
      body.appendChild(editStatsPanel());
      body.appendChild(h('p', { cls: 'alert', role: 'note', text: G.note }));
      var row = function (a, b, c) { return [a, b, c]; };
      body.appendChild(h('h2', { text: '九項指標' }));
      body.appendChild(stackTable(rtable(['面向', '現況', '說明'], [
        row('結構覆蓋', '有內容 ' + G.structure.ok + '｜缺口 ' + (G.structure.gap + G.structure.blank), '只代表病人會看到東西'),
        row('實證覆蓋', 'L1 達 ' + G.evidence.L1.ok + '／' + (G.evidence.L1.ok + G.evidence.L1.no) + '｜項目 ' + Object.keys(G.evidence.items_by_ev).map(function (k) { return k + ' ' + G.evidence.items_by_ev[k]; }).join('、'), '格內全部項目 EV4 以上才算'),
        row('來源治理', '來源 ' + G.evidence.sources_total + '｜未就緒 ' + G.evidence.sources_not_ready, '未就緒＝已被取代、未確認現行版或未取得全文'),
        row('臨床充分性', '充分 ' + G.adequacy.ok + '｜未充分 ' + G.adequacy.no + '｜分母未確認 ' + G.adequacy.unset, '分母＝已確認的必要學習目標'),
        row('衛教可執行性（真人）', '通過 ' + G.usability.ok + '｜未通過 ' + G.usability.no + '｜未測 ' + G.usability.untested, 'PEMAT 兩職類以上、皆達 70'),
        row('職類實質能力', '達 ' + G.roles.ok + '｜未達 ' + G.roles.no, '可執行／可協作須引用 EV4 並有必要輸入與判斷邊界'),
        row('跨病共享品質', '可認列 ' + G.share.ok + '｜待證據 ' + G.share.wait + '｜不適用 ' + G.share.na, 'S0／S1 兩端 EV4 才可認列'),
        row('衝突裁決', G.conflicts.length + ' 列｜證據 EV4 以上 ' + G.conflicts.filter(function (c) { return /^EV[45]/.test(c.ev); }).length + '｜已簽 ' + G.conflicts.filter(function (c) { return c.signed; }).length, '證據未登錄者如實顯示'),
        row('人工簽核進度', G.sign.map(function (x) { return x.table.replace('Dict_', '') + ' ' + x.signed + '/' + x.total; }).join('、'), '具名簽核才算'),
        row('真人識能驗收進度', '評分 ' + G.pemat.rows + ' 筆｜' + G.pemat.packs + ' 包', '抽樣表見 docs/PEMAT抽樣表.csv')
      ].map(function (r) { return h('tr', null, r.map(function (x) { return h('td', { text: String(x) }); })); }))));
      // v1.50.0 DB-F-04：簽核進度改堆疊橫條
      body.appendChild(h('h2', { text: '人工簽核進度' }));
      body.appendChild(h('div', { cls: 'hbars' }, G.sign.map(function (x) { var pc = x.total ? Math.round(x.signed / x.total * 100) : 0; return h('div', { cls: 'hbar' }, h('span', { cls: 'hb-l', text: x.table.replace('Dict_', '') }), h('span', { cls: 'hb-t' }, h('span', { cls: 'hb-f', style: { width: Math.max(pc, x.signed ? 1 : 0) + '%' } })), h('span', { cls: 'hb-v', text: x.signed + ' / ' + x.total + '（' + pc + '%）' })); })));
      body.appendChild(h('h2', { text: '疾病 × 九面向（L0｜L1｜L2）' }));
      var fs = G.diseases.length ? G.diseases[0].cells.map(function (c) { return c.facet; }) : [];
      body.appendChild(stackTable(rtable(['疾病'].concat(fs, ['L3']), G.diseases.map(function (d) {
        return h('tr', null, [h('td', { text: d.name })].concat(d.cells.map(function (c) { return h('td', { cls: c.L0 === '空' ? 'ev-low' : '', text: c.L0 + '｜' + c.L1 + '｜' + (c.L2 === '分母未確認' ? '未定' : c.L2) }); }), [h('td', { text: d.L3 })]));
      }))));
    }).catch(function (e) { fail(e, body); });
  }

  /** v1.9.0 W07-B04／B06、W04-B03：雙軸統計——服務量與成效分離；疾病群組可重疊；職類量不因多疾病歸屬放大 */
  function dualView(body) {
    api('stats.units', { from: DV.from, to: DV.to, practice: DV.practice }).then(function (U) {
      clear(body);
      var nv = function (x) { return x === null || x === undefined ? '樣本不足' : String(x); };
      if (U.practice) body.appendChild(h('p', { cls: 'alert practice', role: 'note', text: '演練預覽：只用演練病人計算，不是正式數字。' }));
      body.appendChild(h('p', { cls: 'muted', text: '期間 ' + U.period.label + '｜歸屬規則版本 ' + U.version + '｜人數少於 ' + U.mask_min_n + ' 不顯示' }));
      body.appendChild(h('h2', { text: '第一軸：實際執行' }));
      body.appendChild(rtable(['計量', '數值', '說明'], [
        ['U1 完成的接觸', U.units.U1_encounters, '實際服務事件，不因跨疾病歸屬增加'],
        ['U2 教學與確認列', U.units.U2_content_rows, '不含交付、提問照答、補登'],
        ['U5 不重複病人', nv(U.units.U5_persons), '全院數；不得用各疾病人數相加'],
        ['歷史補登列', U.units.backfill_rows, '另列，不進當期服務量']
      ].map(function (r) { return h('tr', null, h('td', { text: r[0] }), h('td', { cls: 'num', text: String(r[1]) }), h('td', { text: r[2] })); }), true));
      body.appendChild(h('h2', { text: '第二軸：各疾病獲得的有效衛教' }));
      body.appendChild(h('p', { cls: 'muted', text: 'U3 合格疾病歸屬 ' + U.units.U3_attributions + '｜U4 疾病學習達成 ' + U.units.U4_achieved + '｜' + U.overlap.note + (U.diseases.some(function (d) { return d.persons === null || d.persons === undefined; }) ? '（有疾病人數低於門檻，不顯示各疾病相加）' : '（各疾病相加 ' + U.overlap.disease_person_sum + '，不重複 ' + nv(U.overlap.unique_persons) + '）') }));
      body.appendChild(stackTable(rtable(['疾病', '病人', '疾病專屬項目病人', '共通項目病人', '教回通過', '合格歸屬', '其中專屬', '其中共通', '補登病人', '待核准'], U.diseases.map(function (d) {
        return h('tr', null, h('td', { text: d.name }), [d.persons, d.specific_persons, d.common_persons, d.pass_persons, d.attributions, d.specific_rows, d.common_rows, d.backfill_persons, d.pending].map(function (x) { return h('td', { cls: 'num' + (x === null || x === undefined ? ' heat-na' : ''), text: nv(x) }); }));
      }))));
      body.appendChild(h('p', { cls: 'muted', text: '共通項目＝跨疾病共享配對、多疾病項目、共通核心；疾病涵蓋請以「疾病專屬」欄判讀。人數未達遮蔽門檻時，同列列數一併遮蔽。' }));
      if (U.conflict_gov) {
        body.appendChild(h('h2', { text: '衝突治理（CG1–CG6）' }));
        body.appendChild(stackTable(rtable(['指標', '分子', '分母', '比例', '解讀限制'], U.conflict_gov.rows.map(function (g) {
          return h('tr', null, h('td', { text: g.id + ' ' + g.label }), h('td', { cls: 'num', text: nv(g.num) }), h('td', { cls: 'num', text: nv(g.den) }), h('td', { cls: 'num', text: g.value === null ? '—' : g.value + '%' }), h('td', { text: g.limit }));
        }))));
      }
      body.appendChild(h('h2', { text: '職類：實際執行（一列只算一次）' }));
      body.appendChild(stackTable(rtable(['職類', '教學列', '確認列', '確認他職類教過的', '病人'], U.roles.map(function (r) { return h('tr', null, h('td', { text: r.name }), [r.teach_rows, r.confirm_rows, r.confirm_of_others, r.persons].map(function (x) { return h('td', { cls: 'num', text: nv(x) }); })); }))));
      body.appendChild(h('h2', { text: '共享治理與資料品質' }));
      var rej = Object.keys(U.sharing.SH3_rejected).map(function (k) { return k + ' ' + U.sharing.SH3_rejected[k]; }).join('、') || '無';
      var q = U.quality;
      body.appendChild(rtable(['項目', '數值'], [
        ['SH1 一列歸屬兩個以上疾病', U.sharing.SH1_shared_rows], ['SH2 這些列的疾病歸屬數', U.sharing.SH2_shared_attributions], ['SH3 未合格歸屬（依原因）', rej], ['SH4 母項目已會、差額未教', U.sharing.SH4_diff_pending],
        ['共享配對：已簽核／全部', q.share_signed + ' / ' + q.share_rows], ['未合格歸屬比例', q.rejected_ratio.value === null ? '—' : q.rejected_ratio.value + '%（' + q.rejected_ratio.num + ' / ' + q.rejected_ratio.den + '）'],
        ['補登占全部列', q.backfill_ratio.value === null ? '—' : q.backfill_ratio.value + '%'], ['C1 面向涵蓋', q.c1_unbuilt || '可計算']
      ].map(function (r) { return h('tr', null, h('td', { text: r[0] }), h('td', { text: String(r[1]) })); }), true));
      body.appendChild(h('p', { cls: 'muted', text: U.sharing.note }));
      if (S.me.permission === 'L3') body.appendChild(freezePanel());
    }).catch(function (e) { fail(e, body); });
  }
  /** v1.8.0 W06-B08：正式統計定版（預覽差異 → 輸入授權字句 → 新版本；舊版保留） */
  function freezePanel() {
    var w = h('div', { cls: 'panel' }, h('h3', { text: '正式統計定版（L3）' })), out = h('div');
    var inp = h('input', { type: 'text', 'aria-label': '授權字句', placeholder: '確認後輸入授權字句' });
    w.appendChild(h('button', { cls: 'btn ghost', type: 'button', text: '預覽與上次定版的差異', on: { click: function () {
      api('stats.freezePreview', { from: DV.from, to: DV.to }).then(function (P) {
        clear(out);
        out.appendChild(h('p', { text: '期間 ' + P.period.label + '｜本次規則版本 ' + P.version + (P.prev_freeze ? '｜上次定版 ' + P.prev_freeze + '（' + P.prev_version + '）' : '｜尚未定版') + '｜' + P.rows + ' 列，變動 ' + P.changed + ' 列' }));
        if (P.diff.length) out.appendChild(rtable(['指標', '範圍', '上次', '本次'], P.diff.slice(0, 50).map(function (d) { return h('tr', null, h('td', { text: d.indicator_id }), h('td', { text: d.scope }), h('td', { text: d.old ? d.old.num + ' / ' + d.old.den : '—' }), h('td', { text: d.now.num + ' / ' + d.now.den })); })));
        out.appendChild(h('p', { cls: 'muted', text: '授權字句：' + P.confirm }));
        out.appendChild(inp);
        out.appendChild(h('button', { cls: 'btn', type: 'button', text: '定版', on: { click: function () { api('stats.freeze', { from: DV.from, to: DV.to, confirm: inp.value.trim() }).then(function (r) { toast('已定版 ' + r.rows + ' 列（' + r.freeze_id + '）'); }).catch(function (e) { fail(e, out); }); } } }));
      }).catch(function (e) { fail(e, out); });
    } } }));
    w.appendChild(out);
    return w;
  }
  function unitsView(body) {
    var ids = (S.dashIds || ['M1', 'M4', 'B1', 'H1', 'H2', 'APPT1', 'MSG2', 'C2']);
    if (!DV.uind) DV.uind = 'M1';
    clear(body);
    var sel = h('select', { id: 'uind', on: { change: function (e) { DV.uind = e.target.value; unitsView(body); } } }, ids.map(function (id) { return h('option', { value: id, selected: id === DV.uind, text: (S.indNames || {})[id] || id }); }));
    body.appendChild(h('div', { cls: 'field' }, h('label', { for: 'uind', text: '指標' }), sel));
    var out = h('div', null, h('p', { cls: 'muted', text: '計算中…' })); body.appendChild(out);
    api('dash.units', { indicator: DV.uind, from: DV.from, to: DV.to, practice: DV.practice }).then(function (U) {
      Array.prototype.forEach.call(sel.options, function (o) { if (o.value === U.indicator) o.textContent = U.name; });
      clear(out);
      out.appendChild(h('h2', { text: U.name + '：各單位並列（' + U.period.label + '）' }));
      out.appendChild(h('p', { cls: 'muted', text: '怎麼讀：' + U.read + '｜全部 ' + (U.all && U.all.value !== null ? U.all.value + (U.unit === '率' ? '%' : '') + '（n=' + U.all.den + '）' : '樣本不足') + '｜' + U.note + '｜' + maskNote({ masked_min: U.masked_min }) }));
      if (!U.units.length) { out.appendChild(h('p', { cls: 'muted', text: '尚無紀錄。' })); return; }
      out.appendChild(h('div', { cls: 'smalls' }, U.units.map(function (x) {
        return h('div', { cls: 'sm' }, h('div', { cls: 'nm', text: x.unit }), h('div', { cls: 'v' + (x.masked || x.value === null ? ' na' : '') }, x.masked || x.value === null ? emptyText(x) : x.value + (U.unit === '率' ? '%' : '')), h('div', { cls: 'fr', text: x.num !== null ? x.num + ' / ' + x.den : 'n = ' + x.den }), smallLine(x.series, U.axis, U.name + '，' + x.unit));
      })));
    }).catch(function (e) { fail(e, out); });
  }
  /** 小倍數：統一座標軸，單一色，點上有原生提示 */
  function smallLine(series, axis, label) {
    var W = 200, H = 64, pad = 4, base = H - 6, mn = axis[0], mx = axis[1] || 1;
    var x = function (i) { return pad + i * (W - 2 * pad) / Math.max(1, series.length - 1); }, y = function (v) { return base - (v - mn) / (mx - mn) * (base - pad); };
    var svg = h('svg', { viewBox: '0 0 ' + W + ' ' + H, cls: 'chart', role: 'img', 'aria-label': label + '，逐月走勢，座標 ' + mn + '–' + mx });
    svg.appendChild(h('line', { x1: pad, x2: W - pad, y1: base, y2: base, style: { stroke: 'var(--line-strong)' }, 'stroke-width': 1 }));
    var pts = series.map(function (s, i) { return s.value === null ? null : [x(i), y(s.value), s]; }).filter(Boolean);
    if (!pts.length) return h('p', { cls: 'muted small', text: '走勢：每月人數或同仁數不足，不畫圖' });
    if (pts.length > 1) svg.appendChild(h('polyline', { points: pts.map(function (p) { return p[0] + ',' + p[1]; }).join(' '), fill: 'none', style: { stroke: 'var(--teal)' }, 'stroke-width': 2 }));
    pts.forEach(function (p) { var c = h('circle', { cx: p[0], cy: p[1], r: 4, style: { fill: 'var(--teal)', stroke: 'var(--surface)' }, 'stroke-width': 2 }); c.appendChild(h('title', { text: p[2].month + '：' + p[2].value + '（n=' + p[2].den + '）' })); svg.appendChild(c); });
    return h('div', { cls: 'spark' }, svg, h('div', { cls: 'spark-x' }, h('span', { text: series[0] ? series[0].month : '' }), h('span', { text: series.length ? series[series.length - 1].month : '' })));
  }
  function actionsPanel(D) {
    var box = h('section', { cls: 'actions-panel' }, h('h2', { text: '改善對策' }));
    var list = h('div'); box.appendChild(list);
    var draw = function (A) {
      clear(list);
      if (!A.rows.length) list.appendChild(h('p', { cls: 'muted', text: '還沒有對策。檢討會決定對策後在這裡登記，走勢圖會畫出起始月。' }));
      else list.appendChild(h('ul', { cls: 'list' }, A.rows.map(function (a) {
        return h('li', null, h('div', { cls: 'main' }, h('div', { cls: 't', text: a.name + '｜' + a.text }), h('div', { cls: 'muted', text: (a.problem ? a.problem + '｜' : '') + a.role_name + '負責｜自 ' + a.month + (a.due ? ' 至 ' + a.due : '') + (a.scope !== 'ALL' ? '｜範圍 ' + a.scope : '') })),
          h('span', { cls: 'chip' + (a.status === '進行中' ? ' new' : ''), text: a.status }),
          D.can_action && a.status === '進行中' ? h('button', { cls: 'btn quiet', type: 'button', text: '標為已完成', on: { click: function () { api('action.save', { id: a.id, role: a.role, status: '已完成' }).then(draw).catch(fail); } } }) : null);
      })));
    };
    api('action.list', {}).then(draw).catch(function (e) { fail(e, list); });
    if (D.can_action) {
      var v = { indicator: D.home[0] || 'M1', role: S.me.acting_role, month: D.period.to.slice(0, 7) };
      var ind = h('select', { id: 'acind', on: { change: function (e) { v.indicator = e.target.value; } } }, Object.keys(D.cards).map(function (id) { return h('option', { value: id, selected: id === v.indicator, text: D.cards[id].name }); }));
      var pr = h('input', { type: 'text', id: 'acpb', maxlength: '120' }), tx = h('input', { type: 'text', id: 'actx', maxlength: '120' }), mo = h('input', { type: 'month', id: 'acmo', value: v.month }), du = h('input', { type: 'month', id: 'acdu' });
      var rl = h('select', { id: 'acrl' }, S.info.roles.filter(function (r) { return S.me.permission === 'L3' || S.me.roles.indexOf(r.id) >= 0; }).map(function (r) { return h('option', { value: r.id, selected: r.id === v.role, text: r.name }); }));
      var msg = h('div', { 'aria-live': 'polite' });
      if (DV.prefill) { var pf = DV.prefill; DV.prefill = null; if (D.cards[pf.indicator]) { v.indicator = pf.indicator; Array.prototype.forEach.call(ind.options, function (o) { o.selected = o.value === pf.indicator; }); } pr.value = pf.problem || ''; tx.value = pf.text || ''; if (pf.due) du.value = pf.due; }
      box.appendChild(h('details', { open: !!pr.value, id: 'acform' }, h('summary', { text: '登記新對策' }),
        h('div', { cls: 'field' }, h('label', { for: 'acind', text: '指標' }), ind),
        h('div', { cls: 'field' }, h('label', { for: 'acpb', text: '問題描述（不要寫姓名與病歷號）' }), pr),
        h('div', { cls: 'field' }, h('label', { for: 'actx', text: '對策' }), tx),
        h('div', { cls: 'inline' }, h('div', { cls: 'field' }, h('label', { for: 'acrl', text: '負責職類' }), rl), h('div', { cls: 'field' }, h('label', { for: 'acmo', text: '起始月' }), mo), h('div', { cls: 'field' }, h('label', { for: 'acdu', text: '期限（選填）' }), du)),
        h('button', { cls: 'btn', type: 'button', text: '登記對策', on: { click: function () { api('action.save', { indicator: ind.value, problem: pr.value, text: tx.value, role: rl.value, month: mo.value, due: du.value }).then(function (A) { pr.value = ''; tx.value = ''; toast('已登記對策'); draw(A); var sid = DV.signalFor; DV.signalFor = null; if (sid && A.created) api('signal.handle', { id: sid, action: '已登記對策', actionId: A.created }).then(function () { toast('訊號已標為「已登記對策」'); }).catch(function () { }); }).catch(function (e) { fail(e, msg); }); } } }), msg));
    }
    return box;
  }
  /* ---------- v1.50.0 管理者視角（施工計畫第四版） ---------- */
  /** 收合狀態在重繪後保留（DB-H-02） */
  function keepOpen(det, key) { DV.open = DV.open || {}; if (DV.open[key]) det.open = true; det.addEventListener('toggle', function () { DV.open[key] = det.open; }); return det; }
  function ymAdd(ym, k) { var d = new Date(ym + '-01T00:00:00'); d.setMonth(d.getMonth() + k); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2); }
  function ymNow() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2); }
  function ymSpan() { var f = DV.from || DV.to || ymNow(), t = DV.to || f; return (Number(t.slice(0, 4)) - Number(f.slice(0, 4))) * 12 + Number(t.slice(5, 7)) - Number(f.slice(5, 7)) + 1; }
  function shiftPeriod(k) { var n = ymSpan(), t = DV.to || ymNow(); DV.to = ymAdd(t, k * n); DV.from = ymAdd(DV.to, -(n - 1)); if (DV.to > ymNow()) { DV.to = ymNow(); DV.from = ymAdd(DV.to, -(n - 1)); } route(); }
  /** SI-01／SI-02：期間一列（快選＋上一期／下一期＋目前期間） */
  function periodBar() {
    var cur = (DV.from || DV.to) ? (DV.from || DV.to) + (DV.to && DV.to !== DV.from ? '～' + DV.to : '') : '預設期間';
    var quick = { 本月: 1, 近3月: 3, 近12月: 12 }, pick = DV.from && DV.to ? Object.keys(quick).filter(function (k) { return ymSpan() === quick[k] && DV.to === ymNow(); })[0] : null;
    var bar = h('div', { cls: 'period-bar', role: 'group', 'aria-label': '期間' },
      h('button', { cls: 'btn quiet', type: 'button', 'aria-label': '上一期', text: '‹ 上一期', on: { click: function () { shiftPeriod(-1); } } }),
      h('b', { cls: 'pcur', 'aria-live': 'polite', text: cur }),
      h('button', { cls: 'btn quiet', type: 'button', 'aria-label': '下一期', text: '下一期 ›', disabled: (DV.to || ymNow()) >= ymNow(), on: { click: function () { shiftPeriod(1); } } }),
      seg(Object.keys(quick), pick, function (v) { DV.to = ymNow(); DV.from = ymAdd(DV.to, -(quick[v] - 1)); route(); }, '', '快選期間'),
      h('button', { cls: 'btn quiet', type: 'button', text: document.body.classList.contains('meeting') ? '離開會議模式' : '會議模式', 'aria-pressed': String(document.body.classList.contains('meeting')), on: { click: function () { document.body.classList.toggle('meeting'); route(); } } }));
    if (!S.dashKeys) { S.dashKeys = true; document.addEventListener('keydown', function (e) { if (location.hash.indexOf('#/dash') !== 0 || e.altKey || e.ctrlKey || e.metaKey) return; var t = e.target && e.target.tagName; if (/INPUT|SELECT|TEXTAREA|BUTTON/.test(t || '') || document.querySelector('[role=dialog]')) return; if (e.key === 'ArrowLeft') { e.preventDefault(); shiftPeriod(-1); } else if (e.key === 'ArrowRight' && (DV.to || ymNow()) < ymNow()) { e.preventDefault(); shiftPeriod(1); } }); }
    return bar;
  }
  /** DB-D-01／DB-D-04：訊號（規則、發生什麼、建議行動、負責、期限）；可登記對策或處置 */
  function signalsPanel(list, D, onDone) {
    var canAct = S.me.permission === 'L2' || S.me.permission === 'L3';
    var box = keepOpen(h('details', { cls: 'panel signals' }, h('summary', null, h('h2', { text: '本期訊號與建議行動（' + list.length + '）' }))), 'signals');
    box.appendChild(h('p', { cls: 'hint', text: '由「檢討規則」分頁的固定規則產生（門檻與建議文字可由品管修改）；只指出在哪裡、建議誰處理，不判斷原因。' }));
    box.appendChild(h('ol', { cls: 'sig-list' }, list.map(function (g) {
      var msg = h('div', { 'aria-live': 'polite' }), rs = h('input', { type: 'text', maxlength: '40', 'aria-label': '不處理理由（40 字內）', placeholder: '不處理理由（40 字內）' });
      var acts = [];
      if (canAct && g.indicator) acts.push(h('button', { cls: 'btn quiet', type: 'button', text: '依此登記對策', on: { click: function () { DV.prefill = { indicator: g.indicator, problem: (g.title + '：' + g.text).slice(0, 120), text: (g.action || '').slice(0, 120) }; DV.signalFor = g.id || null; if (DV.view === '總覽' || !D) { DV.view = '群體'; route(); } else { var f = $('acform'); if (f) { route(); } } } } }));
      if (canAct && g.id && g.handled === '未處置') {
        acts.push(h('button', { cls: 'btn quiet', type: 'button', text: '列入議程', on: { click: function () { api('signal.handle', { id: g.id, action: '列入議程' }).then(function () { toast('已列入議程'); if (onDone) onDone(); }).catch(function (e) { fail(e, msg); }); } } }));
        acts.push(h('span', { cls: 'inline' }, rs, h('button', { cls: 'btn quiet', type: 'button', text: '已檢視不處理', on: { click: function () { api('signal.handle', { id: g.id, action: '已檢視不處理', reason: rs.value }).then(function () { toast('已記錄'); if (onDone) onDone(); }).catch(function (e) { fail(e, msg); }); } } })));
      }
      return h('li', { cls: 'sig-' + (g.handled && g.handled !== '未處置' && g.handled !== '未存' ? 'done' : 'open') },
        h('div', { cls: 'rt' }, h('b', { text: g.title }), h('span', { cls: 'chip', text: g.rule + ' ' + (g.rule_name || '') }), g.handled && g.handled !== '未存' ? h('span', { cls: 'chip' + (g.handled === '未處置' ? ' new' : ''), text: g.handled + (g.reason ? '：' + g.reason : '') }) : null),
        h('div', { text: g.text }), h('div', { cls: 'who', text: '建議：' + (g.action || '') + '｜負責：' + (g.who || '') + (g.due ? '｜期限 ' + g.due : (g.due_days ? '｜' + g.due_days + ' 天內' : '')) }), acts.length ? h('div', { cls: 'inline' }, acts) : null, msg);
    })));
    return box;
  }
  /** DB-B-01：設定目標（L3；須寫依據；留空＝取消） */
  function targetForm(c) {
    if (S.me.permission !== 'L3' || !c.id) return null;
    var v = h('input', { type: 'number', step: 'any', id: 'tgv', value: c.target ? c.target.value : '' }), b = h('input', { type: 'text', id: 'tgb', maxlength: '80', placeholder: '例：品管會議 2026-12-15 決議' }), msg = h('div', { 'aria-live': 'polite' });
    var dir = h('select', { id: 'tgd' }, ['高', '低'].map(function (x) { return h('option', { value: x, selected: x === (c.direction === '低' ? '低' : '高'), text: x === '高' ? '越高越好' : '越低越好' }); }));
    return h('details', { cls: 'tgt' }, h('summary', { text: c.target ? '調整目標（目前 ' + c.target.value + '）' : '設定目標' }),
      h('div', { cls: 'inline' }, h('div', { cls: 'field' }, h('label', { for: 'tgv', text: '目標值（留空＝取消）' }), v), h('div', { cls: 'field' }, h('label', { for: 'tgd', text: '方向' }), dir)),
      h('div', { cls: 'field' }, h('label', { for: 'tgb', text: '依據（必填）' }), b),
      h('button', { cls: 'btn quiet', type: 'button', text: '儲存目標', on: { click: function () { api('target.set', { indicator: c.id, value: v.value, direction: dir.value, basis: b.value, scope: DV.view === '疾病' ? DV.disease : 'ALL' }).then(function () { toast('目標已儲存，重新計算後生效'); DV.fresh = true; }).catch(function (e) { fail(e, msg); }); } } }), msg);
  }
  /** DB-F-03：公平性啞鈴圖（全部 vs 各族群；樣本不足不畫點） */
  function dumbbell(eq, cards) {
    eq = (eq || []).filter(function (r) { return r.all !== null; });
    if (!eq.length) return h('p', { cls: 'muted small', text: '公平性圖：全部人數不足，不畫圖。' });
    var W = 520, rowH = 30, L = 150, R = W - 16, H = eq.length * rowH + 24, x = function (v) { return L + v / 100 * (R - L); };
    var svg = h('svg', { viewBox: '0 0 ' + W + ' ' + H, cls: 'chart dumbbell', role: 'img', 'aria-label': '公平性啞鈴圖：' + eq.map(function (r) { return ((cards[r.id] || {}).name || r.id) + ' 全部 ' + r.all + '%'; }).join('，') });
    [0, 50, 100].forEach(function (v) { svg.appendChild(h('line', { x1: x(v), x2: x(v), y1: 4, y2: H - 18, style: { stroke: 'var(--line)' } })); svg.appendChild(h('text', { x: x(v), y: H - 4, 'text-anchor': 'middle', style: { fill: 'var(--ink-3)', fontSize: '11px' }, text: v + '%' })); });
    eq.forEach(function (r, i) {
      var y = 14 + i * rowH, vs = r.rows.filter(function (s) { return !s.masked && s.value !== null; });
      svg.appendChild(h('text', { x: 4, y: y + 4, style: { fill: 'var(--ink-2)', fontSize: '12px' }, text: ((cards[r.id] || {}).name || r.id).slice(0, 11) }));
      vs.forEach(function (s) { svg.appendChild(h('line', { x1: x(r.all), x2: x(s.value), y1: y, y2: y, style: { stroke: 'var(--line-strong)' }, 'stroke-width': 2 })); var c = h('circle', { cx: x(s.value), cy: y, r: 5, style: { fill: 'var(--amber)' } }); c.appendChild(h('title', { text: s.stratum + '：' + s.value + '%（n=' + s.den + '）' })); svg.appendChild(c); });
      var a = h('circle', { cx: x(r.all), cy: y, r: 6, style: { fill: 'var(--teal)' } }); a.appendChild(h('title', { text: '全部：' + r.all + '%（n=' + r.all_den + '）' })); svg.appendChild(a);
    });
    return h('figure', { cls: 'fig' }, svg, h('figcaption', { cls: 'legend' }, h('span', null, h('i', { cls: 'dot teal' }), '全部'), h('span', null, h('i', { cls: 'dot amber' }), '各族群（游標停留看族群名與 n）'), h('span', { text: '樣本不足的族群不畫點' })));
  }
  /** DB-F-02：熱圖表格（依四態著色，格內寫數值，不單靠顏色） */
  function heatTable(cols, rows, firstHead, extra) {
    var t = h('table', { cls: 't heat' }, h('thead', null, h('tr', null, h('th', { text: firstHead }), cols.map(function (c) { return h('th', { cls: 'num', text: c.name }); }), (extra || []).map(function (x) { return h('th', { text: x }); }))));
    t.appendChild(h('tbody', null, rows.map(function (r) {
      return h('tr', null, h('th', { scope: 'row', text: r.name + (r.enrolled !== undefined ? '（' + (r.enrolled_masked ? '<' + S.minN : r.enrolled) + ' 人）' : '') }), r.cells.map(function (c) {
        var tx = c.masked || c.value === null ? (c.short || '樣本不足') : c.value + (c.unit === '率' ? '%' : '') + (c.prev !== null && c.prev !== undefined ? (c.value > c.prev ? ' ↑' : c.value < c.prev ? ' ↓' : ' ＝') : '');
        return h('td', { cls: 'num hs-' + (c.state || 'na'), title: c.state + (c.den ? '｜n=' + c.den : ''), text: tx });
      }), (r.after || []).map(function (x) { return h('td', null, x); }));
    })));
    return h('div', { cls: 'heat-wrap' }, t);
  }
  /** DB-A-01：總覽（一頁看完：本月要處理、趨勢、疾病×指標、職類×指標、對策追蹤、資料可信度） */
  function overviewView(body) {
    api('dashboard.overview', { month: DV.to || '', practice: DV.practice, fresh: DV.fresh || false }).then(function (O) {
      DV.fresh = false; clear(body); S.minN = O.masked_min;
      var L = O.launch || {};
      // GL-04：上線初期空狀態
      body.appendChild(h('p', { cls: 'alert' + (O.practice ? ' practice' : ''), role: 'note', text: (O.practice ? '演練預覽：只含演練病人。' : '') + (L.mode === '正式' ? '正式上線第 ' + L.day + ' 天（' + L.since + ' 起）｜已建檔 ' + L.persons + ' 人｜每格分母達 ' + L.masked_min + ' 才顯示數值；不足時寫「還差幾人」。' + (L.g2_due ? '｜真人可讀性評分（G2）到期 ' + L.g2_due + (L.g2_left < 0 ? '，已逾期 ' + (-L.g2_left) + ' 天' : '，剩 ' + L.g2_left + ' 天') : '') : '目前執行模式：' + (L.mode || '') + '。正式上線後此處顯示上線天數與已收案人數。') }));
      body.appendChild(h('p', { cls: 'muted', text: O.month + '｜資料時間 ' + new Date(O.generated_at).toLocaleString('zh-TW', { hour12: false }).slice(0, -3) + (O.from_cache ? '（最多 1 小時前）' : '') }, h('button', { cls: 'btn quiet', type: 'button', text: '重新計算', style: { marginLeft: '8px' }, on: { click: function () { DV.fresh = true; route(); } } })));
      // 本月要處理（前三則）
      var top = h('section', { cls: 'ov-top', 'aria-label': '本月要處理' }, h('h2', { text: '本月要處理（' + O.top.length + '）' }));
      top.appendChild(O.top.length ? h('ol', null, O.top.map(function (g) { return h('li', null, h('b', { text: g.title }), '：' + g.text, h('div', { cls: 'who', text: '建議：' + g.action + '｜負責：' + g.who + (g.due ? '｜期限 ' + g.due : '') })); })) : h('p', { cls: 'muted', text: '本月沒有符合檢討規則的項目。' }));
      top.appendChild(h('p', { cls: 'trustline' }, h('b', { text: '資料可信度　' }), O.trust.map(function (t) { return h('span', { cls: 'chip' + (t.warn ? ' warn' : ''), text: t.name + ' ' + (t.masked || t.value === null ? '樣本不足' : t.value + '%') }); })));
      body.appendChild(top);
      // SI-05：趨勢小倍數
      body.appendChild(h('h2', { text: '近 12 個月趨勢' }));
      body.appendChild(h('div', { cls: 'ov-tiles' }, O.trend.map(function (c) { return h('div', { cls: 'kpi ov-tile' }, h('div', { cls: 'nm', text: c.name }), h('div', { cls: 'v' + (c.value === null ? ' na' : '') }, c.value === null ? '樣本不足' : String(c.value), c.value !== null && c.unit === '率' ? h('small', { text: '%' }) : null), c.signal ? h('div', { cls: 'sig', text: c.signal.rule + '（' + c.signal.direction + '）' }) : null, spark(c.series, c.target, c.unit, [])); })));
      // 疾病 × 指標（含主指標，KI-02）
      body.appendChild(h('h2', { text: '各疾病 × 核心指標（' + O.month + '；箭頭＝與上月比）' }));
      body.appendChild(heatTable(O.dz_cols, O.dz.map(function (d) { return { name: d.name, enrolled: d.enrolled, enrolled_masked: d.enrolled_masked, cells: d.cells, after: [d.main ? (d.main.nodata ? d.main.name + '：尚未接資料' : d.main.name + '：' + (d.main.masked || d.main.value === null ? '樣本不足' : d.main.value + '%')) + (d.main.layer !== '系統內' ? '（' + d.main.layer + '）' : '') : '主指標未設定'] }; }), '疾病（本月已確認並有接觸）', ['主指標']));
      body.appendChild(h('p', { cls: 'legend' }, ['達標', '未達', '無目標', '樣本不足'].map(function (k) { return h('span', null, h('i', { cls: 'hs hs-' + k }), k); }), h('span', { text: '點疾病名稱進入疾病頁' })));
      Array.prototype.forEach.call(body.querySelectorAll('.heat tbody th'), function (th, i) { var d = O.dz[i]; if (!d) return; th.appendChild(h('button', { cls: 'btn quiet small', type: 'button', text: '看疾病頁', 'aria-label': '看' + d.name + '疾病頁', on: { click: function () { DV.view = '疾病'; DV.disease = d.id; route(); } } })); });
      body.appendChild(h('h2', { text: '各職類 × 核心指標' }));
      body.appendChild(heatTable(O.role_cols, O.roles, '職類'));
      // 訊號全部與處置
      var sl = O.signals.filter(function (g) { return g.id; });
      body.appendChild(signalsPanel(O.signals, null, function () { DV.fresh = true; route(); }));
      if (!sl.length && O.signals.length) body.appendChild(h('p', { cls: 'muted small', text: '本月訊號尚未寫入訊號帳本（每月 1 日後由排程寫入）；寫入後可在此處置。' }));
      // DB-D-03：對策追蹤
      var ac = h('section', { cls: 'panel' }, h('h2', { text: '對策追蹤（進行中 ' + O.actions.length + '）' }));
      ac.appendChild(O.actions.length ? rtable(['指標', '對策', '負責', '起始', '期限', '前 → 後'], O.actions.map(function (a) { return h('tr', { cls: a.overdue ? 'overdue' : '' }, h('td', { text: a.name }), h('td', { text: a.text }), h('td', { text: a.role_name }), h('td', { text: a.month }), h('td', { text: (a.due || '—') + (a.overdue ? '（逾期）' : '') }), h('td', { cls: 'num', text: a.effect.before && a.effect.after ? a.effect.before.value + ' → ' + a.effect.after.value : '資料不足' })); })) : h('p', { cls: 'muted', text: '沒有進行中的對策。' }));
      body.appendChild(ac);
      body.appendChild(extPanel());
      body.appendChild(targetsPanel());
      body.appendChild(h('p', { cls: 'muted small', text: '總覽只呈現群體數字，不排名個人；分母少於 ' + O.masked_min + ' 不顯示數值。' }));
    }).catch(function (e) { DV.fresh = false; fail(e, body); });
  }
  /** DB-C-03：院方填報（外部彙總型成效；L2 以上） */
  function extPanel() {
    var box = keepOpen(h('details', { cls: 'panel' }, h('summary', null, h('h2', { text: '院方填報（品管窗口每月填）' }))), 'ext'), out = h('div', null, h('p', { cls: 'muted', text: '讀取中…' }));
    box.appendChild(out);
    var draw = function (E) {
      clear(out);
      if (!E.defs.length) { out.appendChild(h('p', { cls: 'muted', text: '目前沒有已簽核的院方填報型成效。' })); return; }
      if (E.overdue.length) out.appendChild(h('p', { cls: 'alert mid', text: '待填：' + E.overdue.map(function (x) { return x.name + (x.last ? '（最後 ' + x.last + '）' : '（未填過）'); }).join('、') }));
      var sel = h('select', { id: 'exi' }, E.defs.map(function (d) { return h('option', { value: d.id, text: d.name + '｜' + d.layer }); }));
      var mo = h('input', { type: 'month', id: 'exm', value: ymAdd(ymNow(), -1) }), nu = h('input', { type: 'number', min: '0', step: '1', id: 'exn' }), de = h('input', { type: 'number', min: '1', step: '1', id: 'exd' }), no = h('input', { type: 'text', id: 'exo', maxlength: '80' }), msg = h('div', { 'aria-live': 'polite' });
      var def = h('p', { cls: 'muted small' }); var showDef2 = function () { var d = E.defs.filter(function (x) { return x.id === sel.value; })[0] || {}; def.textContent = '分子：' + (d.num || '') + '｜分母：' + (d.den || ''); }; sel.addEventListener('change', showDef2); showDef2();
      out.appendChild(h('div', { cls: 'field' }, h('label', { for: 'exi', text: '成效' }), sel)); out.appendChild(def);
      out.appendChild(h('div', { cls: 'inline' }, h('div', { cls: 'field' }, h('label', { for: 'exm', text: '月份' }), mo), h('div', { cls: 'field' }, h('label', { for: 'exn', text: '分子' }), nu), h('div', { cls: 'field' }, h('label', { for: 'exd', text: '分母' }), de)));
      out.appendChild(h('div', { cls: 'field' }, h('label', { for: 'exo', text: '資料來源說明（不要寫姓名與病歷號）' }), no));
      out.appendChild(h('button', { cls: 'btn', type: 'button', text: '送出填報', on: { click: function () { api('ext.save', { indicator: sel.value, month: mo.value, num: nu.value, den: de.value, note: no.value }).then(function (E2) { toast('已填報'); draw(E2); }).catch(function (e) { fail(e, msg); }); } } }), msg);
    };
    box.addEventListener('toggle', function () { if (box.open && !box.dataset.loaded) { box.dataset.loaded = '1'; api('ext.list', {}).then(draw).catch(function (e) { fail(e, out); }); } });
    if (box.open) { box.dataset.loaded = '1'; api('ext.list', {}).then(draw).catch(function (e) { fail(e, out); }); }
    return box;
  }
  function targetsPanel() {
    var box = keepOpen(h('details', { cls: 'panel' }, h('summary', null, h('h2', { text: '已設定的目標' }))), 'targets'), out = h('div');
    box.appendChild(out);
    box.addEventListener('toggle', function () { if (!box.open || box.dataset.loaded) return; box.dataset.loaded = '1'; api('target.list', {}).then(function (T) { clear(out); out.appendChild(T.rows.length ? rtable(['指標', '範圍', '目標', '方向', '生效月', '核定與依據'], T.rows.map(function (r) { return h('tr', null, h('td', { text: r.name }), h('td', { text: r.scope }), h('td', { cls: 'num', text: r.value }), h('td', { text: r.direction }), h('td', { text: r.month }), h('td', { text: r.by })); })) : h('p', { cls: 'muted', text: '尚未設定目標（上線前 3 個月建議先建立基線）。L3 可在各指標「定義與逐月數字」設定。' })); }).catch(function (e) { fail(e, out); }); });
    return box;
  }
  /** DB-C-06：用藥安全 */
  function medSafetyView(body) {
    api('dash.medsafety', { from: DV.from, to: DV.to, practice: DV.practice }).then(function (M) {
      clear(body); S.minN = M.masked_min;
      if (M.practice) body.appendChild(h('p', { cls: 'alert practice', role: 'note', text: '演練預覽：只含演練病人。' }));
      body.appendChild(h('p', { cls: 'muted', text: '期間 ' + M.period.label + '｜分母少於 ' + M.masked_min + ' 不顯示｜「疑似藥物不良反應」件數不取代院內 ADR 通報' }));
      body.appendChild(h('div', { cls: 'kpis' }, M.cards.map(function (c) { var short = c.masked ? Math.max(0, M.masked_min - (c.den || 0)) : 0; return h('div', { cls: 'kpi' }, h('div', { cls: 'nm', text: c.name }), h('div', { cls: 'v' + (c.masked || c.value === null ? ' na' : '') }, c.masked || c.value === null ? (c.den ? '樣本不足' : '尚無紀錄') : String(c.value), !(c.masked || c.value === null) && c.unit === '率' ? h('small', { text: '%' }) : null), h('div', { cls: 'fr', text: c.num !== null && !c.masked ? c.num + ' / ' + c.den : 'n = ' + (c.den || 0) + (short ? '｜還差 ' + short : '') })); })));
      body.appendChild(h('h2', { text: '各藥物類別：使用者、已教到「知道」、未談' }));
      body.appendChild(M.classes.length ? stackTable(rtable(['藥物類別', '高風險', '使用者', '已教到', '未談', '涵蓋率'], M.classes.map(function (r) { return h('tr', { cls: r.high_risk ? 'hr' : '' }, h('td', { text: r.name }), h('td', { text: r.high_risk ? '是' : '' }), h('td', { cls: 'num', text: r.masked ? '樣本不足' : String(r.users) }), h('td', { cls: 'num', text: r.masked ? '—' : String(r.known) }), h('td', { cls: 'num', text: r.masked ? '—' : String(r.untalked) }), h('td', { cls: 'num', text: r.rate === null ? '—' : r.rate + '%' })); }))) : h('p', { cls: 'muted', text: '期間內沒有用藥紀錄。' }));
      body.appendChild(h('h2', { text: '用藥相關問題：PCNE 問題 × 原因（件數）' }));
      if (M.pcne.masked) body.appendChild(h('p', { cls: 'muted', text: '件數 ' + M.pcne.n + '，少於顯示門檻。' }));
      else if (!M.pcne.cells.length) body.appendChild(h('p', { cls: 'muted', text: '期間內沒有標 PCNE 的問題。' }));
      else { var cs = M.pcne.c.filter(function (c) { return M.pcne.cells.some(function (x) { return x.c === c; }); }), ps = M.pcne.p.filter(function (p) { return M.pcne.cells.some(function (x) { return x.p === p; }); }); body.appendChild(h('div', { cls: 'heat-wrap' }, rtable(['問題 \\ 原因'].concat(cs), ps.map(function (p) { return h('tr', null, h('td', { text: p }), cs.map(function (c) { var n = (M.pcne.cells.filter(function (x) { return x.p === p && x.c === c; })[0] || {}).n || 0; return h('td', { cls: 'num' + (n ? ' hs-未達' : ''), text: String(n) }); })); })))); }
    }).catch(function (e) { fail(e, body); });
  }
  /** DB-E-02／E-03：季品質檢討 */
  function quarterPage(app) {
    var cur = DV.quarter || '';
    app.appendChild(h('div', { cls: 'noprint' }, h('h1', { text: '季品質檢討' }), h('p', { cls: 'lede', text: '三個月逐月、與上季比較、達標月數、對策成效與訊號處置。A4 黑白可讀；簽核欄由人填寫。' })));
    var qs = []; var d = new Date(); for (var i = 0; i < 8; i++) { var y = d.getFullYear(), q = Math.floor(d.getMonth() / 3) + 1; qs.push(y + 'Q' + q); d.setMonth(d.getMonth() - 3); }
    var sel = h('select', { id: 'qsel' }, [h('option', { value: '', text: '上一個完整季（預設）' })].concat(qs.map(function (q) { return h('option', { value: q, selected: q === cur, text: q }); })));
    app.appendChild(h('div', { cls: 'inline noprint' }, h('div', { cls: 'field' }, h('label', { for: 'qsel', text: '季別' }), sel), h('button', { cls: 'btn quiet', type: 'button', text: '產生', on: { click: function () { DV.quarter = sel.value; route(); } } })));
    var out = h('div', { cls: 'report' }, h('p', { cls: 'muted', text: '計算中…' })); app.appendChild(out);
    api('dash.quarter', { quarter: cur, practice: DV.practice }).then(function (Q) {
      clear(out);
      out.appendChild(h('h1', { text: (S.info.hospital || '') + ' 跨職類共照 季品質檢討 ' + Q.quarter + (Q.dash.practice ? '（演練資料）' : '') }));
      out.appendChild(signBlock());
      out.appendChild(h('h2', { text: '一、核心指標（' + Q.months.join('、') + '）' }));
      out.appendChild(rtable(['指標', Q.months[0], Q.months[1], Q.months[2], '本季', '上季 ' + Q.prev_quarter, '目標', '達標月數', '狀態'], Q.rows.map(function (r) { var u = r.unit === '率' ? '%' : ''; var f = function (v) { return v === null || v === undefined ? '—' : v + u; }; return h('tr', null, h('td', { text: r.name }), r.months.map(function (v) { return h('td', { cls: 'num', text: f(v) }); }), h('td', { cls: 'num', text: r.masked || r.value === null ? '樣本不足' : f(r.value) + '（' + r.num + '/' + r.den + '）' }), h('td', { cls: 'num', text: f(r.prev) }), h('td', { cls: 'num', text: r.target === null ? '—' : String(r.target) }), h('td', { cls: 'num', text: r.met_months === null ? '—' : r.met_months + ' / 3' }), h('td', { text: r.state || '' })); })));
      out.appendChild(h('h2', { text: '二、訊號處置' }));
      out.appendChild(h('p', { text: '本季訊號 ' + Q.signals.total + ' 則；未處置 ' + Q.signals.open + '；' + Q.signals.by.map(function (b) { return b.action + ' ' + b.n; }).join('、') }));
      out.appendChild(h('h2', { text: '三、對策與成效（前 3 月平均 → 起始後平均）' }));
      out.appendChild(Q.actions.length ? rtable(['指標', '對策', '負責', '起始', '狀態', '前 → 後'], Q.actions.map(function (a) { return h('tr', null, h('td', { text: a.name }), h('td', { text: a.text }), h('td', { text: a.role_name }), h('td', { text: a.month }), h('td', { text: a.status }), h('td', { cls: 'num', text: a.effect.before && a.effect.after ? a.effect.before.value + ' → ' + a.effect.after.value : '資料不足' })); })) : h('p', { text: '（無）' }));
      out.appendChild(h('h2', { text: '四、各疾病（季末月）' }));
      out.appendChild(heatTable(Q.dz_cols || [], Q.diseases, '疾病'));
      out.appendChild(h('h2', { text: '五、指標與評鑑條文對照（待評鑑窗口核對）' }));
      out.appendChild(rtable(['指標', '條文'], Q.accred.rows.map(function (r) { return h('tr', null, h('td', { text: r.name }), h('td', { text: r.ref })); }), true));
      out.appendChild(h('p', { cls: 'small', text: Q.accred.note + '。' + Q.note }));
      setBar([h('button', { cls: 'btn', type: 'button', text: '列印或存 PDF', on: { click: function () { window.print(); } } })]);
    }).catch(function (e) { fail(e, out); });
  }
  /** DB-E-03：簽核欄（空白，由人填） */
  function signBlock() { return h('table', { cls: 't sign keep' }, h('tbody', null, ['製表（系統產生）', '審閱人', '核定人', '日期', '會議決議摘要'].map(function (k, i) { return h('tr', null, h('th', { text: k }), h('td', { text: i ? '' : '系統依帳本計算，未經人工修改' })); }))); }
  function reportPage(app) {
    var m = DV.rmonth || '';
    app.appendChild(h('div', { cls: 'noprint' }, h('h1', { text: '檢討會月報' }), h('p', { cls: 'lede', text: 'A4 黑白可讀。用瀏覽器列印或另存 PDF；也可複製純文字貼到會議紀錄。' })));
    var mi = h('input', { type: 'month', id: 'rmo', value: m });
    app.appendChild(h('div', { cls: 'inline noprint' }, h('div', { cls: 'field' }, h('label', { for: 'rmo', text: '月份' }), mi), h('button', { cls: 'btn quiet', type: 'button', text: '產生', on: { click: function () { DV.rmonth = mi.value; route(); } } })));
    var out = h('div', { cls: 'report' }, h('p', { cls: 'muted', text: '計算中…' })); app.appendChild(out);
    api('dash.report', { month: m, practice: DV.practice }).then(function (R) {
      mi.value = R.month; clear(out);
      var D = R.dash, L = D.layer1;
      out.appendChild(h('h1', { text: (S.info.hospital || '') + ' 跨職類共照 檢討會月報 ' + R.month + (D.practice ? '（演練資料）' : '') }));
      out.appendChild(h('h2', { text: '一、結論' }));
      out.appendChild(h('ul', null, h('li', { text: '做得好的：' + L.good }), h('li', { text: '要注意的：' + L.watch }), h('li', { text: '資料可信度：' + L.trust })));
      out.appendChild(h('h2', { text: '二、建議檢討' }));
      out.appendChild(L.reviews.length ? h('ol', null, L.reviews.map(function (r) { return h('li', { text: r.title + '：' + r.text + '；建議找' + r.who + '討論' + (r.topic ? '（' + r.topic + '）' : '') }); })) : h('p', { text: L.none }));
      out.appendChild(h('h2', { text: '三、主指標與資料可信度' }));
      out.appendChild(rtable(['指標', '本月', '分子／分母', '較上期', '目標', '可信度', '定義版'], R.rows.map(function (r) { return h('tr', null, h('td', { text: r.name }), h('td', { cls: 'num', text: valText(r) }), h('td', { cls: 'num', text: fracText(r) }), h('td', { cls: 'num', text: r.snapshot ? '—（現況值）' : r.delta === null || r.delta === undefined ? '—' : (r.delta > 0 ? '+' : '') + r.delta }), h('td', { cls: 'num', text: r.target === null || r.target === undefined ? '—' : r.target }), h('td', { text: r.trust || '' }), h('td', { text: r.version || '' })); })));
      // VR11-15：平衡指標入月報（避免只看主指標而忽略病人負荷等副作用）
      var bal = (D.balance || []).map(function (id) { return D.cards[id]; }).filter(Boolean);
      if (bal.length) {
        out.appendChild(h('h3', { text: '平衡指標（監看副作用，不設目標）' }));
        out.appendChild(rtable(['指標', '本月', '分子／分母', '較上期'], bal.map(function (c) { return h('tr', null, h('td', { text: c.name }), h('td', { cls: 'num', text: valText(c) }), h('td', { cls: 'num', text: fracText(c) }), h('td', { cls: 'num', text: c.delta === null || c.delta === undefined ? '—' : (c.delta > 0 ? '+' : '') + c.delta })); }), true));
      }
      out.appendChild(h('h2', { text: '四、照護鏈' }));
      out.appendChild(h('p', { text: (D.funnel || []).map(function (f) { return f.stage + ' ' + f.n; }).join(' → ') + (D.funnel && D.funnel[0] && D.funnel[0].excluded_new ? '。另有 ' + D.funnel[0].excluded_new + ' 位收案未滿 ' + D.funnel[0].min_days + ' 天，未列入' : '') }));
      out.appendChild(h('h2', { text: '五、公平性' }));
      out.appendChild(h('ul', null, D.equity.map(function (e) { return h('li', { text: ((D.cards[e.id] || {}).name || e.id) + '：全部' + (e.all === null ? (e.all_den ? '樣本不足（' + e.all_den + '）' : '尚無紀錄') : ' ' + e.all + '%') + '；' + e.rows.map(function (x) { return x.stratum + '：' + valText(Object.assign({ unit: '率' }, x)); }).join('、') }); })));
      // v1.50.0 DB-E-01：趨勢圖、上月決議追蹤、本月訊號與建議行動
      if ((R.trend || []).length) { out.appendChild(h('h3', { text: '主指標近 12 個月' })); out.appendChild(h('div', { cls: 'ov-tiles rep' }, R.trend.map(function (c) { return h('div', { cls: 'kpi ov-tile' }, h('div', { cls: 'nm', text: c.name }), spark(c.series, c.target, c.unit, [])); }))); }
      out.appendChild(h('h2', { text: '六之一、上月（' + R.prev_month + '）決議追蹤' }));
      out.appendChild((R.prev_signals || []).length ? rtable(['訊號', '處置', '對策（狀態）'], R.prev_signals.map(function (g) { return h('tr', null, h('td', { text: g.title + '：' + g.text }), h('td', { text: g.handled + (g.reason ? '：' + g.reason : '') }), h('td', { text: g.action || '—' })); })) : h('p', { text: '（上月沒有寫入訊號帳本的訊號）' }));
      out.appendChild(h('h2', { text: '六之二、本月訊號與建議行動' }));
      out.appendChild((R.signals || []).length ? h('ol', null, R.signals.map(function (g) { return h('li', { text: g.title + '：' + g.text + '｜建議：' + g.action + '｜負責：' + g.who }); })) : h('p', { text: '（無）' }));
      out.appendChild(h('h2', { text: '六、進行中對策' }));
      out.appendChild(R.actions.length ? h('ul', null, R.actions.map(function (a) { return h('li', { text: a.name + '｜' + a.text + '｜' + a.role_name + '｜自 ' + a.month + (a.effect.before && a.effect.after ? '｜前 ' + a.effect.before.value + ' → 後 ' + a.effect.after.value : '｜前後資料不足') }); })) : h('p', { text: '（無）' }));
      if (R.pq) {
        out.appendChild(h('h2', { text: '七、病人最常問、我們答不出來的主題' }));
        out.appendChild(R.pq.gaps.length ? h('ol', null, R.pq.gaps.map(function (g) { return h('li', { text: g.label + '：' + g.n + ' 次' }); })) : h('p', { text: '（本月沒有答不出來的提問）' }));
        out.appendChild(h('p', { text: '搜尋找不到的字詞：' + (R.pq.words.length ? R.pq.words.map(function (w) { return w.word + '（' + w.n + '）'; }).join('、') : '（無）') }));
        if (R.pq.flow.length) out.appendChild(rtable(['提問職類', '主責職類', '件數'], R.pq.flow.map(function (f) { return h('tr', null, h('td', { text: f.from }), h('td', { text: f.to }), h('td', { cls: 'num', text: f.n === null ? '少於 ' + R.pq.masked_min : String(f.n) })); }), true));
      }
      if (R.accred) { out.appendChild(h('h2', { text: '八、指標與評鑑條文對照（待評鑑窗口核對）' })); out.appendChild(rtable(['指標', '條文'], R.accred.rows.map(function (r) { return h('tr', null, h('td', { text: r.name }), h('td', { text: r.ref })); }), true)); }
      out.appendChild(signBlock());
      out.appendChild(h('p', { cls: 'small', text: '限制：數字由系統帳本計算，只含使用本系統的照護紀錄；' + maskNote(D) + '；對策前後比較未控制其他因素，不能推論因果。' }));
      setBar([h('button', { cls: 'btn ghost', type: 'button', text: '複製純文字', on: { click: function () { navigator.clipboard.writeText(R.text).then(function () { toast('已複製純文字摘要'); }).catch(function () { toast('無法複製，請手動選取'); }); } } }), h('button', { cls: 'btn', type: 'button', text: '列印或存 PDF', on: { click: function () { window.print(); } } })]);
    }).catch(function (e) { fail(e, out); });
  }
  function kpiTile(c) {
    var tile = h('div', { cls: 'kpi' + (c.state ? ' st-' + c.state : '') });
    tile.appendChild(h('div', { cls: 'nm', text: c.name }, c.state ? h('span', { cls: 'st-badge', text: c.state + (c.below_months > 1 ? '（連續 ' + c.below_months + ' 月）' : '') }) : null, c.layer && c.layer !== '系統內' ? h('span', { cls: 'chip', text: c.layer }) : null));
    if (c.nodata) { tile.appendChild(h('div', { cls: 'v na', text: '尚未接資料' })); tile.appendChild(h('p', { cls: 'muted small', text: c.layer === '院方填報' ? '由品管窗口每月在「總覽 → 院方填報」填分子、分母。' : '需院內檢驗或處方資料介接；未接前不顯示數字。' })); return tile; }
    var na = c.masked || c.value === null || c.value === undefined;
    tile.appendChild(h('div', { cls: 'v' + (na ? ' na' : '') }, fmt(c), !na ? h('small', { text: unitOf(c) }) : null));
    var short = c.masked && S.minN ? Math.max(0, S.minN - (c.den || 0)) : 0;
    tile.appendChild(h('div', { cls: 'fr', text: c.masked ? 'n = ' + c.den + (short ? '｜還差 ' + short + ' ' + (/接觸/.test(c.denDef || '') ? '次' : '人') + '可顯示' : '') : (c.num !== null && c.den !== null ? c.num + ' / ' + c.den : (c.den !== null ? 'n = ' + c.den + (c.p90 ? '｜P90 ' + c.p90 : '') : '')) + (c.pending ? '｜觀察期未屆滿 ' + c.pending : '') + (c.target ? '｜目標 ' + c.target.value : '') + (c.unbuilt ? c.unbuilt : '') }));
    var x = c.extra || {};
    if (x.improved !== undefined && !c.masked) tile.appendChild(h('div', { cls: 'fr', text: '改善 ' + x.improved + '｜持平 ' + x.same + '｜惡化 ' + x.worse + '｜未配對 ' + x.unpaired }));
    if (x.baseline_best !== undefined && !c.masked && x.baseline_best) tile.appendChild(h('div', { cls: 'fr', text: '基線已最佳（不入分母）' + x.baseline_best + (x.baseline_best_worse ? '，其中變差 ' + x.baseline_best_worse : '') }));
    if (x.taught !== undefined && !c.masked) tile.appendChild(h('div', { cls: 'fr', text: x.taught_masked ? '受教者掌握：樣本不足（' + x.taught + '）' : '受教者掌握 ' + x.taught_met + ' / ' + x.taught + '｜未教 ' + x.not_taught }));
    if (x.missing && x.missing.den) tile.appendChild(h('div', { cls: 'fr', text: x.missing.masked ? '應量未量：樣本不足（' + x.missing.den + '）' : '應量未量 ' + x.missing.num + ' / ' + x.missing.den }));
    if (x.source) tile.appendChild(h('div', { cls: 'fr', text: x.source }));
    var cmp = [];
    if (c.delta !== null && c.delta !== undefined) cmp.push((c.delta > 0 ? '↑ 比上期高 ' : c.delta < 0 ? '↓ 比上期低 ' : '＝ 與上期相同') + (c.delta ? Math.abs(c.delta) : '') + (c.better === true ? '（變好）' : c.better === false ? '（變差）' : ''));
    else if (!na && !c.snapshot) cmp.push('上期樣本不足，無法比較');
    if (c.gap !== null && c.gap !== undefined) cmp.push(c.below ? '未達目標（差 ' + Math.abs(c.gap) + '）' : '已達目標');
    if (cmp.length) tile.appendChild(h('div', { cls: 'cmp', text: cmp.join('｜') }));
    if (c.trust && (c.den || c.unit === '數')) tile.appendChild(h('div', { cls: 'trust t-' + c.trust, text: '資料可信度：' + c.trust }));
    if (c.signal) tile.appendChild(h('div', { cls: 'sig', text: c.signal.rule + '（' + c.signal.direction + '）' }));
    tile.appendChild(c.snapshot ? h('p', { cls: 'muted small', text: '現況值（以今天計），不畫逐月推移、不與上期比較' }) : spark(c.series, c.target, c.unit, c.actions));
    if ((c.actions || []).length) tile.appendChild(h('div', { cls: 'acts', text: c.actions.map(function (x) { return '對策自 ' + x.month + '：' + x.text + '（' + x.status + '）'; }).join('；') }));
    if (c.read) tile.appendChild(h('p', { cls: 'read', text: '怎麼讀：' + c.read }));
    if (c.accred) tile.appendChild(h('p', { cls: 'muted small', text: '對應評鑑條文（待評鑑窗口核對）：' + c.accred }));
    tile.appendChild(h('button', { cls: 'def', type: 'button', text: '定義與逐月數字', on: { click: function () { showDef(c); } } }));
    return tile;
  }
  function showDef(c) {
    var dlg = h('div', { role: 'dialog', 'aria-modal': 'true', 'aria-label': c.name + ' 定義', cls: 'panel', style: { position: 'fixed', inset: '10% 5% auto 5%', zIndex: '60', maxHeight: '75vh', overflow: 'auto', boxShadow: '0 10px 40px rgba(24,38,46,.25)' } },
      h('h3', { text: c.name + '（定義第 ' + c.version + ' 版）' }), h('p', { text: '分子：' + c.numDef }), h('p', { text: '分母：' + c.denDef }),
      h('table', { cls: 't' }, h('tr', null, h('th', { text: '月份' }), h('th', { cls: 'num', text: '分子' }), h('th', { cls: 'num', text: '分母' }), h('th', { cls: 'num', text: '值' })), c.series.map(function (s) { return h('tr', null, h('td', { text: s.month }), h('td', { cls: 'num', text: s.num === null ? '—' : s.num }), h('td', { cls: 'num', text: s.den === null ? '—' : s.den }), h('td', { cls: 'num', text: s.value === null ? '—' : s.value })); })),
      targetForm(c),
      h('button', { cls: 'btn', type: 'button', text: '關閉', on: { click: function () { dlg.remove(); } } }));
    var opener = document.activeElement;
    var close = function () { dlg.remove(); document.removeEventListener('keydown', onKey); if (opener && opener.focus) opener.focus(); };
    var onKey = function (e) { if (e.key === 'Escape') close(); if (e.key === 'Tab') { var f = dlg.querySelectorAll('button, a[href], [tabindex]'); if (f.length) { var a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } } } };
    dlg.querySelector('button.btn:last-child').onclick = close; document.addEventListener('keydown', onKey);
    document.body.appendChild(dlg); dlg.querySelector('button.btn:last-child').focus();
  }
  /** 推移圖：率值軸固定 0–100（不放大小幅變動）；中位數中心線；首末月標籤與圖例（V09） */
  function spark(series, target, unit, actions) {
    var W = 200, H = 58, pad = 4, base = H - 14;
    var vals = series.map(function (s) { return s.value; }).filter(function (v) { return v !== null; });
    var wrap = h('div', { cls: 'spark' });
    var svg = h('svg', { viewBox: '0 0 ' + W + ' ' + H, cls: 'chart', role: 'img', 'aria-label': '逐月推移圖，' + vals.length + ' 個月有資料' });
    wrap.appendChild(svg);
    var hasDen = series.filter(function (s) { return s.den; }).length;
    // 空狀態一致：逐月分母是當月人數，與期間不重複人數不同，故寫明「每月都少於門檻」
    if (vals.length < 2) { wrap.removeChild(svg); wrap.appendChild(h('p', { cls: 'muted small', text: vals.length ? '趨勢：只有 1 個月人數足夠，暫不畫線' : (hasDen ? '趨勢：' + hasDen + ' 個月有紀錄，但每月人數都少於顯示門檻' : '趨勢：尚無紀錄') })); return wrap; }
    var rate = unit === '率', all = vals.concat(target ? [target.value] : []);
    var mn = rate ? 0 : Math.min(0, Math.min.apply(null, all)), mx = rate ? 100 : Math.max.apply(null, all);
    if (mx === mn) mx = mn + 1;
    var x = function (i) { return pad + i * (W - 2 * pad) / Math.max(1, series.length - 1); }, y = function (v) { return base - (v - mn) / (mx - mn) * (base - pad); };
    var sorted = vals.slice().sort(function (a, b) { return a - b; }), mid = Math.floor(sorted.length / 2);
    var med = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
    svg.appendChild(h('line', { x1: pad, x2: W - pad, y1: base, y2: base, style: { stroke: 'var(--line-strong)' }, 'stroke-width': 1 }));
    svg.appendChild(h('line', { x1: pad, x2: W - pad, y1: y(med), y2: y(med), style: { stroke: 'var(--ink-3)' }, 'stroke-dasharray': '3 3', 'stroke-width': 1 }));
    if (target) svg.appendChild(h('line', { x1: pad, x2: W - pad, y1: y(target.value), y2: y(target.value), style: { stroke: 'var(--amber)' }, 'stroke-width': 1 }));
    var pts = series.map(function (s, i) { return s.value === null ? null : x(i) + ',' + y(s.value); }).filter(Boolean).join(' ');
    svg.appendChild(h('polyline', { points: pts, fill: 'none', style: { stroke: 'var(--teal)' }, 'stroke-width': 2, 'stroke-linejoin': 'round' }));
    var marks = (actions || []).map(function (a) { var i = series.map(function (s) { return s.month; }).indexOf(a.month); return i >= 0 ? { i: i, a: a } : null; }).filter(Boolean);
    marks.forEach(function (m) { svg.appendChild(h('line', { x1: x(m.i), x2: x(m.i), y1: pad, y2: base, style: { stroke: 'var(--ink-2)' }, 'stroke-width': 1.5 })); });
    var lastI = series.map(function (s) { return s.value; }).lastIndexOf(vals[vals.length - 1]);
    svg.appendChild(h('circle', { cx: x(lastI), cy: y(vals[vals.length - 1]), r: 3, style: { fill: 'var(--teal)' } }));
    // 月份改以 HTML 顯示（SVG 縮放後字太小）；v1.50.0 DB-F-01：末月值直接標示
    wrap.appendChild(h('div', { cls: 'spark-x' }, h('span', { text: String(series[0].month || '') }), h('span', { cls: 'last', text: '最後 ' + vals[vals.length - 1] + (rate ? '%' : '') }), h('span', { text: String(series[series.length - 1].month || '') })));
    wrap.appendChild(h('div', { cls: 'legend' }, h('span', { text: '軸 ' + mn + '–' + mx + (rate ? '%' : '') }), h('span', { text: '虛線＝中位數 ' + Math.round(med * 10) / 10 }), target ? h('span', { text: '褐線＝目標' }) : null, marks.length ? h('span', { text: '直線＝對策起始（' + marks.map(function (m) { return m.a.month; }).join('、') + '）' }) : null));
    return wrap;
  }
  /** 橫條（HTML，字級隨版面，手機可讀；V11）：每列標名稱與人數 */
  function funnelChart(f) {
    var max = Math.max.apply(null, f.map(function (x) { return x.n; }).concat([1]));
    return h('div', { cls: 'hbars', role: 'list', 'aria-label': f.map(function (x) { return x.stage + ' ' + x.n + ' 人'; }).join('，') }, f.map(function (s, i) {
      var prev = i ? f[i - 1].n : null, drop = prev ? prev - s.n : 0;
      return h('div', { cls: 'hbar', role: 'listitem' }, h('span', { cls: 'hb-l', text: s.stage }),
        h('span', { cls: 'hb-t' }, s.n ? h('span', { cls: 'hb-f' + (i === 0 ? ' first' : ''), style: { width: Math.max(1, Math.round(s.n / max * 100)) + '%' } }) : null),
        h('span', { cls: 'hb-v', text: s.n + ' 人' + (prev && drop > 0 ? '（少 ' + drop + '）' : '') }));
    }));
  }
  /** 掌握層級堆疊（HTML）：每段印人數，不單靠顏色；小樣本列遮蔽（V08、V13） */
  function mainChart(m) {
    if (m.kind === '階梯' || m.kind === '照顧者掌握' || m.kind === '求助掌握' || m.kind === '項目掌握') {
      if (!m.rows.length) return h('p', { cls: 'muted', text: '尚無紀錄' });
      var rows = m.rows.map(function (r) {
        var tot = (r.counts || []).reduce(function (a, c) { return a + c; }, 0);
        if (r.masked || !tot) return h('div', { cls: 'hbar' }, h('span', { cls: 'hb-l', text: r.label + '（' + (r.n || 0) + ' 人）' }), h('span', { cls: 'hb-t na', text: r.masked ? '樣本不足' : '尚無紀錄' }));
        return h('div', { cls: 'hbar' }, h('span', { cls: 'hb-l', text: r.label + '（' + tot + ' 人）' }),
          h('span', { cls: 'hb-t stack' }, r.counts.map(function (c, j) { return c ? h('span', { cls: 'lv lv' + j, style: { width: (c / tot * 100) + '%' }, title: m.levels[j] + ' ' + c + ' 人', text: (c / tot >= 0.12 ? m.levels[j].slice(0, 2) + ' ' : '') + c }) : null; })));
      });
      var lg = h('div', { cls: 'legend' }, m.levels.map(function (l, j) { return h('span', null, h('i', { cls: 'lv lv' + j }), l); }), h('span', { text: '段內數字＝人數' }));
      return h('div', null, h('div', { cls: 'hbars' }, rows), lg);
    }
    if (m.kind === '停復藥漏斗') return funnelChart(m.stages.map(function (s) { return { stage: s.stage, n: s.n }; }));
    if (m.kind === '職類參與' && m.masked) return h('p', { cls: 'muted', text: '樣本不足（' + ((m.rows || [])[0] || {}).n + ' 人）。' });
    if (m.kind === '職類參與' || m.kind === '裝置步驟') return funnelChart((m.rows || []).map(function (r) { return { stage: r.label, n: r.n }; }));
    if (m.kind === '面向涵蓋' && !(m.rows || []).length) return h('p', { cls: 'muted', text: '尚無紀錄' });
    if (m.kind === '面向涵蓋') return h('table', { cls: 't' }, h('tr', null, h('th', { text: '主題' }), h('th', { cls: 'num', text: '已涵蓋' }), h('th', { cls: 'num', text: '應涵蓋' })), m.rows.map(function (r) { return h('tr', null, h('td', { text: r.label }), h('td', { cls: 'num', text: r.cov }), h('td', { cls: 'num', text: r.slots })); }));
    if (m.kind === '要素前後配對') {
      if (m.masked) return h('p', { cls: 'muted', text: '樣本不足（' + m.n + '）。' });
      var W2 = 720, H2 = m.pairs.length * 18 + 30, all = m.pairs.reduce(function (a, p) { return a.concat([p.first, p.last]); }, []), mx2 = Math.max.apply(null, all.concat([1]));
      var s2 = h('svg', { viewBox: '0 0 ' + W2 + ' ' + H2, cls: 'chart', role: 'img', 'aria-label': m.title });
      m.pairs.forEach(function (p, i) { var y0 = i * 18 + 10, xs = function (v) { return 40 + v / mx2 * (W2 - 80); }; s2.appendChild(h('line', { x1: xs(p.first), x2: xs(p.last), y1: y0, y2: y0, stroke: '#9DC6BF', 'stroke-width': 2 })); s2.appendChild(h('circle', { cx: xs(p.first), cy: y0, r: 4, fill: '#D3DAD7' })); s2.appendChild(h('circle', { cx: xs(p.last), cy: y0, r: 4, fill: '#0D6B66' })); });
      return h('div', null, s2, h('div', { cls: 'legend' }, h('span', { text: '灰點：首次；深綠：最近一次' })));
    }
    return h('p', { cls: 'muted', text: '尚無紀錄。' });
  }
  function mine(app) {
    app.appendChild(h('h1', { text: '我的數字' }));
    app.appendChild(h('p', { cls: 'lede', text: '只有您看得到。旁邊是同職類的群體值；分母少於門檻不顯示，也不和個人比較。' }));
    api('myStats', {}).then(function (d) {
      app.appendChild(h('table', { cls: 't' }, h('tr', null, h('th', { text: '指標' }), h('th', { cls: 'num', text: '我' }), h('th', { cls: 'num', text: '同職類群體' })), d.rows.map(function (r) { var m = r.mine; return h('tr', null, h('td', { text: r.name }), h('td', { cls: 'num', text: !m || m.masked || m.value === null ? emptyText(m) : m.value }), h('td', { cls: 'num', text: r.role_value === null ? '尚無紀錄' : r.role_value })); })));
    }).catch(function (e) { fail(e, app); });
  }
  function teaching(app) {
    app.appendChild(h('h1', { text: '教學成效' }));
    app.appendChild(h('p', { cls: 'lede', text: '新進同仁的首講通過率與進步曲線，只給本人與指定的指導者。' }));
    api('teaching', {}).then(function (d) {
      if (!d.people.length) app.appendChild(h('p', { cls: 'muted', text: '您不是新進同仁，也沒有被指定為指導者，這一頁沒有資料。要指定指導關係，請職類管理員到「名單」設定「新進」與「指導者電郵」。' }));
      d.people.forEach(function (p) {
        var c = { series: p.curve.map(function (x) { return { value: x.value }; }) };
        app.appendChild(h('section', { cls: 'panel' }, h('h3', { text: p.name + (p.self ? '（我）' : '') }), h('p', { text: '首講通過率：' + (p.T1 && !p.T1.masked && p.T1.value !== null ? p.T1.value + '%' : '樣本不足') + '｜焦點改選率：' + (p.T2 && !p.T2.masked && p.T2.value !== null ? p.T2.value + '%' : '樣本不足') }), spark(c.series)));
      });
    }).catch(function (e) { fail(e, app); });
  }

  /* ---------- 名單管理（D38） ---------- */
  function roster(app) {
    app.appendChild(h('h1', { text: '名單管理' }));
    app.appendChild(h('p', { cls: 'lede', text: S.me.permission === 'L3' ? '您是系統管理者，可管理所有職類並指派職類管理員。' : '您可以新增、停用本職類的同仁，設定新進與指導者。' }));
    var form = h('section', { cls: 'panel' }), list = h('div');
    app.appendChild(form); app.appendChild(list);
    function edit(s) {
      var v = s ? JSON.parse(JSON.stringify(s)) : { email: '', name: '', unit: '', roles: [S.me.roles[0]], permission: 'L1', tester: false, novice: false, mentor: '', scope: ['ALL'] };
      var orig = s ? s.email.split(';')[0].trim() : '';
      clear(form).appendChild(h('h2', { text: s ? '修改：' + s.name : '新增同仁' }));
      var em = h('input', { type: 'email', id: 're', value: v.email.split(';')[0].trim() }), nm = h('input', { type: 'text', id: 'rn', value: v.name }), un = (S.info.unit_list || []).length ? h('select', { id: 'ru' }, [h('option', { value: '', text: '請選擇' })].concat(S.info.unit_list.map(function (u) { return h('option', { value: u, selected: u === v.unit, text: u }); }))) : h('input', { type: 'text', id: 'ru', value: v.unit || '' }) /* v1.36.2 A73-20 */, mt = h('input', { type: 'email', id: 'rm', value: v.mentor || '' });
      var roleBox = h('div'), scopeBox = h('div'), flags = h('div');
      var allowed = S.me.permission === 'L3' ? S.info.roles.map(function (r) { return r.id; }) : S.me.roles;
      function re() {
        clear(roleBox).appendChild(seg(S.info.roles.filter(function (r) { return allowed.indexOf(r.id) >= 0; }).map(function (r) { return { v: r.id, t: r.name }; }), v.roles, function (x) { var i = v.roles.indexOf(x); if (i >= 0 && v.roles.length > 1) v.roles.splice(i, 1); else if (i < 0) v.roles.push(x); re(); }, '', '職類'));
        clear(scopeBox).appendChild(seg([{ v: 'ALL', t: '全部疾病（統包）' }].concat(S.info.diseases.filter(function (d) { return d.level !== '共病標記'; }).map(function (d) { return { v: d.id, t: d.name }; })), v.scope, function (x) { if (x === 'ALL') v.scope = ['ALL']; else { v.scope = v.scope.filter(function (y) { return y !== 'ALL'; }); var i = v.scope.indexOf(x); if (i >= 0) v.scope.splice(i, 1); else v.scope.push(x); if (!v.scope.length) v.scope = ['ALL']; } re(); }, '', '照護範圍'));
        clear(flags).appendChild(h('label', { cls: 'chk' }, h('input', { type: 'checkbox', checked: v.novice, on: { change: function (e) { v.novice = e.target.checked; } } }), ' 新進（預設展開講稿與判準）'));
        if (S.me.permission === 'L3') { flags.appendChild(h('label', { cls: 'chk', style: { marginLeft: '16px' } }, h('input', { type: 'checkbox', checked: v.tester, on: { change: function (e) { v.tester = e.target.checked; } } }), ' 測試員')); flags.appendChild(seg([{ v: 'L1', t: '一般' }, { v: 'L2', t: '職類管理員' }, { v: 'L3', t: '系統管理者' }], v.permission, function (x) { v.permission = x; re(); }, '', '權限')); }
      }
      re();
      var err = h('div');
      form.appendChild(h('div', { cls: 'inline' }, h('div', { cls: 'field' }, h('label', { for: 're', text: '電郵（Google 帳號）' }), em), h('div', { cls: 'field' }, h('label', { for: 'rn', text: '姓名' }), nm), h('div', { cls: 'field' }, h('label', { for: 'ru', text: '單位' }), un)));
      form.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '職類' }), roleBox));
      form.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '照護範圍' }), scopeBox, h('div', { cls: 'hint', text: '專責某疾病者選該疾病；其餘選全部。開啟任何病人都不受範圍限制。' })));
      form.appendChild(flags);
      form.appendChild(h('div', { cls: 'field' }, h('label', { for: 'rm', text: '指導者電郵（新進時填）' }), mt));
      form.appendChild(h('button', { cls: 'btn', type: 'button', text: s ? '儲存修改' : '新增', on: { click: function () { api('roster.upsert', { originalEmail: orig, email: em.value.trim(), name: nm.value, unit: un.value, roles: v.roles, scope: v.scope, novice: v.novice, mentor: mt.value, tester: v.tester, permission: v.permission }).then(function () { toast(s ? '已修改' : '已新增，對方即可登入'); load(); edit(null); }).catch(function (e) { fail(e, err); }); } } }));
      if (s) form.appendChild(h('button', { cls: 'btn ghost', type: 'button', text: '取消', on: { click: function () { edit(null); } } }));
      form.appendChild(err);
    }
    function roleName(id) { var r = S.info.roles.filter(function (x) { return x.id === id; })[0]; return r ? r.name : id; }
    function dzName(id) { var r = S.info.diseases.filter(function (x) { return x.id === id; })[0]; return r ? r.name : '（未知疾病代碼）'; }
    function load() {
      api('roster.list', {}).then(function (d) {
        clear(list).appendChild(stackTable(h('table', { cls: 't roster' }, h('tr', null, ['姓名', '電郵', '職類', '範圍', '權限', '狀態', ''].map(function (x) { return h('th', { text: x }); })),
          d.staff.map(function (s) { return h('tr', null, h('td', { text: s.name + (s.novice ? '（新進）' : '') }), h('td', { text: s.email }), h('td', { text: s.roles.map(roleName).join('、') }), h('td', { text: s.scope.map(function (x) { return x === 'ALL' ? '全部疾病' : dzName(x); }).join('、') }), h('td', { text: ({ L1: '一般', L2: '職類管理員', L3: '系統管理者' }[s.permission] || s.permission) + (s.tester ? '｜測試員' : '') }), h('td', { text: s.status + (s.bound ? '' : '｜未登入過') }),
            h('td', null, h('button', { cls: 'btn quiet', type: 'button', text: '修改', on: { click: function () { edit(s); } } }), h('button', { cls: 'btn quiet', type: 'button', text: s.status === '啟用' ? '停用' : '啟用', on: { click: function () { api('roster.setStatus', { email: s.email.split(';')[0].trim(), status: s.status === '啟用' ? '停用' : '啟用' }).then(load).catch(fail); } } }))); }))));
      }).catch(function (e) { fail(e, list); });
    }
    edit(null); load();
  }
  /** v1.4.1（CT140-001）簽核確認：只有登入者本人能確認；簽核者姓名由後端依登入身分寫入，畫面不收姓名或日期 */
  function signPage(app) {
    app.appendChild(h('h1', { text: '簽核確認' }));
    app.appendChild(h('p', { cls: 'lede', text: '一批一批確認。內容匯入後又被改過的，那一列不會簽。' }));
    var box = h('div'); app.appendChild(box);
    var pageOf = {}, filterOf = {}, signed = null;
    var tok = routeToken();
    function recLine(rc) {
      if (!rc) return null;
      var st = Object.keys(rc.states || {}).map(function (k) { return k + ' ' + rc.states[k]; }).join('、');
      var rs = rc.reasons ? Object.keys(rc.reasons).map(function (k) { return k + ' ' + rc.reasons[k]; }).join('、') : '';
      var txt = rc.uploaded !== null ? '上傳 ' + rc.uploaded + ' 列＝暫存 ' + rc.staged + '＋拒收 ' + rc.rejected + (rs ? '（' + rs + '）' : '') + '；目前：' + st + (rc.balanced === false ? '。⚠ 列數對不上，請勿確認並通知系統管理者' : '')
        : '暫存 ' + rc.staged + ' 列；目前：' + st + '。' + rc.note;
      return h('p', { cls: rc.balanced === false ? 'err' : 'hint', text: txt });
    }
    // v2.0.0：批次叫什麼，照批次自己的資料寫。單一簽核人逐列簽的，不寫成開會
    function soloOf(m) { return /單一簽核人/.test(String(m.attendees || '')); }
    function signerOf(m) { return String(m.attendees || '').split(/[（(]/)[0].trim(); }
    function batchTitle(m) { return soloOf(m) ? '附表逐列簽核（簽核人 ' + signerOf(m) + '，' + m.date + '）' : m.meeting_id + ' ' + (m.title || '會議逐列裁決') + '（' + m.date + '）'; }
    var TN = { Dict_Item: '衛教項目', Dict_Variant: '衛教講法', Dict_Claim: '臨床主張', Dict_RoleCard: '職類工作卡', Dict_Sign: '求助徵兆', Dict_SignRule: '徵兆合併規則', Dict_MedTag: '藥品標籤', Dict_Must: '回家前要會', Dict_Contract: '接手約定', Dict_Cover: '先補一題', Dict_Emerg: '共用急症清單', Dict_Flow: '各職類的順序', Dict_Guard: '出題條件', Dict_Guide: '怎麼問', Dict_Lang: '語言', Dict_Pair: '要一起決定的事', Dict_Perm: '共用權限', Dict_Step: '分解步驟', Dict_Text: '病人句', Dict_Tool: '教具', Dict_Source: '來源', Dict_Conflict: '說法不同的題', Dict_Element: '評估項目', Dict_MedClass: '藥品類別', Dict_ComorbidSpec: '共病說明', Dict_Competency: '能力項目', Dict_Device: '裝置', Dict_Lens: '職類說法', Dict_Outcome: '指標', Dict_PatientText: '單張文字', Dict_QA: '病人常問', Dict_Share: '共用題', Dict_Watch: '每週看什麼' };
    function num(n) { return String(n).replace(/\B(?=(\d{3})+$)/g, ','); }
    /** 先看幾列再簽：內容就在這一頁，一頁一頁翻；不看也能簽，但一直看得到入口 */
    function peek(b) {
      var body = h('div', { cls: 'sg5-rows' }), pg = b.page || 1, draw = function (x) {
        clear(body); body.appendChild(h('ol', { start: String((x.page - 1) * (x.size || 0) + 1) }, x.rows.map(function (r) { return h('li', null, h('strong', { text: (TN[r.table] || r.table) + '　' + r.key }), h('span', { cls: 'muted', text: '　' + r.verdict + (r.risk ? '，風險' + r.risk : '') }), h('pre', { cls: 'sign-pre', text: r.preview })); })));
        body.appendChild(h('div', { cls: 'inline' }, h('button', { cls: 'btn quiet', type: 'button', text: '上一頁', disabled: x.page <= 1, on: { click: function () { get(x.page - 1); } } }), h('span', { cls: 'muted', text: '第 ' + x.page + '／' + x.pages + ' 頁' }), h('button', { cls: 'btn quiet', type: 'button', text: '下一頁', disabled: x.page >= x.pages, on: { click: function () { get(x.page + 1); } } })));
      }, get = function (n) { api('sign.pending', { batchId: b.batch_id, page: n }).then(function (d) { var x = d.batches.filter(function (y) { return y.batch_id === b.batch_id; })[0]; if (!x) return; pg = x.page; draw({ rows: x.rows, page: x.page, pages: x.pages, size: d.page_size }); body.scrollIntoView({ block: 'nearest' }); }).catch(function (e) { fail(e, body); }); };
      var T = Object.keys(b.by_table || {}).sort(function (x, y) { return b.by_table[y] - b.by_table[x]; });
      return h('details', { cls: 'sg5-peek', on: { toggle: function (e) { if (e.target.open && !body.firstChild) { if ((b.rows || []).length) draw({ rows: b.rows, page: pg, pages: b.pages, size: b.rows.length }); else body.appendChild(h('p', { cls: 'hint', text: '這一批的內容不在您的簽核範圍，看不到逐列文字。' })); } } } }, h('summary', { text: '先看內容（' + T.length + ' 種，' + num(b.n) + ' 列）' }), h('p', { cls: 'hint', text: T.map(function (t) { return (TN[t] || t) + ' ' + num(b.by_table[t]); }).join('、') }), body);
    }
    function meetingPanel(b) {
      // v1.47.1：會議裁決整批授權——授權人一次確認；會議條件寫明須具名職類者，依分組由該職類不同同仁閱讀全文後確認
      var w = h('div', { cls: 'meeting-panel' }, h('p', { cls: 'muted', text: '讀取這一批…' }));
      api('sign.meetingPreview', { batchId: b.batch_id }).then(function (d) {
        clear(w); var m = d.meta, st = d.states || {}, solo = soloOf(m), ttl = batchTitle(m), pend = st['待確認'] || 0, mineG = d.groups.filter(function (g) { return g.mine > 0; });
        var chk = h('input', { type: 'checkbox', id: 'mt-attest-' + b.batch_id }), say = h('p', { cls: 'sg5-say', role: 'status', 'aria-live': 'polite' }), key = {};
        var done = function (r, again) {
          var n = r.applied || 0; signed = { t: ttl, n: n, text: (n ? '簽好了 ' + num(n) + ' 列' : again || !(r.waiting2 || r.stale) ? '這一批先前就簽好了，沒有重複簽' : '這次沒有新簽的列') + (r.waiting2 ? '；' + r.waiting2 + ' 列等其他職類確認' : '') + (r.stale ? '；' + r.stale + ' 列因為內容後來改過，沒有簽' : '') + (r.skipped ? '；' + r.skipped + ' 列不是您能確認的，或您已經確認過' : '') + '。', at: new Date() };
          load(b.batch_id);
        };
        /* 同一批重按用同一把鍵；沒收到回覆就先去問後端簽到哪裡，不叫人猜 */
        var go = function (part, group, btn) {
          if (!solo && !chk.checked) { toast('請先勾選確認'); chk.focus(); return; } var k = part + '|' + (group || ''), t0 = btn.textContent; key[k] = key[k] || uid(); btn.disabled = true; btn.textContent = '簽核中…'; say.className = 'sg5-say'; say.textContent = '正在寫入，列數多時要一兩分鐘。請停在這一頁。';
          api('sign.meetingConfirm', { batchId: b.batch_id, attest: m.meeting_id, part: part, group: group || '' }, { idemKey: key[k] }).then(function (r) { done(r); }).catch(function (e) {
            var back = function (t) { btn.disabled = false; btn.textContent = e.code === 'NETWORK' ? '再按一次（不會重複簽）' : t0; say.className = 'sg5-say err'; say.textContent = t; };
            if (e.code !== 'NETWORK') return back('還沒簽：' + e.message + '。');
            say.textContent = '沒收到回覆，正在查有沒有簽到…';
            api('sign.meetingPreview', { batchId: b.batch_id }).then(function (x) { var left = (x.states || {})['待確認'] || 0; if (part === 'all' && !left) return done({ applied: pend, waiting2: (x.states || {})['待第二人'] || 0 }, true); back(part === 'all' ? '還沒簽到：剛才斷線了，還有 ' + num(left) + ' 列。請再按一次。' : '剛才斷線了，不確定這一組簽到沒有。請再按一次，已經簽好的不會重複簽。'); }, function () { back('現在連不上，不知道剛才有沒有簽到。連上以後再按一次，已經簽好的不會重複簽。'); });
          });
        };
        w.appendChild(h('p', { cls: 'sg5-n' }, h('strong', { text: num(pend || b.n) }), pend ? ' 列還沒簽' : ' 列等確認'));
        if (d.stale_now) w.appendChild(h('p', { cls: 'alert mid', role: 'note', text: '其中 ' + d.stale_now + ' 列的內容後來改過，這次不會簽，要另外送簽。' }));
        if (m.rejected) w.appendChild(h('p', { cls: 'hint', text: '匯入時有 ' + m.rejected + ' 列沒收，不在這裡面。' }));
        if (pend && d.can_authorize) {
          var b1 = h('button', { cls: 'btn sg5-go', type: 'button', text: solo ? '確認簽核 ' + num(pend) + ' 列' : '整批授權 ' + num(pend) + ' 列', on: { click: function () { go('all', '', b1); } } });
          if (solo) w.appendChild(h('p', { cls: 'sg5-what', text: '按下去，等於您確認：附表已經逐列看過，這 ' + num(pend) + ' 列照附表核定的文字生效。簽核紀錄會寫：' + S.me.name + '（' + d.me + '）。' }));
          else w.appendChild(h('label', { cls: 'field' }, chk, ' 我確認這一批是「' + ttl + '」的逐列裁決結果，條件以來源檔為準'));
          w.appendChild(b1); w.appendChild(say);
        } else if (pend) w.appendChild(h('p', { cls: 'hint', text: '整批確認要系統管理者，或簽核範圍是「全部」的同仁。' }));
        if (!(pend && d.can_authorize) && mineG.length) { if (!solo) w.appendChild(h('label', { cls: 'field' }, chk, ' 我確認這一批是「' + ttl + '」的逐列裁決結果；我已讀過我要確認的分組全文')); w.appendChild(say); }
        w.appendChild(peek(b));
        w.appendChild(h('details', { cls: 'sg5-src' }, h('summary', { text: '這一批從哪裡來' }), h('p', { cls: 'hint', text: (solo ? '簽核人：' : '出席：') + (m.attendees || '—') + '。批號 ' + m.meeting_id + '。來源檔：' + m.source + '（SHA-256 ' + String(m.source_sha256 || '').slice(0, 12) + '…）。逐列 ' + num(m.rows) + '，暫存 ' + num(m.staged) + '，沒收 ' + (m.rejected || 0) + '。目前：' + Object.keys(st).map(function (k) { return k + ' ' + num(st[k]); }).join('、') + '。' }), recLine(b.reconcile)));
        if (d.groups.length) {
          w.appendChild(h('h4', { text: '須職類具名確認之分組（會議條件或極高風險；授權人之外須另一位同職類同仁）' }));
          w.appendChild(h('table', { cls: 'tbl' }, h('thead', null, h('tr', null, ['分組', '列數', '已授權待確認', '尚缺職類（列次）', '您可確認'].map(function (x) { return h('th', { text: x }); }))),
            h('tbody', null, d.groups.map(function (g) {
              var cell = h('td');
              if (g.mine) { var bt = h('button', { cls: 'btn quiet', type: 'button', text: '閱讀全文（' + g.mine + ' 列）', on: { click: function () { openGroup(g, cell, bt); } } }); cell.appendChild(bt); } else cell.appendChild(document.createTextNode('—'));
              return h('tr', null, h('td', { text: g.group }), h('td', { text: String(g.n) }), h('td', { text: String(g.waiting) }), h('td', { text: Object.keys(g.missing).map(function (k) { return k + ' ' + g.missing[k]; }).join('、') || '—' }), cell);
            }))));
        }
        function openGroup(g, cell, bt) {
          bt.disabled = true;
          api('sign.meetingPreview', { batchId: b.batch_id, group: g.group }).then(function (x) {
            var det = h('details', { open: true }, h('summary', { text: g.group + '：' + x.rows.length + ' 列全文' }),
              h('ol', null, x.rows.map(function (r) { return h('li', null, h('strong', { text: r.key + '（' + r.risk + '；必要職類 ' + r.need + (r.missing ? '；尚缺 ' + r.missing : '') + (r.first ? '；授權人 ' + r.first : '') + '）' }), h('pre', { cls: 'sign-preview', text: r.preview }), h('p', { cls: 'muted', text: r.reason })); })));
            var b2 = h('button', { cls: 'btn', type: 'button', text: '確認本分組（' + g.mine + ' 列）', on: { click: function () { go('group', g.group, b2); } } });
            w.appendChild(det); w.appendChild(b2); det.scrollIntoView && det.scrollIntoView();
          }).catch(function (e) { bt.disabled = false; fail(e, w); });
        }
      }).catch(function (e) { fail(e, w); });
      return w;
    }
    function load(batchId) {
      api('sign.pending', batchId ? { batchId: batchId, page: pageOf[batchId] || 1, filter: filterOf[batchId] || {} } : {}).then(function (d) {
        if (!routeAlive(tok)) return;
        clear(box);
        if (signed) { var ok = h('div', { cls: 'alert info sg5-done', role: 'status', tabindex: '-1' }, h('strong', { text: signed.t }), h('p', { text: signed.text + '（' + signed.at.toTimeString().slice(0, 5) + '）' })); box.appendChild(ok); ok.scrollIntoView({ block: 'center' }); ok.focus({ preventScroll: true }); }
        if (!d.batches.length) { box.appendChild(h('p', { cls: 'hint', text: signed ? '沒有其他要確認的了。' : '目前沒有待確認的簽核。' })); return; }
        d.batches.forEach(function (b) {
          var sec = h('section', { cls: 'panel sign-batch' });
          if (b.meeting) { sec.appendChild(h('h2', { cls: 'sg5-t', text: batchTitle(b.meeting) })); sec.appendChild(meetingPanel(b)); box.appendChild(sec); return; } // v2.0.0：依批次標題顯示
          var risk = Object.keys(b.by_risk).map(function (k) { return k + ' ' + b.by_risk[k]; }).join('、');
          sec.appendChild(h('h3', { text: '批次 ' + b.batch_id + '：共 ' + b.n + ' 列，您可確認 ' + b.mine + ' 列' }));
          sec.appendChild(h('p', { cls: 'hint', text: '風險：' + risk + (b.need2 ? '。其中 ' + b.need2 + ' 列需要兩位不同同仁確認（已有一人確認 ' + b.waiting2 + ' 列）。' : '。') }));
          var rl = recLine(b.reconcile); if (rl) sec.appendChild(rl);
          if (!b.mine) { box.appendChild(sec); return; }
          sec.appendChild(h('p', { cls: 'hint', text: '系統只收您在這一頁看過的列。極高風險和需要兩人確認的，要一列一列確認。' }));
          // v1.44.0 GL-B3：依表格、風險、施工差異篩選；最新批次排最前
          var fo = filterOf[b.batch_id] = filterOf[b.batch_id] || {};
          var selT = h('select', { 'aria-label': '表格', on: { change: function (e) { fo.table = e.target.value; pageOf[b.batch_id] = 1; load(b.batch_id); } } },
            [h('option', { value: '', text: '全部表格' })].concat(Object.keys(b.by_table || {}).map(function (t) { return h('option', { value: t, text: (TN[t] || t) + '（' + b.by_table[t] + '）', selected: fo.table === t }); })));
          var selR = h('select', { 'aria-label': '風險', on: { change: function (e) { fo.risk = e.target.value; pageOf[b.batch_id] = 1; load(b.batch_id); } } },
            [h('option', { value: '', text: '全部風險' })].concat(Object.keys(b.by_risk || {}).map(function (k) { return h('option', { value: k, text: k + '（' + b.by_risk[k] + '）', selected: fo.risk === k }); })));
          var chkD = h('input', { type: 'checkbox', checked: !!fo.dev, on: { change: function (e) { fo.dev = e.target.checked; pageOf[b.batch_id] = 1; load(b.batch_id); } } });
          sec.appendChild(h('div', { cls: 'inline sign-filter' }, selT, selR, h('label', null, chkD, ' 只看施工差異列（' + (b.dev || 0) + '）'),
            h('span', { cls: 'muted', text: '符合條件 ' + (b.filtered !== undefined ? b.filtered : b.mine) + ' 列' })));
          var nav = h('div', { cls: 'inline' },
            h('button', { cls: 'btn quiet', type: 'button', text: '上一頁', disabled: b.page <= 1, on: { click: function () { pageOf[b.batch_id] = b.page - 1; load(b.batch_id); } } }),
            h('span', { cls: 'muted', text: '第 ' + b.page + '／' + b.pages + ' 頁（每頁 ' + d.page_size + ' 列，極高與高風險排在前面）' }),
            h('button', { cls: 'btn quiet', type: 'button', text: '下一頁', disabled: b.page >= b.pages, on: { click: function () { pageOf[b.batch_id] = b.page + 1; load(b.batch_id); } } }));
          sec.appendChild(nav);
          var soloTok = {}; (b.view.solo || []).forEach(function (x) { soloTok[x.row_id] = x.token; });
          var confirm = function (ids, token, btn) {
            btn.disabled = true;
            api('sign.confirm', { batchId: b.batch_id, rowIds: ids, viewToken: token }, { idemKey: uid() }).then(function (r) {
              toast('已套用 ' + r.applied + ' 列' + (r.waiting2 ? '；' + r.waiting2 + ' 列等第二位確認' : '') + (r.stale ? '；' + r.stale + ' 列因內容變更失效' : '') + (r.skipped ? '；略過 ' + r.skipped + ' 列' : ''));
              load(b.batch_id);
            }).catch(function (e) { btn.disabled = false; fail(e, sec); });
          };
          sec.appendChild(stackTable(h('table', { cls: 't' }, h('tr', null, ['鍵', '裁決', '風險', '職類', '內容', ''].map(function (x) { return h('th', { text: x }); })),
            b.rows.map(function (r) {
              var act = r.solo ? h('button', { cls: 'btn quiet', type: 'button', text: '確認這一列', on: { click: function (e) { confirm([r.row_id], soloTok[r.row_id], e.target); } } }) : h('span', { cls: 'muted', text: '隨本頁確認' });
              return h('tr', { cls: r.dev ? 'sign-dev' : null }, h('td', { text: r.key }), h('td', { text: r.verdict }), h('td', { text: (r.risk || '—') + (r.need2 ? '（兩人確認）' : '') }), h('td', { text: r.roles || '—' }), h('td', null, r.dev ? h('p', { cls: 'alert mid', role: 'note', text: '施工方偏離團隊修正文字：' + r.reason }) : null, h('pre', { cls: 'sign-pre', text: r.preview })), h('td', null, r.first ? h('div', { cls: 'muted', text: r.first }) : null, act));
            }))));
          if (b.view.bulk_ids.length) {
            var btn = h('button', { cls: 'btn', type: 'button', text: '我已看過本頁，確認其餘 ' + b.view.bulk_ids.length + ' 列', on: { click: function () { confirm(b.view.bulk_ids, b.view.bulk_token, btn); } } });
            sec.appendChild(btn);
          }
          box.appendChild(sec);
        });
      }).catch(function (e) { fail(e, box); });
    }
    load();
  }
  function admin(app) {
    app.appendChild(h('h1', { text: '系統狀態' }));
    // v1.6.5 D-03：檢查較久，顯示進度；換頁後晚到的結果丟棄，不得附加到其他頁
    var wait = h('p', { cls: 'hint', role: 'status', text: '檢查中，可能需要 1–3 分鐘；可先離開此頁。' }); app.appendChild(wait);
    var tok = location.hash, alive = function () { return location.hash === tok && document.body.contains(wait); };
    var _ap = app; app = { appendChild: function (x) { if (alive()) { _ap.appendChild(x); wait.textContent = ''; } return x; } };
    api('admin.perf', {}).then(function (pf) {
      var nm = { lcp: '最大內容繪製 LCP（毫秒，目標 ≤2500）', inp: '互動延遲 INP（毫秒，目標 ≤200）', cls: '版面位移 CLS（目標 ≤0.1）' };
      if (alive()) _ap.appendChild(h('section', { cls: 'panel' }, h('h3', { text: '系統效能（近 28 天實際使用，第 75 百分位）' }), h('ul', null, Object.keys(nm).map(function (k) { var x = pf[k]; return h('li', { text: nm[k] + '：' + (x.n ? x.p75_upper + '（' + x.n + ' 次）' + (x.pass ? '，達標' : '，未達標') : '尚無資料') }); })), h('p', { cls: 'hint', text: '數值為所在區間的上界（保守估計）；滿 28 天才作正式驗收。' })));
    }).catch(function () { });
    api('admin.selfcheck', {}).then(function (r) { app.appendChild(h('section', { cls: 'panel' }, h('h3', { text: '部署檢查' }), h('ul', null, r.lines.map(function (l) { return h('li', { text: l }); })))); return api('admin.dictReport', {}); })
      .then(function (d) { app.appendChild(h('section', { cls: 'panel' }, h('h3', { text: '字典自檢：錯誤 ' + d.errors.length + '、警告 ' + (d.warnings_total !== undefined ? d.warnings_total : d.warnings.length) }),
        d.warnings.length > 50 ? h('p', { cls: 'hint', text: '錯誤全部列出；警告只顯示前 50 筆（共 ' + (d.warnings_total !== undefined ? d.warnings_total : d.warnings.length) + ' 筆），完整清單見內容建置報告。' }) : null,
        h('ul', null, d.errors.concat(d.warnings.slice(0, 50)).map(function (l) { return h('li', { text: l }); })))); })
      .catch(function (e) { if (alive()) fail(e, _ap); });
  }

  /* ---------- v1.32.0 MVAS HIS 帶入（藍圖第 70 章） ----------
   * 書籤（his_bookmark.js）在 MVAS 分頁擷取 → postMessage／交換碼 → 本頁驗證（來源、目標、版本、雜湊、識別資料、時效）
   * → 綁定到已開啟或依病歷號開啟的病人（性別、年齡核對）→ 備診頁逐項「採用」才寫入；數值只在本頁換算成選項。 */
  var HISJ = window.CareTeamHIS;
  try { window.name = 'careteam_main'; } catch (e) { /* 只用於書籤找回本分頁 */ }
  function hisCfg() { return (S.info && S.info.his) || null; }
  function hisMax() { var c = hisCfg(); return (c && c.max_minutes) || 15; }
  function hisClear(msg) { S.his = null; S.hisSeen = {}; if (msg) toast(msg); }
  function sha256Hex(str) {
    if (!(window.crypto && crypto.subtle && window.TextEncoder)) return Promise.resolve('');
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(str)).then(function (b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); });
  }
  /** 驗證並收下交換包；origin＝'code' 表示由交換碼貼上 */
  function hisAccept(pkt, origin) {
    if (!HISJ) return Promise.resolve({ ok: false, error: '網頁缺少 his.js，請依部署指南更新' });
    var c = hisCfg();
    if (c && !c.enabled) return Promise.resolve({ ok: false, error: 'HIS 帶入已由系統管理者停用' });
    if (c && origin !== 'code' && c.origins.indexOf(origin) < 0) return Promise.resolve({ ok: false, error: '來源網址不在允許清單（設定 his_origins）' });
    var err = HISJ.validate(pkt); if (err) return Promise.resolve({ ok: false, error: err });
    if (!HISJ.fresh(pkt, hisMax())) return Promise.resolve({ ok: false, error: '資料擷取時間超過 ' + hisMax() + ' 分鐘或時間不合理，請重新按書籤' });
    var want = pkt.integrity && pkt.integrity.sha256;
    return sha256Hex(HISJ.digestInput(pkt)).then(function (got) {
      if (!want || !got || want !== got) return { ok: false, error: '資料完整性核對不符，已拒收（請重新按書籤）' };
      S.hisSeen = S.hisSeen || {};
      if (S.hisSeen[want]) return { ok: true, msg: '已收到（重送）' };
      S.hisSeen[want] = 1;
      S.his = { pkt: pkt, origin: origin, at: Date.now(), pid: null, sha: want };
      if (!S.session) return { ok: true, msg: '請先登入 CareTeam' };
      if (location.hash === '#/his') route(); else location.hash = '#/his';
      return { ok: true, msg: '請在 CareTeam 分頁確認病人' };
    });
  }
  function hisAfterLogin() {
    var c = hisCfg();
    if (S.his && c && (!c.enabled || (S.his.origin !== 'code' && c.origins.indexOf(S.his.origin) < 0))) { hisClear('收到的 MVAS 資料來源不在允許清單，已清除'); return; }
    if (S.his && !S.his.pid) location.hash = '#/his';
  }
  window.addEventListener('message', function (e) {
    if (!e.data || e.data.type !== 'careteam_his_v1') return;
    hisAccept(e.data.packet, e.origin).then(function (r) {
      try { e.source.postMessage({ type: 'careteam_his_ack', ok: r.ok, msg: r.msg || '', error: r.error || '' }, e.origin); } catch (x) { /* 對方已關閉 */ }
      if (!r.ok && S.session) toast(r.error);
    });
  });
  setInterval(function () { if (S.his && Date.now() - S.his.at > hisMax() * 60000) { hisClear('MVAS 帶入資料超過 ' + hisMax() + ' 分鐘，已自動清除'); if (location.hash === '#/his') route(); } }, 30000);

  function hisSummary(P) {
    var m = P.meds || {}, n = function (x) { return x && x.captured ? x.lines.length + ' 項' : '未讀到' + (x && x.reason ? '（' + x.reason + '）' : ''); };
    var mins = Math.max(0, Math.round((Date.now() - Date.parse(P.captured_at)) / 60000));
    var pt = P.patient || {};
    return h('section', { cls: 'panel his-sum' },
      h('h3', { text: 'MVAS 擷取（' + mins + ' 分鐘前，書籤 ' + (P.extractor_version || '') + '）' }),
      h('ul', null,
        h('li', { text: '病人：床號 ' + (pt.bed || '未讀到') + '｜性別 ' + (pt.sex === 'M' ? '男' : pt.sex === 'F' ? '女' : '未讀到') + '｜' + (pt.age === null || pt.age === undefined ? '年齡未讀到' : pt.age + ' 歲') + (P.ident ? '｜病歷號末四碼 ' + String(P.ident.mrn).slice(-4) : '') }),
        h('li', { text: '用藥：住院長期 ' + n(m.inpatient) + '；出院帶藥 ' + n(m.discharge) + '；最近一次門診 ' + n(m.opd) + (m.opd && m.opd.d_ago !== null && m.opd.d_ago !== undefined ? '（' + Math.round(m.opd.d_ago) + ' 天前）' : '') }),
        h('li', { text: '檢驗（一年內）：' + ((P.labs && P.labs.items) || []).length + ' 筆' + (P.labs && P.labs.captured ? '' : '（未完整讀取' + (P.labs && P.labs.reason ? '：' + P.labs.reason : '') + '）') + '；血糖值 ' + ((P.poct && P.poct.items) || []).length + ' 筆；身高體重 ' + (P.body && P.body.weight_kg ? '有' : '未讀到') }),
        h('li', { text: '住院診斷：診斷碼 ' + ((P.dx && P.dx.codes) || []).length + ' 個' + (pt.admit_dx ? '｜入院診斷 ' + pt.admit_dx : '') + (pt.dept ? '｜科別 ' + pt.dept : '') + (pt.los !== undefined ? '｜住院第 ' + pt.los + ' 天' : '') }),
        h('li', { text: '生命徵象：' + (P.vitals && P.vitals.captured ? P.vitals.items.length + ' 筆' : '未讀到') + '；有效醫令 ' + (P.orders && P.orders.captured ? P.orders.items.length + ' 項' : '未讀到') })),
      pt.taboo ? h('p', { cls: 'alert mid his-taboo', role: 'note', text: 'MVAS 病人列有「禁」標記（過敏或禁忌紀錄）。CareTeam 未擷取其內容，請在 MVAS 按「禁」查看後再做用藥建議。' }) : null,
      (P.notes || []).length ? h('details', null, h('summary', { text: '擷取說明（' + P.notes.length + '）' }), h('ul', null, P.notes.map(function (x) { return h('li', { text: x }); }))) : null,
      hisDetail(P));
  }
  /** 擷取明細（逐項與 MVAS 畫面核對用；只在本分頁顯示，不送伺服器、不儲存） */
  function hisDetail(P) {
    var m = P.meds || {}, last = {};
    ((P.labs && P.labs.items) || []).forEach(function (x) { var d = Number(x.h_ago); if (!last[x.code] || d < last[x.code].h) last[x.code] = { v: (x.cmp || '') + x.value + (x.flag ? ' ' + x.flag : ''), h: d, n: (last[x.code] ? last[x.code].n : 0) + 1 }; else last[x.code].n++; });
    var medList = function (k, t) { var x = m[k]; return h('div', null, h('h4', { text: t + (x && x.captured ? '（' + x.lines.length + '）' : '（未讀到）') }), x && x.lines.length ? h('ol', null, x.lines.map(function (l) { return h('li', { text: l }); })) : null); };
    return h('details', { cls: 'his-detail' }, h('summary', { text: '擷取明細（與 MVAS 畫面逐項核對；不儲存）' }),
      medList('inpatient', '住院長期醫令'), medList('discharge', '出院帶藥'), medList('opd', '最近一次門診處方'),
      h('h4', { text: '檢驗（每個代碼最近一筆）' }),
      Object.keys(last).length ? rtable(['代碼', '最近值', '距擷取', '一年內筆數'], Object.keys(last).sort().map(function (k) { return h('tr', null, [k, last[k].v, (last[k].h < 24 ? Math.round(last[k].h) + ' 小時' : Math.round(last[k].h / 24) + ' 天'), String(last[k].n)].map(function (c, i) { return h('td', { cls: i ? 'num' : '', text: c }); })); })) : h('p', { cls: 'muted', text: '無' }),
      h('p', { text: '血糖值頁：' + (((P.poct && P.poct.items) || []).map(function (x) { return x.value + '（' + Math.round(x.d_ago) + ' 天前）'; }).join('、') || '無') }),
      h('p', { text: '身高 ' + ((P.body && P.body.height_cm) || '未讀到') + ' cm；體重 ' + ((P.body && P.body.weight_kg) || '未讀到') + ' kg' }),
      h('p', { text: '診斷碼：' + (((P.dx && P.dx.codes) || []).join('、') || '無') + ((P.dx && P.dx.op_codes && P.dx.op_codes.length) ? '；手術診斷：' + P.dx.op_codes.join('、') : '') }),
      hisVitals(P), hisOrders(P));
  }
  /** v1.43.0 生命徵象：每項最近值、72 小時內範圍與筆數 */
  function hisVitals(P) {
    var V = P.vitals; if (!V || !V.captured) return h('p', { text: '生命徵象：未讀到' + (V && V.reason ? '（' + V.reason + '）' : '') });
    var name = { SBP: '收縮壓', DBP: '舒張壓', BT: '體溫', HR: '脈搏', RR: '呼吸', PAIN: '疼痛', SPO2: '血氧', IO_NET: 'I/O 淨值（日）', STOOL: '排便次數（日）' }, g = {};
    V.items.forEach(function (x) { var k = x.code; (g[k] = g[k] || []).push(x); });
    var rows = HISJ.VS_CODES.filter(function (k) { return g[k]; }).map(function (k) {
      var a = g[k].slice().sort(function (x, y) { return x.h_ago - y.h_ago; }), r72 = a.filter(function (x) { return x.h_ago <= 72; }).map(function (x) { return x.value; });
      return h('tr', null, [name[k], String(a[0].value), (a[0].h_ago < 24 ? Math.round(a[0].h_ago) + ' 小時前' : Math.round(a[0].h_ago / 24) + ' 天前'), r72.length ? Math.min.apply(null, r72) + '–' + Math.max.apply(null, r72) : '—', String(r72.length)].map(function (c) { return h('td', { text: c }); }));
    });
    return h('div', null, h('h4', { text: '生命徵象（MVAS 近 5 日）' }), rows.length ? rtable(['項目', '最近值', '距擷取', '72 小時範圍', '72 小時筆數'], rows) : h('p', { text: '無資料' }));
  }
  /** v1.43.0 醫令旗標：新開立（72 小時內）、PRN、STAT、磨粉、抗菌藥、化療 */
  function hisOrders(P) {
    var O = P.orders; if (!O || !O.captured) return h('p', { text: '醫令旗標：未讀到' });
    var pick = function (f) { return O.items.filter(f).map(function (x) { return x.name; }); };
    var grp = [['72 小時內新開', pick(function (x) { return x.start_d !== undefined && x.start_d <= 3; })], ['PRN', pick(function (x) { return x.prn; })], ['STAT', pick(function (x) { return x.stat; })], ['需磨粉', pick(function (x) { return x.crush; })], ['抗菌藥', pick(function (x) { return x.abx; })], ['化療', pick(function (x) { return x.chemo; })]];
    return h('div', null, h('h4', { text: '醫令旗標（共 ' + O.items.length + ' 項有效醫令）' }), h('ul', null, grp.map(function (g) { return h('li', { text: g[0] + '：' + (g[1].length ? g[1].join('、') : '無') }); })));
  }
  function hisBind(b, out) {
    var chk = HISJ.identityCheck(S.his.pkt, b.person);
    if (!chk.ok) { clear(out).appendChild(h('div', { cls: 'alert high', role: 'alert' }, h('p', { text: '核對不符，未帶入：' }), h('ul', null, chk.reasons.map(function (r) { return h('li', { text: r }); })), h('p', { text: '請確認 MVAS 與 CareTeam 開的是同一位病人。' }))); return; }
    // v1.43.0（D74-A01）：同一份 MVAS 資料不得改綁另一位病人；含病歷號時由後端比對雜湊，僅剩末四碼時比對末四碼
    var bad = function (msg) { clear(out).appendChild(h('div', { cls: 'alert high', role: 'alert' }, h('p', { text: '核對不符，未帶入：' + msg }), h('p', { text: '請確認 MVAS 與 CareTeam 開的是同一位病人。' }))); };
    if (S.his.pid && S.his.pid !== b.person.person_id) return bad('這份 MVAS 資料已帶入另一位病人，請在 MVAS 重新按書籤');
    var go = function () {
      S.his.pid = b.person.person_id; if (S.his.pkt.ident && S.his.pkt.ident.mrn) S.his.pkt.ident = { mrn_tail: String(S.his.pkt.ident.mrn).slice(-4), birth_year: S.his.pkt.ident.birth_year };
      S.b = b; location.hash = '#/prep/' + b.person.person_id;
    };
    var id = S.his.pkt.ident;
    if (id && id.mrn) return api('his.verifyBind', { personId: b.person.person_id, mrn: String(id.mrn) }).then(function (r) { if (!r || !r.ok) return bad('病歷號不符'); go(); }).catch(function (e) { fail(e, out); });
    if (id && id.mrn_tail && b.person.tail && String(id.mrn_tail) !== String(b.person.tail)) return bad('病歷號末四碼不符');
    go();
  }
  function hisPage(app) {
    app.appendChild(h('h1', { text: 'MVAS 帶入' }));
    var c = hisCfg();
    if (c && !c.enabled) { app.appendChild(h('p', { cls: 'alert mid', text: 'HIS 帶入已由系統管理者停用（設定 his_enabled）。' })); return; }
    if (!S.his) {
      app.appendChild(h('p', { cls: 'lede', text: '在院內電腦開 MVAS 病人頁，按「CareTeam 擷取」書籤，資料會出現在這裡。書籤安裝：' }));
      app.appendChild(h('p', null, h('a', { cls: 'btn ghost', href: 'his.html', target: '_blank', rel: 'noopener', text: '開啟書籤安裝頁' })));
      var ta = h('textarea', { id: 'hiscode', 'aria-label': '貼上交換碼', placeholder: 'CARETEAM1:…' }), out = h('div');
      app.appendChild(h('div', { cls: 'field' }, h('label', { for: 'hiscode', text: '書籤無法自動送達時：貼上交換碼' }), ta));
      app.appendChild(h('button', { cls: 'btn', type: 'button', text: '讀取交換碼', on: { click: function () {
        var pkt; try { pkt = HISJ.decodeCode(ta.value); } catch (e) { clear(out).appendChild(h('p', { cls: 'err', role: 'alert', text: e.message })); return; }
        hisAccept(pkt, 'code').then(function (r) { ta.value = ''; if (!r.ok) clear(out).appendChild(h('p', { cls: 'err', role: 'alert', text: r.error })); else route(); });
      } } }));
      app.appendChild(out); return;
    }
    var P = S.his.pkt, out2 = h('div');
    app.appendChild(hisSummary(P));
    var act = h('section', { cls: 'panel' }, h('h3', { text: '帶入哪一位病人' }));
    var sSel = h('select', { id: 'hisset', 'aria-label': '場域' }, [h('option', { value: '', text: '沿用目前場域' })].concat(S.info.enums.SETTING.map(function (x) { return h('option', { value: x, text: x }); })));
    var hisOpen = function (mrn, by) {
      api('openPatient', { mrn: mrn, birthYear: by, setting: sSel.value }).then(function (b) {
        if (!b.found && !b.person) {
          clear(out2).appendChild(h('p', { cls: 'alert mid', text: '這位病人尚未建檔。' }));
          createForm(out2, { mrn: mrn, by: by, sex: P.patient.sex === 'M' ? '男' : P.patient.sex === 'F' ? '女' : '', setting: sSel.value || '住院', ward: hisWard(P.patient.unit), onCreated: function (nb) { hisBind(nb, out2); } });
          return;
        }
        hisBind(b, out2);
      }).catch(function (e) { fail(e, out2); });
    };
    if (P.ident && P.ident.mrn) {
      act.appendChild(h('div', { cls: 'inline' }, h('div', { cls: 'field' }, h('label', { for: 'hisset', text: '場域' }), sSel),
        h('button', { cls: 'btn', type: 'button', text: '開啟這位病人（末四碼 ' + String(P.ident.mrn).slice(-4) + '）', on: { click: function () { hisOpen(P.ident.mrn, P.ident.birth_year); } } })));
    } else {
      // v1.42.3 不含病歷號時，直接在這裡輸入病歷號與出生年開啟（不必繞回今日名單）；開啟後仍核對性別、年齡
      var mIn = h('input', { id: 'hismrn', inputmode: 'numeric', autocomplete: 'off', 'aria-label': '病歷號' }), yIn = h('input', { id: 'hisby', inputmode: 'numeric', maxlength: '4', autocomplete: 'off', 'aria-label': '出生年（西元）' });
      act.appendChild(h('p', { cls: 'hint', text: '這份資料不含病歷號。請輸入病歷號與出生年（西元）開啟這位病人；開啟後系統會核對性別與年齡，不符即停止帶入。' }));
      act.appendChild(h('div', { cls: 'inline' }, h('div', { cls: 'field' }, h('label', { for: 'hismrn', text: '病歷號' }), mIn), h('div', { cls: 'field' }, h('label', { for: 'hisby', text: '出生年（西元）' }), yIn),
        h('div', { cls: 'field' }, h('label', { for: 'hisset', text: '場域' }), sSel),
        h('button', { cls: 'btn', type: 'button', text: '開啟並帶入', on: { click: function () {
          var mv = String(mIn.value || '').trim(), yv = String(yIn.value || '').trim();
          if (!/^[0-9A-Za-z]{3,16}$/.test(mv) || !/^(19|20)\d{2}$/.test(yv)) { clear(out2).appendChild(h('p', { cls: 'err', role: 'alert', text: '請輸入病歷號與 4 位數西元出生年' })); return; }
          hisOpen(mv, yv);
        } } })));
    }
    if (S.b && S.b.person) act.appendChild(h('div', { cls: 'inline' }, h('span', { text: '目前開啟：' + (S.b.person.title || '未填稱謂') + '　' + S.b.person.tail }),
      h('button', { cls: 'btn ' + (P.ident ? 'ghost' : ''), type: 'button', text: '帶入目前開啟的病人', on: { click: function () { api('recomputeQueue', { personId: S.b.person.person_id }).then(function (b) { hisBind(b, out2); }).catch(function (e) { fail(e, out2); }); } } })));
    act.appendChild(h('button', { cls: 'btn quiet', type: 'button', text: '清除這份資料', on: { click: function () { hisClear('已清除'); route(); } } }));
    app.appendChild(act); app.appendChild(out2);
  }
  /** 備診頁的帶入面板：用藥、疑似疾病、評估要素建議；每項由使用者採用 */
  function hisPanel(b, ctx) {
    var P = S.his.pkt, have = {}; (b.diseases || []).forEach(function (d) { have[d.id] = 1; });
    var sg = HISJ.suggest(P, hisCfg() || {}, b.his_targets || [], { setting: b.setting, haveDiseases: have });
    var w = h('section', { cls: 'panel his-panel', 'aria-label': 'MVAS 帶入' });
    w.appendChild(h('h2', { text: 'MVAS 帶入（逐項確認後才寫入）' }));
    var chk = HISJ.identityCheck(P, b.person);
    if (!chk.ok) { w.appendChild(h('p', { cls: 'alert high', role: 'alert', text: '核對不符，停止帶入：' + chk.reasons.join('；') })); return w; }
    w.appendChild(h('p', { cls: 'hint', text: '床號 ' + ((P.patient || {}).bed || '未讀到') + '，性別與年齡相符。數值只在這個分頁換算成選項，不會存到系統。' }));
    // 用藥
    var labels = { inpatient: '住院長期醫令', discharge: '出院帶藥', opd: '最近一次門診處方' }, pick = sg.medDefault;
    var mw = h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '藥單來源' }));
    var opts = Object.keys(labels).filter(function (k) { return sg.meds[k] && sg.meds[k].captured; });
    if (!opts.length) mw.appendChild(h('p', { cls: 'muted', text: '書籤沒有讀到藥單。' }));
    else {
      if (opts.indexOf(pick) < 0) pick = opts[0];
      var segBox = h('div');
      var drawSeg = function () { clear(segBox).appendChild(seg(opts.map(function (k) { return { v: k, t: labels[k] + '（' + sg.meds[k].lines.length + '）' }; }), pick, function (k) { pick = k; drawSeg(); }, '', '藥單來源')); };
      drawSeg(); mw.appendChild(segBox);
      mw.appendChild(h('button', { cls: 'btn ghost', type: 'button', text: '放進用藥核對並比對', on: { click: function () { var L = sg.meds[pick].lines; if (!L.length) { toast(labels[pick] + '是空的'); return; } ctx.med(L.join('\n'), labels[pick]); } } }));
    }
    w.appendChild(mw);
    // 疑似疾病：按下即寫入（疑似不需確認權限；已確認走既有確認），之後重算本頁，評估建議依新疾病更新
    if (sg.diseases.length) {
      var conf = S.me.caps.indexOf('confirm_disease') >= 0;
      w.appendChild(h('h3', { text: '診斷建議（按下即記錄；評估建議會依疾病更新）' }));
      var ul = h('ul', { cls: 'list' });
      var reload = function () { toast('已記錄'); route(); };
      sg.diseases.forEach(function (d) {
        ul.appendChild(h('li', null, h('div', { cls: 'main' }, h('div', { cls: 't', text: dzName(d.id) }), h('div', { cls: 'muted', text: '依 ' + d.via })),
          h('button', { cls: 'btn quiet', type: 'button', text: '列為疑似', on: { click: function () { api('his.suspect', { personId: b.person.person_id, ids: [d.id], setting: b.setting }).then(reload).catch(function (e) { toast(e.message); }); } } }),
          conf ? h('button', { cls: 'btn quiet', type: 'button', text: '已確認', on: { click: function () { api('confirmDisease', { personId: b.person.person_id, items: [{ id: d.id, status: '已確認' }] }).then(reload).catch(function (e) { toast(e.message); }); } } }) : null));
      });
      w.appendChild(ul);
    }
    // 評估要素
    var mine = sg.elements.filter(function (x) { return x.mine; }), others = sg.elements.filter(function (x) { return !x.mine; });
    if (sg.elements.length) {
      w.appendChild(h('h3', { text: '評估建議' }));
      var el = h('ul', { cls: 'list' });
      mine.forEach(function (x) {
        var st = h('span', { cls: 'muted', text: x.same ? '　與目前紀錄相同' : '' });
        el.appendChild(h('li', { 'data-his': x.id }, h('div', { cls: 'main' }, h('div', { cls: 't', text: x.name + '：' + x.value }), h('div', { cls: 'muted', text: '依 ' + x.basis })), st,
          h('button', { cls: 'btn quiet', type: 'button', text: '採用', on: { click: function () { ctx.vals[x.id] = { value: x.value, src: 'HIS' }; st.textContent = '　已採用'; ctx.redraw(); } } }),
          h('button', { cls: 'btn quiet', type: 'button', text: '不採用', on: { click: function () { if (ctx.vals[x.id] && ctx.vals[x.id].src === 'HIS') delete ctx.vals[x.id]; st.textContent = '　不採用'; ctx.redraw(); } } })));
      });
      others.forEach(function (x) { el.appendChild(h('li', null, h('div', { cls: 'main' }, h('div', { cls: 't', text: x.name + '：' + x.value }), h('div', { cls: 'muted', text: '依 ' + x.basis + '；由 ' + x.filler.map(roleNm).join('、') + ' 填寫' })))); });
      w.appendChild(el);
    }
    var nd = sg.noData.filter(function (x) { return x.mine !== false; });
    if (nd.length) w.appendChild(h('details', null, h('summary', { text: '未帶入、須人工評估（' + nd.length + '）' }), h('ul', null, nd.map(function (x) { return h('li', { text: x.name + '：' + x.why }); }))));
    w.appendChild(h('button', { cls: 'btn quiet', type: 'button', text: '清除 MVAS 資料', on: { click: function () { hisClear('已清除'); route(); } } }));
    return w;
  }

  /* ================= v1.45.0 介面重構（設定 ui_flow＝v2 為預設；設定 v1 或個人「回舊版」可退回，並行兩週） =================
     原則：送出資料欄位與 v1 逐欄相同；只改呈現順序、分層與合併重複題。 */
  /* v1.51.0：三選一。個人可在「更多」改用上一版；v3 只在全院設定為 v3 時開放 */
  function uiFlow() { var g = (S.info && S.info.ui && S.info.ui.flow) || 'v2', me = ''; try { me = window.localStorage.getItem('ct.ui') || ''; } catch (e) { } if (g === 'v3') return g; /* 床邊流程開著時，每個人都用同一版：舊畫面看不到急救和停教的步驟 */ if (me === 'v1' || me === 'v2') return me; return g; }
  function uiV2() { return uiFlow() !== 'v1'; }
  function uiV3() { return uiFlow() === 'v3' && !!window.CTV3; }
  function uiGlobalV2() { return !(S.info && S.info.ui && S.info.ui.flow === 'v1'); }
  function setUi(v) { try { if (v) window.localStorage.setItem('ct.ui', v); else window.localStorage.removeItem('ct.ui'); } catch (e) { } chrome(); route(); }
  function moreTag(el) { if (el && el.setAttribute) el.setAttribute('data-more', '1'); return el; }
  /** P-07／P-08：焦點卡只留重點、求助、教回問句與結果；依據、常問、留言、回報收進「⋯」 */
  function slimCard(card, q, b, r) {
    var mv = Array.prototype.slice.call(card.children).filter(function (x) { return x.getAttribute && x.getAttribute('data-more') === '1'; });
    var by = todayPassedBy(b)[q.item_id];
    if (by) card.insertBefore(h('p', { cls: 'chip ok today-done', text: '今天' + by + '已教回通過；可只做確認' }), card.children[1] || null);
    if (!mv.length) return;
    var more = h('details', { cls: 'card-more' }, h('summary', { 'aria-label': '這張卡的依據、病人常問與留言', text: '⋯ 依據、常問、留言' }));
    mv.forEach(function (x) { x.removeAttribute('data-more'); more.appendChild(x); });
    card.appendChild(more);
  }
  /** P-11：今天他人已教回通過的項目（item_id → 職類名） */
  function todayPassedBy(b) { var m = {}; (b.today_others || []).forEach(function (o) { (o.passed || []).forEach(function (id) { if (!m[id]) m[id] = o.role; }); }); return m; }
  var FLOW_ORDER = {
    PH: ['meds', 'safety', 'needs', 'conflict', 'pq', 'summary', 'careplan'],
    RN: ['help', 'backlog', 'safety', 'conflict', 'needs', 'pq', 'summary', 'careplan'],
    MD: ['conflict', 'safety', 'careplan', 'needs', 'pq', 'summary', 'meds'],
    _: ['kit', 'summary', 'safety', 'conflict', 'needs', 'pq', 'careplan']
  };
  function flowOrder(role) { return FLOW_ORDER[role] || FLOW_ORDER._; }
  /** ① 看 的各區塊；無內容回 null（不渲染空區塊） */
  function lookBlock(key, b, d) {
    switch (key) {
      case 'meds': {
        var mp = medsPanel(b, d); mp.classList.add('look-meds');
        // v1.49.0 CT-B-03：同一藥物類別 2 項以上只提示，不下臨床判斷；可一鍵留給下一位處理
        var dupC = {}; b.meds.forEach(function (m) { if (m.med_class) (dupC[m.med_class] = dupC[m.med_class] || []).push(m.name); });
        Object.keys(dupC).filter(function (c) { return dupC[c].length >= 2; }).forEach(function (c) { mp.insertBefore(h('p', { cls: 'alert mid med-dup', role: 'note' }, '同類藥 ' + dupC[c].length + ' 項：' + dupC[c].join('、') + '。請確認是否為重複或交替使用。', h('button', { cls: 'btn quiet', type: 'button', text: '留給下一位處理', on: { click: function () { if ((d.residuals || []).length >= 3) { toast('最多 3 筆'); return; } d.residuals.push({ kind: '用藥相關', note: '同類藥 ' + dupC[c].length + ' 項並用，待確認', owner_role: 'PH', due_days: 7, severity: '一般', pcne_p: '', pcne_c: '', target: '' }); touch(); renderPatient($('app')); toast('已加到 ③ 留給下一位的問題'); } } })), mp.firstChild); });
        if (S.me.acting_role === 'PH') return mp;
        return h('details', { cls: 'panel look-meds-fold' }, h('summary', { text: '用藥（' + b.meds.length + '）：' + (b.meds.slice(0, 3).map(function (m) { return m.name; }).join('、') || '無') + (b.meds.length > 3 ? '…' : '') }), mp);
      }
      case 'safety': return safetyPanel(b);
      case 'conflict': {
        var cp = conflictPanels(b); if (!cp.length) return null;
        cp.forEach(function (pn) { var kids = Array.prototype.slice.call(pn.children), mid = kids.slice(2, kids.length - 1); if (mid.length < 2) return; var dt = h('details', { cls: 'conf-more' }, h('summary', { text: '成立條件、依據與單張用句' })); mid.forEach(function (x) { dt.appendChild(x); }); pn.insertBefore(dt, kids[kids.length - 1]); });
        return h('div', { cls: 'look-conflicts' }, cp);
      }
      case 'needs': {
        var L = [];
        (b.needs_data || []).forEach(function (n) {
          var parts = ['先補確認：' + n.name + '（' + (n.filler || []).map(roleNm).join('、') + (n.mine ? '，可由您在 ② 填' : '') + '）'];
          if (n.hold.length) parts.push('補齊前先不教：' + n.hold.map(function (x) { return x.core; }).join('、'));
          if (n.maybe.length) parts.push('補齊後才能判斷：' + n.maybe.map(function (x) { return x.core; }).join('、'));
          if (n.mine && !n.hold.length && !n.maybe.length) return;
          L.push(h('li', { 'data-needs': n.element_id, text: parts.join('；') }));
        });
        if (b.med_stale) L.push(h('li', { text: '用藥清單未核對或已逾期：類別卡照常顯示共通安全句，請先完成用藥核對' }));
        (b.held || []).forEach(function (x) { L.push(h('li', { text: x.name + '：' + (x.reasons || []).join('、') + '（' + x.behavior + '）' })); });
        return L.length ? h('div', { cls: 'panel look-needs' }, h('h3', { text: '待補資料（補齊前相關項目先不教）' }), h('ul', null, L)) : null;
      }
      case 'pq': return pqOpenPanel(b);
      case 'summary': return handoverSummary(b, true);
      case 'careplan': return carePlanPanel(b);
      case 'kit': return kitPanel(b);
      case 'backlog': return backlogPanel(b, false);
      case 'help': {
        var hq = b.queue.concat(b.alternatives || []).filter(function (x) { return x.item_id === 'HELP'; })[0];
        if (!hq) return null;
        return h('div', { cls: 'panel look-help' }, h('h3', { text: '求助與自我照護（病人要會的底線）' }), helpTiers({ l119: hq.l119 || [], led: hq.led || [], lday: hq.lday || [] }, null, true), h('p', { cls: 'hint', text: '教回在 ② 的「什麼時候要求助」卡。' }));
      }
    }
    return null;
  }
  function flowStatus(b, d) {
    var m = missing(b, d);
    var s1 = d.ack.length >= 4 && residualsDone(b, d), s3 = !!(d.continuity || d.notDone);
    var s2 = s1 && m.filter(function (x) { return x !== '承接確認'; }).length === 0;
    return [s1, s2, s3];
  }
  function stepper(b, d) {
    var st = flowStatus(b, d), names = ['① 看', '② 問與教', '③ 交付與收尾'];
    return h('nav', { cls: 'flow-steps noprint', 'aria-label': '病人頁步驟' }, names.map(function (n, i) {
      return h('button', { cls: 'flow-step-btn' + (st[i] ? ' done' : ''), type: 'button', 'aria-label': n + (st[i] ? '（已完成）' : ''), text: (st[i] ? '✓ ' : '') + n, on: { click: function () { var t = $('flow-' + (i + 1)); if (t) { t.scrollIntoView({ block: 'start' }); var f = t.querySelector('h2'); if (f) { f.setAttribute('tabindex', '-1'); f.focus({ preventScroll: true }); } } } } });
    }));
  }
  /** P-05：今天跟誰談（取代評估的「誰在場」）；加人＝新增學習者 */
  function talkWith(b, d) {
    var w = h('div', { cls: 'talk-with' }, h('span', { cls: 'lab', text: '今天跟誰談' }),
      seg(b.learners.map(function (l) { return { v: l.id, t: l.type + (l.title ? ' ' + l.title : '') + (l.literacy === '低' ? '（低識能）' : '') }; }), d.learnerIds, function (id) { var i = d.learnerIds.indexOf(id); if (i >= 0 && d.learnerIds.length > 1) d.learnerIds.splice(i, 1); else if (i < 0) d.learnerIds.push(id); touch(); recompute(); }, '', '在場學習者'));
    w.appendChild(learnerForm(b));
    return w;
  }
  /** P-11：今天他職類已做的事 */
  function othersToday(b) {
    var L = b.today_others || []; if (!L.length) return null;
    return h('p', { cls: 'alert info others-today', role: 'note', text: '今天已有：' + L.map(function (o) { return o.role + ' ' + o.time + (o.taught ? ' 教了 ' + o.taught + ' 項' + (o.passed.length ? '（通過 ' + o.passed.length + '）' : '') : ' 已接觸'); }).join('；') + '。他人今天已通過的項目，焦點卡會標示。' });
  }
  /** P-03：評估分層──必要置頂；已知與選填收合；成效追蹤另收；流程題一列 */
  function assessV2(b, d, locked) {
    var s = h('div', { cls: 'assess2' + (locked ? ' locked' : ''), 'aria-disabled': String(locked) });
    var must = h('div', { cls: 'assess-must' });
    if (b.place && b.place.lists_ready) { var pf = placeFields(b.setting, d, function () { touch(); renderSubmitBar(b, d); }, 'p'); if (pf) must.appendChild(pf); }
    if (!b.first) must.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '自上次以來的變化' }), seg(['無'].concat(S.info.enums.EVENTS), d.events.length ? d.events : ['無'], function (v) { if (v === '無') d.events = []; else { var i = d.events.indexOf(v); if (i >= 0) d.events.splice(i, 1); else d.events.push(v); } touch(); recompute(); renderPatient($('app')); }, '', '變化')));
    if (b.readmit_question) must.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '回家後沒做到的原因' }), seg(S.info.enums.READMIT_BARRIER, d.readmitBarrier, function (v) { d.readmitBarrier = v; touch(); renderPatient($('app')); }, '', '再入院障礙')));
    b.pending_commits.forEach(function (c) {
      var k = c.learner_id + '|' + c.item_id, f = d.followups[k] || {};
      must.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '上次承諾：「' + c.text + '」做到了嗎' }), seg(S.info.enums.COMMIT_STATUS, f.status, function (v) { d.followups[k] = { learner_id: c.learner_id, item_id: c.item_id, status: v, barrier: f.barrier }; touch(); renderPatient($('app')); }, '', '承諾追問'),
        f.status === '沒做' ? seg(S.info.enums.BARRIER, f.barrier, function (v) { f.barrier = v; d.followups[k] = Object.assign({ learner_id: c.learner_id, item_id: c.item_id, status: '沒做' }, f, { barrier: v }); renderPatient($('app')); }, '', '障礙') : null));
    });
    var mineAll = b.elements_bedside.filter(function (e) { return e.mine && (e.due || d.elements[e.id] !== undefined); });
    var req = mineAll.filter(function (e) { return e.required && !e.outcome; }), opt = mineAll.filter(function (e) { return !e.required && !e.outcome; }), track = mineAll.filter(function (e) { return e.outcome; });
    req.forEach(function (e) { must.appendChild(elementField(e, d.elements, function () { touch(); recompute(); })); });
    if (!must.children.length) must.appendChild(h('p', { cls: 'muted', text: '本次沒有必答的評估。有變化再填下方選填。' }));
    s.appendChild(must);
    // 流程題一列（預設「一般」）；安全內容不因此減少
    var commHard = d.communication && d.communication !== '無困難';
    var cond = h('details', { cls: 'assess-cond', open: commHard || null }, h('summary', { text: '這次的條件：溝通「' + d.communication + '」｜時間「' + d.time + '」｜想知道「' + d.curiosity + '」（有不同再改）' }),
      h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '溝通' }), seg(S.info.enums.COMMUNICATION, d.communication, function (v) { d.communication = v; touch(); renderPatient($('app')); }, '', '溝通')),
      h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '可用時間' }), seg(S.info.enums.TIME, d.time, function (v) { d.time = v; touch(); recompute(); }, '', '時間')),
      h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '想知道多少' }), seg(S.info.enums.CURIOSITY, d.curiosity, function (v) { d.curiosity = v; touch(); recompute(); }, '', '求知慾'), h('div', { cls: 'hint', text: '安全相關內容不會因此減少。' })));
    if (d.quick) return s;
    s.appendChild(cond);
    // P-06：「主要問題」與「最想談」合併為一題；主要問題沿用預設（由焦點卡決定）
    var topics = uniqTopics(b);
    if (topics.length) s.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '病人今天最想知道什麼（選填）' }), seg(topics, d.wanted, function (v) { d.wanted = d.wanted === v ? '' : v; touch(); recompute(); }, '', '最想談')));
    var known = [];
    if (b.bed && b.bed.show) {
      var bed = h('input', { type: 'text', id: 'bedno', maxlength: '8', value: d.bed, autocomplete: 'off', inputmode: 'text', pattern: '[A-Za-z0-9-]{1,8}', title: '只填英數字與「-」', on: { input: function () { bed.value = bed.value.replace(/[^A-Za-z0-9-]/g, '').toUpperCase(); d.bed = bed.value.trim(); } } });
      known.push(h('div', { cls: 'field' }, h('label', { for: 'bedno', text: '床號（選填）' }), bed, h('div', { cls: 'hint', text: b.bed.readmit ? '再次入院，請重新填床號。' : (b.bed.carried ? '沿用本次住院的床號；轉床請直接改。' : '只填床號，不要填姓名或病歷號。') })));
    }
    opt.forEach(function (e) { known.push(elementField(e, d.elements, function () { touch(); recompute(); })); });
    var others = b.elements_bedside.filter(function (e) { return !e.mine && e.current; });
    if (others.length) known.push(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '其他職類填的評估（' + others.length + '）' }), h('ul', null, others.map(function (e) { return h('li', null, e.name + '：' + e.current.value + '（' + roleNm(e.current.by_role) + '）', h('button', { cls: 'btn quiet', type: 'button', text: '我觀察到不同', on: { click: function () { var note = prompt('您觀察到什麼不同？（80 字內）'); if (note) api('disagree', { personId: b.person.person_id, elementId: e.id, note: note }).then(function () { toast('已送給' + e.filler.join('、') + '處理'); }).catch(fail); } } })); }))));
    if (known.length) s.appendChild(h('details', { cls: 'assess-known' }, h('summary', { text: '已知與選填（' + known.length + '）' }), known));
    if (track.length) s.appendChild(h('details', { cls: 'assess-track' }, h('summary', { text: '成效追蹤（基線或追蹤時點，可略過；' + track.length + '）' }), track.map(function (e) { return elementField(e, d.elements, function () { touch(); recompute(); }); })));
    return s;
  }
  function focusV2(b, d, locked) {
    var s = h('div', { cls: 'focus2' + (locked ? ' locked' : '') });
    var info = [b.stage + '｜本次上限 ' + b.N + ' 項（安全級另計）'];
    if (b.daily.hit) info.push('今日已教 ' + b.daily.taught_today + ' 項，已達每日總量，新項目改為確認');
    if (b.deferred_safety) info.push('另有 ' + b.deferred_safety + ' 項安全級排到下次');
    if (b.out_of_scope) info.push('其他疾病待教 ' + b.out_of_scope + ' 項，可轉介');
    s.appendChild(h('p', { cls: 'muted', text: info.join('；') }));
    if (b.no_new) s.appendChild(h('p', { cls: 'alert info', text: '本次沒有新項目：做確認、給回饋、回答病人的問題即可。' }));
    if (b.backlog.split_hint) s.appendChild(h('p', { cls: 'alert mid', text: '生存必需待教 ' + b.backlog.by_grade['生存必需'] + ' 項，超過單次上限，建議在 ③ 選「交給其他同仁」或「轉介」分給其他同仁。' }));
    if (b.continuation) s.appendChild(h('p', { cls: 'alert info', role: 'note', text: '延續前一班：' + b.continuation.role + ' ' + String(b.continuation.ts).slice(11, 16) + ' 已完成指導；本班只做確認與新變化' + (b.continuation.skipped ? '（略過 ' + b.continuation.skipped + ' 項前一班已通過者）' : '') + '。' }));
    var shownQ = d.quick ? b.queue.filter(quickEssential) : b.queue.concat(d.added);
    S._activeCard = (shownQ.filter(function (q) { var r0 = d.results[q.learner_id + '|' + q.item_id]; return !(r0 && r0.tb_result); })[0] || {});
    S._activeCard = S._activeCard.item_id ? S._activeCard.learner_id + '|' + S._activeCard.item_id : '';
    shownQ.forEach(function (q) { s.appendChild(focusCard(q, b, d)); });
    // v1.49.0 CT-E-04：沒有可教項目時明說原因與可做的事（實測五個職類焦點為零卻只顯示上限）
    if (!shownQ.length) s.appendChild(h('p', { cls: 'alert info empty-focus', role: 'note', text: '目前沒有您職類可教的已核准項目。可以做評估、回答病人的問題，或在 ③ 轉介；需要的內容可在「說法不一致」或異常通報回報。' }));
    var alts = b.alternatives.filter(function (a) { return !d.added.some(function (x) { return x.item_id === a.item_id && x.learner_id === a.learner_id; }); });
    var proxy = (b.proxy || []).filter(function (q) { return !d.added.some(function (x) { return x.item_id === q.item_id && x.learner_id === q.learner_id; }); });
    if (!d.quick && (alts.length || proxy.length)) {
      var add = h('details', { cls: 'add-more' }, h('summary', { text: '加選其他項目（' + (alts.length + proxy.length) + '）' }));
      if (alts.length) add.appendChild(h('ul', { cls: 'list' }, alts.map(function (a) {
        return h('li', null, ladder(a.current_level, a.target), h('div', { cls: 'main' }, h('div', { cls: 't', text: a.core }), h('div', { cls: 'muted', text: a.grade + '｜' + a.cat + (a.reasons.length ? '｜' + a.reasons.join('、') : '') })),
          h('button', { cls: 'btn quiet', type: 'button', text: '加選', on: { click: function () { api('recomputeQueue', { personId: b.person.person_id, setting: b.setting, learnerIds: d.learnerIds, curiosity: d.curiosity, time: d.time, primary: d.primary, wanted: a.topic_id }).then(function (nb) { var full = nb.queue.concat(nb.alternatives).filter(function (x) { return x.item_id === a.item_id; })[0]; d.added.push(full && full.variant !== undefined ? full : a); touch(); renderPatient($('app')); }).catch(fail); } } }),
          a.current_level < 2 ? h('button', { cls: 'btn quiet', type: 'button', text: '直接教回', title: '病人已在別處學會：直接做教回，通過即登記，最多到「會做」', on: { click: function () { d.added.push(Object.assign({}, a, { direct: true })); touch(); renderPatient($('app')); } } }) : null);
      })));
      if (proxy.length) add.appendChild(h('div', { cls: 'inline' }, h('span', { cls: 'lab', text: '可代講（只到「知道」，送出後自動轉介主責職類）' }), proxy.map(function (q) { return h('button', { cls: 'btn quiet', type: 'button', text: '代講：' + q.core, on: { click: function () { d.added.push(q); touch(); renderPatient($('app')); } } }); })));
      s.appendChild(add);
    }
    if (isChanged(b, d) && !d.quickOverride) s.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '您改選了系統建議，請點理由' }), seg(S.info.enums.OVERRIDE, d.overrideReason, function (v) { d.overrideReason = v; renderPatient($('app')); }, '', '改選理由')));
    return s;
  }
  /** P-04：單一「接下來」──取代「還會再見到嗎」「接續安排」「下次建議職類」「轉介勾選」「交班」五處；送出欄位不變（前端對映） */
  var NEXT_MAP = { '我會再見': { continuity: '下次見面', certainty: '已約下次' }, '交給其他同仁': { continuity: '交班', certainty: '不確定' }, '轉介': { continuity: '轉介', certainty: '不確定' }, '結案': { continuity: '結案', certainty: '最後一次' } };
  function nextKey(d) { var k = null; Object.keys(NEXT_MAP).forEach(function (x) { if (NEXT_MAP[x].continuity === d.continuity) k = x; }); return k; }
  function wrapV2(b, d, locked) {
    var s = h('div', { cls: 'wrap2' + (locked ? ' locked' : '') });
    var cur = nextKey(d);
    s.appendChild(h('div', { cls: 'field next-one' }, h('span', { cls: 'lab', text: '接下來' }),
      seg(Object.keys(NEXT_MAP), cur, function (v) { if (cur === v) { d.continuity = ''; } else { d.continuity = NEXT_MAP[v].continuity; d.certainty = NEXT_MAP[v].certainty; } touch(); recompute(); renderPatient($('app')); }, '', '接下來'),
      h('div', { cls: 'hint', text: cur ? '' : (needNext(d) ? '有未通過的項目或留給下一位的問題，請選一項。' : '選一項；沒選也能送出。') + '系統目前以「' + (d.certainty || b.certainty || '不確定') + '」決定單張要交付多少。' })));
    if (cur === '我會再見') s.appendChild(apptForm(b, d));
    if (cur === '交給其他同仁') {
      s.appendChild(h('div', { cls: 'field' }, h('span', { cls: 'lab', text: '交給哪個職類（必選）' }), seg(S.info.roles.map(function (r) { return { v: r.id, t: r.name }; }), d.nextRoles, function (v) { var i = d.nextRoles.indexOf(v); if (i >= 0) d.nextRoles.splice(i, 1); else d.nextRoles.push(v); renderPatient($('app')); }, '', '下次職類')));
      s.appendChild(handoffForm(b));
    }
    if (cur === '轉介') {
      if (!b.others.length) s.appendChild(h('p', { cls: 'muted', text: '目前沒有其他職類待談的項目。' }));
      b.others.forEach(function (o) {
        var on = d.refer.some(function (r) { return r.to_role === o.role; });
        s.appendChild(h('label', { cls: 'chk' }, h('input', { type: 'checkbox', checked: on, on: { change: function (e) { if (e.target.checked) d.refer.push({ to_role: o.role, reason: '需專業深度' }); else d.refer = d.refer.filter(function (r) { return r.to_role !== o.role; }); } } }), '轉介' + o.role_name + '（' + o.count + ' 項：' + o.titles.join('、') + (o.last ? '｜上次 ' + o.last : '｜近期無接觸') + '）'));
      });
    }
    if (cur === '結案') s.appendChild(h('p', { cls: 'hint', text: '最後一次：出院時承接包會自動交給下一位；生存必需未教回者送出後自動開保底待辦。' }));
    // P-10：單張預覽（取代「交付」段）；生存必需鎖定不可取消
    if (b.deliver && b.deliver.length) {
      var pv = h('div', { cls: 'panel deliver-preview' }, h('h3', { text: '單張「帶回家看的」會印這些' }), h('p', { id: 'dl-lock', cls: 'hint', text: '🔒 生存必需一定印，只交付不算安全底線完成。其餘取消勾選即不印。' }));
      var seen = {};
      b.deliver.forEach(function (x) {
        var k = x.learner_id + '|' + x.item_id; if (seen[k]) return; seen[k] = 1;
        pv.appendChild(h('label', { cls: 'chk deliver-row' }, h('input', { type: 'checkbox', checked: x.locked ? true : !d.deliverSkip[k], disabled: x.locked ? true : null, 'aria-describedby': x.locked ? 'dl-lock' : null, on: { change: function (e) { if (e.target.checked) delete d.deliverSkip[k]; else d.deliverSkip[k] = 1; } } }),
          h('span', null, (x.locked ? '🔒 ' : '') + x.core, h('span', { cls: 'muted', text: '｜' + x.learner + (x.absent ? '｜學習者不在場，印照顧者版' : '') + (x.exhausted ? '｜已交付 ' + x.times + ' 次仍未確認，送出即開保底待辦' : x.needFallback ? '｜送出即開保底待辦' : '') }))));
      });
      s.appendChild(pv);
    }
    var mwb = medWrapBlock(b, d); if (mwb) s.appendChild(mwb);
    s.appendChild(residualForm(b, d));
    var note = h('input', { type: 'text', id: 'nnote', maxlength: '80', value: d.nextNote, list: 'nnote-list', on: { input: function () { d.nextNote = note.value; } } });
    var NOTE_PICKS = ['生存必需還沒教回，請先問教回問句', '病人想多了解用藥，請藥師接續', '照顧者下次才會在場，請對照顧者再講一次', '已約回診，請確認病人帶藥袋', '病人很累，今天只講了求助'];
    s.appendChild(h('div', { cls: 'field' }, h('label', { for: 'nnote', text: '給下一位的一句話（選填，補充用；要人處理的請用上方「留給下一位的問題」）' }), note, h('datalist', { id: 'nnote-list' }, NOTE_PICKS.map(function (x) { return h('option', { value: x }); }))));
    if (b.zero_teach) s.appendChild(h('button', { cls: 'btn quiet', type: 'button', text: '本次只做評估或轉介', on: { click: function () { b.queue.concat(d.added).forEach(function (q) { var r = d.results[q.learner_id + '|' + q.item_id]; if (r && !r.tb_result) r.tb_result = '未處理'; }); d.zeroTeach = true; touch(); renderPatient($('app')); } } }));
    s.appendChild(h('details', { cls: 'not-done', open: d.notDone ? true : null }, h('summary', { text: '今天無法進行？' }), seg(S.info.enums.NOT_DONE, d.notDone, function (v) { d.notDone = d.notDone === v ? '' : v; renderPatient($('app')); renderSubmitBar(b, d); }, '', '未能進行'), h('div', { cls: 'hint', text: '選了就只記錄這次未能進行，不算教學未通過，下次排序不受影響。' })));
    return s;
  }
  /** 更多抽屜：對話串、交班紀錄、學習紀錄、地圖等低頻資訊（不在床邊主流程） */
  function drawerV2(b, d) {
    var dr = h('section', { cls: 'pdrawer', id: 'pdrawer', 'aria-labelledby': 'pdrawer-h' }, h('h2', { id: 'pdrawer-h', text: '更多資料與工具' }));
    dr.appendChild(threadPanel(b));
    var add = function (title, node) { if (node) dr.appendChild(h('details', { cls: 'panel' }, h('summary', { text: title }), node)); };
    var cp = carePanel(b); if (cp) add('照護設定', cp);
    if (flowOrder(S.me.acting_role).indexOf('kit') < 0) { var kp = kitPanel(b); if (kp) dr.appendChild(kp); }
    if (flowOrder(S.me.acting_role).indexOf('meds') < 0) add('用藥（' + b.meds.length + '）', medsPanel(b, d));
    if (b.decisions.length) dr.appendChild(sdmPanel(b));
    var side = h('div'); renderSideRest(side, b, d); Array.prototype.slice.call(side.children).forEach(function (x) { dr.appendChild(x); });
    var tl = h('details', { cls: 'panel timeline' }, h('summary', { text: '處理歷程（誰、何時、做了什麼）' }));
    tl.addEventListener('toggle', function () {
      if (!tl.open || tl.dataset.loaded) return; tl.dataset.loaded = '1';
      var box = h('div', null, h('p', { cls: 'muted', text: '讀取中…' })); tl.appendChild(box);
      api('patient.timeline', { personId: b.person.person_id }).then(function (x) { clear(box).appendChild(x.events.length ? h('ol', { cls: 'tl-list' }, x.events.map(function (e) { return h('li', null, h('span', { cls: 'muted nw', text: String(e.ts).slice(0, 16).replace('T', ' ') + '｜' + (e.role || '') + '｜' + e.kind + '　' }), e.text); })) : h('p', { cls: 'muted', text: '還沒有紀錄。' })); }).catch(function (e) { fail(e, box); });
    });
    dr.appendChild(tl);
    dr.appendChild(h('p', { cls: 'muted' }, '畫面版本：新版流程。', h('button', { cls: 'btn quiet', type: 'button', 'data-read': '1', text: '改用舊版畫面', on: { click: function () { setUi('v1'); } } })));
    return dr;
  }
  /** 側欄中不在主流程的其餘區塊（照 v1 順序；已在 ① 看 或抽屜他處者略過） */
  function renderSideRest(side, b, d) {
    if (b.fallback && b.fallback.length) side.appendChild(h('details', { cls: 'panel' }, h('summary', { text: '保底中的項目（' + b.fallback.length + '）' }), h('ul', null, b.fallback.map(function (f) {
      var li = h('li', null, h('div', { text: f.core }), h('div', { cls: 'muted', text: ((f.kind || '轉介') === '保底' ? '保底待辦，' + f.since + ' 開立' : (f.kind || '轉介') + '給' + f.from_role + '，' + f.since + ' 起') + (f.overdue ? '，逾期 ' + f.overdue + ' 天' : '') + '未接手' }));
      if (f.task && f.task_role === S.me.acting_role) li.appendChild(h('div', { cls: 'inline' }, ['承接', '完成'].map(function (a) { return h('button', { cls: 'btn quiet', type: 'button', text: a === '承接' ? '已聯絡，由我接手' : '已處理，結案', on: { click: function () { api('handoffRespond', { taskId: f.task, action: a }).then(function () { toast(a === '承接' ? '已接手' : '已結案'); S.b = null; route(); }).catch(fail); } } }); })));
      return li;
    }))));
    if (b.appts && (b.appts.upcoming.length || b.appts.recent.length)) side.appendChild(apptSidePanel(b));
    if ((b.handouts || []).length) { var rvb = h('div'); side.appendChild(h('details', { cls: 'panel' }, h('summary', { text: '最近的單張（' + b.handouts.length + '）' }), h('ul', { cls: 'list' }, b.handouts.map(function (x) { return h('li', null, h('div', { cls: 'main', text: x.date + ' ' + x.role + (x.rev > 1 ? '｜第 ' + x.rev + ' 版' : '') + (x.revised ? '｜已有修訂版（' + x.revised + '）' : '') }), x.revised ? null : h('button', { cls: 'btn quiet', type: 'button', text: '另開修訂版', on: { click: function () { reviseFlow(b.person.person_id, x.id, rvb); } } })); })), rvb)); }
    if (b.learning_panel && b.learning_panel.length) side.appendChild(h('details', { cls: 'panel' }, h('summary', { text: '學習紀錄（' + b.learning_panel.length + '）' }), stackTable(rtable(['學習者', '項目', '層級', '教的人', '確認的人', '再確認'], b.learning_panel.map(function (x) {
      return h('tr', null, h('td', { text: x.learner }), h('td', { text: x.core }), h('td', { text: (LV[x.level] || x.level) + (x.last_result ? '｜' + x.last_result : '') }), h('td', { text: x.taught_by ? roleNm(x.taught_by) + ' ' + String(x.taught_ts).slice(0, 10) : '—' }), h('td', { text: x.confirmed_by ? roleNm(x.confirmed_by) + ' ' + String(x.confirmed_ts).slice(0, 10) : '—' }), h('td', { text: x.recheck || '—' }));
    })))));
    if (b.facts && b.facts.length) side.appendChild(h('details', { cls: 'panel' }, h('summary', { text: '資料來源與時效（' + b.facts.length + '）' }), h('ul', { cls: 'list' }, b.facts.map(function (f) { return h('li', null, h('span', { cls: 'chip ' + (f.cls === '專業確認' ? 'ok' : 'warn'), text: f.cls }), ' ' + f.kind + '｜' + f.label + '：' + f.value + (f.stale ? '｜清單已過期' : '')); }))));
    if (b.care_map.length) side.appendChild(h('details', { cls: 'panel' }, h('summary', { text: '全人照護地圖（' + b.care_map.length + '）' }), h('ul', null, b.care_map.slice(0, 30).map(function (c) { return h('li', null, h('span', { text: (c.core || c.topic || c.title) + (c.learner && c.learner !== '本人' ? '（' + c.learner + '）' : '') }), h('span', { cls: 'muted nw', text: '｜' + (LV[c.L] || c.L) + (c.last_role ? '｜' + roleNm(c.last_role) + ' ' + (c.last || '') : '') })); }))));
    if (flowOrder(S.me.acting_role).indexOf('backlog') < 0) side.appendChild(h('details', { cls: 'panel' }, h('summary', { text: '待教量（生存必需 ' + b.backlog.by_grade['生存必需'] + '）' }), backlogPanel(b, false)));
    if (b.goals.length) side.appendChild(h('details', { cls: 'panel' }, h('summary', { text: '目標（' + b.goals.length + '）' }), b.goals.map(function (g) { return h('div', { text: g.param + '：' + (g.conflict ? (g.blocked_by ? '數值目標暫停顯示，等待共病衝突裁決' : '目標待醫師決定') : g.text) }); })));
    if (S.me.scope[0] !== 'ALL') S.me.scope.forEach(function (dz) {
      if (!b.diseases.some(function (x) { return x.id === dz && x.status === '已確認'; })) return;
      var mine = b.specialist.some(function (s) { return s.disease === dz && s.person === S.me.person_id; });
      side.appendChild(h('button', { cls: 'btn ghost', type: 'button', text: (mine ? '釋出' : '專責收案：') + dzName(dz), on: { click: function () { api('claim', { personId: b.person.person_id, diseaseId: dz, release: mine }).then(function (nb) { S.b = nb; renderPatient($('app')); }).catch(fail); } } }));
    });
    if (b.specialist.length) side.appendChild(h('p', { cls: 'muted', text: '專責：' + b.specialist.map(function (s) { return dzName(s.disease) + ' ' + s.name; }).join('、') }));
    if (b.notes.length) side.appendChild(h('details', { cls: 'panel' }, h('summary', { text: '交接留言（' + b.notes.length + '）' }), b.notes.map(function (x) { return h('div', { text: x.ts.slice(0, 10) + ' ' + x.role + '：' + x.text }); })));
    side.appendChild(h('details', { cls: 'panel' }, h('summary', { text: '異常通報（內容錯誤、與醫囑不符）' }), incidentForm({ personId: b.person.person_id })));
  }
  /** P-01：三步流程 ①看 ②問與教 ③交付與收尾；步驟條固定於頂部 */
  function renderPatientV2(app, b, d) {
    document.body.classList.add('v2');
    var ri = roundIndex(b.person.person_id);
    if (ri >= 0) app.appendChild(h('p', { cls: 'alert info round-progress', role: 'status', text: '巡房：第 ' + (ri + 1) + ' 位／共 ' + S.round.list.length + ' 位' + (b.bed && b.bed.value ? '｜' + b.bed.value + '床' : '') }));
    var pqo = pqOutBanner(b.person.person_id); if (pqo) app.appendChild(pqo);
    var v3 = uiV3();
    if (v3) app.appendChild(h('p', { cls: 'v3-back' }, h('a', { href: '#/p/' + b.person.person_id, text: '回病人' }), h('span', { cls: 'muted', text: '這一頁只查資料、填評估、核對用藥。教學和送出在病人頁。' })));
    app.appendChild(ptitle(b));
    if (b.v3 && b.v3.banner) app.appendChild(h('div', { cls: 'alert ' + (b.v3.red ? 'high' : 'mid') + ' v3-banner', role: 'alert', text: b.v3.banner }));
    var unread = (b.messages_for_me || []).length;
    app.appendChild(h('div', { cls: 'pv-toggle phead-tools' },
      h('button', { cls: 'btn quiet', type: 'button', id: 'pvon', text: '給病人看', 'aria-label': '切換到給病人看的畫面', on: { click: function () { S.pview = b.person.person_id; S.pvScroll = window.scrollY; renderPatient($('app')); window.scrollTo(0, 0); } } }),
      h('button', { cls: 'btn quiet', type: 'button', id: 'pmsg', 'data-read': '1', text: '留言' + (unread ? '（' + unread + '）' : ''), on: { click: function () { var t = $('thread') || $('pdrawer'); if (t) t.scrollIntoView({ block: 'start' }); } } }),
      h('button', { cls: 'btn quiet', type: 'button', id: 'pmore', 'data-read': '1', text: '更多', on: { click: function () { var t = $('pdrawer'); if (t) t.scrollIntoView({ block: 'start' }); } } })));
    if (b.unsigned_preview && b.unsigned_preview.unsigned) app.appendChild(h('p', { cls: 'alert mid unsigned-preview', role: 'note', text: '演練預覽：本頁 ' + b.unsigned_preview.total + ' 個項目中 ' + b.unsigned_preview.unsigned + ' 個尚未簽核。正式上線時，未簽核項目不會出現。' }));
    app.appendChild(talkWith(b, d));
    var ot = othersToday(b); if (ot) app.appendChild(ot);
    if (d.resume) app.appendChild(h('div', { cls: 'alert info resume', role: 'region', 'aria-label': '未送出的接觸' },
      h('span', { text: '有一筆上次未送出的接觸（' + new Date(d.resume.ts).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' }) + '）。要繼續嗎？' }),
      h('button', { cls: 'btn', type: 'button', text: '繼續上次', on: { click: function () { S.draft = restoreDraft(b, d.resume); recompute(); renderPatient($('app')); } } }),
      h('button', { cls: 'btn quiet', type: 'button', text: '重新開始', on: { click: function () { dropDraft(b.person.person_id); delete d.resume; renderPatient($('app')); } } })));
    if (d.restored) app.appendChild(h('p', { cls: 'alert ' + (d.restored.dropped ? 'mid' : 'info'), role: 'status', text: d.restored.dropped ? '已接續上次的紀錄。名單已由他人更新，' + d.restored.dropped + ' 項不在目前名單上，已略過；其餘保留。' : '已接續上次的紀錄。' }));
    // v1.49.0 CT-G-01／G-02：快速紀錄（首次接觸、出院、最後一次一律完整）
    var quickOk = !b.first && b.setting !== '出院' && (d.certainty || b.certainty) !== '最後一次';
    if (!quickOk && d.quick) quickToggle(b, d, false);
    if (!v3) app.appendChild(h('div', { cls: 'quick-bar inline' }, quickOk ? h('button', { cls: 'btn ' + (d.quick ? '' : 'quiet'), type: 'button', 'aria-pressed': String(!!d.quick), text: d.quick ? '快速紀錄中（按此回完整紀錄）' : '改用快速紀錄', on: { click: function () { quickToggle(b, d, !d.quick); touch(); renderPatient($('app')); } } }) : null,
      h('span', { cls: 'hint', text: quickOk ? (d.quick ? '只留：上一位的問題、安全與生存必需教回、留給下一位的問題、接下來。其餘本次不教，下次排入。' : '門診趕時間可用；安全與生存必需不會減少。') : '首次接觸、出院與最後一次一律完整紀錄。' })));
    if (d.quick) quickApply(b, d);
    if (!v3) app.appendChild(stepper(b, d));
    var ackDone = d.ack.length >= 4 && residualsDone(b, d), st = flowStatus(b, d);
    var sec = function (n, title, sub) { return h('section', { cls: 'flow-step' + (!v3 && st[n - 1] ? ' done' : ''), id: 'flow-' + n, 'aria-labelledby': 'flow-h' + n }, h('h2', { id: 'flow-h' + n, text: title }), sub ? h('p', { cls: 'muted flow-sub', text: sub } ) : null); };
    var s1 = sec(1, '① 看', '先看這些，再到床邊。'); app.appendChild(s1);
    flowOrder(S.me.acting_role).forEach(function (k) { var n = lookBlock(k, b, d); if (n) s1.appendChild(n); });
    if (v3) { /* 新版：接手四段、上一位的問題、教學、送出都只在病人頁，這裡不放第二套 */
      var a3 = sec(2, '② 評估', '填的內容會留著，跟病人頁「送出」一起存。'); a3.appendChild(assessV2(b, d, false)); app.appendChild(a3);
      app.appendChild(drawerV2(b, d));
      app.appendChild(h('p', { cls: 'v3-goback' }, h('a', { cls: 'btn', href: '#/p/' + b.person.person_id, text: '填好了，回病人頁' })));
      saveDraft(); return;
    }
    if (b.handover) s1.appendChild(stepHandover('', b, d));
    else if ((b.residuals || []).length) s1.appendChild(residualAckBlock(b, d));
    var s2 = sec(2, '② 問與教', ackDone ? '' : '先在 ① 按「四段都看過了」' + ((b.residuals || []).length ? '並處置上一位留下的問題' : '') + '才能開始。'); app.appendChild(s2);
    s2.appendChild(assessV2(b, d, !ackDone));
    s2.appendChild(focusV2(b, d, !ackDone));
    var s3 = sec(3, '③ 交付與收尾'); app.appendChild(s3);
    s3.appendChild(wrapV2(b, d, !ackDone));
    if (!d.quick) app.appendChild(drawerV2(b, d));
    renderSubmitBar(b, d);
    saveDraft();
  }
  /* ---------- N-01：主導覽 4 項（今日｜訊息｜成效｜更多）；手機改底部分頁列；舊網址全部保留 ---------- */
  function chromeNavV2(nav) {
    var me = S.me;
    var items = uiV3() ? [['#/', '今日'], ['#/ward', '病房'], ['#/groups', '訊息'], ['#/dash', '成效']] : [['#/', '今日'], ['#/groups', '訊息'], ['#/dash', '成效']];
    items.forEach(function (x) { nav.appendChild(h('a', { href: x[0], cls: 'nav-1' }, x[1], h('span', { cls: 'badge', 'data-badge': x[0], hidden: true }))); });
    var more = uiV3() ? [['#/drug', '藥品手冊'], ['#/notes', '本班病歷'], ['#/cal', '行事曆']].concat(me.acting_role === 'PH' ? [['#/hb', '手冊更新確認']] : [], S.info.his && S.info.his.enabled ? [['#/his', 'MVAS 帶入']] : [], [['#/me', '我的']]) : [['#/me', '我的']];
    if (me.novice || me.permission !== 'L1') more.push(['#/teach', '教學']);
    if (me.permission !== 'L1') more.push(['#/roster', '名單']);
    if (me.permission !== 'L1') more.push(['#/outcome', '成效與維護']);
    if (me.permission === 'L3') more.push(['#/admin', '系統']);
    if (me.sign_scope && me.sign_scope.length) more.push(['#/sign', '簽核確認']);
    var menu = h('div', { id: 'navmenu', cls: 'nav-menu', hidden: true }, more.map(function (x) { return h('a', { href: x[0], on: { click: function () { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); } } }, x[1]); }),
      uiV3() ? null : h('button', { cls: 'btn quiet', type: 'button', 'data-read': '1', text: '改用舊版畫面', on: { click: function () { menu.hidden = true; setUi('v1'); } } }),
      !uiV3() && S.info.ui && S.info.ui.flow === 'v3' ? h('button', { cls: 'btn quiet', type: 'button', 'data-read': '1', text: '改回新版畫面', on: { click: function () { menu.hidden = true; setUi(''); } } }) : null);
    var btn = h('button', { id: 'navmore', cls: 'nav-more2', type: 'button', 'aria-expanded': 'false', 'aria-controls': 'navmenu', text: '更多', on: { click: function () { menu.hidden = !menu.hidden; btn.setAttribute('aria-expanded', String(!menu.hidden)); } } });
    // v1.46.0 D16：Esc 與點外部關閉，焦點回到按鈕
    if (!S._navDismiss) { S._navDismiss = true; document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { var mm = $('navmenu'), bb = $('navmore'); if (mm && !mm.hidden) { mm.hidden = true; if (bb) { bb.setAttribute('aria-expanded', 'false'); bb.focus(); } } } }); document.addEventListener('click', function (e) { var mm = $('navmenu'), bb = $('navmore'); if (mm && !mm.hidden && !mm.contains(e.target) && e.target !== bb) { mm.hidden = true; if (bb) bb.setAttribute('aria-expanded', 'false'); } }); }
    nav.appendChild(h('div', { cls: 'nav-more-wrap' }, btn, menu));
  }
  var TODAY_TABS = [['#/', '名單'], ['#/cal', '行事曆'], ['#/notes', '本班病歷']];
  function todayTabs(app) {
    if (!uiV2()) return;
    var cur = location.hash.split('/').slice(0, 2).join('/') || '#/'; if (cur === '#') cur = '#/';
    var tabs = TODAY_TABS.slice(); if (S.info.his && S.info.his.enabled) tabs.push(['#/his', 'MVAS 帶入']);
    app.insertBefore(h('nav', { cls: 'today-tabs', 'aria-label': '今日分頁' }, tabs.map(function (t) { return h('a', { href: t[0], 'aria-current': t[0] === cur ? 'page' : null, text: t[1] }); })), app.firstChild);
  }
  /** T-01：單一入口──病歷號＋出生年即開啟；查無同框提示建檔；貼多筆為次要 */
  function quickOpen(left, createParent) {
    var box = h('section', { cls: 'panel quick-open' }, h('h2', { text: '找病人' }));
    var mrn = h('input', { type: 'text', id: 'qmrn', autocomplete: 'off', 'aria-label': '病歷號' }), by = h('input', { type: 'text', id: 'qby', inputmode: 'numeric', maxlength: '4', 'aria-label': '出生年（西元）' });
    var msg = h('div', { 'aria-live': 'polite' });
    var go = function () {
      clear(msg);
      api('openPatient', { mrn: mrn.value, birthYear: by.value, setting: '' }).then(function (b) {
        if (!b.found && !b.person) { msg.appendChild(h('p', { cls: 'alert mid' }, '查無此病人。', h('button', { cls: 'btn', type: 'button', text: '用這組資料建檔', on: { click: function () { createForm(createParent, { mrn: mrn.value, by: by.value }); } } }))); return; }
        S.b = b; S.draft = null; location.hash = '#/p/' + b.person.person_id;
      }).catch(function (e) { msg.appendChild(h('p', { cls: 'err', role: 'alert', text: e.message })); });
    };
    [mrn, by].forEach(function (x) { x.addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); }); });
    box.appendChild(h('div', { cls: 'inline quick-row' }, h('div', { cls: 'field' }, h('label', { for: 'qmrn', text: '病歷號' }), mrn), h('div', { cls: 'field' }, h('label', { for: 'qby', text: '出生年（西元）' }), by), h('button', { cls: 'btn', type: 'button', text: '開啟', on: { click: go } })));
    box.appendChild(msg);
    left.appendChild(box);
  }
  /** T-03：疾病依主分類分組；本人照護範圍先列，其餘收合 */
  function diseaseGroups(v, draw) {
    var L = S.info.diseases.filter(function (d) { return d.level !== '共病標記'; });
    var scope = S.me.scope || ['ALL'], all = scope[0] === 'ALL';
    var inScope = L.filter(function (d) { return all || scope.indexOf(d.id) >= 0; }), rest = all ? [] : L.filter(function (d) { return scope.indexOf(d.id) < 0; });
    var pick = function (id) { var i = v.diseases.indexOf(id); if (i >= 0) v.diseases.splice(i, 1); else v.diseases.push(id); draw(); };
    var byGroup = function (arr) { var g = {}, order = []; arr.forEach(function (d) { var k = d.group || '其他'; if (!g[k]) { g[k] = []; order.push(k); } g[k].push(d); }); return order.map(function (k) { return { k: k, L: g[k] }; }); };
    var w = h('div', { cls: 'dz-groups' });
    var mk = function (arr, label) { return h('div', { cls: 'dz-group' }, h('div', { cls: 'muted', text: label }), seg(arr.map(function (d) { return { v: d.id, t: d.name }; }), v.diseases, pick, '', '疾病')); };
    if (all) { var G = byGroup(inScope); if (G.length > 1) { var segs = h('div'); G.forEach(function (g) { segs.appendChild(mk(g.L, g.k)); }); w.appendChild(segs); /* 多個 seg 同名「疾病」：只保留第一個 aria-label 供輔助科技 */ Array.prototype.slice.call(segs.querySelectorAll('.seg')).forEach(function (sg, i) { sg.setAttribute('aria-label', i ? '疾病（' + G[i].k + '）' : '疾病'); }); } else w.appendChild(mk(inScope, '')); }
    else { w.appendChild(mk(inScope, '我的照護範圍')); if (rest.length) { var other = byGroup(rest); w.appendChild(h('details', null, h('summary', { text: '其他疾病（' + rest.length + '）' }), other.map(function (g) { var x = mk(g.L, g.k); x.querySelector('.seg').setAttribute('aria-label', '疾病（' + g.k + '）'); return x; }))); } }
    return w;
  }
  /* ---------- 啟動 ---------- */
  document.head.appendChild(h('link', { rel: 'stylesheet', href: 'fonts.css' })); // 字型樣式不擋第一眼
  if (!CFG.apiUrl) { clear($('app')).appendChild(h('p', { cls: 'alert high', text: '尚未設定 config.js（apiUrl）。請依部署指南填寫。' })); return; }
  // v1.36.2 A73-22：跳到主要內容（鍵盤第一個停駐點；不改網址，避免觸發路由）
  (function () { var sk = h('a', { cls: 'skip', href: '#', text: '跳到主要內容', on: { click: function (e) { e.preventDefault(); var m = $('app'); var t = m.querySelector('h1') || m; if (!t.hasAttribute('tabindex')) t.setAttribute('tabindex', '-1'); t.focus(); } } }); document.body.insertBefore(sk, document.body.firstChild); })();
  // v1.36.2 A73-37：Core Web Vitals 實際使用資料（LCP、INP、CLS 三個數字；不含病人資料與網址）
  (function perfCollect() {
    if (!('PerformanceObserver' in window)) return;
    var V = { lcp: 0, cls: 0, inp: 0 }, sent = false;
    var obs = function (type, fn, extra) { try { new PerformanceObserver(function (l) { l.getEntries().forEach(fn); }).observe(Object.assign({ type: type, buffered: true }, extra || {})); } catch (e) { } };
    obs('largest-contentful-paint', function (e) { V.lcp = Math.max(V.lcp, e.startTime); });
    obs('layout-shift', function (e) { if (!e.hadRecentInput) V.cls += e.value; });
    obs('event', function (e) { if (e.interactionId) V.inp = Math.max(V.inp, e.duration); }, { durationThreshold: 16 });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState !== 'hidden' || sent || !S.session) return; sent = true;
      try { fetch(CFG.apiUrl, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'perf.log', payload: { lcp: Math.round(V.lcp), cls: Math.round(V.cls * 1000) / 1000, inp: Math.round(V.inp) }, session: S.session, clientVersion: CLIENT_VERSION_ }) }); } catch (e) { }
    });
  })();
  /* v1.51.0：新版畫面（v3.js）共用的接點 */
  window.CTCORE = { S: S, api: api, h: h, clear: clear, toast: toast, uid: uid, createForm: createForm, route: route, dropDraft: dropDraft, loadDraft: loadDraft, restoreDraft: restoreDraft, routeAlive: routeAlive, routeToken: routeToken, setBar: setBar, setBadge: setBadge, need5: need5, qr: function (u) { if (!window.qrcode) { S.qrMiss = false; toast('QR 碼載不到，請重新整理再試。紙本照常可以印'); return 'data:,'; } var q = qrcode(0, 'M'); q.addData(u); q.make(); return q.createDataURL(5, 8); } };
  if (window.CTV3) window.CTV3.init(window.CTCORE);
  if (!sessResume()) showLogin();
})();
