/* CareTeam v2.0.0 病人自己動手的小工具（CT-E06、CT-H09）。開到才載。
 * V5Tools.mount(el, spec, {onValue, readonly, danger, last, items, meds, high, inpatient, role, lamps, days}) → {value(), phone(on), stop(why), destroy()}
 * spec＝Dict_Tool 一列：{tool_id, kind, key, title, first, who, act, base, rule, conf, paper, phone, not, el}
 * 送出的值：{tool_id, element_id, value, num, line, done, why, alert}；沒碰過＝null，不留紀錄；做不了＝done:false，不算會做。
 * 底盤 9 種：格子（含日曆、餐盤、車票）、階梯（含尺）、地圖、時鐘、擺放、分堆、燈、卡片（含撥號練習）、線。
 * 規則：全部用按鈕就能完成，不必拖曳；報讀聽得到狀態；有危險徵兆先收起；不寫病名；拍照錄音不做。 */
(function () {
  'use strict';
  var SVG = /^(svg|path|rect|line|circle|polyline|text|g)$/, uid = 0;
  function h(tag, cls, at) {
    var svg = SVG.test(tag), el = svg ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag); if (cls) el.setAttribute('class', cls);
    if (at) Object.keys(at).forEach(function (k) { var v = at[k]; if (v === null || v === undefined || v === false) return; if (k === 'text') el.textContent = v; else if (k === 'click') el.addEventListener('click', v); else if (k === 'on') Object.keys(v).forEach(function (e) { el.addEventListener(e, v[e]); }); else if (k === 'value') el.value = v; else el.setAttribute(k, v === true ? '' : v); });
    for (var i = 3; i < arguments.length; i++) put(el, arguments[i]); return el;
  }
  function put(el, c) { if (c === null || c === undefined || c === false || c === '') return; if (Array.isArray(c)) c.forEach(function (x) { put(el, x); }); else el.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c))); }
  var VERB = { 0: '馬上打 110', 1: '撥 119', 2: '去急診', 3: '當天打電話' }, CANT = ['沒有要用的東西', '看不清楚或聽不清楚', '手做不來', '今天不想做'];

  /* ---------- 每個主題的設定。文字取自簽好的附表 E6～E9；Dict_Tool.設定_json 有填就以它為準 ----------
     k 底盤；i 項目（@ 開頭＝用這位病人的資料）；s 狀態；one 只選一個；none「都沒有」；also 再問一題（o 選項、n 數字、d 日期、m 可複選）；pre 先看有沒有危險；hot 點到就停；L 交班句 */
  var WHO = ['本人', '配偶', '子女', '看護'], WHY = ['怕副作用', '吃了不舒服', '忘記了', '以為好了'], DID = ['自己做對', '提醒後做對', '還不會'];
  var BREATH = [['坐著也喘，或話說不完', 1]], PILE3 = { k: '分堆', i: '@meds', s: ['照吃', '改過吃', '沒在吃'], also: [{ id: 'why', q: '改過或沒吃的，為什麼', o: WHY.concat(['怕傷身體', '拿不到藥']), m: 1 }], hot: [{ hi: 3, say: '高警訊藥沒在吃：請藥師當天找醫師' }], L: '[沒在吃：{s3}][；改過吃：{s2}][；照吃：{s1}][；原因：{x:why}]' };
  var FALL5 = { k: '格子', i: ['起身', '轉身', '跨過東西', '彎腰', '半夜走'], s: ['快跌倒'], one: 1, also: [{ id: 'bp', q: '躺著和站著的血壓量過了嗎', o: ['量過了', '還沒量'] }], L: '上次快跌倒是「{pick}」[；躺站血壓{x:bp}]' };
  var LAMP3 = { k: '燈', i: ['水', '飯', '藥'], s: ['可以', '要照指示', '先不要'], need: 'lamps', by: ['ST', 'MD'], L: '[可以：{s1}][；照指示：{s2}][；先不要：{s3}]' };
  var CONT = { k: '時鐘', i: ['去廁所', '漏', '喝水', '吃利尿劑'], pre: [['突然解不出來，肚子很脹', 2]], L: '[漏：{s2}][；去廁所：{s1}][；喝水：{s3}][；吃利尿劑：{s4}]' };
  var STOP2 = [{ id: 'who', q: '誰決定', o: ['醫師', '藥師', '還不知道'] }, { id: 'due', q: '哪一天再問', d: 1 }];
  var P = {
    HF: { k: '格子', i: '@nights', s: ['喘醒'], art: 'moon', none: '都沒有喘醒', also: [{ id: 'pil', q: '昨晚墊幾個枕頭', n: [0, 6], up: '枕頭比上次多' }], pre: BREATH, L: '過去 7 晚有 {n} 晚喘醒[，昨晚墊 {x:pil} 個枕頭]{d:pil}' },
    CAD: { k: '階梯', i: ['慢走', '提菜', '爬一層樓', '快走'], none: '都不會悶', also: [{ id: 'rest', q: '坐著也悶嗎', o: ['不會', '會'] }, { id: 'more', q: '這幾週變多嗎', o: ['沒有', '有'] }], hot: [{ x: 'rest', v: '會', lv: 1 }, { x: 'more', v: '有', lv: 1 }, { down: 1, say: '會悶的那一階往下掉：當天通知醫師' }], L: '會悶的那一階是{pick}{vs}[；坐著悶：{x:rest}]' },
    AMI: { k: '地圖', art: 'body', i: ['胸口', '左手臂', '右手臂', '下巴', '脖子', '背', '胃'], s: ['不舒服'], also: [{ id: 'feel', q: '那天是什麼感覺', o: ['壓', '緊', '酸', '悶', '冒冷汗', '喘'], m: 1 }, { id: 'now', q: '現在有嗎', o: ['沒有', '現在有'] }], hot: [{ x: 'now', v: '現在有', lv: 1 }], note: '感覺不一樣，也可能是發作。', L: '他那天不舒服在{s1}[，感覺是{x:feel}]' },
    AF: { k: '時鐘', dose: 1, i: ['該吃的時間', '剛才想起來'], pre: [['血止不住、吐血、大便又黑又黏', 1], ['撞到頭', 2]], rule: '這顆藥還沒有核定的漏服規則：先不要自己補，{=3}問。', L: '[漏的那一顆該 {s1}吃][，{s2}才想起來]' },
    HTN: { k: '擺放', i: [['背', '靠著椅背', '沒靠到'], ['腳', '兩腳放平', '翹腳'], ['手臂', '放在桌上', '懸空', '放大腿上'], ['袖帶', '綁在手臂上', '綁在衣服外面'], ['嘴巴', '不說話', '邊量邊說話']], L: '' },
    STROKE: { k: '分堆', i: ['他嘴歪了，又好了', '他想喝水', '他要站起來'], s: DID, pre: [['現在就嘴歪、一邊沒力或說話不清', 1]], L: '[自己做對：{s1}][；提醒後做對：{s2}][；還不會：{s3}]' },
    TBI: { k: '格子', i: ['22:00', '00:00', '02:00', '04:00', '06:00'], s: ['有人叫他'], also: [{ id: 'who', q: '今晚誰陪', o: ['配偶', '子女', '看護', '其他家人', '沒有人'] }], pre: [['越來越想睡、叫不醒', 1], ['全身抽搐', 1], ['一直吐', 2]], hot: [{ x: 'who', v: '沒有人', say: '沒有人陪：先不要印「可以回家」，請個管師來' }], L: '[今晚由{x:who}陪][，{s1} 各叫一次]' },
    DEM: { k: '格子', i: ['走路', '說話', '吃飯', '睡覺', '認人'], s: ['不太一樣', '差很多'], none: '和平常一樣', also: [{ id: 'when', q: '從什麼時候變的', o: ['昨天或今天', '這幾週慢慢變'] }], hot: [{ x: 'when', v: '昨天或今天', lv: 2 }], note: '變色只代表要評估，不代表是什麼病。', L: '[不太一樣：{s1}][；差很多：{s2}][，{x:when}]' },
    PD: { k: '格子', i: ['6 點', '8 點', '10 點', '12 點', '14 點', '16 點', '18 點', '20 點', '22 點', '半夜'], s: ['順', '卡住', '亂動'], also: [{ id: 'late', q: '今天的藥準時嗎', o: ['準時', '晚了', '漏了一次'] }], pre: [['全身很僵，又發燒', 1]], note: '先不要自己調藥。', L: '[卡住：{s2}][；亂動：{s3}][；順：{s1}][；藥{x:late}]' },
    DM: { k: '分堆', i: ['他手抖、流很多汗。叫他會回答，也能吞口水。', '他滿頭汗，叫了沒反應，嘴巴閉著。', '他愛睡，不確定吞不吞得下。'], s: ['給{糖}，15 分鐘再量', '不要餵，{=1}'], ans: [1, 2, 2], fix: '先叫他一聲，看他會不會回答、能不能吞。', also: [{ id: 'who', q: '誰做的', o: WHO }], L: '低血糖兩條路[（{x:who}）]：[第一次就選對 {ok} 題][，提醒後才對 {fixed} 題]' },
    CKD: { k: '地圖', art: 'street', i: ['藥局', '廚房', '抽血站', '病床'], s: ['會說了', '還不會'], L: '[{s1}會說了][，{s2}還不會]' },
    AKD: { k: '格子', i: '@held', s: ['等決定', '可以恢復', '以後不要'], also: STOP2, req: ['who', 'due'], L: '[等決定：{s1}][；可以恢復：{s2}][；以後不要：{s3}][；{x:who}決定][，{x:due} 前問]' },
    COPD: { k: '地圖', art: 'route', i: ['家門口', '20 公尺', '50 公尺', '巷口', '公車站', '市場'], s: ['停下來喘'], none: '不用停', pre: BREATH, L: '停 {n} 次[，在{s1}]{vs}' },
    ASTHMA: { k: '格子', i: '@nights28', s: ['喘醒'], art: 'moon', none: '都沒有喘醒', pre: BREATH, note: '月亮變少，每天的藥也繼續吸；要減先問醫師。', L: '過去四週喘醒 {n} 晚' },
    INF: { k: '格子', art: 'cal', i: '@days', s: ['今天'], one: 1, also: [{ id: 'last', q: '最後一天是第幾天', n: [1, 42] }], note: '最後一天只代表療程到了，不代表好了。', L: '今天{pick}[；他說最後一天是第 {x:last} 天]' },
    PAIN: { k: '階梯', i: ['翻身', '坐起來', '下床', '走到廁所'], none: '還不能翻身', also: [{ id: 'wake', q: '清醒嗎', o: ['清醒', '想睡', '講到一半睡著'] }], hot: [{ x: 'wake', v: '講到一半睡著', lv: 1 }], L: '現在做得到{pick}{vs}[，{x:wake}]' },
    JR: { k: '地圖', art: 'home', i: ['床邊', '廁所', '客廳', '門口', '巷口'], s: ['走到這裡'], one: 1, also: [{ id: 'stuck', q: '卡在哪一關', o: ['門檻', '浴室', '樓梯', '都過得去'], m: 1 }, { id: 'cm', q: '門檻幾公分', n: [0, 30] }], pre: [['很喘或胸痛', 1], ['一隻腿突然腫痛', 2]], L: '走到{pick}[，關卡：{x:stuck}][，門檻 {x:cm} 公分]' },
    OSTEO: { k: '地圖', art: 'room', i: ['地墊', '電線', '門檻', '濕地板', '沒有燈', '拖鞋'], s: ['會絆到', '今晚先改'], also: [{ id: 'who', q: '誰去改', o: WHO }], req: ['who'], L: '[今晚先改{s2}][，{x:who}負責][；還沒改：{s1}]' },
    ERAS: { k: '燈', i: ['吃', '喝', '動', '咳', '上廁所'], s: ['做到了'], hide: ['吃', '喝'], L: '{all} 件做到 {n} 件[，還沒：{s0}]' },
    HNC: { k: '分堆', i: '@foodmeds', s: ['嘴巴', '管子', '先問藥師'], L: '[走嘴巴：{s1}][；走管子：{s2}][；先問藥師：{s3}]' },
    LUNGCA: { k: '卡片', q: [['正在用哪一種治療', ['免疫治療', '標靶藥', '化學治療', '說不出來']], ['最後一次是哪天', ['這禮拜', '上禮拜', '更早', '不記得']], ['哪天開始比較喘', ['今天', '這三天', '這禮拜', '沒有比較喘']]], pre: [['平常講話，一句話講不完', 1]], L: '用{a1}[，最後一次{a2}][，喘：{a3}]' },
    BRCA: { k: '階梯', i: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'], also: [{ id: 'tight', q: '手臂鬆緊', o: ['一樣', '有點緊', '很緊'] }], note: '只和手術前自己的那一階比。', L: '爬到第 {pick} 階{gap}[，手臂{x:tight}]' },
    CRC: { k: '階梯', art: 'ruler', i: ['少很多', '少一些', '和平常一樣', '多一些', '多一倍', '多很多'], pre: [['發燒', 2], ['頭暈、站不穩', 2], ['喝不下', 2]], L: '排出來的量{pick}{vs}' },
    SY_FALL: FALL5,
    SY_FRAIL: { k: '分堆', i: ['起身', '走到廁所', '洗澡', '提水', '出門'], s: ['自己來', '今天要人幫', '平常就要人幫'], also: [{ id: 'when', q: '什麼時候變的', o: ['兩天內', '更早'] }], hot: [{ n: 2, st: 2, x: 'when', v: '兩天內', say: '兩天內掉了兩件：當急性問題，請醫師看' }], L: '[今天要人幫：{s2}][，{x:when}變的][；自己來：{s1}]' },
    SY_DELIR: { k: '線', i: ['白班', '小夜', '大夜'], s: ['清楚', '慢半拍', '亂'], bad: ['叫不醒', 1], L: '{seq}' },
    SY_DYSPH: LAMP3,
    SY_MALNUT: { k: '格子', art: 'plate', i: ['飯', '菜', '魚肉蛋豆', '湯或水果'], s: ['吃完'], none: '都沒吃', also: [{ id: 'why', q: '為什麼剩下', o: ['沒胃口', '咬不動', '怕胖怕糖', '沒人煮', '味道不對'] }], L: '這一餐四格吃完 {n} 格[，剩下是因為{x:why}]' },
    SY_MOOD: { k: '卡片', one: ['家人', '吃的', '宗教', '電視', '散步', '都沒有'], priv: 1, hot: [{ pick: '都沒有', say: '請心理師接著談；有傷害自己的念頭就不離人，照院內流程' }], L: '已單獨談過，內容留在專業紀錄' },
    SY_CONT: CONT, SY_POLY: PILE3,
    TP_MED: PILE3, TP_FALL: FALL5, TP_SWALLOW: LAMP3, TP_CONT: CONT,
    TP_SICK: { k: '分堆', i: '@meds', s: ['醫師說先停', '照吃'], also: STOP2, req: ['who', 'due'], lead: '先打電話，醫師說停的才放左格。', L: '[先停：{s1}][；照吃：{s2}][；{x:who}說的][，{x:due} 再問]' },
    TP_OTC: { k: '卡片', q: [['「我有在吃藥，這個可以吃嗎？」說得出來嗎', ['說得出', '提醒後說得出', '說不出']], ['上次自己買了什麼', ['感冒藥', '止痛藥', '胃藥', '中草藥或保健食品', '沒有買']]], L: '櫃台那一句{a1}[；上次買{a2}]' },
    TP_HELP: { k: '撥號', num: ['119'], say: ['我是誰', '怎麼了', '在哪裡'], L: '[按{dial}][，三句說對 {n} 句]' },
    TP_SELF: { k: '卡片', one: ['一樣', '比較好', '比較差'], also: [{ id: 'from', q: '從哪天開始', o: ['今天', '昨天', '更早'] }], L: '和昨天同一時段比：{pick}[，{x:from}開始]' },
    TP_DIET: { k: '卡片', q: [['昨天那一餐，拿走哪一樣', ['主食', '配菜', '湯或醬料', '喝的', '點心']], ['放進哪一樣', ['他自己選好了', '還想不到，請營養師一起選']], ['買得到、煮得到嗎', ['可以', '有困難']]], L: '[昨天那一餐拿走{a1}][，放進的那一樣：{a2}][，買不買得到：{a3}]' },
    TP_ACT: { k: '階梯', i: ['第一段', '第二段', '走到了'], none: '還沒開始', also: [{ id: 'why', q: '為什麼停下來', o: ['喘', '痛', '沒力', '怕跌倒', '沒人陪'] }], L: '想做的那件事走到{pick}{vs}[，停下來是因為{x:why}]' },
    TP_SMOKE: { k: '時鐘', i: ['最難的那一根'], also: [{ id: 'alt', q: '那一根先換成什麼', o: ['他自己選好了', '還想不到', '今天不談'] }], L: '最難的那一根在 {s1}[，替代：{x:alt}]' },
    TP_VAC: { k: '分堆', i: ['流感', '肺炎鏈球菌', '其他疫苗'], s: ['打過，有證明', '打過，沒證明', '沒打過', '記不清'], L: '[有證明：{s1}][；沒證明：{s2}][；沒打過：{s3}][；記不清：{s4}]' },
    TP_DEV: { k: '格子', i: '@steps', s: ['對', '卡住'], L: '[卡在：{s2}][；做對 {c1} 步]' },
    TP_CARE: { k: '卡片', one: ['本人', '配偶', '子女', '看護', '機構人員'], also: [{ id: 'lang', q: '用什麼話', o: ['國語', '台語', '客語', '印尼語', '越南語', '其他'] }, { id: 'night', q: '晚上也在嗎', o: ['在', '不在'] }], L: '現在做的是{pick}[，說{x:lang}][，晚上{x:night}]' },
    TP_PLAN: { k: '卡片', one: '@options', also: [{ id: 'who', q: '誰選的', o: ['本人', '家人替他選'] }], hot: [{ x: 'who', v: '家人替他選', say: '家人替他選的不算，請問本人' }], L: '今天只答應一件：{pick}' },
    TP_LEARN: { k: '卡片', one: ['沒提示就說對', '提示後說對', '還說不出來'], lead: '先重問上次沒過的那一題。', L: '上次沒過的那一題：{pick}' },
    TP_MOOD: { k: '卡片', one: ['願意談', '下次再談', '想找心理師'], priv: 1, L: '心情已單獨問過，請心理師接手' },
    TP_KNOW: { k: '卡片', q: [['這件事，和您每天哪個動作有關', ['吃藥', '吃飯喝水', '走動', '睡覺', '說不上來']]], L: '他說和{a1}有關' },
    TP_FOLLOW: { k: '格子', art: 'ticket', i: ['抽血或檢查', '看報告', '有人告訴我結果'], s: ['打洞'], L: '車票打了 {n} 格[，還沒：{s0}]' },
    TP_DISCH: { k: '卡片', q: [['請他從單子上唸出今晚第一件事', ['唸得出', '提醒後唸得出', '唸不出']], ['找得到電話在哪嗎', ['找得到', '找不到']]], hot: [{ a: 0, v: '唸不出', say: '唸不出來是單子的問題：請重排單子再試一次' }], L: '今晚第一件事{a1}[，電話{a2}]' },
    RAAS: { k: '卡片', q: [['吐、拉或吃不下，先做什麼', ['先打電話', '自己先停', '照吃']]], also: STOP2, hot: [{ a: 0, v: '自己先停', say: '先打電話，醫師說停才停' }], L: '吃不下時會{a1}[；{x:who}說的][，{x:due} 再問]' },
    ARNI: { k: '格子', i: ['找出舊的那包', '放進「不要一起吃」袋', '藥師封口'], s: ['做了'], L: '舊藥交出來：做了 {n}／3 步[，還沒：{s0}]' },
    BB: { k: '卡片', q: [['想停這顆藥時', ['先問醫師，慢慢減', '自己停', '說不上來']]], hot: [{ a: 0, v: '自己停', say: '這顆不能突然停，請藥師再說一次' }], L: '想停藥時會{a1}' },
    MRA: { k: '分堆', i: ['低鈉鹽', '鉀片', '止痛藥'], s: ['要先問', '不用問'], ans: [1, 1, 1], fix: '這一樣會讓鉀變高，要先問。', L: '放上秤：[第一次就對 {ok} 樣][，提醒後才對 {fixed} 樣]' },
    SGLT2: { k: '分堆', i: ['一直吐', '肚子痛', '特別累', '血糖正常但很不舒服'], s: ['{=2}', '在家等'], ans: [1, 1, 1, 1], fix: '血糖正常也可能是，不要在家等。', L: '不看血糖那幾種：[第一次就對 {ok} 樣][，提醒後才對 {fixed} 樣]' },
    LOOP: { k: '格子', art: 'cal', i: ['一', '二', '三', '四', '五', '六', '日'], s: ['有量'], also: [{ id: 'when', q: '都在什麼時候量', o: ['早上上完廁所', '不一定', '沒有體重計'] }], L: '這禮拜量了 {n} 天體重[，{x:when}]' },
    MET: { k: '卡片', q: [['檢查要打顯影劑時，先說什麼', ['我在吃這顆', '等別人問', '說不上來']]], L: '打顯影劑前：{a1}' },
    SU: { k: '分堆', i: ['有吃早餐', '今天吃不下', '只喝幾口湯'], s: ['照吃藥', '先不吃，打電話問'], ans: [1, 2, 2], fix: '沒有飯，就先不要放藥。', L: '有飯才有藥：[第一次就對 {ok} 題][，提醒後才對 {fixed} 題]' },
    INSULIN: { k: '分堆', i: '@pens', s: ['飯前打', '固定時間打'], lead: '蓋住顏色，只看筆上的名字。', L: '[飯前：{s1}][；固定時間：{s2}]' },
    INH: { k: '格子', i: '@steps', s: ['對', '卡住'], L: '[卡在：{s2}][；做對 {c1} 步]' },
    CHEI: { k: '地圖', art: 'body', i: ['背', '左手臂', '右手臂', '胸口'], s: ['舊的（先撕掉）', '貼新的'], req1: '舊的先點掉，才貼新的', L: '[撕掉{s1}的舊片][，新的貼在{s2}]' },
    MEMA: { k: '階梯', i: ['1 天', '2 天', '3 天', '4 天以上'], none: '沒有停', hot: [{ any: 1, lv: 3 }], L: '停了 {pick}' },
    OPIOID: { k: '卡片', q: [['現在多痛', ['不痛', '有一點', '很痛']], ['清醒嗎', ['清醒', '想睡，叫得醒', '講一半睡著']]], hot: [{ a: 1, v: '講一半睡著', lv: 1 }], L: '[痛：{a1}][，清醒：{a2}]' },
    ANTIPLT: { k: '卡片', q: [['牙醫或外科叫您停這顆藥', ['先給他看支架卡', '照他說的停', '說不上來']]], also: [{ id: 'due', q: '卡上寫哪天前不能停', d: 1 }], hot: [{ a: 0, v: '照他說的停', say: '先不要停，請藥師再說一次' }], L: '別科叫停藥時會{a1}[；{x:due} 前不能停]' },
    LEVODOPA: { k: '時鐘', i: ['吃藥'], lead: '寫幾點，不寫幾次。', L: '吃藥時間：{s1}' },
    BONE: { k: '格子', art: 'ticket', i: ['約好日期', '打了針', '約下一次'], s: ['撕票'], L: '下一針車票撕了 {n} 格[，還沒：{s0}]' },
    ABX: { k: '燈', i: ['第三天有人看', '吃到最後一天', '停藥後沒有拉肚子'], s: ['亮'], L: '亮了 {n} 盞[，還沒：{s0}]' },
    ANTIDEP: { k: '卡片', q: [['前兩週可能先不舒服，知道嗎', ['知道', '第一次聽到']], ['第七天打給您，幾點方便', ['上午', '下午', '晚上']]], L: '[前兩週可能不舒服，他{a1}][；第七天{a2}打電話]' },
    DA_AGONIST: { k: '卡片', one: ['沒有', '有一點', '停不下來'], priv: 1, hot: [{ pick: '停不下來', lv: 3 }], L: '已單獨問過，請藥師接著看' },
    GLP1: { k: '階梯', i: ['漏 1 針', '漏 2 針', '漏 3 針以上'], none: '沒有漏', hot: [{ any: 1, lv: 3 }], also: [{ id: 'op', q: '最近要開刀或做檢查嗎', o: ['沒有', '有，會先說'] }], L: '{pick}[；開刀或檢查：{x:op}]' },
    NSAID: { k: '分堆', i: '@packs', s: ['一樣的成分', '不一樣', '看不懂'], lead: '翻到背面，找一樣的成分。', L: '[成分重複：{s1}][；看不懂：{s3}]' },
    ACETAMINOPHEN: { k: '格子', i: '@packs', s: ['有這個成分'], none: '都沒有', hot: [{ n: 2, st: 1, say: '同一個成分不只一包：先問藥師再吃' }], L: '有同一個成分的 {n} 包' },
    ANTIEPILEPTIC: { k: '格子', art: 'cal', i: ['一', '二', '三', '四', '五', '六', '日'], s: ['有吃', '空的'], hot: [{ st: 2, n: 1, lv: 3 }], L: '[空了：{s2}][；有吃：{s1}]' },
    DIGOXIN: { k: '卡片', one: ['快昏倒', '看東西發黃或模糊', '吃不下、想吐', '都沒有'], hot: [{ pick: '快昏倒', lv: 1 }, { pick: '看東西發黃或模糊', lv: 3 }, { pick: '吃不下、想吐', lv: 3 }], L: '這幾天：{pick}' },
    SEDATIVE: { k: '卡片', q: [['吃了以後第一次起床，誰在旁邊', ['配偶', '子女', '看護', '沒有人']], ['夜燈開著嗎', ['有', '沒有']]], hot: [{ a: 0, v: '沒有人', say: '先說好誰陪，再吃這顆' }], L: '晚上第一次起床：{a1}陪[，夜燈{a2}]' },
    ALLOPURINOL: { k: '格子', i: ['皮膚', '嘴巴', '喉嚨'], s: ['有疹子或破皮'], none: '都沒有', hot: [{ n: 1, st: 1, lv: 2 }], L: '看皮膚、嘴巴、喉嚨：[有變化：{s1}]{none}' },
    ACARBOSE: { k: '分堆', i: ['葡萄糖錠', '砂糖', '方糖', '糖果'], s: ['低血糖用這個', '來得慢，不用這個'], ans: [1, 2, 2, 2], fix: '吃這顆藥的人，要用葡萄糖。', L: '糖換成葡萄糖：[第一次就對 {ok} 樣][，提醒後才對 {fixed} 樣]' },
    DV_MDI: { k: '格子', i: ['搖一搖', '吐氣', '含住吸嘴', '走到記號就按', '同時慢慢吸五秒', '閉氣，再正常呼吸'], s: ['對', '卡住'], L: '[卡在：{s2}][；做對 {c1} 步]' },
    DV_DPI: { k: '格子', i: ['照這一支的方法裝藥', '轉頭把氣吐完', '含緊吸嘴', '照這一支的吸法吸', '閉氣', '關上'], s: ['對', '卡住'], also: [{ id: 'way', q: '這一支怎麼吸', o: ['又快又用力吸到底', '慢慢吸、吸深、吸久'] }], pre: [['正在喘', 1]], L: '[卡在：{s2}][；做對 {c1} 步][；{x:way}]' },
    DV_SMI: { k: '格子', i: ['轉', '開', '按，同時慢慢吸', '閉氣'], s: ['對', '卡住'], L: '[卡在：{s2}][；做對 {c1} 步]' },
    DV_PEN: { k: '格子', i: ['唸筆上的名字', '換新針頭', '針朝上推，看到一滴', '轉劑量', '按到底，數到十再拔', '丟針頭'], s: ['對', '卡住'], L: '[卡在：{s2}][；做對 {c1} 步]' },
    MD: { k: '分堆', i: '@wait', s: ['決定了', '再等資料', '請別人決定'], L: '[決定了：{s1}][；再等資料：{s2}][；請別人決定：{s3}]' }, PH: PILE3,
    RN: { k: '卡片', one: ['量血壓', '發藥', '換藥', '翻身'], lead: '手邊正在做的事，順便問一題。', L: '{pick}時順便問了一題' },
    RD: { k: '格子', art: 'plate', i: ['飯', '菜', '魚肉蛋豆', '湯或水果'], s: ['吃完'], none: '都沒吃', also: [{ id: 'why', q: '為什麼剩下', o: ['沒胃口', '咬不動', '怕胖怕糖', '沒人煮', '味道不對'] }], L: '這一餐四格吃完 {n} 格[，剩下是因為{x:why}]' },
    PT: { k: '地圖', art: 'home', i: ['床邊', '椅子', '廁所', '走廊', '樓梯'], s: ['到這一站'], one: 1, also: [{ id: 'aid', q: '用什麼輔具', o: ['不用', '拐杖', '助行器', '輪椅'] }, { id: 'why', q: '為什麼停', o: ['喘', '痛', '沒力', '頭暈'] }], L: '走到{pick}[，{x:aid}][，停下來是因為{x:why}]' },
    OT: { k: '地圖', art: 'room', i: ['門檻', '浴室', '馬桶', '樓梯', '床邊'], s: ['過得去', '卡住'], also: [{ id: 'who', q: '誰去改', o: WHO }], L: '[卡在{s2}][，{x:who}去改][；過得去：{s1}]' },
    ST: LAMP3, PSY: { k: '卡片', one: ['可以照常', '先別單獨', '我會再來'], L: '心理師：{pick}' },
    SW: { k: '格子', i: ['車', '錢', '人', '住的地方'], s: ['缺'], none: '都不缺', L: '缺：{s1}' },
    CM: { k: '格子', art: 'ticket', i: ['約了', '去了', '有人告訴他結果'], s: ['打洞'], L: '車票打了 {n} 格[，還沒：{s0}]' }
  };
  /* 正式用的設定在 Dict_Tool.設定_json（來源 content/v5/tool_presets.json，和這裡同一份，tests/b182 比對） */
  P.TP_SWALLOW = LAMP3; P['DIGOXIN 等讓心跳變慢的藥'] = P.DIGOXIN; P['ACARBOSE 併用'] = P.ACARBOSE; P.OAC = P.AF;
  var ALIAS = { 日曆: ['格子', 'cal'], 餐盤: ['格子', 'plate'], 尺: ['階梯', 'ruler'], 盤: ['格子', 'plate'], 門: ['分堆', ''] };
  function formal() { try { return window.CTCORE.S.me.mode === '正式'; } catch (e) { return false; } }
  /** 設定順序：Dict_Tool.設定_json → 內建（只限演練；正式要先把設定簽進 Dict_Tool）→ 第一句話＋一個動作＋三個選項 */
  function usable(c) { return !!(c && (c.i || c.one || c.q || c.k === '撥號')); } /* 撥號盤不必寫點什麼：鍵盤就是 */
  function confOf(spec) {
    var c = spec.conf && usable(spec.conf) ? spec.conf : null; /* 內容表的設定如果沒有寫「點什麼」（i、one、q），畫不出東西：演練時改用這裡的範本，正式時退成一張「做到了沒有」 */
    if (!c && !formal()) String(spec.key || '').split('|').some(function (k) { c = P[k.replace(/^SYN_/, 'SY_')] || null; return !!c; }); if (!c && !formal()) c = P[spec.tool_id] || null;
    if (c && !c.k) c = Object.assign({ k: spec.base }, c); if (c && ALIAS[c.k]) c = Object.assign({}, c, { k: ALIAS[c.k][0], art: c.art || ALIAS[c.k][1] });
    if (!c || !KIND[c.k]) c = { k: '卡片', one: DID, L: (spec.title ? spec.title + '：' : '') + '{pick}', plain: 1 }; return c;
  }
  function itemsOf(v, o) {
    if (Array.isArray(v)) return v.slice(); var md = function (n) { var t = new Date(Date.now() - n * 86400000); return (t.getMonth() + 1) + '/' + t.getDate(); }, r = [], i;
    if (v === '@nights') { for (i = 7; i > 0; i--) r.push(md(i)); return r; } if (v === '@nights28') { for (i = 28; i > 0; i--) r.push(md(i)); return r; }
    if (v === '@days') { for (i = 1; i <= Math.min(14, Number(o.days) || 7); i++) r.push('第 ' + i + ' 天'); return r; }
    var L = (o.items && o.items.length ? o.items : v === '@meds' ? o.meds : null) || []; if (v === '@foodmeds') return ['水', '飯'].concat(o.meds && o.meds.length ? o.meds : ['第一包藥', '第二包藥']);
    return L.length ? L.slice(0, 12) : { '@meds': ['第一包藥', '第二包藥', '第三包藥'], '@packs': ['感冒藥', '止痛藥', '醫院的藥'], '@pens': ['第一支筆', '第二支筆'], '@held': ['停掉的藥', '飲食限制', '活動限制'], '@steps': ['第 1 步', '第 2 步', '第 3 步', '第 4 步'], '@options': ['第一件', '第二件', '第三件'], '@wait': ['停藥哪天恢復', '水和鹽的目標', '兩科說法不同'] }[v] || ['1', '2', '3'];
  }

  /* ---------- 底盤：每一種回一個畫好的節點；狀態都在 T.a（第幾項→狀態號） ---------- */
  function lab(T, i) { var a = T.a[i] || 0, c = T.c; return T.items[i] + (c.k === '階梯' ? '' : '，' + (a ? c.s[a - 1] : '還沒點')); }
  function cyc(T, i) { return function () { var c = T.c, n = (c.s || ['']).length, a = T.a[i] || 0; if (c.one) { T.a = {}; T.a[i] = 1; } else if (a >= n) delete T.a[i]; else T.a[i] = a + 1; T.none = false; T.hit(); }; }
  function cell(T, i, cls, inner) { var a = T.a[i] || 0, c = T.c; return h('button', (cls || 't5-c') + ' t5-a' + a, { type: 'button', disabled: T.ro || null, 'aria-pressed': c.s.length === 1 ? String(!!a) : null, 'aria-label': lab(T, i) + (c.s.length > 1 ? '。再按換下一種' : ''), 'data-k': 'i' + i, click: cyc(T, i) }, inner || [h('b', '', { text: T.items[i] }), c.s.length > 1 || c.showState ? h('span', '', { text: a ? c.s[a - 1] : '' }) : null]); }
  /* 圖上的點：位置（百分比） */
  var ART = {
    body: { w: 200, h: 300, d: ['M100 18a26 26 0 1 1-.1 0zM72 74q28-14 56 0l28 78-14 6-20-50 4 78H74l4-78-20 50-14-6z', 'M76 186l-6 100h20l10-80 10 80h20l-6-100z'], pos: { '胸口': [50, 36], '左手臂': [73, 45], '右手臂': [27, 45], '下巴': [50, 15], '脖子': [50, 24], '背': [78, 28], '胃': [50, 51], '左肩': [66, 27], '右肩': [34, 27], '上背左邊': [80, 37], '上背右邊': [20, 37], '左胸': [61, 39], '右胸': [39, 39] } },
    route: { line: 1 }, home: { line: 1 }, street: { line: 1 }, room: { line: 1 }
  };
  var KIND = {
    '格子': function (T) {
      var c = T.c, n = T.items.length, art = c.art || ''; if (art === 'plate') return plate(T);
      return h('div', 't5-grid t5-g-' + (art || 'box') + (n > 12 ? ' t5-many' : ''), { role: 'group', 'aria-label': T.spec.act || '' }, T.items.map(function (x, i) { return cell(T, i, 't5-c'); }));
    },
    '階梯': function (T) {
      var n = T.items.length, ruler = T.c.art === 'ruler', last = T.last && T.last.num !== '' && T.last.num !== undefined ? Number(T.last.num) : null;
      return h('div', 't5-steps' + (ruler ? ' t5-ruler' : '') + (n > 6 ? ' t5-many' : ''), { role: 'radiogroup', 'aria-label': T.spec.act || '選一階' }, T.items.map(function (x, i) { var b = h('button', T.pick === i ? 't5-on' : '', { type: 'button', role: 'radio', 'aria-checked': String(T.pick === i), tabindex: T.pick === i || T.pick === null && !i ? '0' : '-1', disabled: T.ro || null, 'data-k': 'i' + i, 'aria-label': x + (last === i + 1 ? '，上次在這裡' : ''), click: function () { T.pick = i; T.none = false; T.hit(); }, on: { keydown: arrows(T, i, n) } }, h('span', '', { text: x }), last === i + 1 ? h('small', '', { text: '上次' }) : null); b.style.setProperty('--i', String(i + 1)); b.style.setProperty('--n', String(n)); return b; }));
    },
    '地圖': function (T) {
      var c = T.c, art = ART[c.art] || { line: 1 };
      if (art.d) { var box = h('div', 't5-body', { role: 'group', 'aria-label': T.spec.act || '' }, h('svg', '', { viewBox: '0 0 ' + art.w + ' ' + art.h, 'aria-hidden': 'true' }, art.d.map(function (d) { return h('path', '', { d: d }); }))); T.items.forEach(function (x, i) { var p = art.pos[x] || [50, 12 + i * 12], b = cell(T, i, 't5-dot'); b.style.left = p[0] + '%'; b.style.top = p[1] + '%'; box.appendChild(b); }); return box; }
      return h('div', 't5-route', { role: 'group', 'aria-label': T.spec.act || '' }, T.items.map(function (x, i) { return cell(T, i, 't5-stop'); }));
    },
    '時鐘': function (T) {
      var marks = T.items, cur = T.cur || 0, R = 118, box = h('div', 't5-clockw'), dial = h('div', 't5-clock', { role: 'group', 'aria-label': '24 小時。先選要貼哪一種，再按幾點' }), at = function (hr) { return marks.map(function (m, j) { return (T.h[j] || []).indexOf(hr) >= 0 ? j : -1; }).filter(function (j) { return j >= 0; }); };
      box.appendChild(h('div', 't5-marks', { role: 'group', 'aria-label': '要貼哪一種' }, marks.map(function (m, j) { return h('button', '', { type: 'button', 'aria-pressed': String(j === cur), disabled: T.ro || null, 'data-k': 'm' + j, click: function () { T.cur = j; T.draw(); } }, h('i', 't5-m' + j, { 'aria-hidden': 'true', text: '甲乙丙丁'.charAt(j) }), m + ((T.h[j] || []).length ? '：' + (T.h[j] || []).map(function (x) { return x + ' 點'; }).join('、') : '')); })));
      /* 每個鐘點 44 以上：寬的時候排成鐘面；放不下就分四段排成大按鈕 */
      for (var k = 0; k < 24; k++) (function (hr) { if (hr % 6 === 0) dial.appendChild(h('span', 't5-seg', { 'aria-hidden': 'true', text: ['半夜', '早上', '下午', '晚上'][hr / 6] })); var a = (hr / 24) * 2 * Math.PI - Math.PI / 2, on = at(hr), b = h('button', 't5-h' + (on.length ? ' t5-m' + on[0] : '') + (hr % 6 ? '' : ' t5-q'), { type: 'button', disabled: T.ro || null, 'aria-pressed': String(on.indexOf(cur) >= 0), 'aria-label': hr + ' 點' + (on.length ? '，' + on.map(function (j) { return marks[j]; }).join('、') : ''), 'data-k': 'h' + hr, text: hr, click: function () { var L = T.h[cur] = T.h[cur] || [], z = L.indexOf(hr); if (T.c.dose) T.h[cur] = [hr]; else if (z >= 0) L.splice(z, 1); else { L.push(hr); L.sort(function (x, y) { return x - y; }); } if (T.c.dose && cur < marks.length - 1) T.cur = cur + 1; T.hit(); } }); b.style.left = (50 + Math.cos(a) * 43) + '%'; b.style.top = (50 + Math.sin(a) * 43) + '%'; dial.appendChild(b); })(k);
      dial.appendChild(h('p', 't5-mid', null, h('b', '', { text: marks[cur] }), h('span', '', { text: '按幾點' }))); box.appendChild(dial); return box;
    },
    '擺放': function (T) {
      var bad = 0, done = 0; T.items.forEach(function (x, i) { if (T.a[i]) { done++; if (T.a[i] > 1) bad++; } });
      return h('div', 't5-pose', null, h('ul', '', null, T.items.map(function (x, i) { return h('li', T.a[i] > 1 ? 't5-bad' : '', null, h('b', '', { id: T.id + 'p' + i, text: x[0] }), h('div', 't5-opts', { role: 'group', 'aria-labelledby': T.id + 'p' + i }, x.slice(1).map(function (o, j) { return h('button', '', { type: 'button', 'aria-pressed': String(T.a[i] === j + 1), disabled: T.ro || null, 'data-k': 'p' + i + '_' + j, text: o, click: function () { if (T.a[i] === undefined && j) T.first[i] = 1; T.a[i] = j + 1; T.hit(); } }); }))); })),
        h('p', 't5-demo', { role: 'status' }, h('small', '', { text: '示範數字，不是您的血壓' }), h('b', '', { text: done ? String(120 + bad * 5) : '—' }), h('span', '', { text: !done ? '先擺第一樣' : bad ? '有 ' + bad + ' 樣沒擺好，數字跳高了' : done < T.items.length ? '還有 ' + (T.items.length - done) + ' 樣' : '擺好了，照這樣坐好量一次' })));
    },
    '分堆': function (T) {
      var c = T.c, S = c.s, left = T.items.map(function (x, i) { return i; }).filter(function (i) { return !T.a[i]; }), sel = T.sel !== undefined && T.sel !== null && T.items[T.sel] !== undefined ? T.sel : left[0];
      var to = function (i, j) { if (i === undefined) return; var want = c.ans && c.ans[i]; if (want && want !== j) { T.wrong[i] = 1; T.tip = c.fix || '再想一下。'; T.hit(true); return; } T.tip = ''; T.a[i] = j; T.sel = null; T.hit(); };
      var card = function (i, on) { var b = h('button', 't5-card' + (on ? ' t5-on' : ''), { type: 'button', disabled: T.ro || null, draggable: T.ro ? null : 'true', 'aria-pressed': String(!!on), 'data-k': 'i' + i, 'aria-label': T.items[i] + (T.a[i] ? '，在「' + S[T.a[i] - 1] + '」。按一下拿出來' : on ? '，選好了，再按下面一堆' : ''), text: T.items[i], click: function () { if (T.a[i]) { delete T.a[i]; T.sel = i; T.hit(); } else { T.sel = i; T.draw(); } }, on: { dragstart: function (e) { T.drag = i; e.dataTransfer.setData('text/plain', String(i)); } } }); return b; };
      return h('div', 't5-piles', null, h('div', 't5-hand', { role: 'group', 'aria-label': '還沒放的' }, left.length ? left.map(function (i) { return card(i, i === sel); }) : h('p', 't5-m', { text: '都放好了。放錯可以按一下拿出來。' })), T.tip ? h('p', 't5-tip', { role: 'alert', text: T.tip }) : null,
        h('div', 't5-row', null, S.map(function (s, j) { var mine = T.items.map(function (x, i) { return i; }).filter(function (i) { return T.a[i] === j + 1; }); return h('div', 't5-pile', { on: { dragover: function (e) { e.preventDefault(); }, drop: function (e) { e.preventDefault(); if (!T.ro) to(T.drag, j + 1); } } }, h('button', 't5-to', { type: 'button', disabled: T.ro || sel === undefined || null, 'data-k': 'to' + j, 'aria-label': '放到「' + s + '」' + (sel !== undefined ? '：' + T.items[sel] : ''), click: function () { to(sel, j + 1); } }, h('b', '', { text: s }), h('span', '', { text: mine.length ? mine.length + ' 樣' : '放這裡' })), mine.map(function (i) { return card(i); })); })));
    },
    '燈': function (T) {
      var c = T.c, set = !c.by || c.by.indexOf(T.o.role) >= 0; return h('div', 't5-lamps', { role: 'group', 'aria-label': T.spec.act || '' }, T.items.map(function (x, i) { var a = T.a[i] || 0; return h('div', 't5-lamp', null, h('button', 't5-bulb t5-a' + a + (c.s.length > 1 ? ' t5-rgb' : ''), { type: 'button', disabled: T.ro || !set && !!c.need && !T.o.lamps || null, 'aria-pressed': c.s.length === 1 ? String(!!a) : null, 'aria-label': lab(T, i), 'data-k': 'i' + i, click: cyc(T, i) }, h('i', '', { 'aria-hidden': 'true', text: a ? (c.s.length > 1 ? ['○', '△', '✕'][a - 1] : '✓') : '' })), h('b', '', { text: x }), h('span', '', { text: a ? c.s[a - 1] : c.s.length > 1 ? '還沒貼' : '還沒' })); }));
    },
    '卡片': function (T) {
      var c = T.c; if (c.q) return h('div', 't5-qs', null, c.q.map(function (q, i) { return h('div', 't5-q', null, h('p', '', { id: T.id + 'q' + i, text: q[0] }), h('div', 't5-opts', { role: 'group', 'aria-labelledby': T.id + 'q' + i }, q[1].map(function (o, j) { return h('button', '', { type: 'button', 'aria-pressed': String(T.a[i] === j + 1), disabled: T.ro || null, 'data-k': 'q' + i + '_' + j, text: o, click: function () { T.a[i] = j + 1; T.hit(); } }); }))); }));
      return h('div', 't5-cards' + (c.plain ? ' t5-plain' : ''), { role: 'radiogroup', 'aria-label': T.spec.act || '選一張' }, T.items.map(function (x, i) { return h('button', T.pick === i ? 't5-on' : '', { type: 'button', role: 'radio', 'aria-checked': String(T.pick === i), tabindex: T.pick === i || T.pick === null && !i ? '0' : '-1', disabled: T.ro || null, 'data-k': 'i' + i, text: x, click: function () { T.pick = i; T.hit(); }, on: { keydown: arrows(T, i, T.items.length) } }); }));
    },
    '線': function (T) {
      var c = T.c, n = T.items.length, W = 300, H = 120, pt = []; T.items.forEach(function (x, i) { if (T.a[i]) pt.push([(i + .5) * W / n, 20 + (T.a[i] - 1) * 40]); });
      return h('div', 't5-line', null, h('svg', '', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': '三班的變化：' + (seq(T) || '還沒點') }, [0, 1, 2].map(function (k) { return h('line', 't5-gl', { x1: 0, x2: W, y1: 20 + k * 40, y2: 20 + k * 40 }); }), pt.length > 1 ? h('polyline', '', { points: pt.map(function (p) { return p.join(','); }).join(' ') }) : null, pt.map(function (p) { return h('circle', '', { cx: p[0], cy: p[1], r: 9 }); })),
        h('div', 't5-lcols', null, T.items.map(function (x, i) { return h('div', '', { role: 'group', 'aria-label': x }, h('b', '', { text: x }), c.s.map(function (s, j) { return h('button', '', { type: 'button', 'aria-pressed': String(T.a[i] === j + 1), disabled: T.ro || null, 'data-k': 'l' + i + '_' + j, text: s, click: function () { T.a[i] = j + 1; T.hit(); } }); })); })),
        c.bad ? h('button', 't5-badb', { type: 'button', disabled: T.ro || null, 'data-k': 'bad', text: c.bad[0], click: function () { T.stopped = { t: c.bad[0], lv: c.bad[1] }; T.hit(); } }) : null);
    },
    '撥號': function (T) {
      var c = T.c, want = (c.num || ['119']).concat(T.o.phone ? [String(T.o.phone).replace(/\D/g, '')] : []), ok = want.indexOf(T.dial || '') >= 0;
      return h('div', 't5-dial', null, h('div', '', null, h('p', 't5-m', { text: '練習用，不會真的打出去。' }), h('p', 't5-num', { role: 'status', 'aria-label': '已按 ' + (T.dial || '').split('').join(' '), text: T.dial || '　' }), h('div', 't5-pad', { role: 'group', 'aria-label': '練習鍵盤' }, '123456789'.split('').concat(['清掉', '0', '退一格']).map(function (k) { return h('button', k.length > 1 ? 't5-sm' : '', { type: 'button', disabled: T.ro || null, 'data-k': 'd' + k, text: k, click: function () { T.dial = k === '清掉' ? '' : k === '退一格' ? (T.dial || '').slice(0, -1) : ((T.dial || '') + k).slice(0, 12); T.hit(); } }); }))),
        h('div', '', null, h('p', '', null, h('b', '', { text: ok ? '撥對了。接通以後說三句：' : '先按號碼。接通以後要說三句：' })), h('ul', 't5-say', null, c.say.map(function (s, i) { return h('li', '', null, h('button', 't5-ck', { type: 'button', 'aria-pressed': String(!!T.a[i]), disabled: T.ro || null, 'data-k': 'i' + i, text: s, click: function () { if (T.a[i]) delete T.a[i]; else T.a[i] = 1; T.hit(); } })); }))));
    }
  };
  function plate(T) {
    var box = h('div', 't5-plate', { role: 'group', 'aria-label': T.spec.act || '餐盤' }); T.items.forEach(function (x, i) { box.appendChild(cell(T, i, 't5-pc')); }); return box;
  }
  function arrows(T, i, n) { return function (e) { var d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (!d || T.ro) return; e.preventDefault(); var j = (i + d + n) % n; T.pick = j; T.none = false; T.hit(); var b = T.root.querySelector('[data-k="i' + j + '"]'); if (b) b.focus(); }; }
  function seq(T) { return T.items.map(function (x, i) { return T.a[i] ? x + T.c.s[T.a[i] - 1] : ''; }).filter(Boolean).join('，'); }

  /* ---------- 交班句：[] 裡有空的就整段不寫，不寫「未填」 ---------- */
  function lineOf(T) {
    var c = T.c, n = count(T), S = c.s || [], by = function (k) { return T.items.filter(function (x, i) { return (T.a[i] || 0) === k; }).map(function (x) { return String(x).replace(/。$/, ''); }).join('、'); };
    if (c.k === '擺放') { var f = Object.keys(T.first).map(function (i) { return T.items[i][0]; }), left = T.items.filter(function (x, i) { return T.a[i] > 1; }).map(function (x) { return x[0]; }), un = T.items.filter(function (x, i) { return !T.a[i]; }).length; return un ? '量血壓的姿勢擺了 ' + (T.items.length - un) + ' 樣，還沒擺完' : left.length ? '擺姿勢時還沒擺好：' + left.join('、') : f.length ? '擺姿勢時' + f.join('、') + '先擺錯，提醒後改對' : '量血壓的姿勢一次就擺對'; }
    if (T.none) return (c.noneL || (T.spec.title ? T.spec.title + '：' : '') + c.none);
    var last = T.last || {}, val = function (k) {
      if (k === 'n') return n; if (k === 'all') return T.items.length; if (k === 'pick') return T.pick !== null ? T.items[T.pick] : by(1); if (/^s\d$/.test(k)) { if (c.k === '時鐘') return (T.h[Number(k[1]) - 1] || []).map(function (x) { return x + ' 點'; }).join('、'); return by(Number(k[1])); } if (/^c\d$/.test(k)) return T.items.filter(function (x, i) { return T.a[i] === Number(k[1]); }).length || '';
      if (/^a\d$/.test(k)) { var q = c.q[Number(k[1]) - 1], z = T.a[Number(k[1]) - 1]; return z ? q[1][z - 1] : ''; } if (k === 'seq') return seq(T); if (k === 'none') return n ? '' : '都沒有'; if (k === 'dial') return T.dial ? (T.dial === '119' ? '對 119' : (c.num || []).indexOf(T.dial) >= 0 || T.o.phone && T.dial === String(T.o.phone).replace(/\D/g, '') ? '對團隊電話' : '錯號碼') : '';
      if (k === 'ok') return Object.keys(T.a).filter(function (i) { return !T.wrong[i]; }).length || ''; if (k === 'fixed') return Object.keys(T.a).filter(function (i) { return T.wrong[i]; }).length || '';
      if (/^x:/.test(k)) { var x = T.x[k.slice(2)]; return Array.isArray(x) ? x.join('、') : x === undefined ? '' : x; }
      if (/^d:/.test(k)) { var id = k.slice(2), o = last.x ? last.x[id] : undefined, w = T.x[id]; if (o === undefined || w === undefined) return ''; return Number(w) > Number(o) ? '，比上次多 ' + (w - o) + ' 個' : Number(w) < Number(o) ? '，比上次少 ' + (o - w) + ' 個' : '，和上次一樣'; }
      if (k === 'vs') { if (last.num === undefined || last.num === '') return ''; var a = c.k === '階梯' ? T.pick + 1 : n, b = Number(last.num); return a === b ? '，和上次一樣' : c.k === '階梯' ? '，上次是' + (T.items[b - 1] || '第 ' + b + ' 階') : '，上次 ' + b + ' 次'; }
      if (k === 'gap') { if (last.num === undefined || last.num === '') return ''; var g = Number(last.num) - (T.pick + 1); return g > 0 ? '，離手術前還差 ' + g + ' 階' : '，已經回到手術前'; } return '';
    };
    var fill = function (t, must) { var bad = false, r = t.replace(/\{([^{}]+)\}/g, function (_, k) { var v = val(k); if (v === '' && must) bad = true; return v; }); return bad ? '' : r; };
    var out = fill(String(c.L || '{pick}').replace(/\[([^\[\]]*)\]/g, function (_, t) { return fill(t, true); }), false); return out.replace(/^[；，]+/, '').replace(/：[；，]/g, '：').replace(/：$/, '').trim();
  }
  /** 要全部做完才算做完的那幾種：還剩幾項 */
  function left(T) { var c = T.c; if (c.dose) return T.items.length - Object.keys(T.h).filter(function (k) { return T.h[k].length; }).length; return c.k === '擺放' || c.k === '分堆' || c.k === '線' || c.q || c.s && c.s[0] === '對' || c.k === '撥號' ? (T.none ? 0 : T.items.length - Object.keys(T.a).length) : 0; }
  function count(T) { var c = T.c; if (c.k === '時鐘') return Object.keys(T.h).reduce(function (a, k) { return a + T.h[k].length; }, 0); return Object.keys(T.a).filter(function (i) { return T.a[i]; }).length; }
  function hotOf(T) {
    var c = T.c, n = function (st) { return Object.keys(T.a).filter(function (i) { return T.a[i] === st; }).length; }, H = [];
    (c.hot || []).forEach(function (r) { var ok = true; if (r.x) ok = ok && [].concat(T.x[r.x] === undefined ? [] : T.x[r.x]).indexOf(r.v) >= 0; if (r.pick) ok = ok && T.items[T.pick] === r.pick; if (r.a !== undefined) ok = ok && !!T.a[r.a] && c.q[r.a][1][T.a[r.a] - 1] === r.v; if (r.n) ok = ok && n(r.st) >= r.n; if (r.any) ok = ok && T.pick !== null; if (r.down) ok = ok && T.last && T.last.num !== '' && T.last.num !== undefined && T.pick !== null && T.pick + 1 < Number(T.last.num); if (r.hi) ok = ok && T.items.some(function (x, i) { return T.a[i] === r.hi && (T.o.high || []).indexOf(x) >= 0; }); if (ok) H.push(r.say ? { t: r.say } : { t: r.x ? r.v : r.pick || r.v || (r.any ? '停了或漏了' : T.items.filter(function (x, i) { return T.a[i] === r.st; }).join('、')), lv: r.lv }); });
    (c.also || []).forEach(function (q) { var o = T.last && T.last.x ? T.last.x[q.id] : undefined; if (q.up && o !== undefined && T.x[q.id] !== undefined && Number(T.x[q.id]) > Number(o)) H.push({ t: q.up, lv: 3 }); }); return H;
  }
  function hotText(T, x) { return x.t + (x.lv === undefined ? '' : '：' + (T.o.inpatient && x.lv <= 2 ? (x.lv <= 1 ? '按鈴叫人' : '馬上請醫師看') : VERB[x.lv])); }
  /** 求救的字一律用代號 {=1}，不寫死；住院中換成按鈴叫人 */
  function say2(T, s) { return String(s).replace(/\{糖\}/g, T.o.acarbose ? '葡萄糖' : '糖').replace(/\{=([0-3])\}/g, function (_, k) { return T.o.inpatient && k < 3 ? (k < 2 ? '按鈴叫人' : '馬上請醫師看') : VERB[k]; }); }

  /* ---------- 掛上去 ---------- */
  function mount(el, spec, opt) {
    spec = spec || {}; var o = opt || {}, c = JSON.parse(JSON.stringify(confOf(spec))); if (c.s) c.s = c.s.map(function (x) { return say2({ o: o }, x); });
    var T = { id: 't5' + (++uid), spec: spec, o: o, c: c, ro: !!o.readonly, last: o.last || null }; fresh();
    function fresh() { T.items = itemsOf(c.one && Array.isArray(c.one) || typeof c.one === 'string' ? c.one : c.q ? c.q.map(function (q) { return q[0]; }) : c.k === '撥號' ? c.say : c.i || [], o); if (c.hide && !o.orders) T.items = T.items.filter(function (x) { return c.hide.indexOf(x) < 0; }); T.a = {}; T.x = {}; T.h = {}; T.wrong = {}; T.first = {}; T.pick = null; T.cur = 0; T.sel = null; T.none = false; T.touched = false; T.stopped = null; T.cant = ''; T.tip = ''; T.dial = ''; T.pre = !(c.pre && c.pre.length); T.priv = !c.priv; if (c.need && o[c.need]) T.items.forEach(function (x, i) { if (o[c.need][x]) T.a[i] = o[c.need][x]; }); }
    T.hit = function (quiet) { T.touched = true; T.cant = ''; if (T.items.length && c.one && T.pick === null) { var k = Object.keys(T.a)[0]; T.one = k; } T.draw(); if (!quiet || c.ans) emit(); };
    function value() {
      if (T.cant) return { tool_id: spec.tool_id || '', element_id: '', value: '', num: '', done: false, why: T.cant, line: (spec.title ? spec.title + '：' : '') + '今天沒做，' + T.cant };
      if (T.stopped) return { tool_id: spec.tool_id || '', element_id: '', value: '', num: '', done: false, why: '有危險徵兆', alert: true, line: hotText(T, T.stopped) };
      if (!T.touched || c.ans && !count(T)) return null; var num = c.k === '階梯' ? (T.pick === null ? (T.none ? 0 : '') : T.pick + 1) : count(T), L = lineOf(T), H = hotOf(T), rest = left(T), miss = (c.req || []).filter(function (k) { return !T.x[k]; }); if (!L && !Object.keys(T.x).length) return null;
      return { tool_id: spec.tool_id || '', element_id: c.priv ? '' : spec.el || c.el || '', value: c.priv ? '' : c.map ? c.map[T.pick !== null ? T.items[T.pick] : String(num)] || L : L, num: c.priv ? '' : num, x: c.priv ? {} : T.x, done: !miss.length && !rest, why: rest ? '還沒做完，剩 ' + rest + ' 項' : miss.length ? '還少：' + miss.map(function (k) { return c.also.filter(function (q) { return q.id === k; })[0].q; }).join('、') : '', alert: H.length > 0, line: L + (H.length ? '。' + H.map(function (x) { var t = hotText(T, x); return x.lv !== undefined && L.indexOf(x.t) >= 0 ? t.slice(x.t.length + 1) : t; }).join('；') : '') };
    }
    function emit() { if (o.onValue) o.onValue(value()); }
    T.draw = function () { var a = document.activeElement, k = a && T.root && T.root.contains(a) && a.getAttribute('data-k'); while (el.firstChild) el.removeChild(el.firstChild); T.root = build(); el.appendChild(T.root); if (k) { var b = T.root.querySelector('[data-k="' + k + '"]'); if (b) b.focus({ preventScroll: true }); } };
    function alertBox(list) { return h('div', 't5-hot', { role: 'alert' }, list.map(function (x) { return h('p', '', { text: hotText(T, x) }); })); }
    function build() {
      var w = h('section', 't5' + (T.phone ? ' t5-ph' : ''), { 'aria-label': spec.title || '一起做' }), first = T.phone && spec.phone ? spec.phone : spec.first;
      if (o.danger) { w.appendChild(h('p', 't5-hot', { role: 'alert', text: '他現在有危險徵兆：先處理，教具先收起來。' })); return w; }
      if (first) w.appendChild(h('p', 't5-first', { text: /^「/.test(first) ? first : '「' + String(first).replace(/^「|」$/g, '') + '」' }));
      if (T.stopped) { w.appendChild(alertBox([T.stopped])); w.appendChild(tools(true)); return w; }
      if (!T.pre) { // 先看人，再開教具
        w.appendChild(h('div', 't5-pre', null, h('p', '', { text: '先看一眼：現在有沒有這些？' }), h('div', 't5-opts', { role: 'group', 'aria-label': '現在有沒有這些' }, c.pre.map(function (x, i) { return h('button', 't5-badb', { type: 'button', disabled: T.ro || null, 'data-k': 'pre' + i, text: x[0], click: function () { T.stopped = { t: x[0], lv: x[1] }; T.draw(); emit(); } }); }), h('button', '', { type: 'button', disabled: T.ro || null, 'data-k': 'pre', text: '都沒有', click: function () { T.pre = true; T.draw(); } })))); return w; }
      if (!T.priv) { w.appendChild(h('div', 't5-pre', null, h('p', '', { text: '這一題要單獨問。旁邊還有別人嗎？' }), h('div', 't5-opts', null, h('button', '', { type: 'button', 'data-k': 'priv', text: '現在可以單獨談', click: function () { T.priv = true; T.draw(); } }), h('button', '', { type: 'button', 'data-k': 'npriv', text: '現在不方便', click: function () { T.cant = '旁邊有人'; T.draw(); emit(); } })))); if (T.cant) w.appendChild(h('p', 't5-m', { role: 'status', text: '記成「旁邊有人，今天沒做」。' })); return w; }
      if (c.need && !o[c.need] && !(c.by && c.by.indexOf(o.role) >= 0)) { w.appendChild(h('p', 't5-hot', { text: '還沒有人評估過：先都不要從嘴巴吃喝，等語言治療師或醫囑。' })); return w; }
      if (spec.act || c.lead) w.appendChild(h('p', 't5-act', { text: c.lead || spec.act }));
      w.appendChild(KIND[c.k](T));
      if (c.none) w.appendChild(h('div', 't5-opts', null, h('button', '', { type: 'button', 'aria-pressed': String(T.none), disabled: T.ro || null, 'data-k': 'none', text: c.none, click: function () { T.a = {}; T.pick = null; T.none = true; T.hit(); } })));
      (c.also || []).forEach(function (q) { w.appendChild(ask(q)); });
      if (c.dose && (T.h[0] || []).length && (T.h[1] || []).length) w.appendChild(h('p', 't5-tip', { role: 'status', text: say2(T, o.rule || c.rule || '') }));
      var H = hotOf(T); if (H.length) w.appendChild(alertBox(H)); if (c.note) w.appendChild(h('p', 't5-note', { text: c.note }));
      var v = value(); w.appendChild(h('div', 't5-out', { role: 'status' }, v ? [h('b', '', { text: '交班：' }), v.line + '。', v.why && !T.cant ? h('span', 't5-miss', { text: v.why }) : null] : h('span', 't5-m', { text: '還沒動手，不留紀錄。' }))); if (!T.ro) w.appendChild(tools()); return w;
    }
    function ask(q) {
      var body; if (q.o) body = h('div', 't5-opts', { role: 'group', 'aria-label': q.q }, q.o.map(function (x) { var on = q.m ? (T.x[q.id] || []).indexOf(x) >= 0 : T.x[q.id] === x; return h('button', '', { type: 'button', 'aria-pressed': String(on), disabled: T.ro || null, 'data-k': 'x' + q.id + x, text: x, click: function () { if (q.m) { var L = T.x[q.id] = (T.x[q.id] || []).slice(), z = L.indexOf(x); if (z >= 0) L.splice(z, 1); else L.push(x); } else if (on) delete T.x[q.id]; else T.x[q.id] = x; T.hit(); } }); }));
      else if (q.n) { var v = T.x[q.id], step = function (d) { return function () { T.x[q.id] = Math.max(q.n[0], Math.min(q.n[1], (v === undefined ? q.n[0] - (d > 0 ? 1 : 0) : v) + d)); T.hit(); }; }; body = h('div', 't5-num2', { role: 'group', 'aria-label': q.q }, h('button', '', { type: 'button', disabled: T.ro || v === undefined || null, 'data-k': 'x' + q.id + '-', 'aria-label': '少一', text: '－', click: step(-1) }), h('output', '', { text: v === undefined ? '？' : v }), h('button', '', { type: 'button', disabled: T.ro || null, 'data-k': 'x' + q.id + '+', 'aria-label': '多一', text: '＋', click: step(1) })); }
      else body = h('input', 't5-date', { type: 'date', value: T.x[q.id] || '', disabled: T.ro || null, 'aria-label': q.q, 'data-k': 'x' + q.id, on: { change: function (e) { if (e.target.value) T.x[q.id] = e.target.value; else delete T.x[q.id]; T.hit(); } } });
      return h('div', 't5-also', null, h('p', '', { text: q.q }), body);
    }
    function tools(only) {
      var row = h('div', 't5-tools'); if (!only) { row.appendChild(h('button', '', { type: 'button', 'data-k': 'ph', 'aria-pressed': String(!!T.phone), text: T.phone ? '回到畫面版' : '電話版', click: function () { T.phone = !T.phone; T.draw(); } })); row.appendChild(h('button', '', { type: 'button', 'data-k': 'pr', text: '印紙本版', click: function () { paper(); } })); row.appendChild(h('button', '', { type: 'button', 'data-k': 'ct', 'aria-expanded': String(!!T.askCant), text: '今天做不了', click: function () { T.askCant = !T.askCant; T.draw(); } })); }
      if (T.touched || T.stopped || T.cant) row.appendChild(h('button', '', { type: 'button', 'data-k': 're', text: '重來', click: function () { fresh(); T.askCant = false; T.draw(); emit(); } }));
      if (T.askCant && !only) row.appendChild(h('div', 't5-opts t5-cant', { role: 'group', 'aria-label': '為什麼做不了' }, CANT.map(function (x, i) { return h('button', '', { type: 'button', 'aria-pressed': String(T.cant === x), 'data-k': 'c' + i, text: x, click: function () { T.cant = x; T.askCant = false; T.draw(); emit(); } }); }), h('p', 't5-m', { text: '改用電話版或紙本版問，或請別人幫忙。沒做不算會做。' }))); return row;
    }
    function paper() { var p = paperEl(spec, c, T.items, o), host = h('div', 't5-print', null, p), back = function () { host.remove(); document.body.classList.remove('t5-printing'); window.removeEventListener('afterprint', back); }; document.body.appendChild(host); document.body.classList.add('t5-printing'); window.addEventListener('afterprint', back); window.print(); }
    T.draw(); return { value: value, phone: function (on) { T.phone = !!on; T.draw(); }, stop: function (why) { T.stopped = { t: why || '有危險徵兆', lv: 1 }; T.draw(); emit(); }, paper: function () { return paperEl(spec, c, T.items, o); }, destroy: function () { while (el.firstChild) el.removeChild(el.firstChild); el.classList.remove('t5h'); } };
  }
  /** 紙本版：同一題畫成空白的格子，用筆就能完成。斷網、沒手機都能做 */
  function paperEl(spec, c, items, o) {
    var box = function (t, sub) { return h('div', 't5-pb', null, h('b', '', { text: t }), sub ? h('span', '', { text: sub }) : null); }, body, S = (c.s || []).map(function (x) { return say2({ o: o || {} }, x); });
    if (c.k === '擺放') body = h('table', '', null, items.map(function (x) { return h('tr', '', null, h('th', '', { scope: 'row', text: x[0] }), h('td', '', { text: x.slice(1).map(function (y) { return '□ ' + y; }).join('　　') })); }));
    else if (c.k === '時鐘') body = h('div', '', null, h('div', 't5-pg t5-p24', null, Array.apply(null, Array(24)).map(function (_, i) { return box(String(i)); })), h('p', '', { text: '在幾點寫上：' + items.map(function (x, i) { return '甲乙丙丁'.charAt(i) + '＝' + x; }).join('　') }));
    else if (c.k === '分堆' || c.k === '線') body = h('table', '', null, h('tr', '', null, h('th', ''), S.map(function (s) { return h('th', '', { scope: 'col', text: s }); })), items.map(function (x) { return h('tr', '', null, h('th', '', { scope: 'row', text: x }), S.map(function () { return h('td', 't5-ck2', { text: '□' }); })); }));
    else if (c.q) body = h('div', '', null, c.q.map(function (q) { return h('div', 't5-pq', null, h('p', '', null, h('b', '', { text: q[0] })), h('p', '', { text: q[1].map(function (y) { return '□ ' + y; }).join('　') })); }));
    else if (c.k === '撥號') body = h('div', '', null, h('p', '', { text: '按號碼給我看：□ 119　□ 團隊電話' }), h('p', '', { text: '說三句：' + c.say.map(function (y) { return '□ ' + y; }).join('　') }));
    else body = h('div', 't5-pg' + (items.length > 12 ? ' t5-p7' : ''), null, items.map(function (x) { return box(x, S.length > 1 ? S.join('／') : ''); }));
    return h('article', 's5-page t5-paper', null, h('header', 's5-hd', null, h('span', '', { text: spec.title || '' }), h('span', '', { text: '日期 ____／____　誰寫的 ________' })), h('div', 's5-body', null, spec.first ? h('h1', '', { text: '「' + String(spec.first).replace(/^「|」$/g, '') + '」' }) : null, h('p', 't5-pa', { text: spec.paper || spec.act || '' }), body, c.none ? h('p', '', { text: '□ ' + c.none }) : null, (c.also || []).map(function (q) { return h('p', 't5-pq', null, h('b', '', { text: q.q + '：' }), q.o ? q.o.map(function (y) { return '□ ' + y; }).join('　') : '________'); }), c.note ? h('p', 't5-pq', { text: c.note }) : null), h('footer', 's5-ft', null, h('span', '', { text: '用筆圈或打勾，交給同仁' }), h('span', '')));
  }
  window.V5Tools = { mount: mount, PRESET: P, kinds: Object.keys(KIND), confOf: confOf, paper: function (spec, o) { var c = confOf(spec); return paperEl(spec, c, itemsOf(Array.isArray(c.one) || typeof c.one === 'string' ? c.one : c.q ? [] : c.i || [], o || {}), o || {}); } };
})();
