/* QR 手機版單張：免登入、不含姓名與病歷號；連結 15 分鐘失效（請截圖保存） */
(function () {
  'use strict';
  var CFG = window.CARETEAM_CONFIG || {};
  var app = document.getElementById('app');
  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { var v = attrs[k]; if (v == null || v === false) return; if (k === 'text') el.textContent = v; else if (k === 'cls') el.className = v; else if (k === 'on') Object.keys(v).forEach(function (e) { el.addEventListener(e, v[e]); }); else el.setAttribute(k, v === true ? '' : v); });
    for (var i = 2; i < arguments.length; i++) { var c = arguments[i]; if (c == null || c === false) continue; add(c); }
    return el;
    function add(x) { if (Array.isArray(x)) x.forEach(add); else if (x != null && x !== false && x !== '') el.appendChild(typeof x === 'object' ? x : document.createTextNode(String(x))); }
  }
  var token = (location.hash || '').slice(1);
  // 重新整理還看得到：只存在這個分頁，關掉就沒有；時效仍由伺服器判斷
  try { if (token) sessionStorage.setItem('ct.h', token); else token = sessionStorage.getItem('ct.h') || ''; } catch (e) { token = token || ''; }
  // 演練單張的手機頁：重新整理後標示仍在
  var drill = /[?&]drill=1/.test(location.search); try { if ((location.hash || '').length > 1) { if (drill) sessionStorage.setItem('ct.d', '1'); else sessionStorage.removeItem('ct.d'); } else drill = sessionStorage.getItem('ct.d') === '1'; } catch (e) { /* 沒有儲存空間：只在第一次開啟時標示 */ }
  if (drill) app.parentNode.insertBefore(h('p', { cls: 'drill', role: 'note', text: '演練用，不能給真的病人。裡面有還沒簽核的文字。' }), app);
  history.replaceState(null, '', location.pathname); // 不在網址列與歷史保留權杖
  function post(action, payload) {
    return fetch(CFG.apiUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: action, payload: payload, clientVersion: '1.52.0' /* v1.37.2：隨網頁程式碼發佈；與 app.js CLIENT_VERSION_ 同步（測試 b104） */ }) }).then(function (r) { return r.json(); });
  }
  /* v1.51.0 病人手機頁：最前面是求救，再來一件事；開了兩層時，藥名、回診要輸入取用碼 */
  function page3(R) {
    var D = R.handout, z = function (tag, cls, at) { var a = Object.assign({}, at || {}); if (cls) a.cls = cls.split(' ').map(function (x) { return 'z-' + x; }).join(' '); return h.apply(null, [tag, a].concat([].slice.call(arguments, 3))); };
    var head = function (x) { return String(x).split(/[：:]/)[0]; }, ul = function (L) { return h('ul', null, L.map(function (x) { return h('li', { text: x }); })); }, sec = function (t, body) { return h('section', null, h('h2', { text: t }), body); };
    var T = function (k, d) { return (D.v3 && D.v3[k]) || d; };
    var pts = D.points.concat(D.life || []).filter(function (p) { return p.text || p.core; }), one = D.one || T('TX_HELP1', '有紅框裡的情況，不要等，馬上求救'), NA = D.next && D.next.appt;
    var w = h('div', { cls: 'z-pub' });
    w.appendChild(h('p', { cls: 'z-muted', text: [D.hospital, D.date, D.role].filter(Boolean).join('，') }));
    if (R.updated) w.appendChild(h('p', { cls: 'z-warn', role: 'status', text: '這張單張已更新，請以這一頁為準。' }));
    w.appendChild(h('h1', { text: one }));
    w.appendChild(h('div', { cls: 'z-red' }, h('h2', { text: D.inp ? T('TX_119IN', '有這些情況：住院中按叫人鈴，回家後打 119') : T('TX_119', '有這些情況，馬上打 119') }), ul(D.help.l119.map(head)), h('a', { cls: 'z-call', href: 'tel:119', text: D.inp ? '回家後，打 119' : '打 119' })));
    if ((D.help.drug || []).length) w.appendChild(h('div', { cls: 'z-red' }, h('h2', { text: T('TX_DRUG', '您吃的藥要特別小心：有這些情況，馬上就醫，不要等') }), ul(D.help.drug.map(function (x) { return x.name + '：' + x.text; }))));
    if (D.back || (D.danger || []).length) w.appendChild(h('div', { cls: 'z-red' }, h('h2', { text: T('TX_BACKH', '您的藥要特別注意的，在背面') }), h('p', { text: T('TX_PAPER', '每種藥要注意的身體變化，寫在紙本單張背面。說法不一樣時，照比較急的做。') })));
    if ((D.help.led || []).length) w.appendChild(sec(T('TX_ED', '這些情況，直接去急診'), ul(D.help.led.map(head))));
    w.appendChild(sec(T('TX_DAY', '這些情況，當天打電話'), [ul(D.help.lday.map(head)), D.phone ? h('a', { cls: 'z-call', href: 'tel:' + String(D.phone).replace(/[^0-9+]/g, ''), text: '打 ' + D.phone }) : null, D.help.contact ? h('p', { text: D.help.contact }) : null]));
    if (pts.length || D.paper_only) w.appendChild(sec(T('TX_TALK', '今天談的'), [pts.length ? ul(pts.map(function (p) { return (p.drug ? p.drug + '：' : '') + (p.text || p.core); })) : null, D.paper_only ? h('p', { text: T('TX_LIC', '還有幾項提醒，請問藥師或照護人員（院內查詢）。') }) : null]));
    if (R.locked) {
      var inp = h('input', { inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '6', 'aria-label': '6 碼取用碼' }), err = h('p', { cls: 'z-err', role: 'alert', text: R.bad_code || '' });
      var fm = h('form', { on: { submit: function (e) { e.preventDefault(); err.textContent = ''; post('publicHandout', { token: token, code: inp.value }).then(function (x) { if (!x.ok) { err.textContent = x.error.message; return; } page3(x.data); if (!x.data.locked) { var t = document.getElementById('mine'); if (t) t.scrollIntoView(); } else { var i2 = document.querySelector('.z-pub input'); if (i2) i2.focus(); } }, function () { err.textContent = '網路連線失敗，請再試一次。'; }); } } }, h('p', { text: '請輸入照護人員給您的 6 碼取用碼。' }), inp, err, h('button', { cls: 'z-btn', type: 'submit', text: '看我的藥和回診' }));
      w.appendChild(sec('我的藥和回診', fm));
    } else {
      var my = h('div', { id: 'mine' });
      var hold = (D.hold || []).filter(function (n) { return !(D.meds || []).some(function (m) { return m.name === n; }); }), HT = T('TX_HOLD', '藥師核對中。先照藥袋吃，有問題打電話。');
      if ((D.meds || []).length || hold.length) my.appendChild(sec(T('TX_MEDS', '今天談到的藥（其他的藥，照藥袋吃）'), ul(D.meds.map(function (m) { return m.name + '：' + (m.hold ? HT : (m.paper ? '用途請問藥師。' : m.why)); }).concat(hold.map(function (n) { return n + '：' + HT; })))));
      if ((D.danger || []).length) my.appendChild(sec('什麼時候要就醫', [D.hb && D.hb.note ? h('p', { cls: 'z-warn', text: D.hb.note }) : null, D.danger.map(function (x) { var S0 = x.sents || [], lvOf = function (d) { return /附於立即就醫級/.test(d.level) ? '立即就醫或119' : d.level; }, LV = [['停藥', T('TX_L1', '先停藥，再照每句寫的做')], ['立即就醫或119', T('TX_L2', '馬上就醫，或打 119')], ['打電話或回診', T('TX_L3', '打電話問，或回診')]], G = LV.map(function (l) { return [l[1], S0.filter(function (d) { return lvOf(d) === l[0]; })]; }).concat([[T('TX_L4', '其他提醒'), S0.filter(function (d) { return !LV.some(function (l) { return l[0] === lvOf(d); }); })]]);
        return h('div', { cls: 'z-dgp' }, h('h3', { text: x.name }), x.state === '停用' ? h('p', { text: '品項已停用。如果您還在吃，請問藥師。' }) : (x.state === '核對中' || x.state === '手冊未收錄') && !S0.length ? h('p', { text: x.state + '。' }) : null, G.map(function (g) { return g[1].length ? h('div', null, h('h4', { text: g[0] }), ul(g[1].map(function (d) { return d.text + (d.tag ? '（' + d.tag + '）' : ''); }))) : null; }), S0.some(function (d) { return d.draft; }) ? h('p', { cls: 'z-sm', text: '以上是草稿，待藥師簽核，不能給真的病人。' }) : null, x.text ? h('p', { text: x.text }) : null, !S0.length && !x.text ? h('p', { text: T('TX_ASK', '這個藥還有其他要注意的身體變化，請問藥師（院內查詢）。') }) : null); })]));
      if (D.next) my.appendChild(sec('下次見面', [h('p', { text: NA ? (NA.loose ? NA.date + ' 前後，' : NA.date + ' ' + NA.slot + (NA.time ? ' ' + NA.time : '') + '，') + NA.role + (NA.how || '和您見面') : (D.next.roles && D.next.roles.length ? D.next.roles.join('、') + '會再和您談' : '照醫師安排回診') }), NA && NA.bring && NA.bring.length ? h('p', { text: '請帶：' + NA.bring.join('、') }) : null]));
      (D.self || []).forEach(function (t) { my.appendChild(h('p', { text: t })); });
      w.appendChild(my);
    }
    w.appendChild(sec('這一頁', h('p', { text: R.layered ? '這一頁可以留著看。換新單張後，舊的會自動失效。' : '這一頁' + (R.exp ? R.exp + ' 以後' : '很快') + '會失效，請現在截圖。' })));
    var ans = {}, fb = h('section', null, h('h2', { text: '幫我們做得更好（不記名）' })), q = function (k, t) { return h('div', null, h('p', { text: t }), h('div', { cls: 'z-ans', role: 'group', 'aria-label': t }, ['是', '否'].map(function (v) { return h('button', { type: 'button', 'aria-pressed': 'false', text: v, on: { click: function (e) { ans[k] = v === '是'; [].forEach.call(e.target.parentNode.children, function (b) { b.setAttribute('aria-pressed', String(b === e.target)); }); } } }); }))); };
    fb.appendChild(q('learned', '這次有沒有學到新東西？')); fb.appendChild(q('repeated', '有沒有覺得一直重複講？'));
    fb.appendChild(h('button', { cls: 'z-btn', type: 'button', text: '送出', on: { click: function (e) { if (ans.learned === undefined || ans.repeated === undefined) return; e.target.disabled = true; post('publicFeedback', { token: token, learned: ans.learned, repeated: ans.repeated }).then(function (x) { while (fb.firstChild) fb.removeChild(fb.firstChild); fb.appendChild(h('p', { role: 'status', text: x.ok ? '收到了，謝謝您。' : x.error.message })); }, function () { e.target.disabled = false; }); } } }));
    w.appendChild(fb); w.appendChild(h('p', { cls: 'z-sm', text: '依據：' + ((D.footer.sources || []).join('、') || '院內簽核內容') + (D.hb ? '。藥品手冊 ' + D.hb.short + (D.hb.built ? '，' + D.hb.built + ' 建置' : '') : '') + '。' + T('TX_TOSS', '以最新一張為準；不同單張說法不一時請問藥師。') }));
    while (app.firstChild) app.removeChild(app.firstChild); app.appendChild(h('div', { cls: 'z-app' }, w));
  }
  function msg(t) { while (app.firstChild) app.removeChild(app.firstChild); app.appendChild(h('div', { cls: 'sheet large' }, h('p', { text: t }))); }
  if (!/^[a-f0-9]{40}$/.test(token)) { msg('連結無效。請向照護人員索取紙本單張。'); return; }
  post('publicHandout', { token: token }).then(function (r) {
    if (!r.ok) { msg(r.error.message); return; }
    if (r.data.v3) { page3(r.data); return; }
    var D = r.data.handout, hid = function (k) { return !!D['hidden_' + k]; }, U = function (k, d) { return (D.ui && D.ui[k]) || d; };
    var s = h('article', { cls: 'sheet large' });
    s.appendChild(h('h1', { text: '今天的照護重點' }));
    if (r.data.updated) s.appendChild(h('p', { cls: 'alert', role: 'status', text: '此單張已更新（第 ' + r.data.updated.rev + ' 版），請以本頁為準' + (r.data.updated.reason ? '：' + r.data.updated.reason : '') + '。' }));
    s.appendChild(h('p', { cls: 'muted', text: D.hospital + '｜' + D.date + '｜' + D.role }));
    s.appendChild(h('p', { cls: 'alert info', text: '這個網頁 15 分鐘後會失效，請現在截圖保存。' }));
    if (D.paper_only) s.appendChild(h('p', { cls: 'alert info', text: '有 ' + D.paper_only + ' 項內容請看紙本單張。' }));
    if (!hid('points') && D.points.length) s.appendChild(h('section', null, h('h2', { text: '這次的重點' }), D.points.map(function (p) { return h('div', null, p.core ? h('p', { cls: 'core', text: p.core }) : null, p.keypoint && !p.text && p.keypoint !== p.core ? h('p', { text: p.keypoint }) : null, p.text ? h('p', { text: p.text }) : null, p.also ? h('p', { cls: 'muted', text: p.also }) : null); })));
    if (!hid('known') && D.known.length) s.appendChild(h('section', null, h('h2', { text: '您已經會的' }), h('ul', null, D.known.map(function (x) { return h('li', { text: x }); }))));
    if (!hid('meds') && D.meds.length) s.appendChild(h('section', null, h('h2', { text: '我的藥' }), D.meds.map(function (m) { return h('div', null, h('p', { cls: 'core', text: m.name }), m.paper ? h('p', { text: '用途和吃法請看紙本單張。' }) : h('p', { text: '為什麼吃：' + m.why }), m.paper ? null : h('p', { text: '怎麼吃：' + m.how }), m.note ? h('p', { text: '提醒：' + m.note }) : null, m.discomfort ? h('p', { text: '可能不舒服：' + String(m.discomfort).replace(/[。；]+$/, '') + (m.selfcare ? '；' + m.selfcare : '') }) : null, m.urgent ? h('p', { cls: 'help119', text: m.urgent }) : null, m.sickday ? h('p', { text: '生病時：' + m.sickday }) : null, m.missed ? h('p', { text: '忘記吃：' + m.missed }) : null, m.avoid ? h('p', { text: '要避免：' + m.avoid }) : null); })));
    if (!hid('life') && D.life.length) s.appendChild(h('section', null, h('h2', { text: '吃喝與活動' }), h('ul', null, D.life.map(function (l) { return h('li', { text: (l.core ? l.core + '：' : '') + l.text }); }))));
    if (!hid('asked') && D.asked && D.asked.length) s.appendChild(h('section', null, h('h2', { text: (D.ui && D.ui.PQ_HANDOUT_HEAD) || '您問的問題' }), h('ul', null, D.asked.map(function (x) { return h('li', null, x.q ? h('div', null, h('b', { text: x.q })) : null, [x.a, x.next].filter(Boolean).join('')); }))));
    if (!hid('deliver') && D.deliver && D.deliver.length) s.appendChild(h('section', null, h('h2', { text: D.certainty === '已約下次' ? '帶回家看，下次請您說說看' : '帶回家看的' }), (function () { var cards = D.deliver_cards || [], used = {}, w = h('div'); cards.forEach(function (c) { c.lines.forEach(function (l) { used[l] = 1; }); w.appendChild(h('div', { cls: 'm6card' }, c.title ? h('h3', { text: c.title }) : null, h('ul', null, c.lines.map(function (l) { return h('li', { text: l }); })))); }); var rest = D.deliver.filter(function (x) { return !used[x]; }); if (rest.length) w.appendChild(h('ul', null, rest.map(function (x) { return h('li', { text: x }); }))); return w; })()));
    if (!hid('ask_next') && D.ask_next && D.ask_next.length) s.appendChild(h('section', null, h('h2', { text: '下次我們會請您說說看的' }), h('ul', null, D.ask_next.map(function (x) { return h('li', { text: x }); }))));
    if (D.todo.length) s.appendChild(h('section', null, h('h2', { text: '回家做的一件事' }), h('p', { cls: 'core', text: D.todo[0] })));
    s.appendChild(h('section', null, h('h2', { text: '什麼時候要求助' }), D.help.l119.length ? h('div', null, h('p', { cls: 'help119', text: U('HEAD_119', '立刻撥 119') }), h('ul', null, D.help.l119.map(function (x) { return h('li', { cls: 'help119', text: x }); }))) : null, (D.help.led || []).length ? h('div', null, h('p', { cls: 'helped', text: U('HEAD_ED', '立刻去急診') }), h('ul', null, D.help.led.map(function (x) { return h('li', { cls: 'helped', text: x }); }))) : null, h('p', { cls: 'helpday' }, U('HEAD_DAY', '當天就要處理') + '，電話：', h('a', { href: 'tel:' + String(D.phone).replace(/[^0-9+]/g, ''), cls: 'phone', text: D.phone })), h('ul', null, D.help.lday.map(function (x) { return h('li', { text: x }); })), D.help.contact ? h('p', { text: D.help.contact }) : null));
    // 下次見面（8.1 必印；V06）
    if (D.next) { var NA = D.next.appt; s.appendChild(h('section', null, h('h2', { text: '下次見面' }),
      h('p', { text: NA ? NA.date + ' ' + NA.slot + (NA.time ? ' ' + NA.time : '') + (NA.place && !NA.phone ? '，' + NA.place : '') + '，' + NA.role + (NA.how || '和您見面') : (D.next.roles && D.next.roles.length ? D.next.roles.join('、') + U('NEXT_ROLES', '會再和您談') : U('NEXT_NONE', '依醫師安排回診')) }),
      NA && NA.bring && NA.bring.length ? h('p', { text: U('BRING_LEAD', '請帶：') + NA.bring.join('、') }) : null,
      D.next.note ? h('p', { text: D.next.note }) : null,
      NA && NA.note ? h('p', { text: NA.note }) : null)); }
    (D.self || []).forEach(function (t) { s.appendChild(h('p', { cls: 'edit-line', text: t })); });
    s.appendChild(h('p', { cls: 'foot', text: '依據：' + ((D.footer.sources || []).join('、') || '院內簽核內容') + (D.footer.self_written ? '｜含照護者補充說明' : '') + (D.footer.individualized ? '｜含照護者個別化內容（' + (D.footer.editor_role || '') + '）' : '') + (D.footer.unsigned_clinical ? '｜部分文字未經題庫簽核' : '') + (D.footer.pilot ? '｜部分內容為試行版，已由本院照護人員當次核閱' : '') }));
    var fb = h('section', { cls: 'panel' }, h('h2', { text: '幫我們做得更好（匿名）' }));
    var ans = {};
    var q = function (k, t) { return h('div', { cls: 'field' }, h('span', { cls: 'lab', text: t }), h('div', { cls: 'seg', role: 'group', 'aria-label': t }, ['是', '否'].map(function (v) { return h('button', { type: 'button', 'aria-pressed': 'false', text: v, on: { click: function (e) { ans[k] = v === '是'; Array.prototype.forEach.call(e.target.parentNode.children, function (b) { b.setAttribute('aria-pressed', String(b === e.target)); }); } } }); }))); };
    fb.appendChild(q('learned', '這次有沒有學到新東西？'));
    fb.appendChild(q('repeated', '有沒有覺得內容重複？'));
    fb.appendChild(h('button', { cls: 'btn', type: 'button', text: '送出', on: { click: function (e) { if (ans.learned === undefined || ans.repeated === undefined) return; e.target.disabled = true; post('publicFeedback', { token: token, learned: ans.learned, repeated: ans.repeated }).then(function (r2) { while (fb.firstChild) fb.removeChild(fb.firstChild); fb.appendChild(h('p', { text: r2.ok ? '謝謝您的回饋。' : r2.error.message })); }); } } }));
    s.appendChild(fb);
    while (app.firstChild) app.removeChild(app.firstChild);
    app.appendChild(s);
  }, function () { msg('網路連線失敗，請稍後重新掃描。'); }).catch(function (e) { console.error(e); msg('顯示單張時發生錯誤，請向照護人員索取紙本單張。'); });
})();
