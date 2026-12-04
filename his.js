/* CareTeam｜MVAS HIS 帶入：交換包驗證與換算（藍圖第 70 章）
 * 只在瀏覽器內執行。檢驗原始數值換算為要素選項後，只有選項會送到伺服器。
 * 換算門檻不寫在程式裡：一律來自字典（Dict_Element.HIS規則）與設定表，經 whoami 下發。
 * 同時可在 Node 載入以供測試（module.exports）。 */
(function (root) {
  'use strict';
  var SCHEMA = 'careteam_his_v1', MSG = 'careteam_his_v1', TARGET = 'careteam';

  /** 識別資料掃描：連續 7 位以上數字、國民身分證或居留證樣式、識別欄名字樣 */
  function phiScan(str) {
    var s = String(str || ''), hit = [];
    if (/\d{7,}/.test(s)) hit.push('連續 7 位以上數字');
    if (/[A-Z][12]\d{8}/.test(s)) hit.push('身分證號樣式');
    if (/[A-Z][A-D89]\d{8}/.test(s)) hit.push('居留證號樣式');
    if (/姓名|病歷號|身分證|出生日期|生日/.test(s)) hit.push('識別欄名字樣');
    return hit;
  }

  /** 區間記法：[a,b) ( a,b] 等；空白端點為無界 */
  function parseInterval(t) {
    var m = /^\s*([\[(])\s*(-?\d*\.?\d*)\s*,\s*(-?\d*\.?\d*)\s*([\])])\s*$/.exec(String(t || ''));
    if (!m) return null;
    return { lo: m[2] === '' ? null : Number(m[2]), hi: m[3] === '' ? null : Number(m[3]), loInc: m[1] === '[', hiInc: m[4] === ']' };
  }
  function inInterval(v, iv) {
    if (iv.lo !== null && (iv.loInc ? v < iv.lo : v <= iv.lo)) return false;
    if (iv.hi !== null && (iv.hiInc ? v > iv.hi : v >= iv.hi)) return false;
    return true;
  }
  /** 解析 HIS規則 欄；不合法回傳 null（該要素不建議，fail-closed） */
  function parseRule(str, options) {
    var o = { codes: [], window: null, type: '', valid: null, bands: [], none: null, cfgKey: '', high: null, notHigh: null, err: '' };
    String(str || '').split(';').map(function (x) { return x.trim(); }).filter(Boolean).forEach(function (kv) {
      var i = kv.indexOf('='); if (i < 0) { o.err = '缺等號：' + kv; return; }
      var k = kv.slice(0, i).trim(), v = kv.slice(i + 1).trim();
      if (k === '代碼') o.codes = v.split('|').map(function (x) { return x.trim(); }).filter(Boolean);
      else if (k === '時窗') o.window = Number(v);
      else if (k === '型別') o.type = v;
      else if (k === '合理') o.valid = parseInterval(v);
      else if (k === '無資料') o.none = v;
      else if (k === '設定鍵') o.cfgKey = v;
      else if (k === '高於') o.high = v;
      else if (k === '未高於') o.notHigh = v;
      else if (o.type === '有無' && (k === '有' || k === '無')) o.bands.push({ value: v, presence: k });
      else { var iv = parseInterval(v); if (!iv) o.err = '區間格式錯誤：' + kv; else o.bands.push({ value: k, iv: iv }); }
    });
    if (!o.err && (!o.codes.length || !(o.window > 0) || ['最近值', '最低值', '有無', '上限設定'].indexOf(o.type) < 0)) o.err = '缺代碼、時窗或型別';
    var opts = options || [];
    [o.none, o.high, o.notHigh].concat(o.bands.map(function (b) { return b.value; })).forEach(function (v) { if (v && opts.length && opts.indexOf(v) < 0) o.err = '值不在要素選項：' + v; });
    return o.err ? null : o;
  }

  /** 結構驗證；回傳錯誤字串或 null */
  function validate(pkt) {
    if (!pkt || typeof pkt !== 'object') return '交換包格式不符';
    if (pkt.schema !== SCHEMA) return '交換包版本不符（' + String(pkt.schema || '無') + '）';
    if (pkt.target_system !== TARGET) return '這份資料不是送給 CareTeam 的（目標：' + String(pkt.target_system || '未標示') + '）';
    if (pkt.source !== 'MVAS') return '資料來源不符';
    var p = pkt.patient || {};
    if (p.sex !== undefined && p.sex !== '' && !/^[MF]$/.test(p.sex)) return '性別欄格式不符';
    if (p.age !== undefined && p.age !== null && !(Number(p.age) >= 0 && Number(p.age) <= 120)) return '年齡欄格式不符';
    var m = pkt.meds || {};
    var bad = ['inpatient', 'discharge', 'opd'].some(function (k) { var x = m[k]; return x && (!Array.isArray(x.lines) || x.lines.some(function (l) { return typeof l !== 'string' || l.length > 200; })); });
    if (bad) return '用藥欄格式不符';
    if (pkt.labs && !Array.isArray(pkt.labs.items)) return '檢驗欄格式不符';
    if (pkt.labs && pkt.labs.items.some(function (x) { return x && x.cmp !== undefined && x.cmp !== '<' && x.cmp !== '>'; })) return '檢驗截斷值格式不符';
    // v1.43.0 選填欄：生命徵象、結構化醫令、病人列附加欄
    if (pkt.vitals && (!Array.isArray(pkt.vitals.items) || pkt.vitals.items.some(function (x) { return !x || VS_CODES.indexOf(x.code) < 0 || typeof x.value !== 'number' || !(x.h_ago >= 0); }))) return '生命徵象欄格式不符';
    if (pkt.orders && (!Array.isArray(pkt.orders.items) || pkt.orders.items.length > 200 || pkt.orders.items.some(function (x) { return !x || typeof x.name !== 'string' || x.name.length > 120; }))) return '醫令欄格式不符';
    if (p.los !== undefined && !(Number(p.los) >= 0 && Number(p.los) <= 9999)) return '住院天數格式不符';
    if (p.admit_dx !== undefined && !/^[A-TV-Z]\d{2}[0-9A-Z.]{0,5}$/.test(String(p.admit_dx))) return '入院診斷碼格式不符';
    if (pkt.ident) {
      if (!/^[0-9A-Za-z]{3,16}$/.test(String(pkt.ident.mrn || ''))) return '病歷號格式不符';
      if (!/^(19|20)\d{2}$/.test(String(pkt.ident.birth_year || ''))) return '出生年格式不符';
    }
    // 識別資料掃描：病歷號與出生年只在 ident 欄（用於開啟病人，不寫入任何內容欄），其餘欄位一律掃描
    var body = {}; Object.keys(pkt).forEach(function (k) { if (k !== 'ident' && k !== 'integrity') body[k] = pkt[k]; });
    var bodyStr = JSON.stringify(body).replace(/"captured_at":"[^"]*"/, '');
    var phi = phiScan(bodyStr);
    if (phi.length) return '資料含可識別內容（' + phi.join('、') + '），已拒收';
    return null;
  }
  /** 完整性雜湊：除 integrity 外整包（含 ident）之 JSON */
  function digestInput(pkt) { var o = {}; Object.keys(pkt).forEach(function (k) { if (k !== 'integrity') o[k] = pkt[k]; }); return JSON.stringify(o); }

  /** 擷取時間是否在保留期限內 */
  function fresh(pkt, maxMinutes, nowMs) {
    var t = Date.parse(pkt && pkt.captured_at); if (isNaN(t)) return false;
    var age = ((nowMs || Date.now()) - t) / 60000;
    return age >= -2 && age <= (maxMinutes || 15);
  }

  /** 身分核對：交換包的性別、年齡與 CareTeam 病人相符（年齡容許 ±1 歲）；資料不足即不符 */
  function identityCheck(pkt, person, nowYear) {
    var p = (pkt && pkt.patient) || {}, r = [];
    var sx = p.sex === 'M' ? '男' : p.sex === 'F' ? '女' : '';
    if (!sx) r.push('書籤沒有讀到性別');
    else if (person.sex !== sx) r.push('性別不符（MVAS：' + sx + '，CareTeam：' + person.sex + '）');
    if (p.age === null || p.age === undefined || p.age === '') r.push('書籤沒有讀到年齡');
    else if (person.birth_year) {
      var est = (nowYear || new Date().getFullYear()) - Number(person.birth_year);
      if (Math.abs(est - Number(p.age)) > 1) r.push('年齡不符（MVAS：' + p.age + ' 歲，CareTeam 依出生年約 ' + est + ' 歲）');
    } else r.push('CareTeam 病人沒有出生年');
    if (pkt.ident && person.birth_year && String(pkt.ident.birth_year) !== String(person.birth_year)) r.push('出生年不符');
    return { ok: !r.length, reasons: r };
  }

  /** v1.43.0 生命徵象代碼（HIS規則以「VS:代碼」引用） */
  var VS_CODES = ['SBP', 'DBP', 'BT', 'HR', 'RR', 'PAIN', 'SPO2', 'IO_NET', 'STOOL'];
  /** 依代碼取時窗內的值：[{value, d}]（d＝距擷取天數） */
  function valuesFor(pkt, code, windowDays, cfgVals) {
    var out = [];
    if (code.indexOf('設定:') === 0) { code = String((cfgVals || {})[code.slice(3)] || '').trim(); if (!code) return null; }
    if (code === 'BMI') {
      var b = pkt.body || {};
      if (!(b.height_cm > 0) || !(b.weight_kg > 0)) return [];
      var m = b.height_cm / 100, d = Number(b.d_ago || 0);
      return d <= windowDays ? [{ value: Math.round(b.weight_kg / (m * m) * 10) / 10, d: d, code: 'BMI' }] : [];
    }
    if (code === 'POCT') {
      ((pkt.poct && pkt.poct.items) || []).forEach(function (x) { var d = Number(x.d_ago); if (d <= windowDays && !isNaN(Number(x.value))) out.push({ value: Number(x.value), d: d, code: '血糖值' }); });
      return out;
    }
    if (code.indexOf('VS:') === 0) {
      var vc = code.slice(3);
      ((pkt.vitals && pkt.vitals.items) || []).forEach(function (x) { if (x.code !== vc) return; var d = Number(x.h_ago) / 24; if (isNaN(d) || d > windowDays) return; out.push({ value: Number(x.value), d: Math.round(d * 10) / 10, code: code }); });
      return out;
    }
    ((pkt.labs && pkt.labs.items) || []).forEach(function (x) {
      if (x.code !== code) return;
      var d = Number(x.h_ago) / 24; if (isNaN(d) || d > windowDays) return;
      var v = Number(x.value); if (isNaN(v)) return;
      var o = { value: v, d: Math.round(d * 10) / 10, code: code }; if (x.cmp === '<' || x.cmp === '>') o.cmp = x.cmp; // v1.43.0 截斷值
      out.push(o);
    });
    return out;
  }
  function sourceCaptured(pkt, codes) {
    return codes.every(function (c) { return c === 'BMI' ? !!(pkt.body && pkt.body.captured) : c === 'POCT' ? !!(pkt.poct && pkt.poct.captured) : c.indexOf('VS:') === 0 ? !!(pkt.vitals && pkt.vitals.captured) : !!(pkt.labs && pkt.labs.captured); });
  }
  function fmtBasis(x) { return x.code + ' ' + (x.cmp || '') + x.value + '（' + (x.d < 1 ? '1 天內' : Math.round(x.d) + ' 天前') + '）'; }

  /** 單一要素換算：回傳 {value, basis} 或 {none:true, why} */
  function evalRule(pkt, rule, cfgVals) {
    var vals = [], missingCode = false;
    rule.codes.forEach(function (c) { var v = valuesFor(pkt, c, rule.window, cfgVals); if (v === null) missingCode = true; else vals = vals.concat(v); });
    if (missingCode) return { none: true, why: '院別設定未指定檢驗代碼' };
    if (rule.valid) vals = vals.filter(function (x) { return inInterval(x.value, rule.valid); });
    vals.sort(function (a, b) { return a.d - b.d; });
    // 有數值即可換算；「沒有數值」只有在書籤確定完整讀取該類資料時才可推為「無資料／無」（不由讀取失敗推定沒有）
    if (!vals.length && !sourceCaptured(pkt, rule.codes.filter(function (c) { return c.indexOf('設定:') !== 0; }))) return { none: true, why: '書籤未完整擷取此類資料' };
    if (rule.type === '有無') {
      var yes = rule.bands.filter(function (b) { return b.presence === '有'; })[0], no = rule.bands.filter(function (b) { return b.presence === '無'; })[0];
      if (vals.length) return yes ? { value: yes.value, basis: fmtBasis(vals[0]) } : { none: true, why: '規則未定義「有」' };
      return no ? { value: no.value, basis: '近 ' + rule.window + ' 天無 ' + rule.codes.join('／') + ' 紀錄' } : { none: true, why: '無資料' };
    }
    if (!vals.length) return rule.none ? { value: rule.none, basis: '近 ' + rule.window + ' 天無 ' + rule.codes.join('／') + ' 紀錄' } : { none: true, why: '時窗內無資料' };
    if (rule.type === '上限設定') {
      var up = cfgVals ? cfgVals[rule.cfgKey] : null;
      if (up === null || up === undefined || up === '' || isNaN(Number(up))) return { none: true, why: '院內參考上限未設定（' + rule.cfgKey + '）' };
      var U = Number(up), over = vals.filter(function (x) { return x.cmp === '<' ? false : x.value > U || (x.cmp === '>' && x.value >= U); });
      if (!over.length && ((vals[0].cmp === '>' && vals[0].value < U) || (vals[0].cmp === '<' && vals[0].value > U))) return { none: true, why: '截斷值（' + fmtBasis(vals[0]) + '）無法判定是否高於院內上限' };
      return over.length ? { value: rule.high, basis: fmtBasis(over[0]) + '，高於院內上限 ' + up } : { value: rule.notHigh, basis: fmtBasis(vals[0]) + '，未高於院內上限 ' + up };
    }
    var pick = rule.type === '最低值' ? vals.slice().sort(function (a, b) { return a.value - b.value; })[0] : vals[0];
    // v1.43.0 截斷值：「<v」須整段 (-∞, v) 落在同一區間、「>v」須整段 (v, ∞) 落在同一區間，否則不換算
    var band = rule.bands.filter(function (b) {
      if (!b.iv) return false;
      if (pick.cmp === '<') return b.iv.lo === null && b.iv.hi !== null && pick.value <= b.iv.hi;
      if (pick.cmp === '>') return b.iv.hi === null && b.iv.lo !== null && pick.value >= b.iv.lo;
      return inInterval(pick.value, b.iv);
    })[0];
    if (!band && pick.cmp) return { none: true, why: '截斷值（' + fmtBasis(pick) + '）跨越區間，無法判定' };
    if (!band) return { none: true, why: rule.type === '最低值' ? '未達建議條件' : '數值不在任何區間' };
    return { value: band.value, basis: fmtBasis(pick) };
  }

  /** 疾病建議：診斷碼前綴或診斷名（含別名）命中 */
  function suggestDiseases(pkt, dxDict, have) {
    var dx = pkt.dx || {}, out = [], seen = {};
    var codes = (dx.codes || []).map(function (c) { return String(c).toUpperCase(); }), names = dx.names || [];
    (dxDict || []).forEach(function (d) {
      if (seen[d.id] || (have && have[d.id])) return;
      var c = codes.filter(function (x) { var xs = x.replace(/\./g, ''); return (d.icd || []).some(function (p) { var ps = String(p).toUpperCase().replace(/\./g, ''); return ps.length >= 3 && xs.indexOf(ps) === 0; }); })[0];
      var n = !c && names.filter(function (x) { return (d.names || []).some(function (k) { return k && k.length >= 2 && String(x).indexOf(k) >= 0; }); })[0];
      if (c || n) { seen[d.id] = 1; out.push({ id: d.id, via: c ? '診斷碼 ' + c : '診斷名' }); }
    });
    return out;
  }

  /** 換算全部：targets＝本病人本職類需要的要素（後端 his_targets）；info＝whoami.his */
  function suggest(pkt, info, targets, opts) {
    opts = opts || {};
    var cfgVals = { his_k_upper: info.k_upper, his_p_upper: info.p_upper, his_acr_code: info.acr_code };
    var byId = {}; (info.rules || []).forEach(function (r) { byId[r.id] = r; });
    var el = [], noData = [];
    (targets || []).forEach(function (t) {
      var r = byId[t.id]; if (!r) return;
      var rule = parseRule(r.rule, t.options);
      if (!rule) { noData.push({ id: t.id, name: t.name, why: '換算規則格式錯誤' }); return; }
      var res = evalRule(pkt, rule, cfgVals);
      if (res.none) noData.push({ id: t.id, name: t.name, why: res.why, mine: t.mine });
      else el.push({ id: t.id, name: t.name, value: res.value, basis: res.basis, mine: !!t.mine, filler: t.filler || [], current: t.current || null, same: !!(t.current && t.current.valid && t.current.value === res.value) });
    });
    var m = pkt.meds || {};
    var meds = { inpatient: m.inpatient || null, discharge: m.discharge || null, opd: m.opd || null };
    var pref = opts.setting === '出院' ? (meds.discharge && meds.discharge.lines.length ? 'discharge' : 'inpatient') : (['門診', '電訪', '居家'].indexOf(opts.setting) >= 0 ? 'opd' : 'inpatient');
    return { elements: el, noData: noData, meds: meds, medDefault: pref, diseases: suggestDiseases(pkt, info.dx, opts.haveDiseases) };
  }

  /** 交換碼：CARETEAM1: + base64(UTF-8 JSON) */
  function decodeCode(t) {
    t = String(t || '').trim();
    if (t.indexOf('CARETEAM1:') !== 0) throw new Error('交換碼格式不符（應以 CARETEAM1: 開頭）');
    var bin = (typeof atob === 'function' ? atob : function (s) { return Buffer.from(s, 'base64').toString('binary'); })(t.slice(10));
    var bytes = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    var txt = typeof TextDecoder !== 'undefined' ? new TextDecoder().decode(bytes) : Buffer.from(bytes).toString('utf8');
    return JSON.parse(txt);
  }

  var API = { VS_CODES: VS_CODES, SCHEMA: SCHEMA, MSG: MSG, TARGET: TARGET, phiScan: phiScan, parseInterval: parseInterval, inInterval: inInterval, parseRule: parseRule, validate: validate, digestInput: digestInput, fresh: fresh, identityCheck: identityCheck, evalRule: evalRule, suggest: suggest, suggestDiseases: suggestDiseases, decodeCode: decodeCode };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.CareTeamHIS = API;
})(typeof window !== 'undefined' ? window : this);
