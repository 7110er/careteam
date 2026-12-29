/* CareTeam v2.0.0 帶回家的單子（CT-E04 行動單、CT-H03 求助單）。開到才載。
 * 行動單 A4 一頁，大字；求助單 A4 正反兩面。放不下就先縮排版（不小於 11 點），再放不下加頁並標頁碼，不刪句。
 * 文字一律用 textContent；樣式只用 v5_g.css 與 CSSOM（網頁安全政策不准行內樣式）。 */
(function () {
  'use strict';
  function h(tag, cls, at) {
    var el = document.createElement(tag); if (cls) el.className = cls;
    if (at) Object.keys(at).forEach(function (k) { var v = at[k]; if (v === null || v === undefined || v === false) return; if (k === 'text') el.textContent = v; else if (k === 'click') el.addEventListener('click', v); else if (k === 'value') el.value = v; else el.setAttribute(k, v === true ? '' : v); });
    for (var i = 3; i < arguments.length; i++) put(el, arguments[i]); return el;
  }
  function put(el, c) { if (c === null || c === undefined || c === false || c === '') return; if (Array.isArray(c)) c.forEach(function (x) { put(el, x); }); else el.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c))); }
  function md(d) { var a = String(d || '').slice(0, 10).split('-'); return a.length === 3 ? Number(a[1]) + ' 月 ' + Number(a[2]) + ' 日' : ''; }
  function wk(d) { return '日一二三四五六'[new Date(d + 'T00:00:00').getDay()]; }
  var LV = [0, 1, 2, 3], VERB = { 0: '馬上打 110', 1: '撥 119', 2: '去急診', 3: '當天打電話' };
  function verb(l, F) { return l === 3 && F.none ? F.alt : VERB[l]; }

  /* ---------- 一頁的外框 ---------- */
  function page(S, name, extra) {
    var body = h('div', 's5-body'), foot = h('footer', 's5-ft', null, h('span', '', { text: '單子 ' + String(S.id || '').slice(-6) + '　徵兆版 ' + String(S.ver).slice(0, 6) + (extra ? '　' + extra : '') + '　' + S.date + ' 印　' + S.lang.got }), h('span', 's5-no'));
    var el = h('section', 's5-page s5-' + name, { 'data-sheet': name }, S.drill ? h('p', 's5-drill', { text: '演練用，不能給真的病人' }) : null, h('header', 's5-hd', null, h('span', '', { text: S.hospital }), h('span', '', null, '給：' + S.to + '　', h('i', 's5-u'), ' 床')), body, foot);
    el.body = body; el.no = foot.lastChild; return el;
  }
  function over(p) { return p.body.scrollHeight > p.body.clientHeight + 1; }

  /* ---------- 求助單 ---------- */
  function rowEl(g) { return h('li', '', null, g.items.map(function (i, k) { return [k ? '；' : null, h('span', 's5-one', null, i.t, i.drug ? h('small', '', { text: '（' + i.drug + '）' }) : null, i.tr ? h('span', 's5-tr', { text: i.tr }) : null)]; })); }
  function tierEl(l, S) { return h('div', 's5-t s5-t' + l, null, h('h2', '', null, verb(l, S.phone), l === 3 && !S.phone.none ? h('small', '', { text: S.phone.list.map(function (x) { return x.no; }).join('　') }) : null), h('ul', '')); }
  function phoneEl(S) {
    var F = S.phone; if (F.none) return h('div', 's5-tel', null, h('p', '', null, h('b', '', { text: '要問事情：' + F.alt + '。' })));
    return h('div', 's5-tel', null, F.list.map(function (x) { return h('p', '', null, h('b', '', { text: x.no }), '　' + [x.who, x.when].filter(Boolean).join('　')); }), F.all ? h('p', '', { text: '打不通：' + F.alt + '。' }) : h('p', '', null, h('b', '', { text: '晚上、假日或沒人接：' + F.alt + '。' })));
  }
  function nextEl(S, big) {
    var N = S.next; if (!N) return h('p', 's5-nx', null, big ? '' : '回來看：', h('i', 's5-u'), ' 月 ', h('i', 's5-u'), ' 日　上午／下午　找 ', h('i', 's5-u s5-u2'));
    return h('p', 's5-nx', null, big ? null : '下一次：', h('b', '', { text: md(N.date) + (N.loose ? ' 前後' : '（' + wk(N.date) + '）' + [N.slot, N.time].filter(Boolean).join(' ')) }), '　' + N.role + N.how);
  }
  function foldEl(S) {
    var R = S.red.slice(0, 2); return h('div', 's5-fold', null, R.map(function (r) { return h('p', '', null, h('b', 's5-v s5-v' + r.lv, { text: VERB[r.lv] }), r.t, r.drug ? h('small', '', { text: '（' + r.drug + '）' }) : null); }), phoneEl(S), nextEl(S));
  }
  /** 排進頁面：一行一行放，滿了就開下一頁。回頁面陣列 */
  function flow(S, side, first, mkNext) {
    var p = first, out = [p], left = 0; LV.forEach(function (l) { left += side[l].length; });
    LV.forEach(function (l) {
      if (!side[l].length) return; var t = tierEl(l, S), ul = t.lastChild; p.body.appendChild(t);
      side[l].forEach(function (g) {
        var li = rowEl(g); ul.appendChild(li);
        if (over(p)) { ul.removeChild(li); if (!ul.children.length) p.body.removeChild(t); p = mkNext(); out.push(p); t = tierEl(l, S); if (ul.children.length) t.firstChild.appendChild(h('small', '', { text: '（接上一頁）' })); ul = t.lastChild; p.body.appendChild(t); ul.appendChild(li); }
        left -= g.items.length;
      });
    });
    return out;
  }
  var FITS = ['f12', 'f12 c2', 'f115 c2', 'f11 c2 tight'];
  function helpPages(S, host, big) {
    var H = S.help, count = function (side) { var n = 0; LV.forEach(function (l) { side[l].forEach(function (g) { n += g.items.length; }); }); return n; }, F = big ? ['f16'] : FITS;
    function lay(name, title, lead, side, head) {
      var last, go = function (f, note) {
        if (last) last.forEach(function (x) { host.removeChild(x); });
        var mk = function (cont) { var p = page(S, 'help', name); p.classList.add.apply(p.classList, f.split(' ').map(function (x) { return 's5-' + x; })); p.body.appendChild(h('h1', '', { text: title + (cont ? '（續）' : '') })); if (note && !cont) p.body.appendChild(h('p', 's5-lead s5-go', { text: note })); if (lead) p.body.appendChild(h('p', 's5-lead', { text: lead })); if (!cont && head) p.body.appendChild(head()); host.appendChild(p); return p; };
        last = flow(S, side, mk(false), function () { return mk(true); }); return last.length === 1;
      };
      // 縮到 11 點還是放不下：回到 12 點，加頁並寫清楚在第幾頁
      if (!F.some(function (f) { return go(f, ''); })) go(big ? 'f16' : 'f12 c2', '還有，請看後面的續頁。'); return last;
    }
    var A = [], B = [];
    if (H.ok) A = lay('正面 ' + S.vf, '您自己的求助單', '', H.front, function () { return foldEl(S); });
    B = lay('背面 ' + S.vb, H.ok ? '每個人都一樣的 ' + H.n.back + ' 項' : '這些情況，誰遇到都一樣', H.ok ? '正面寫得不一樣時，照正面。' : '您自己的病和藥要注意什麼，請同仁當面說。', H.back, H.ok ? null : function () { return h('div', 's5-fold', null, phoneEl(S), nextEl(S)); });
    // 雙面印：第 1 頁正面、第 2 頁背面，續頁排在後面
    var P = [A[0], B[0]].concat(A.slice(1), B.slice(1)).filter(Boolean); P.forEach(function (p, i) { host.appendChild(p); p.no.textContent = '求助單 第 ' + (i + 1) + ' 頁，共 ' + P.length + ' 頁'; });
    [A, B].forEach(function (L) { if (L.length < 2) return; var n = 0; L.slice(1).forEach(function (p) { n += p.querySelectorAll('.s5-one').length; }); L[0].querySelector('.s5-go').textContent = '還有 ' + n + ' 項，在第 ' + (P.indexOf(L[1]) + 1) + ' 頁。'; });
    // 印在紙上的項數再數一次：少一項就不給印
    var seen = 0; P.forEach(function (p) { seen += p.querySelectorAll('.s5-one').length; }); S.bad = seen !== H.n.back + (H.ok ? H.n.front : 0) || count(H.front) !== H.n.front;
    return P;
  }

  /* ---------- 行動單 ---------- */
  function actPages(S, host) {
    var A = S.act; if (!A) return []; var p = page(S, 'act', ''), blank = function (n) { return h('div', 's5-blank', { role: 'img', 'aria-label': '留空，由同仁寫' }, Array.apply(null, Array(n || 1)).map(function () { return h('i', ''); })); };
    var sec = function (k, t, c) { return h('div', 's5-a s5-a-' + k, null, h('h2', '', { text: t }), c); };
    p.body.appendChild(sec('goal', '我想做到的事', A.goal ? h('p', 's5-goal', { text: '「' + A.goal + '」' }) : blank(1)));
    if (A.one && !A.one_skip) p.body.appendChild(sec('one', '今晚先做這一件', h('p', 's5-first', { text: A.one }))); // 沒有今晚做得到的一件：整格不印，也不留空白線
    p.body.appendChild(sec('red', '有這些，馬上求救', [h('ul', '', null, S.red.map(function (r) { return h('li', '', null, h('b', 's5-v s5-v' + r.lv, { text: VERB[r.lv] }), h('span', '', null, r.t, r.drug ? h('small', '', { text: '（' + r.drug + '）' }) : null)); })), A.more.n ? h('p', 's5-more', { text: '求助單的正面、背面還有 ' + A.more.n + ' 項。' }) : null]));
    if (A.meds.length || A.medsOk) p.body.appendChild(sec('med', '藥有什麼變', A.meds.length ? h('ul', '', null, A.meds.map(function (m) { return h('li', '', null, h('b', '', { text: m.k + '：' }), m.t + (m.d ? '，' + md(m.d) + '前問清楚哪天再吃' : '')); })) : h('p', '', { text: '沒有變，照藥袋吃。' })));
    else if (A.hold) p.body.appendChild(sec('med', '藥', h('p', '', { text: S.phone.none ? '藥師核對中。先照藥袋吃。' : A.hold })));
    p.body.appendChild(sec('next', '下一次見', [nextEl(S, true), S.next && S.next.bring.length ? h('p', '', { text: '請帶：' + S.next.bring.join('、') }) : null, phoneEl(S)]));
    host.appendChild(p); var P = [p];
    ['s5-k1', 's5-k2', 's5-k3', 's5-k4'].some(function (k, i, L) { if (!over(p)) return true; if (i) p.classList.remove(L[i - 1]); p.classList.add(k); return false; });
    if (over(p)) { // 還是放不下：後面整段移到第 2 頁，不刪字、不縮到 20 級以下
      var q = page(S, 'act', '接上一頁'); q.classList.add('s5-k4'); host.appendChild(q); P.push(q); while (over(p) && p.body.children.length > 1) q.body.insertBefore(p.body.lastChild, q.body.firstChild); }
    P.forEach(function (x, i) { x.no.textContent = '行動單 第 ' + (i + 1) + ' 頁，共 ' + P.length + ' 頁'; }); return P;
  }

  /** 把兩張單子畫進 host；回 {act:[頁], help:[頁]} */
  function render(host, S, opt) {
    opt = opt || {}; while (host.firstChild) host.removeChild(host.firstChild); host.classList.add('s5-pages'); host.classList.add('s5-measure');
    var R = { act: actPages(S, host), help: helpPages(S, host, !!opt.big) }; host.classList.remove('s5-measure'); R.bad = S.bad; return R;
  }

  /* ---------- 畫面 ---------- */
  function mount(app, C, pid, hid, done) {
    var S = null, st = { big: false, to: '', lang: '', view: '' }, tok = C.routeToken(), H = C.S.handout || {}, night = ''; try { night = localStorage.getItem('ct.night') || ''; } catch (e) { night = ''; }
    document.body.classList.add('v3p'); document.body.classList.toggle('v3night', !!night); C.setBar(null); C.clear(app); var root = h('div', 'z-app g5' + (night ? ' z-dark' : '')), w = h('div', 'g5-w'); root.appendChild(w); app.appendChild(root); w.appendChild(h('p', 'g5-m', { role: 'status', text: '排單子中…' }));
    var title = document.title; load();
    function load() {
      C.api('v5.sheet', { personId: pid, handoutId: hid, to: st.to || undefined, lang: st.lang || undefined }).then(function (r) {
        if (!C.routeAlive(tok)) return; if (!r.on) return done(false, r); S = r; if (!C.S.handout || C.S.handout.id !== hid) C.S.handout = { pid: pid, id: hid, draft: r.base.draft, sections: r.base.sections, comm: '無困難', edits: { points: [], hidden: {}, selfWritten: [] }, stale: r.base.stale, saved: r.status === '已確認' ? { reprint: true } : null }; S.drill = C.S.me.mode !== '正式' || !!C.S.me.test_mode; if (!st.touched) st.big = !!r.big; draw();
      }, function (e) { if (!C.routeAlive(tok)) return; if (e.code === 'BAD_REQUEST' && /未知的動作/.test(e.message)) return done(false); C.clear(w); put(w, [h('p', 'g5-err', { role: 'alert', text: e.message }), h('button', 'g5-b', { type: 'button', text: '再試一次', click: load }), h('a', 'g5-b g5-b2', { href: '#/p/' + pid, text: '回到病人' })]); });
    }
    function draw() {
      C.clear(w); var hostP = h('div', '', { 'aria-label': '要印的單子' }), side = h('aside', 'g5-side g5-np'), grid = h('div', 'g5-sheet', null, hostP, side), lock = S.stale || S.base.stale;
      w.appendChild(h('div', 'g5-np g5-top', null, h('h1', '', { tabindex: '-1', text: S.status === '已確認' ? '這張已經印過' : S.status === '擋下' || S.blocked ? '這張請當面說' : '他要帶回家的單子' }), h('a', 'g5-l', { href: '#/p/' + pid, text: '回到病人' })));
      if (S.moved) w.appendChild(h('p', 'g5-warn g5-np', { role: 'alert', text: '剛才內容有更新，已換成新的。請再看一次再印。' }));
      if (lock) w.appendChild(h('div', 'g5-warn g5-np', { role: 'alert' }, h('b', '', { text: S.stale ? '他的病、藥或徵兆內容改過，這張不能再印。' : '藥品手冊改過，這張不能再印。' }), ' 請換新的，舊的跟他收回。', h('button', 'g5-b', { type: 'button', text: '換成新的一張', click: renew })));
      w.appendChild(grid); var R = render(hostP, S, st); zoom(hostP); staff(side, R, lock);
      var h1 = w.querySelector('h1'); if (document.activeElement === document.body || document.activeElement === document.getElementById('app')) h1.focus({ preventScroll: true });
    }
    function zoom(el) { var k = Math.min(1, (el.clientWidth || 794) / 794); el.style.setProperty('--k', String(k)); el.classList.toggle('s5-flowv', st.view === 'flow'); }
    if (document.fonts && document.fonts.ready) setTimeout(function () { document.fonts.ready.then(function () { if (S && !st.fonts && C.routeAlive(tok) && w.querySelector('.s5-pages')) { st.fonts = true; draw(); } }); }, 400); // 字型到了再量一次
    var rz = function () { var el = w.querySelector('.s5-pages'); if (!el || !document.contains(el)) { window.removeEventListener('resize', rz); return; } zoom(el); }; window.addEventListener('resize', rz);
    function chips(label, L, val, fn) { return h('div', 'g5-f', null, h('span', 'g5-lab', { text: label }), h('div', 'g5-chips', { role: 'group', 'aria-label': label }, L.map(function (x) { return h('button', '', { type: 'button', 'aria-pressed': String(x === val), text: x, click: function () { fn(x); } }); }))); }
    function staff(side, R, lock) {
      var pages = R.act.length + R.help.length, need = S.pilot || S.uns.length, off = lock || R.bad || S.pilot > 0 || !!S.blocked;
      if (R.bad) side.appendChild(h('p', 'g5-warn', { role: 'alert', text: '單子上的徵兆少了，不能印。請重新整理；還是一樣就通知系統管理者，先拿共用急症清單當面說。' }));
      if (S.status !== '已確認') { side.appendChild(chips('給誰', uniq(['本人'].concat(S.tos || [], [S.to])), S.to, function (v) { st.to = v; load(); })); side.appendChild(chips('字', ['一般', '大字（多印幾頁）'], st.big ? '大字（多印幾頁）' : '一般', function (v) { st.big = v !== '一般'; st.touched = true; draw(); })); }
      side.appendChild(h('button', 'g5-b g5-wide', { type: 'button', disabled: off || null, text: '列印全部（' + pages + ' 頁）', click: function () { save(function () { print('all'); }); } }));
      side.appendChild(h('div', 'g5-row', null, R.act.length ? h('button', 'g5-b g5-b2', { type: 'button', disabled: off || null, text: '只印行動單', click: function () { save(function () { print('act'); }); } }) : null, h('button', 'g5-b g5-b2', { type: 'button', disabled: off || null, text: '只印求助單', click: function () { save(function () { print('help'); }); } })));
      side.appendChild(h('p', 'g5-m', { text: '求助單請選「雙面、長邊翻頁」。黑白印就可以。' }));
      if (need) side.appendChild(h('p', 'g5-warn', null, S.pilot ? '有 ' + S.pilot + ' 段還沒簽核的內容，請先逐段看過、勾選，才能印。' : '有 ' + S.uns.length + ' 句單子上的字還沒簽核，不能印給正式病人。這次請當面說，並請內容負責人簽核。', S.pilot ? h('a', 'g5-l', { href: '#/handout/edit', text: '去逐段看' }) : null));
      if (S.miss.length || (S.base.draft.lic_say || []).length || (S.base.draft.hold || []).length) side.appendChild(h('section', 'g5-say', null, h('h2', '', { text: '紙上沒有的，請當面說' }), h('dl', '', null, S.miss.map(function (m) { return [h('dt', '', { text: m.part + '：' + m.why }), h('dd', '', { text: m.how })]; }), (S.base.draft.lic_say || []).length ? [h('dt', '', { text: '依據只限院內使用，不能印' }), h('dd', '', null, licEl(S.base.draft.lic_say))] : null, (S.base.draft.hold || []).length ? [h('dt', '', { text: '藥品手冊核對中' }), h('dd', '', { text: S.base.draft.hold.join('、') + '：吃法請口頭說' })] : null)));
      if (S.status === '擋下' || S.blocked) side.insertBefore(oral(), side.firstChild); else if (S.saved || S.status === '已確認') after(side);
      var old = (S.others || []).filter(function (x) { return x.old; }); if (old.length) side.appendChild(h('div', 'g5-warn', null, h('b', '', { text: '別人手上還有舊的' }), old.map(function (x) { return h('p', '', { text: (x.to || '家人') + '，' + x.date + ' 印的。請一起換新，舊的收回。' }); })));
      side.appendChild(h('div', 'g5-more', null, h('button', 'g5-l', { type: 'button', text: st.view === 'flow' ? '看印出來的樣子' : '印表機不能用：放大給他看', click: function () { st.view = st.view === 'flow' ? '' : 'flow'; if (st.view) save(function () { }); draw(); window.scrollTo(0, 0); } }), off ? null : h('button', 'g5-l', { type: 'button', text: '手機版 QR 碼', click: function () { save(function () { }, true); } }), h('a', 'g5-l', { href: '#/handout/edit', text: '修改內容' }), h('a', 'g5-l', { href: '#/handout/full', text: '今天談的內容（另一張）' })));
      side.appendChild(h('div', '', { id: 'g5q', role: 'status' }));
    }
    /* 一句一行，藥名加粗；同一句後端寫了兩次的只留一次。三句以上先收起來，標題寫有哪幾種 */
    function licEl(L) {
      var P = uniq(L.map(function (x) { return uniq(String(x).split('：')).join('：'); })), nm = function (x) { var i = x.indexOf('：'); return i > 0 && i < 30 && !/[，。]/.test(x.slice(0, i)) ? x.slice(0, i) : ''; }, N = P.map(nm).filter(Boolean);
      var ul = h('ul', '', null, P.map(function (x) { var n = nm(x); return h('li', '', null, n ? h('b', '', { text: n + '：' }) : null, x.slice(n ? n.length + 1 : 0)); }));
      return P.length < 3 ? ul : h('details', '', null, h('summary', '', { text: '打開照著說，' + P.length + ' 段' + (N.length ? '：' + N.join('、') : '') }), ul);
    }
    function uniq(a) { return a.filter(function (x, i) { return x && a.indexOf(x) === i; }); }
    /* 印不出來（CT-A04）：照著這幾句當面說，再寫下他說回來的話，才算說過 */
    function oral() {
      var inp = h('input', 'g5-in', { type: 'text', maxlength: '120', value: S.said || '', 'aria-label': '他說回來的話', placeholder: '寫他的原話' }), ok = h('p', 'g5-m', { role: 'status' }), F = S.phone || {}, L = [], done = !!S.said, B = S.blocked || {};
      if (S.act && S.act.one) L.push(['今晚先做', S.act.one]); (S.red || []).forEach(function (r) { L.push([VERB[r.lv], r.t]); }); L.push(['要問事情', F.none ? F.alt : (F.list || []).map(function (x) { return x.no; }).join('、') + '。沒人接：' + F.alt]);
      var b = h('button', 'g5-b g5-wide', { type: 'button', text: done ? '改好了，再記一次' : '我說過了', click: function () { var t = inp.value.trim(); if (!t) { ok.className = 'g5-err'; ok.textContent = '先寫他說回來的那一句，才算說過。'; inp.focus(); return; } b.disabled = true; ok.className = 'g5-m'; ok.textContent = '記下中…'; C.api('v5.sheetSay', { personId: pid, handoutId: hid, say: t, to: S.to }).then(function (r) { S.said = r.said || t; S.oralOk = 1; draw(); var e = w.querySelector('.g5-oral'); if (e) e.scrollIntoView({ block: 'nearest' }); C.toast('記下了，這張算當面說過'); }, function (e) { b.disabled = false; ok.className = 'g5-err'; ok.textContent = e.message + '。他說的話還在，請再按一次。'; }); } });
      return h('section', 'g5-oral', { role: B.say && !done ? 'alert' : null, 'aria-label': '改用口頭說明' }, h('h2', '', { text: done ? '這張印不出來，已經當面說過' : '這張印不出來，請當面說' }), B.why ? h('p', '', { text: B.why }) : null, h('p', 'g5-m', { text: tidy(B.say || '改用口頭說明，並記下他說回來的話') + '。' }), h('dl', 'g5-sayl', null, L.map(function (x) { return [h('dt', '', { text: x[0] }), h('dd', '', { text: x[1] })]; })), h('p', '', null, h('b', '', { text: '再問他：「什麼情況要撥 119？」' })), inp, b, done ? h('p', 'g5-m', { text: '他說：「' + S.said + '」' }) : null, ok);
    }
    function tidy(s) { return String(s || '').replace(/[。；，\s]+$/, ''); }
    /* 給了以後：請他說回來 */
    function after(side) {
      var inp = h('input', 'g5-in', { type: 'text', maxlength: '120', value: S.said || '', 'aria-label': '他說回來的話', placeholder: '寫他的原話' }), ok = h('p', 'g5-m', { role: 'status', text: S.said ? '已記下。' : '' });
      side.appendChild(h('section', 'g5-say', null, h('h2', '', { text: S.act && S.act.one ? '問他：「今晚第一件事是什麼？什麼情況要撥 119？」' : '問他：「什麼情況要撥 119？」' }), inp, h('div', 'g5-row', null, h('button', 'g5-b g5-b2', { type: 'button', text: '記下他說的', click: function () { if (!inp.value.trim()) { inp.focus(); return; } C.api('v5.sheetSay', { personId: pid, handoutId: hid, say: inp.value, to: S.to }).then(function (r) { S.said = r.said; ok.textContent = '已記下。'; }, function (e) { ok.textContent = e.message; }); } }),
        h('button', 'g5-l', { type: 'button', text: '單子拿回來了', click: function () { if (!window.confirm('這張單子收回來了？手機版也會同時失效。')) return; C.api('v5.sheetSay', { personId: pid, handoutId: hid, back: true, reason: '同仁收回' }).then(function () { C.toast('已收回，手機版也失效了'); location.hash = '#/p/' + pid; }, function (e) { ok.textContent = e.message; }); } })), ok));
    }
    function save(then, qr) {
      if (S.saved || S.status === '已確認') { if (qr) showQr(S.saved); return then(); }
      C.api('saveHandout', { personId: pid, handoutId: hid, edits: {}, wantQr: true, v5: { stamp: S.stamp, to: S.to, lang: S.lang.want } }, { timeout: 45000 }).then(function (r) {
        if (!C.routeAlive(tok)) return; if (r.changed) { S.moved = true; C.toast('內容剛更新過，請再看一次'); var m = true; return C.api('v5.sheet', { personId: pid, handoutId: hid, to: st.to || undefined }).then(function (x) { S = x; S.moved = m; S.drill = C.S.me.mode !== '正式' || !!C.S.me.test_mode; draw(); }); }
        S.saved = r; S.status = '已確認'; if (C.S.handout && C.S.handout.id === hid) C.S.handout.saved = r; draw(); if (qr) showQr(r); setTimeout(then, 60);
      }, function (e) { var x = e.extra || {}; if (x.blocked && (!x.handoutId || x.handoutId === hid)) { S.blocked = { say: x.say, why: e.message }; draw(); var o = w.querySelector('.g5-oral'); if (o) { o.scrollIntoView({ block: 'nearest' }); var f = o.querySelector('input'); if (f) f.focus({ preventScroll: true }); } return; } var q = document.getElementById('g5q'); if (q) { C.clear(q); q.appendChild(h('p', 'g5-warn', { role: 'alert', text: '還不能印：' + e.message })); } else C.toast(e.message); });
    }
    function showQr(r) {
      var q = document.getElementById('g5q'); if (!q) return; C.clear(q); if (!r || !r.token) { q.appendChild(h('p', 'g5-m', { text: 'QR 碼只在第一次印的時候給。要再給，請換一張新的。' })); return; }
      var u = location.origin + location.pathname.replace(/index\.html$/, '') + 'h.html' + (S.drill ? '?drill=1' : '') + '#' + r.token; q.appendChild(h('div', 'g5-qr', null, h('img', '', { src: C.qr(u), alt: '手機版單子 QR 碼' }), h('p', '', { text: r.code ? '看藥和回診要輸入取用碼 ' + r.code + '，請口頭告訴他。' : '請現在掃碼並截圖，' + new Date(r.token_exp).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Taipei' }) + ' 以後打不開。' })));
    }
    /* 檔名和標題都不寫病名、姓名 */
    function print(which) { document.body.setAttribute('data-s5', which); document.title = '照護單張 ' + S.date; var back = function () { document.title = title; document.body.removeAttribute('data-s5'); window.removeEventListener('afterprint', back); }; window.addEventListener('afterprint', back); window.print(); }
    function renew() { C.api('reviseHandout', { personId: pid, handoutId: hid, reason: (C.S.info.enums.REVISE_REASON || ['內容更新'])[0] }).then(function (r) { C.S.handout = Object.assign({}, H, { pid: pid, id: r.handout_id, draft: r.draft, sections: r.sections, comm: '無困難', edits: { points: [], hidden: {}, selfWritten: [] }, saved: null, stale: false }); C.route(); }, function (e) { C.toast(e.message); }); }
  }
  window.V5Sheet = { render: render, mount: mount };
})();
