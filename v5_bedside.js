/* CareTeam v2.0.0 床邊畫面（計畫 v5.0：CT-A09 B03 B04 B05 B10 C02 C03 C04 C05 E01 E02 E03 E05 E07 E08 E09 H02 H05 H08）。
 * 只畫畫面，資料來自 v3.patient 的 v5 段；沒有那一段或畫面包關著，v3.js 照原來的樣子走。
 * 文字一律 textContent。病人資料只放在分頁（sessionStorage）；例外只有「我自己的公務手機」還沒送出的那幾筆，送出就清掉。
 * 零件（H、chips、modal…）全部用 v3.js 的，不另外做一套。 */
(function () {
  'use strict';
  var K = null, H, btn, chips, glyph, modal, toast, md, refocus;
  function X() { return K.X(); } function C() { return K.C(); } function S() { return K.S(); } function P5() { return X().d.v5; }
  function D() { var x = X(); return (x.v5d = x.v5d || {}); }
  function arr(a) { return Array.isArray(a) ? a : []; }
  function obj(a) { return a && typeof a === 'object' ? a : {}; }
  function words(s) { return Array.isArray(s) ? s : String(s || '').split(/[|\n]/.test(s || '') ? /[|\n]+/ : /[\s　]+/).map(function (t) { return t.trim(); }).filter(Boolean); }
  function tidy(s) { return String(s || '').replace(/[。；，\s]+$/, ''); }
  /* 題名：畫面和紀錄都用短的那一個。先用「回家前要會」的名字，沒有才取原題的第一句 */
  function nm(a) {
    if (!a) return ''; var m = obj(P5() && P5().must), hit = arr(m.today).concat(arr(m.later)).filter(function (i) { return i.item === a.item_id; })[0]; if (hit && hit.name) return tidy(hit.name).replace(/^求助單：.*/, '什麼時候要求助');
    var t = tidy(a.title); if (t.length <= 16) return t; var d = /^([\x20-\x7e、]+)：(.+)$/.exec(t = t.split('。')[0]), c = function (y, n) { return y.length <= n ? y : y.split(/[，；]/)[0]; }; return d ? d[1] + '：' + c(d[2], 14) : c(t.length > 16 ? t.split('：')[0] : t, 16);
  }
  function nmId(id, dflt) { var x = X(); var a = x && x.all && x.all[id], m = obj(P5().must), h = arr(m.today).concat(arr(m.later)).some(function (i) { return i.item === id; }); return a || h ? nm(a || { item_id: id, title: dflt }) : tidy(dflt); }
  /* 帶回家那一句：只取前一兩句，整段印在單子上 */
  function lead1(t) { var P = tidy(t).split('。'), o = P.shift() || ''; while (P.length && (o + '。' + P[0]).length <= 30) o += '。' + P.shift(); return o; }
  function shortOf(t) { return tidy(String(t || '').split('：')[0]); }
  function askOf(t) { t = String(t || '').trim(); if (/[。？?！]$/.test(t)) return t.replace(/\?$/, '？'); var last = t.split(/[。？?！]/).pop(); return t + (/嗎|呢|什麼|怎麼|怎樣|哪|幾|誰|多少|多久|為何|有沒有|會不會|要不要|是不是/.test(last) ? '？' : '。'); }
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } return v; }
  function repaint() { refocus(K.paint); }
  function icon(kind) {
    var p = { alert: ['M12 3 22 20H2Z', 'M12 9v5', 'M12 17v.6'], ok: ['M4 12.5 9.5 18 20 6.5'], wait: ['M12 3a9 9 0 1 0 .01 0', 'M12 7v5l3.5 2'], tel: ['M6 3h3l2 5-2.5 1.8a12 12 0 0 0 5.7 5.7L16 13l5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2'], no: ['M5 5l14 14', 'M19 5 5 19'] }[kind];
    return H('svg', 'b5-ic b5-ic-' + kind, { viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' }, p.map(function (d) { return H('path', '', { d: d }); }));
  }

  /* ---------- 病名還沒告訴病人（反證 8、9）：病名先收起，給他看的只用後端給的無病名文字 ---------- */
  var SAY = '這題會說出病名，請當面用自己的話說', CA = /^(HNC|LUNGCA|BRCA|CRC)$/, COMMON = ['疼痛', '感染']; // 這兩個也是一般用語，收起來會看不懂症狀
  function hid(d) { return ['已確認', '自述未確認'].indexOf(d.status) >= 0 && d.level !== '共病標記' && d.disclosure !== '已知情'; }
  function undis() { var x = X(); return x && x.d ? arr(x.d.b.diseases).filter(hid) : []; }
  function dxNames() {
    var x = X(), L = undis(), k = L.map(function (d) { return d.id; }).join('|'); if (x.dxK === k) return x.dxN; var all = arr(S().info.diseases), out = [];
    L.forEach(function (d) { var o = all.filter(function (y) { return y.id === d.id; })[0] || {}; [d.name, String(d.name || '').split('（')[0], o.lay].concat(arr(o.alias), CA.test(d.id) ? ['癌症', '抗癌', '腫瘤', '化學治療', '化療'] : []).forEach(function (n) { if (n && n.length > 1 && COMMON.indexOf(n) < 0 && out.indexOf(n) < 0) out.push(n); }); });
    x.dxK = k; x.dxN = out.sort(function (a, b) { return b.length - a.length; }); return x.dxN;
  }
  function hasDx(t) { t = String(t || ''); return dxNames().some(function (n) { return t.indexOf(n) >= 0; }); }
  /* 這幾句能不能給他看。求助徵兆一律照給：少說一個徵兆比說出病名更危險，換字由後端做 */
  function hush(a, L) { return !!a && a.item_id !== 'HELP' && undis().length > 0 && arr(L).some(hasDx); }
  /* 後端說這題沒有不含病名的教法：教的話、轉給他看都不顯示。問句後端換過字，沒有病名的照樣可以問 */
  function flagged(a) { return !!a && a.item_id !== 'HELP' && !!(a.undis_say || obj(obj(P5()).guide)[a.item_id] && P5().guide[a.item_id].undis_say); }
  function mute(a, L) { return flagged(a) || hush(a, L); }
  /* 要教他的那幾句：還沒告訴他病名（undis）就只用後端給的，不用問法表的 */
  function tellOf(a, g) { if (flagged(a)) return []; var L = (arr(a.teach).length ? a.teach : [a.keypoint || a.title]).filter(function (t) { return !hush(a, [t]); }); return !a.undis && safeOf(a, [g.say]) ? [g.say] : L; }
  /* 幾個說法裡第一個不會說出病名的；都會就回空的 */
  function safeOf(a, L) { return arr(L).filter(function (t) { return t && !hush(a, [t]); })[0] || ''; }
  function sayNote() { return H('p', 'b5-undsay', { role: 'note' }, icon('no'), H('span', '', { text: SAY })); }
  function dxKey() { return X().step || 'home'; }
  function dxOpen() { return D().dx === dxKey(); }
  function dxNote() {
    var L = undis(), x = X(); if (!L.length) return null; var on = dxOpen(), sure = L.some(function (d) { return d.disclosure === '未知情'; }), can = arr(S().me.caps).indexOf('disclosure') >= 0;
    return H('section', 'dxn', { 'aria-label': '病名還沒告訴病人' }, H('div', 'dxh', null, obj(obj(P5()).pkgs).ui ? icon('alert') : null, /* 知情提示屬安全包：畫面包關著也顯示，只是不放新圖示 */ H('p', '', null, H('b', '', { text: '病名還沒告訴病人' }), H('span', '', { text: sure ? '給他看畫面以前先收好，也不要說出病名。' : '沒有人記過他知不知道，先當成還沒說。' })), H('button', 'leave', { type: 'button', 'data-k': 'dx', 'aria-expanded': String(on), text: on ? '收起病名' : '看病名', click: function () { D().dx = on ? '' : dxKey(); repaint(); } })),
      on ? H('ul', 'dxl', null, L.map(function (d) { return H('li', '', null, H('b', '', { text: d.name }), H('span', '', { text: d.disclosure === '未知情' ? '他不知道' : '還沒問過他知不知道' }), can ? H('button', 'leave', { type: 'button', text: '他已經知道了', 'aria-label': d.name + '，他已經知道了', click: K.guard(function () { K.call('setDisclosure', { personId: x.pid, diseaseId: d.id, disclosure: '已知情' }, function () { x.dxK = ''; K.reload(); toast('記下了：他知道這個病名'); }); }) }) : null); }), can ? null : H('li', 'sm', { text: '他知道了，請醫師或個案管理師記下來，這一條就會消失。' })) : null);
  }
  /* 收起來的時候，整頁的病名換成「（病名）」。症狀、急救、病歷全文和要送出的字不動 */
  var KEEP = '.z-symw,.z-sosbar,.z-stopb,.z-safe,.z-b5-alert,.z-dxn,.z-pf,#znote,.z-them,.z-b5-tool,input,textarea', RX = null, RXk = '';
  function cover1(t) { var N = dxNames(), k = N.join('|'); if (k !== RXk) { RXk = k; RX = new RegExp(N.map(function (n) { return n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|'), 'g'); } return N.length ? t.replace(RX, '（病名）') : t; }
  function coverIn(n) {
    if (!X() || !X().d || !undis().length || dxOpen()) return; if (n.nodeType === 3) { if (n.parentElement && !n.parentElement.closest(KEEP) && hasDx(n.nodeValue)) n.nodeValue = cover1(n.nodeValue); return; } if (n.nodeType !== 1 || n.closest(KEEP)) return;
    var w = document.createTreeWalker(n, 5, null), e = n; while (e) { if (e.nodeType === 3) { if (hasDx(e.nodeValue) && e.parentElement && !e.parentElement.closest(KEEP)) e.nodeValue = cover1(e.nodeValue); } else if (e.hasAttribute('aria-label') && hasDx(e.getAttribute('aria-label')) && !e.closest(KEEP)) e.setAttribute('aria-label', cover1(e.getAttribute('aria-label'))); e = w.nextNode(); }
  }
  function veil(root) { if (!root || !window.MutationObserver) return; new MutationObserver(function (L) { L.forEach(function (m) { Array.prototype.forEach.call(m.addedNodes, coverIn); }); }).observe(root, { childList: true, subtree: true }); }

  /* ---------- 藥名認不出的那幾行（反證 2）：後端給的和這一頁剛比對的都算；認得出以前一直看得到 ---------- */
  function missMed() {
    var x = X(); if (!x || !x.d) return null; var q = S().draft && S().draft.pid === x.pid ? S().draft : {}, m = q.medMiss || (arr(q.medChanges).length ? null : obj(x.d.v5).med_miss || x.d.med_miss); if (!m || !Number(m.n)) return null; return { n: Number(m.n), lines: arr(m.lines).map(String).filter(Boolean) };
  }
  function missNote() {
    var m = missMed(), x = X(); if (!m || ['ask', 'end'].indexOf(x.step) >= 0) return null;
    return H('section', 'b5-miss2', { role: 'status', 'aria-label': '藥名認不出' }, icon('alert'), H('div', '', null, H('p', '', null, H('b', '', { text: '還有 ' + m.n + ' 行藥名認不出' }), H('span', '', { text: '可能是高警訊藥。看過藥袋以前，不要說「藥都對過了」。' })), m.lines.length ? H('ul', '', null, m.lines.slice(0, 8).map(function (t) { return H('li', '', { text: t }); }), m.n > Math.min(8, m.lines.length) ? H('li', 'sm', { text: '還有 ' + (m.n - Math.min(8, m.lines.length)) + ' 行' }) : null) : null, H('a', '', { href: '#/p/' + x.pid + '/more', text: K.role() === 'PH' ? '去核對這幾行' : '看藥單，請藥師核對' })));
  }

  /* ---------- 這台是誰的（CT-E08）：只記一個字，不含病人資料 ---------- */
  var DEV = 'ct.dev';
  function dev() { var v = store(DEV); return v === 'own' || v === 'shared' ? v : ''; }
  function own() { return dev() === 'own'; }
  function devCard(w) {
    if (dev()) return;
    w.appendChild(H('section', 'b5-dev', { 'aria-label': '這台裝置' }, H('div', '', null, H('h2', '', { text: '這台是誰在用？' }), H('p', 'sm', { text: '只問一次。決定斷網的時候，答案能不能先存在這台。' })),
      H('div', 'b5-two', null, [['shared', '共用電腦', '不存病人資料。斷網就改用紙本'], ['own', '我自己的公務手機', '答案先存，連上自動送出']].map(function (o) { return H('button', '', { type: 'button', 'data-dev': o[0], click: K.guard(function () { store(DEV, o[0]); K.paint(); toast('記住了：' + o[1]); }) }, H('b', '', { text: o[1] }), H('small', '', { text: o[2] })); }))));
  }

  /* ---------- 連線狀態：斷線時急救分機一直看得到 ---------- */
  var off = false, poll = 0;
  function net(ok) {
    if (ok === !off) { if (off) lock(); return; } off = !ok; clearInterval(poll);
    if (off) poll = setInterval(function () { if (!S().me) return; C().api('v3.rev', {}).then(function () { net(true); }, function (e) { if (e.code !== 'NETWORK') net(true); }); }, 8000);
    else { toast('連上了' + (own() && Q.length ? '，正在送剛才存的' : '')); }
    lock(); if (!off) work();
  }
  function lock() {
    var bar = document.getElementById('b5net'), app = document.querySelector('.z-app'), on = off && !!K && !!app && (UI || own());
    document.body.classList.toggle('b5off', on); var w = app && app.querySelector('.z-wrap'), hold = on && !own(); if (w) w.inert = !!hold;
    if (!on) { if (bar) bar.remove(); return; } if (bar) { if (bar.getAttribute('data-m') === dev() && app.contains(bar)) return; bar.remove(); }
    app.insertBefore(H('div', 'b5-net', { id: 'b5net', role: 'alert', 'data-m': dev() }, icon('tel'), H('div', '', null, H('b', '', { text: '現在連不上' }), H('p', '', { text: own() ? '題目可以接著問，答案先存在這支手機，連上會自己送。' : '這台是共用電腦，先不要在這裡填。請拿停機紙本，連上以後再補登。' }), H('p', 'b5-sos', { text: '急救、通知醫師：直接打電話，不要等畫面。' + K.extLine() + wardPhone() }))), app.firstChild);
  }
  function wardPhone() { var p = X() && X().d && X().d.v5 && X().d.v5.phone; return p && p.no ? '病房電話：' + p.no + '。' : ''; }
  var UI = false; // 這次登入看過畫面包開著

  /* ---------- 公務手機：先存，背景送（一次一筆，同一個識別碼） ---------- */
  var QK = 'ct.v5q', Q = [], sending = false, last = null, retry = 0;
  function qLoad() { try { var L = JSON.parse(store(QK) || '[]'); return arr(L).filter(function (x) { return x && x.p && Date.now() - x.t < 12 * 3600000; }); } catch (e) { return []; } }
  function qSave() { if (Q.length) store(QK, JSON.stringify(qLoad().filter(function (x) { return x.u !== K.meId(); }).concat(Q))); else { var o = qLoad().filter(function (x) { return x.u !== K.meId(); }); store(QK, o.length ? JSON.stringify(o) : null); } }
  function chip() {
    var e = document.getElementById('b5chip'), st = Q.length ? (sending ? '送出中' : '已存') : last ? '完成' : '', n = Q.length > 1 ? ' ' + Q.length + ' 筆' : '';
    if (!st || !S().me) { if (e) e.remove(); return; }
    if (!e) { e = document.createElement('div'); e.id = 'b5chip'; e.setAttribute('role', 'status'); document.body.appendChild(e); }
    e.className = 'b5chip ' + (st === '完成' ? 'ok' : st === '已存' ? 'hold' : 'go'); e.textContent = st + n;
    if (st === '完成') setTimeout(function () { if (!Q.length) { last = null; chip(); } }, 6000);
  }
  function background(p, stop) {
    if (!own() || stop || p.fixOf || p.base.setting === '出院' || K.st().phase !== '可以談') return false; // 急症、停教、更正、出院：等到確認才算
    var x = X(), b = x.d.b; if (Q.some(function (q) { return q.idem === p.idemKey; })) return true;
    var snap = null; try { snap = sessionStorage.getItem(K.draftKey()); } catch (e) { snap = null; }
    p.v5.occurredAt = p.v5.occurredAt || new Date().toISOString();
    Q.push({ u: K.meId(), r: K.role(), t: Date.now(), pid: x.pid, name: b.person.title + ' ' + b.person.tail, idem: p.idemKey, p: p, snap: snap, four: four(null), tries: 0 }); qSave();
    K.dropDraft(x.pid); var y = K.fresh(x.pid); y.app = x.app; y.setting = x.setting; y.d = x.d; y.at = x.at; y.sent = true; y.flown = true; y.hold = p.idemKey; K.setX(y); y.step = ''; location.hash = '#/p/' + y.pid; K.paint(true); chip(); work(); return true;
  }
  function work() {
    if (sending || !Q.length || !S().me) { chip(); return; } var q = Q[0]; sending = true; chip(); clearTimeout(retry);
    C().api('v3.submit', q.p, { idemKey: q.idem, timeout: 45000 }).then(function (r) {
      sending = false; Q = Q.filter(function (x) { return x !== q; }); qSave(); last = q; if (off) net(true); chip();
      if (!r.replay || r.receipt) keepReceipt(r, q.pid, q.four); /* 回應掉了再送：後端回的是同一張收據，一樣要給他看 */ var x = X(); if (x && x.pid === q.pid && x.hold === q.idem) { x.hold = ''; x.note = r.note || ''; K.reload(); } else toast(q.name + ' 的紀錄送出了'); work();
    }, function (e) {
      sending = false; if (Q.indexOf(q) < 0) return; q.tries++; qSave(); chip();
      if (e.code === 'UNAUTHENTICATED') return; if (e.code === 'NETWORK' || e.code === 'BUSY') { net(false); if (q.tries === 2) remind(q, e, true); retry = setTimeout(work, 15000); return; }
      remind(q, e, false);
    });
  }
  /* 兩次都送不出去，或後端說不行：一定跳出來，答案留著 */
  function remind(q, e, again) {
    if (document.querySelector('.z-modal') || !document.querySelector('.z-app')) { setTimeout(function () { if (Q.indexOf(q) >= 0) remind(q, e, again); }, 3000); return; }
    modal(q.name + '：這一筆還沒送出去', H('div', '', null, H('p', '', { text: again ? '試了 ' + q.tries + ' 次都連不上。答案還在這支手機裡，連上會再送。' : '系統沒有收下：' + e.message + '。答案都還在。' }), H('p', 'sm', { text: again ? '急的事請先打電話告訴下一位。' : '請回去看一下，改好再送。' })), function (cl) {
      return [again ? btn('再送一次', '', function () { cl(); work(); }) : btn('回去改', '', function () { cl(); back(q); }), again ? btn('先放著', 'b2', cl) : K.link('等一下再改', cl)];
    });
  }
  function back(q) { Q = Q.filter(function (x) { return x !== q; }); qSave(); chip(); try { if (q.snap) { var j = JSON.parse(q.snap); j.t = Date.now(); sessionStorage.setItem('ct.v3d.' + q.pid, JSON.stringify(j)); } } catch (e) { toast('草稿接不回來，請重新填'); } K.setX(null); if (location.hash === '#/p/' + q.pid + '/end') C().route(); else location.hash = '#/p/' + q.pid + '/end'; }

  /* ---------- 預先載入今天的病人（只在公務手機，只放記憶體） ---------- */
  var pre = {}, preT = 0;
  function home(d) {
    UI = UI || !!(d && d.v5 && d.v5.ui); if (!own() || !UI) return; var L = arr(d.rows).filter(function (r) { return r.ticket && !r.done && !(pre[r.person_id] && Date.now() - pre[r.person_id].at < 300000); }).slice(0, 3), tok = C().routeToken();
    clearTimeout(preT); preT = setTimeout(function next() { var r = L.shift(); if (!r || off || !C().routeAlive(tok)) return; C().api('v3.patient', { personId: r.person_id, setting: '' }).then(function (x) { pre[r.person_id] = { at: Date.now(), u: K.meId(), d: x }; next(); }, function () { pre = pre; }); }, 1200);
  }
  function early(pid) { var p = pre[pid]; delete pre[pid]; return p && p.u === K.meId() && Date.now() - p.at < 300000 ? p.d : null; }

  /* ---------- 今日（CT-B10、C06、H10）：先處理、等您接、今天到期、其他；很久沒看到和未安排收在下面 ---------- */
  var DAY = { 1: '先處理', 2: '等您接的', 3: '今天到期', 4: '其他' };
  function today(w, d, bed, ask) {
    var re = function () { C().route(); }, L = arr(d.rows).filter(function (r) { return !r.done; }), G = { 1: [], 2: [], 3: [], 4: [] }; L.forEach(function (r) { (G[r.g] || G[4]).push(r); });
    if (d.v5_failed) w.appendChild(H('p', 'b5-other b5-warnt', { role: 'status', text: '待辦分組這次讀不到，下面沒有分急不急。' }));
    [1, 2, 3, 4].forEach(function (k) {
      var A = G[k]; if (!A.length) return; var show = k < 4 ? A : A.slice(0, G[1].length + G[2].length + G[3].length ? 4 : 8), rest = A.slice(show.length);
      w.appendChild(H('section', 'b5-day', { 'data-g': k }, G[4].length === L.length ? null : H('h2', '', null, DAY[k], H('small', '', { text: A.length + ' 位' })), show.map(function (r) { return dayRow(r, d, bed, re); }), rest.length ? H('details', 'moreb', null, H('summary', '', { text: '還有 ' + rest.length + ' 位' }), rest.map(function (r) { return dayRow(r, d, bed, re); })) : null));
    });
    var gone = function (key, t, o, who) { if (!o || !o.n || !arr(o.rows).length) return; w.appendChild(H('details', 'b5-gonel', { 'data-list': key }, H('summary', '', null, H('b', '', { text: t }), H('span', '', { text: o.n + (key === 'late' ? ' 件' : ' 位') })), H('ul', '', null, arr(o.rows).map(who)), o.n > arr(o.rows).length ? H('p', 'sm', { text: '只列前 ' + o.rows.length + ' 位' }) : null)); };
    var one = function (r) { return H('li', '', null, H('div', '', null, H('b', '', { text: (r.title || '病人') + ' ' + (r.tail || '') }), H('p', '', { text: tidy(r.say || r.text) })), H('button', 'btn b2 b5-s', { type: 'button', text: '開啟', 'aria-label': '開啟' + (r.title || '病人') + ' ' + (r.tail || ''), click: K.guard(function () { ask(r); }) })); };
    gone('lost', '很久沒看到', d.lost, one); gone('unbooked', '出院了，還沒安排', d.unbooked, one);
    gone('late', '一個禮拜以上沒有人接', d.unit_late, function (t) { return one({ person_id: t.person_id, title: t.title, tail: t.tail, say: [t.late && t.late.text, tidy(t.reason_text || t.reason), t.hold].filter(Boolean).join('，') }); });
    if (arr(d.phone_alert).length) w.appendChild(H('p', 'b5-pal', { role: 'note' }, icon('tel'), H('span', '', null, H('b', '', { text: '單子上的電話要先處理' }), H('br', ''), tidy(d.phone_alert[0]).replace(/可以用：/, '可以用，') + (d.phone_alert.length > 1 ? '。還有 ' + (d.phone_alert.length - 1) + ' 個' : '')), S().me.permission === 'L3' ? H('a', '', { href: '#/outcome/phone', text: '去電話表' }) : null));
  }
  function dayRow(r, d, bed, re) {
    var el = bed(r, d), T = arr(r.tasks).slice().sort(function (a, b) { return (b.late ? b.late.days + 1 : 0) - (a.late ? a.late.days + 1 : 0); }), t = T[0]; if (!t || d.role === 'MD' && arr(r.acts).length) return el; t = Object.assign({}, t, { _re: re, text: r.lead });
    var b = arr(t.acts).length ? tBtns(t) : null; el.classList.add('z-b5-task'); el.appendChild(H('div', 'b5-ta', null, b, T.length > 1 ? H('span', 'sm', { text: '他還有 ' + (T.length - 1) + ' 件' }) : null)); return el;
  }

  /* ---------- 生命週期 ---------- */
  var seenU = '';
  function route() {
    if (!S().me) return; var u = K.meId(); if (seenU !== u) { seenU = u; purge(u); Q = qLoad().filter(function (x) { return x.u === u; }); if (!own() && Q.length) { Q = []; qSave(); } if (Q.length) setTimeout(work, 400); }
    setTimeout(lock, 0); chip();
  }
  function purge(u) { try { Object.keys(sessionStorage).filter(function (k) { return k.indexOf('ct.v3d.') === 0; }).forEach(function (k) { var j = null; try { j = JSON.parse(sessionStorage.getItem(k)); } catch (e) { j = null; } if (!j || j.u !== u) sessionStorage.removeItem(k); }); if (!own()) store(QK, null); } catch (e) { pre = {}; } }
  function reset() { Object.keys(TL).forEach(function (k) { try { if (TL[k].live && TL[k].live.destroy) TL[k].live.destroy(); } catch (e) { TL[k].live = null; } }); TL = {}; pre = {}; clearTimeout(preT); clearTimeout(retry); Q = []; last = null; RC = null; UI = false; seenU = ''; var e = document.getElementById('b5chip'); if (e) e.remove(); var n = document.getElementById('b5net'); if (n) n.remove(); }
  function init(k) {
    K = k; H = k.H; btn = k.btn; chips = k.chips; glyph = k.glyph; modal = k.modal; toast = k.toast; md = k.md; refocus = k.refocus;
    window.addEventListener('offline', function () { if (UI || own()) net(false); }); window.addEventListener('online', function () { if (off) C().api('v3.rev', {}).then(function () { net(true); }, function (e) { if (e.code !== 'NETWORK') net(true); }); });
    // 還有沒送出的就按登出：先問一聲
    document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('#logout'); if (!b || !Q.length || b.getAttribute('data-sure')) return; e.preventDefault(); e.stopImmediatePropagation(); modal('還有 ' + Q.length + ' 筆沒送出去', H('p', '', { text: '登出不會弄丟。同一個人 12 小時內在這支手機登入，會接著送。' }), function (cl) { return [btn('先不登出', '', cl), btn('還是要登出', 'b2', function () { cl(); b.setAttribute('data-sure', '1'); b.click(); })]; }); }, true);
  }

  /* ---------- 分派 ---------- */
  function paint(w, step) {
    UI = true; setTimeout(lock, 0); var x = X(); if (x.d.v5 && !D().on) { D().on = 1; D().start = D().start || '快速'; }
    if (step === 'must') { mustPage(w); return true; }
    if (step === 'ask') pickUp(); if (step === 'ask' || step === 'end') return false;
    if (x.hold) { holdPage(w); return true; } pickUp();
    hand(w); return true;
  }

  /* ---------- 五行（CT-C02、C05、E03、H02） ---------- */
  function miss(re) { return arr(obj(P5().first5).missing).some(function (m) { return re.test(m); }); }
  function gone(what) { return H('p', 'b5-gone', null, H('b', '', { text: '這一段沒讀到。' }), ' ' + what); }
  function row(k, t, mark, body, cls) { return H('div', 'b5-row' + (cls ? ' ' + cls : ''), { 'data-row': k }, H('h2', '', { text: t }), H('span', 'b5-nt', { 'aria-hidden': 'true' }, mark), H('div', 'b5-bd', null, body)); }
  function special() {
    var s = K.st(), L = s.last, stopped = ['急救中', '沒有醫師看過', '醫師在路上', '今天不教', '等確認到院'].indexOf(s.phase) >= 0;
    if (s.fixing && s.fixing.mine || s.arrive || stopped) return true;
    if (L && L.mine && !(s.body && (s.body.mine || s.red)) && String(L.ts).slice(0, 10) === X().d.score.today) return true;
    return !!(s.body && !s.body.mine && s.red);
  }
  /* 列印時最上面寫清楚是誰、什麼時候印的 */
  function prhead(t) { var b = X().d.b.person, n = new Date(), z = function (v) { return ('0' + v).slice(-2); }; return H('p', 'prhead', { text: t + '　' + b.title + ' ' + b.tail + '　' + (n.getMonth() + 1) + '/' + n.getDate() + ' ' + z(n.getHours()) + ':' + z(n.getMinutes()) + ' 列印' + (S().me.mode !== '正式' ? '　【演練資料，不是真的病人】' : '') + '　用完請照院內規定銷毀' }); }
  function hand(w) {
    var x = X(), v = P5(), f = obj(v.first5), s = K.st(), sp = special(), share = v.pkgs.share !== false;
    if (!share) { K.head(w); K.banner(w); } else { K.head(w, true); K.banner(w); }
    w.appendChild(prhead('接手五行')); devCard(w);
    if (x.sent) x.flown = true; // 看過送出後的樣子，下次進來就重讀，不拿 20 秒內的舊資料
    if (f.alert && !s.banner) w.appendChild(H('div', 'b5-alert', { role: 'alert' }, icon('alert'), H('p', '', null, H('b', '', { text: '危險，先處理：' }), f.alert)));
    else if (miss(/立即危險|alert/)) w.appendChild(H('p', 'b5-other b5-warnt', { role: 'status', text: '有沒有立即危險，這次沒讀到。請先看他本人，再往下。' }));
    var o = obj(v.other); if (o.failed || miss(/其他病|other/)) w.appendChild(H('p', 'b5-other', { role: 'status' }, H('b', '', { text: '其他病沒讀到' }), H('span', '', { text: '請再讀一次，或問主責同仁。這裡不能當成沒有。' })));
    else if (o.n) w.appendChild(H('p', 'b5-other', null, H('b', '', { text: '其他病還有 ' + o.n + ' 件' }), o.top ? H('span', '', { text: '最急：' + tidy(o.top.text) + '。' + [o.top.owner, o.top.due ? due(o.top.due) : ''].filter(Boolean).join('，') }) : null));
    var L0 = s.last, done0 = sp && !s.fixing && !!L0 && L0.mine && String(L0.ts).slice(0, 10) === x.d.score.today;
    x.whereEl = !(s.body && s.body.mine) && !s.fixing && K.role() !== 'MD' ? K.where() : null;
    var low = [share ? tasks() : null, share ? pairs() : null, share ? cover() : null].filter(Boolean), main = H('div', 'b5-main', null, x.whereEl, sp || !share ? K.firstPanel() : null, share && !done0 ? staff(f, sp) : null, done0 && share ? H('details', 'b5-more', null, H('summary', '', null, '接手那五行，和還在等的事'), staff(f, sp), H('div', 'b5-low', null, low)) : null, low.length && !done0 ? H('div', 'b5-low', null, low) : null), side = H('aside', 'b5-side', { 'aria-label': '這位病人的其他事' }, mustCard(), burden(), langCard(), phoneCard(), arr(v.pairs).length ? null : K.sideLists());
    w.appendChild(H('div', 'b5-hand', null, main, side));
    w.appendChild(more());
  }
  function due(d) { return /^\d{4}-\d{2}-\d{2}/.test(d) ? md(d) + ' 前' : String(d); }
  function goalQuote() {
    var g = X().d.goal, f = P5().first5, hid = !!(g && g.hidden), t = hid ? '' : f.goal || (g && g.text) || '';
    var up = H('button', 'leave', { type: 'button', text: t ? '更新' : '記下他說的話', 'aria-label': t ? '更新他想做到的事' : null, click: function () { K.goalForm(t ? g : null); } });
    if (miss(/目標|想做到|goal/)) return gone('請直接問他：「這次最想做到什麼？」');
    if (!t) return [H('p', 'b5-none', { text: hid ? '他有一個目標，沒有同意給大家看。' : '還沒問' }), hid ? null : up];
    return [H('p', 'b5-goal', { text: '「' + t + '」' }), g && g.due ? H('p', 'sm b5-gdue' + (g.due_ask ? ' b5-warnt' : ''), { text: g.due_ask ? '約定 ' + md(g.due) + ' 到了，問他做到了沒有' : '約定 ' + md(g.due) }) : null, up];
  }
  function staff(f, sp) {
    var askN = arr(X().d.asks).map(function (y) { return y.item_id; }).concat(arr(X().d.asks).map(nm)); /* 這次還要問的，不能同時寫「不用再問」 */
    var ch = arr(f.changed), st = arr(f.stuck), kn = arr(f.known).filter(function (k) { return askN.indexOf(k.item_id) < 0 && askN.indexOf(nmId(k.item_id, k.name)) < 0; }), first = f.first, ms = arr(f.missing), left = needLeft();
    var B = H('section', 'b5-staff', { 'aria-label': '接手先看這五行' });
    K.put(B, [row('goal', '他想做到的事', null, goalQuote(), 'b5-r1'),
      row('changed', '和上次比', glyph('變', ch.length ? 'no' : 'next'), miss(/不一樣|變化|changed/) ? gone('請看病歷，或問上一位。') : ch.length ? H('ul', 'b5-ul', null, ch.slice(0, 4).map(function (t) { return H('li', '', { text: t }); }), ch.length > 4 ? H('li', 'sm', { text: '還有 ' + (ch.length - 4) + ' 件，在「看全部」' }) : null) : H('p', '', { text: f.newcomer ? '第一次談' : '和上次一樣' }), ch.length ? '' : 'b5-nil'),
      row('stuck', '還卡住的那一步', glyph('卡', st.length ? 'no' : 'next'), miss(/卡住|stuck/) ? gone('請從頭看他做一次。') : st.length ? st.slice(0, 2).map(function (k) { var t = stepSay(k); return H('div', 'b5-stuck', null, H('p', '', null, H('b', '', { text: t || nmId(k.item_id, k.name) }), t && k.name ? H('span', '', { text: '　' + nmId(k.item_id, k.name) }) : null), H('p', 'sm', { text: [k.why && k.why !== '其他' ? '因為' + k.why : '', [k.who, k.at ? md(k.at) || k.at : ''].filter(Boolean).join(' '), said(k.say) ? '「' + tidy(k.say) + '」' : '', k.line && !(k.why && String(k.line).indexOf(k.why) >= 0) ? tidy(k.line) : ''].filter(Boolean).join('。') })); }) : H('p', '', { text: '沒有' }), st.length ? '' : 'b5-nil'),
      row('known', '這些不用再問', glyph('會', kn.length ? 'ok' : 'next'), miss(/不用再問|已經會的|已會|known/) ? gone('先當成還沒問過。') : kn.length ? H('ul', 'b5-kn', null, kn.slice(0, 6).map(function (k) { return H('li', '', null, H('button', '', { type: 'button', 'data-k': 'kn|' + k.item_id, 'aria-label': nmId(k.item_id, k.name) + '，' + (k.at ? (md(k.at) || k.at) + ' ' : '') + (k.by || '') + '。今天看起來不一樣', click: function () { redo(k); } }, H('span', '', { text: nmId(k.item_id, k.name) }), H('small', '', { text: [k.who && k.who !== '本人' ? k.who + '會' : '', k.at ? md(k.at) || k.at : '日期不明', k.by].filter(Boolean).join(' ') }))); }), kn.length > 6 ? H('li', 'sm', { text: '還有 ' + (kn.length - 6) + ' 件' }) : null, H('li', 'b5-hint', { text: '今天看起來不一樣，就點那一件' })) : H('p', '', { text: '還沒有' }), kn.length ? '' : 'b5-nil'),
      sp ? null : row('first', '今天先做這一件', glyph('先', 'next due'), firstDo(first, left), 'b5-r5')]);
    var rest = ms.filter(function (m) { return !/目標|想做到|goal|不一樣|變化|changed|卡住|stuck|不用再問|已經會的|已會|known|其他病|other/.test(m); });
    if (ms.length) B.appendChild(H('p', 'b5-miss', { role: 'status' }, H('span', '', { text: (rest.length ? '這次沒讀到：' + rest.join('、') + '。' : '') + '沒讀到的不拿舊資料補。' }), H('button', 'leave', { type: 'button', text: '再讀一次', click: function () { K.reload(); } })));
    return B;
  }
  function said(t) { return !!t && !/^(本人|家人|看護)?(一開始還不會|還不會|提示後|先說錯|不用提示|今天沒談|今天無法評估|今天看起來不一樣)/.test(t); }
  function stepSay(k) { var n = Number(k.step), G = obj(P5().steps)[k.item_id]; if (!k.step) return ''; if (!n) return String(k.step); return '第 ' + n + ' 步' + (G && arr(G.list).length && stepT(G, n) ? '「' + stepT(G, n) + '」' : ''); }
  function needLeft() { var m = obj(P5().must); return arr(m.today).concat(arr(m.later)).filter(function (i) { return i.ha && !met(i); }).length; }
  function firstDo(first, left) {
    var x = X(), s = K.st(), going = s.body && s.body.mine, no = s.missing || [], fl = obj(P5().flow), a = first && x.all[first.item_id];
    if (miss(/先做|first/) || !first) { a = x.d.asks[0]; first = a ? { item_id: a.item_id, name: nm(a), why: miss(/先做|first/) ? '建議沒讀到，先照這次要問的第一件' : '' } : null; }
    if (!first) return [H('p', '', { text: '沒有要問的衛教項目。' }), H('a', '', { href: '#/p/' + x.pid + '/more', text: '看更多資料' }), K.unwell()];
    var medFirst = /^MED_/.test(first.item_id) && !going, medOk = medFirst && medReady(); if (medOk) { a = x.d.asks[0]; first = a ? { item_id: a.item_id, name: nm(a), why: '藥單對過了，會跟這次一起送' } : first; medFirst = !a; }
    var md0 = K.role() === 'MD', wait = md0 ? x.d.waits.length + (s.notice && !s.notice.reply ? 1 : 0) : 0;
    var ot = arr(s.others).map(function (o) { return o.role + ' ' + o.at + '：' + o.text; }), bd = s.body && !s.body.mine && s.phase !== '未問' && !ot.length ? s.body.role + '正在談' : '';
    if (D().upBy) ot.push(D().upBy + ' 記到一半先停了');
    return [ot.length || bd ? H('p', 'sm', { text: (ot.join('；') || bd) + '。可以一起談，兩邊各記各的。' }) : null, H('p', 'b5-do', { text: tidy(first.name) }), first.why ? H('p', 'sm', { text: first.why }) : null, first.kind === '職類卡' && obj(P5().guide)[first.item_id] && P5().guide[first.item_id].act ? H('ul', 'b5-ul', null, words(P5().guide[first.item_id].act).slice(0, 4).map(function (t) { return H('li', '', { text: t }); })) : null, left && !/還差/.test(first.why || '') ? H('p', 'b5-left', { text: '回家前還差 ' + left + ' 件' }) : null,
      no.length ? H('p', 'err', { text: '還不能開始：' + no.join('、') + '。' }) : null,
      H('div', 'b5-start', null, H('p', 'b5-nx1', { 'aria-hidden': 'true', text: '先做：' + tidy(first.name) }), medFirst ? btn('去核對藥單', '', function () { location.hash = '#/p/' + x.pid + '/more'; }, { id: 'b5med' }) : null, btn(going ? '接著談' : medFirst ? '先問題目' : '從這裡開始', medFirst ? 'b2' : '', function () { start(first); }, { id: 'b5go', disabled: no.length ? true : null }), K.unwell()),
      wait ? H('a', 'b5-go', { href: '#/', text: '有 ' + wait + ' 件等您決定，回今日處理' }) : null,
      fl.minute ? H('p', 'b5-min', null, H('b', '', { text: '只有一分鐘' }), H('span', '', { text: fl.minute })) : null, flowOf(fl).length ? H('details', 'b5-flow', null, H('summary', '', { text: K.roleName(K.role()) + '的順序' }), H('ol', '', null, flowOf(fl).map(function (t) { return H('li', '', { text: t }); }))) : null];
  }
  function flowOf(fl) { var L = arr(fl.steps), q = L.filter(function (t) { return t && t.path === '快速'; }); return (q.length ? q : L.filter(function (t) { return !t || !t.path; })).map(function (t) { return t && typeof t === 'object' ? tidy(t.act || t.t || t.text || t.name) : tidy(t); }).filter(Boolean); }
  /* 藥單在這一頁對過了沒有（還沒送出也算：會跟這次一起送） */
  function medReady() { var q = S().draft, x = X(); return !!(q && q.pid === x.pid && arr(q.medChanges).length && !(q.medMiss && q.medMiss.n)); }
  /* 按「從這裡開始」＝看過這五行，而且先做這一件。沒讀到的那一段不算看過（CT-B10） */
  function start(first) {
    var x = X(), f = obj(P5().first5), m = arr(f.missing), has = function (re) { return !m.some(function (t) { return re.test(t); }); };
    x.v5d.seen = [has(/不一樣|變化|changed/) ? 'S' : '', has(/不用再問|已經會的|已會|known/) ? 'B' : '', has(/卡住|stuck/) ? 'A' : '', has(/先做|first/) ? 'R' : ''].filter(Boolean);
    x.pick = '先問「' + tidy(first.name) + '」'; if (x.d.b.handover) x.ack = x.v5d.seen.slice();
    if (first.item_id && x.all[first.item_id] && !Object.keys(x.ans).length) { x.order = [first.item_id].concat(x.order.filter(function (i) { return i !== first.item_id; })); x.i = 0; }
    x.t0 = Date.now(); K.go('ask');
  }
  function redo(k) {
    var why = ''; modal('「' + nmId(k.item_id, k.name) + '」今天看起來不一樣', H('div', '', null, H('p', '', { text: '會回到「先問」，這次就再看一次。之前會的紀錄不會刪掉。' }), H('p', 'sm', { text: '哪裡不一樣？' })), function (cl) {
      return [H('div', 'pick', null, ['手抖或沒力氣', '今天比較糊塗', '換藥了', '換裝置了', '換人照顧', '跌倒過', '其他'].map(function (t) { return H('button', '', { type: 'button', text: t, click: K.guard(function () { why = t; K.call('v5.redo', { personId: X().pid, item_id: k.item_id, learner_id: k.learner_id || '', why: why }, function () { cl(); var x = X(); x.order = null; K.reload(function () { if (x.all[k.item_id]) x.order = [k.item_id].concat(x.order.filter(function (i) { return i !== k.item_id; })); K.paint(); toast('記下了，這次先看這一件'); }); }); }) }); })), K.link('沒有，看錯了', cl)];
    });
  }
  function burden() {
    var b = P5().burden; if (!b) return null; var A = [[b.teach, '題要教'], [b.doses, '次藥，每天'], [b.clinics, '科要看']], no = function (n) { return n === null || n === undefined; }, U = [no(b.doses) ? '一天吃幾次藥' : '', no(b.clinics) ? '要看幾科' : ''].filter(Boolean);
    return H('section', 'b5-card', null, H('h2', '', { text: '他身上的事有多少' }), H('ul', 'b5-num', null, A.filter(function (y) { return !no(y[0]); }).map(function (y) { return H('li', '', null, H('b', '', { text: y[0] }), H('span', '', { text: y[1] })); })), U.length ? H('p', 'sm', { text: U.join('、') + '，現在看不出來' }) : null);
  }
  function phoneCard() {
    var p = P5().phone, x = X(), call = x.setting === '電訪' && K.role() !== 'MD'; if (!p && !call) return null; p = p || {};
    return H('section', 'b5-card', null, H('h2', '', { text: call ? '打給他' : '他會打哪支電話' }), p.no ? H('p', 'b5-tel', null, icon('tel'), H('b', '', { text: p.no }), H('span', '', { text: p.who || '' })) : null, !p.no ? H('p', '', { text: '還沒有可以打的號碼。單子上會印「' + tidy(p.line || '沒有電話時怎麼辦') + '」。' }) : p.line ? (p.line.indexOf(p.no) >= 0 ? null : H('p', p.open ? '' : 'b5-warnt', { text: p.line })) : H('p', p.open ? '' : 'b5-warnt', { text: p.open ? '現在有人接' : '現在沒有人接。單子上會印沒人接的時候怎麼辦' }), call ? callBtns() : null);
  }
  /* 電話沒接通：三個下一步，一定要有日期或接手的人（CT-C06、E2） */
  function callBtns() {
    var x = X(), d = D(), send = function (o, say) { K.call('v5.phone', Object.assign({ personId: x.pid, idemKey: C().uid() }, o), function (r) { d.call = ''; var again = arr(r && r.reask); K.reload(function () { var L = again.map(function (y) { return y.item_id || y.item; }).filter(function (i) { return x.all[i]; }); if (o.result === '接通' && L.length && !Object.keys(x.ans).length) x.order = L.concat(x.order.filter(function (i) { return L.indexOf(i) < 0; })); K.paint(); toast(r && r.say || say); }); }); };
    var B = [chips('電話結果', [{ t: '接通了', v: '接通' }, { t: '沒接通', v: '沒接通' }, { t: '號碼錯了', v: '號碼錯' }, { t: '他說不要打電話', v: '病人不要打電話' }], d.call || '', function (v) { d.call = v; if (v === '接通') return send({ result: '接通' }, '記下了，可以開始談'); repaint(); }, 'tight')];
    if (d.call === '沒接通') B.push(H('p', 'subl', { text: '接下來' }), H('div', 'b5-next3', null, H('label', 'fld', null, H('span', '', { text: '換時間再打，哪一天' }), H('input', '', { type: 'date', min: K.ymd(0), value: d.callDate || K.ymd(1), 'data-k': 'calldate', on: { change: function (e) { d.callDate = e.target.value; } } })), btn('換時間再打', '', function () { send({ result: '沒接通', next: '換時間', date: d.callDate || K.ymd(1) }, '排好了，到那天會再出現'); }), btn('改打給家人', 'b2', function () { send({ result: '沒接通', next: '改打家人' }, '記下了，請打給家人'); }), btn('請社區協助', 'b2', function () { send({ result: '沒接通', next: '請社區協助' }, '交給個案管理師找社區幫忙'); })), H('p', 'sm', { text: '沒接通不算完成。三次不通，會轉給個案管理師。' }));
    if (d.call === '病人不要打電話') B.push(H('label', 'fld', null, H('span', '', { text: '那要怎麼聯絡（照他說的寫）' }), H('input', '', { maxlength: '40', 'data-k': 'callway', value: d.callWay || '', on: { input: function (e) { d.callWay = e.target.value; } } })), btn('記下來', '', function () { if (!(d.callWay || '').trim()) return toast('請寫他希望怎麼聯絡'); send({ result: '病人不要打電話', way: d.callWay.trim() }, '記下了，之後照他說的聯絡'); }));
    if (d.call === '號碼錯') B.push(btn('請收案單位補正號碼', '', function () { send({ result: '號碼錯' }, '已請收案單位補號碼'); }));
    return B;
  }

  /* ---------- 任務：我來、請別人（CT-B10） ---------- */
  var WORD = { '開立': '等人接', '承接': '有人接了', '完成': '已結案', '逾時': '過期了', '等人接': '等人接', '已接': '有人接了', '已做': '做了，等確認有效', '已確認有效': '確認有效', '退回': '退回來了', '暫緩': '先放著', '失聯': '聯絡不上', '重開': '重新打開，等人接', '逾期': '過期了', '病人不要': '他不要', '不適用': '不需要', '還沒開始': '還沒開始' };
  function tWord(s) { return WORD[s] || s || '等人接'; }
  function tCall(t, act, o, say) { var re = t._re || K.reload; return K.call('v5.task', Object.assign({ personId: t.person_id || X().pid, taskId: t.id || t.task_id, act: act }, o || {}), function () { re(); toast(say || '記下了'); }, { fail: function (e) { if (['CONFLICT', 'CLAIMED', 'FORBIDDEN'].indexOf(e.code) < 0) return false; toast(e.message); re(); return true; } }); }
  var ACT = { '暫緩': ['先放著，改天再看', '為什麼', 1], '病人不要': ['他聽過以後，選擇不做', '他怎麼說（照他的話寫）'], '不適用': ['這個人不需要', '理由'], '退回': ['這件我接不了，退回去', '為什麼'], '重開': ['沒有效果，或情況變了', '哪裡不一樣'], '結案': ['不用再追了', '結果'], '已做': ['做完了', '做了什麼'], '確認有效': ['看過，有效', '看到什麼'] };
  function actsOf(t) { if (Array.isArray(t.acts)) return t.acts; var s = t.st || t.state || t.status || ''; return ['開立', '等人接', '逾時', '逾期', '退回', '重開', ''].indexOf(s) >= 0 ? ['我來', '請別人', '暫緩', '病人不要', '不適用'] : ['承接', '已接'].indexOf(s) >= 0 ? ['已做', '請別人', '退回', '暫緩'] : s === '已做' ? ['確認有效', '重開'] : ['重開']; }
  /* 兩個主要按鈕：我來、請別人；其他收在一起（CT-B10） */
  function tBtns(t) {
    var A = actsOf(t), B = [], more = A.filter(function (a) { return ['我來', '請別人', '已做', '確認有效'].indexOf(a) < 0 && ACT[a]; });
    if (A.indexOf('我來') >= 0) B.push(btn('我來', 'b5-s', function () { tCall(t, '我來', {}, '您接了這一件'); })); if (A.indexOf('已做') >= 0) B.push(btn('做完了', 'b5-s', function () { say1(t, '已做'); })); if (A.indexOf('確認有效') >= 0) B.push(btn('看過，有效', 'b5-s', function () { say1(t, '確認有效'); }));
    if (A.indexOf('請別人') >= 0) B.push(btn('請別人', 'b2 b5-s', function () { other(t); })); if (more.length) B.push(H('button', 'leave', { type: 'button', text: '其他', 'aria-label': '這件的其他選項', click: function () { rest(t, more); } })); return B.length ? H('div', 'b5-tb', null, B) : null;
  }
  function other(t) { var R = arr(S().info.roles).filter(function (r) { return r.id !== K.role(); }); modal('請誰來接', H('p', 'sm', { text: '在對方按「我來」以前，這件還在您手上。' }), function (cl) { return [H('div', 'pick b5-pick2', null, R.map(function (r) { return H('button', '', { type: 'button', text: r.name, click: K.guard(function () { cl(); tCall(t, '請別人', { toRole: r.id }, '已請' + r.name + '，等他接'); }) }); })), K.link('先不要', cl)]; }); }
  function say1(t, act, send) {
    var A = ACT[act], v = '', dt = K.ymd(1), how = '別人看過結果', told = '', box = H('div', ''), msg = H('p', 'err', { role: 'alert' }), re = function () { C().clear(box); if (act === '確認有效') box.appendChild(chips('怎麼確認的', ['別人看過結果', '病人回答', '當場示範'], how, function (x) { how = x; re(); }, 'tight')); if (act === '病人不要') K.put(box, [H('p', 'subl', { text: '不做會怎樣，跟他說明過了嗎' }), chips('說明過了嗎', ['說明過', '還沒說明'], told, function (x) { told = x; re(); }, 'tight')]); }; re();
    modal(A[0], H('div', '', null, A[2] ? H('label', 'fld', null, H('span', '', { text: '到哪一天再看' }), H('input', '', { type: 'date', min: K.ymd(1), value: dt, on: { change: function (e) { dt = e.target.value; } } })) : null, box, H('label', 'fld', null, H('span', '', { text: A[1] }), H('input', '', { maxlength: '60', on: { input: function (e) { v = e.target.value; } } })), msg), function (cl) {
      return [btn('記下', '', function () { if (!v.trim()) { msg.textContent = '請寫一句，下一位才看得懂'; return; } if (A[2] && !dt) { msg.textContent = '要選日期'; return; } cl(); var o = ['已做', '確認有效', '結案'].indexOf(act) >= 0 ? { proof: v.trim() } : { reason: v.trim() }; if (A[2]) o.until = dt; if (act === '確認有效') o.how = how; if (act === '病人不要' && told) o.told = told === '說明過'; if (send) send(o); else tCall(t, act, o); }), K.link('先不要', cl)];
    });
  }
  function rest(t, L) { modal(tidy(t.text || t.reason_text || t.reason) || '這一件', H('p', 'sm', { text: '現在：' + (t.hold || tWord(t.st || t.state || t.status)) }), function (cl) { return [H('div', 'pick', null, L.map(function (a) { return H('button', '', { type: 'button', text: ACT[a][0], click: function () { cl(); say1(t, a); } }); })), K.link('先不要', cl)]; }); }
  function tasks() {
    var L = arr(X().d.b.tasks).filter(function (t) { return ['完成', '撤回', '不適用'].indexOf(t.status) < 0 && !(t.type === '合作'); }); if (!L.length) return null; var me = K.role(), hot = function (t) { return actsOf(t).some(function (a) { return ['我來', '已做', '確認有效'].indexOf(a) >= 0; }) && (String(t.to_role).split('|').indexOf(me) >= 0 || arr(t.acts).indexOf('已做') >= 0 || arr(t.acts).indexOf('確認有效') >= 0); }; L.sort(function (a, b) { return hot(b) - hot(a) || String(a.due || '9').localeCompare(String(b.due || '9')); }); var R0 = L.filter(function (t) { return t.type === '裁決' && !hot(t); }); L = L.filter(function (t) { return R0.indexOf(t) < 0; });
    return H('section', 'b5-sec', null, H('h2', '', { text: '還在等的事' }), H('ul', 'b5-tl', null, L.slice(0, 4).map(function (t) { return H('li', '', null, H('div', '', null, H('b', '', { text: tText(t) }), H('p', 'sm', null, t.late ? H('span', 'b5-warnt', { text: t.late.text + '。' }) : null, [t.hold || tWord(t.word || t.status) + '，給' + (t.to_role_name || K.roleName(t.to_role)), t.due ? due(String(t.due).slice(0, 10)) : ''].filter(Boolean).join('，'))), hot(t) ? tBtns(t) : null); }), L.length > 4 ? H('li', 'sm', { text: '還有 ' + (L.length - 4) + ' 件，在「更多資料」' }) : null, R0.length ? H('li', '', null, H('div', '', null, H('b', '', { text: R0.length + ' 個說法要醫師決定' }), H('p', 'sm', null, '決定前請他先問醫師，不要給數字。', H('a', '', { href: '#/p/' + X().pid + '/more', text: '看是哪幾個' })))) : null));
  }
  function tText(t) { var r = tidy(t.text || t.reason_text || t.reason), a = r.split('｜'); return t.type === '接續' && a.length > 1 ? '還沒談到：' + a[1] : t.item_id && !t.text && a.length < 2 ? nmId(t.item_id, r) : (a.length > 1 ? a.slice(0, 2).join('，') : r) || t.type; }
  /* 要一起決定的事：前一棒沒做完，後一棒寫「等○○」（CT-C04） */
  function pairs() {
    var L = arr(P5().pairs).filter(function (p) { return p.state !== '已結案'; }); if (!L.length) return null; var send = function (p, o, say) { K.call('v5.pair', Object.assign({ personId: X().pid, pair_id: p.pair_id }, o), function () { K.reload(); toast(say); }); }, fin = function (t) { return t.ok === true || ['已確認有效', '完成', '已結案'].indexOf(t.state) >= 0; };
    return H('section', 'b5-sec', null, H('h2', '', { text: '要一起決定的事' }), L.map(function (p) {
      var T = arr(p.tasks), left = T.filter(function (t) { return !fin(t); }).length, own = p.owner_name || (p.owner ? K.roleName(p.owner) : '主治醫師'), can = p.can_close !== undefined ? p.can_close : !left && p.owner === K.role(), idle = T.some(function (t) { return !t.task_id; });
      var turn = T.filter(function (t) { return !fin(t) && !t.wait; })[0], mine = T.some(function (t) { return !fin(t) && !t.wait && t.role === K.role(); }) || !left && can, st = idle ? '還沒開始' : !left ? '等' + own + '結案' : turn ? '等' + (turn.role_name || K.roleName(turn.role)) : '';
      return H('details', 'b5-pair', { open: mine && !idle || null, 'data-pair': p.pair_id }, H('summary', '', null, H('h3', '', { text: p.what || p.title }), H('span', '', { text: st })), p.neutral && !p.decided ? H('p', 'b5-neu', null, H('span', '', { text: '定案前，對他只說這一句' }), '「' + tidy(p.neutral) + '」') : null, p.neutral_missing && !p.decided ? H('p', 'b5-warnt', { text: '定案前不要給他數字。他問起，就說「我們先問醫師」。' }) : null, p.staff_say && !p.decided ? H('p', 'sm b5-stsay', { text: tidy(p.staff_say) + '。' }) : null,
        H('ol', 'b5-chain', null, T.map(function (t) { var ok = fin(t); return H('li', ok ? 'b5-done' : t.wait ? 'b5-wait' : '', null, H('b', '', { text: t.role_name || K.roleName(t.role) }), H('span', '', { text: t.text }), H('em', '', { text: t.wait ? (/^等/.test(t.wait) ? t.wait : '等' + t.wait) : tWord(t.state) }), t.task_id && !t.wait && !ok && (Array.isArray(t.acts) ? t.acts.length : t.role === K.role()) ? tBtns(t) : null); })),
        idle ? btn('分給大家，開始', 'b2 b5-s', function () { send(p, { act: '開始' }, '已經分給各職類'); }) : can ? btn('都做完了，結案', 'b5-s', function () { say1({}, '結案', function (o) { send(p, Object.assign({ act: '結案' }, o), '結案了'); }); }) : left > 1 ? H('p', 'sm', { text: '還差 ' + left + ' 步，都完成了由' + own + '結案' }) : null);
    }));
  }
  /* 誰先到，誰先補一題（CT-C03） */
  function cover() {
    var me = K.role(), L = arr(P5().cover), t = L.filter(function (c) { return !c.done && !c.mine && c.role !== me; })[0], done = L.filter(function (c) { return c.done; }).slice(0, 3); if (!t && !done.length) return null; var x = X();
    return H('section', 'b5-sec b5-cover', null, H('h2', '', { text: t ? K.roleName(t.role) + '還沒來，您可以先幫問一題' : '別人先問過的' }),
      t ? [H('p', 'b5-q', { text: '「' + askOf(t.q) + '」' }), H('div', 'b5-ops', { role: 'group', 'aria-label': t.area || t.q }, arr(t.opts).map(function (o) { return H('button', '', { type: 'button', text: o, click: K.guard(function () { K.call('v5.cover', { personId: x.pid, cover_id: t.cover_id, ans: o }, function (r) { t.done = { by: K.roleName(me), at: '剛剛', ans: o }; K.paint(); var hot = arr(r && r.to).filter(function (y) { return y.due_text === '現在'; })[0]; toast(hot ? '現在就聯絡' + hot.name : '先問過了，' + coverTo(t) + '會接著看'); K.reload(); }); }) }); })), H('p', 'sm', { text: '只問，不判斷：' + tidy(t.cannot) + '。答完交給' + coverTo(t) + (t.due ? '，' + tidy(t.due) : '') + '。' + (t.nobody_text ? tidy(t.nobody_text) + '。' : '') })] : null,
      done.length ? H('ul', 'b5-ul', null, done.map(function (c) { return H('li', '', { text: (c.area || K.roleName(c.role)) + '：' + c.done.ans + '（' + [c.done.by, c.done.at ? md(c.done.at) || c.done.at : ''].filter(Boolean).join(' ') + ' 先問過，' + coverTo(c) + '會接著看）' }); })) : null);
  }
  function coverTo(c) { return c.to_name || (c.to ? K.roleName(c.to) : K.roleName(c.role)); }
  function more() {
    var x = X(), d = x.d, has = d.score.cells.length > 0, box = H('div', 'b5-all'), draw = function () { if (box.firstChild) return; K.put(box, [has ? K.scoreBox() : null, has ? K.relayBox() : null, H('div', 'b5-allg', null, K.lists(), has ? null : H('p', 'muted', { text: '還沒有人談過。談過以後，這裡會長出照護總譜。' })), arr(d.known).length ? H('section', 'known', null, H('h2', '', { text: '已經會了' }), H('ul', 'okl', null, d.known.map(function (k) { return H('li', '', null, H('span', 'b5-okr', null, glyph(k.ch, 'ok'), H('span', '', { text: k.name }))); }))) : null]); if (has) requestAnimationFrame(function () { K.settle(); K.ties(0); }); };
    var de = H('details', 'b5-more', { open: x.v5d.all || null, on: { toggle: function () { x.v5d.all = de.open; if (de.open) draw(); } } }, H('summary', '', null, '看全部', H('small', '', { text: '照護總譜、這次要問的、已經會的' })), box); if (x.v5d.all) draw();
    var tl = H('div', 'tools', null, H('a', '', { href: '#/p/' + x.pid + '/drug', text: '他的藥，手冊寫了什麼' }), H('a', '', { href: '#/p/' + x.pid + '/more', text: '用藥核對、評估、留言、轉介' }), arr(d.versions).length ? H('button', '', { type: 'button', text: '看各版紀錄（' + d.versions.length + '）', click: K.versions }) : null, d.sheet ? H('button', '', { type: 'button', text: '看單張或再印一次', click: function () { K.openSheet(d.sheet); } }) : null, dev() ? H('button', '', { type: 'button', text: '這台是' + (own() ? '我的公務手機' : '共用電腦') + '，改一下', click: function () { store(DEV, null); if (!own() && Q.length) toast('還有沒送出的，會先送完'); K.paint(); window.scrollTo(0, 0); } }) : null);
    return H('div', '', null, de, tl);
  }

  /* ---------- 語言與照顧者（CT-H05、B05） ---------- */
  var LANGS = ['國語', '台語', '客語', '原住民族語', '英語', '越南語', '印尼語', '泰語', '菲律賓語', '其他'];
  function people() { return arr(P5().learners).filter(function (l) { return l.type; }); }
  function carers() { return people().filter(function (l) { return l.type !== '本人'; }); }
  function pname(l) { return l.name && l.name !== l.type ? l.name : { '主要照顧者': '家人', '次要照顧者': '家人（未註明）', '外籍看護': '看護', '家長': '家長', '機構人員': '機構人員' }[l.type] || l.type; }
  function lineOf(l) { var n = nightOf(l); return [l.lang || '還不知道說什麼話', l.type !== '本人' && l.giver ? '藥由他給' : '', l.type === '本人' ? '' : n === true ? '晚上在' : n === false ? '晚上不在' : '晚上在不在，還沒問'].filter(Boolean).join('，'); }
  function nightOf(l) { var o = obj(D().night)[l.learner_id]; return o !== undefined ? o : l.night === true || l.night === false ? l.night : null; }
  function selfLang() { var me = people().filter(function (l) { return l.type === '本人'; })[0]; return D().lang || (me && me.lang) || ''; }
  function langCard() {
    if (K.role() === 'MD' && !carers().length) return null; var L = people(), lg = selfLang(), need = !lg, d = D();
    return H('section', 'b5-card', null, H('h2', '', { text: '說什麼話，誰在照顧' }), need ? [H('p', '', { text: '先問：「您平常在家講什麼話？」' }), langChips()] : null,
      H('ul', 'b5-who', null, L.map(function (l) { return H('li', '', null, H('b', '', { text: l.type === '本人' ? '本人' : pname(l) }), H('span', '', { text: l.type === '本人' && d.lang ? d.lang : lineOf(l) }), l.type === '本人' ? null : H('button', 'leave', { type: 'button', text: '換人了', 'aria-label': pname(l) + '換人了，改成新的一位', click: function () { addCarer(null, l); } })); })), needInterp(lg) ? interp(lg) : null,
      H('div', 'b5-tb', null, H('button', 'leave', { type: 'button', text: '加一位照顧的人', click: function () { addCarer(); } }), need ? null : H('button', 'leave', { type: 'button', text: '改語言', click: function () { d.askLang = !d.askLang; repaint(); }, 'data-k': 'chlang' })), !need && d.askLang ? langChips() : null);
  }
  function langChips() { var E = arr(obj(S().info.enums).LANGUAGE); return chips('他說什麼話', E.length ? E : LANGS, D().lang || '', function (v) { D().lang = v; D().askLang = false; repaint(); }, 'tight b5-lang'); }
  function needInterp(l) { return !!l && ['國語'].indexOf(l) < 0; }
  function langHelp(l) { var L = arr(P5().lang), f = function (re) { return L.filter(function (x) { return x.lang_id === l || re.test(x.name || ''); })[0]; }; return f(new RegExp(l)) || (['越南語', '印尼語', '泰語', '菲律賓語', '英語'].indexOf(l) >= 0 ? f(/外籍/) : null); }
  function interp(l) {
    var d = D(), h = langHelp(l); return H('div', 'b5-int', null, H('p', 'subl', { text: '誰來翻' }), chips('誰來翻', [{ t: '通譯', v: '通譯' }, { t: '家人', v: '家人' }, { t: '我自己會說', v: '無' }], d.interp || '', function (v) { d.interp = v; repaint(); }, 'tight'), d.interp === '家人' ? H('p', 'b5-warnt', { text: '家人幫忙翻，最多記「提示後會」。要算他自己會，請找通譯再問一次。' }) : null, h && h.how ? H('p', 'sm', { text: h.how }) : null, h && h.not ? H('p', 'sm', { text: '不要這樣：' + h.not }) : null, ['越南語', '印尼語', '泰語', '菲律賓語'].indexOf(l) >= 0 ? H('p', 'b5-tel', null, icon('tel'), H('b', '', { text: '1955' }), H('span', '', { text: '24 小時，可以三方通譯' })) : null);
  }
  var WHO = [['太太', '主要照顧者'], ['先生', '主要照顧者'], ['女兒', '主要照顧者'], ['兒子', '主要照顧者'], ['媳婦', '主要照顧者'], ['看護', '外籍看護'], ['機構人員', '機構人員'], ['說不清楚', '次要照顧者']];
  function addCarer(then, old) {
    var v = { who: '', lang: '', night: null, giver: null }, box = H('div', ''), msg = H('p', 'err', { role: 'alert' }), re = function () { C().clear(box); K.put(box, [H('p', 'subl', { text: '哪一位' }), chips('哪一位', WHO.map(function (x) { return x[0]; }), v.who, function (t) { v.who = t; if (t !== '看護') v.lang = v.lang || '國語'; else v.lang = ''; re(); }, 'tight'), H('p', 'subl', { text: '說什麼話' }), chips('說什麼話', arr(obj(S().info.enums).LANGUAGE).length ? S().info.enums.LANGUAGE : LANGS, v.lang, function (t) { v.lang = t; re(); }, 'tight'), H('p', 'subl', { text: '晚上在他旁邊嗎' }), chips('晚上在不在', [{ t: '晚上也在', v: true }, { t: '晚上不在', v: false }, { t: '還不知道', v: null }], v.night, function (t) { v.night = t; re(); }, 'tight'), H('p', 'subl', { text: '回家後，藥是他給的嗎' }), chips('藥是他給的嗎', [{ t: '是，他給', v: true }, { t: '不是', v: false }, { t: '還不知道', v: null }], v.giver, function (t) { v.giver = t; re(); }, 'tight')]); }; re();
    modal(old ? pname(old) + '換人了，現在是誰' : '加一位照顧的人', H('div', '', null, box, old ? H('p', 'sm', { text: '之前' + pname(old) + '會的，不會算到新的人身上，要重新看他做一次。' }) : null, msg), function (cl) {
      return [btn(old ? '換成這一位' : '加進來', '', function () {
        if (!v.who) { msg.textContent = '先選哪一位'; return; } if (!v.lang) { msg.textContent = '看護說什麼話？選了才知道要不要通譯'; return; } var t = WHO.filter(function (x) { return x[0] === v.who; })[0], nmw = v.who === '說不清楚' ? '家人（未註明）' : v.who;
        K.call('addLearner', { personId: X().pid, setting: X().setting || '', replaces: old ? old.learner_id : undefined, learner: { type: t[1], title: nmw, language: v.lang, giver: v.giver === true } }, function (r) { cl(); var l = { learner_id: r.learner_id, type: t[1], name: nmw, night: v.night, lang: v.lang, giver: v.giver === true }; P5().learners = arr(P5().learners).filter(function (y) { return !old || y.learner_id !== old.learner_id; }).concat([l]); if (old) forget(old.learner_id); var d = D(); d.night = d.night || {}; if (v.night !== null) d.night[l.learner_id] = v.night; toast((old ? '換成' : '記下了：') + nmw); if (then) then(l); else K.reload(); }, { fail: function (e) { msg.textContent = e.message; return true; } });
      }), K.link('先不要', cl)];
    });
  }

  /* 換了人：這次還沒送出、記在舊那一位身上的，一起拿掉 */
  function forget(id) { var x = X(); Object.keys(x.ans).forEach(function (i) { var z = x.ans[i], a = x.all[i]; if (!a || !arr(z.carers).some(function (c) { return c.id === id; })) return; setZ(a, { carers: arr(z.carers).filter(function (c) { return c.id !== id; }) }); }); }

  /* ---------- 回家前要會（CT-H02） ---------- */
  function met(i) { return typeof i.done === 'boolean' ? i.done : !!(i.self === '會' || i.carer && i.carer.ok); }
  function mstate(i) { if (/^(MED_CHECK|MED_UNABLE|WHO_WHEN)$/.test(i.item)) return met(i) ? 'fin' : 'todo'; if (!met(i) && (i.self === '會' || i.carer && i.carer.ok)) return 'half'; return i.self === '會' ? 'self' : i.carer && i.carer.ok ? 'fam' : i.self === '還不會' ? 'no' : 'ask'; }
  var MS = { self: ['ok', '本人會'], fam: ['wait', '家人會'], no: ['no', '還不會'], ask: ['next', '還沒問'], half: ['hint', '給藥的人還不會'], fin: ['ok', '好了'], todo: ['next', '還沒辦'] };
  function mline(i) { var c = i.carer, s = mstate(i); if (s === 'fam') return '家人會：' + (c.who || '哪一位沒寫') + (c.night === true ? '，晚上也在' : c.night === false ? '，晚上不在' : '，晚上在不在還沒問') + (i.self === '還不會' ? '。本人還不會' : ''); if (s === 'self') return '本人會'; if (s === 'fin') return i.booked ? '已經約好' : '已經核對'; if (s === 'half') return '回家是別人給藥，要教給藥的那一位'; return (s === 'no' ? '還不會。' : s === 'todo' ? '' : '還沒問。') + (i.ownerName || (i.owner ? K.roleName(i.owner) : '還沒有人接')) + '，' + (i.due ? due(i.due) : '日期還沒排'); }
  function mustCard() {
    var m = P5().must; if (!m) return miss(/必會|回家前|must/) ? H('section', 'b5-card', null, H('h2', '', { text: '回家前要會' }), H('p', 'b5-warnt', { text: '清單沒讀到，請人工挑。現在不能當成都會了。' })) : null;
    var n = needLeft(), L = arr(m.today).concat(arr(m.later)).filter(function (i) { return !met(i) && (m.manual || !n || i.ha); }).slice(0, 3);
    return H('section', 'b5-card b5-mustc', null, H('h2', '', { text: m.manual ? '回家前要會（請人工挑）' : n ? '回家前還差 ' + n + ' 件' : '回家前要會的，都有人會了' }), H('ul', 'b5-mini', null, L.map(function (i) { return H('li', '', null, H('i', 'b5-dot b5-' + mstate(i), { 'aria-hidden': 'true' }), H('span', '', { text: i.name || i.item }), H('small', '', { text: MS[mstate(i)][1] })); })), m.alone ? H('p', 'b5-warnt', { text: '有人要幫他給藥，可是還沒有找到人。' }) : null, H('a', 'b5-go', { href: '#/p/' + X().pid + '/must', text: '看整張清單' }));
  }
  function mustRow(i, n) {
    var x = X(), s = mstate(i), it = x.all && (x.all[i.item] || /求助/.test(i.item) && x.all.HELP), med = /藥單|MED_CHECK|MED_UNABLE/.test(i.item), who = /找誰|WHO_WHEN/.test(i.item), k = it ? it.item_id : '';
    return H('li', 'b5-m b5-m-' + s, { 'data-item': i.item }, glyph(s === 'self' || s === 'fin' ? '會' : s === 'fam' ? '家' : String(n), MS[s][0]), H('div', '', null, H('h3', '', { text: i.name || i.item }), H('p', 'b5-ms', null, H('b', '', { text: MS[s][1] }), H('span', '', { text: mline(i).replace(/^(本人會|家人會：|還不會。|還沒問。)/, '') })), met(i) ? null : H('p', 'sm', { text: tidy(String(i.why || '').replace(/，今天排不下$/, '')) }), i.noText && !met(i) ? H('p', 'b5-warnt', { text: K.role() === 'PH' ? '還沒有核定的句子，請照藥品手冊當面教。' : '還沒有核定的句子，請藥師到床邊教。' }) : null),
      H('div', 'b5-mb', null, s === 'fin' ? null : s === 'self' ? H('button', 'leave', { type: 'button', text: '今天看起來不一樣', click: function () { redo({ item_id: k || i.item, name: i.name || i.item }); } }) : it && (!i.noText || K.role() === 'PH') ? btn(s === 'no' ? '再教一次' : '現在確認', 'b2 b5-s', function () { talk(k); }) : med ? H('a', 'btn b2 b5-s', { href: '#/p/' + x.pid + '/more', text: '核對藥單' }) : who ? H('small', '', { text: '收尾時選誰、哪一天' }) : null));
  }
  function clash() { return arr(P5().rest).filter(function (r) { return r.conflict; }); }
  function clashList() { var L = clash(); return L.length ? H('ul', 'b5-ul b5-clash', null, L.map(function (r) { return H('li', '', null, H('b', '', { text: tidy(String(r.name || '').split('：')[0]) || '先請' + (r.ownerName || K.roleName(r.owner)) + '決定' }), H('span', '', { text: [tidy(String(r.name || '').split('：').slice(1).join('：')), due(r.due)].filter(Boolean).join('。') })); })) : null; }
  function restBy() { var G = {}, out = []; arr(P5().rest).filter(function (r) { return !r.conflict; }).forEach(function (r) { var w = r.ownerName || K.roleName(r.owner), k = w + '|' + r.due, g = G[k]; if (!g) out.push(g = G[k] = { who: w, due: due(r.due), n: 0, L: [] }); g.n++; var t = shortOf(r.name || r.item).split('。')[0]; if (g.L.indexOf(t) < 0) g.L.push(t); }); return out; }
  function talk(id) { var x = X(); if (x.order.indexOf(id) < 0) x.order.push(id); x.i = x.order.indexOf(id); x.mode = 'ask'; x.one = Object.keys(x.ans).length > 0; if (x.d.b.handover && !x.ack.length) x.ack = []; K.go('ask'); }
  function whyBlock(m) { var L = arr(m.needNames).length ? m.needNames : arr(m.need).map(function (id) { var i = arr(m.today).concat(arr(m.later)).filter(function (y) { return y.item === id; })[0]; return i ? i.name || i.item : id; }); return m.manual ? '清單算不出來，請先人工挑這個病一定要會的。' : (L.length ? '還有 ' + L.length + ' 件沒有人會：' + L.join('、') + '。' : '還有不會就不能回家的。') + '可不可以出院，由醫師決定。'; }
  function mustPage(w) {
    var x = X(), m = P5().must; K.head(w, true); w.appendChild(prhead('回家前要會')); w.appendChild(H('p', 'b5-back', null, H('a', '', { href: '#/p/' + x.pid, text: '回病人' })));
    if (!m) { w.appendChild(H('h1', 'ask1 mid', { tabindex: '-1', text: '回家前要會的，沒讀到' })); w.appendChild(H('p', 'b5-warnt', { text: '請照這個病的出院題人工挑。現在不能當成都會了。' })); w.appendChild(btn('再讀一次', 'b2', function () { K.reload(); })); return; }
    var A = arr(m.today).concat(arr(m.later)), n = needLeft(), ok = A.filter(met), now = A.filter(function (i) { return !met(i) && (i.ha || m.manual); }), aft = A.filter(function (i) { return !met(i) && !(i.ha || m.manual); }), self = ok.filter(function (i) { return mstate(i) === 'self'; }).length, fam = ok.filter(function (i) { return mstate(i) === 'fam'; }).length, block = m.block || m.manual || n > 0, k = 0, sec = function (t, L, c) { if (L.length) w.appendChild(H('section', 'b5-sec', { 'data-sec': c }, H('h2', '', { text: t }), H('ol', 'b5-must', null, L.map(function (i) { k++; return mustRow(i, k); })))); };
    w.appendChild(H('h1', 'ask1 mid', { tabindex: '-1', text: m.manual ? '這張清單請人工挑' : n ? '回家前還差 ' + n + ' 件' : '每一件都有人會了' }));
    if (self + fam) w.appendChild(H('p', 'b5-sum', { text: [self ? '本人會 ' + self + ' 件' : '', fam ? '家人會 ' + fam + ' 件' : ''].filter(Boolean).join('，') }));
    if (m.manual) w.appendChild(H('p', 'b5-warnt', { text: '資料不夠，算不出該先教哪幾件。下面先列這個病原本的出院題。' })); if (m.alone) w.appendChild(H('p', 'b5-warnt', { text: '有人要幫他給藥，可是還沒有找到人。請社工師和醫師一起決定。' }));
    sec(m.manual ? '請挑一定要會的' : '不會，就先不能回家', now, 'now'); sec('回家後三天內可以補', aft, 'after'); sec('已經會的、辦好的', ok, 'ok');
    if (clash().length) w.appendChild(H('section', 'b5-sec', { 'data-sec': 'clash' }, H('h2', '', { text: '說法不同，先請人決定再教' }), clashList()));
    if (restBy().length) w.appendChild(H('details', 'b5-more', null, H('summary', '', { text: '其他 ' + restBy().reduce(function (n, g) { return n + g.n; }, 0) + ' 題，回家後再談' }), H('ul', 'b5-ul', null, restBy().map(function (g) { return H('li', '', null, H('b', '', { text: g.who + ' ' + g.n + ' 題' }), '，' + g.due + '：' + g.L.join('、')); }))));
    w.appendChild(H('div', 'b5-allok', null, btn(D().mustAll ? '已標記「都會了」，送出時一起記' : '都會了', '', function () { D().mustAll = !D().mustAll; K.paint(); }, { id: 'b5all', disabled: block || null, 'aria-describedby': 'b5why', 'aria-pressed': String(!!D().mustAll) }), H('p', 'sm', { id: 'b5why', text: block ? '現在不能按：' + whyBlock(m) : '可不可以出院，還是由醫師決定。' })));
  }

  /* ---------- 一題一畫面（CT-E01、E02、E05、E09、B03、B05、B08） ---------- */
  var SLOT = ['說警訊', '說記什麼', '做得到', '真的有做'], SLOT_T = { '說警訊': '說得出警訊', '說記什麼': '說得出要記什麼', '做得到': '當場做得到', '真的有做': '回家真的有做' };
  function guide(a) { var g = obj(P5().guide)[a.item_id]; return g ? g : {}; }
  function stepsAll(a) { var s = obj(P5().steps)[a.item_id]; return s ? [s].concat(arr(s.more)).filter(function (y) { return arr(y.list).length; }) : []; }
  function steps(a) { var L = stepsAll(a), g = obj(D().grp)[a.item_id]; return L.filter(function (y) { return y.group === g; })[0] || L.filter(function (y) { return y.stuck; })[0] || L[0] || null; }
  function evi(a) { return obj(obj(P5().evidence)[a.item_id]); }
  function warnItem(a) { return a.item_id === 'HELP' || /^HELP_|FEVER|REDFLAG|SICK|WATCH/.test(a.item_id); }
  /* 回家以後帶紀錄來：七天裡有幾天有記，才是「真的有做」 */
  function canLog(a) { return evi(a).max === '真的做' && ['門診', '居家'].indexOf(K.b0()) >= 0; }
  function slotOf(a, z) { return z.how === '記' && Number(z.days) > 0 && K.b0() !== '電訪' ? '真的有做' : z.how === '做' && X().setting !== '電訪' ? '做得到' : warnItem(a) ? '說警訊' : '說記什麼'; }
  function canDo(a) { return X().setting !== '電訪' && evi(a).max !== '說' && (a.demo || !!steps(a) || /做/.test(evi(a).max || '')); }
  function Z(a) { var x = X(); return x.ans[a.item_id] || {}; }
  function setZ(a, o) { var x = X(), z = Object.assign({}, getZ(a), o); norm(z); x.ans[a.item_id] = z; if (!z.first) { delete x.ans[a.item_id]; x.v5d.tmp = x.v5d.tmp || {}; x.v5d.tmp[a.item_id] = z; } else if (x.v5d.tmp) delete x.v5d.tmp[a.item_id]; delete x.skip[a.item_id]; x.sent = false; }
  function getZ(a) {
    var z = Object.assign({}, obj(D().tmp)[a.item_id], Z(a)); if (!z.first || z.self || arr(z.carers).length || ['ok', 'hint', 'self', 'no'].indexOf(z.first) < 0) return z;
    // 從「轉給他看」或更正接回來的，只有舊欄位：換成分開記的樣子
    var r = z.first === 'self' ? 'hint' : z.first, who = function (w) { var l = carers().filter(function (y) { return y.learner_id === w || (w === '看護') === (y.type === '外籍看護'); })[0]; return { id: l ? l.learner_id : '', type: l ? l.type : w === '看護' ? '外籍看護' : '主要照顧者', name: l ? pname(l) : w || '家人', night: l ? nightOf(l) : null, r: 'ok' }; };
    if (!z.who || z.who === '本人') { z.self = r; if (r === 'no' && z.again) { if (!z.who2 || z.who2 === '本人') z.re = z.again; else if (z.again === 'ok') z.carers = [who(z.who2)]; } } else z.carers = [Object.assign(who(z.who), { r: r })];
    if (z.mode === '示範' || z.slot === '做得到') z.how = '做'; if (z.slot === '真的有做') z.how = '記'; if (z.promise) z.said = true; if (z.stuckStep) z.step = z.stuckStep; if (z.device) z.dev = z.device; return z;
  }
  /* 本人和每位照顧者分開記；換成現有欄位時，本人沒問就不替他填 */
  function norm(z) {
    var c = arr(z.carers).filter(function (y) { return y.r; }), okc = c.filter(function (y) { return y.r === 'ok'; })[0]; z.first = ''; z.who = '本人'; z.again = ''; z.who2 = ''; z.wid = ''; z.wid2 = '';
    if (z.self === 'ok' || z.self === 'hint') z.first = z.self;
    else if (z.self === 'no') { z.first = 'no'; if (z.re) { z.taught = true; z.again = z.re; z.who2 = '本人'; } if (okc && z.re !== 'ok') { z.taught = true; z.again = 'ok'; z.who2 = legacy(okc); z.wid2 = okc.id; } }
    else if (c.length) { var one = okc || c[0]; z.first = one.r; z.who = legacy(one); z.wid = one.id; }
  }
  function legacy(c) { return c.type === '外籍看護' ? '看護' : '家人'; }
  var RES = { ok: '會', hint: '提示後會', no: '還不會' };
  function rline(a, z) {
    var s = steps(a), L = []; if (z.self) L.push('本人' + RES[z.self] + (z.self === 'no' && z.re ? '，教過以後' + (z.re === 'ok' ? '說對了，下次再問一次' : '還是不會') : ''));
    arr(z.carers).forEach(function (c) { if (c.r) L.push(c.name + RES[c.r] + (c.night === true ? '（晚上在）' : c.night === false ? '（晚上不在）' : '')); }); if (!z.self && L.length) L.push('本人今天沒問'); if (z.how === '記' && z.days !== undefined && z.days !== '') L.push('七天記了 ' + z.days + ' 天');
    if (z.step && s) L.push('卡在第 ' + z.step + ' 步「' + stepT(s, z.step) + '」'); if (z.fail) L.push('因為' + z.fail); return L.join('，');
  }
  function stepT(s, n) { var o = arr(s.list).filter(function (y) { return Number(y.n) === Number(n); })[0] || {}; return tidy(o.t); }
  function howOpen() { var u = 'ct.how.' + uh(), v = store(u); return v ? v === 'open' : !!S().me.novice; }
  function uh() { var t = K.meId(), n = 7, i; for (i = 0; i < t.length; i++) n = (n * 31 + t.charCodeAt(i)) % 1000003; return n; }

  function question(w) {
    var x = X(), a = x.all[x.order[x.i]], z = getZ(a), g = guide(a), d = D(); x.cur = a; x.mode = 'ask'; d.saw = d.saw || {}; d.saw[a.item_id] = 1; w.classList.add('z-b5-wide');
    K.top3(w, '第 ' + (x.i + 1) + '／' + x.order.length + ' 件'); if (undis().length) w.appendChild(H('p', 'b5-undl', { role: 'note', text: '病名還沒告訴病人' }));
    var qs = safeOf(a, [g.ask, a.question]), qt = askOf(qs), Lt = H('div', 'b5-ql'), open = howOpen(), ok = !!z.first;
    K.put(Lt, [H('div', 'b5-qh', null, H('p', 'say', { text: !qs ? '不要照唸，也不要翻給他看' : canDo(a) ? '請他做給您看' : '請他用自己的話說' }), !qs ? null : H('button', 'b5-how', { type: 'button', 'aria-expanded': String(open), 'aria-controls': 'b5how', 'data-k': 'how', text: '怎麼問', click: function () { store('ct.how.' + uh(), open ? 'short' : 'open'); repaint(); } })),
      H('h1', 'ask1 b5-ask' + (qs ? '' : ' b5-undh'), { tabindex: '-1' }, qs ? K.askLines(qt) : SAY), flagged(a) && qs ? sayNote() : null, before(a), H('div', 'b5-howb', { id: 'b5how' }, howTo(a, g, open)), result(a, z), z.self === 'no' || arr(z.carers).some(function (c) { return c.r === 'no'; }) ? stuck(a, z, g) : null, z.self === 'hint' ? promise(a, z, g) : null, opts(a, z, g), toolSlot(a), lamps(a, z), full(a, z, g)]);
    var Rt = H('div', 'b5-qr', null, copies(a));
    w.appendChild(H('div', 'b5-qg', null, Lt, Rt));
    var lastOne = !x.order.some(function (i, n) { return n !== x.i && !(x.ans[i] && x.ans[i].first) && !x.skip[i]; }), why = ok ? needWhy(a, z) : '';
    w.appendChild(H('div', 'b5-bar', null, H('button', 'b5-peek', { type: 'button', 'aria-label': '看這次會留下什麼', click: function () { var e = document.getElementById('b5copies'); if (e) { e.scrollIntoView({ block: 'start', behavior: K.calm() ? 'auto' : 'smooth' }); var h = e.querySelector('h2'); if (h) h.focus({ preventScroll: true }); } } }, H('span', '', { text: ok ? '會留下四格' : '先選他答得怎樣' }), ok ? H('i', 'b5-tabs', { 'aria-hidden': 'true' }, H('b', 'w'), H('b', 'y'), H('b', 'p'), H('b', 'b')) : null),
      btn(x.one ? '改好了' : lastOne ? '看一下，送出' : '下一件', '', function () { next(a); }, { id: 'b5next', disabled: !ok || why ? true : null }), why ? H('p', 'b5-why', { role: 'status', text: why }) : null));
  }
  function needWhy(a, z) { if (z.how === '記' && (z.days === undefined || z.days === '')) return '先點七天裡有幾天有記'; if (z.first === 'no' && !z.fail) return '先選卡在哪裡，下一位才知道怎麼接'; return ''; }
  function next(a) { var x = X(), z = Z(a); x.clicks++; x.last = null; if (z.self === 'no' && z.said === undefined && z.promise) setZ(a, { promise: '' }); K.step(); }
  function before(a) {
    var s = steps(a), p = a.prev, e = evi(a), L = []; if (s && s.stuck) L.push(['上次卡在第 ' + s.stuck + ' 步「' + stepT(s, s.stuck) + '」，從這裡開始', 1]); if (a.ok_by) L.push([a.ok_by + ' 問過，說得對。問一句確認就好']); else if (p) L.push([p.role + ' ' + p.date + '：' + tidy(p.line) + (p.quote ? '。他說「' + p.quote + '」' : ''), 0]);
    if (!L.length && !Object.keys(e).some(function (k) { return e[k] && e[k].at; })) return null; return L.length ? H('div', 'b5-bf', null, L.map(function (t) { return H('p', t[1] ? 'b5-from' : '', { text: t[0] }); })) : null;
  }
  /* 怎麼問：新進展開，資深只看不同和依據；求援一直在（CT-E09） */
  function howTo(a, g, open) {
    var none = '還沒有寫，請問' + (g.who ? K.roleName(g.who) : '主責職類'), dl = function (t, v) { return [H('dt', '', { text: t }), H('dd', v ? '' : 'b5-ph', { text: v || none })]; }, kit = X().d.b.kit;
    var help = H('p', 'b5-help', null, H('span', '', { text: '拿不定就找' + (g.who ? K.roleName(g.who) : '主責職類') + '。' }), H('button', 'leave', { type: 'button', text: '請他來看', click: function () { ask4(a, g); } }));
    if (!safeOf(a, [g.ask, a.question])) return [H('details', 'b5-undk', null, H('summary', '', { text: '這題要問什麼（只給同仁看）' }), H('dl', 'b5-dl', null, dl('題目', nm(a)), dl('怎樣算會', g.ok || a.good || a.keypoint), g.notok ? dl('怎樣不算', g.notok) : null)), help];
    if (open) return [H('dl', 'b5-dl', null, dl('為什麼問', g.tip || a.why), safeOf(a, [g.ask, a.question]) ? dl('照著說', '「' + askOf(safeOf(a, [g.ask, a.question])) + '」') : dl('怎麼說', SAY), dl('怎樣算會', g.ok || a.good), dl('怎樣不算', g.notok), g.junior ? dl('第一次問，看這裡', g.junior) : null), help];
    return [g.senior ? H('p', 'b5-sen', { text: g.senior }) : H('p', 'b5-sen', { text: '算會：' + tidy(g.ok || a.good || a.keypoint || none) }), help];
  }
  function ask4(a, g) { var R = g.who || ''; modal('請誰來看這一題', H('p', 'sm', { text: '會寫成待辦，把這一題和他剛才的回答一起帶過去。' }), function (cl) { return [H('div', 'pick b5-pick2', null, arr(S().info.roles).filter(function (r) { return r.id !== K.role(); }).sort(function (p, q) { return (q.id === R) - (p.id === R); }).map(function (r) { return H('button', '', { type: 'button', text: r.name + (r.id === R ? '（主責）' : ''), click: function () { cl(); var x = X(); x.next = { role: r.id, date: '' }; D().help = D().help || {}; D().help[a.item_id] = r.id; repaint(); toast('送出時一起交給' + r.name); } }); })), K.link('先不用', cl)]; }); }
  var TL = {};
  /* 這一題用哪一個教具：題目專屬 → 藥品 → 主題；疾病的只跟著那個病的第一題出現，不每題都放 */
  function toolsOf(a) {
    var x = X(), rk = function (t, y) { var n = 9; words(t.key).forEach(function (k) { n = Math.min(n, k === y.item_id ? 0 : 'M:' + k === y.key || 'MC_' + k === y.item_id ? 1 : k === y.key ? 2 : t.kind !== '職類' && y.item_id.indexOf(k + '_') === 0 ? 3 : 9); }); return n; }, L = arr(P5().tools).map(function (t, i) { return { t: t, i: i, n: rk(t, a) }; }).filter(function (y) { return y.n < 9; }).sort(function (p, q) { return p.n - q.n || p.i - q.i; });
    if (L.length && L[0].n === 3) { var f = x.order.filter(function (i) { return x.all[i] && rk(L[0].t, x.all[i]) === 3 && !arr(P5().tools).some(function (t) { return rk(t, x.all[i]) < 3; }); })[0]; if (f && f !== a.item_id) return []; }
    return L.map(function (y) { return y.t; }).filter(function (t) { return !undis().length || !hasDx([t.title, t.first, t.act, JSON.stringify(t.conf || {})].join(' ')); });
  }
  /* 教具上的藥名用他自己的藥，不寫「第一包藥」；吃延緩糖吸收的藥，糖要換成葡萄糖（CT-A05） */
  function toolMeds() { return arr(X().d.med_names); }
  function toolSlot(a) {
    var x = X(), T = toolsOf(a), G = window.V5Tools, t = T[0], id = x.pid + '|' + a.item_id; if (!t) return null; t = Object.assign({}, t, { act: String(t.act || '').replace('「' + t.title + '」：', '') }); var c = TL[id];
    if (!c) { var body = H('div', ''), box = H('details', 'b5-tool', { on: { toggle: function () { if (!box.open || c.done) return; c.done = true; if (G && typeof G.mount === 'function') { try { c.live = G.mount(body, t, { meds: toolMeds(), items: obj(t.conf).i === '@pens' ? arr(evi(a).devices).map(function (v) { return v.name; }) : null, acarbose: toolMeds().some(function (n) { return /acarbose|醣祿/i.test(n); }) || /葡萄糖/.test(JSON.stringify(obj(P5().signs))), item: a, setting: K.b0(), inpatient: K.b0() === '住院', role: K.role(), high: arr(P5().high).map(function (h) { return h.name; }), phone: x.setting === '電訪', onChange: function (v) { c.v = v; }, onValue: function (v) { c.v = v; } }); return; } catch (e) { C().clear(body); } } K.put(body, [H('p', 'b5-q', { text: '「' + tidy(t.first) + '」' }), H('p', '', { text: (t.who || '病人') + '動手：' + tidy(t.act) + '。' }), t.rule ? H('p', 'sm', { text: t.rule }) : null, t.not ? H('p', 'b5-warnt', { text: '這時候不要用：' + t.not }) : null]); } } }, H('summary', '', null, t.title, H('small', '', { text: t.act }))); box.appendChild(body); c = TL[id] = { box: box, tool: t }; }
    return c.box;
  }
  function toolVal(iid) { var c = TL[X().pid + '|' + iid]; if (!c) return null; var v = c.v; try { if (c.live && c.live.value) v = c.live.value(); } catch (e) { v = c.v; } if (v === null || v === undefined) return null; var o = obj(v); return { tool_id: c.tool.tool_id, element_id: o.element_id || '', value: typeof v === 'object' ? String(o.value || '') : String(v), num: typeof o.num === 'number' ? o.num : null, done: o.done !== false, why: o.why || '', line: String(o.line || '').slice(0, 80) }; }
  function opts(a, z, g) {
    var L = words(g.opts).slice(0, 6); if (!L.length) return null; var go = goOf(g, z.opt);
    return H('div', 'b5-opt', null, H('p', 'subl', { text: '他怎麼答（有像的就點）' }), H('div', 'b5-ops', { role: 'group', 'aria-label': '他怎麼答' }, L.map(function (t) { var on = z.opt === t; return H('button', '', { type: 'button', 'aria-pressed': String(on), 'data-k': 'opt|' + t, text: t, click: function () { setZ(a, { opt: on ? '' : t }); repaint(); } }); })), go ? H('p', 'b5-go2', { role: 'status' }, H('b', '', { text: '接著' }), go) : null);
  }
  function goOf(g, o) { if (!o) return ''; if (g.go && typeof g.go === 'object') return g.go[o] || ''; var s = String(g.go || ''), i = s.indexOf(o + '→'); if (i < 0) return ''; var t = s.slice(i + o.length + 1), e = t.search(/\s[^\s→]+→/); return tidy(e < 0 ? t : t.slice(0, e)); }
  function result(a, z) {
    var x = X(), d = D(), fi = needInterp(selfLang()) && d.interp === '家人', can = canDo(a), say = can && z.how === '做' ? ['自己做對', '提示後做對'] : ['說得對', '提示後說對'], c = arr(z.carers), pick = function (v) { return K.guard(function () { var cl = x.clicks++; setZ(a, { self: z.self === v ? '' : v, re: '', fail: v === 'no' ? z.fail : '', opened: 1 }); if (cl >= 0) repaint(); }); };
    var B = [[ 'ok', say[0], '不用提示' ], ['hint', say[1], '下次再問一次'], ['no', '還不會', '現在教一次']];
    return H('div', 'b5-res', null, can ? H('div', 'b5-hw', null, H('p', 'subl', { text: '您怎麼知道的' }), chips('怎麼知道的', [{ t: '他做給我看', v: '做' }, { t: '只用說的', v: '說' }].concat(canLog(a) ? [{ t: '看他帶來的紀錄', v: '記' }] : []), z.how || '', function (v) { setZ(a, { how: v }); repaint(); }, 'tight'), z.how === '記' ? [H('p', 'subl', { text: '最近七天，有幾天有記' }), chips('七天有幾天', [0, 1, 2, 3, 4, 5, 6, 7].map(function (n) { return { t: String(n), v: n }; }), z.days, function (v) { setZ(a, { days: v }); repaint(); }, 'tight')] : null, devs(a, z)) : null,
      H('p', 'subl', { text: '本人' }), fi ? H('p', 'b5-warnt', { text: '家人幫忙翻，不能記「' + say[0] + '」。請找通譯再問一次。' }) : null,
      H('div', 'res b5-r3', { role: 'group', 'aria-label': '本人的結果' }, B.map(function (r) { return H('button', '', { type: 'button', 'data-res': r[0], 'data-k': 'res|' + r[0], 'aria-pressed': String(z.self === r[0]), disabled: r[0] === 'ok' && fi || null, click: pick(r[0]) }, glyph(a.ch, r[0]), H('span', '', null, r[1], H('small', '', { text: r[2] }))); })),
      c.map(function (y, n) { return carerRow(a, z, y, n); }), H('div', 'side b5-qs', null, H('button', 'leave', { type: 'button', 'data-res': 'fam', 'data-k': 'res|fam', text: c.length ? '再加一位家人或看護' : '家人會', click: function () { famAdd(a, z); } }), H('button', 'leave', { type: 'button', text: '他今天不想談', click: function () { delete x.ans[a.item_id]; x.skip[a.item_id] = '病人不想談'; K.step(); } }), H('button', 'leave', { type: 'button', text: '今天沒談到', click: function () { K.skip(a); } }), H('button', 'leave', { type: 'button', text: '他沒辦法回答', click: function () { K.cant(a); } }), !flagged(a) && safeOf(a, [guide(a).ask, a.question]) ? H('button', 'leave', { type: 'button', text: '轉給他看', click: function () { K.duo(Object.assign({}, a, { question: askOf(safeOf(a, [guide(a).ask, a.question])) }), false, '本人'); } }) : null));
  }
  function devOf(a, z) { var L = arr(evi(a).devices); return z.dev ? (z.dev === '別的' ? '' : z.dev) : z.how === '做' && L.length === 1 ? L[0].name : ''; }
  function devs(a, z) { var L = arr(evi(a).devices); if (L.length < 2 || z.how !== '做') return null; return H('div', '', null, H('p', 'subl', { text: '哪一支' }), chips('哪一支', L.map(function (v) { return v.name; }).concat(['別的']), z.dev || '', function (v) { setZ(a, { dev: v }); repaint(); }, 'tight'), z.dev ? null : H('p', 'sm', { text: '沒選哪一支，只能當先問，不算做得到。' })); }
  function famAdd(a, z) {
    var used = arr(z.carers).map(function (c) { return c.id; }), L = carers().filter(function (l) { return used.indexOf(l.learner_id) < 0; }), put = function (l) { setZ(a, { carers: arr(z.carers).concat([{ id: l.learner_id, type: l.type, name: pname(l), night: nightOf(l), r: 'ok' }]) }); K.paint(); };
    if (!L.length) return addCarer(put); modal('哪一位會', H('p', 'sm', { text: '各記各的，不會算到病人身上。' }), function (cl) { return [H('div', 'pick', null, L.map(function (l) { return H('button', '', { type: 'button', text: pname(l) + '（' + lineOf(l) + '）', click: function () { cl(); put(l); } }); }), H('button', '', { type: 'button', text: '別的人', click: function () { cl(); addCarer(put); } })), K.link('先不要', cl)]; });
  }
  function carerRow(a, z, y, n) {
    var up = function (o) { var L = arr(z.carers).slice(); L[n] = Object.assign({}, y, o); setZ(a, { carers: L }); repaint(); }, fi = needInterp((carers().filter(function (l) { return l.learner_id === y.id; })[0] || {}).lang) && D().interp === '家人';
    return H('div', 'b5-cr', null, H('p', 'subl', null, y.name, H('button', 'leave', { type: 'button', text: '拿掉', 'aria-label': '拿掉' + y.name, click: function () { setZ(a, { carers: arr(z.carers).filter(function (q) { return q !== y; }) }); repaint(); } })), chips(y.name + '會不會', [{ t: '會', v: 'ok', off: fi }, { t: '提示後會', v: 'hint' }, { t: '還不會', v: 'no' }], y.r, function (v) { up({ r: v }); }, 'tight'), y.night === null || y.night === undefined ? chips(y.name + '晚上在不在', [{ t: '晚上也在', v: true }, { t: '晚上不在', v: false }], y.night, function (v) { var d = D(); d.night = d.night || {}; d.night[y.id] = v; up({ night: v }); }, 'tight') : H('p', 'sm', { text: y.night ? '晚上也在' : '晚上不在' }));
  }
  /* 還不會：卡在哪一步、為什麼、教一次、說好一件事 */
  function stuck(a, z, g) {
    var tl = tellOf(a, g), s = steps(a), x = X(), self = z.self === 'no', cur = s && z.step ? arr(s.list).filter(function (y) { return Number(y.n) === Number(z.step); })[0] : null, twice = s && z.step && Number(s.stuck) === Number(z.step) && Number(s.times || 1) >= 1;
    var six = arr(obj(S().info.enums).TB_FAIL).filter(function (t) { return t !== '其他'; }); if (six.length < 6) six = ['聽不懂', '記不住', '做不到', '不願意', '時間不夠', '身體不適'];
    return H('section', 'b5-stk', { 'aria-label': '還不會，接著做' },
      s ? [H('h2', '', { text: '卡在哪一步？點那一格' }), stepsAll(a).length > 1 ? chips('哪一種', stepsAll(a).map(function (y) { return { t: y.name, v: y.group }; }), s.group, function (v) { D().grp = D().grp || {}; D().grp[a.item_id] = v; setZ(a, { step: '' }); repaint(); }, 'tight') : null, H('ol', 'b5-steps', { 'aria-label': s.name || '步驟' }, arr(s.list).map(function (y) { var on = Number(z.step) === Number(y.n), was = Number(s.stuck) === Number(y.n); return H('li', '', null, H('button', (on ? 'on' : '') + (was ? ' was' : ''), { type: 'button', 'aria-pressed': String(on), 'data-k': 'st|' + y.n, 'aria-label': '第 ' + y.n + ' 步，' + tidy(y.t) + (was ? '，上次卡在這裡' : ''), click: function () { setZ(a, { step: on ? '' : y.n, fail: z.fail || '' }); repaint(); } }, H('i', '', { text: y.n }), H('span', '', { text: tidy(y.t) }), was ? H('small', '', { text: '上次' }) : null)); })), cur ? H('div', 'b5-fix', { role: 'status' }, H('b', '', { text: '第 ' + cur.n + ' 步這樣教' }), H('p', '', { text: cur.fix || '還沒有寫教法，請問主責職類' }), twice ? H('p', 'b5-warnt', { text: '這一步卡第 ' + (Number(s.times || 1) + 1) + ' 次了，換個方法。' + (cur.twice || '改用圖、改請家人做，或換一種裝置。') }) : null) : null] : null,
      z.first === 'no' ? [H('h2', '', { text: '為什麼卡住？' }), chips('卡在哪裡', six, z.fail || '', function (v) { setZ(a, { fail: v }); repaint(); }), z.fail === '身體不適' ? H('p', 'b5-warnt', { text: '先看他有沒有不舒服，再決定要不要教。' }) : null] : null,
      H('div', 'b5-tc', null, H('h2', '', { text: g.next ? '換這樣說' : '這樣教' }), !flagged(a) && safeOf(a, [g.next]) ? H('p', 'b5-q', { text: '「' + askOf(g.next) + '」' }) : null, a.item_id === 'HELP' ? K.helpBy3(a) : tl.length ? H('ul', 'dor', null, K.doRows(tl)) : sayNote(), a.hb ? K.hbBox(a.hb, a.hb.state !== 'ok') : null, mute(a, K.teachLines(a)) ? null : H('button', 'leave', { type: 'button', text: '轉給他看重點', click: function () { X().ans[a.item_id].fail = z.fail || ''; K.duo(a, true, '本人', true); } })),
      self ? [H('h2', '', { text: '教過以後，再請他說一次' }), chips('再說一次', [{ t: '說對了', v: 'ok' }, { t: '還是不會', v: 'no' }, { t: '還沒再問', v: '' }], z.re || '', function (v) { setZ(a, { re: v, taught: true }); repaint(); }, 'tight')] : null, promise(a, z, g));
  }
  function promise(a, z, g) {
    var s = steps(a), cur = s && z.step ? stepT(s, z.step) : '', def = z.promise !== undefined && z.promise !== '' ? z.promise : cur ? '下次再試一次「' + cur + '」' : tidy(flagged(a) ? '' : safeOf(a, [a.undis ? '' : g.say, a.keypoint, a.title])).split('。')[0]; if (X().ans[a.item_id] && !z.promise && z.promise !== '') X().ans[a.item_id].promise = def;
    return H('div', 'b5-pr', null, H('h2', '', { text: '這次先說好' }), H('div', 'b5-prr', null, H('label', '', null, H('span', 'sr', { text: '他答應做的一件事' }), H('input', '', { maxlength: '40', value: def, 'data-k': 'prom|' + a.item_id, autocomplete: 'off', on: { input: function (e) { var q = X().ans[a.item_id]; q.promise = e.target.value; redrawCopies(a); } } })), H('button', 'b5-tick', { type: 'button', 'aria-pressed': String(!!z.said), 'data-k': 'said', click: function () { setZ(a, { said: !z.said, promise: (X().ans[a.item_id].promise || def).trim() }); repaint(); } }, icon('ok'), H('span', '', { text: z.said ? '他答應了' : '他答應了嗎？' }))), H('p', 'sm', { text: z.said ? '下次見面會先問這一件。' : '他點頭才按，沒按就不會記。' }));
  }
  /* 四種證明：口述不能點亮「做得到」 */
  function lamps(a, z) {
    var e = evi(a), mx = e.max || (a.demo ? '真的做' : '說'), L = mx === '說' ? SLOT.slice(0, 2) : mx === '做' ? SLOT.slice(0, 3) : SLOT, me = z.first ? slotOf(a, z) : '', hit = z.self === 'ok' || z.re === 'ok' || !z.self && arr(z.carers).some(function (c) { return c.r === 'ok'; }), dv = arr(e.devices), noDev = me === '做得到' && dv.length > 1 && !z.dev;
    return H('section', 'b5-lamps', { 'aria-label': '他會到什麼程度' }, H('h2', '', { text: '他會到什麼程度' }), H('ul', '', null, L.map(function (k) { var o = e[k], on = !!(o && o.at), now = me === k && hit && !noDev && z.self !== 'hint'; return H('li', (on ? 'on' : '') + (now ? ' now' : ''), null, H('i', '', { 'aria-hidden': 'true' }), H('b', '', { text: SLOT_T[k] }), H('small', '', { text: now ? '這次' + (z.how === '做' ? '做到了' : z.how === '記' ? '七天記了 ' + z.days + ' 天' : '說對了') : on ? [md(o.at) || o.at, o.by, o.who && o.who !== '本人' ? o.who : ''].filter(Boolean).join(' ') : k === '做得到' ? '要當場做一次' : k === '真的有做' ? '回家後看紀錄' : '還沒問' })); })), dv.length > 1 ? H('p', 'sm', { text: dv.map(function (v) { return v.name + '：' + (v.ok ? '會' : '還不會'); }).join('；') }) : null);
  }
  /* 往下拉就是完整版：同一張、同一組答案（CT-E02） */
  function full(a, z, g) {
    var d = D(), on = !!d.full, x = X(), sw = function () { d.full = !on; d.sw = (d.sw || 0) + 1; repaint(); }, E = on ? elems() : [], q = x.draftQ && x.draftQ[a.item_id];
    return H('section', 'b5-full', { 'aria-label': '完整內容' }, H('label', 'b5-quote', null, H('span', '', { text: '他說了什麼（選填，照他的話寫）' }), H('input', '', { id: 'zq', maxlength: '60', autocomplete: 'off', 'data-k': 'quote', value: q !== undefined ? q : z.quote || '', on: { input: function (e) { x.draftQ = x.draftQ || {}; x.draftQ[a.item_id] = e.target.value; if (x.ans[a.item_id]) x.ans[a.item_id].quote = e.target.value; else { d.tmp = d.tmp || {}; d.tmp[a.item_id] = Object.assign({}, d.tmp[a.item_id], { quote: e.target.value }); } redrawCopies(a); } } })),
      H('button', 'b5-fsw', { type: 'button', 'aria-expanded': String(on), 'data-k': 'full', click: sw }, H('span', '', { text: on ? '收起來，只看重點' : '往下看完整的' }), H('small', '', { text: on ? '填過的都留著' : '判準、例外、量測、藥物細節。不展開，就寫「這次沒評估」' })),
      on ? H('div', 'b5-fb', null, H('dl', 'b5-dl', null, [['怎樣算會', g.ok || a.good], ['怎樣不算', g.notok], ['別人可以先做', g.others], ['依據', g.basis || g.src]].map(function (r) { return r[1] ? [H('dt', '', { text: r[0] }), H('dd', '', { text: r[1] })] : null; })), words(g.full).length ? H('div', '', null, H('h3', '', { text: '有時間，再問這幾件' }), H('ul', 'b5-ul', null, words(g.full).map(function (t) { return H('li', '', { text: t }); }))) : null, E.length ? H('div', '', null, H('h3', '', { text: '量到的、看到的' }), E.map(elem)) : null, a.hb && z.self !== 'no' ? K.hbBox(a.hb) : null, arr(x.d.high).length && a.item_id.indexOf('MC_') === 0 ? H('p', 'sm', null, H('a', '', { href: '#/p/' + x.pid + '/drug', text: '他的藥，手冊寫了什麼' })) : null) : null);
  }
  function elems() { return arr(X().d.b.elements_bedside).filter(function (e) { return (e.due || !e.current) && (e.numeric || arr(e.options).length && arr(e.options).length <= 5); }).slice(0, 4); }
  function elem(e) { var d = D(), v = obj(d.vals)[e.id] || '', set = function (t) { d.vals = d.vals || {}; if (t === '') delete d.vals[e.id]; else d.vals[e.id] = t; }; return H('div', 'b5-el', null, H('p', 'subl', { text: e.name + (e.unit ? '（' + e.unit + '）' : '') }), e.numeric ? H('input', '', { inputmode: 'decimal', maxlength: '8', 'aria-label': e.name, 'data-k': 'el|' + e.id, value: v, on: { input: function (ev) { set(ev.target.value.trim()); } } }) : chips(e.name, e.options, v, function (t) { set(v === t ? '' : t); repaint(); }, 'tight'), v === '' ? H('small', 'b5-ph', { text: '這次沒評估' }) : e.mine === false ? H('small', 'b5-ph', { text: '會記成「觀察到的事」，正式評估留給主責職類' }) : null); }

  /* ---------- 這次會留下：四聯單（CT-E01、H08） ---------- */
  function talked() { var x = X(); return x.order.filter(function (i) { return x.ans[i] && x.ans[i].first; }); }
  function four(cur) {
    var x = X(), T = talked(), o = { rec: [], hand: [], to: '', pt: [], ix: [] }, N = x.next || K.suggestNext(), title = function (i) { return nm(x.all[i]); };
    T.forEach(function (i) {
      var a = x.all[i], z = getZ(a), g = guide(a), s = steps(a); if (z.first === 'cant') { o.rec.push(title(i) + '：今天無法評估'); return; } o.rec.push(title(i) + '：' + (z.self || arr(z.carers).length ? rline(a, z) : K.line(z)) + (z.quote ? '。他說「' + z.quote + '」' : ''));
      var tv = toolVal(i); if (tv && tv.line) o.rec.push(tidy(tv.line)); if (K.mark(z) !== 'ok') o.hand.push(z.step && s ? '從第 ' + z.step + ' 步「' + stepT(s, z.step) + '」接著' : '再問「' + title(i) + '」' + (g.next && z.self === 'no' && !flagged(a) ? '，先說：' + lead1(g.next) : ''));
      if (z.said && z.promise) o.pt.push('說好了：' + tidy(z.promise)); else if (i === 'HELP') o.pt.push('求助單：哪些情況先求救'); else if (g.say) o.pt.push(tellOf(a, g).length ? lead1(tellOf(a, g)[0]) : '這題請當面說，紙上不寫病名');
      var sl = slotOf(a, z), hit = z.self === 'ok' || z.re === 'ok' || !z.self && arr(z.carers).some(function (c) { return c.r === 'ok'; }), nd = sl === '做得到' && arr(evi(a).devices).length > 1 && !z.dev, demo = canDo(a) && ['做得到', '真的有做'].indexOf(sl) < 0; o.ix.push({ t: nd ? '還差：選哪一支' : z.self === 'hint' ? SLOT_T[sl] + '：可以算，還沒過' : SLOT_T[sl] + '：可以算，' + (hit ? '過了' : '還沒過'), ok: hit && !nd && z.self !== 'hint' }); if (demo) o.ix.push({ t: '當場做得到：還差做一次', ok: false }); if (evi(a).max === '真的做' && sl !== '真的有做') o.ix.push({ t: '回家真的有做：還差回家後的紀錄', ok: false });
    });
    Object.keys(x.skip).forEach(function (i) { if (x.all[i] && x.order.indexOf(i) >= 0) { o.rec.push(title(i) + '：今天沒談（' + x.skip[i] + '）'); } }); var h = obj(D().help); Object.keys(h).forEach(function (i) { if (x.all[i]) o.hand.push('請' + K.roleName(h[i]) + '來看「' + title(i) + '」'); });
    var up = Object.keys(obj(D().vals)).length; if (up) o.rec.push('量到的、看到的 ' + up + ' 項'); o.to = N && N.role ? K.roleName(N.role) + (N.date || N.date2 ? '，' + md(N.date || N.date2) : N.role === 'RN' && K.b0() === '住院' ? '，下一班' : '') : ''; o.ix = o.ix.filter(function (y, n, A) { var f = A.map(function (q) { return q.t; }).indexOf(y.t); if (f < n) A[f].n = (A[f].n || 1) + 1; return f === n; }); o.pt = o.pt.filter(function (y, n) { return o.pt.indexOf(y) === n; }); return o;
  }
  /* 好幾題落在同一格：寫幾題裡過了幾題，不並排兩句相反的話 */
  function ixMerge(L) { var G = {}, out = []; L.forEach(function (y) { var m = /^(.+)：可以算，(過了|還沒過)$/.exec(y.t), c = y.n || 1; if (!m) { out.push(y); return; } var g = G[m[1]]; if (!g) { g = G[m[1]] = { k: m[1], all: 0, ok: 0 }; out.push(g); } g.all += c; if (m[2] === '過了') g.ok += c; }); var DO = SLOT_T['做得到'], z0 = out.filter(function (g) { return !g.k && g.t === DO + '：還差做一次'; })[0]; if (z0 && G[DO]) { out.splice(out.indexOf(z0), 1); G[DO].more = z0.n || 1; } return out.map(function (g) { return !g.k ? g : g.more ? { t: g.k + '：談 ' + g.all + ' 題，過了 ' + g.ok + ' 題。還有 ' + g.more + ' 題要當場做', ok: false } : { t: g.all === 1 ? g.k + '：可以算，' + (g.ok ? '過了' : '還沒過') : g.k + '：談 ' + g.all + ' 題，過了 ' + g.ok + ' 題', ok: g.ok === g.all }; }); }
  var was = {};
  function copies(cur, fin) {
    var o, err = false; try { o = four(cur); } catch (e) { o = { rec: [], hand: [], to: '', pt: [], ix: [] }; err = true; } var n = o.rec.length, later = err ? '送出後再算' : '', li = function (L, none) { return L.length ? H('ul', '', null, L.slice(-4).map(function (t) { return H('li', '', { text: t }); }), L.length > 4 ? H('li', 'sm', { text: '前面還有 ' + (L.length - 4) + ' 行' }) : null) : H('p', 'b5-ph', { text: later || none }); };
    var nT = fin ? talked().length : 0, more0 = nT ? o.rec.slice(nT) : o.rec; var C4 = [['w', '紀錄', nT ? [H('p', '', { text: '上面這 ' + nT + ' 件，寫進病歷' }), more0.length ? li(more0, '') : null] : li(o.rec, '點了答案，這裡就寫')], ['y', '交給誰', o.hand.length ? [H('p', '', null, H('b', '', { text: o.to || '收尾時選' })), li(o.hand, '')] : fin && o.to && n ? [H('p', '', null, H('b', '', { text: o.to })), H('p', 'sm', { text: K.b0() === '出院' ? '聯絡他，問回家後怎麼樣' : '這次都說對了，下次確認一句就好' })]: H('p', 'b5-ph', { text: later || (n ? '沒有要交代的' : '還沒有') })], ['p', '他帶走哪一句', li(o.pt, n ? '這次沒有新的句子' : '還沒有')], ['b', '指標', o.ix.length ? H('ul', '', null, ixMerge(o.ix).slice(0, 5).map(function (y) { return H('li', y.ok ? 'b5-hit' : '', null, y.ok ? icon('ok') : null, y.t); })) : H('p', 'b5-ph', { text: later || '還沒有可以算的' })]];
    var box = H('section', 'b5-copies', { id: 'b5copies', 'aria-label': '這次會留下' }, H('h2', '', { tabindex: '-1', text: '這次會留下' }), H('div', 'b5-pad', null, C4.map(function (c, i) { var e = H('article', 'b5-c b5-c-' + c[0], { 'data-c': c[0] }, H('header', '', null, H('h3', '', { text: c[1] }), H('span', '', { text: '還沒送出' })), c[2]), t = e.textContent; if (was[c[0]] !== undefined && was[c[0]] !== t && !K.calm()) { e.classList.add('z-b5-ink'); e.style.setProperty('--i', i); } was[c[0]] = t; return e; })), H('p', 'sm', { text: '記一次就好，四個地方都從這裡來。' }));
    return box;
  }
  function redrawCopies(a) { var e = document.getElementById('b5copies'); if (e) e.replaceWith(copies(a)); }
  function lineOf5(a, z) { z = getZ(a); return z.self || arr(z.carers).length ? rline(a, z) : K.line(z); }
  function preview(Zb, stop) { if (stop && !talked().length) return; was = {}; Zb.appendChild(copies(null, true)); }

  /* ---------- 收尾 ---------- */
  function closing(A, stop, fx, miss0) {
    if (stop || fx) return; var x = X(), v = P5(), d = D(), out = K.b0() === '出院', T = talked(), hi = arr(v.high).filter(function (h) { return !h.met && !(h.item_id && T.indexOf(h.item_id) >= 0); }), m = v.must;
    if (hi.length) A.appendChild(H('div', 'blk b5-hi', null, H('h2', '', null, icon('alert'), hi.map(function (h) { return h.name; }).join('、') + ' 還沒談'), H('p', '', { text: d.highTo ? '已交給藥師今天完成。送出後會排進藥師的待辦。' : '這種藥用錯或突然停，會馬上出事。現在談，或交給藥師今天完成。' }), H('div', 'chips', null, hi.map(function (h) { return h.item_id && x.all[h.item_id] ? btn('現在談 ' + h.name, 'b2', function () { talk(h.item_id); }) : null; }), btn(d.highTo ? '不交給藥師了' : '交給藥師今天完成', 'b2', function () { d.highTo = d.highTo ? '' : 'PH'; K.paint(); }, { 'aria-pressed': String(!!d.highTo) })))); if (hi.length && out && !d.highTo) miss0.push(hi[0].name + ' 還沒談，也還沒交給藥師');
    if (m) { var n = needLeft(); A.appendChild(H('div', 'blk', null, H('h2', '', { text: '回家前要會' }), H('p', '', { text: m.manual ? '這張清單請人工挑。' : n ? '還差 ' + n + ' 件。' + (out ? '今天要回家，還不會的會排給人，也請告訴醫師。' : '這次送出後會再算一次。') : '每一件都有人會了。' }), H('a', '', { href: '#/p/' + x.pid + '/must', text: '看整張清單' }))); }
    if (carers().length && T.length) A.appendChild(H('div', 'blk', null, H('h2', '', { text: '單子給誰' }), chips('單子給誰', people().map(function (l) { return { t: l.type === '本人' ? '本人' : pname(l), v: l.type }; }), sheetTo(), function (v) { d.sheetTo = v; repaint(); }, 'tight')));
  }
  /* 單子給誰：有人幫他給藥就先給那一位，同仁可以改 */
  function sheetTo() { var d = D(), g = carers().filter(function (l) { return l.giver; })[0]; return d.sheetTo || (g ? g.type : '本人'); }
  /* 換成後端要的欄位（合約第 4 節）；原來的欄位照舊 */
  function payload(p, stop) {
    var x = X(), d = D(), once = false; var given = arr(x.d.asks).map(function (y) { return y.item_id; }); arr(p.items).forEach(function (it) {
      var a = x.all[it.item_id], z = getZ(a); if (given.indexOf(it.item_id) < 0) it.manual = true; if (!z.first || z.first === 'cant') { if (it.reason === '病人不想談') it.word = '病人不談'; return; } var c = arr(z.carers).filter(function (y) { return y.r; });
      if (guide(a).ask) it.q = askOf(guide(a).ask).slice(0, 80); it.slot = slotOf(a, z); it.mode = it.slot === '做得到' ? '示範' : '口述'; if (z.how === '記') it.days = Number(z.days) || 0; it.device = devOf(a, z); it.stuckStep = z.step ? Number(z.step) : null; it.stuck = z.fail ? { why: z.fail, note: z.opt ? '他的回答：' + z.opt : '' } : null; it.promise = z.said && z.promise ? z.promise.trim() : ''; it.says = z.quote || ''; it.opt = z.opt || ''; it.quote = z.quote || ''; it.fail = z.fail || '';
      it.who = z.wid || '本人'; it.who2 = z.again ? z.wid2 || '本人' : ''; it.word = z.first === 'ok' ? '會' : z.first === 'no' ? '還不會' : '提示後會'; if (c.length) { it.carers = c.map(function (y) { return { learner_id: y.id, result: y.r, word: RES[y.r], night: y.night === undefined ? null : y.night }; }); it.night = c[0].night === undefined ? null : c[0].night; } var tv = toolVal(it.item_id); if (tv) it.tool = tv; 
      if (!once) { once = true; it.values = Object.keys(obj(d.vals)).map(function (k) { var e = arr(x.d.b.elements_bedside).filter(function (y) { return y.id === k; })[0] || {}, v = d.vals[k]; return { element_id: k, value: String(v), num: e.numeric && !isNaN(Number(v)) ? Number(v) : null }; }); }
      if (tv && tv.done && tv.element_id) it.values = arr(it.values).filter(function (q) { return q.element_id !== tv.element_id; }).concat([{ element_id: tv.element_id, value: tv.value, num: tv.num }]);
    });
    p.v5 = { screen: 'v5', modeStart: d.start || '快速', modeEnd: d.full ? '完整' : '快速', scope: Object.keys(obj(d.saw)), occurredAt: '', waitSec: Math.round((x.waitMs || 0) / 1000), seen: arr(d.seen), lang: d.lang || '', interp: d.interp || '', sheetTo: sheetTo(), sheetSay: d.sheetSay || '', allOk: !!d.mustAll, toPH: d.highTo ? arr(P5().high).filter(function (h) { return !h.met; }).map(function (h) { return h.name; }) : [] }; x.sentFour = four(null);
  }
  /* 本人和每一位照顧者各送一列：後端一列只認一個回答的人。照顧者在前、本人在後，下一位看到的是本人的結果 */
  function spread(p) {
    var x = X(), out = [], n = 0; arr(p.items).forEach(function (it) {
      var a = x.all[it.item_id], z = getZ(a || {}), c = arr(z.carers).filter(function (y) { return y.r && y.id; }); if (!it.word || !z.self && c.length < 2 || !c.length) { out.push(it); return; }
      var main = z.self ? '' : it.who, more = c.filter(function (y) { return y.id !== main; }).slice(0, Math.max(0, 12 - p.items.length - n)); n += more.length;
      more.forEach(function (y) { out.push({ item_id: it.item_id, learner_id: it.learner_id, variant_id: it.variant_id, title: it.title, q: it.q, mode: it.mode, slot: it.slot, device: it.device, days: it.days, manual: it.manual, first: y.r, who: y.id, night: y.night === true, fail: y.r === 'ok' ? '' : z.fail || '其他', word: RES[y.r] }); });
      if (z.self && more.length === c.length) { it.again = z.re || ''; it.who2 = z.re ? '本人' : ''; it.taught = !!z.re; it.night = null; } out.push(it);
    });
    p.items = out; if (n && !(p.next && p.next.role)) p.next = { role: K.suggestNext().role, date: '', kind: '衛教' }; x.sentIds = out.map(function (i) { return i.item_id; }); return p;
  }
  /* 更正時接回來：同一題的好幾列合回一題 */
  function joined(L) {
    var ids = [], ans = {}, G = {}; L.forEach(function (i) { if (!G[i.item_id]) { G[i.item_id] = []; ids.push(i.item_id); } G[i.item_id].push(i); });
    ids.forEach(function (id) { var g = G[id], m = g[g.length - 1]; if (g.length < 2) { ans[id] = Object.assign({}, m); return; } ans[id] = Object.assign({}, m, { self: m.who && m.who !== '本人' ? '' : m.first === 'self' ? 'hint' : m.first, how: m.slot === '做得到' ? '做' : m.slot === '真的有做' ? '記' : '', dev: m.device || '', step: m.step || '', re: m.again || '' }); ans[id].carers = (ans[id].self ? g.slice(0, -1) : g).map(function (o) { var l = carers().filter(function (y) { return y.learner_id === o.who_id; })[0]; return { id: o.who_id || '', type: l ? l.type : '主要照顧者', name: l ? pname(l) : o.who, night: !!o.night, r: o.first === 'self' ? 'hint' : o.first }; }); norm(ans[id]); });
    return { order: ids, ans: ans };
  }
  var RC = null; function keepReceipt(r, pid, pv) { RC = { pid: pid, rc: r.receipt || null, must: r.must || null, booked: r.rest_booked || 0, enc: r.encounter_id, pv: pv }; }
  function sent(r) { keepReceipt(r, X().pid, X().sentFour); }
  var F4 = [['record', 'w', '紀錄'], ['task', 'y', '交給誰'], ['sheet', 'p', '他帶走哪一句'], ['metric', 'b', '指標']], NAME = { record: ['已存', '沒存好'], task: ['有人接了', '還沒有人接'], sheet: ['單子印了', '單子還沒印'], metric: ['已經算進去', '還不能算'] };
  function four4(f, state) { return H('div', 'b5-pad b5-rc', { 'aria-label': '四個地方' }, F4.map(function (k) { var y = obj(f)[k[0]], ok = y && y.ok, nil = y && !state && /^(沒有|這次沒有)/.test(y.t || ''), t = state || (nil ? (k[0] === 'task' ? '沒有新的要交代' : tidy(y.t)) : y ? NAME[k[0]][ok ? 0 : 1] : '沒有回報'); return H('article', 'b5-c b5-c-' + k[1] + (ok && !state ? ' b5-ok' : ''), { 'data-rc': k[0] }, H('header', '', null, H('h3', '', { text: k[2] }), H('span', '', null, nil ? null : icon(state ? 'wait' : ok ? 'ok' : 'wait'), t)), y && y.t && !nil && y.t !== t ? H('p', '', { text: y.t }) : null); })); }
  function receipt(P, c) {
    var x = X(), v = P5(), R = RC && RC.pid === x.pid ? RC : null; if (!R || c.stop && !R.rc) return; var rc = R.rc;
    P.appendChild(rc && rc.state && rc.state !== '已提交' ? H('p', 'b5-warnt', { role: 'alert', text: '這筆沒存完，請再送一次。' }) : H('p', 'b5-rid', { role: 'status', text: '收據 ' + (rc && rc.id ? String(rc.id).slice(-6) : '沒有收據碼') + '。' + (R.booked ? '另外 ' + R.booked + ' 題沒談到，已經排給人。' : '') })); if (rc && rc.four) P.appendChild(four4(rc.four));
    var bad = rc && rc.four ? F4.filter(function (k) { var y = rc.four[k[0]]; return y && !y.ok && !/^這次沒有/.test(y.t || ''); }) : []; if (bad.length && rc.id) P.appendChild(H('button', 'leave', { type: 'button', text: '更新這四格', click: K.guard(function () { K.call('v5.receipt', { id: rc.id, personId: x.pid }, function (r) { if (r && r.four) { RC.rc.four = r.four; K.paint(); } toast('更新了'); }); }) }));
    var m = R.must || v.must; if (m) { if (R.must) v.must = R.must; var n = needLeft(); P.appendChild(H('p', '', null, n ? '回家前還差 ' + n + ' 件。' : '回家前要會的，都有人會了。', H('a', '', { href: '#/p/' + x.pid + '/must', text: '看清單' }))); }
  }
  function holdPage(w) {
    var x = X(), q = Q.filter(function (y) { return y.idem === x.hold; })[0]; K.head(w, true);
    w.appendChild(H('h1', 'ask1 mid', { tabindex: '-1', text: '已經存在這支手機' })); w.appendChild(H('p', 'b5-sum', { role: 'status', text: q ? '正在背景送出，可以先看下一位。送到了，右下角會寫「完成」。' : '送出了。' })); w.appendChild(H('div', 'b5-hold', null, four4({}, q ? '送出中' : '已存'))); if (q) w.appendChild(H('ul', 'b5-ul', null, q.four.rec.map(function (t) { return H('li', '', { text: t }); })));
    w.appendChild(H('div', 'side', null, btn('看下一位病人', '', function () { location.hash = '#/'; }), K.link('要更正，等送到再改', function () { toast('送到以後，回這一頁按「更正這次紀錄」'); })));
  }
  function failed(e) {
    var x = X(), on = x && x.d && x.d.v5; if (e.code === 'HIGH_MED_REQUIRED') {
      /* 畫面開著的時候別人剛加的藥：補進這一頁，交給藥師才會帶到它 */
      if (on) { var hi = P5().high = arr(P5().high); arr(e.extra && e.extra.meds).forEach(function (m) { var o = hi.filter(function (y) { return y.med_id === m.med_id || y.name === m.name; })[0]; if (o) o.met = false; else hi.push({ med_id: m.med_id, name: m.name, item_id: m.item_id, met: false }); }); }
      modal('今天要出院，高警訊藥還沒談', H('div', '', null, arr(e.extra && e.extra.meds).length ? H('ul', 'b5-ul', null, arr(e.extra.meds).map(function (m) { return H('li', '', null, H('b', '', { text: m.name })); })) : H('p', '', { text: e.message }), H('p', '', { text: '這種藥吃錯或突然停，會馬上出事。選一個，填過的都還在。' })), function (cl) { return [btn('現在談', '', function () { cl(); var h = on ? arr(P5().high).filter(function (y) { return !y.met && x.all[y.item_id]; })[0] : arr(x.d.high).filter(function (y) { return x.all[y.item_id]; })[0]; if (h) talk0(h.item_id); else toast('沒有現成的題目，請藥師到床邊說'); }), btn('交給藥師今天完成', 'b2', function () { cl(); x.v5d = x.v5d || {}; x.v5d.highTo = 'PH'; x.v5d.highNames = arr(e.extra && e.extra.meds).map(function (m) { return m.name; }); K.paint(); toast('再按一次送出'); })]; }); return true;
    }
    if (e.code === 'MUST_BLOCK') { if (x.v5d) x.v5d.mustAll = false; x.err = '還沒送出：' + tidy(e.message) + '。「都會了」已經拿掉，其他都還在，可以再送。'; K.paint(); return true; }
    if (e.code === 'CONFLICT') {
      var L = diffSay(arr(e.extra && e.extra.diff)), enc = e.extra && e.extra.encounter_id; modal('和已經存好的那一份不一樣', H('div', '', null, H('p', '', { text: '系統已經收過一份，這次的內容不同，所以沒有蓋掉。您現在填的都還在。' }), L.length ? H('ul', 'b5-ul b5-diff', null, L.map(function (t) { return H('li', '', null, H('b', '', { text: t.t }), H('span', '', { text: '已存：' + t.was }), H('span', '', { text: '現在：' + t.now })); })) : null), function (cl) {
        return [enc ? btn('用更正存下現在填的', '', function () { cl(); K.refix(enc); }) : null, btn('照已經存好的那一份', enc ? 'b2' : '', function () { cl(); K.dropDraft(x.pid); K.setX(null); location.hash = '#/p/' + x.pid; }), K.link('先留在這裡', cl)]; });
      return true; }
    return false;
  }
  /* 後端回的是欄位路徑：換成看得懂的一句，同一題合成一行 */
  function diffSay(D0) {
    var x = X(), W = { ok: '會', hint: '提示後會', self: '自己更正', no: '還不會', cant: '無法評估', none: '沒談', 'true': '有', 'false': '沒有' }, F = { first: '', quote: '他說', says: '他說', fail: '卡在', who: '回答的人', promise: '說好', reason: '沒談的原因', device: '裝置', slot: '程度', stuckStep: '第幾步' }, O = { 'next.role': '交給誰', 'next.date': '哪一天', 'base.nextNote': '留話', where: '他在哪裡' }, G = {}, out = [];
    D0.forEach(function (d) {
      if (!d || typeof d !== 'object') { out.push({ t: String(d), was: '', now: '' }); return; } var w = String(d.where || d.field || ''), m = /^items\.(\d+)\.(\w+)$/.exec(w), v = function (t) { t = t === undefined || t === null ? '（沒有）' : String(t); return /^next\.role$/.test(w) ? K.roleName(t) : W[t] || t; };
      if (m) { var a = x && x.all && x.all[(x.sentIds || x.order)[Number(m[1])]], k = m[2]; if (F[k] === undefined || k === 'says' && D0.some(function (y) { return y.where === w.replace('says', 'quote'); })) return; var g = G[m[1]]; if (!g) out.push(g = G[m[1]] = { t: a ? nm(a) : '第 ' + (Number(m[1]) + 1) + ' 題', was: [], now: [] }); g.was.push(F[k] ? F[k] + v(d.was) : v(d.was)); g.now.push(F[k] ? F[k] + v(d.now) : v(d.now)); return; }
      if (/^(items|v5|base)\./.test(w) && !O[w]) return; out.push({ t: O[w] || w, was: v(d.was), now: v(d.now) });
    });
    out.forEach(function (o) { if (Array.isArray(o.was)) { o.was = o.was.join('，'); o.now = o.now.join('，'); } }); return out.length || !D0.length ? out.slice(0, 6) : [{ t: '小地方', was: '前一次填的', now: '這次填的' }];
  }
  function talk0(id) { var x = X(); if (x.order.indexOf(id) < 0) x.order.push(id); x.i = x.order.indexOf(id); x.mode = 'ask'; x.one = true; K.go('ask'); }

  /* ---------- 急症停教：已填的都在，題目先停（CT-A09） ---------- */
  function paused(w, stop) {
    var x = X(), n = talked().length; if (!stop && !x.again || !n && !x.i && !x.sick) return;
    w.appendChild(H('section', 'b5-pause', { role: 'status', 'aria-label': '題目先停' }, icon('alert'), H('div', '', null, H('b', '', { text: '先停，等醫師看過再談' }), H('p', '', { text: (n ? '剛才記的 ' + n + ' 件都存著。' : '') + (x.order[x.i] ? '可以談了以後，從「' + nm(x.all[x.order[x.i]]) + '」接回來。' : '') }))));
  }

  function draftRows() { var x = X(), p = { items: talked().map(function (i) { var a = x.all[i], z = x.ans[i]; return { item_id: i, learner_id: a.learner_id, title: a.title, first: z.first, taught: !!z.taught, again: z.again || '', who: z.who || '本人', who2: z.who2 || '', quote: z.quote || '', fail: z.fail || '', reason: z.reason || '' }; }), next: {}, base: {} }; payload(p); return p.items.map(function (it) { delete it.values; delete it.carers; return it; }); }
  function withDraft(o) { var x = X(); if (!x || !x.d || x.fixOf || ['身體狀況', '急救', '通知', '回覆'].indexOf(o.kind) < 0) return o; try { var L = draftRows(); if (L.length) { o.draft = L; o.cur = x.order[x.i] || ''; } } catch (e) { delete o.draft; } return o; }
  function pickUp() {
    var x = X(), d = x.d.draft || x.d.state.draft || (x.d.v5 && x.d.v5.draft); if (!d || D().up === d.id || Object.keys(x.ans).length || x.sent || x.fixOf || K.st().phase === '急救中') return; D().up = d.id; if (!d.mine) { D().upBy = d.role + ' ' + d.at; return; }
    arr(d.items).forEach(function (it) { if (!x.all[it.item_id]) return; x.ans[it.item_id] = Object.assign({}, it, { v5: 1 }); var a = x.all[it.item_id], z = getZ(a); norm(z); x.ans[it.item_id] = z; if (x.order.indexOf(it.item_id) < 0) x.order.push(it.item_id); }); if (d.first && x.order.indexOf(d.first) >= 0) x.i = x.order.indexOf(d.first); if (Object.keys(x.ans).length) toast('接回停教以前記的 ' + Object.keys(x.ans).length + ' 件');
  }

  window.CTV5 = { SAY: SAY, hid: hid, hush: hush, mute: mute, dxNote: dxNote, missNote: missNote, missMed: missMed, veil: veil, withDraft: withDraft, init: init, route: route, reset: reset, home: home, early: early, net: net, paint: paint, question: question, paused: paused, closing: closing, preview: preview, line: lineOf5, name: nm, today: today, spread: spread, joined: joined, payload: payload, background: background, sent: sent, failed: failed, receipt: receipt, _q: function () { return Q; }, _four: four };
})();
