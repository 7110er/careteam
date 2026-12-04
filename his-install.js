/* CareTeam 擷取書籤安裝頁：以 his_bookmark.js 為範本產生兩個 javascript: 書籤（藍圖第 70 章） */
(function () {
  var CFG = window.CARETEAM_CONFIG || {}, ver = '1.43.0'; // 書籤版本隨本檔發布，不取 config.js（config.js 的 clientVersion 常停在舊版）
  var dir = location.pathname.replace(/[^/]*$/, ''), target = location.origin + dir + '#/his';
  var box = document.getElementById('links');
  document.getElementById('ver').textContent = '書籤版本 ' + ver + '；目標 ' + target + '。CareTeam 升版後請重新安裝。';
  fetch('his_bookmark.js', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('讀取範本失敗'); return r.text(); }).then(function (src) {
    box.textContent = '';
    [{ id: true, name: 'CareTeam 擷取（含病歷號）' }, { id: false, name: 'CareTeam 擷取（不含病歷號）' }].forEach(function (o) {
      var code = src.replace(/\/\*[\s\S]*?\*\//, '').replace('__CT_ORIGIN__', location.origin).replace('__CT_URL__', target).replace('__CT_WITH_ID__', o.id ? 'true' : 'false').replace('__CT_VER__', ver);
      var a = document.createElement('a'); a.className = 'btn'; a.textContent = o.name; a.href = 'javascript:' + encodeURIComponent(code);
      a.addEventListener('click', function (e) { e.preventDefault(); alertBox('請把按鈕拖曳到書籤列，不要直接點。'); });
      var wrap = document.createElement('div'); wrap.className = 'field'; wrap.appendChild(a); box.appendChild(wrap);
    });
  }).catch(function (e) { box.textContent = '無法產生書籤：' + e.message; });
  function alertBox(m) { var p = document.createElement('p'); p.className = 'alert mid'; p.setAttribute('role', 'alert'); p.textContent = m; box.appendChild(p); setTimeout(function () { if (p.parentNode) p.parentNode.removeChild(p); }, 4000); }
})();
