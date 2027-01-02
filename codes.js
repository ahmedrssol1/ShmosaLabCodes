// Codes of the router lab (مختبر الراوترات). The lab downloads this file with «تحديث الكودات», so a
// change here needs no new build. A code can reach only the device being tested, never the internet.
//
// Each code: id, step (its name in the quick check), kind 'router' or 'onu', devices (which types it
// is for), change (true when it alters the device, so the lab asks first), run(ENV).
// run returns {ok:true, value:'...'} or {ok:false, text:'why'}.
// list(ENV), for a blocking code: the list to choose from, [{mac, name, ip, blocked}], without this phone.
// ENV: host, user, password, device, address, port, server {url, user, password}, and in newer builds mac and want ('block', 'unblock'),
// from and to (hours such as 08:00, for a code whose devices begin with "time:"; only in newer builds),
// ssid and key (the new name and key of the Wi-Fi, with want 'change', 'verify' or 'restore').
// A code whose step is 'فحص سريع' is the whole sign-in and quick check of its type; it returns the check's lines.
// kind: 'router', 'onu' or 'ont' (only in newer builds; the device's name then begins with "ONT ").
// A code whose step is 'موديل الراوتر' is no step: the lab runs it after a sign-in, and takes the model it returns.
// Lab: tenda(modules), tendaSet(module, value), deco(path, payload), c80(text, query), tplink(page),
//      decoRaw(path, payload, plain) (whole answer; only in newer builds), onu(path, body), http(method, url, headers, body), time(seconds), log, sleep, secret, md5,
//      keep(name, value), kept(name) (remembered on the phone for this router; only in newer builds),
//      sha256, aesEncrypt(key, iv, text), aesDecrypt(key, iv, base64), progress.
// From build 15 on:
// form: a box of the code's own, { title, note, fields: [{ name, label, type: 'text'|'number'|'secret'|'choice'|'device',
//      value, options: [{ value, label }], needed, min }], buttons: [{ want, label, confirm, main }] }; what is typed is ENV.inputs.
// The reply can carry rows: [{ title, text, button, want, confirm }], firmware, and address (the device's own on the internet side).
// undo: the want that takes a change back. keep('backup:' + step, ...) makes «إرجاع» appear for that step; what is kept is encrypted.
// A change that was sent must be read back before it is called done: a code is never run a second time by itself.
var CODES_VERSION = '101';
// Raised together with Codes.BUILD when the screens change, so an older app says that it needs a new build.
var LAB_BUILD = 15;

// Remote management of the Archer C80 family, as its own administration page saves it: the block RMTHOST
// with rule 0 (off), 1 (everyone) or 2 (one address), addr, port, enableHttps and httpsPort. The block's
// number is taken from the router's own page and the block is checked before anything is written.
function archerRemote(env, want) {
  var base = 'http://' + env.host, page = Lab.http('GET', base + '/js/su/frame2.js', { 'Referer': base + '/' }).body || '';
  function id(name) { var m = new RegExp('\\b' + name + '_DATA_ID=(\\d+)').exec(page); return m ? m[1] + '|1,0,0' : ''; }
  function read(block) {
    var o = {}, text = Lab.c80(block);
    o.answer = text.slice(0, 5);
    text.split(/\r?\n/).forEach(function (l) { var n = l.indexOf(' '); if (n > 0) o[l.slice(0, n)] = l.slice(n + 1).trim(); });
    return o;
  }
  function no(text) { return { ok: false, text: text }; }
  var block = id('RMTHOST'), now = block ? read(block) : {};
  Lab.log('ARCHER REMOTE block ' + block + ' rule ' + now.rule + ' addr ' + now.addr + ' port ' + now.port + ' https ' + now.enableHttps + ' ' + now.httpsPort);
  if (now.id !== block || !/^[012]$/.test(now.rule || '') || !/^\d+$/.test(now.port || '') || now.addr === undefined) return no('لم أجد إعداد الإدارة عن بعد في الراوتر، ولم يتغير شيء.');
  function state(s) {
    return s.rule === '0' ? 'مغلقة' : 'مفتوحة على المنفذ ' + s.port + (s.rule === '1' ? ' لكل العناوين' : ' للعنوان ' + s.addr + ' فقط');
  }
  if (want === 'read') return { ok: true, value: 'الإدارة عن بعد ' + state(now) };
  var next = { rule: '0', addr: now.addr, port: now.port };
  if (want === 'open') {
    var port = String(env.port || '8080');
    if (port !== '80' && !(Number(port) >= 1024 && Number(port) <= 65535)) return no('يقبل هذا الراوتر المنفذ 80 أو من 1024 إلى 65535. لم يتغير شيء.');
    // Always for everyone, never for one address: that is rule 1 here, and the address then does not count.
    next = { rule: '1', addr: now.addr, port: port };
  }
  function same(s) { return s.rule === next.rule && (next.rule === '0' || (s.port === next.port && (next.rule === '1' || s.addr === next.addr))); }
  var already = same(now);
  if (!already) {
    Lab.progress(want === 'open' ? 'يفتح الإدارة عن بعد' : 'يغلق الإدارة عن بعد');
    var lines = ['id ' + block, 'rule ' + next.rule, 'addr ' + next.addr, 'port ' + next.port];
    if (now.enableHttps !== undefined) lines.push('enableHttps ' + now.enableHttps);
    if (now.httpsPort !== undefined) lines.push('httpsPort ' + now.httpsPort);
    // Sent once; what counts is what the router says afterwards.
    var answer = '';
    try { answer = Lab.c80(lines.join('\r\n'), 'code=1&asyn=0').trim(); } catch (e) { answer = e.message; }
    Lab.log('ARCHER REMOTE wrote ' + lines.join(' ; ') + ' -> ' + answer.slice(0, 40));
    Lab.sleep(2000);
    now = read(block);
    Lab.log('ARCHER REMOTE after: rule ' + now.rule + ' addr ' + now.addr + ' port ' + now.port);
    if (!same(now)) return no('لم يقبل الراوتر التغيير (' + answer.slice(0, 5) + '). الإدارة عن بعد الآن ' + state(now) + '.');
  }
  var text = 'الإدارة عن بعد ' + state(now) + (already ? '، وكانت كذلك قبل المحاولة.' : '، وقرأت ذلك من الراوتر بعد الحفظ.');
  if (want === 'open') {
    var link = id('LINK_STATUS'), ip = '';
    try { ip = link ? read(link).ip || '' : ''; } catch (e) { }
    if (/^(?!0\.)\d+(\.\d+){3}$/.test(ip)) {
      text += ' عنوانه من الخارج: http://' + ip + ':' + now.port;
      if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(ip)) text += ' (هذا عنوان داخلي من الشبكة الأعلى، فيُفتح منها فقط لا من الإنترنت)';
    }
  }
  return { ok: true, value: text };
}

// Huawei Wi-Fi routers (seen on a WS5200, 10.0.2.19): the sign-in of the router's own page, a SCRAM
// exchange that never sends the password, and its /api addresses. Three wrong passwords lock the
// router, so one sign-in sends one proof only.
function Huawei(env) {
  var base = 'http://' + env.host, csrf = null, shape = 0, library = null, RSA = null, open = null;
  var agent = 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36';
  function hex(bytes) { return bytes.map(function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
  function unhex(t) { return (String(t).match(/../g) || []).map(function (x) { return parseInt(x, 16); }); }
  function utf8(t) { return unescape(encodeURIComponent(t)).split('').map(function (c) { return c.charCodeAt(0); }); }
  var K = [], H0 = [];
  (function () {
    function part(x) { return Math.floor((x - Math.floor(x)) * 4294967296) | 0; }
    for (var n = 2; K.length < 64; n++) {
      for (var d = 2, prime = true; d * d <= n; d++) if (n % d === 0) { prime = false; break; }
      if (!prime) continue;
      if (H0.length < 8) H0.push(part(Math.pow(n, 1 / 2)));
      K.push(part(Math.pow(n, 1 / 3)));
    }
  })();
  function sha(bytes) {
    var m = bytes.slice(), len = bytes.length, h = H0.slice(), w = [], i, j;
    m.push(128);
    while (m.length % 64 !== 56) m.push(0);
    m.push(0, 0, 0, Math.floor(len / 536870912), len >>> 21 & 255, len >>> 13 & 255, len >>> 5 & 255, len << 3 & 255);
    function turn(x, n) { return x >>> n | x << 32 - n; }
    for (i = 0; i < m.length; i += 64) {
      var v = h.slice();
      for (j = 0; j < 64; j++) {
        if (j < 16) w[j] = m[i + j * 4] << 24 | m[i + j * 4 + 1] << 16 | m[i + j * 4 + 2] << 8 | m[i + j * 4 + 3];
        else {
          var a = w[j - 15], b = w[j - 2];
          w[j] = (turn(b, 17) ^ turn(b, 19) ^ b >>> 10) + w[j - 7] + (turn(a, 7) ^ turn(a, 18) ^ a >>> 3) + w[j - 16] | 0;
        }
        var t = v[7] + (turn(v[4], 6) ^ turn(v[4], 11) ^ turn(v[4], 25)) + (v[4] & v[5] ^ ~v[4] & v[6]) + K[j] + w[j] | 0;
        var u = (turn(v[0], 2) ^ turn(v[0], 13) ^ turn(v[0], 22)) + (v[0] & v[1] ^ v[0] & v[2] ^ v[1] & v[2]) | 0;
        v = [t + u | 0, v[0], v[1], v[2], v[3] + t | 0, v[4], v[5], v[6]];
      }
      for (j = 0; j < 8; j++) h[j] = h[j] + v[j] | 0;
    }
    var out = [];
    h.forEach(function (x) { out.push(x >>> 24, x >>> 16 & 255, x >>> 8 & 255, x & 255); });
    return out;
  }
  function hmac(key, message) {
    if (key.length > 64) key = sha(key);
    var a = [], b = [];
    for (var i = 0; i < 64; i++) { a.push((key[i] || 0) ^ 54); b.push((key[i] || 0) ^ 92); }
    return sha(b.concat(sha(a.concat(message))));
  }
  function salted(password, salt, times) {
    var u = hmac(password, salt.concat([0, 0, 0, 1])), out = u.slice();
    for (var i = 1; i < times; i++) { u = hmac(password, u); for (var j = 0; j < 32; j++) out[j] ^= u[j]; }
    return out;
  }
  // The page's library takes the message first and the key second, so "Client Key" is the key here.
  function proof(password, salt, times, message) {
    var sp = salted(utf8(password), unhex(salt), times), client = hmac(utf8('Client Key'), sp);
    var sign = hmac(utf8(message), sha(client));
    return hex(client.map(function (x, i) { return x ^ sign[i]; }));
  }
  function read(r) {
    var t = String(r.body || '').replace(/^\s*while\s*\(1\);\s*\/\*/, '').replace(/\*\/\s*$/, '');
    try { return JSON.parse(t); } catch (e) { return null; }
  }
  function keep(o) { if (o && o.csrf_param && o.csrf_token) csrf = { csrf_param: o.csrf_param, csrf_token: o.csrf_token }; return o; }
  // Whatever looks like a key or a password is hidden from the log before anything is copied.
  function hide(o) {
    if (o && typeof o === 'object') Object.keys(o).forEach(function (k) {
      if (typeof o[k] === 'string' && /key|pass|psk|secret|pwd/i.test(k) && o[k].length >= 4) Lab.secret(o[k]);
      else hide(o[k]);
    });
    return o;
  }
  var me = {
    page: function (path) { return Lab.http('GET', base + path, { 'User-Agent': agent, 'Referer': base + '/small/html/home.html' }); },
    get: function (path) {
      var r = me.page('/api/' + path), o = read(r);
      if (r.code !== 200 || o === null) return { missing: r.code };
      return hide(o);
    },
    post: function (path, data) {
      var body = shape ? { csrf: csrf, action: 'update', data: data } : { csrf: csrf, data: data };
      var r = Lab.http('POST', base + '/api/' + path, { 'User-Agent': agent, 'Content-Type': 'application/json;charset=UTF-8', 'X-Requested-With': 'XMLHttpRequest', 'Referer': base + '/small/html/index.html' }, body);
      return { code: r.code, o: keep(read(r)) || {} };
    },
    // A change, as the page sends it: the action beside the data. An old token is refused with errcode 1
    // before anything is done, and the answer brings a new one.
    send: function (path, data, action) {
      for (var i = 0, r; i < 3; i++) {
        r = Lab.http('POST', base + '/api/' + path, { 'User-Agent': agent, 'Content-Type': 'application/json; charset=utf-8', '_ResponseFormat': 'JSON', 'X-Requested-With': 'XMLHttpRequest', 'Referer': base + '/html/index.html' }, { data: data, action: action, csrf: csrf });
        r = { code: r.code, o: keep(read(r)) || {} };
        if (r.o.errcode !== 1) break;
      }
      return r;
    },
    // The address of the phone that is asking, or '' when the router does not say it.
    phone: function () {
      var found = '';
      ['system/getmacaddress', 'ntwk/getmacaddress', 'app/getmacaddress', 'device/getmacaddress'].some(function (p) {
        var o = me.get(p), m = String(o && (o.macaddress || o.MACAddress) || '').toUpperCase().replace(/-/g, ':');
        if (/^([0-9A-F]{2}:){5}[0-9A-F]{2}$/.test(m)) found = m;
        return found;
      });
      return found;
    },
    library: function () { return RSA && library && library.SCRAM ? library : null; },
    random: function (n) { for (var t = ''; n > 0; n--) t += ('0' + Math.floor(Math.random() * 256).toString(16)).slice(-2); return t; },
    // The page's own lock: base64, then RSA in pieces of 214, each as long as the key.
    lock: function (t) {
      var key = new RSA(), b = btoa(t), out = '';
      key.setPublic(open.rsan, open.rsae);
      for (var i = 0; i < b.length; i += 214) {
        for (var n = 0, x = ''; n < 50 && x.length !== open.rsan.length; n++) x = String(key.encryptOAEP(b.substr(i, 214)));
        if (x.length !== open.rsan.length) throw new Error('لم يعمل قفل المفتاح');
        out += x;
      }
      return out;
    },
    // The Wi-Fi key, asked for as the page does (system/pwd): { key, said }. Both nonces go locked, and the
    // answer opens only with them.
    wifiKey: function () {
      var out = { key: '', said: [] }, keys = [], lib = me.library();
      if (!lib) { out.said.push('لم تعمل مكتبة التشفير في الراوتر'); return out; }
      ['2gwifi', '5gwifi'].forEach(function (kind) {
        try {
          var a = me.random(32), b = me.random(32), r = me.send('system/pwd', { module: kind, nonce: me.lock(a + b) }, 'update'), o = r.o;
          if (o.err !== 0 || !o.pwd) { out.said.push(kind + ': err=' + o.err + ' errcode=' + o.errcode + ' ' + Object.keys(o).filter(function (x) { return !/^csrf/.test(x); }).join(',')); return; }
          var hex = lib.enc.Hex, scram = lib.SCRAM(), key = scram.saltedPassword(a, hex.parse(b), Number(o.iter)).toString();
          var good = scram.signature(hex.parse(o.pwd), hex.parse(key.substring(48, 64))).toString() === o.hash;
          var open = lib.AES.decrypt(lib.enc.Base64.stringify(hex.parse(o.pwd)), hex.parse(key.substring(0, 32)), { iv: hex.parse(key.substring(32, 64)), mode: lib.mode.CBC, padding: lib.pad.Pkcs7 }).toString(lib.enc.Latin1);
          Lab.secret(open);
          if (good && open && keys.indexOf(open) < 0) keys.push(open);
          out.said.push(kind + ': ' + (good && open ? '✓ قُرئ، طوله ' + open.length : '✗ لم يُفتح'));
        } catch (e) { out.said.push(kind + ': ' + String(e && e.message || e).slice(0, 120)); }
      });
      out.key = keys.join('، ');
      return out;
    },
    proof: proof,
    // Returns '' when signed in, and otherwise why not.
    login: function () {
      if (!env.password) return 'اكتب كلمة مرور هواوي أولاً.';
      var info = me.get('system/deviceinfo');
      me.info = info;
      if (!info.custinfo) return 'هذا ليس راوتر هواوي (لم يرد كما ترد راوترات هواوي)، فلم أرسل شيئاً.';
      var html = me.page('/small/html/index.html').body;
      function meta(n) { var m = new RegExp('name="' + n + '"\\s+content="([^"]+)"').exec(html); return m && m[1]; }
      csrf = { csrf_param: meta('csrf_param'), csrf_token: meta('csrf_token') };
      if (!csrf.csrf_token) return 'لم أجد رمز صفحة الدخول، فلم أرسل شيئاً.';
      try {
        var src = /src="([^"]*cat_enc\.js[^"]*)"/.exec(html);
        if (src) {
          // Two helpers that the page keeps outside the library (js/main.js); its lock needs them.
          var helpers = 'function hextorstr(h){var s="";for(var i=0;i<h.length-1;i+=2)s+=String.fromCharCode(parseInt(h.substr(i,2),16));return s}' +
            'function rstrtohex(s){var r="";for(var i=0;i<s.length;i++)r+=("0"+s.charCodeAt(i).toString(16)).slice(-2);return r}\n';
          var all = new Function(helpers + me.page(src[1].replace(/ /g, '%20')).body + '\n;return [typeof CryptoJS === "undefined" ? null : CryptoJS, typeof RSAKey === "undefined" ? null : RSAKey];')();
          library = all[0];
          RSA = all[1];
        }
      } catch (e) { Lab.log('HUAWEI library: ' + (e && e.message || e)); }
      var first = '', n = null, seen = [];
      for (var i = 0; i < 32; i++) first += ('0' + Math.floor(Math.random() * 256).toString(16)).slice(-2);
      // This step asks for the salt only and does not count as a try.
      for (var t = 0; t < 4 && !n; t++) {
        shape = t % 2;
        var a = me.post('system/user_login_nonce', { username: env.user || 'admin', firstnonce: first });
        seen.push(a.code + ' err=' + a.o.err + ' errcode=' + a.o.errcode + ' ' + (a.o.errorCategory || ''));
        if (a.o.salt && a.o.servernonce && a.o.iterations) n = a.o;
        else if (a.o.waitTime) return 'الراوتر مقفل بعد محاولات خاطئة. انتظر ' + a.o.waitTime + ' دقيقة ثم أعد المحاولة.';
        else if (a.o.errcode === 1) t--, seen.length > 6 && (t = 4);
      }
      if (!n) return 'لم يبدأ الراوتر الدخول، ولم تُحسب محاولة: ' + seen.join(' | ');
      var message = first + ',' + n.servernonce + ',' + n.servernonce, answer = proof(env.password, n.salt, Number(n.iterations), message), same = 'بلا مكتبة';
      if (library && library.SCRAM) try {
        var theirs = library.SCRAM({ keySize: 8 }).clientProof(env.password, library.enc.Hex.parse(n.salt), Number(n.iterations), message);
        same = theirs === answer ? 'مطابق' : 'مختلف';
        if (/^[0-9a-f]{64}$/.test(theirs)) answer = theirs;
      } catch (e) { same = 'المكتبة: ' + (e && e.message || e); }
      Lab.log('HUAWEI proof: ' + same + ', iterations ' + n.iterations + ', shape ' + shape);
      var b = me.post('system/user_login_proof', { clientproof: answer, finalnonce: n.servernonce });
      if (b.o.err === 0) { open = b.o; return ''; }
      if (b.o.waitTime) return 'الراوتر مقفل بعد محاولات خاطئة. انتظر ' + b.o.waitTime + ' دقيقة.';
      if (b.o.errorCategory === 'user_pass_err') return 'كلمة المرور غير صحيحة. المحاولات المتبقية: ' + (b.o.count === undefined ? '؟' : 3 - b.o.count) + '. لا تعد المحاولة قبل أن تتأكد منها.';
      return 'لم يقبل الراوتر الدخول: ' + b.code + ' err=' + b.o.err + ' errcode=' + b.o.errcode + ' ' + (b.o.errorCategory || '');
    },
    logout: function () { try { me.post('system/user_logout', {}); } catch (e) { } }
  };
  return me;
}

var DECO_CWMP = 'admin/cwmp?form=cwmp_info';
// Some of the Deco's pages answer {error_code:0, result:{}}, others {success:true, data:{}}.
function decoData(a) {
  var d = a && (Number(a.error_code) === 0 ? a.result || a.data : a.success === true ? a.data || a.result : null);
  return d && typeof d === 'object' && !Array.isArray(d) ? d : null;
}

// A sign-in of its own to a Deco, as its page does it. The app's sign-in opens the good answers only; here a refusal
// (500) is opened too, which is where the Deco says why. The password is sent once: null when it does not get in.
function DecoWeb(env) {
  var root = 'https://' + env.host + '/cgi-bin/luci/;stok=', cookie = '', stok = '', seq = 0, hash = '', lock = null;
  if (typeof BigInt === 'undefined') return null;
  function hex16() { for (var t = ''; t.length < 16;) t += Math.floor(Math.random() * 16).toString(16); return t; }
  var aes = hex16(), iv = hex16();
  [aes, iv].forEach(function (x) { Lab.secret(x); });
  // RSA with PKCS#1 v1.5 padding; the text is plain ASCII.
  function rsa(text, key) {
    var n = BigInt('0x' + key[0]), e = BigInt('0x' + key[1]), size = key[0].length / 2, block = '0002', out = BigInt(1), i;
    for (i = 0; i < size - 3 - text.length; i++) block += ('0' + (1 + Math.floor(Math.random() * 255)).toString(16)).slice(-2);
    block += '00';
    for (i = 0; i < text.length; i++) block += ('0' + text.charCodeAt(i).toString(16)).slice(-2);
    var b = BigInt('0x' + block) % n, zero = BigInt(0), one = BigInt(1);
    while (e > zero) { if (e & one) out = out * b % n; b = b * b % n; e >>= one; }
    out = out.toString(16);
    while (out.length < key[0].length) out = '0' + out;
    return out;
  }
  function post(path, body) {
    var h = { 'Content-Type': 'application/json', 'Referer': 'https://' + env.host + '/webpages/index.html' };
    if (cookie) h.Cookie = cookie;
    return Lab.http('POST', root + path, h, body);
  }
  function seal(text, first) {
    var data = Lab.aesEncrypt(aes, iv, text), sign = (first ? 'k=' + aes + '&i=' + iv + '&' : '') + 'h=' + hash + '&s=' + (seq + data.length), out = '';
    for (var i = 0; i < sign.length; i += 53) out += rsa(sign.slice(i, i + 53), lock);
    return 'sign=' + out + '&data=' + encodeURIComponent(data);
  }
  // { code, o: the answer, text: what it says when it is not the usual answer }
  function open(a) {
    var body = String(a.body || ''), data = body, text = '', o = null;
    try { data = JSON.parse(body).data || body; } catch (e) { }
    try { text = Lab.aesDecrypt(aes, iv, data); } catch (e) { text = ''; }
    try { o = JSON.parse(text || body); } catch (e) { }
    return { code: Number(a.code), o: o, text: text };
  }
  if (/[^\x00-\x7f]/.test(env.password) || env.password.length > 100) return null;
  var keys = JSON.parse(post('/login?form=keys&operation=read', '').body).result, auth = JSON.parse(post('/login?form=auth&operation=read', '').body).result;
  lock = auth.key;
  seq = Number(auth.seq);
  hash = Lab.md5('admin' + env.password);
  Lab.secret(hash);
  var a = post('/login?form=login', seal(JSON.stringify({ params: { password: rsa(env.password, keys.password) }, operation: 'login' }), true)), back = open(a).o || {};
  cookie = (/sysauth=[^;]+/.exec(String((a.headers || {})['set-cookie'] || '')) || [''])[0];
  stok = (back.result || {}).stok || '';
  if (Number(back.error_code) !== 0 || !stok || !cookie) return null;
  Lab.secret(stok);
  Lab.secret(cookie.slice(8));
  return { ask: function (path, body) { return open(post(stok + '/' + path, seal(JSON.stringify(body), false))); } };
}

// The TP-Link pages that ask "/cgi" for named objects (seen on a WR845N): the sign-in is a cookie that the login page
// itself makes, sent with each request. It is tried once: these routers lock their sign-in after some wrong tries.
var TPCGI_OPEN = null;
function TpCgi(env) {
  var base = 'http://' + env.host, self = {}, cookie = '', names = '', front = '', way = null;
  var NONE = '0,0,0,0,0,0';
  function get(path) { return Lab.http('GET', base + path, { 'Referer': base + '/', 'Cookie': cookie || 'x=1' }); }
  function script(html) { return (html.match(/<script\b[^>]*>[\s\S]*?<\/script>/gi) || []).map(function (x) { return x.replace(/^<script\b[^>]*>|<\/script>$/gi, ''); }).join('\n').replace(/\s+/g, ' ').trim(); }
  function asks(html) { return /pcPassword|loginBox|PCSubWin/.test(html); }
  self.get = function (path) { var a = get(path); return a.code === 200 && !asks(a.body || '') ? a.body || '' : ''; };
  self.script = script;
  // Empty when signed in, or the reason in words.
  self.login = function () {
    var page = get('/').body || '', code = script(page), at;
    if (!/document\.cookie/.test(code)) (page.match(/src\s*=\s*["'][^"']+\.js[^"']*/gi) || []).slice(0, 6).forEach(function (x) {
      x = x.replace(/^src\s*=\s*["']/i, '');
      if (/^\w+:|^\/\/|jquery/i.test(x)) return;
      var one = get('/' + x.replace(/^(\.{0,2}\/)+/, ''));
      if (one.code === 200 && /document\.cookie/.test(one.body || '')) code += ' ' + one.body.replace(/\s+/g, ' ');
    });
    at = code.search(/document\.cookie\s*=\s*["']Authorization/i);
    if (at < 0) at = code.search(/document\.cookie/);
    Lab.log('TPCGI login page: ' + (at < 0 ? code.slice(0, 3000) : code.slice(Math.max(0, at - 1500), at + 1200)));
    if (asks(page) && (at < 0 || /cgi\/(login|getParm)|RSAEncrypt|rsaEncrypt|encryptManager/i.test(code))) return 'صفحة دخول هذا الراوتر تستعمل طريقة أخرى، فلم أرسل كلمة المرور. أرسل تقرير الراوتر كاملاً.';
    var near = at < 0 ? '' : code.slice(Math.max(0, at - 1500), at + 300), pass = env.password;
    if (/md5\s*\(/i.test(near)) pass = Lab.md5(pass);
    var word = btoa(unescape(encodeURIComponent((env.user || 'admin') + ':' + pass)));
    Lab.secret(word);
    Lab.secret(encodeURIComponent(word));
    cookie = 'Authorization=' + (/(escape|encodeURIComponent)\s*\(/.test(code.slice(Math.max(0, at - 250), at + 200)) ? encodeURIComponent('Basic ' + word) : 'Basic ' + word);
    // As its page does: the front page again with the cookie, which then is the menu instead of the sign-in.
    var after = get('/');
    if (after.code !== 200 || asks(after.body || '')) {
      var said = (/(?:httpAutErrorArray|httpAuthErrorArray|authErrorArray|loginError\w*)\s*=\s*[^;]{1,120}/i.exec(after.body || '') || [''])[0];
      // Its page takes one administrator at a time, and says so in this variable; the sign-in of a phone that lost the
      // Wi-Fi stays open in the router, and the phone then comes back with another address.
      var flags = (String(after.body || '').match(/\b(?:forbidAdminLogin|isLocked|authTimes|lockTime\w*)\s*=\s*["']?-?\w+/g) || []).join(' ');
      Lab.log('TPCGI refused ' + after.code + ' ' + said + ' | ' + flags + ' | ' + script(after.body || '').slice(0, 1500));
      if (/forbidAdminLogin\s*=\s*["']?(?:1|true)/.test(flags)) return 'الراوتر يقبل مديراً واحداً فقط، وما زال دخول سابق مفتوحاً فيه (غالباً من هاتفك قبل انقطاع الواي فاي). كلمة المرور ليست السبب. انتظر بضع دقائق، أو أطفئ الراوتر وشغّله، ثم أعد المحاولة.';
      return 'لم يقبل الراوتر الدخول. إذا عملت كلمة المرور هذه قبل قليل، فالأغلب أن دخولاً سابقاً ما زال مفتوحاً في الراوتر: انتظر بضع دقائق، أو أطفئه وشغّله. وإلا فتأكد من اسم المستخدم (غالباً admin) وكلمة المرور، ولا تكرر المحاولة كثيراً حتى لا يقفل الدخول.';
    }
    names = self.get('/js/oid_str.js');
    Lab.log('TPCGI signed in, names ' + names.length);
    front = after.body || '';
    TPCGI_OPEN = self;
    return '';
  };
  // The order of its own "Logout", read from the menu of its pages; empty when it is not there, and nothing is sent then.
  self.way = function () {
    if (way !== null) return way;
    var frames = (front.match(/src\s*=\s*\\?["'][^"'\\]+\.htm/gi) || []).map(function (x) { return '/' + x.replace(/^src\s*=\s*\\?["']/i, '').replace(/^(\.{0,2}\/)+/, ''); });
    way = '';
    frames.concat(['/frame/menu.htm', '/frame/top.htm', '/js/lib.js']).filter(function (x, i, a) { return a.indexOf(x) === i; }).slice(0, 6).concat(['']).forEach(function (x) {
      if (way) return;
      var text = '';
      try { text = x ? self.get(x) : front; } catch (e) { }
      var at = text.search(/cgi\/logout/);
      if (at >= 0 && /ACT_CGI\s*,\s*["']\/cgi\/logout["']/.test(text)) way = '/cgi/logout';
      if (at >= 0) Lab.log('TPCGI logout in ' + x + ': ' + text.slice(Math.max(0, at - 200), at + 200).replace(/\s+/g, ' '));
    });
    if (!way) Lab.log('TPCGI logout not found in ' + frames.join(' '));
    return way;
  };
  // Signs out, so that its next sign-in is taken from any address. What it answers does not matter.
  self.logout = function () {
    if (TPCGI_OPEN === self) TPCGI_OPEN = null;
    try { if (self.way()) Lab.log('TPCGI logout answer ' + self.send([[8, self.way(), []]])); } catch (e) { Lab.log('TPCGI logout ' + String(e.message).slice(0, 80)); }
  };
  // The router is going, or has signed out with the order itself: nothing more to send.
  self.gone = function () { if (TPCGI_OPEN === self) TPCGI_OPEN = null; };
  self.names = function () { return names; };
  // Its pages write a variable such as ACT_OP_REBOOT; what is sent is that variable's text in the router's own files.
  function id(object) { var known = new RegExp('\\b' + object + '\\s*[=:]\\s*["\']([\\w\\/]+)').exec(names); return known ? known[1] : ''; }
  self.id = function (object) {
    if (!id(object)) names += ' ' + self.get('/js/lib.js');
    return id(object);
  };
  // The MAC address of the phone itself, as the router's own pages ask for it.
  self.me = function () {
    var a = Lab.http('POST', base + '/cgi?8', { 'Referer': base + '/', 'Origin': base, 'Cookie': cookie, 'Content-Type': 'text/plain' }, '[/cgi/info#' + NONE + '#' + NONE + ']0,0\r\n');
    return ((/clientMac\s*=\s*["']([0-9A-Fa-f:-]{17})/.exec(a.body || '') || [])[1] || '').toUpperCase().replace(/-/g, ':');
  };
  // Changes, as its pages send them: [act, object, ['name=value', …], its place] each. 0 is the router's "done"; sent once.
  self.send = function (orders) {
    var a = Lab.http('POST', base + '/cgi?' + orders.map(function (x) { return x[0]; }).join('&'), { 'Referer': base + '/', 'Origin': base, 'Cookie': cookie, 'Content-Type': 'text/plain' },
      orders.map(function (x, i) { return '[' + (id(x[1]) || x[1]) + '#' + (x[3] || NONE) + '#' + NONE + ']' + i + ',' + x[2].length + '\r\n' + x[2].map(function (f) { return f + '\r\n'; }).join(''); }).join(''));
    var m = /\[error\](-?\d+)/.exec(a.body || '');
    return a.code === 200 && m ? Number(m[1]) : a.code + ' ' + String(a.body || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  };
  // act: 1 get, 5 list, 6 list below a parent. Reads only; a name the router does not know gives null.
  self.ask = function (act, object, fields, parent, at) {
    var a = Lab.http('POST', base + '/cgi?' + act, { 'Referer': base + '/', 'Origin': base, 'Cookie': cookie, 'Content-Type': 'text/plain' },
      '[' + (id(object) || object) + '#' + (at || NONE) + '#' + (parent || NONE) + ']0,' + fields.length + '\r\n' + fields.join('\r\n') + '\r\n');
    var rows = [], error = null, one = null;
    String(a.body || '').split(/\r?\n/).forEach(function (l) {
      var m = /^\[([^\]]*)\](-?\d*)/.exec(l), n = l.indexOf('=');
      if (m && m[1] === 'error') error = Number(m[2]);
      else if (m) rows.push(one = { stack: m[1] });
      else if (one && n > 0) one[l.slice(0, n)] = l.slice(n + 1);
    });
    rows.forEach(function (x) { Object.keys(x).forEach(function (k) { if (/key|pass|pwd/i.test(k) && x[k].length >= 4) Lab.secret(x[k]); }); });
    Lab.sleep(100);
    if (a.code !== 200 || error !== 0) { Lab.log('TPCGI ' + object + ' -> ' + a.code + ' error ' + error); return null; }
    return rows;
  };
  return self;
}

// The Tenda "Web Master" pages (seen on an AC19): the sign-in takes a user name and a password. How the password is
// written is read from the router's own login.js, and it is sent once: a wrong form made its web server stop answering.
function TendaMaster(env) {
  var base = 'http://' + env.host, self = {};
  // A reading that was lost for a moment is asked again; an order never is.
  function get(path) {
    function once() { return Lab.http('GET', base + path, { 'Referer': base + '/main.html', 'X-Requested-With': 'XMLHttpRequest' }); }
    try { return once(); } catch (e) { Lab.sleep(3000); return once(); }
  }
  function post(path, body) { return Lab.http('POST', base + path, { 'Referer': base + '/login.html', 'Origin': base, 'X-Requested-With': 'XMLHttpRequest', 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' }, body); }
  self.file = function (path) { var a = get(path); return a.code === 200 && !/<h2>Access Error|js\/login\.js/.test(a.body || '') ? a.body || '' : ''; };
  // One reading of its pages; anything that is not an answer in JSON gives null.
  self.json = function (name) {
    var a = get('/goform/' + name + (name.indexOf('?') < 0 ? '?' : '') + Math.random());
    Lab.sleep(150);
    try { var o = a.code === 200 ? JSON.parse(a.body) : null; learn(o); return o; } catch (e) { return null; }
  };
  function learn(o) { if (o && typeof o === 'object') Object.keys(o).forEach(function (k) { if (o[k] && typeof o[k] === 'object') learn(o[k]); else if (/pwd|pass|key|psk/i.test(k) && String(o[k]).length >= 4 && !/^(true|false)$/.test(String(o[k]))) Lab.secret(String(o[k])); }); }
  // A form of its pages, answered with errCode; null when the answer is something else.
  self.send = function (name, body) {
    var a = post('/goform/' + name, body), n = null;
    try { n = Number(JSON.parse(a.body).errCode); } catch (e) { }
    Lab.log('AC19 ' + name + ' answer ' + a.code + ' errCode ' + n);
    return { code: a.code, err: n };
  };
  self.show = function (o) { return JSON.stringify(o, function (k, v) { return v && typeof v !== 'object' && /pwd|pass|key|psk|user|account/i.test(k) ? '***' : v; }); };
  function state() { try { return JSON.parse(post('/goform/getLoginInfo', 'random=' + Math.random()).body); } catch (e) { return {}; } }
  function inside() { return /<\w/.test(self.file('/main.html')); }
  // Empty when signed in, or the reason in words.
  self.login = function () {
    if (inside()) { Lab.log('AC19 already signed in'); return ''; }
    var page = get('/login.html').body || '', src = (/src\s*=\s*["']\.?\/?(js\/login\.js[^"']*)/.exec(page) || [])[1];
    if (!src) return 'لم تظهر صفحة الدخول المعروفة لهذا الراوتر، فلم أرسل كلمة المرور.';
    var code = get('/' + src).body || '', part = /getSubmitData\s*=\s*function[\s\S]{0,500}/.exec(code), way = part && /password\s*:\s*([\w$.]+)\s*\(/.exec(part[0]);
    var name = way ? way[1] : '', to = (/PageService\(\s*["']([^"']+)["']/.exec(code) || [])[1] || '/login/Auth', word = '';
    Lab.log('AC19 sign-in: the word is made by ' + name + ', sent to ' + to);
    if (/md5/i.test(name)) word = Lab.md5(env.password);
    else if (/getPassword$/.test(name)) word = env.password;
    else if (/base64|b64/i.test(name)) word = btoa(unescape(encodeURIComponent(env.password)));
    if (!word || !/username\s*:/.test(part[0])) {
      Lab.log('AC19 login script: ' + code.replace(/\s+/g, ' ').slice(0, 3800));
      return 'لم أعرف كيف تكتب صفحة الراوتر كلمة المرور، فلم أرسلها. أرسل تقرير هذه المحاولة.';
    }
    var before = state();
    if (String(before.isLocked) === '1') return 'الراوتر أقفل الدخول مؤقتاً بعد محاولات كثيرة. انتظر ثم جرّب.';
    if (before.leftTimes !== undefined && Number(before.leftTimes) <= 2) return 'بقيت للراوتر ' + before.leftTimes + ' محاولات قبل أن يقفل الدخول، فلم أرسل شيئاً. ادخل من صفحة الراوتر أولاً.';
    var box = (page.match(/<input\b[^>]*>/gi) || []).filter(function (x) { return /\bid\s*=\s*["']username["']/i.test(x); })[0] || '';
    var user = (/\bvalue\s*=\s*["']([^"']+)["']/i.exec(box) || [])[1] || env.user || 'admin';
    Lab.secret(word);
    var a = null, lost = '';
    try { a = post(to.charAt(0) === '/' ? to : '/' + to, 'username=' + encodeURIComponent(user) + '&password=' + encodeURIComponent(word)); } catch (e) { lost = String(e.message).slice(0, 100); }
    Lab.log('AC19 sign-in answer ' + (a ? a.code + ' ' + ((a.headers || {}).location || '') + ' ' + String(a.body || '').slice(0, 80) : lost));
    if (lost) return 'قطع الراوتر الاتصال عند الدخول (' + lost + '). لا تكرر المحاولة. إذا لم تفتح صفحته، فأطفئه وشغّله، ثم أرسل التقرير.';
    if (inside()) return '';
    var after = state();
    if (Number(after.leftTimes) < Number(before.leftTimes)) return 'كلمة المرور غير صحيحة. بقيت ' + after.leftTimes + ' محاولات.';
    return 'لم يقبل الراوتر الدخول. لا تكرر المحاولة، وأرسل التقرير.';
  };
  return self;
}

// The way back that the lab showed before it asked (newer builds send it in ssid and key) must be the one of this very
// router. When it is not, the right one is put where the lab looks, and the reason comes back in words.
function otherWayBack(env, before) {
  if (!(Number(env.build) >= 13) || !env.ssid || (env.ssid === before.ssid && env.key === before.key)) return '';
  Lab.keep('wifi-old', JSON.stringify(before));
  return 'الاسم والرمز اللذان ظهرا في النافذة يخصان راوتراً آخر. اضغط «إرجاع القديم» مرة أخرى ليظهر المحفوظ لهذا الراوتر.';
}

// 8:00 and Arabic digits are what people type.
function hourOf(t) {
  t = String(t || '').trim().replace(/[\u0660-\u0669]/g, function (c) { return c.charCodeAt(0) - 0x660; }).replace(/[\u06F0-\u06F9]/g, function (c) { return c.charCodeAt(0) - 0x6F0; });
  return /^\d:/.test(t) ? '0' + t : t;
}

// The report hides whatever follows words like "password=", which is just the part of a script that is needed.
function readable(code) { return code.replace(/\s+/g, ' ').replace(/passw/gi, 'pass_w').replace(/pwd/gi, 'p_wd').replace(/psk/gi, 'p_sk').replace(/token/gi, 'tok_en').replace(/cookie/gi, 'cook_ie').replace(/secret/gi, 'sec_ret').replace(/authorization/gi, 'author_ization'); }

// The AC8: its sign-in page looks like the AC6's, but it refuses the AC6's ways. How the password is written is read
// from the router's own scripts and sent once: md5(encode(password) + random), where goform/getstok gives the random part
// and encode is base64. When that is not what its scripts say, nothing is sent and they go to the report.
function TendaAc8(env) {
  var base = 'http://' + env.host, self = { home: '' }, root = '';
  // It says of some answers that they are compressed when they are not; those are asked for again without compression.
  function get(path) {
    var h = { 'Referer': base + '/index.html', 'X-Requested-With': 'XMLHttpRequest' };
    function once() {
      try { return Lab.http('GET', base + root + path, h); } catch (e) {
        if (!/ID1ID2|gzip/i.test(String(e.message))) throw e;
        h['Accept-Encoding'] = 'identity';
        return Lab.http('GET', base + root + path, h);
      }
    }
    try { return once(); } catch (e) { Lab.sleep(3000); return once(); }
  }
  function login(body) { return /js\/login\.js|\|\s*LOGIN|<h2>Access Error/i.test(body); }
  self.file = function (path) { var a = get(path), b = a.code === 200 ? a.body || '' : ''; return !b || login(b) || (/\.js$/.test(path) && /^\s*</.test(b)) ? '' : b; };
  function learn(o) { if (o && typeof o === 'object') Object.keys(o).forEach(function (k) { if (o[k] && typeof o[k] === 'object') learn(o[k]); else if (/pwd|pass|key|psk/i.test(k) && String(o[k]).length >= 4 && !/^(true|false)$/.test(String(o[k]))) Lab.secret(String(o[k])); }); }
  self.json = function (name) {
    var a = get('/goform/' + name + (name.indexOf('?') < 0 ? '?' : '&') + 'random=' + Math.random());
    Lab.sleep(150);
    try { var o = a.code === 200 ? JSON.parse(a.body) : null; learn(o); return o; } catch (e) { return null; }
  };
  self.show = function (o) { return JSON.stringify(o, function (k, v) { return v && typeof v !== 'object' && /pwd|pass|key|psk|user|account/i.test(k) ? '***' : v; }); };
  self.plain = readable;
  function inside() {
    self.home = '';
    ['main', 'index'].forEach(function (x) { if (!self.home && /<\w/.test(self.file('/' + x + '.html'))) self.home = x; });
    return !!self.home;
  }
  function tell(title, text) { text = self.plain(text); for (var i = 0; i < Math.min(text.length, 14000); i += 3500) Lab.log(title + ' ' + text.slice(i, i + 3500)); }
  // Empty when signed in, or the reason in words.
  self.login = function () {
    if (inside()) { Lab.log('AC8 already signed in, home ' + self.home); return ''; }
    var page = get('/login.html').body || '', src = (/src\s*=\s*["']\.?\/?(js\/login\.js[^"']*)/.exec(page) || [])[1];
    if (!src) return 'لم تظهر صفحة الدخول المعروفة لهذا الراوتر، فلم أرسل كلمة المرور.';
    var code = get('/' + src).body || '';
    var action = (/<form\b[^>]*\baction\s*=\s*["']([^"']+)["']/i.exec(page) || [])[1] || '';
    function script(more) { tell('AC8 LOGIN PAGE', (page.match(/<body[\s\S]*/i) || [''])[0].slice(0, 2500)); tell('AC8 LOGIN SCRIPT', code); if (more) tell('AC8 LOGIN ENCODE', more); }
    if (!/^\/?login\/Auth$/.test(action) || !/goform\/getstok/.test(code) || !/hex_md5\(\s*encode\(\s*\$\([^)]*\)\.val\(\)\s*\)\s*\+\s*\w+\.random\s*\)/.test(code) || !/new\s+Encode\b/.test(code)) {
      script();
      return 'لم أعرف كيف تكتب صفحة الراوتر كلمة المرور، فلم أرسلها. أرسل تقرير هذه المحاولة، ففيه الطريقة كاملة.';
    }
    // What "encode" does is in one of the libraries of its sign-in page.
    var part = '', chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', whole = '';
    (page.match(/src\s*=\s*["']\.?\/?js\/libs\/[^"']+/gi) || []).concat(page.match(/src\s*=\s*["']\.?\/?lang\/[^"']+/gi) || []).map(function (x) { return x.replace(/^src\s*=\s*["']\.?\/?/i, ''); }).sort(function (x) { return /common/.test(x) ? -1 : 0; }).forEach(function (x) {
      if (part || /respond|shiv|md5|\/j\.js/.test(x)) return;
      var lib = get('/' + x).body || '', at = lib.search(/function\s+Encode\b|\bEncode\s*=\s*function/);
      Lab.sleep(150);
      if (at >= 0) { whole = lib;
        // Its body alone, up to the brace that closes it.
        var end = lib.indexOf('{', at), deep = 0;
        for (; end >= 0 && end < lib.length; end++) { if (lib.charAt(end) === '{') deep++; else if (lib.charAt(end) === '}' && --deep === 0) break; }
        part = lib.slice(at, Math.min(end + 1, at + 6000)); Lab.log('AC8 encode is in ' + x.replace(/\?.*/, '')); }
    });
    var plain64 = !!part && !/md5|sha\d|aes/i.test(part) && (part.indexOf(chars) >= 0 || (/base64|b64/i.test(part) && whole.indexOf(chars) >= 0));
    var hash = !!part && !/base64|b64|sha\d|aes/i.test(part) && /return\s+hex_md5\(\s*\w+\s*\)/.test(part);
    if (!plain64 && !hash) {
      script(part || 'not found');
      return 'لم تتضح طريقة ترميز كلمة المرور في ملفات الراوتر، فلم أرسلها. أرسل تقرير هذه المحاولة، ففيه الطريقة كاملة.';
    }
    var stok = null;
    try { stok = JSON.parse(get('/goform/getstok').body); } catch (e) { }
    if (!stok || stok.random === undefined || stok.random === null || stok.random === '') { script(part); return 'لم يعطِ الراوتر الرقم العشوائي للدخول، فلم أرسل كلمة المرور. جرّب بعد دقيقة، ثم أرسل التقرير.'; }
    var first = hash ? Lab.md5(env.password) : btoa(unescape(encodeURIComponent(env.password))), word = Lab.md5(first + String(stok.random)), a = null, lost = '';
    Lab.secret(first);
    Lab.secret(word);
    try {
      a = Lab.http('POST', base + '/login/Auth', { 'Referer': base + '/login.html', 'Origin': base, 'Content-Type': 'application/x-www-form-urlencoded' }, 'password=' + encodeURIComponent(word));
    } catch (e) { lost = String(e.message).slice(0, 100); }
    var where = a ? String((a.headers || {}).location || '') : '';
    // The session can be a part of the address of every page.
    var session = /^(?:https?:\/\/[^\/]+)?(\/[^?]*stok=[^\/?]+)\//.exec(where);
    if (session) { root = session[1]; Lab.secret(root); Lab.secret(root.replace(/^.*stok=/, '')); }
    Lab.log('AC8 sign-in answer ' + (a ? a.code + ' ' + where + ' ' + String(a.body || '').replace(/\s+/g, ' ').slice(0, 80) : lost));
    if (lost && !/ID1ID2|gzip/i.test(lost)) { script(part); return 'قطع الراوتر الاتصال عند الدخول (' + lost + '). لا تكرر المحاولة. إذا لم تفتح صفحته، فأطفئه وشغّله، ثم أرسل التقرير.'; }
    var number = (/login\.html\?(\w+)/.exec(where) || [])[1];
    if (!number && inside()) { Lab.log('AC8 signed in, home ' + self.home); return ''; }
    // The meaning of the number is in its login.js.
    if (number === '10') script(part);
    if (number === '10') return 'الراوتر أقفل الدخول بعد 5 محاولات خاطئة. انتظر 4 دقائق دون أي محاولة، ثم اضغط «فحص سريع» مرة واحدة. إذا تكرر ذلك، فأرسل التقرير.';
    if (/^1[1-4]$/.test(number || '')) { script(part); return 'لم يقبل الراوتر كلمة المرور. بقيت ' + (Number(number) - 10) + ' محاولات قبل أن يقفل الدخول 3 دقائق. جرّبها من صفحة الراوتر، فإن فتحت هناك فأرسل التقرير.'; }
    if (number === '2' || number === '3') return 'يوجد 4 أشخاص داخلون إلى صفحة الراوتر الآن، وهذا حدّه الأعلى. انتظر خمس دقائق ثم جرّب.';
    script(part);
    return 'لم يقبل الراوتر الدخول' + (number ? ' (رد الراوتر ' + number + ')' : '') + '. لا تكرر المحاولة، وأرسل التقرير، ففيه الطريقة كاملة.';
  };
  // The scripts of its home page and then of the pages its menu names, a few and slowly.
  self.scripts = function (wanted, most) {
    var all = {}, wait = [], known = {};
    function add(x) { x = x.replace(/[?#].*$/, '').replace(/^\.?\//, ''); if (known[x] || /libs\/|lang\/|b28n|reasy|jquery|respond|shiv|login|echarts/i.test(x)) return; known[x] = 1; wait.push(x); }
    function inner(html) { (html.match(/src\s*=\s*["'][^"'?]+\.js/gi) || []).forEach(function (x) { x = x.replace(/^src\s*=\s*["']/i, ''); if (!/^\w+:|^\/\//.test(x)) add(x); }); }
    inner(self.file('/' + self.home + '.html'));
    add('js/' + self.home + '.js');
    wanted.forEach(function (x) { add('js/' + x + '.js'); });
    for (var n = 0; wait.length && n < most; n++) { var p = wait.shift(), c = self.file('/' + p); Lab.sleep(150); if (c) all[p] = c; }
    return all;
  };
  return self;
}

// The older Tenda pages (seen on one of 2017): /goform with a cookie, not the encrypted sign-in of the RX2 family.
// null means a newer one. Nothing here writes to the router apart from the sign-in itself.
function OldTenda(env) {
  var base = 'http://' + env.host, self = {}, all = null;
  // A redirect is followed by hand: the page behind it says whether the router still knows us.
  function get(path) {
    for (var i = 0; i < 4; i++) {
      var a = Lab.http('GET', base + path, { 'Referer': base + '/index.html' });
      if (!(a.code >= 300 && a.code < 400)) return { code: a.code, body: a.body || '', path: path };
      var to = String((a.headers || {}).location || '').replace(/^https?:\/\/[^\/]+/i, '');
      if (!to || to === path) return { code: a.code, body: '', path: path };
      path = to.charAt(0) === '/' ? to : '/' + to;
    }
    return { code: 0, body: '', path: path };
  }
  function login(page) { return /login\.(js|css)|\|\s*LOGIN/i.test(page.body) || /login\.html/.test(page.path); }
  // Only when its page is plainly the older one: a newer router locks its sign-in after a few wrong tries.
  var first = get('/login.html').body;
  if (/chunk-crypto-js/.test(first) || !/reasy-?ui/i.test(first)) return null;
  function json(path) {
    var a = get(path + (path.indexOf('?') < 0 ? '?' : '&') + 'random=' + Math.random());
    try { return a.code === 200 ? JSON.parse(a.body) : null; } catch (e) { return null; }
  }
  self.read = function (names) { return json('/goform/getStatus?modules=' + names) || {}; };
  // The ways of the main app, the one that worked on the real router first.
  self.enter = function () {
    // Newer builds of the lab bring their own open sign-in along; this router refuses a second one.
    if (self.read('internetStatus').internetStatus) { Lab.log('OLD TENDA already signed in'); return true; }
    // The AC19's kind wants a user name too; a password alone made its web server stop answering.
    // The AC8 has the AC6's pages and orders behind another sign-in.
    if (/ac8\b/i.test(env.device || '')) { var why = TendaAc8(env).login(); if (why) self.refused = why; return !why; }
    if (/Tenda Web Master/i.test(first)) { Lab.log('OLD TENDA: this page wants a user name, nothing sent'); return false; }
    var ways = [btoa(unescape(encodeURIComponent(env.password))), Lab.md5(env.password), env.password];
    for (var i = 0; i < ways.length; i++) {
      Lab.secret(ways[i]);
      var a = Lab.http('POST', base + '/login/Auth', { 'Referer': base + '/login.html', 'Origin': base, 'Content-Type': 'application/x-www-form-urlencoded' }, 'password=' + encodeURIComponent(ways[i]));
      if (/login/i.test(String((a.headers || {}).location || ''))) continue;
      if (self.read('internetStatus').internetStatus) { Lab.log('OLD TENDA signed in, way ' + (i + 1)); return true; }
    }
    // Its page says what the number after login.html means.
    var js = (/src\s*=\s*["']\.?\/?(js\/login\.js[^"']*)/.exec(first) || [])[1], code = js || env.build < 10 ? get('/' + (js || 'js/login.js')).body : '', at = code.search(/split\(["']\?["']\)|location\.search|\.href\.(?:split|indexOf)/);
    if (at >= 0) Lab.log('OLD TENDA login page: ' + code.slice(Math.max(0, at - 200), at + 900).replace(/\s+/g, ' '));
    return false;
  };
  self.refused = env.build < 10 ? 'لم يقبل الراوتر دخولاً ثانياً مع دخول المختبر. ثبّت نسخة المختبر الجديدة.' : 'لم يقبل الراوتر الدخول. اضغط «دخول» أولاً ثم جرّب.';
  // The router's own pages and scripts, found from its index page on; libraries and languages are left out.
  // One script, or nothing when the router sends its index page instead.
  self.file = function (path) {
    var a = get(path);
    return a.code === 200 && a.path === path && !/^\s*<(!doctype|html)/i.test(a.body) ? a.body : '';
  };
  self.pages = function (only) {
    if (all) return all;
    all = {};
    // The scripts of the AC6 (V02.03.01.110), where all its orders are. Asking for every page made it stop answering.
    (only || ['index', 'system', 'advanced', 'net-control', 'network', 'status', 'wireless', 'parental-controls', 'power-save', 'ipv6']).forEach(function (x) {
      var one = self.file('/js/' + x + '.js');
      if (one) all['/js/' + x + '.js'] = one;
      Lab.sleep(150);
    });
    if (Object.keys(all).length >= Math.min(3, (only || [1, 2, 3]).length)) { Lab.log('OLD TENDA files ' + Object.keys(all).join(' ')); return all; }
    // Another of the older models: its pages are searched, slowly and not many.
    all = {};
    var wait = ['/index.html', '/main.html'], known = {}, n = 0;
    // index.js loads "./<menu id>.html" with "./js/<menu id>.js": the ids of the menu are its pages.
    var menu = ['status', 'internet', 'wireless', 'net_control', 'parental_control', 'advance', 'advanced', 'system', 'system_config', 'sys_manage', 'administration'];
    wait.forEach(function (x) { known[x] = 1; });
    function add(path) {
      path = path.replace(/[?#].*$/, '').replace(/\/\.\//g, '/').replace(/[^\/]+\/\.\.\//g, '');
      if (known[path] || /login|respond|html5shiv|\/j\.js|jquery|b28n|\/lang\/|reasy-ui|echarts|highcharts/i.test(path)) return;
      known[path] = 1;
      wait.push(path);
    }
    menu.forEach(function (x) { add('/' + x + '.html'); });
    while (wait.length && n < 45) {
      var path = wait.shift(), page = get(path), dir = path.replace(/[^\/]*$/, '');
      n++;
      Lab.sleep(150);
      // A page that is not there leads back to the index page.
      if (page.code !== 200 || !page.body || login(page) || (page.path !== path && all['/index.html'])) continue;
      if (/\.js$/.test(path) && /^\s*<(!doctype|html)/i.test(page.body)) continue;
      all[path] = page.body;
      if (/\.html$/.test(path)) {
        add('/js' + path.replace(/\.html$/, '.js'));
        (page.body.match(/<(?:li|a|span|div|p|dl|dd)\b[^>]*>/gi) || []).forEach(function (x) {
          var id = (/\bid\s*=\s*["']([a-z][\w-]{2,30})["']/i.exec(x) || [])[1];
          if (id && (path === '/index.html' || /class\s*=\s*["'][^"']*(?:item|menu|nav|func|entry|adv)/i.test(x))) add('/' + id + '.html');
        });
      }
      (page.body.match(/src\s*=\s*["'][^"']+\.js/gi) || []).forEach(function (x) { x = x.replace(/^src\s*=\s*["']/i, ''); if (!/^\w+:|^\/\//.test(x)) add(x.charAt(0) === '/' ? x : dir + x); });
      (page.body.match(/["'][\w.\/-]+\.html\b/g) || []).forEach(function (x) { x = x.slice(1).replace(/^\.\//, ''); add(x.charAt(0) === '/' ? x : '/' + x); });
      // A menu can name its pages without their ending; each has a script of the same name.
      (page.body.match(/data-(?:target|page|src|url|menu)\s*=\s*["'][\w-]+["']/gi) || []).forEach(function (x) { var w = x.replace(/^[^"']*["']|["']$/g, ''); add('/' + w + '.html'); add('/js/' + w + '.js'); });
      if (n % 10 === 0) Lab.progress('يقرأ صفحات تيندا (' + n + ')');
    }
    Lab.log('OLD TENDA files ' + Object.keys(all).join(' '));
    return all;
  };
  self.json = json;
  self.post = function (path, body) {
    var a = Lab.http('POST', base + path, { 'Referer': base + '/index.html', 'Origin': base, 'X-Requested-With': 'XMLHttpRequest', 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' }, body);
    var j = null;
    try { j = JSON.parse(a.body); } catch (e) { }
    return { code: a.code, answer: j, text: String(a.body || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) };
  };
  // What the router says of itself. Names, accounts and keys are not shown.
  self.about = function () {
    var out = {}, info = self.read('systemInfo,sysTime,deviceStatistics'), more = json('/goform/getproductInfo?modules=productInfo') || {};
    (function walk(o, name) {
      Object.keys(o || {}).forEach(function (k) {
        if (o[k] && typeof o[k] === 'object') return walk(o[k], k);
        out[k] = /pass|pwd|key|user|account|serial|\bsn\b|mac|ssid/i.test(k) ? '***' : String(o[k]).slice(0, 60);
      });
    })({ a: info, b: more }, '');
    var config = get('/js/libs/macro_config.js').body;
    if (/^\s*</.test(config)) config = '';
    Lab.log('OLD TENDA about ' + JSON.stringify(out) + ' | config ' + config.replace(/\s+/g, ' ').slice(0, 1500));
    var keys = Object.keys(out), m = null;
    keys.forEach(function (k) { if (!m && /model|product(name|id)?$|dev(ice)?name/i.test(k) && /[a-z]/i.test(out[k]) && /\d/.test(out[k])) m = out[k]; });
    if (!m) { var c = /\w*(?:MODEL|PRODUCT)\w*\s*[:=]\s*["']([\w .-]{2,24})["']/i.exec(config); if (c && /[a-z]/i.test(c[1]) && /\d/.test(c[1])) m = c[1].trim(); }
    self.model = m ? m.replace(/^tenda\s*/i, '') : '';
    self.version = keys.filter(function (k) { return /soft|firmware/i.test(k) && /ver/i.test(k); }).map(function (k) { return out[k]; })[0] || '';
    return out;
  };
  return self;
}

// Looks for TR-069 (the router reports to a server of the provider by itself). Reading only: what the router's own
// pages say of it, where its setting is kept, and whether a server is set. Server names are shown without their
// path, and user names and passwords never.
function tr069(env) {
  // A Deco serves its pages over https only, and answers http with a redirect. Builds up to 278ef31 do not take
  // its own certificate here, so it is also asked through its signed-in session below.
  var base = (/deco/i.test(env.device) ? 'https://' : 'http://') + env.host, word = /tr-?069|cwmp/i, own = /^(archer|tp-link archer)|c80|c6\b/i;
  var state = {}, notes = [], seen = false, opened = 0, unread = [], dropped = false, old = null;
  function get(path) {
    var why;
    try {
      var a = Lab.http('GET', base + path, { 'Referer': base + '/' });
      if (Number(a.code) === 200) { opened++; return a.body || ''; }
      why = a.code;
    } catch (e) { why = e.message; }
    // A page that is not there is an answer; anything else means that it was not read.
    if (why !== 404) unread.push(why);
    return '';
  }
  // The places in a page's code that speak of it, short enough for one report.
  function around(name, code, most) {
    var re = /tr-?069|cwmp/ig, m, end = 0, n = 0;
    while (n < (most || 6) && (m = re.exec(code))) {
      if (m.index < end) continue;
      end = m.index + 500; n++;
      Lab.log('TR069 in ' + name + ': ' + code.slice(Math.max(0, m.index - 150), end).replace(/\s+/g, ' '));
    }
    return n;
  }
  function keep(name, value) {
    var v = String(value === undefined || value === null ? '' : value);
    if (/pass|pwd|secret|key/i.test(name)) { if (v) Lab.secret(v); v = v ? '(مخفي)' : '(فارغ)'; }
    else if (/user|name|serial/i.test(name)) v = v ? '(مكتوب)' : '(فارغ)';
    else if (/^[a-z]+:\/\//i.test(v)) v = v.replace(/^([a-z]+:\/\/)(?:[^@\/]*@)?([^\/?#]+).*$/i, '$1$2');
    else v = v.slice(0, 60);
    state[name] = v;
  }
  function flat(o, before) {
    Object.keys(o || {}).forEach(function (k) {
      if (o[k] && typeof o[k] === 'object') flat(o[k], before + k + '.'); else keep(before + k, o[k]);
    });
  }

  if (/deco/i.test(env.device)) {
    Lab.progress('يقرأ صفحة TR-069 في الديكو');
    var forms = {};
    ['models', 'controllers', 'stores', 'views', 'script', 'main'].forEach(function (part) {
      var path = '/webpages/modules/advanced/system/cwmp/' + part + '.js', code = get(path);
      if (!code || /<html/i.test(code)) return;
      seen = true;
      Lab.log('TR069 FILE ' + path + ' ' + code.length + ': ' + code.replace(/\s+/g, ' ').slice(0, 5000));
      (code.match(/admin\/[\w\/]+\?form=\w+/g) || []).forEach(function (x) { forms[x] = 1; });
    });
    // Where the router's own page keeps it, as read on a Deco M4R.
    forms[DECO_CWMP] = 1;
    Object.keys(forms).filter(function (x) { return word.test(x); }).slice(0, 6).forEach(function (path) {
      var a = {};
      // Some of its pages send this without encryption. When the phone loses the router, the same question is asked once more.
      function ask(plain) {
        for (var i = 0; i < 2; i++) {
          try { return Lab.decoRaw(path, { operation: 'read' }, plain) || {}; } catch (e) {
            var lost = /abort|reset|time(d )?-?out|unreachable|closed|refused|failed to connect|broken pipe|end of stream/i.test(String(e.message));
            if (!lost || i) { if (lost) dropped = true; notes.push(path + ': ' + e.message); return null; }
            Lab.sleep(3000);
          }
        }
      }
      a = ask(false) || {};
      if (!decoData(a) && !dropped) a = ask(true) || {};
      if (decoData(a)) { seen = true; notes.push('مكانه ' + path); flat(decoData(a), ''); } else notes.push(path + ': ' + JSON.stringify(a).slice(0, 120));
    });
  } else if (/tenda/i.test(env.device) && (old = OldTenda(env))) {
    Lab.progress('يقرأ صفحات تيندا');
    if (!old.enter()) return { ok: false, text: old.refused + ' لم أفحص TR-069، ولم يتغير شيء.' };
    var parts = old.pages(), found = {};
    opened = Object.keys(parts).length;
    if (!opened) return { ok: false, text: 'دخلت، لكن لم أستطع قراءة صفحات الراوتر. لا أعرف هل TR-069 موجود فيه. لم يتغير شيء.' };
    Object.keys(parts).forEach(function (path) {
      if (!word.test(parts[path])) return;
      // The word alone is not the page: a library or a hidden menu can carry it.
      if (around(path, parts[path], 4)) notes.push('ذُكر في ' + path);
      (parts[path].match(/goform\/get\w*(?:tr069|cwmp)\w*/ig) || []).forEach(function (x) { found[x] = 1; });
    });
    Object.keys(found).slice(0, 4).forEach(function (x) {
      var a = null;
      try { a = JSON.parse(Lab.http('GET', base + '/' + x + '?random=' + Math.random(), { 'Referer': base + '/index.html' }).body); } catch (e) { }
      if (a) { seen = true; notes.push('مكانه ' + x); flat(a, ''); }
    });
    if (!seen) notes.push('قرأت ' + opened + ' ملفاً من صفحاته.');
  } else if (/tenda/i.test(env.device)) {
    Lab.progress('يقرأ ملفات تيندا');
    // Newer ones give their pages only after the sign-in, whose first question can be answered with the sign-in page.
    var inside = false;
    for (var t = 0; t < 3 && !inside; t++) {
      if (t) Lab.sleep(1500);
      try { Lab.tenda('systemCfg'); inside = true; } catch (e) { Lab.log('TR069 TENDA sign-in ' + (t + 1) + ': ' + String(e.message).slice(0, 80)); }
    }
    var product = {};
    var flag = /CONFIG_CWMPD["']?\]?\s*[=:]\s*["']([yn])["']/.exec(get('/js/macro_config.js')) || [];
    if (flag[1]) notes.push('CONFIG_CWMPD ' + flag[1]);
    try { product = JSON.parse(get('/goform/getProductCfg?rand=' + Math.random())).productCfg || {}; } catch (e) { }
    if (product.supportTR069 !== undefined) { notes.push('supportTR069 ' + product.supportTR069); if (/^(1|true|y)$/i.test(String(product.supportTR069))) seen = true; }
    var files = {}, modules = {};
    ['/index.html', '/', '/pc/index.html', '/phone/index.html'].forEach(function (page, n) {
      // The first page names them all when it was given; the other places are for older ones.
      if (n && Object.keys(files).length > 5) return;
      var html = get(page), folder = page.replace(/[^\/]*$/, '');
      (html.match(/(?:src|href)=["']?[^"'> ]+\.js/g) || []).forEach(function (x) {
        var p = x.replace(/^\w+=["']?/, '');
        if (/^\w+:|^\/\//.test(p)) return;
        files[p.charAt(0) === '/' ? p : folder + p.replace(/^\.\//, '')] = 1;
      });
    });
    // Seen on an RX2 Pro: its first page goes only to the connection that signed in, and sends this one back to the
    // sign-in. Its scripts are given to all, and the main one names those of the other pages.
    var direct = false;
    if (!Object.keys(files).some(function (x) { return !/login|vendor|b28n|crypto|macro_config/i.test(x); })) {
      var script = function (path) { var code = get(path); return /^\s*</.test(code) ? '' : code; };
      var main = script('/js/app.js'), parts = {};
      (main.match(/\{[^{}]{20,20000}\}\s*\[/g) || []).forEach(function (x) {
        (x.match(/["']?[\w~-]+["']?:["'][\w~-]+["']/g) || []).forEach(function (y) { parts[y.replace(/^.*:["']|["']$/g, '')] = 1; });
      });
      (main.match(/\.e\(["'][\w~-]+["']\)/g) || []).forEach(function (x) { parts[x.replace(/^\.e\(["']|["']\)$/g, '')] = 1; });
      Lab.log('TR069 TENDA app.js ' + main.length + ' names ' + Object.keys(parts).join(' ').slice(0, 2000));
      var pages = Object.keys(parts).filter(function (x) { return !/^[0-9a-f]{6,}$/.test(x); });
      direct = pages.length > 5;
      // First the names that its first page gave, for when the main script does not tell them.
      ['app', 'chunk-common', 'system', 'advance', 'status', 'systemBackup', 'tr069', 'cwmp'].concat(pages).forEach(function (x) { files['/js/' + x + '.js'] = 1; });
    }
    var names = Object.keys(files), read = 0, told = false;
    // Files named after it come first; of the rest only those that are not libraries.
    names = names.filter(function (x) { return word.test(x); }).concat(names.filter(function (x) { return !word.test(x) && !/vendor|b28n|jquery|echarts|crypto|macro_config/i.test(x); })).slice(0, 40);
    names.forEach(function (path) {
      var code = get(path);
      if (/^\s*</.test(code)) return;
      if (code) read++;
      if (!word.test(code)) return;
      told = true;
      if (around(path, code, word.test(path) ? 10 : 4)) notes.push('ملف ' + path);
      (code.match(/\b\w*(?:tr069|cwmp)\w*(?:Cfg|Info|Status)\b/ig) || []).forEach(function (x) { modules[x] = 1; });
      // How its page asks for the setting and how it sends it.
      (code.match(/(?:modules:\s*["'][\w,]+|\$postModule\(\{\w+)/g) || []).forEach(function (x) { var w = x.replace(/^.*["'{]/, ''); if (word.test(path) || word.test(w)) w.split(',').forEach(function (y) { modules[y] = 1; }); });
    });
    Lab.log('TR069 TENDA files ' + names.join(' ') + ' | read ' + read + ' | modules ' + Object.keys(modules).join(' '));
    // Said only when its main script was read and nothing in the others speaks of it.
    var nowhere = direct && read > 5 && !told ? read : 0;
    Object.keys(modules).filter(function (x) { return !/^(CONFIG|set|get)/.test(x); }).slice(0, 5).forEach(function (m) {
      try { var a = Lab.tenda(m)[m]; if (a) { seen = true; flat(a, ''); } } catch (e) { notes.push(m + ': ' + e.message); }
    });
  } else if (own.test(env.device)) {
    Lab.progress('يقرأ صفحات الراوتر');
    var ids = {};
    ['/js/su/frame2.js', '/js/su/frame1.js', '/js/app/url.js'].forEach(function (path) {
      var code = get(path), re = /\b(\w*(?:TR069|CWMP)\w*)_DATA_ID=(\d+)/ig, m;
      while ((m = re.exec(code))) ids[m[1]] = m[2];
      around(path, code, 5);
    });
    Lab.log('TR069 ARCHER blocks ' + JSON.stringify(ids));
    // Block 100 holds the owner's own key and is never read.
    Object.keys(ids).filter(function (n) { return ids[n] !== '100'; }).slice(0, 4).forEach(function (n) {
      var text = Lab.c80(ids[n] + '|1,0,0');
      if (!/^0+\s/.test(text)) { notes.push(n + ' error ' + text.slice(0, 5)); return; }
      seen = true;
      notes.push('مكانه ' + n + ' ' + ids[n]);
      text.split(/\r?\n/).slice(1).forEach(function (l) { var i = l.indexOf(' '); if (i > 0 && l.slice(0, i) !== 'id') keep(l.slice(0, i), l.slice(i + 1).trim()); });
    });
  }
  var lines = Object.keys(state).slice(0, 30).map(function (k) { return k + ': ' + state[k]; });
  Lab.log('TR069 state ' + lines.join(' | ') + ' || ' + notes.join(' | '));
  if (!seen && dropped) return { ok: false, text: 'انقطع الاتصال بالراوتر أثناء الفحص، فلا أعرف هل TR-069 موجود فيه. لم يتغير شيء. تأكد أن الهاتف على واي فاي الراوتر وجرّب مرة أخرى.\n' + notes.join('\n') };
  if (!seen && !opened && unread.length) return { ok: false, text: 'لم أستطع قراءة صفحات الراوتر، فلا أعرف هل TR-069 موجود فيه. لم يتغير شيء. (' + unread.filter(function (x, i, l) { return l.indexOf(x) === i; }).join('، ').slice(0, 160) + ')' + (notes.length ? '\n' + notes.join('\n') : '') };
  if (!seen && nowhere) return { ok: true, value: 'قرأت ' + nowhere + ' ملفاً من صفحات هذا الراوتر، ولا يوجد فيها مكان لإعداد TR-069.' + (flag && flag[1] === 'y' ? ' يذكر الراوتر أنه يدعمه، لكن صفحته لا تعرضه.' : '') + ' لم يتغير شيء.\n' + notes.join('\n') };
  if (!seen && flag && flag[1] === 'y') return { ok: true, value: 'الراوتر يذكر أنه يدعم TR-069، لكن لم أجد مكان إعداده في صفحاته. لم يتغير شيء. أرسل تقريره.\n' + notes.join('\n') };
  if (!seen) return { ok: true, value: 'لم أجد TR-069 مفتوحاً في هذا الراوتر. لم يتغير شيء.' + (notes.length ? '\n' + notes.join('\n') : '') };
  var server = Object.keys(state).filter(function (k) { return /url|server|acs/i.test(k) && /^[a-z]+:\/\//i.test(state[k]); })[0];
  return {
    ok: true,
    value: 'TR-069 موجود في هذا الراوتر. ' + (!lines.length ? 'لم أقرأ إعداده بعد.' : server ? 'عليه سيرفر مسجّل: ' + state[server] + '، فلن يُستبدل بدون سؤالك.' : 'لا يوجد عليه سيرفر، فهو جاهز للإضافة.') +
      '\nلم يتغير شيء.' + (lines.length ? '\n' + lines.join('\n') : '') + (notes.length ? '\n' + notes.join('\n') : '')
  };
}

// Where each maker keeps the setting: f names its fields, read() gives them, writes are the ways to save them, tried in
// turn until the router shows the new values, and code() writes
// a text as the router stores it.
function archerAcs(env) {
  var base = 'http://' + env.host, page = Lab.http('GET', base + '/js/su/frame2.js', { 'Referer': base + '/' }).body || '';
  var m = /\bCWMP_CONFIG_DATA_ID=(\d+)/.exec(page), block = m ? m[1] + '|1,0,0' : '';
  if (!block) return null;
  return {
    f: { on: 'enable', url: 'acsURL', user: 'acsUsername', pass: 'acsPassword', inform: 'periodicInformEnable', every: 'periodicInformInterval' },
    read: function () {
      var o = {};
      Lab.c80(block).split(/\r?\n/).forEach(function (l) { var n = l.indexOf(' '); if (n > 0) o[l.slice(0, n)] = l.slice(n + 1).trim(); else if (l) o[l] = ''; });
      return o.id === block ? o : null;
    },
    writes: [function (v) { return Lab.c80(['id ' + block].concat(Object.keys(v).map(function (k) { return k + ' ' + v[k]; })).join('\r\n'), 'code=1&asyn=0').trim().slice(0, 5); }],
    // The router keeps spaces and percent signs percent-encoded.
    code: function (t) { return t.replace(/%/g, '%25').replace(/ /g, '%20'); }
  };
}
function decoAcs() {
  var last = {};
  function send(body) {
    var a = Lab.decoRaw(DECO_CWMP, body, false) || {};
    return a.success === true || Number(a.error_code) === 0 ? 'ok' : String(a.errorcode || a.msg || a.error_code || 'رد غير مفهوم').slice(0, 60);
  }
  // What is not sent is erased, so all the fields go back, not only the changed ones.
  function all(v) { var o = {}; [last, v].forEach(function (x) { Object.keys(x).forEach(function (k) { o[k] = x[k]; }); }); return o; }
  return {
    f: { on: 'cwmp_enable', url: 'ACS_URL', user: 'ACS_Username', pass: 'ACS_Password', inform: 'inform_enable', every: 'inform_interval' },
    read: function () {
      var a = Lab.decoRaw(DECO_CWMP, { operation: 'read' }, false), d = decoData(a);
      if (!d) { this.why = JSON.stringify(a).slice(0, 160); return null; }
      last = d;
      return d;
    },
    whole: true,
    // Always inside params: a Deco M4R answers "done" to fields beside the operation and erases its whole setting.
    writes: [function (v) { return send({ operation: 'write', params: all(v) }); }],
    code: function (t) { return t; }
  };
}

// Seen on an RX2 Pro 16.03.30.27: its page tr069.js reads tr069Cfg and sends the whole of it back.
function tendaAcs() {
  var last = {};
  return {
    f: { on: 'tr069En', url: 'acsAddr', user: 'acsUser', pass: 'acsPwd', inform: 'noticeEn', every: 'noticeInterval' },
    read: function () {
      // The first question after another sign-in can be answered with the sign-in page.
      for (var i = 0, o = null; i < 3; i++) {
        if (i) Lab.sleep(1500);
        try { o = Lab.tenda('tr069Cfg').tr069Cfg; break; } catch (e) { this.why = String(e.message).slice(0, 120); }
      }
      if (!o || typeof o !== 'object') return null;
      last = o;
      return o;
    },
    whole: true,
    writes: [function (v) {
      var o = {};
      [last, v].forEach(function (x) { Object.keys(x).forEach(function (k) { o[k] = x[k]; }); });
      return Lab.tendaSet('tr069Cfg', o) === true ? 'ok' : 'رفض الراوتر';
    }],
    code: function (t) { return t; }
  };
}

// Makes the router report to the server in env.server, in one press; a server that is there already is replaced,
// after its setting was kept on the phone. env.want 'off' takes it back. What counts is what the router says
// afterwards. Linked and taken back on a Deco M4R and an Archer C6; only read on an Archer C80 so far.
function serverLink(env) {
  function no(text) { return { ok: false, text: text }; }
  if (!env.server) return no('تحتاج هذه الخطوة تطبيق مختبر أحدث. لم يتغير شيء.');
  var off = env.want === 'off', to = env.server;
  if (!off && !/^https?:\/\/[^\s\/]+\S*$/i.test(to.url || '')) return no('لم تكتب رابط السيرفر بعد، وهذا ليس عطلاً. إذا كان عندك سيرفر TR-069، فاكتب رابطه مرة واحدة في «السيرفر» أسفل الصفحة. لم يتغير شيء.');
  var tenda = /tenda\s*rx2/i.test(env.device);
  if (/tenda/i.test(env.device) && !tenda) {
    var look = tr069(env);
    return no('الكتابة غير معروفة بعد لهذا الراوتر، فلم يتغير شيء. أرسل تقريره لأضيفها.\n' + (look.value || look.text));
  }
  Lab.progress(off ? 'يلغي الربط بالسيرفر' : 'يربط الراوتر بالسيرفر');
  if (tenda && !off && to.url.length > 128) return no('رابط السيرفر أطول من 128 حرفاً، ولا يقبله هذا الراوتر. لم يتغير شيء.');
  var acs = tenda ? tendaAcs() : /deco/i.test(env.device) ? decoAcs() : archerAcs(env), raw = acs && acs.read(), f = acs && acs.f;
  function str(v) { return v === undefined || v === null ? '' : String(v); }
  // The router's own way of writing yes and no, taken from what it answered.
  function flag(old, yes) {
    if (typeof old === 'boolean') return yes;
    if (typeof old === 'number') return yes ? 1 : 0;
    if (/^(on|off)$/.test(old)) return yes ? 'on' : 'off';
    return /^[01]$/.test(old) ? (yes ? '1' : '0') : null;
  }
  function isOn(v) { return v === true || v === 1 || v === 'on' || v === '1'; }
  function site(url) { return str(url).replace(/^([a-z]+:\/\/)(?:[^@\/]*@)?([^\/?#]+).*$/i, '$1$2'); }
  if (!raw || flag(raw[f.on], true) === null || raw[f.url] === undefined || flag(raw[f.inform], true) === null) {
    if (raw) Lab.log('SERVER fields ' + Object.keys(raw).join(' ') + ' | on ' + raw[f.on] + ' inform ' + raw[f.inform] + ' every ' + raw[f.every]);
    return no('لم أجد إعداد TR-069 كما أعرفه في هذا الراوتر، ولم يتغير شيء.' + (acs && acs.why ? ' رد الراوتر: ' + acs.why : ''));
  }
  var KEYS = ['on', 'url', 'user', 'pass', 'inform', 'every'].map(function (k) { return f[k]; });
  function learn(o) { Object.keys(o).forEach(function (k) { if ((k === f.pass || /password|pwd/i.test(k)) && typeof o[k] === 'string' && o[k]) Lab.secret(o[k]); }); }
  learn(raw);
  var next = {}, mine = acs.code(to.url), old = null;
  try { old = JSON.parse(Lab.kept('acs') || 'null'); } catch (e) { }
  if (off) {
    // Only what the lab wrote is taken back.
    if (!old || (raw[f.url] !== old.wrote && raw[f.url] !== mine)) return no('هذا الراوتر غير مربوط من هذا الهاتف، فلم يتغير شيء.' + (raw[f.url] ? ' السيرفر المسجّل: ' + site(raw[f.url]) : ''));
    KEYS.forEach(function (k) { next[k] = old.before[k] === undefined ? '' : old.before[k]; });
    // The interval was not shown before the link, so there is no old one to write.
    if (old.before[f.every] === undefined) delete next[f.every];
    // The fields the link itself does not use come back too.
    if (old.all) Object.keys(old.all).forEach(function (k) { if (KEYS.indexOf(k) < 0) next[k] = old.all[k]; });
  } else {
    next[f.on] = flag(raw[f.on], true); next[f.url] = mine; next[f.user] = acs.code(str(to.user)); next[f.pass] = acs.code(str(to.password));
    next[f.inform] = flag(raw[f.inform], true); next[f.every] = typeof raw[f.every] === 'number' ? 300 : '300';
    // A second press must not take the lab's own setting for the one before it.
    if (!old || raw[f.url] !== old.wrote) { old = { before: {} }; KEYS.forEach(function (k) { old.before[k] = raw[k]; }); if (acs.whole) old.all = raw; }
    old.wrote = mine;
    Lab.keep('acs', JSON.stringify(old));
  }
  // A router may leave its password out of the answer; that alone is not a refusal.
  function unseen(s) { return str(next[f.pass]) !== '' && (str(s[f.pass]) === '' || /^\*+$/.test(str(s[f.pass]))); }
  // A Deco M4R leaves the interval out while its periodic report is off.
  function noTime(s) { return next[f.every] !== undefined && s[f.every] === undefined; }
  function hidden(s) { return Object.keys(next).filter(function (k) { return KEYS.indexOf(k) < 0 && s[k] === undefined && str(next[k]) !== ''; }); }
  function wrong(s) { return Object.keys(next).filter(function (k) { return str(s[k]) !== str(next[k]) && !(k === f.pass && unseen(s)) && !(k === f.every && noTime(s)) && hidden(s).indexOf(k) < 0; }); }
  var now = raw, was = raw[f.url], already = !wrong(raw).length && !unseen(raw), said = [];
  for (var i = 0; !already && i < acs.writes.length && (i === 0 || wrong(now).length); i++) {
    var answer = '';
    try { answer = acs.writes[i](next); } catch (e) { answer = str(e.message).slice(0, 60); }
    said.push(answer);
    for (var t = 0; t < 3; t++) {
      Lab.sleep(2000);
      var seen = null;
      try { seen = acs.read(); } catch (e) { }
      if (seen) { now = seen; learn(now); if (!wrong(now).length) break; }
    }
    Lab.log('SERVER way ' + (i + 1) + ' wrote ' + (off ? 'old setting' : site(mine)) + ' -> ' + answer + ', now on ' + now[f.on] + ' url ' + site(now[f.url]) + ' every ' + now[f.every] + ' differs ' + wrong(now).join(' '));
  }
  var bad = wrong(now);
  if (off) {
    // Some routers take no empty address; switched off, it reaches no one.
    if (bad.length && !(!isOn(next[f.on]) && !isOn(now[f.on]))) return no('لم يقبل الراوتر إرجاع الإعداد القديم (' + said.join('، ') + '). المسجّل الآن: ' + (now[f.url] ? site(now[f.url]) : 'لا يوجد سيرفر'));
    Lab.keep('acs', null);
    return { ok: true, value: 'أُلغي الربط' + (bad.length ? '، وتوقف TR-069. بقي في الراوتر من الإعداد السابق: ' + bad.join('، ') : '، وعاد الإعداد القديم' + (now[f.url] ? ': ' + site(now[f.url]) : ': بلا سيرفر')) + (tenda && !bad.length && !isOn(now[f.on]) ? '، وTR-069 مطفأ كما كان' : '') + '. قرأت ذلك من الراوتر.' +
      (old.before[f.user] && (!old.before[f.pass] || /^\*+$/.test(str(old.before[f.pass]))) ? '\nلم يكن الراوتر يعرض باسورد السيرفر القديم، فلم يرجع.' : '') +
      (hidden(now).length ? '\nلا يعرض الراوتر هذه الخانات بعد إرجاعها، فلم أتأكد منها: ' + hidden(now).join('، ') : '') +
      (acs.whole && !old.all ? '\nتم الربط بكودات أقدم لم تحفظ باقي الخانات (STUN وMaxKeepPeriod)، فلم أرجعها.' : '') };
  }
  if (bad.length && tenda) {
    // What its own page checks and sends, for the report.
    try {
      var page = readable(Lab.http('GET', 'http://' + env.host + '/js/tr069.js', { 'Referer': 'http://' + env.host + '/' }).body || ''), at = page.search(/beforeSubmit:\s*function/);
      Lab.log('SERVER page ' + page.slice(Math.max(0, at - 1200), at + 1500));
    } catch (e) { }
  }
  if (bad.length) return no('لم يقبل الراوتر الإعداد كاملاً (' + said.join('، ') + '). المسجّل الآن: ' + (now[f.url] ? site(now[f.url]) : 'لا يوجد سيرفر') + '. الخانات المختلفة: ' + bad.join('، '));
  return { ok: true, value: 'تم الربط ✓ السيرفر: ' + site(now[f.url]) + (noTime(now) ? '. ' : '، ويرسل كل 5 دقائق. ') + 'قرأت ذلك من الراوتر' + (already ? '، وكان كذلك قبل المحاولة.' : ' بعد الحفظ.') +
    (unseen(now) ? '\nلا يعرض الراوتر الباسورد، فلم أتأكد منه.' : '') +
    (noTime(now) ? '\nلا يعرض الراوتر كل كم يرسل، فلم أتأكد أنها 5 دقائق.' : '') +
    (!already && was && was !== now[f.url] ? '\nمُسح السيرفر السابق: ' + site(was) + '، وهو محفوظ لـ«إلغاء الربط».' : '') };
}

// Huawei ONUs and ONTs, as the pages of one of them were read (codes 86): the lists are written into the pages as
// calls, new WanPPP("...", ...), whose fields are named by function WanPPP(domain, ...) in the same or another page.
// Nothing here runs the device's own scripts. Each page carries a token that one change may use.
function HuaweiOnu(env) {
  var self = { pages: {} };
  function plain(s) { return String(s).replace(/\\x([0-9a-f]{2})/gi, function (a, h) { return String.fromCharCode(parseInt(h, 16)); }).replace(/\\(["'\\\/])/g, '$1'); }
  self.page = function (path, fresh) {
    if (!fresh && self.pages[path] !== undefined) return self.pages[path];
    var r = Lab.onu(path), text = r.code === 200 ? r.body || '' : '';
    Lab.log('ONU ' + path + ' ' + r.code + ' ' + text.length);
    return self.pages[path] = text;
  };
  self.names = function (text, cls) {
    var m = new RegExp('function\\s+' + cls + '\\s*\\(([^)]*)\\)').exec(text);
    return m ? m[1].split(',').map(function (x) { return x.trim(); }) : [];
  };
  self.calls = function (text) {
    var out = [], re = /new\s+(\w+)\s*\(((?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|[^()"'])*)\)/g, m;
    while ((m = re.exec(text))) {
      var args = (m[2].match(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g) || []).map(function (a) { return plain(a.slice(1, -1)); });
      if (args.length) out.push({ cls: m[1], args: args });
    }
    return out;
  };
  self.token = function (text) {
    var tag = (text.match(/<input\b[^>]*>/gi) || []).filter(function (x) { return /\bid\s*=\s*["']?(?:hw)?onttoken\b/i.test(x); })[0] || '';
    var m = /\bvalue\s*=\s*["']([^"']{8,})["']/i.exec(tag);
    if (m) Lab.secret(m[1]);
    return m ? m[1] : '';
  };
  // The name under which the page itself sends each of its fields: <li id="URL" ... BindField="x.URL" ...>
  self.binds = function (text) {
    var out = {};
    (text.match(/<li\b[^>]*>/gi) || []).forEach(function (li) {
      var id = /\bid\s*=\s*["']?([\w.]+)/i.exec(li), to = /\bBindField\s*=\s*["']([^"']+)["']/i.exec(li);
      if (id && to && !/^Empty$/i.test(to[1]) && !out[id[1]]) out[id[1]] = to[1];
    });
    return out;
  };
  // The page and every script of the device's own that it loads, as one text.
  self.whole = function (path) {
    var text = self.page(path), out = [text], seen = {};
    (text.match(/<script\b[^>]*\bsrc\s*=\s*["'][^"']+["']/gi) || []).slice(0, 40).forEach(function (tag) {
      var src = /\bsrc\s*=\s*["']([^"']+)["']/i.exec(tag)[1].replace(/[?#].*$/, '');
      if (/^(?:https?:)?\/\//i.test(src) || /jquery|\/md5|\/util\.js$|safelogin|RndSecurity|ssmpdes|bbspdes/i.test(src)) return;
      var parts = src[0] === '/' ? [] : path.split('/').slice(1, -1);
      src.split('/').forEach(function (x) { if (x === '..') parts.pop(); else if (x && x !== '.') parts.push(x); });
      var full = '/' + parts.join('/');
      if (seen[full]) return;
      seen[full] = 1;
      try { out.push(self.page(full)); } catch (e) { }
    });
    return out.join('\n');
  };
  self.send = function (path, fields, token) {
    var body = Object.keys(fields).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(fields[k]); }).concat('x.X_HW_Token=' + encodeURIComponent(token)).join('&');
    var code;
    try { code = Lab.onu(path, body).code; } catch (e) { code = String(e.message).slice(0, 60); }
    Lab.log('ONU sent ' + path + ' fields ' + Object.keys(fields).join(' ') + ' -> ' + code);
    return code;
  };
  // The internet lines. own: with the address; raw: the whole page, for the ports bound to a line.
  self.lines = function (fresh) {
    var list = self.page('/html/bbsp/common/wan_list.asp', fresh), info = self.page('/html/bbsp/common/wan_list_info.asp');
    var out = self.calls(list).filter(function (c) { return /^Wan(PPP|IP)$/.test(c.cls) && /^InternetGatewayDevice\.WANDevice\./.test(c.args[0]); }).map(function (c) {
      var names = self.names(info, c.cls); if (!names.length) names = self.names(list, c.cls);
      var o = { cls: c.cls, domain: c.args[0], fields: {} };
      names.forEach(function (n, i) { if (n && c.args[i] !== undefined) o.fields[n] = c.args[i]; });
      var f = o.fields;
      o.type = (f.ExServiceList || f.ServiceList || '').toUpperCase();
      o.up = c.args.indexOf('Connected') >= 0 && c.args.indexOf('Disconnected') < 0;
      o.routed = c.args.indexOf('IP_Routed') >= 0;
      o.ip = c.args.filter(function (a) { return /^\d{1,3}(\.\d{1,3}){3}$/.test(a); })[0] || '';
      if (f.Username) Lab.secret(f.Username);
      if (f.Password) Lab.secret(f.Password);
      return o;
    });
    Lab.log('ONU lines ' + out.map(function (w) { return w.cls + ' ' + w.domain.replace(/^.*WANConnectionDevice\./, '') + ' ' + w.type + ' vlan ' + w.fields.VlanId + (w.up ? ' up' : ' down') + (w.routed ? ' routed' : ''); }).join(' ; '));
    out.only = /var\s+Tr069WanOnlyRead\s*=\s*["']?1/.test(list);
    out.ports = self.calls(list).filter(function (c) { return c.args.some(function (a) { return /\b(?:LAN|SSID)\d/i.test(a); }); }).map(function (c) { return c.args.join('|'); }).sort().join('\n');
    return out;
  };
  // The one line that carries the subscription.
  self.main = function (lines) {
    var found = lines.filter(function (w) { return w.cls === 'WanPPP' && w.routed && /INTERNET/.test(w.type); });
    return found.length === 1 ? found[0] : null;
  };
  // The other lines that carry the server's service: usually the company's own, which the lab never changes.
  self.company = function (lines, line) { return lines.filter(function (w) { return w !== line && /TR069/.test(w.type); }); };
  self.tell = function (w) { return w.type + (w.fields.VlanId ? '، VLAN ' + w.fields.VlanId : '') + '، ' + (w.up ? 'متصل' : 'غير متصل'); };
  self.id = function (line) { return Lab.md5(line.fields.Username + '|' + line.domain).slice(0, 12); };
  return self;
}
function onuNo(text) { return { ok: false, text: text }; }
function onuOld(env) { return env.build >= 15 ? null : onuNo('تحتاج هذه الخطوة المختبر 15. لم يتغير شيء.'); }

// The service type of the internet line, and nothing else of it: the page would send the whole line with the
// subscription's password, which it shows only encrypted, so the one field is sent alone. want: read, change, restore,
// and convert: the same change when another line, the company's, already carries TR069. That line is never written to.
// Huawei's page allows TR069 on one line only ("OnlyOneTr069Wan"); whether the device does too is not known yet.
function onuService(env) {
  var old = onuOld(env); if (old) return old;
  var want = env.want || 'change', KEY = 'backup:نوع الخدمة', onu = HuaweiOnu(env), lines = onu.lines(), line = onu.main(lines);
  if (!lines.length) return onuNo('لم أجد خطوط الإنترنت في صفحات هذا الجهاز، ولم يتغير شيء.');
  if (!line) return onuNo('لم أجد خط اشتراك واحداً داخل هذا الجهاز (وجدت ' + lines.length + ')، فلم أغيّر شيئاً.');
  var f = line.fields, WATCH = ['Username', 'VlanId', 'MultiVlanID', 'Pri8021', 'PriPolicy', 'DefaultPri', 'NATEnable', 'X_HW_NatType', 'DialMode', 'ConnectionControl', 'IPv4Enable', 'IPv6Enable', 'MaxMRUSize', 'X_HW_LowerLayers'];
  var company = onu.company(lines, line), rest = lines.filter(function (w) { return w !== line; });
  if (want === 'read') return { ok: true, value: 'نوع الخدمة ' + line.type + '، والخط ' + (line.up ? 'متصل' : 'غير متصل') + company.map(function (w) { return '\nخط الشركة: ' + onu.tell(w); }).join('') };
  // Without these it could not be told afterwards that the rest of the line stayed as it was.
  var missing = ['Username', 'VlanId', 'ServiceList'].filter(function (k) { return !f[k] || /^\*+$/.test(f[k]); });
  if (missing.length) return onuNo('لم أستطع قراءة كل إعدادات الخط (' + missing.join('، ') + ')، فلم أغيّر شيئاً.');
  if (!/^InternetGatewayDevice\.WANDevice\.\d+\.WANConnectionDevice\.\d+\.WANPPPConnection\.\d+$/.test(line.domain)) return onuNo('مسار الخط غير معروف، فلم أغيّر شيئاً.');
  var saved = {}, id = onu.id(line), to;
  try { saved = JSON.parse(Lab.kept(KEY) || '{}'); } catch (e) { }
  if (want === 'restore') {
    if (!saved[id]) return onuNo('النوع القديم المحفوظ ليس لهذا الخط، فلم أغيّر شيئاً.');
    to = saved[id];
  } else {
    if (/TR069/.test(line.type)) return { ok: true, value: 'نوع الخدمة ' + line.type + '، وكان كذلك قبل المحاولة. السيرفر يستطيع العمل عليه.' };
    to = { INTERNET: 'TR069_INTERNET', VOIP_INTERNET: 'TR069_VOIP_INTERNET' }[line.type];
    if (!to) return onuNo('نوع الخدمة الآن ' + line.type + '، ولا أعرف ما يقابله مع السيرفر. لم يتغير شيء.');
    if (lines.only) return onuNo('هذا الجهاز يقفل الخط بعد إضافة TR069 إليه، فلا أستطيع إرجاعه. لم يتغير شيء.');
    if (!line.up) return onuNo('خط الإنترنت غير متصل الآن. شغّل الإنترنت أولاً، حتى أتأكد بعد التغيير أنه عاد. لم يتغير شيء.');
    if (company.length && want !== 'convert') {
      var both = 'خط المشترك: ' + onu.tell(line) + company.map(function (w) { return '\nخط الشركة: ' + onu.tell(w); }).join('');
      var ask = onuNo('لم يتغير شيء بعد. في الجهاز خط آخر للسيرفر:\n' + both + '\nاضغط «تحويل» لتغيير خط المشترك وحده.');
      ask.offer = { title: 'تحويل خط المشترك', text: both + '\n\nيصير خط المشترك ' + to + '، ويبقى خط الشركة كما هو.\n• قد ينقطع الإنترنت لحظات.\n• صفحة هواوي لا تسمح بالاثنين معاً، فقد يرفض الجهاز، وعندها لا يتغير شيء.\n• السيرفر المسجّل لا يتغير.', button: 'تحويل', want: 'convert' };
      return ask;
    }
  }
  function clear() { delete saved[id]; Lab.keep(KEY, Object.keys(saved).length ? JSON.stringify(saved) : null); }
  if (to === line.type) { clear(); return { ok: true, value: 'نوع الخدمة ' + to + ' كما كان، فلم يلزم تغيير.' }; }
  var page = onu.page('/html/bbsp/wan/wan.asp', true), bind = onu.binds(page).ServiceList;
  // Some pages only draw the box from the line ("d.ServiceList") and write the name that is sent in a script.
  // It is taken from there as it stands, and only when the scripts know a single one.
  var whole = '';
  if (!/^y\.\w+$/.test(bind || '')) {
    whole = onu.whole('/html/bbsp/wan/wan.asp');
    var found = {};
    (whole.match(/["']y\.(?:X_HW_)?ServiceList["']/gi) || []).forEach(function (x) { found[x.slice(1, -1)] = 1; });
    found = Object.keys(found);
    Lab.log('ONU service names ' + found.join(' '));
    bind = found.length === 1 ? found[0] : '';
    // Or in two parts, as in the HG8120C: stSpecParaArray(nodePrefix+'X_HW_SERVICELIST',ServiceList, 1). The first part is
    // "GROUP_a_y." for a new line and "y." for one that is there, which the page sends to complex.cgi?y=<the line>.
    if (!found.length) {
      var half = /\w+\s*\+\s*["'](X_HW_SERVICELIST)["']\s*,/.exec(whole);
      if (half && /complex\.cgi\?y=["']\s*\+\s*Wan\.domain/i.test(whole)) bind = 'y.' + half[1];
      Lab.log('ONU service name in two parts: ' + (bind || 'no') + ' | ' + (whole.match(/\bnodePrefix\s*=[^;\n]{0,80}/g) || []).join(' || ').slice(0, 400));
    }
  }
  if (!/^y\.\w+$/.test(bind || '')) {
    Lab.log('ONU wan scripts ' + Object.keys(onu.pages).map(function (p) { return p + ' ' + onu.pages[p].length; }).join(' ; ').slice(0, 2500));
    Lab.log('ONU wan orders ' + (whole.match(/[\w\/]+\.cgi\?[^;\n]{0,160}/g) || []).join(' || ').slice(0, 2000));
    Lab.log('ONU wan service ' + (whole.match(/[^\n]{0,160}service_?list[^\n]{0,160}/gi) || []).filter(function (x) { return /addParameter|["'][a-z]\.|\.cgi|X_HW_/i.test(x); }).slice(0, 25).join(' || ').replace(/\s+/g, ' ').slice(0, 5000));
    return onuNo('لم أجد في صفحة الجهاز اسم خانة نوع الخدمة، فلم أرسل شيئاً. أرسل تقريره لأضيفه.');
  }
  if (want !== 'restore' && ((whole || page) + onu.page('/html/bbsp/common/wan_list_info.asp') + onu.page('/html/bbsp/common/wan_servicelist.js')).indexOf(to) < 0) return onuNo('هذا الجهاز لا يذكر النوع ' + to + ' في صفحاته، فلم أرسل شيئاً.');
  var token = onu.token(page);
  if (!token) return onuNo('لم أجد رمز الحفظ في صفحة الجهاز، فلم أرسل شيئاً.');
  // The first one kept is the original, and stays.
  if (want !== 'restore' && !saved[id]) { saved[id] = line.type; Lab.keep(KEY, JSON.stringify(saved)); }
  var back = { title: 'إرجاع نوع الخدمة', text: 'النوع القديم: ' + (saved[id] || '') + '\nيُرسل وحده، وقد ينقطع الإنترنت لحظات.', button: 'إرجاع', want: 'restore' };
  Lab.progress('يغيّر نوع الخدمة إلى ' + to);
  // What became different in the lines that were not written to.
  function moved(list) {
    return rest.filter(function (w) {
      var x = list.filter(function (y) { return y.domain === w.domain; })[0];
      return !x || x.type !== w.type || x.fields.VlanId !== w.fields.VlanId || (w.up && !x.up);
    });
  }
  var fields = {}; fields[bind] = to;
  var code = onu.send('/html/bbsp/wan/complex.cgi?y=' + line.domain + '&RequestFile=html/bbsp/wan/confirmwancfginfo.html', fields, token), now = null, all = null;
  for (var i = 0; i < 18; i++) {
    Lab.sleep(5000);
    try { all = onu.lines(true); now = all.filter(function (w) { return w.domain === line.domain; })[0] || null; } catch (e) { Lab.log('ONU read again: ' + e.message); now = null; }
    if (now && now.type === to && now.up && !moved(all).length) break;
    // Still the old type after some readings: it was not taken.
    if (now && now.type === line.type && i >= 3) break;
    Lab.progress(now && now.type === to ? 'تغيّر النوع، ينتظر رجوع الإنترنت' : 'ينتظر رد الجهاز');
  }
  function bad(text) { var r = onuNo(text); if (want !== 'restore') r.offer = back; return r; }
  if (!now) return bad('أُرسل التغيير (' + code + ')، ولم أستطع قراءة الخط بعده. تأكد من صفحة الجهاز، أو اضغط «إرجاع».');
  if (now.type === line.type) { if (want !== 'restore') clear(); return onuNo('لم يقبل الجهاز تغيير النوع وحده (' + code + '). بقي ' + now.type + '، ولم أرسل شيئاً آخر.' + (company.length ? ' السبب المرجح أن الجهاز لا يقبل السيرفر على خطين معاً. خط الشركة كما هو.' : '')); }
  var changed = WATCH.filter(function (k) { return f[k] !== undefined && now.fields[k] !== f[k]; });
  if (f.Password && !now.fields.Password) changed.push('Password');
  if (lines.ports !== all.ports) changed.push('ربط المنافذ');
  var hit = moved(all);
  if (hit.length) return bad('صار خط المشترك ' + now.type + '، لكن تأثر خط آخر: ' + hit.map(onu.tell).join(' ؛ ') + ' (هذا وضعه قبل التغيير). اضغط «إرجاع»، ثم اقرأ الخطين من جديد.');
  if (now.type !== to) return bad('صار نوع الخدمة ' + now.type + ' بدل ' + to + '.');
  if (changed.length) return bad('تغيّر النوع، لكن تغيّر معه: ' + changed.join('، ') + '. اضغط «إرجاع»، وتأكد من صفحة WAN.');
  if (!now.up) return bad('تغيّر النوع إلى ' + to + '، لكن الإنترنت لم يعد خلال دقيقة ونصف. انتظر قليلاً أو اضغط «إرجاع».');
  if (want === 'restore') clear();
  return { ok: true, value: 'نوع الخدمة الآن ' + to + (want === 'restore' ? ' كما كان' : '') + '. الإنترنت متصل، ولم يتغير اليوزر ولا VLAN' + (company.length ? ' ولا خط الشركة' : '') + (lines.ports ? ' ولا ربط المنافذ' : '') + '. قرأت ذلك من الجهاز بعد الحفظ.' + (lines.ports ? '' : '\nلم أجد ربط المنافذ في الصفحات، فلم أتأكد منه.') };
}

// The TR-069 server of an ONU. It works only on a line whose service type has TR069 in it. want: '' or 'replace', 'off', 'read'.
function onuServer(env) {
  var old = onuOld(env); if (old) return old;
  var KEY = 'backup:الربط بالسيرفر', PATH = '/html/ssmp/tr069/tr069.asp', onu = HuaweiOnu(env), want = env.want || '', to = env.server || {};
  // With these the server asks the device to report at once. An empty one is filled by the lab; the company's stays.
  var ASK = 'acs-request', NAME = 'ShmosaGroup', CRU = 'ConnectionRequestUsername', CRP = 'ConnectionRequestPassword', asked = null;
  try { asked = JSON.parse(Lab.kept(ASK) || 'null'); } catch (e) { }
  if (asked) Lab.secret(asked.password);
  // The example address leads nowhere; its password has to be one that the device's page would take.
  if (/^http:\/\/192\.0\.2\.1\b/.test(to.url || '')) to = { url: to.url, user: to.user, password: 'Test-1234' };
  function read(fresh) {
    var text = onu.page(PATH, fresh), c = onu.calls(text).filter(function (x) { return x.cls === 'stCWMP' && /ManagementServer$/.test(x.args[0]); })[0], names = onu.names(text, 'stCWMP'), o = {};
    if (!c) return null;
    names.forEach(function (n, i) { o[n] = c.args[i]; });
    names.forEach(function (n) { if (/^ConnectionRequestUser_?name$/i.test(n)) o[CRU] = o[n]; });
    return o.URL === undefined || o.EnableCWMP === undefined || o.PeriodicInformEnable === undefined || o.PeriodicInformInterval === undefined ? null : o;
  }
  function site(url) { return String(url || '').replace(/^([a-z]+:\/\/)(?:[^@\/]*@)?([^\/?#]+).*$/i, '$1$2'); }
  var now = read(true), typed = (env.inputs || {}).oldPassword || '';
  if (!now) return onuNo('لم أجد إعداد TR-069 كما أعرفه في هذا الجهاز، ولم يتغير شيء.');
  // The password as the page shows it, unless that is stars or its encrypted form.
  function open(s) { return s.Password && !/^\*+$/.test(s.Password) && !/^[0-9a-f]{32,}$/i.test(s.Password) && s.Password[0] !== '$' ? s.Password : ''; }
  var kept = null, next;
  try { kept = JSON.parse(Lab.kept(KEY) || 'null'); } catch (e) { }
  [typed, open(now), kept && kept.before.Password].forEach(function (x) { if (x) Lab.secret(x); });
  // Whose setting the lab put its own in the place of, or what is there now when it is not the lab's.
  var ours = !!kept && now.URL === kept.wrote, before = ours ? kept.before : now, pass = ours ? kept.before.Password || typed : open(now) || typed;
  // A password that the lab never wrote over is still in the device, so it needs no way back.
  var over = ours && kept.sent !== false, hidden = !!before.URL && !!before.Username && !pass && (over || !!to.password);
  if (want === 'read') return { server: { url: before.URL || '', user: before.Username || '', hidden: !!before.URL && !!before.Username && !(ours ? kept.before.Password || !over : open(now)), kept: ours, ask: asked && now[CRU] === NAME ? asked : null },  ok: true, value: now.URL ? 'السيرفر المسجّل: ' + site(now.URL) + '، كل ' + now.PeriodicInformInterval + ' ثانية' : 'لا يوجد سيرفر مسجّل' };
  if (want === 'off') {
    if (!ours) return onuNo('هذا الجهاز غير مربوط من هذا الهاتف، فلم يتغير شيء.' + (now.URL ? ' السيرفر المسجّل: ' + site(now.URL) : ''));
    next = {}; Object.keys(kept.before).forEach(function (k) { next[k] = kept.before[k]; });
    if (before.URL && pass && over) next.Password = pass;
  } else {
    if (!/^https?:\/\/[^\s\/]+\S*$/i.test(to.url || '')) return onuNo('لم تكتب رابط السيرفر بعد، وهذا ليس عطلاً. اكتبه مرة واحدة في «السيرفر». لم يتغير شيء.');
    var line = onu.main(onu.lines());
    if (!line) return onuNo('لم أجد خط اشتراك واحداً داخل هذا الجهاز، فلم أغيّر شيئاً.');
    if (!/TR069/.test(line.type)) return onuNo('خط المشترك نوعه ' + line.type + ' ولا يعمل عليه السيرفر. ' + (env.build >= 16 ? 'اضغط «تحويل إلى TR069_INTERNET»' : 'غيّر «نوع الخدمة»') + ' أولاً. لم يتغير شيء.' +
      onu.company(onu.lines(), line).map(function (w) { return '\nخط الشركة: ' + onu.tell(w); }).join('') + '\nالسيرفر المسجّل الآن: ' + (now.URL ? site(now.URL) : 'لا يوجد'));
    // The rule that the device's own page has for passwords.
    var pw = to.password || '', kinds = [/\d/, /[A-Z]/, /[a-z]/, /[^0-9A-Za-z]/].filter(function (x) { return x.test(pw); }).length;
    var weak = pw && (pw.length < 6 || kinds < 2 || pw === to.user || pw === String(to.user || '').split('').reverse().join(''));
    var rule = 'باسورد السيرفر لا يحقق شرط صفحة الجهاز: 6 أحرف أو أكثر، من نوعين على الأقل، ولا يشبه اليوزر. قد يرفضه الجهاز.';
    var other = now.URL && now.URL !== to.url && !(kept && kept.wrote === now.URL);
    if (other && want !== 'replace') {
      var ask = onuNo('يوجد سيرفر آخر مسجّل في الجهاز: ' + site(now.URL) + '. لم يتغير شيء.');
      ask.offer = { title: 'تبديل السيرفر', text: 'المسجّل الآن: ' + site(now.URL) + '\nقد يكون للشركة، وفي الجهاز سيرفر واحد فقط، فتتوقف إدارتها للأونيو بعد التبديل.\nالجديد: ' + site(to.url) + '\n' + (hidden ? 'تنبيه: باسورد القديم مخفي ولم تكتبه. بعد التبديل يرجع الرابط واليوزر فقط، وقد لا يتصل الجهاز بالسيرفر القديم.' : 'يُحفظ القديم كاملاً، ويعود بضغطة واحدة.') + (weak ? '\n' + rule : ''), button: 'تبديل', want: 'replace' };
      return ask;
    }
    next = { EnableCWMP: '1', PeriodicInformEnable: '1', PeriodicInformInterval: '300', URL: to.url, Username: to.user || '' };
  }
  var page = onu.page(PATH), binds = onu.binds(page), fields = {}, missing = [];
  Object.keys(next).forEach(function (k) {
    if (String(now[k]) === String(next[k])) return;
    if (/^x\.\w+$/.test(binds[k] || '')) fields[binds[k]] = next[k]; else missing.push(k);
  });
  if (to.password) Lab.secret(to.password);
  if (want !== 'off' && to.password) { if (/^x\.\w+$/.test(binds.Password || '')) fields[binds.Password] = to.password; else missing.push('Password'); }
  if (missing.length) { Lab.log('ONU tr069 fields ' + JSON.stringify(binds)); return onuNo('لم أجد في صفحة الجهاز خانة: ' + missing.join('، ') + '. لم أرسل شيئاً. أرسل تقريره لأضيفها.'); }
  // What is found under the standard's own names only; without them the rest still goes.
  var at = {}, made = '';
  Object.keys(binds).forEach(function (k) { var m = /^x\.(ConnectionRequest(?:Username|Password))$/i.exec(binds[k]); if (m) at[/user/i.test(m[1]) ? CRU : CRP] = binds[k]; });
  if (want === 'off') {
    if (kept.request && now[CRU] === NAME && at[CRU]) fields[at[CRU]] = '';
  } else if (now[CRU] === '' && at[CRU] && at[CRP] && typeof crypto !== 'undefined' && crypto.getRandomValues) {
    var abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789', raw = crypto.getRandomValues(new Uint8Array(16));
    for (var c = 0; c < 16; c++) made += abc[raw[c] % abc.length];
    made += 'a7';
    Lab.secret(made);
    fields[at[CRU]] = NAME; fields[at[CRP]] = made;
  } else if (now[CRU] === undefined || !at[CRU] || !at[CRP]) Lab.log('ONU request fields ' + JSON.stringify(binds).slice(0, 1200));
  // The page itself sends the address every time.
  if (Object.keys(fields).length && binds.URL) fields[binds.URL] = next.URL;
  var token = onu.token(page);
  if (!token) return onuNo('لم أجد رمز الحفظ في صفحة الجهاز، فلم أرسل شيئاً.');
  if (want !== 'off') {
    // A second press must not take the lab's own setting for the one before it.
    if (!kept || (now.URL !== kept.wrote && now.URL !== to.url)) { kept = { before: {} }; ['EnableCWMP', 'PeriodicInformEnable', 'PeriodicInformInterval', 'URL', 'Username'].forEach(function (k) { if (now[k] !== undefined) kept.before[k] = now[k]; }); }
    if (kept.before.URL && !kept.before.Password && pass) kept.before.Password = pass;
    kept.sent = !!to.password || (ours && over);
    kept.wrote = to.url;
    if (made) { kept.request = true; asked = { user: NAME, password: made }; Lab.keep(ASK, JSON.stringify(asked)); }
    Lab.keep(KEY, JSON.stringify(kept));
  }
  var code = 'لم يلزم إرسال', wrong;
  function differs(s) { return Object.keys(next).filter(function (k) { return k !== 'Password' && s[k] !== undefined && String(s[k]) !== String(next[k]); }); }
  if (Object.keys(fields).length) {
    Lab.progress(want === 'off' ? 'يلغي الربط بالسيرفر' : 'يربط الجهاز بالسيرفر');
    code = onu.send('/html/ssmp/tr069/set.cgi?x=InternetGatewayDevice.ManagementServer&RequestFile=html/ssmp/tr069/tr069.asp', fields, token);
    for (var i = 0; i < 4; i++) {
      Lab.sleep(2000);
      try { now = read(true) || now; } catch (e) { Lab.log('ONU read again: ' + e.message); }
      if (!differs(now).length) break;
    }
  }
  wrong = differs(now);
  if (wrong.length) return onuNo('لم يقبل الجهاز الإعداد كاملاً (' + code + '). الخانات المختلفة: ' + wrong.join('، ') + '. المسجّل الآن: ' + (site(now.URL) || 'لا يوجد سيرفر'));
  if (want === 'off') { if (kept.request && now[CRU] !== NAME) Lab.keep(ASK, null); Lab.keep(KEY, null); return { ok: true, value: 'أُلغي الربط، وعاد الإعداد القديم' + (now.URL ? ': ' + site(now.URL) + (next.Password ? '، مع اليوزر والباسورد. لا يعرض الجهاز الباسورد، فالتأكد الأخير أن يظهر في السيرفر القديم.' : !over ? ' مع اليوزر. الباسورد لم يتغير في الجهاز أصلاً.' : before.Username ? ' مع اليوزر. الباسورد القديم غير معروف، فلم يرجع.' : '.') : ': بلا سيرفر.') + ' قرأت ذلك من الجهاز.' }; }
  return { ok: true, value: 'محفوظ، بانتظار السيرفر. الرابط ' + site(now.URL) + '، كل 5 دقائق. قرأت ذلك من الجهاز.' + (now[CRU] === NAME ? '\nاسم طلب الاتصال ' + NAME + '، وباسورده محفوظ مشفّراً في هذا الهاتف.' : now[CRU] ? '\nاسم طلب الاتصال كان مكتوباً من قبل، فلم ألمسه.' : '\nلم أملأ اسم طلب الاتصال. الاتصال كل 5 دقائق يعمل بدونه.') + (to.password ? '\nلا يعرض الجهاز الباسورد، فلم أتأكد منه.' : '\nلم تكتب باسورداً، فبقي الموجود في الجهاز كما هو.') + (weak ? '\n' + rule : '') + '\nلا يُعد الربط ناجحاً حتى يظهر الجهاز في السيرفر.' };
}

// Opens the ONU's own page from the internet side with one rule (HTTP, every address), and removes that rule only.
function onuRemote(env, want) {
  var old = onuOld(env); if (old) return old;
  var KEY = 'onu-remote', BASE = 'InternetGatewayDevice.X_HW_Security.AclServices.WanAccess', PATH = '/html/bbsp/wanacl/wanacl.asp', onu = HuaweiOnu(env);
  var line = onu.main(onu.lines());
  if (!line) return onuNo('لم أجد خط اشتراك واحداً داخل هذا الجهاز، ولم يتغير شيء.');
  // The list of rules, or only its class, can be in any of the scripts that the page loads.
  var page = onu.page(PATH, true), more = [], cls = null, names = [], tried = [];
  function full(src) {
    if (/^(?:https?:)?\/\//i.test(src)) return '';
    var parts = src[0] === '/' ? [] : ['html', 'bbsp', 'wanacl'];
    src.replace(/[?#].*$/, '').split('/').forEach(function (x) { if (x === '..') parts.pop(); else if (x && x !== '.') parts.push(x); });
    return '/' + parts.join('/');
  }
  (page.match(/<script\b[^>]*\bsrc\s*=\s*["'][^"']+["']/gi) || []).map(function (x) { return full(/src\s*=\s*["']([^"']+)["']/i.exec(x)[1]); }).forEach(function (p) {
    if (!/^\/html\/.*\.(?:asp|js|cus)$/i.test(p) || /\/wan_list(?:_info)?\.asp$/i.test(p) || tried.length >= 15) return;
    tried.push(p);
    if (/WanAccessItemClass|AclServices\.WanAccess/.test(onu.page(p))) more.push(p);
  });
  function all(fresh) { return onu.page(PATH, fresh) + '\n' + more.map(function (p) { return onu.page(p, fresh); }).join('\n'); }
  var text = all(false), re = /function\s+(\w+)\s*\(([^)]*)\)/g, m;
  while ((m = re.exec(text))) if (/WanName/i.test(m[2]) && /Protocol/i.test(m[2])) { names = m[2].split(',').map(function (x) { return x.trim(); }); cls = m[1]; break; }
  // The page itself makes one as (place, on, protocol, line, from), when the class is written without such names.
  if (!cls && (m = /function\s+WanAccessItemClass\s*\(([^)]*)\)/.exec(text)) && m[1].split(',').length === 5) { cls = 'WanAccessItemClass'; names = ['domain', 'Enable', 'Protocol', 'WanName', 'SrcIPPrefix']; }
  if (!cls) { Lab.log('ONU acl scripts ' + tried.join(' ') + ' | with rules ' + more.join(' ')); Lab.log('ONU acl data ' + readable((/function\s+GetWanAclData[\s\S]{0,900}/.exec(text) || [''])[0]) + ' | uses ' + (text.match(/.{0,120}new\s+WanAcc[^;]{0,200}/g) || []).slice(0, 4).join(' || ')); Lab.log('ONU acl classes ' + (text.match(/function\s+\w+\s*\([^)]*\)/g) || []).join(' ; ').slice(0, 1500)); return onuNo('لم أجد قائمة الإدارة عن بعد كما أعرفها في هذا الجهاز، ولم يتغير شيء. أرسل تقريره.'); }
  function rules(t) {
    return onu.calls(t).filter(function (c) { return c.args[0].indexOf(BASE + '.') === 0; }).map(function (c) {
      var o = { domain: c.args[0] };
      names.forEach(function (n, i) { o[/WanName/i.test(n) ? 'wan' : /Protocol/i.test(n) ? 'protocol' : /SrcIP/i.test(n) ? 'from' : /Enable/i.test(n) ? 'on' : n] = c.args[i]; });
      return o;
    });
  }
  // How the page names a line in a rule is taken from the function with which it finds the line again.
  var body = (/function\s+GetSelectedWan\s*\([^)]*\)\s*\{([\s\S]{0,900}?)\n?\}\s*(?:function|var|<)/.exec(text + onu.page('/html/bbsp/common/wan_list.asp') + '<') || [])[1] || '', d = line.domain.split('.');
  var name = /domainTowanname/.test(body) ? 'wan' + d[2] + '.' + d[4] + '.ppp' + d[6] : /\.domain\b/.test(body) ? line.domain : '';
  function onLine(r) { return r.on === '1' && (!name || r.wan === name); }
  function web(list) { return list.filter(function (r) { return onLine(r) && /HTTP/i.test(r.protocol || ''); }); }
  // Ways in that are open besides the page itself, which is all that «فتح» opens.
  function besides(list) { var o = list.filter(function (r) { return onLine(r) && !/HTTP/i.test(r.protocol || ''); }); return o.length ? '\nتنبيه: مفتوح أيضاً على خط المشترك: ' + told(o) + '. إذا لم تكن الشركة تستخدمه، اضغط «إغلاق» ثم «حذف الكل»، وبعدها «فتح».' : ''; }
  function told(list) { return list.map(function (r) { return (r.protocol || '').toUpperCase(); }).filter(function (x, i, a) { return x && a.indexOf(x) === i; }).join('، '); }
  // What the lab opened: the places of its rules, and what was there before a rule that was sent but not read back yet.
  // Codes up to 97 kept one place as it is, and 98 a list.
  var now = rules(text), kept = Lab.kept(KEY) || '', mine = { list: [] };
  if (kept.charAt(0) === '{') mine = JSON.parse(kept); else if (kept.charAt(0) === '[') mine.list = JSON.parse(kept); else if (kept) mine.list = [kept];
  function ours(r) { return mine.list.indexOf(r.domain) >= 0 || (!!mine.before && mine.before.indexOf(r.domain) < 0 && /HTTP/i.test(r.protocol || '') && onLine(r)); }
  Lab.log('ONU acl ' + cls + '(' + names.join(',') + ') rules ' + now.length + ' wan ' + name);
  var kind = /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|^10\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\./.test(line.ip) ? ' عنوان هذا الخط خاص من الشركة، فلا تُفتح الصفحة من أي مكان، بل من شبكة الشركة فقط إن سمحت.' : '';
  function state(list) { var open = list.filter(onLine); return open.length ? 'مفتوحة (' + told(open) + ')' + (open.some(function (r) { return !r.from; }) ? ' لكل العناوين' : ' لعناوين محددة') : 'مغلقة'; }
  if (want === 'read') return { ok: true, value: 'الإدارة عن بعد ' + state(now) + '.' + kind };
  if (want === 'close' || want === 'clear') {
    // "clear" comes only after the rules that are not known to be the lab's were shown, and the user said yes.
    var targets = now.filter(want === 'clear' ? onLine : ours);
    targets.forEach(function (t) {
      var tk = onu.token(onu.page(PATH, true)), one = {};
      one[t.domain] = '';
      if (tk) { onu.send('/html/bbsp/wanacl/del.cgi?x=' + BASE + '&RequestFile=html/bbsp/wanacl/wanacl.asp', one, tk); Lab.sleep(1500); }
    });
    if (targets.length) now = rules(all(true));
    if (now.some(function (r) { return r.on === '1' && targets.some(function (t) { return t.domain === r.domain; }); })) return onuNo('لم يقبل الجهاز الإغلاق كاملاً. ما زالت ' + state(now) + '، فأعد المحاولة أو أغلقها من صفحته.');
    Lab.keep(KEY, null);
    var left = now.filter(onLine);
    if (left.length) {
      var ask = onuNo((targets.length ? 'أُغلق ما فتحه المختبر. ' : '') + 'الإدارة عن بعد ما زالت مفتوحة (' + told(left) + ')، ولا أعرف من أضاف هذه القواعد، فلم أحذفها.');
      ask.offer = { title: 'حذف القواعد الباقية', text: 'القواعد المفتوحة على خط المشترك: ' + told(left) + '\nقد تكون من محاولة سابقة للمختبر، أو من الشركة. إذا كانت للشركة يتوقف دخولها إلى صفحة هذا الجهاز.', button: 'حذف الكل', want: 'clear' };
      return ask;
    }
    return { ok: true, value: 'الإدارة عن بعد مغلقة، ' + (targets.length ? 'وقرأت ذلك من الجهاز بعد الحفظ.' : 'وكانت كذلك قبل المحاولة.') };
  }
  if (web(now).some(function (r) { return !r.from; })) return { ok: true, value: 'الإدارة عن بعد مفتوحة لكل العناوين، وكانت كذلك قبل المحاولة.' + kind + besides(now) };
  if (!name) { Lab.log('ONU GetSelectedWan ' + body.slice(0, 800)); return onuNo('لم أعرف كيف يسمّي هذا الجهاز خط الإنترنت في القاعدة، فلم أرسل شيئاً. أرسل تقريره.'); }
  // Read again: the page's token is for its last reading.
  var token = onu.token(onu.page(PATH, true));
  if (!token) return onuNo('لم أجد رمز الحفظ في صفحة الجهاز، فلم أرسل شيئاً.');
  var before = now.map(function (r) { return r.domain; });
  // Written down before it is sent, so that «إغلاق» knows the rule also when the line is cut in between.
  mine.list = mine.list.filter(function (d) { return before.indexOf(d) >= 0; });
  mine.before = before;
  Lab.keep(KEY, JSON.stringify(mine));
  onu.send('/html/bbsp/wanacl/add.cgi?x=' + BASE + '&RequestFile=html/bbsp/wanacl/wanacl.asp', { 'x.WanName': name, 'x.Enable': '1', 'x.Protocol': 'HTTP', 'x.SrcIPPrefix': '' }, token);
  Lab.sleep(2000);
  now = rules(all(true));
  var added = now.filter(function (r) { return before.indexOf(r.domain) < 0; })[0];
  if (!added) { Lab.keep(KEY, mine.list.length ? JSON.stringify({ list: mine.list }) : null); return onuNo('لم يقبل الجهاز القاعدة. الإدارة عن بعد كما كانت.'); }
  Lab.keep(KEY, JSON.stringify({ list: mine.list.concat([added.domain]) }));
  if (added.on !== '1' || !/HTTP/i.test(added.protocol || '') || added.wan !== name) return onuNo('أضاف الجهاز قاعدة مختلفة عن المطلوب. اضغط «إغلاق» لحذفها.');
  return { ok: true, value: 'الإدارة عن بعد مفتوحة (HTTP) لكل العناوين، وقرأت ذلك من الجهاز بعد الحفظ.' + kind + '\nدخول هذا الجهاز الثابت معروف، فأغلقها بعد الانتهاء.' + besides(now) };
}

// The address of the line, and the firmware, which comes with every result from then on.
function onuAddress(env) {
  var old = onuOld(env); if (old) return old;
  var onu = HuaweiOnu(env), lines = onu.lines(), line = onu.main(lines), info = '';
  try { info = (/\bV\d{1,3}R\d{1,3}C\d{1,3}\w*/.exec(onu.page('/html/ssmp/deviceinfo/deviceinfo.asp').replace(/\\x2e/gi, '.')) || [])[0] || ''; } catch (e) { }
  if (!line) { var r = onuNo('لم أجد خط اشتراك واحداً داخل هذا الجهاز.'); r.firmware = info; return r; }
  var ip = line.ip, kind = !line.up || !ip || /^(0\.|169\.254\.)/.test(ip) ? '' : /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(ip) ? 'خاص من الشركة (CGNAT): لا يُفتح من الإنترنت' : /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip) ? 'خاص: لا يُفتح من الإنترنت' : 'عام';
  // The machine at the company that answers the sign-in. That is not the company's name, which the lab from build 16
  // on asks outside for, so it is never called that.
  var ac = '';
  Object.keys(line.fields).forEach(function (k) { if (!ac && /AC_?Name$/i.test(k) && /[a-z]{2}/i.test(line.fields[k])) ac = line.fields[k].slice(0, 40); });
  var model = (/\bproductName\s*=\s*['"]([\w\-]{3,20})['"]/i.exec(onu.page('/html/bbsp/common/wan_list_info.asp')) || [])[1] || '';
  var more = (ac ? '\nجهاز الشركة: ' + ac : '') + onu.company(lines, line).map(function (w) { return '\nخط الشركة: ' + onu.tell(w); }).join('') + (model ? '\nالموديل المكتوب في الجهاز: ' + model : '');
  if (!kind) return { ok: false, text: 'الخط غير متصل، أو بلا عنوان.' + more, firmware: info };
  return { ok: true, value: 'الخط متصل. عنوان ' + kind + '. نوع الخدمة ' + line.type + '.' + more, address: ip, firmware: info };
}

// Restarts a Huawei ONU or ONT by the order that its own pages carry. Only the order named ResetBoard is ever sent:
// the same pages also hold the one that wipes all settings.
function onuRestart(env) {
  var old = onuOld(env); if (old) return old;
  var onu = HuaweiOnu(env), ORDER = /set\.cgi\?x=(InternetGatewayDevice\.[\w.]*ResetBoard)\b/, found = null;
  ['/html/ssmp/reset/reset.asp', '/html/ssmp/cfgfile/cfgfile.asp', '/html/ssmp/accoutcfg/ontmngt.asp', '/html/ssmp/devmanage/devmanage.asp'].some(function (p) {
    var text = onu.page(p, true).replace(/['"]\s*\+\s*['"]/g, ''), m = ORDER.exec(text), token = m && onu.token(text);
    if (!m) Lab.log('ONU orders in ' + p + ': ' + (text.match(/\w+\.cgi\?[\w.=&\/]*/g) || []).join(' ').slice(0, 500));
    if (m && token) found = { page: p, path: m[1], token: token };
    return !!found;
  });
  if (!found) return onuNo('لم أجد أمر إعادة التشغيل في صفحات هذا الجهاز، فلم أرسل شيئاً. أرسل تقريره لأضيفه.');
  Lab.progress('يعيد تشغيل الجهاز');
  var code = onu.send(found.page.replace(/[^\/]+$/, '') + 'set.cgi?x=' + found.path + '&RequestFile=' + found.page.slice(1), {}, found.token), down = false;
  for (var i = 0; i < 8 && !down; i++) {
    Lab.sleep(4000);
    try { down = Lab.onu('/html/ssmp/deviceinfo/deviceinfo.asp').code !== 200; } catch (e) { down = true; }
  }
  if (!down) return onuNo('أُرسل الأمر (' + code + ')، لكن الجهاز بقي يرد نصف دقيقة. يبدو أنه لم يُعد التشغيل.');
  return { ok: true, value: 'توقف الجهاز عن الرد بعد الأمر، فهو يعيد التشغيل. يعود خلال دقيقتين تقريباً.' };
}

// Single readings of a Huawei ONT. The fields are found by the names that its own pages give them, and what is not
// found is written into the report by name only.
function ontRead(env, what) {
  var old = onuOld(env); if (old) return old;
  var onu = HuaweiOnu(env), pages = what === 'uptime' ? ['/html/ssmp/deviceinfo/deviceinfo.asp']
    : ['/html/amp/wlanbasic/WlanBasic.asp', '/html/amp/wlanbasic/WlanBasic5G.asp', '/html/amp/wlanbasic/simplewificfg.asp', '/html/amp/wlaninfo/wlaninfo.asp'];
  var want = { ssid: /^(?:ssid|ssidname)$/i, key: /^(?:psk|presharedkey|keypassphrase|value)$/i, uptime: /^(?:dev(?:ice)?|sys(?:tem)?)?_?(?:up_?time|run_?time)$/i }[what];
  var where = { ssid: /WLANConfiguration\.\d+$/, key: /WLANConfiguration\.\d+\.PreSharedKey\.1$/, uptime: /./ }[what], out = [], shapes = {};
  pages.forEach(function (p) {
    var text = ''; try { text = onu.page(p); } catch (e) { }
    onu.calls(text).forEach(function (c) {
      var names = onu.names(text, c.cls);
      if (names.length) shapes[c.cls + '(' + names.join(',') + ')'] = 1;
      if (!where.test(c.args[0] || '')) return;
      names.forEach(function (n, i) {
        var v = c.args[i];
        if (!want.test(n) || !v || /^\*+$/.test(v) || out.indexOf(v) >= 0) return;
        if (what === 'key' ? v.length >= 8 && v.length <= 63 : what === 'uptime' ? /^\d+$/.test(v) : true) out.push(v);
      });
    });
  });
  if (!out.length) {
    Lab.log('ONT ' + what + ' shapes ' + Object.keys(shapes).join(' ; ').slice(0, 2500));
    return onuNo(what === 'key' ? 'لا يعرض الجهاز رمز الشبكة كما أعرفه.' : 'لم أجدها في صفحات الجهاز كما أعرفها.');
  }
  if (what === 'key') out.forEach(function (v) { Lab.secret(v); });
  return { ok: true, value: what === 'uptime' ? Lab.time(out[0]) : out.slice(0, 2).join('، ') };
}

var CODES = [
  {
    id: 'server-link', step: 'الربط بالسيرفر', kind: 'router', devices: /archer|c80|deco|tenda(?!\s*(?:ac(?:6|8|19)|f3)\b)/i, change: true,
    run: function (env) { return serverLink(env); }
  },
  {
    id: 'onu-address', step: 'عنوان الإنترنت', kind: 'onu', devices: /^(?:ONU|ONT)\s+Huawei\b/i, change: false,
    run: onuAddress
  },
  {
    // Written from the pages of one ONU; not tried on a device yet.
    id: 'onu-service', step: 'نوع الخدمة', kind: 'onu', devices: /^(?:ONU|ONT)\s+Huawei\b/i, change: true, critical: true, undo: 'restore',
    run: onuService
  },
  {
    id: 'onu-server', step: 'الربط بالسيرفر', kind: 'onu', devices: /^(?:ONU|ONT)\s+Huawei\b/i, change: true, critical: true, undo: 'off',
    run: onuServer
  },
  {
    id: 'onu-remote', step: 'الإدارة عن بعد', kind: 'onu', devices: /^(?:ONU|ONT)\s+Huawei\b/i, change: true, undo: 'close',
    run: function (env) { return onuRemote(env, env.want || 'open'); }
  },
  {
    id: 'onu-restart', step: 'إعادة تشغيل', kind: 'onu', devices: /^(?:ONU|ONT)\s+Huawei\b/i, change: true,
    run: onuRestart
  },
  {
    id: 'ont-ssid', step: 'اسم الشبكة', kind: 'ont', devices: /^ONT\s+Huawei\b/i, change: false,
    run: function (env) { return ontRead(env, 'ssid'); }
  },
  {
    id: 'ont-key', step: 'رمز الشبكة', kind: 'ont', devices: /^ONT\s+Huawei\b/i, change: false,
    run: function (env) { return ontRead(env, 'key'); }
  },
  {
    id: 'ont-uptime', step: 'مدة تشغيل الجهاز', kind: 'ont', devices: /^ONT\s+Huawei\b/i, change: false,
    run: function (env) { return ontRead(env, 'uptime'); }
  },
  {
    // The clock part of 'archer-time', as a step of its own for «تجهيز كامل».
    id: 'archer-clock', step: 'ضبط الساعة', kind: 'router', devices: /^(?!time:).*archer\s*c(?:6|80)\b/i, change: true,
    run: function (env) {
      var old = onuOld(env); if (old) return old;
      var given = {}; Object.keys(env).forEach(function (k) { given[k] = env[k]; }); given.want = 'clock';
      return CODES.filter(function (c) { return c.id === 'archer-time'; })[0].run(given);
    }
  },
  {
    id: 'tr069-check', step: 'فحص TR-069', kind: 'router', devices: /archer|c80|deco|tenda(?!\s*ac(?:8|19)\b)/i, change: false,
    run: function (env) { return tr069(env); }
  },
  {
    // Block 23 counts the router's clock ticks. On an Archer C6 there are 60 in a second (300 in 5 seconds,
    // 18300 in 5 minutes), so the speed is measured over a while instead of being taken for seconds.
    id: 'archer-uptime', step: 'مدة تشغيل الجهاز', kind: 'router', devices: /archer|c80/i, change: false,
    run: function () {
      function read() { var m = /^upTime\s+(\d+)\s*$/m.exec(Lab.c80('23|1,0,0')); return m ? [Number(m[1]), Date.now()] : null; }
      var a = read();
      if (!a) return { ok: false, text: 'لا توجد upTime في هذا الراوتر.' };
      Lab.progress('يقيس سرعة عداد الراوتر (30 ثانية)');
      // The app cuts a single sleep to 10 seconds, and the counter moves once a second only.
      for (var i = 0; i < 3; i++) Lab.sleep(10000);
      var b = read(), speed = b ? (b[0] - a[0]) / ((b[1] - a[1]) / 1000) : 0;
      Lab.log('ARCHER uptime ' + a[0] + ' -> ' + (b && b[0]) + ', per second ' + speed.toFixed(2));
      if (speed <= 0) return { ok: false, text: 'لم يتحرك عداد الراوتر، فلم أعرف وحدته.' };
      var unit = [1, 10, 50, 60, 100, 1000].sort(function (x, y) { return Math.abs(Math.log(speed / x)) - Math.abs(Math.log(speed / y)); })[0];
      if (Math.abs(speed / unit - 1) > 0.09) return { ok: false, text: 'سرعة العداد غير مفهومة: ' + speed.toFixed(1) + ' في الثانية.' };
      return { ok: true, value: Lab.time(b[0] / unit) + ' (العداد ' + unit + ' في الثانية)' };
    }
  },
  {
    // The Archer's own firmware page: "check" asks the router to search and then reads block 66. What it
    // finds is offered in a window; only its button sends "download", which the router follows by
    // installing and restarting by itself. That order is sent once and never repeated.
    id: 'archer-update', step: 'التحديث', kind: 'router', devices: /archer|c80/i, change: false,
    run: function (env) {
      function parse(text) {
        var o = {};
        text.split(/\r?\n/).forEach(function (l) { var n = l.indexOf(' '); if (n > 0) o[l.slice(0, n)] = decodeURIComponent(l.slice(n + 1).trim().replace(/%(?![0-9a-f]{2})/gi, '%25')); });
        return o;
      }
      function read(id) { return parse(Lab.c80(id + '|1,0,0')); }
      function short(v) { return String(v || '؟').split(' ')[0]; }
      // The router tells its version without a sign-in, so this still works after it restarts.
      function version() {
        try {
          var base = 'http://' + env.host, r = Lab.http('POST', base + '/?code=2&asyn=1', { 'Referer': base + '/', 'Content-Type': 'text/plain' }, '0|1,0,0');
          return r.code === 200 ? parse(r.body).softVer || '' : '';
        } catch (e) { return ''; }
      }
      var want = String(env.want || ''), now = read(0).softVer || '', f = {};
      if (want.indexOf('install ') === 0) return install(want.slice(8));
      Lab.progress('يطلب من الراوتر البحث عن تحديث');
      var asked = Lab.c80('main cloud -fw_checkFwVersion', 'code=0&asyn=0').trim();
      Lab.log('ARCHER check answer ' + asked.slice(0, 60));
      if (asked.slice(0, 5) !== '00000') return { ok: false, text: 'لم يقبل الراوتر البحث (' + asked.slice(0, 5) + ')، ولم يُثبَّت شيء. تأكد أن الإنترنت يعمل فيه.' };
      for (var i = 0; i < 5; i++) { Lab.sleep(2000); f = read(66); }
      Lab.log('ARCHER now ' + now + ', known ' + f.version + ', latestFlag ' + f.latestFlag + ', status ' + f.status);
      if (f.latestFlag === '1' || (f.version && f.version === now)) return { ok: true, value: 'لا يوجد تحديث: بحث الراوتر ونسخته هي الأحدث (' + short(now) + ').' };
      if (!f.version || !now) return { ok: false, text: 'لم تُعرف نتيجة البحث، ولم يُثبَّت شيء. الحالة: ' + f.status };
      var notes = String(f.releaseLog || '').replace(/<br\s*\/?>|\\n/gi, '\n').replace(/<[^>]*>/g, '').replace(/\n{2,}/g, '\n').trim().slice(0, 700);
      return {
        ok: true,
        value: 'يوجد تحديث: نسخة الراوتر ' + short(now) + '، والجديدة ' + short(f.version) + (f.releaseDate ? ' (' + f.releaseDate + ')' : '') + '. لم يُثبَّت شيء بعد.' +
          (env.build >= 5 ? '' : ' لتثبيته من هنا ثبّت تطبيق المختبر الجديد.'),
        offer: {
          title: 'يوجد تحديث للراوتر', button: 'تحديث', want: 'install ' + f.version,
          text: 'النسخة الحالية: ' + short(now) + '\nالنسخة الجديدة: ' + short(f.version) + (f.releaseDate ? ' (' + f.releaseDate + ')' : '') +
            '\n\n• ينقطع الإنترنت والواي فاي بضع دقائق.\n• لا تفصل الكهرباء عن الراوتر حتى يعود.' +
            (/irreversible|cannot downgrade/i.test(notes) ? '\n• لا يمكن الرجوع إلى النسخة القديمة بعده.' : '') +
            (notes ? '\n\nما كتبته الشركة:\n' + notes : '')
        }
      };

      function install(chosen) {
        var KEEP = ' لا تفصل الكهرباء عن الراوتر.';
        function no(text) { return { ok: false, text: text }; }
        if (now && now === chosen) return { ok: true, value: 'لا يوجد تحديث: الراوتر على النسخة ' + short(now) + ' أصلاً.' };
        var s = read(66);
        if (!now || s.version !== chosen) return no('تغيّرت النسخة المعروضة منذ البحث، فلم يُثبَّت شيء. ابحث من جديد.');
        var legal = read(65).legality;
        if (legal !== '0') return no('لا يسمح الراوتر بالتحديث من الإنترنت (' + legal + ')، ولم يُثبَّت شيء.');
        var before = s.status, start = Date.now(), sent = '', silent = 0, state = 'download', last = '';
        function passed() { return Date.now() - start; }
        Lab.progress('يطلب من الراوتر تنزيل النسخة ' + short(chosen));
        try { sent = Lab.c80('main cloud -fw_downloadFw', 'code=0&asyn=0').trim(); } catch (e) { sent = 'no answer: ' + e.message; }
        Lab.log('ARCHER download answer ' + sent.slice(0, 80));
        // Without an answer the order may still have arrived, so the router is watched and not asked again.
        if (/^\d{5}/.test(sent) && sent.slice(0, 5) !== '00000') return no('رفض الراوتر تنزيل التحديث (' + sent.slice(0, 5) + ')، ولم يُثبَّت شيء.');
        while (state === 'download') {
          Lab.sleep(2000);
          try { s = read(66); silent = 0; } catch (e) { s = {}; silent++; }
          if (s.status !== undefined && s.status !== last) Lab.log('ARCHER status ' + s.status + ' progress ' + s.progress + ' at ' + Math.round(passed() / 1000) + ' s');
          if (s.status !== undefined) last = s.status;
          // A failure left from an earlier try can still be shown in the first seconds.
          var old = s.status === before && passed() < 15000;
          if ((s.status === '20002' || s.status === '20003') && !old) return no('فشل تنزيل التحديث (' + s.status + ')، ولم يُثبَّت شيء. تأكد من الإنترنت في الراوتر ثم أعد المحاولة.');
          if (s.status === '20006' && !old) return no('نُزّل التحديث لكن الراوتر لم يثبّته (20006).');
          if (((s.status === '5' || s.status === '20007') && !old) || (s.progress === '100' && passed() > 6000) || silent >= 4) state = 'install';
          else if (passed() > 6 * 60000) return no('لم ينتهِ التنزيل خلال 6 دقائق، وقد يكمل الراوتر وحده.' + KEEP + ' بعد دقائق اضغط «فحص سريع» ثم ابحث من جديد.');
          else Lab.progress('ينزّل الراوتر التحديث' + (Number(s.progress) > 0 ? ': ' + s.progress + '%' : '…') + KEEP);
        }
        var from = Date.now(), away = false, seen = '', back = 0;
        while (Date.now() - from < 7 * 60000) {
          Lab.progress((away ? 'الراوتر يعيد التشغيل، انتظر عودته.' : 'يثبّت الراوتر التحديث.') + KEEP);
          Lab.sleep(4000);
          seen = version();
          if (!seen) { away = true; back = 0; continue; }
          if (seen === chosen || (short(seen) === short(chosen) && seen !== now)) {
            Lab.log('ARCHER version now ' + seen + ' after ' + Math.round(passed() / 1000) + ' s');
            return { ok: true, value: 'تم تثبيت التحديث: كانت النسخة ' + short(now) + ' وأصبحت ' + short(seen) + '، وقرأتها من الراوتر بعد عودته.' };
          }
          if (!away) {
            try { s = read(66); } catch (e) { s = {}; }
            if (s.status === '20006') return no('لم يستطع الراوتر تثبيت التحديث (20006)، وبقي على النسخة ' + short(seen) + '.');
          } else if (++back >= 8) break;
        }
        Lab.log('ARCHER end: version ' + (seen || 'no answer') + ', last status ' + last + ', away ' + away);
        if (!seen) return no('لم يصل الهاتف إلى الراوتر بعد التثبيت.' + KEEP + ' تأكد أن الهاتف على شبكته، ثم أعد البحث عن تحديث.');
        return no('ما زال الراوتر على النسخة ' + short(seen) + ' بعد المحاولة.' + KEEP + ' انتظر خمس دقائق ثم أعد البحث.');
      }
    }
  },
  {
    id: 'archer-remote', step: 'الإدارة عن بعد', kind: 'router', devices: /archer|c80/i, change: true,
    run: function (env) { return archerRemote(env, /^(read|close)$/.test(env.want) ? env.want : 'open'); }
  },
  {
    id: 'archer-remote-close', step: 'إغلاق الإدارة عن بعد', kind: 'router', devices: /archer|c80/i, change: true,
    run: function (env) { return archerRemote(env, 'close'); }
  },
  {
    // The whole sign-in and quick check of a Huawei, written like the lab's own check: the main app has no
    // code for this type. Proven on a WS5200 but for the Wi-Fi key.
    id: 'huawei-read', step: 'فحص سريع', kind: 'router', devices: /huawei/i, change: false,
    run: function (env) {
      Lab.progress('يدخل إلى هواوي');
      var h = Huawei(env), why = h.login(), lines = [];
      if (why) return { ok: false, text: why };
      function add(name, value, bad) { lines.push(value || value === 0 ? '✓ ' + name + ': ' + value : '✗ ' + name + (bad ? ': ' + bad : '')); }
      add('نوع الراوتر', 'Huawei ' + h.info.custinfo.CustDeviceName.replace(/-\d+$/, ''));
      add('الدخول', 'تم');
      try {
        Lab.progress('يقرأ الأجهزة والشبكة');
        var hosts = h.get('system/HostInfo'), wifi = h.get('ntwk/WlanGuideBasic?type=notshowpassall'), rules = h.get('ntwk/timecontrol'), up = h.get('system/deviceinfo').UpTime;
        var held = {}, names = [];
        // The lab's own block: a rule that leaves one minute a day (see huawei-block).
        if (Array.isArray(rules)) rules.forEach(function (r) {
          if (r.DailyFrom === '04:00' && r.DailyTo === '04:01' && (r.Enable === true || Number(r.Enable) === 1)) (r.Devices || []).forEach(function (d, i) {
            held[String(d.MACAddress).toUpperCase()] = 1;
            names.push(((r.DeviceNames || [])[i] || {}).HostName || d.MACAddress);
          });
        });
        add('عدد المتصلين', Array.isArray(hosts) ? hosts.filter(function (x) { return (x.Active === true || x.Active === 1) && !held[String(x.MACAddress).toUpperCase()]; }).length : null);
        add('المحظورون', Array.isArray(rules) ? (names.length ? names.length + ' (' + names.join('، ') + ')' : 'لا أحد') : null);
        var nets = (wifi.WifiConfig || []).map(function (w) { return w.WifiSsid; }).filter(function (x, i, a) { return x && a.indexOf(x) === i; });
        add('اسم الشبكة', nets.join('، '));
        Lab.progress('يقرأ رمز الشبكة');
        var k = h.wifiKey();
        // Shown on the screen only: the lab hides it wherever it is saved or copied.
        add('رمز الشبكة', k.key, k.said.join('، '));
        add('مدة تشغيل الجهاز', up === undefined ? null : Lab.time(up));
      } finally { h.logout(); }
      var good = lines.filter(function (x) { return x.charAt(0) === '✓'; }).length;
      return { ok: true, value: 'نجح ' + good + ' من ' + lines.length + '\n' + lines.join('\n') };
    }
  },
  {
    // The sign-in and quick check of a TP-Link with "/cgi" pages. The fields are those of its own status.htm,
    // and the usual ones of this family for the Wi-Fi and the devices.
    id: 'wr845n-read', step: 'فحص سريع', kind: 'router', devices: /wr845n/i, change: false,
    run: function (env) {
      Lab.progress('يدخل إلى الراوتر');
      var t = TpCgi(env), why = t.login(), lines = [];
      if (why) return { ok: false, text: why };
      function add(name, value) { lines.push(value || value === 0 ? '✓ ' + name + ': ' + value : '✗ ' + name); }
      var info = (t.ask(1, 'IGD_DEV_INFO', ['softwareVersion', 'hardwareVersion', 'upTime']) || [])[0] || {};
      Lab.log('TPCGI version ' + info.softwareVersion + ' | ' + info.hardwareVersion);
      add('نوع الراوتر', 'TP-Link ' + ((/WR\d+\w*/i.exec(info.hardwareVersion || '') || ['WR845N'])[0]).toUpperCase());
      add('الدخول', 'تم');
      Lab.progress('يقرأ الأجهزة والشبكة');
      var wifi = (t.ask(5, 'LAN_WLAN', ['SSID', 'X_TP_PreSharedKey', 'beaconType']) || []).filter(function (x) { return x.SSID; });
      var hosts = t.ask(5, 'LAN_HOST_ENTRY', ['IPAddress', 'MACAddress', 'hostName']);
      var air = t.ask(6, 'LAN_WLAN_ASSOC_DEV', ['associatedDeviceMACAddress'], '1,1,0,0,0,0');
      Lab.log('TPCGI devices: list ' + (hosts ? hosts.length : 'none') + ', Wi-Fi ' + (air ? air.length : 'none'));
      function each(k) { return wifi.map(function (x) { return x[k]; }).filter(function (x, i, a) { return x && a.indexOf(x) === i; }).join('، '); }
      add('عدد المتصلين', hosts ? hosts.length : null);
      add('اسم الشبكة', each('SSID'));
      // Shown on the screen only: the lab hides it wherever it is saved or copied.
      add('رمز الشبكة', wifi.length && wifi.every(function (x) { return /^none$/i.test(x.beaconType || ''); }) ? 'الشبكة مفتوحة بلا رمز' : each('X_TP_PreSharedKey'));
      add('مدة تشغيل الجهاز', /^\d+$/.test(info.upTime || '') ? Lab.time(info.upTime) : null);
      var good = lines.filter(function (x) { return x.charAt(0) === '✓'; }).length;
      return { ok: true, value: 'نجح ' + good + ' من ' + lines.length + '\n' + lines.join('\n') };
    }
  },
  {
    // The restart button of its own restart.htm; the order's name is taken from that page, and nothing is sent without it.
    id: 'wr845n-restart', step: 'إعادة تشغيل', kind: 'router', devices: /wr845n/i, change: true,
    run: function (env) {
      function no(text) { return { ok: false, text: text }; }
      var t = TpCgi(env), why = t.login();
      if (why) return no(why + ' لم يُرسل شيء.');
      var code = t.script(t.get('/main/restart.htm')), name = (/ACT_OP\s*,\s*(\w*REBOOT\w*)/.exec(code) || [])[1];
      if (!name) {
        var at = code.search(/ACT_OP|[rR]eboot\(/);
        Lab.log('WR845N restart page: ' + code.slice(Math.max(0, at - 600), at + 1800));
        return no('لم أجد أمر إعادة التشغيل في صفحة الراوتر، فلم يُرسل شيء. أرسل تقرير هذه المحاولة.');
      }
      var real = t.id(name);
      if (!real) return no('لم أجد الاسم الداخلي لأمر إعادة التشغيل (' + name + ') في ملفات الراوتر، فلم يُرسل شيء.');
      Lab.progress('يرسل أمر إعادة التشغيل');
      // Sent once and never repeated: without an answer it may still have arrived.
      var said, lost = false, down = false;
      t.gone();
      try { said = t.send([[7, name, []]]); } catch (e) { said = String(e.message).slice(0, 80); lost = true; }
      Lab.log('WR845N ' + name + ' = ' + real + ' -> ' + said);
      if (!lost && said !== 0) return no('لم يقبل الراوتر أمر إعادة التشغيل (' + said + ').');
      for (var i = 0; i < 10 && !down; i++) {
        Lab.sleep(2000);
        try { down = Lab.http('GET', 'http://' + env.host + '/', {}).code === 0; } catch (e) { down = true; }
      }
      if (lost && !down) return no('انقطع الاتصال عند الإرسال، والراوتر ما زال يعمل. لم يُعَد تشغيله (' + said + ').');
      return { ok: true, value: 'قبل الراوتر إعادة التشغيل' + (down ? '، وانقطع فعلاً.' : '، ولم ينقطع خلال 20 ثانية.') + ' انتظر دقيقتين حتى يعود.' };
    }
  },
  {
    // Its own Access Control (fwRules.htm): a LAN host with the device's MAC and a rule that denies it, which stops its
    // internet and leaves the Wi-Fi alone. Both carry a name of ours, and only those are ever changed or deleted.
    // The values that were not in the user's report are read from the router's own pages, or nothing is written.
    id: 'wr845n-block', step: 'الحظر', kind: 'router', devices: /wr845n/i, change: true,
    list: function (env) { return this.run(env, true); },
    run: function (env, listOnly) {
      var MAC = /^([0-9A-F]{2}:){5}[0-9A-F]{2}$/, KEPT = ' لم يتغير شيء.', KEY = 'wr845n-firewall-was';
      function no(text) { return { ok: false, text: text }; }
      function norm(m) { return String(m || '').toUpperCase().replace(/-/g, ':'); }
      function label(m) { return 'L' + m.replace(/:/g, ''); }
      var t = TpCgi(env), why = t.login();
      if (why) return no(why + KEPT);
      Lab.progress('يقرأ الأجهزة والقواعد');
      var edit = t.get('/main/fwRulesEdit.htm'), code = t.script(edit), field = (/fwAttrs\.(\w*[nN]ame)\s*=\s*\$\.id\(/.exec(code) || [])[1];
      if (!field) {
        Lab.log('WR845N rule page: ' + code.slice(-3900));
        return no('لم يظهر اسم خانة القاعدة في صفحة الراوتر، فلم أكتب شيئاً. أرسل تقرير هذه المحاولة.');
      }
      function read() {
        var f = (t.ask(1, 'FIREWALL', ['enable', 'defaultAction']) || [])[0], h = t.ask(5, 'INTERNAL_HOST', ['entryName', 'isParentCtrl', 'type', 'mac']);
        var rules = t.ask(5, 'RULE', [field, 'isParentCtrl', 'internalHostRef', 'externalHostRef', 'scheduleRef', 'action', 'enable', 'direction', 'protocol']);
        if (!f || !/^[01]$/.test(f.enable || '') || !/^[01]$/.test(f.defaultAction || '') || !h || !rules) return null;
        return { on: f.enable === '1', deny: f.defaultAction === '1', hosts: h, rules: rules.filter(function (x) { return x.isParentCtrl !== '1'; }) };
      }
      function host(s, m) { return s.hosts.filter(function (x) { return x.entryName === label(m); })[0]; }
      function rule(s, m) { return s.rules.filter(function (x) { return x[field] === label(m); })[0]; }
      function held(s, m) {
        var h = host(s, m), r = rule(s, m);
        return !!(s.on && h && norm(h.mac) === m && r && r.enable === '1' && r.action === '1' && r.internalHostRef === label(m) && !r.externalHostRef && !r.scheduleRef);
      }
      function mine(x) { return /^L[0-9A-F]{12}$/.test(x[field] || ''); }
      var now = read(), all = t.ask(5, 'LAN_HOST_ENTRY', ['IPAddress', 'MACAddress', 'hostName']);
      if (!now || !all) return no('لم أستطع قراءة الأجهزة أو قواعد «التحكم بالوصول» من الراوتر.' + KEPT);
      var me = t.me(), devices = all.map(function (x) { return { name: x.hostName && x.hostName !== 'Unknown' ? x.hostName : norm(x.MACAddress), ip: x.IPAddress || '', mac: norm(x.MACAddress) }; }).filter(function (x) { return MAC.test(x.mac); });
      now.rules.filter(mine).forEach(function (x) {
        var m = x[field].slice(1).match(/../g).join(':');
        if (!devices.some(function (d) { return d.mac === m; })) devices.push({ name: m, ip: '', mac: m });
      });
      if (!MAC.test(me)) return no('لم أعرف أي جهاز هو هاتفك، فلم أكمل.' + KEPT);
      if (listOnly) return devices.filter(function (x) { return x.mac !== me; }).map(function (x) { x.blocked = held(now, x.mac); return x; });

      var mac = norm(env.mac), block = env.want === 'block', one = devices.filter(function (x) { return x.mac === mac; })[0] || { name: mac };
      if (!MAC.test(mac) || !/^(block|unblock)$/.test(env.want || '')) return no('اختر جهازاً من زر «الحظر».' + KEPT);
      // Removes only what carries our name for this device: the rule first, as it uses the host.
      function remove(s) {
        var r = rule(s, mac), h = host(s, mac), said = 0;
        if (r) said = t.send([[4, 'RULE', [], r.stack]]);
        if (h && said === 0) said = t.send([[4, 'INTERNAL_HOST', [], h.stack]]);
        return said;
      }
      function back(text) {
        var s = read(), said = s ? remove(s) : 'no answer';
        // Access Control goes back to what it was when this try switched it on.
        var was = Lab.kept(KEY);
        if (s && was && !s.rules.some(function (x) { return x.enable === '1' && x[field] !== label(mac); })) { t.send([[2, 'FIREWALL', ['enable=0', 'defaultAction=' + was]]]); Lab.keep(KEY, null); }
        s = read();
        Lab.log('WR845N BLOCK taken back: ' + said);
        return no(text + (s && !rule(s, mac) && !host(s, mac) ? ' حذفت ما أضفته، ولم يُحظر شيء.' : ' لم أتأكد من حذف ما أضفته: افتح صفحة الراوتر، Access Control، واحذف «' + label(mac) + '».'));
      }

      if (!block) {
        if (!rule(now, mac) && !host(now, mac)) return { ok: true, value: one.name + ' غير محظور أصلاً.' };
        Lab.progress('يلغي الحظر');
        var gone = remove(now), was = Lab.kept(KEY);
        now = read();
        if (!now) return no('أُرسل الأمر (' + gone + ')، ولم أستطع القراءة بعده. افتح «الحظر» بعد دقيقة لترى الحالة.');
        if (rule(now, mac)) return no('لم يحذف الراوتر قاعدة الحظر (' + gone + ')، والجهاز ما زال محظوراً.');
        if (was && !now.rules.some(function (x) { return x.enable === '1'; })) { t.send([[2, 'FIREWALL', ['enable=0', 'defaultAction=' + was]]]); Lab.keep(KEY, null); }
        return { ok: true, value: 'أُلغي حظر ' + one.name + '، وقرأت ذلك من الراوتر بعد الحذف. جرّب عليه الإنترنت.' };
      }

      if (mac === me) return no('هذا هاتفك.' + KEPT);
      if (held(now, mac)) return { ok: true, value: one.name + ' محظور أصلاً.' };
      if (now.on && now.deny) return no('«التحكم بالوصول» في الراوتر مضبوط على منع الجميع إلا المسموح لهم، فلا يعمل هذا الحظر معه.' + KEPT);
      if (!now.on && now.rules.some(function (x) { return x.enable === '1' && !mine(x); })) return no('في الراوتر قواعد أخرى متوقفة الآن، وتشغيل «التحكم بالوصول» يشغّلها معها. راجعها في صفحة الراوتر أولاً.' + KEPT);
      if (rule(now, mac) || host(now, mac)) return back('وجدت حظراً ناقصاً لهذا الجهاز من محاولة سابقة. أعد الحظر الآن.');

      // The numbers behind the page's own choices: "OUT", "ALL" and "MAC address".
      function option(html, select, word) {
        var box = new RegExp('<select\\b[^>]*\\bid\\s*=\\s*["\']' + select + '["\'][\\s\\S]*?<\\/select>', 'i').exec(html), hit = null, n = 0;
        ((box ? box[0] : '').match(/<option\b[^>]*>[^<]*/gi) || []).forEach(function (o) {
          var v = /\bvalue\s*=\s*["']?(\d+)/i.exec(o);
          if (v && word.test(o.replace(/<option|\bvalue\s*=\s*["']?\d+["']?/gi, ' '))) { hit = v[1]; n++; }
        });
        return n === 1 ? hit : null;
      }
      var lan = t.get('/main/fwLanEdit.htm'), lanCode = t.script(lan), rulesCode = t.script(t.get('/main/fwRules.htm'));
      var out = option(edit, 'direction', /\bout\b|T_out/i), proto = option(edit, 'protocol', /\ball\b|T_all\b/i);
      var kinds = now.hosts.filter(function (x) { return x.isParentCtrl === '1'; }).map(function (x) { return x.type; }).filter(function (x, i, a) { return /^\d+$/.test(x || '') && a.indexOf(x) === i; });
      var chosen = ((lan.match(/<option\b[^>]*>[^<]*/gi) || [])).filter(function (o) { return /mac/i.test(o); }).map(function (o) { return (/\bvalue\s*=\s*["']?(\d+)/i.exec(o) || [])[1]; }).filter(Boolean);
      var kind = kinds.length === 1 ? kinds[0] : chosen.length === 1 ? chosen[0] : null;
      if (kinds.length === 1 && chosen.length === 1 && kinds[0] !== chosen[0]) kind = null;
      Lab.log('WR845N BLOCK name field ' + field + ', out ' + out + ', all ' + proto + ', MAC type ' + kinds.join('/') + ' ' + chosen.join('/') + ', firewall ' + now.on + ' ' + now.deny + ', rules ' + now.rules.length);
      if (out === null || proto === null || kind === null) {
        Lab.log('WR845N selects: ' + ((edit + lan).match(/<select\b[\s\S]*?<\/select>/gi) || []).join(' ').replace(/\s+/g, ' ').slice(0, 3000));
        Lab.log('WR845N LAN page: ' + lanCode.slice(-3500));
        Lab.log('WR845N rule page: ' + code.slice(0, 3500));
        Lab.log('WR845N rules list: ' + (rulesCode.match(/.{0,200}direction.{0,300}/) || [''])[0]);
        return no('لم تتضح كل قيم القاعدة في صفحة الراوتر، فلم أكتب شيئاً. أرسل تقرير هذه المحاولة.');
      }

      Lab.progress('يحظر ' + one.name);
      var name = label(mac), said = t.send([[3, 'INTERNAL_HOST', ['type=' + kind, 'entryName=' + name, 'mac=' + mac]]]);
      now = read();
      if (!now || !host(now, mac) || norm(host(now, mac).mac) !== mac) return back('لم يقبل الراوتر إضافة الجهاز (' + said + ').');
      said = t.send([[3, 'RULE', [field + '=' + name, 'internalHostRef=' + name, 'externalHostRef=', 'scheduleRef=', 'action=1', 'enable=1', 'direction=' + out, 'protocol=' + proto]]]);
      now = read();
      if (!now || !rule(now, mac)) return back('لم يقبل الراوتر قاعدة الحظر (' + said + ').');
      if (!now.on) {
        Lab.keep(KEY, now.deny ? '1' : '0');
        // Everyone else stays allowed; only then is Access Control switched on.
        said = t.send([[2, 'FIREWALL', ['enable=1', 'defaultAction=0']]]);
        now = read();
      }
      Lab.log('WR845N BLOCK after ' + said + ': ' + JSON.stringify(now && { on: now.on, deny: now.deny, rule: rule(now, mac), host: host(now, mac) }));
      if (!now || now.deny || !held(now, mac)) return back('لم يؤكد الراوتر الحظر (' + said + ').');
      return { ok: true, value: 'حُظر ' + one.name + '، وقرأت القاعدة من الراوتر بعد الحفظ. جرّب على ذلك الجهاز: هل انقطع الإنترنت؟ وهل بقي متصلاً بالواي فاي؟' };
    }
  },
  {
    // Its own remote.htm: HTTP_CFG opens the port, and an empty remoteHost in APP_CFG is every address (shown there
    // as 255.255.255.255). Read back afterwards.
    id: 'wr845n-remote', step: 'الإدارة عن بعد', kind: 'router', devices: /wr845n/i, change: true,
    run: function (env) {
      var want = /^(read|close)$/.test(env.want) ? env.want : 'open', port = String(env.port || '8080');
      function no(text) { return { ok: false, text: text }; }
      var t = TpCgi(env), why = t.login();
      if (why) return no(why + ' لم يتغير شيء.');
      function read() {
        var h = (t.ask(1, 'HTTP_CFG', ['httpRemoteEnabled', 'httpRemotePort']) || [])[0], a = (t.ask(1, 'APP_CFG', ['remoteHost']) || [])[0];
        return h && a && /^[01]$/.test(h.httpRemoteEnabled || '') && /^\d+$/.test(h.httpRemotePort || '') && a.remoteHost !== undefined ? { on: h.httpRemoteEnabled === '1', port: h.httpRemotePort, who: a.remoteHost } : null;
      }
      function state(s) { return !s.on ? 'مغلقة' : 'مفتوحة على المنفذ ' + s.port + (s.who ? ' للعنوان ' + s.who + ' فقط' : ' لكل العناوين'); }
      var now = read();
      if (!now) return no('لم أستطع قراءة إعداد الإدارة عن بعد من الراوتر، ولم يتغير شيء.');
      if (want === 'read') return { ok: true, value: 'الإدارة عن بعد ' + state(now) };
      if (want === 'open' && port !== '80' && !(Number(port) >= 1024 && Number(port) <= 65535)) return no('يقبل هذا الراوتر المنفذ 80 أو من 1024 إلى 65535. لم يتغير شيء.');
      function done(s) { return want === 'close' ? !s.on : s.on && s.port === port && !s.who; }
      var already = done(now), said = '';
      if (!already) {
        Lab.progress(want === 'open' ? 'يفتح الإدارة عن بعد' : 'يغلق الإدارة عن بعد');
        var orders = want === 'open' ? [[2, 'HTTP_CFG', ['httpRemoteEnabled=1', 'httpRemotePort=' + port]], [2, 'APP_CFG', ['remoteHost=']]]
          : [[2, 'HTTP_CFG', ['httpRemoteEnabled=0', 'httpRemotePort=' + now.port]]];
        // Sent once; what counts is what the router says afterwards.
        try { said = t.send(orders); } catch (e) { said = String(e.message).slice(0, 80); }
        now = null;
        for (var i = 0; i < 5; i++) {
          Lab.sleep(2000);
          var seen = null;
          try { seen = read(); } catch (e) { }
          if (seen) now = seen;
          if (now && done(now)) break;
        }
        Lab.log('WR845N REMOTE answer ' + said + ', after ' + JSON.stringify(now));
        if (!now) return no('أُرسل الأمر (' + said + ')، ولم أستطع قراءة الحالة بعده. اضغط «قراءة الحالة» بعد دقيقة.');
        if (!done(now)) return no('لم يقبل الراوتر التغيير (' + said + '). الإدارة عن بعد الآن ' + state(now) + '.');
      }
      var text = 'الإدارة عن بعد ' + state(now) + (already ? '، وكانت كذلك قبل المحاولة.' : '، وقرأت ذلك من الراوتر بعد الحفظ.');
      if (want === 'open') {
        var ip = '';
        ['WAN_IP_CONN', 'WAN_PPP_CONN'].forEach(function (x) {
          try { (t.ask(5, x, ['externalIPAddress']) || []).forEach(function (w) { if (!ip && /^(?!0\.)\d+(\.\d+){3}$/.test(w.externalIPAddress || '')) ip = w.externalIPAddress; }); } catch (e) { }
        });
        if (ip) {
          text += ' عنوانه من الخارج: http://' + ip + ':' + now.port;
          if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(ip)) text += ' (هذا عنوان داخلي من الشبكة الأعلى، فيُفتح منها فقط لا من الإنترنت)';
        }
      }
      return { ok: true, value: text };
    }
  },
  {
    // Reading only: the parts of the router's own pages that send its orders, so that nothing is guessed later.
    // What is left to read are the pages that stop the internet of one device.
    id: 'wr845n-orders', step: 'أوامر WR845N', kind: 'router', devices: /wr845n/i, change: false,
    run: function (env) {
      Lab.progress('يدخل إلى الراوتر');
      var t = TpCgi(env), why = t.login();
      if (why) return { ok: false, text: why + ' لم يتغير شيء.' };
      Lab.progress('يقرأ صفحات الأوامر');
      var menu = '', where = '', text = {}, tail = [], found = [], missing = [];
      ['/frame/menu.htm', '/menu.htm', '/main/menu.htm'].some(function (x) { return (menu = t.get(x)); });
      var list = (menu.match(/[\w-]+\.htm\b/g) || []).filter(function (x, i, a) { return a.indexOf(x) === i; });
      Lab.log('TPCGI pages ' + list.join(' '));
      function page(name) {
        if (text[name] !== undefined) return text[name];
        var html = '';
        (where ? [where] : ['/main/', '/']).some(function (x) { html = t.get(x + name); if (html) where = x; return html; });
        Lab.sleep(150);
        return (text[name] = html);
      }
      // The parts of a page around what it asks of the router, joined where they touch.
      function show(step, name, code, words, most) {
        var spans = [], m, re = new RegExp(words, 'g');
        while ((m = re.exec(code))) {
          var from = Math.max(0, m.index - 600), to = Math.min(code.length, m.index + 450), last = spans[spans.length - 1];
          if (last && from <= last[1]) last[1] = to; else spans.push([from, to]);
        }
        var out = spans.map(function (x) { return code.slice(x[0], x[1]); }).join(' ~~ ').slice(0, most);
        if (!out) return false;
        for (var i = 0; i < out.length; i += 3500) tail.push('ORDER ' + step + ' [' + name + ' ' + code.length + '] ' + out.slice(i, i + 3500));
        return true;
      }
      var ACT = '\\$\\.(?:act|exe|cgi)\\(';
      function step(title, match, guess, most, deeper) {
        var pages = list.filter(function (x) { return match.test(x); });
        if (!pages.length) pages = guess;
        var got = false, left = most;
        for (var i = 0; i < pages.length && i < 10 && left > 200; i++) {
          var html = page(pages[i]), before = tail.join('').length;
          if (!html) continue;
          if (show(title, pages[i], t.script(html), ACT, left)) got = true;
          left -= tail.join('').length - before;
          // The page that adds a rule is opened from the list of rules, not from the menu.
          if (deeper) (html.match(/loadMain\(["'][\w-]+\.htm/g) || []).forEach(function (x) { x = x.replace(/^.*["']/, ''); if (pages.indexOf(x) < 0 && deeper.test(x)) pages.splice(i + 1, 0, x); });
        }
        (got ? found : missing).push(title);
      }
      tail.push('ORDER pages ' + list.join(' '));
      tail.push('ORDER objects ' + (t.names().match(/\b[A-Z][A-Z0-9_]*(?:FIREWALL|HOST|RULE|TASK|SCHE|PARENT|ACL|FILTER)[A-Z0-9_]*(?=\s*=\s*["'])/g) || []).join(' ') + ' ' + (t.names().match(/\b(?:FIREWALL|RULE)\s*=\s*[^,;]+/g) || []).join(' '));
      step('قطع الإنترنت عن جهاز', /^(fw|accessCtrl|parentCtrl|parentalCtrl)\w*\.htm$/i, ['fwRules.htm', 'fwRulesAdv.htm', 'fwLan.htm', 'fwLanAdv.htm', 'fwSche.htm', 'parentCtrl.htm'], 14500, /fw|parent|access|rule/i);
      // Last in the log, whose end is what a long report keeps.
      tail.forEach(function (x) { Lab.log(x); });
      if (!found.length) return { ok: false, text: 'دخلت، لكن لم أجد الأوامر في صفحات الراوتر. لم يتغير شيء. أرسل تقرير الراوتر كاملاً.' };
      return { ok: true, value: 'قرأت طريقة: ' + found.join('، ') + '. لم يتغير شيء.' + (missing.length ? '\nلم أجد: ' + missing.join('، ') : '') + '\nأرسل تقرير الراوتر كاملاً لأكتب أوامره.' };
    }
  },
  {
    // Blocks through the router's own Parental Control time rule (ntwk/timecontrol): a device in a rule
    // reaches the internet only in the rule's time, and stays on the Wi-Fi. The rule here allows one
    // minute a day, 04:00 to 04:01, because the router takes no rule without a time. Rules made by the
    // user are never changed.
    id: 'huawei-block', step: 'الحظر', kind: 'router', devices: /huawei/i, change: true,
    list: function (env) { return this.run(env, true); },
    run: function (env, listOnly) {
      var FROM = '04:00', TO = '04:01', RULES = 'ntwk/timecontrol', one = /^([0-9A-F]{2}:){5}[0-9A-F]{2}$/;
      var DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
      function no(t) { if (listOnly) throw new Error(t); return { ok: false, text: t }; }
      function norm(m) { return String(m || '').toUpperCase().replace(/-/g, ':'); }
      var h = Huawei(env), why = h.login();
      if (why) return no(why);
      try {
        Lab.progress('يقرأ الأجهزة وقواعد الوقت');
        var hosts = h.get('system/HostInfo'), rules = h.get(RULES);
        if (!Array.isArray(hosts) || !Array.isArray(rules)) return no('لم تُقرأ الأجهزة أو قواعد الوقت، ولم يتغير شيء.');
        function macsOf(r) { return (r.Devices || []).map(function (d) { return norm(d.MACAddress); }); }
        function ours(r, mac) { var m = macsOf(r); return m.length === 1 && m[0] === mac && r.DailyFrom === FROM && r.DailyTo === TO; }
        function works(r) { return r.Enable === true || Number(r.Enable) === 1; }
        function blocked(mac) { return rules.some(function (r) { return ours(r, mac) && works(r); }); }
        var me = h.phone();
        var devices = hosts.filter(function (x) { return one.test(norm(x.MACAddress)) && (x.Active === true || x.Active === 1 || blocked(norm(x.MACAddress))); })
          .map(function (x) { return { mac: norm(x.MACAddress), name: String(x.ActualName || x.HostName || '').trim() || 'جهاز ينتهي بـ ' + norm(x.MACAddress).slice(-5), ip: x.IPAddress || '' }; });
        rules.forEach(function (r) { macsOf(r).forEach(function (m, i) {
          if (ours(r, m) && !devices.some(function (d) { return d.mac === m; })) devices.push({ mac: m, name: ((r.DeviceNames || [])[i] || {}).HostName || m, ip: '' });
        }); });
        if (listOnly) return devices.filter(function (d) { return d.mac !== me; }).map(function (d) {
          return { mac: d.mac, name: d.name + (me ? '' : ' (تأكد أنه ليس هاتفك)'), ip: d.ip, blocked: blocked(d.mac) };
        });
        if (!env.mac) return no('اختر الجهاز من «الأجهزة المتصلة والحظر». لم يتغير شيء.');
        var mac = norm(env.mac), d = devices.filter(function (x) { return x.mac === mac; })[0];
        if (!d) return no('لم أجد هذا الجهاز في الراوتر الآن. لم يتغير شيء.');
        var want = env.want || (blocked(mac) ? 'unblock' : 'block');
        function until(test) {
          for (var i = 0; i < 5; i++) {
            Lab.sleep(i ? 2000 : 700);
            var now = h.get(RULES);
            if (Array.isArray(now)) { rules = now; if (test()) return true; }
          }
          return false;
        }
        function said(r) { return 'رد الراوتر: ' + r.code + ' errcode=' + r.o.errcode + ' ' + JSON.stringify(r.o).replace(/"csrf_\w+":"[^"]*",?/g, '').slice(0, 200); }
        function drop() {
          var last = null;
          rules.filter(function (r) { return ours(r, mac); }).forEach(function (r) { last = h.send(RULES, r, 'delete'); });
          return until(function () { return !rules.some(function (r) { return ours(r, mac); }); }) ? null : last;
        }
        if (want === 'unblock') {
          if (!rules.some(function (r) { return ours(r, mac); })) return { ok: true, value: d.name + ' غير محظور من المختبر أصلاً.' };
          Lab.progress('يلغي الحظر');
          var left = drop();
          return left ? no('لم يؤكد الراوتر إلغاء حظر ' + d.name + '. ' + said(left)) : { ok: true, value: 'أُلغي حظر ' + d.name + ' والتأكيد من الراوتر. هل عاد إليه الإنترنت؟' };
        }
        if (mac === me) return no('هذا هو هاتفك نفسه، فلم يُحظر. اختر جهازاً آخر.');
        if (blocked(mac)) return { ok: true, value: d.name + ' محظور أصلاً. هل الإنترنت مقطوع عنه؟' };
        if (rules.some(function (r) { return !ours(r, mac) && macsOf(r).indexOf(mac) >= 0; })) return no('لهذا الجهاز قاعدة وقت أضفتها أنت في «الرقابة الأبوية»، فلن أغيّرها. لم يتغير شيء.');
        if (rules.some(function (r) { return ours(r, mac); }) && drop()) return no('بقيت قاعدة سابقة لهذا الجهاز ولم تُحذف. أعد المحاولة.');
        Lab.progress('يحظر ' + d.name);
        var rule = { ID: '', Enable: 1, TimeMode: 0, DailyFrom: FROM, DailyTo: TO, Devices: [{ MACAddress: mac }], DeviceNames: [{ HostName: d.name }] };
        DAYS.forEach(function (day) { rule[day + 'enable'] = true; });
        var r = h.send(RULES, rule, 'create');
        if (!until(function () { return blocked(mac); })) {
          var half = rules.filter(function (x) { return macsOf(x).indexOf(mac) >= 0; });
          Lab.log('HUAWEI RULE NOW ' + JSON.stringify(half).slice(0, 900));
          half.forEach(function (x) { h.send(RULES, x, 'delete'); });
          return no('لم يؤكد الراوتر الحظر. ' + (half.length ? 'حُذفت القاعدة التي لم تُحفظ كما يجب. ' : 'لم تُحفظ أي قاعدة. ') + said(r) + '. انسخ «تقرير كامل لهذا الراوتر» والصقه في المحادثة.');
        }
        return { ok: true, value: 'قُطع الإنترنت عن ' + d.name + (d.ip ? ' (' + d.ip + ')' : '') + ' والتأكيد من الراوتر، ويبقى متصلاً بالواي فاي. افتح صفحة على ذلك الجهاز: هل انقطع عنه الإنترنت؟' };
      } finally { h.logout(); }
    }
  },
  {
    // The restart button on the router's own home page (home.js) sends service/reboot.cgi with the token
    // alone, no data. The result is told by the router going away, or by its running time starting again.
    id: 'huawei-restart', step: 'إعادة تشغيل', kind: 'router', devices: /huawei/i, change: true,
    run: function (env) {
      var h = Huawei(env), why = h.login(), before = null, r = null, cut = '';
      if (why) return { ok: false, text: why };
      function up() { try { var n = Number(h.get('system/deviceinfo').UpTime); return isNaN(n) ? null : n; } catch (e) { return -1; } }
      before = up();
      Lab.progress('يرسل أمر إعادة التشغيل');
      try { r = h.send('service/reboot.cgi'); } catch (e) { cut = String(e && e.message || e); }
      if (r && (r.code !== 200 || (r.o.errcode && r.o.errcode !== 0) || (r.o.err && r.o.err !== 0))) {
        h.logout();
        return { ok: false, text: 'لم يقبل الراوتر أمر إعادة التشغيل، ولم يتغير شيء: ' + r.code + ' errcode=' + r.o.errcode + ' err=' + r.o.err };
      }
      Lab.progress('ينتظر حتى ينطفئ الراوتر');
      for (var i = 0; i < 20; i++) {
        Lab.sleep(3000);
        var now = up();
        if (now === -1 || (now !== null && before > 0 && now < before)) return { ok: true, value: 'أعاد الراوتر التشغيل. انتظر نحو دقيقتين حتى يعود الواي فاي.' };
      }
      h.logout();
      return { ok: false, text: 'وصل الأمر إلى الراوتر' + (cut ? ' وانقطع الرد (' + cut + ')' : '') + '، لكنه لم يُعد التشغيل خلال دقيقة.' };
    }
  },
  {
    // Asks the router to look for a new version, as its own page does (devices.js: onlineupg, action check).
    // Nothing is installed. The page installs with the same address: action 'update', { UpdateAction: 2,
    // DevId: the DevId of onlinestate }; never tried, no new version was there. The page's update code, and its addresses, go to the log for the next steps.
    id: 'huawei-update', step: 'التحديث', kind: 'router', devices: /huawei/i, change: false,
    run: function (env) {
      var h = Huawei(env), why = h.login();
      if (why) return { ok: false, text: why };
      function text(path) { try { var r = h.page(path); return r.code === 200 ? r.body : ''; } catch (e) { return ''; } }
      try {
        Lab.progress('يقرأ صفحة التحديث في الراوتر');
        var map = text('/js/api.js'), routes = text('/router/router.js'), page = text('/views/upgrade/upgrade.js');
        function address(name) { var m = map.match(new RegExp('\\b' + name + '["\']?\\s*:\\s*["\']([^"\']+)["\']')); return m ? m[1].replace(/^\/?(api\/)?/, '') : ''; }
        var at = address('onlineupg'), state = address('onlinestate'), said = [];
        var now = h.get('system/deviceinfo').SoftwareVersion || '';
        if (at) {
          Lab.progress('يطلب من الراوتر البحث عن تحديث');
          var r = h.send(at, { UpdateAction: 1, DevId: 'all' }, 'check');
          said.push('طلب البحث: ' + r.code + ' errcode=' + r.o.errcode);
        }
        var o = {};
        for (var i = 0; state && i < 8; i++) {
          Lab.sleep(3000);
          o = h.get(state);
          if ((o.UpdateState === 17 && i > 1) || o.UpdateState === 18 || o.missing) break;
        }
        // What the page does with each address, short pieces around every use.
        var seen = [], from = 0, use = /name\s*:\s*['"]onlineupg['"]|UpdateAction|MACRO_ONLINE_(?:UPDATE|CANCLE)\b(?!\s*:)/g, m;
        while ((m = use.exec(page)) && seen.length < 14) if (m.index >= from) { seen.push(page.substr(Math.max(0, m.index - 250), 650).replace(/\s+/g, ' ')); from = m.index + 400; }
        Lab.log('HUAWEI UPDATE ' + seen.join(' || ').slice(0, 6500));
        Lab.log('HUAWEI VIEWS ' + (routes.match(/\/views\/[\w\/]+/g) || []).join(' ').slice(0, 3000));
        Lab.log('HUAWEI MAP ' + (map.match(/["']?\w+["']?\s*:\s*["'][\w\/.?=&]+["']/g) || []).map(function (x) { return x.replace(/["'\s]/g, ''); }).join(' ').slice(0, 7500));
        said.push('الحالة: ' + (state ? o.missing ? 'لا رد ' + o.missing : o.UpdateState : 'عنوانها غير معروف'));
        if (now) said.push('النسخة الحالية: ' + now);
        if (o.UpdateState === 18) return { ok: true, value: 'يوجد تحديث جديد: ' + (o.Version || '') + '. لم يُثبَّت شيء. ' + said.join('، ') };
        if (o.UpdateState === undefined) return { ok: false, text: 'لم تُعرف حالة التحديث. ' + said.join('، ') };
        // The page's own numbers (upgrade/publicData): 17 no new version, 18 a new one, 22 and 30 no answer.
        if (o.UpdateState === 17) return { ok: true, value: 'بحث الراوتر ونسخته هي الأحدث' + (now ? ': ' + now : '') + '. لم يُثبَّت شيء.' };
        return { ok: false, text: 'لم يكتمل البحث عن تحديث، ولم يُثبَّت شيء. ' + said.join('، ') };
      } finally { h.logout(); }
    }
  },
  {
    // The Wi-Fi key comes only by a request of its own (system/pwd), locked with the router's public key.
    // The page's own address list is read as well, to find its restart. The key itself is never shown.
    id: 'huawei-key', step: 'رمز هواوي', kind: 'router', devices: /huawei/i, change: false,
    run: function (env) {
      var h = Huawei(env), why = h.login(), notes = [];
      if (why) return { ok: false, text: why };
      function text(path) { try { var r = h.page(path); return r.code === 200 ? r.body : ''; } catch (e) { return ''; } }
      try {
        Lab.progress('يقرأ قائمة أوامر الراوتر');
        var util = text('/js/util.js'), map = '';
        var tries = ((util.match(/["'][^"'\s]*api(?:\.js)?["']/g) || []).map(function (x) { return x.slice(1, -1).replace(/^\.?\/?/, '/').replace(/(\.js)?$/, '.js'); })).concat(['/js/api.js', '/vuex/api.js', '/lib/api.js', '/js/config/api.js', '/vuex/modules/api.js', '/router/api.js']);
        tries.some(function (p) { var t = text(p); if (/timecontrol|fwmacfilter/.test(t)) { map = t; notes.push('map ' + p); } return map; });
        var pairs = (map.match(/["']?\w+["']?\s*:\s*["'][\w\/.?=&]+["']/g) || []).map(function (x) { return x.replace(/["'\s]/g, ''); });
        var k = h.wifiKey(), got = k.said;
        // Last, so that a long report keeps it.
        Lab.log('HUAWEI MAP ' + notes.join(' ') + ' ' + pairs.length + ' ' + pairs.join(' ').slice(0, 9000));
        var fine = got.some(function (x) { return /✓/.test(x); });
        return fine ? { ok: true, value: 'رمز الشبكة: ' + got.join('، ') + '. لا يُعرض الرمز نفسه هنا. الأوامر المعروفة: ' + pairs.length } : { ok: false, text: 'لم يُقرأ الرمز: ' + got.join('، ') + '. الأوامر المعروفة: ' + pairs.length + '. انسخ «تقرير كامل لهذا الراوتر» والصقه في المحادثة.' };
      } finally { h.logout(); }
    }
  },
  {
    // Reading only: the model, and the router's own orders for what the lab cannot do yet on the older Tenda
    // pages. They are taken from its scripts, so that nothing is guessed when the writing codes are made.
    id: 'tenda-old-orders', step: 'أوامر تيندا القديم', kind: 'router', devices: /tenda(?!\s*(?:(?:rx|tx|be|ex|mx)\d|ac(?:8|19)\b))/i, change: false,
    run: function (env) {
      Lab.progress('يدخل إلى الراوتر');
      var old = OldTenda(env);
      if (!old) return { ok: true, value: 'هذا تيندا من الجيل الجديد، ولا يحتاج هذه القراءة.' };
      if (!old.enter()) return { ok: false, text: old.refused + ' لم يتغير شيء.' };
      old.about();
      // The state that the writing codes will read back.
      var ac6 = /ac6\b/i.test(env.device || '');
      ['getSysTools?modules=remoteWeb,softWare,hasNewSoftVersion', 'getQos?modules=onlineList,blackList', 'getNAT?modules=macFilter'].forEach(function (x) { old.json('/goform/' + x); Lab.sleep(150); });
      Lab.progress('يقرأ ملفات الأوامر');
      var pages = old.pages(ac6 ? ['net-control'] : ['net-control', 'system', 'index', 'advanced']), found = [], missing = [], tail = [];
      // The parts of a script around some words, joined where they touch.
      function near(step, name, words, before, after, most) {
        var code = pages['/js/' + name + '.js'] || '', re = new RegExp(words, 'g'), m, spans = [];
        while ((m = re.exec(code))) {
          var from = Math.max(0, m.index - before), to = Math.min(code.length, m.index + after), last = spans[spans.length - 1];
          if (last && from <= last[1]) last[1] = Math.max(last[1], to); else spans.push([from, to]);
          if (m.index === re.lastIndex) re.lastIndex++;
        }
        // Written another way than expected: the bare word then.
        var word = /"(\w+)"$/.exec(words);
        if (!spans.length && word) return near(step, name, word[1], 200, 500, most);
        if (!spans.length) { if (missing.indexOf(step) < 0) missing.push(step); return; }
        found.push(step);
        var text = spans.map(function (x) { return code.slice(x[0], x[1]); }).join(' ~~ ').replace(/\s+/g, ' ').slice(0, most);
        for (var i = 0; i < text.length; i += 3500) tail.push('ORDER ' + step + ' [' + name + ' ' + code.length + '] ' + text.slice(i, i + 3500));
      }
      // The AC6's other orders are known already (its codes are below).
      if (!ac6) {
        near('الإدارة عن بعد', 'system', 'moduleName="remoteWeb"', 60, 2600, 2660);
        near('التحديث', 'system', 'hasNewSoftVersion|onineUpgradeLogic|getNewSoftVersion', 200, 350, 2600);
        near('التحديث', 'index', 'getNewSoftVersionTimer=setInterval|sysmanage_get_NewSoftVersion', 250, 500, 1800);
        near('الحظر (صفحة MAC)', 'advanced', 'moduleName="macFilter"', 0, 2400, 2400);
      }
      // Every place where the page builds what it sends: its fields are joined by tabs and its lines by \n.
      near('الحظر', 'net-control', 'getSubmitData=|function get\\w*(?:Data|List|Str)\\w*\\(|\\\\t|\\\\n', 250, 1100, ac6 ? 11500 : 7000);
      near('الحظر', 'net-control', 'toggle-off-icon|qosListAccess', 150, 300, 3000);
      // Last in the log, whose end is what a long report keeps.
      tail.forEach(function (t) { Lab.log(t); });
      var head = (old.model ? 'الموديل: ' + old.model : 'الموديل غير مكتوب في صفحات الراوتر.') + (old.version ? '\nنسخة الراوتر: ' + old.version : '');
      if (!found.length) return { ok: false, text: head + '\nدخلت، لكن لم أجد الأوامر في ملفات الراوتر. لم يتغير شيء.', model: old.model };
      return {
        ok: true, model: old.model,
        value: head + '\nقرأت طريقة: ' + found.filter(function (x, i) { return found.indexOf(x) === i; }).join('، ') + '. لم يتغير شيء.' +
          (missing.length ? '\nلم أجد جزءاً من: ' + missing.join('، ') : '') + '\nأرسل تقرير الراوتر كاملاً لأكتب أوامره.'
      };
    }
  },
  {
    // The sign-in and first readings of an AC8. Its pages are of the AC6's or of the AC19's kind, which the home page tells.
    id: 'ac8-read', step: 'فحص سريع', kind: 'router', devices: /tenda\s*ac8\b/i, change: false,
    run: function (env) {
      Lab.progress('يدخل إلى الراوتر');
      var t = TendaAc8(env), why = t.login(), lines = [], flat = [], data = {};
      if (why) return { ok: false, text: why };
      function add(name, value) { lines.push(value || value === 0 ? '✓ ' + name + ': ' + value : '✗ ' + name); }
      Lab.progress('يقرأ الأجهزة والشبكة');
      var files = t.scripts(t.home === 'main' ? ['wrl_ssid_pwd', 'wifi_basic', 'online_list', 'system_status'] : ['status', 'wireless'], 9), code = Object.keys(files).map(function (x) { return files[x]; }).join('\n');
      var asks = (code.match(/goform\/\w+/g) || []).map(function (x) { return x.slice(7); }).filter(function (x, i, a) { return a.indexOf(x) === i; });
      Lab.log('AC8 files ' + Object.keys(files).join(' ') + ', asks ' + asks.join(' '));
      if (asks.indexOf('getStatus') >= 0 || t.home === 'index') data.getStatus = t.json('getStatus?modules=internetStatus,deviceStatistics,systemInfo,wifiBasicCfg');
      if (asks.indexOf('getWifi') >= 0) data.getWifi = t.json('getWifi?modules=wifiBasicCfg');
      ['GetRouterStatus', 'WifiBasicGet', 'GetSystemStatus', 'GetSysStatus', 'getOnlineList'].forEach(function (x) { if (asks.indexOf(x) >= 0 || (x === 'GetRouterStatus' && t.home === 'main')) data[x] = t.json(x); });
      Object.keys(data).forEach(function (x) { Lab.log('AC8 ' + x + ' ' + (data[x] ? t.show(data[x]).slice(0, 2500) : 'no answer')); });
      (function walk(o) { Object.keys(o || {}).forEach(function (k) { if (o[k] && typeof o[k] === 'object') walk(o[k]); else flat.push([k, String(o[k] === null || o[k] === undefined ? '' : o[k])]); }); })(data);
      function each(re) { return flat.filter(function (x) { return re.test(x[0]) && x[1]; }).map(function (x) { return x[1]; }).filter(function (x, i, a) { return a.indexOf(x) === i; }); }
      var count = each(/^(?:clientNum|statusOnlineNumber|onlineNum(?:ber)?)$/i)[0], list = data.getOnlineList;
      add('نوع الراوتر', 'Tenda AC8');
      add('الدخول', 'تم');
      add('عدد المتصلين', /^\d+$/.test(count || '') ? Number(count) : Array.isArray(list) ? list.length : null);
      add('اسم الشبكة', each(/^(?:(?:wrl|wifi|adv_wrl)?_?ssid_?(?:5g|24g|2g)?|wl(?:24|5)gName)$/i).join('، '));
      // Shown on the screen only: the lab hides it wherever it is saved or copied.
      add('رمز الشبكة', each(/^(?:wrl|wifi|wl)_?(?:24g|5g)?_?(?:pwd|password|key)_?(?:5g|24g|2g)?$/i).join('، '));
      // Its own switches say whether it knows TR-069.
      var sw = t.file('/js/libs/macro_config.js').replace(/\s+/g, ' ');
      Lab.log('AC8 switches ' + sw.length + ', TR-069: ' + ((sw + ' ' + code).match(/[^;{}]{0,60}(?:cwmp|tr-?069)[^;{}]{0,60}/gi) || ['no word of it']).slice(0, 8).join(' ~~ '));
      var good = lines.filter(function (x) { return x.charAt(0) === '✓'; }).length;
      return { ok: true, value: 'نجح ' + good + ' من ' + lines.length + '\n' + lines.join('\n') };
    }
  },
  {
    // The F3's own page (wireless.js) saves the name and the key with module "wifiBasicCfg" alone. Everything else in it
    // is sent back as it was read. The change cuts the Wi-Fi, so it is confirmed by a second reading, on the new one.
    id: 'tenda-f3-wifi', step: 'تغيير الاسم والرمز', kind: 'router', devices: /tenda\s*f3\b/i, change: true,
    run: function (env) {
      var KEPT = ' لم يتغير شيء.', want = env.want;
      function no(text) { return { ok: false, text: text }; }
      // Kept under the router's own address. Builds before that kept it under the name that the user gave the router.
      var own = '';
      function one(name) { try { return JSON.parse(Lab.kept(name) || 'null'); } catch (e) { return null; } }
      function kept(name) { return (own && one(own + name)) || one(name); }
      function keep(name, value) { if (own) Lab.keep(own + name, value ? JSON.stringify(value) : null); Lab.keep(name, value ? JSON.stringify(value) : null); }
      function sign(ssid, key) { return Lab.sha256(ssid + '\n' + key); }
      if (env.ssid === undefined) return no('هذا الزر يحتاج نسخة المختبر الجديدة، ففيها خانتا الاسم والرمز.' + KEPT);
      if (!/^(change|verify|restore)$/.test(want || '')) return no('افتح «تغيير اسم الشبكة ورمزها» واكتب الاسم والرمز.' + KEPT);
      if (env.key) Lab.secret(env.key);
      var old = OldTenda(env);
      if (!old) return no('لم تظهر الصفحة المعروفة لهذا الراوتر على هذا العنوان.' + KEPT);
      if (!old.enter()) return no(old.refused + KEPT);
      function read() {
        var o = (old.json('/goform/getWifi?modules=wifiBasicCfg') || {}).wifiBasicCfg;
        if (!o || typeof o.wifiSSID !== 'string' || !o.wifiSSID || !o.wifiSecurityMode || typeof o.wifiPwd !== 'string' || !/^(true|false)$/.test(o.wifiEn) || !/^(true|false)$/.test(o.wifiHideSSID)) return null;
        if (o.wifiPwd.length >= 8) Lab.secret(o.wifiPwd);
        return o;
      }
      var now = read(), id = String((old.read('systemInfo').systemInfo || {}).statusWanMAC || '').toUpperCase().replace(/[^0-9A-F]/g, '');
      if (id.length === 12) own = 'mac:' + id + '|';
      var last = kept('wifi-new'), before = kept('wifi-old');
      if (!now) return no('لم أستطع قراءة إعداد الواي فاي من الراوتر.' + KEPT);
      if (want === 'verify') {
        // Nothing kept: what is still written in the two fields is compared instead.
        if (!last && env.ssid && env.key) last = { ssid: String(env.ssid), sign: sign(String(env.ssid), String(env.key)) };
        if (!last) return no('لا يوجد تغيير محفوظ لهذا الراوتر. اكتب الاسم والرمز في الخانتين ثم اضغط «تأكيد التغيير». اسم الشبكة الآن: ' + now.wifiSSID);
        if (sign(now.wifiSSID, now.wifiPwd) === last.sign) return { ok: true, value: 'تأكد التغيير: قرأت من الراوتر الاسم «' + now.wifiSSID + '»، والرمز مطابق للمطلوب.' };
        return no('لم يُحفظ التغيير كما أُرسل. اسم الشبكة في الراوتر الآن: ' + now.wifiSSID + (now.wifiSSID === last.ssid ? '، والرمز مختلف عن المرسل.' : '.'));
      }
      var ssid = String(env.ssid), key = String(env.key || '');
      if (want === 'restore') {
        if (!before) return no('لا يوجد اسم ورمز قديمان محفوظان لهذا الراوتر. اكتب القديمين في الخانتين واضغط «تغيير».' + KEPT);
        Lab.secret(before.key);
        var other = otherWayBack(env, before);
        if (other) return no(other + KEPT);
        ssid = before.ssid;
        key = before.key;
      }
      if (!ssid.trim() || ssid !== ssid.trim() || unescape(encodeURIComponent(ssid)).length > 32) return no('اسم الشبكة يجب أن يكون من 1 إلى 32 حرفاً (الحرف العربي يُحسب حرفين)، بلا فراغ في أوله أو آخره.' + KEPT);
      if (!/^[\x21-\x7e]{8,63}$/.test(key)) return no('الرمز يجب أن يكون من 8 إلى 63 حرفاً إنجليزياً أو رقماً، بلا فراغات.' + KEPT);
      if (/^none$/i.test(now.wifiSecurityMode)) return no('الشبكة الآن مفتوحة بلا رمز، فلن يعمل الرمز الجديد. فعّل الحماية من صفحة الراوتر أولاً.' + KEPT);
      if (now.wifiEn !== 'true') return no('الواي فاي مطفأ في الراوتر.' + KEPT);
      if (now.wifiSSID === ssid && now.wifiPwd === key) return { ok: true, value: 'هذا هو الاسم والرمز الموجودان الآن.' + KEPT };
      // Written before the order, in case the phone is cut off: the way back, and what to look for afterwards.
      if (now.wifiPwd.length >= 8) keep('wifi-old', { ssid: now.wifiSSID, key: now.wifiPwd });
      keep('wifi-new', { ssid: ssid, sign: sign(ssid, key) });
      function back() { keep('wifi-new', last); keep('wifi-old', before); }
      Lab.progress('يرسل الاسم والرمز');
      var a = null, lost = '';
      // Sent once and never repeated.
      try {
        a = old.post('/goform/setWifi', 'module1=wifiBasicCfg&wifiEn=' + now.wifiEn + '&wifiSSID=' + encodeURIComponent(ssid) + '&wifiSecurityMode=' + encodeURIComponent(now.wifiSecurityMode) +
          '&wifiPwd=' + encodeURIComponent(key) + '&wifiHideSSID=' + now.wifiHideSSID);
      } catch (e) { lost = String(e.message).slice(0, 80); }
      Lab.log('F3 WIFI answer ' + (a ? a.code + ' ' + (a.answer ? 'errCode ' + a.answer.errCode : a.text) : lost));
      if (a && !(a.answer && Number(a.answer.errCode) === 0)) {
        back();
        return no('لم يقبل الراوتر التغيير (' + (a.answer ? 'errCode ' + a.answer.errCode : a.code + ' ' + a.text) + ').');
      }
      var seen = null, out = false;
      // A phone on a cable, or on another band, can still read it back at once.
      for (var i = 0; i < 4 && !out; i++) {
        Lab.sleep(2500);
        try { seen = read(); } catch (e) { out = true; }
        if (seen && sign(seen.wifiSSID, seen.wifiPwd) === sign(ssid, key)) return { ok: true, value: 'تغيّر الاسم إلى «' + ssid + '» مع الرمز الجديد، وقرأت ذلك من الراوتر بعد الحفظ.' };
      }
      var next = ' اتصل الآن بشبكة «' + ssid + '» بالرمز ' + (want === 'restore' ? 'القديم' : 'الجديد') + '، ثم اضغط «تأكيد التغيير».';
      if (lost) return no('أُرسل، بانتظار التأكيد: انقطع الواي فاي قبل وصول الرد، وهذا طبيعي.' + next + ' إذا لم تظهر الشبكة، فابحث عن الاسم السابق.');
      if (!out) return no('قبل الراوتر الأمر، لكن الاسم والرمز لم يتغيرا بعد عند القراءة. انتظر دقيقة ثم اضغط «تأكيد التغيير».');
      return { ok: true, value: 'قبل الراوتر التغيير، وانقطع الواي فاي كما هو متوقع.' + next };
    }
  },
  {
    // The AC6 and the AC8: the same order as the F3's (goform/setWifi), with a second network for 5 GHz. The names of
    // the fields are read from the router's own wireless.js before anything is sent; when they are others, or a key is
    // written in another way, nothing is sent and the script goes to the report. Both networks get one name and key,
    // and the way back gives each its own again.
    id: 'tenda-dual-wifi', step: 'تغيير الاسم والرمز', kind: 'router', devices: /tenda\s*ac(?:6|8)\b/i, change: true,
    run: function (env) {
      var KEPT = ' لم يتغير شيء.', want = env.want, own = '';
      function no(text) { return { ok: false, text: text }; }
      function one(name) { try { return JSON.parse(Lab.kept(name) || 'null'); } catch (e) { return null; } }
      function kept(name) { return (own && one(own + name)) || one(name); }
      function keep(name, value) { if (own) Lab.keep(own + name, value ? JSON.stringify(value) : null); Lab.keep(name, value ? JSON.stringify(value) : null); }
      function sign(w) { return Lab.sha256([w.ssid, w.key, w.ssid5, w.key5].join('\n')); }
      if (env.ssid === undefined) return no('هذا الزر يحتاج نسخة المختبر الجديدة، ففيها خانتا الاسم والرمز.' + KEPT);
      if (!/^(change|verify|restore)$/.test(want || '')) return no('افتح «تغيير اسم الشبكة ورمزها» واكتب الاسم والرمز.' + KEPT);
      if (env.key) Lab.secret(env.key);
      var old = OldTenda(env);
      if (!old) return no('لم تظهر الصفحة المعروفة لهذا الراوتر على هذا العنوان.' + KEPT);
      if (!old.enter()) return no(old.refused + KEPT);
      function read() {
        var o = (old.json('/goform/getWifi?modules=wifiBasicCfg') || {}).wifiBasicCfg;
        if (!o || ['wifiSSID', 'wifiSSID_5G', 'wifiPwd', 'wifiPwd_5G', 'wifiSecurityMode', 'wifiSecurityMode_5G'].some(function (k) { return typeof o[k] !== 'string'; }) || !o.wifiSSID) return null;
        [o.wifiPwd, o.wifiPwd_5G].forEach(function (k) { if (k.length >= 8) Lab.secret(k); });
        return o;
      }
      function pair(o) { return { ssid: o.wifiSSID, key: o.wifiPwd, ssid5: o.wifiSSID_5G, key5: o.wifiPwd_5G }; }
      function names(w) { return w.ssid === w.ssid5 ? '«' + w.ssid + '»' : '«' + w.ssid + '» و«' + w.ssid5 + '» (5G)'; }
      var now = read(), id = String((old.read('systemInfo').systemInfo || {}).statusWanMAC || '').toUpperCase().replace(/[^0-9A-F]/g, '');
      if (id.length === 12 && !/^0+$/.test(id)) own = 'mac:' + id + '|';
      var last = kept('wifi-new'), before = kept('wifi-old');
      if (!now) return no('لم أستطع قراءة إعداد الواي فاي من الراوتر.' + KEPT);
      if (want === 'verify') {
        if (!last && env.ssid && env.key) { var typed = { ssid: String(env.ssid), key: String(env.key), ssid5: String(env.ssid), key5: String(env.key) }; last = { ssid: typed.ssid, sign: sign(typed) }; }
        if (!last) return no('لا يوجد تغيير محفوظ لهذا الراوتر. اكتب الاسم والرمز في الخانتين ثم اضغط «تأكيد التغيير». اسم الشبكة الآن: ' + names(pair(now)));
        if (sign(pair(now)) === last.sign) return { ok: true, value: 'تأكد التغيير: قرأت من الراوتر الاسم ' + names(pair(now)) + '، والرمز مطابق للمطلوب في الشبكتين.' };
        return no('لم يُحفظ التغيير كما أُرسل. في الراوتر الآن: ' + names(pair(now)) + '. المطلوب كان «' + last.ssid + '».');
      }
      var to = { ssid: String(env.ssid), key: String(env.key || ''), ssid5: String(env.ssid), key5: String(env.key || '') };
      if (want === 'restore') {
        if (!before || !before.ssid5) return no('لا يوجد اسم ورمز قديمان محفوظان لهذا الراوتر. اكتب القديمين في الخانتين واضغط «تغيير».' + KEPT);
        to = before;
        Lab.secret(to.key);
        Lab.secret(to.key5);
        var other = otherWayBack(env, before);
        if (other) return no(other + KEPT);
      }
      if ([to.ssid, to.ssid5].some(function (x) { return !x.trim() || x !== x.trim() || unescape(encodeURIComponent(x)).length > 32; })) return no('اسم الشبكة يجب أن يكون من 1 إلى 32 حرفاً (الحرف العربي يُحسب حرفين)، بلا فراغ في أوله أو آخره.' + KEPT);
      if ([to.key, to.key5].some(function (x) { return !/^[\x21-\x7e]{8,63}$/.test(x); })) return no('الرمز يجب أن يكون من 8 إلى 63 حرفاً إنجليزياً أو رقماً، بلا فراغات.' + KEPT);
      if (/^none$/i.test(now.wifiSecurityMode) || /^none$/i.test(now.wifiSecurityMode_5G)) return no('إحدى الشبكتين مفتوحة الآن بلا رمز. فعّل الحماية من صفحة الراوتر أولاً.' + KEPT);
      if (now.wifiEn !== 'true' || now.wifiTotalEn === 'false') return no('الواي فاي مطفأ في الراوتر.' + KEPT);
      if (sign(pair(now)) === sign(to)) return { ok: true, value: 'هذا هو الاسم والرمز الموجودان الآن.' + KEPT };

      Lab.progress('يتأكد من طريقة الحفظ في صفحة الراوتر');
      var t = /ac8\b/i.test(env.device || '') ? TendaAc8(env) : null, script = '';
      try { script = ((t && t.file('/js/wireless.js')) || old.file('/js/wireless.js') || '').replace(/\s+/g, ' '); } catch (e) { Lab.log('DUAL WIFI script ' + e.message); }
      // The module of the names and keys: from its own name to the end of what it sends.
      var at = script.search(/moduleName\s*=\s*["']wifiBasicCfg["']/), start = at < 0 ? -1 : script.indexOf('getSubmitData', at), next = at < 0 ? -1 : script.slice(at + 30).search(/moduleName\s*=\s*["']/), fields = null, doubt = '';
      if (start >= 0 && next >= 0 && start > at + 30 + next) start = -1;
      if (start >= 0) {
        var open = script.indexOf('{', script.indexOf('data', start)), deep = 0, end = open, quote = '', parts = [], piece = '';
        for (; end >= 0 && end < script.length; end++) {
          var c = script.charAt(end);
          if (quote) { if (c === quote && script.charAt(end - 1) !== '\\') quote = ''; } else if (c === '"' || c === "'") quote = c;
          else if (/[{(\[]/.test(c)) { if (deep++ === 0) continue; } else if (/[})\]]/.test(c)) { if (--deep === 0) { parts.push(piece); break; } }
          else if (c === ',' && deep === 1) { parts.push(piece); piece = ''; continue; }
          piece += c;
        }
        fields = [];
        parts.forEach(function (x) { var m = /^\s*["']?(\w+)["']?\s*:\s*([\s\S]+)$/.exec(x); if (m) fields.push([m[1], m[2].trim()]); else if (x.trim()) doubt = doubt || 'جزء غير مفهوم'; });
        // What is done to the fields afterwards must be a copy at most, never another way of writing the key.
        var rest = script.slice(end + 1, end + 1500), stop = rest.search(/return\s+[\w.]*objToString\s*\(/);
        if (stop < 0) doubt = doubt || 'نهاية الإرسال غير معروفة'; else if (/encode(?!URI)|encrypt|md5|sha\d|aes|base64|\+=/i.test(rest.slice(0, stop))) doubt = doubt || 'ترميز بعد الجمع';
      }
      var give = { wifiSSID: to.ssid, wifiSSID_5G: to.ssid5, wifiPwd: to.key, wifiPwd_5G: to.key5 }, body = [], has = {};
      if (!fields || !fields.length) doubt = doubt || 'لم أجد خانات الإرسال';
      (fields || []).forEach(function (f) {
        var k = f[0];
        has[k] = 1;
        if (/^module\d+$/.test(k)) { if (!/moduleName|wifiBasicCfg/.test(f[1])) doubt = doubt || k; body.push(k + '=wifiBasicCfg'); return; }
        if (give[k] !== undefined) { if (!/^\$\(\s*["'][^"']+["']\s*\)\.val\(\)$/.test(f[1])) doubt = doubt || k + ' يُكتب بطريقة أخرى'; body.push(k + '=' + encodeURIComponent(give[k])); return; }
        if (!/^(?:wifi(?:En|HideSSID|SecurityMode)(?:_5G)?|wifiTotalEn|doubleBandUnityEnable|HasDoubleBandUnity)$/.test(k) || typeof now[k] !== 'string') { doubt = doubt || 'خانة غير معروفة: ' + k; return; }
        body.push(k + '=' + encodeURIComponent(now[k]));
      });
      ['module1', 'wifiSSID', 'wifiSSID_5G', 'wifiPwd', 'wifiPwd_5G', 'wifiEn', 'wifiSecurityMode', 'wifiSecurityMode_5G'].forEach(function (k) { if (!has[k]) doubt = doubt || 'خانة ناقصة: ' + k; });
      function show() { var code = readable(at < 0 ? script : script.slice(Math.max(0, at - 200), at + 9000)); for (var i = 0; i < Math.min(code.length, 10500); i += 3500) Lab.log('DUAL WIFI script ' + code.slice(i, i + 3500)); Lab.log('DUAL WIFI fields ' + (fields || []).map(function (f) { return f[0]; }).join(' ') + ' | ' + doubt); }
      show();
      if (doubt) return no('طريقة الحفظ في هذا الراوتر مختلفة عن المعروفة (' + doubt + '). لم أرسل شيئاً ولم يتغير شيء. أرسل تقرير الراوتر كاملاً، ففيه الطريقة.');

      // Written before the order, in case the phone is cut off: the way back, and what to look for afterwards.
      keep('wifi-old', pair(now));
      keep('wifi-new', { ssid: to.ssid, sign: sign(to) });
      Lab.progress('يرسل الاسم والرمز');
      var a = null, lost = '';
      // Sent once and never repeated.
      try { a = old.post('/goform/setWifi', body.join('&')); } catch (e) { lost = String(e.message).slice(0, 80); }
      Lab.log('DUAL WIFI answer ' + (a ? a.code + ' ' + (a.answer ? 'errCode ' + a.answer.errCode : a.text) : lost));
      if (a && !(a.answer && Number(a.answer.errCode) === 0)) {
        keep('wifi-new', last);
        keep('wifi-old', before);
        return no('لم يقبل الراوتر التغيير (' + (a.answer ? 'errCode ' + a.answer.errCode : a.code + ' ' + a.text) + ').');
      }
      var seen = null, out = false;
      for (var i = 0; i < 4 && !out; i++) {
        Lab.sleep(2500);
        try { seen = read(); } catch (e) { out = true; }
        if (seen && sign(pair(seen)) === sign(to)) return { ok: true, value: 'تغيّر الاسم إلى ' + names(to) + ' مع الرمز المطلوب، وقرأت ذلك من الراوتر بعد الحفظ.' };
      }
      var then = ' اتصل الآن بشبكة ' + names(to) + ' بالرمز ' + (want === 'restore' ? 'القديم' : 'الجديد') + '، ثم اضغط «تأكيد التغيير».';
      if (lost) return no('أُرسل، بانتظار التأكيد: انقطع الواي فاي قبل وصول الرد، وهذا طبيعي.' + then + ' إذا لم تظهر الشبكة، فابحث عن الاسم السابق.');
      if (!out) return no('قبل الراوتر الأمر، لكن الاسم والرمز لم يتغيرا بعد عند القراءة. انتظر دقيقة ثم اضغط «تأكيد التغيير».');
      return { ok: true, value: 'قبل الراوتر التغيير، وانقطع الواي فاي كما هو متوقع.' + then };
    }
  },
  {
    // The AC19's own wireless_ssid.js: one form, goform/WifiBasicSet, with both networks in it. Everything but the names
    // and the keys goes back as it was read. With "doubleBand" on, its page sends the first network's values for both.
    id: 'ac19-wifi', step: 'تغيير الاسم والرمز', kind: 'router', devices: /tenda\s*ac19\b/i, change: true,
    run: function (env) {
      var KEPT = ' لم يتغير شيء.', want = env.want, own = '';
      function no(text) { return { ok: false, text: text }; }
      function one(name) { try { return JSON.parse(Lab.kept(name) || 'null'); } catch (e) { return null; } }
      function kept(name) { return (own && one(own + name)) || one(name); }
      function keep(name, value) { if (own) Lab.keep(own + name, value ? JSON.stringify(value) : null); Lab.keep(name, value ? JSON.stringify(value) : null); }
      function sign(w) { return Lab.sha256([w.ssid, w.key, w.ssid5, w.key5].join('\n')); }
      if (env.ssid === undefined) return no('هذا الزر يحتاج نسخة المختبر الجديدة، ففيها خانتا الاسم والرمز.' + KEPT);
      if (!/^(change|verify|restore)$/.test(want || '')) return no('افتح «تغيير اسم الشبكة ورمزها» واكتب الاسم والرمز.' + KEPT);
      if (env.key) Lab.secret(env.key);
      var t = TendaMaster(env), why = t.login();
      if (why) return no(why + KEPT);
      function low(x) { return x.toLowerCase(); }
      var FIELDS = ['doubleBand', 'wrlEn', 'wrlEn_5g', 'security', 'security_5g', 'ssid', 'ssid_5g', 'hideSsid', 'hideSsid_5g', 'wrlPwd', 'wrlPwd_5g'];
      function read() {
        var o = t.json('WifiBasicGet');
        if (!o || FIELDS.some(function (k) { return typeof o[k] !== 'string'; }) || !o.ssid || ['doubleBand', 'wrlEn', 'wrlEn_5g', 'hideSsid', 'hideSsid_5g'].some(function (k) { return !/^[01]$/.test(o[k]); })) return null;
        [o.wrlPwd, o.wrlPwd_5g].forEach(function (k) { if (k.length >= 8) Lab.secret(k); });
        return o;
      }
      function pair(o) { var both = o.doubleBand === '1'; return { ssid: o.ssid, key: o.wrlPwd, ssid5: both ? o.ssid : o.ssid_5g, key5: both ? o.wrlPwd : o.wrlPwd_5g }; }
      function names(w) { return w.ssid === w.ssid5 ? '«' + w.ssid + '»' : '«' + w.ssid + '» و«' + w.ssid5 + '» (5G)'; }
      var now = read(), id = String((t.json('GetRouterStatus') || {}).lanMAC || '').toUpperCase().replace(/[^0-9A-F]/g, '');
      if (id.length === 12 && !/^0+$/.test(id)) own = 'mac:' + id + '|';
      var last = kept('wifi-new'), before = kept('wifi-old');
      if (!now) return no('لم أستطع قراءة إعداد الواي فاي من الراوتر.' + KEPT);
      if (want === 'verify') {
        if (!last && env.ssid && env.key) { var typed = { ssid: String(env.ssid), key: String(env.key), ssid5: String(env.ssid), key5: String(env.key) }; last = { ssid: typed.ssid, sign: sign(typed) }; }
        if (!last) return no('لا يوجد تغيير محفوظ لهذا الراوتر. اكتب الاسم والرمز في الخانتين ثم اضغط «تأكيد التغيير». اسم الشبكة الآن: ' + names(pair(now)));
        if (sign(pair(now)) === last.sign) return { ok: true, value: 'تأكد التغيير: قرأت من الراوتر الاسم ' + names(pair(now)) + '، والرمز مطابق للمطلوب في الشبكتين.' };
        return no('لم يُحفظ التغيير كما أُرسل. في الراوتر الآن: ' + names(pair(now)) + '. المطلوب كان «' + last.ssid + '».');
      }
      var to = { ssid: String(env.ssid), key: String(env.key || ''), ssid5: String(env.ssid), key5: String(env.key || '') };
      if (want === 'restore') {
        if (!before || !before.ssid5) return no('لا يوجد اسم ورمز قديمان محفوظان لهذا الراوتر. اكتب القديمين في الخانتين واضغط «تغيير».' + KEPT);
        to = before;
        Lab.secret(to.key);
        Lab.secret(to.key5);
        var other = otherWayBack(env, before);
        if (other) return no(other + KEPT);
      }
      if ([to.ssid, to.ssid5].some(function (x) { return !x.trim() || x !== x.trim() || unescape(encodeURIComponent(x)).length > 32; })) return no('اسم الشبكة يجب أن يكون من 1 إلى 32 حرفاً (الحرف العربي يُحسب حرفين)، بلا فراغ في أوله أو آخره.' + KEPT);
      if ([to.key, to.key5].some(function (x) { return !/^[\x21-\x7e]{8,63}$/.test(x); })) return no('الرمز يجب أن يكون من 8 إلى 63 حرفاً إنجليزياً أو رقماً، بلا فراغات.' + KEPT);
      if (/^none$/i.test(now.security) || (now.doubleBand !== '1' && /^none$/i.test(now.security_5g))) return no('إحدى الشبكتين مفتوحة الآن بلا رمز. فعّل الحماية من صفحة الراوتر أولاً.' + KEPT);
      if (now.wrlEn !== '1') return no('الواي فاي مطفأ في الراوتر.' + KEPT);
      if (now.doubleBand === '1' && (to.ssid !== to.ssid5 || to.key !== to.key5)) return no('النطاقان مدموجان الآن باسم واحد، والمحفوظ اسمان مختلفان. افصلهما من صفحة الراوتر أولاً.' + KEPT);
      if (sign(pair(now)) === sign(to)) return { ok: true, value: 'هذا هو الاسم والرمز الموجودان الآن.' + KEPT };

      Lab.progress('يتأكد من طريقة الحفظ في صفحة الراوتر');
      var script = t.file('/js/wireless_ssid.js').replace(/\s+/g, ' '), part = (/var dataObj = \{([\s\S]*?)\}\s*,\s*dataStr/.exec(script) || [])[1] || '', doubt = '';
      var found = (part.match(/"[a-z]\w*"\s*:/gi) || []).map(function (x) { return x.replace(/\W/g, ''); });
      if (!/setUrl\s*:\s*"goform\/WifiBasicSet"/.test(script)) doubt = 'عنوان الحفظ مختلف';
      // Its names are sent as the script writes them; capital letters may differ from those of the reading.
      else if (found.map(low).sort().join() !== FIELDS.map(low).sort().join()) doubt = 'الخانات مختلفة';
      else if (['ssid', 'ssid_5g', 'wrlPwd', 'wrlPwd_5g'].some(function (k) { return !new RegExp('"' + k + '"\\s*:\\s*\\$\\("#' + k + '"\\)\\.val\\(\\)', 'i').test(part); })) doubt = 'الاسم أو الرمز يُكتب بطريقة أخرى';
      if (doubt) {
        Lab.log('AC19 WIFI script ' + readable(script).slice(0, 3800));
        return no('طريقة الحفظ في هذا الراوتر مختلفة عن المعروفة (' + doubt + '). لم أرسل شيئاً ولم يتغير شيء. أرسل تقرير الراوتر كاملاً، ففيه الطريقة.');
      }
      var give = {}, real = {};
      FIELDS.forEach(function (k) { give[k] = now[k]; real[low(k)] = k; });
      give.ssid = to.ssid; give.wrlPwd = to.key; give.ssid_5g = to.ssid5; give.wrlPwd_5g = to.key5;
      if (give.doubleBand === '1') FIELDS.forEach(function (k) { give[k] = give[k.replace('_5g', '')]; });

      // Written before the order, in case the phone is cut off: the way back, and what to look for afterwards.
      keep('wifi-old', pair(now));
      keep('wifi-new', { ssid: to.ssid, sign: sign(to) });
      Lab.progress('يرسل الاسم والرمز');
      var a = null, lost = '';
      // Sent once and never repeated.
      try { a = t.send('WifiBasicSet', found.map(function (k) { return k + '=' + encodeURIComponent(give[real[low(k)]]); }).join('&')); } catch (e) { lost = String(e.message).slice(0, 80); Lab.log('AC19 WIFI answer ' + lost); }
      if (a && a.err !== 0) {
        keep('wifi-new', last);
        keep('wifi-old', before);
        return no('لم يقبل الراوتر التغيير (' + (a.err === null ? a.code : 'errCode ' + a.err) + ').');
      }
      var seen = null, out = false;
      for (var i = 0; i < 4 && !out; i++) {
        Lab.sleep(2500);
        try { seen = read(); } catch (e) { out = true; }
        if (seen && sign(pair(seen)) === sign(to)) return { ok: true, value: 'تغيّر الاسم إلى ' + names(to) + ' مع الرمز المطلوب، وقرأت ذلك من الراوتر بعد الحفظ.' };
      }
      var then = ' اتصل الآن بشبكة ' + names(to) + ' بالرمز ' + (want === 'restore' ? 'القديم' : 'الجديد') + '، ثم اضغط «تأكيد التغيير».';
      if (lost) return no('أُرسل، بانتظار التأكيد: انقطع الواي فاي قبل وصول الرد، وهذا طبيعي.' + then + ' إذا لم تظهر الشبكة، فابحث عن الاسم السابق.');
      if (!out) return no('قبل الراوتر الأمر، لكن الاسم والرمز لم يتغيرا بعد عند القراءة. انتظر دقيقة ثم اضغط «تأكيد التغيير».');
      return { ok: true, value: 'قبل الراوتر التغيير، وانقطع الواي فاي كما هو متوقع.' + then };
    }
  },
  {
    // The WR845N writes the name (wlBasic.htm) and the key (wlSec.htm) into one object, LAN_WLAN. Both go in one order
    // here, with the security fields as wlSec.htm sends them, so that the Wi-Fi does not go between the two. Its files
    // also name a 5 GHz network that this model does not have; it is off and is left alone.
    id: 'wr845n-wifi', step: 'تغيير الاسم والرمز', kind: 'router', devices: /wr845n/i, change: true,
    run: function (env) {
      var KEPT = ' لم يتغير شيء.', want = env.want, own = '';
      function no(text) { return { ok: false, text: text }; }
      function one(name) { try { return JSON.parse(Lab.kept(name) || 'null'); } catch (e) { return null; } }
      function kept(name) { return (own && one(own + name)) || one(name); }
      function keep(name, value) { if (own) Lab.keep(own + name, value ? JSON.stringify(value) : null); Lab.keep(name, value ? JSON.stringify(value) : null); }
      function sign(ssid, key) { return Lab.sha256(ssid + '\n' + key); }
      if (env.ssid === undefined) return no('هذا الزر يحتاج نسخة المختبر الجديدة، ففيها خانتا الاسم والرمز.' + KEPT);
      if (!/^(change|verify|restore)$/.test(want || '')) return no('افتح «تغيير اسم الشبكة ورمزها» واكتب الاسم والرمز.' + KEPT);
      if (env.key) Lab.secret(env.key);
      var t = TpCgi(env), why = t.login();
      if (why) return no(why + KEPT);
      function read() {
        var all = t.ask(5, 'LAN_WLAN', ['name', 'enable', 'SSID', 'beaconType', 'WPAAuthenticationMode', 'WPAEncryptionModes', 'IEEE11iAuthenticationMode', 'IEEE11iEncryptionModes', 'X_TP_PreSharedKey', 'X_TP_GroupKeyUpdateInterval']);
        return all && all.length ? all.filter(function (x) { return x.enable === '1'; }) : null;
      }
      var on = read();
      if (!on) return no('لم أستطع قراءة إعداد الواي فاي من الراوتر.' + KEPT);
      if (!on.length) return no('الواي فاي مطفأ في الراوتر.' + KEPT);
      if (on.length > 1) return no('في هذا الراوتر أكثر من شبكة تعمل، وهذا غير معروف لموديله. أرسل تقرير الراوتر كاملاً.' + KEPT);
      var now = on[0];
      if (!now.SSID || now.X_TP_PreSharedKey === undefined) return no('لم أستطع قراءة اسم الشبكة ورمزها من الراوتر.' + KEPT);
      var mark = t.ask(1, 'LAN_WLAN', ['BSSID'], null, now.stack), id = String(((mark || [])[0] || {}).BSSID || '').toUpperCase().replace(/[^0-9A-F]/g, '');
      if (id.length === 12 && !/^0+$/.test(id)) own = 'mac:' + id + '|';
      var last = kept('wifi-new'), before = kept('wifi-old');
      if (want === 'verify') {
        if (!last && env.ssid && env.key) last = { ssid: String(env.ssid), sign: sign(String(env.ssid), String(env.key)) };
        if (!last) return no('لا يوجد تغيير محفوظ لهذا الراوتر. اكتب الاسم والرمز في الخانتين ثم اضغط «تأكيد التغيير». اسم الشبكة الآن: ' + now.SSID);
        if (sign(now.SSID, now.X_TP_PreSharedKey) === last.sign) return { ok: true, value: 'تأكد التغيير: قرأت من الراوتر الاسم «' + now.SSID + '»، والرمز مطابق للمطلوب.' };
        return no('لم يُحفظ التغيير كما أُرسل. اسم الشبكة في الراوتر الآن: ' + now.SSID + (now.SSID === last.ssid ? '، والرمز مختلف عن المرسل.' : '.'));
      }
      var ssid = String(env.ssid), key = String(env.key || '');
      if (want === 'restore') {
        if (!before) return no('لا يوجد اسم ورمز قديمان محفوظان لهذا الراوتر. اكتب القديمين في الخانتين واضغط «تغيير».' + KEPT);
        Lab.secret(before.key);
        var other = otherWayBack(env, before);
        if (other) return no(other + KEPT);
        ssid = before.ssid;
        key = before.key;
      }
      if (!ssid.trim() || ssid !== ssid.trim() || /[\r\n]/.test(ssid) || unescape(encodeURIComponent(ssid)).length > 32) return no('اسم الشبكة يجب أن يكون من 1 إلى 32 حرفاً (الحرف العربي يُحسب حرفين)، بلا فراغ في أوله أو آخره.' + KEPT);
      if (!/^[\x21-\x7e]{8,63}$/.test(key)) return no('الرمز يجب أن يكون من 8 إلى 63 حرفاً إنجليزياً أو رقماً، بلا فراغات.' + KEPT);
      var wpa = /^WPA/.test(now.beaconType), wpa2 = /11i$/.test(now.beaconType), PSK = 'PSKAuthentication';
      if (!/^(WPA|11i|WPAand11i)$/.test(now.beaconType) || (wpa && now.WPAAuthenticationMode !== PSK) || (wpa2 && now.IEEE11iAuthenticationMode !== PSK)) return no('حماية الشبكة الآن ليست برمز WPA عادي (' + now.beaconType + '). اخترها من صفحة الراوتر أولاً.' + KEPT);
      if (now.SSID === ssid && now.X_TP_PreSharedKey === key) return { ok: true, value: 'هذا هو الاسم والرمز الموجودان الآن.' + KEPT };
      var page = t.get('/main/wlSec.htm') || t.get('/wlSec.htm');
      if (!/"X_TP_PreSharedKey="\s*\+\s*\$\.id\("\w+"\)\.value/.test(page)) return no('صفحة الحماية في هذا الراوتر تكتب الرمز بطريقة أخرى، فلم أرسل شيئاً. أرسل تقرير الراوتر كاملاً.' + KEPT);
      var fields = ['SSID=' + ssid, 'BeaconType=' + now.beaconType];
      if (wpa) fields.push('WPAAuthenticationMode=' + PSK, 'WPAEncryptionModes=' + now.WPAEncryptionModes);
      if (wpa2) fields.push('IEEE11iAuthenticationMode=' + PSK, 'IEEE11iEncryptionModes=' + now.IEEE11iEncryptionModes);
      fields.push('X_TP_PreSharedKey=' + key, 'X_TP_GroupKeyUpdateInterval=' + (now.X_TP_GroupKeyUpdateInterval || '0'));

      // Written before the order, in case the phone is cut off: the way back, and what to look for afterwards.
      if (now.X_TP_PreSharedKey.length >= 8) keep('wifi-old', { ssid: now.SSID, key: now.X_TP_PreSharedKey });
      keep('wifi-new', { ssid: ssid, sign: sign(ssid, key) });
      Lab.progress('يرسل الاسم والرمز');
      var said = null, lost = '';
      // Sent once and never repeated.
      // Signing out goes with it: afterwards the phone has another address, and the router would still hold this sign-in.
      var orders = [[2, 'LAN_WLAN', fields, now.stack]];
      if (t.way()) orders.push([8, t.way(), []]);
      try { said = t.send(orders); } catch (e) { lost = String(e.message).slice(0, 80); }
      Lab.log('WR845N WIFI answer ' + (lost || said));
      var seen = null, out = false;
      for (var i = 0; i < 4 && !out; i++) {
        Lab.sleep(2500);
        try {
          var rows = read();
          // Signed out with the order, and still connected: a new sign-in to read it back, only once it is clear that the Wi-Fi stays.
          if (!rows && !lost && orders.length > 1 && (i === 3 || said !== 0) && !t.login()) rows = read();
          seen = (rows || [])[0] || seen;
        } catch (e) { out = true; }
        if (seen && seen.SSID === ssid && seen.X_TP_PreSharedKey === key) return { ok: true, value: 'تغيّر الاسم إلى «' + ssid + '» مع الرمز المطلوب، وقرأت ذلك من الراوتر بعد الحفظ.' };
        if (!lost && said !== 0) break;
      }
      // Turned down, and read back as it was: what was kept before stays.
      if (!lost && said !== 0) {
        if (seen && seen.SSID === now.SSID && seen.X_TP_PreSharedKey === now.X_TP_PreSharedKey) {
          keep('wifi-new', last);
          keep('wifi-old', before);
          return no('لم يقبل الراوتر التغيير (' + said + ')، وبقي الاسم والرمز كما كانا.');
        }
        return no('رد الراوتر بخطأ (' + said + ')، ولم أتأكد من حالته. اضغط «تأكيد التغيير» بعد دقيقة.');
      }
      var then = ' اتصل الآن بشبكة «' + ssid + '» بالرمز ' + (want === 'restore' ? 'القديم' : 'الجديد') + '، ثم اضغط «تأكيد التغيير».';
      if (lost) return no('أُرسل، بانتظار التأكيد: انقطع الواي فاي قبل وصول الرد، وهذا طبيعي.' + then + ' إذا لم تظهر الشبكة، فابحث عن الاسم السابق.');
      if (!out) return no('قبل الراوتر الأمر، لكن الاسم والرمز لم يتغيرا بعد عند القراءة. انتظر دقيقة ثم اضغط «تأكيد التغيير».');
      return { ok: true, value: 'قبل الراوتر التغيير، وانقطع الواي فاي كما هو متوقع.' + then };
    }
  },
  {
    // Does the router itself keep hours for one device, so that they hold while the parent's phone is away? Reading
    // only. It runs with every sign-in and reading, so each report tells; how the hours are written goes to the log.
    id: 'time-way', step: 'وقت الاتصال في الراوتر', kind: 'router', devices: /tenda|archer|\bc6\b|c80|wr845n|wr940n|huawei/i, change: false,
    run: function (env) {
      var d = env.device || '', tail = [], KEPT = ' لم يتغير شيء.';
      function no(text) { finish(); return { ok: false, text: text + KEPT }; }
      function yes(where) { finish(); return { ok: true, value: 'موجود (' + where + ')' }; }
      function none() { finish(); return { ok: true, value: 'غير موجود في هذا الراوتر' }; }
      // Last in the log, whose end is what a long report keeps.
      function finish() { tail.forEach(function (x) { Lab.log(x); }); }
      function put(name, code) { code = readable(code); for (var i = 0; i < code.length; i += 3500) tail.push('TIME ' + name + ' ' + code.slice(i, i + 3500)); }
      // The parts of a script around some words, joined where they touch.
      function near(name, code, words, before, after, most) {
        var re = new RegExp(words, 'g'), m, spans = [];
        code = String(code || '').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\s+/g, ' ');
        while ((m = re.exec(code))) {
          if (!m[0]) { re.lastIndex++; continue; }
          var from = Math.max(0, m.index - before), to = Math.min(code.length, m.index + after), last = spans[spans.length - 1];
          if (last && from <= last[1]) last[1] = Math.max(last[1], to); else spans.push([from, to]);
        }
        if (spans.length) put('[' + name + ' ' + code.length + ']', spans.map(function (x) { return code.slice(x[0], x[1]); }).join(' ~~ ').slice(0, most));
        return spans.length;
      }
      // What the router holds now, without the names, addresses and sites of the family's devices.
      function state(name, o) {
        tail.push('TIME now ' + name + ' ' + (o ? JSON.stringify(o, function (k, v) { return v && typeof v !== 'object' && /name|remark|mac|url|site|host|brand|pwd|pass|key/i.test(k) ? '*' : v; }).slice(0, 2500) : 'no answer'));
      }
      Lab.progress('يبحث عن وقت الاتصال في الراوتر');

      if (/huawei/i.test(d)) {
        var h = Huawei(env), not = h.login();
        if (not) return no(not);
        try {
          var rules = h.get('ntwk/timecontrol');
          state('timecontrol', rules);
          near('parentcontrol.js', h.page('/views/parentcontrol/parentcontrol.js').body, 'DailyFrom|timecontrol', 300, 900, 6000);
          return Array.isArray(rules) ? yes('قاعدة الوقت') : no('لم أستطع قراءة قاعدة الوقت.');
        } finally { h.logout(); }
      }

      if (/wr845n/i.test(d)) {
        var t = TpCgi(env), why = t.login();
        if (why) return no(why);
        var plan = t.ask(5, 'TASK_SCHEDULE', ['entryName', 'isParentCtrl']), edit = t.script(t.get('/main/fwScheEdit.htm'));
        state('TASK_SCHEDULE', plan);
        put('[fwScheEdit.htm ' + edit.length + ']', edit.slice(0, 7000));
        return plan && /TASK_SCHEDULE/.test(edit) ? yes('جدول مع قاعدة الحظر') : plan || edit ? no('وجدت جزءاً من الجدول فقط. أرسل تقرير الراوتر كاملاً.') : no('لم أستطع قراءة صفحة الوقت من الراوتر.');
      }

      if (/wr940n/i.test(d)) {
        var list = Lab.tplink('AccessCtrlTimeSchedRpm.htm') || '', add = Lab.tplink('AccessCtrlTimeSchedRpm.htm?Add=Add&Page=1') || '';
        near('AccessCtrlTimeSchedRpm.htm', list, 'timeSched\\w*|time_sched\\w*|sched\\w*_param', 20, 300, 2000);
        put('[form ' + add.length + ']', (add.match(/<(?:input|select|option)\b[^>]*>/gi) || []).join(' ').slice(0, 5000));
        near('form script', (add.match(/<script\b[^>]*>[\s\S]*?<\/script>/gi) || []).join(' '), 'function \\w+|new Array', 0, 500, 5000);
        return /<(?:input|select)\b[^>]*(?:time|day|sched)/i.test(add) ? yes('جدول مع قاعدة الحظر') : list ? no('ظهرت صفحة الجدول بلا خاناتها. أرسل تقرير الراوتر كاملاً.') : no('لم أستطع قراءة صفحة الوقت من الراوتر.');
      }

      if (/archer|\bc6\b|c80/i.test(d)) {
        var text = Lab.c80('55|1,0,0');
        if (!/^0+\s/.test(text)) return no('لم أستطع قراءة الرقابة الأبوية من الراوتر (' + text.slice(0, 5) + ').');
        // The first profile is enough to see the fields.
        tail.push('TIME now block 55: ' + text.split(/\r?\n/).filter(function (l) { return !/^\w+ [1-9]\d*( |$)/.test(l); }).map(function (l) { return /^(rName|cName|cMac|website)/.test(l) ? l.split(' ')[0] + ' *' : l; }).join(' | ').slice(0, 2500));
        ['/js/su/frame1.js', '/js/su/frame2.js', '/js/app/url.js'].forEach(function (x) {
          var a = { body: '' };
          try { a = Lab.http('GET', 'http://' + env.host + x, { 'Referer': 'http://' + env.host + '/' }); } catch (e) { }
          near(x, a.body, '\\w*[bB]ed[tT]ime\\w*', 200, 500, 5000);
        });
        return /BedTime/.test(text) ? yes('وقت النوم في الرقابة الأبوية') : none();
      }

      if (/tenda\s*ac19\b/i.test(d)) {
        var m = TendaMaster(env), stop = m.login();
        if (stop) return no(stop);
        var main = m.file('/js/main.js'), pages = {}, code = '';
        (main.match(/["'][\w.\/-]*parent[\w.\/-]*["']/gi) || []).concat(['"parental_control"', '"parent_control"']).forEach(function (x) { var w = x.slice(1, -1).replace(/^.*\//, '').replace(/\.(html|js)$/, ''); if (/^\w[\w-]{5,}$/.test(w) && !/^GetParent/.test(w)) pages[w] = 1; });
        Object.keys(pages).slice(0, 8).forEach(function (x) {
          if (code) return;
          Lab.sleep(150);
          try { var one = m.file('/js/' + x + '.js'); if (/goform\//.test(one)) { code = one; near(x + '.js', one, 'goform/\\w+|getSubmitData|[sS]tartTime|[eE]ndTime', 300, 900, 9000); } } catch (e) { }
        });
        near('main.js', main, '[pP]arent', 60, 200, 2000);
        var kids = m.json('GetParentCtrlList');
        state('GetParentCtrlList', kids);
        state('GetSystemStatus time', { now: (m.json('GetSystemStatus') || {}).adv_sys_time });
        return kids || code ? yes('الرقابة الأبوية') : no('لم أستطع قراءة صفحة الوقت من الراوتر.');
      }

      var old = OldTenda(env);
      if (old) {
        if (!old.enter()) return no(old.refused);
        var file = '/js/parental-controls.js', page = '';
        try { page = (/ac8\b/i.test(d) && TendaAc8(env).file(file)) || old.file(file); } catch (e) { Lab.log('TIME ' + file + ' ' + e.message); }
        near('parental-controls.js', page, 'parentAccessCtrl|getSubmitData|[sS]tartTime|[eE]ndTime|goform/\\w+', 200, 900, 10000);
        var now = old.json('/goform/getParentControl?modules=parentCtrlList,parentAccessCtrl');
        state('getParentControl', now);
        state('sysTime', old.read('sysTime'));
        if (/time/i.test(JSON.stringify(now || {})) || /parentAccessCtrl[\s\S]*(?:start|end|time)/i.test(page)) return yes('الرقابة الأبوية');
        return now || page ? no('وجدت الرقابة الأبوية، ولم أجد فيها وقتاً. أرسل تقرير الراوتر كاملاً.') : no('لم أستطع قراءة صفحة الوقت من الراوتر.');
      }

      // The RX2 Pro and its family: the names of the modules are in the scripts of its pages.
      var base = 'http://' + env.host, files = {}, names = {}, found = 0, read = 0;
      function get(path) { try { var a = Lab.http('GET', base + path, { 'Referer': base + '/' }); return Number(a.code) === 200 ? a.body || '' : ''; } catch (e) { return ''; } }
      function scripts(body, folder) {
        (body.match(/(?:src|href)=["']?[^"'> ]+\.js/g) || []).forEach(function (x) { var w = x.replace(/^\w+=["']?/, ''); if (!/^\w+:|^\/\//.test(w)) files[w.charAt(0) === '/' ? w : folder + w.replace(/^\.\//, '')] = 1; });
      }
      // Seen on an RX2 Pro (16.03.30.27): its page parent-controls.js keeps the rules in parentControlList. The first
      // question after another sign-in can be answered with the sign-in page, so it is asked again.
      var list = null, said = '';
      for (var i = 0; i < 3 && !list; i++) {
        if (i) Lab.sleep(1500);
        try { list = Lab.tenda('parentControlList').parentControlList || null; if (!list) break; } catch (e) { said = String(e.message).slice(0, 80); Lab.log('TIME parentControlList try ' + (i + 1) + ': ' + said); }
      }
      if (list) {
        var rule = get('/js/parent-controls.js');
        near('parent-controls.js', rule, 'timeEn|urlEn|allowDateList|accessEn|operateType|parentControlList|ruleList|[sS]tartTime|[eE]ndTime|[dD]evList|[dD]eviceList|[mM]acList|[wW]eek|[lL]imit|maxlength|CONFIG_\\w+', 250, 600, 16000);
        near('systemTime.js', get('/js/systemTime.js'), 'modules:|\\$postModule|\\$getData', 30, 200, 1000);
        state('parentControlList', list);
        return yes('وقت لكل جهاز');
      }
      ['/', '/index.html', '/pc/index.html', '/phone/index.html'].forEach(function (x) { scripts(get(x), x.replace(/[^\/]*$/, '')); });
      Object.keys(files).filter(function (x) { return !/vendor|b28n|jquery|echarts|crypto/i.test(x); }).slice(0, 40).forEach(function (x) {
        var one = get(x);
        if (one) read++;
        (one.match(/\b(?:parent|family|timeLimit|netTime|accessTime)\w*\b/g) || []).forEach(function (w) { if (w.length > 7 && w.length < 30) names[w] = (names[w] || 0) + 1; });
        if (/parent(?:al)?(?:Ctrl|Control)/i.test(one) && found < 3) found += near(x, one, '[pP]arent(?:al)?(?:Ctrl|Control)\\w*(?=["\':])|[sS]tartTime|[eE]ndTime', 150, 500, 4500) ? 1 : 0;
      });
      tail.push('TIME names ' + Object.keys(names).slice(0, 80).join(' ') + ' | files read ' + read);
      var has = '';
      Object.keys(names).filter(function (x) { return /^parent\w*(?:Ctrl|Control|List|Cfg|Rule|Access)\w*$/i.test(x); }).concat(['parentCtrl', 'parentControl', 'parentCtrlList', 'parentAccessCtrl']).filter(function (x, i, a) { return a.indexOf(x) === i; }).slice(0, 10).forEach(function (x) {
        try { var a = Lab.tenda(x)[x]; if (a !== undefined && a !== null && a !== '') { has = has || x; state(x, a); } } catch (e) { tail.push('TIME ' + x + ': ' + String(e.message).slice(0, 80)); }
      });
      if (has) return yes('الرقابة الأبوية');
      if (!read) return no('لم أستطع قراءة صفحات الراوتر.');
      return found ? no('تذكر صفحاته الرقابة الأبوية، ولم أعرف بعد أين يحفظها. أرسل تقرير الراوتر كاملاً.') : none();
    }
  },
  {
    // The RX2 Pro keeps both networks in wifiBasicCfg and takes the whole of it back, the way the Shmosa Group app
    // already sends it. Not tried on a device yet.
    id: 'rx2-wifi', step: 'تغيير الاسم والرمز', kind: 'router', devices: /^tenda\s*rx2/i, change: true,
    run: function (env) {
      var KEPT = ' لم يتغير شيء.', want = env.want, own = '';
      function no(text) { return { ok: false, text: text }; }
      function one(name) { try { return JSON.parse(Lab.kept(name) || 'null'); } catch (e) { return null; } }
      function kept(name) { return (own && one(own + name)) || one(name); }
      function keep(name, value) { if (own) Lab.keep(own + name, value ? JSON.stringify(value) : null); Lab.keep(name, value ? JSON.stringify(value) : null); }
      function sign(w) { return Lab.sha256([w.ssid, w.key, w.ssid5, w.key5].join('\n')); }
      if (env.ssid === undefined) return no('هذا الزر يحتاج نسخة المختبر الجديدة، ففيها خانتا الاسم والرمز.' + KEPT);
      if (!/^(change|verify|restore)$/.test(want || '')) return no('افتح «تغيير اسم الشبكة ورمزها» واكتب الاسم والرمز.' + KEPT);
      if (env.key) Lab.secret(env.key);
      // The first question after another sign-in can be answered with the sign-in page.
      function ask(module, times) {
        for (var i = 0, last; i < (times || 3); i++) {
          if (i) Lab.sleep(1500);
          try { return Lab.tenda(module)[module]; } catch (e) { last = e; }
        }
        throw last;
      }
      function two(o) { return o.wifiSSID_5g !== undefined; }
      function read(times) {
        var o = ask('wifiBasicCfg', times);
        if (!o || ['wifiSSID', 'wifiPwd'].concat(two(o) ? ['wifiSSID_5g', 'wifiPwd_5g'] : []).some(function (k) { return typeof o[k] !== 'string'; }) || !o.wifiSSID) return null;
        [o.wifiPwd, o.wifiPwd_5g].forEach(function (k) { if (k && k.length >= 8) Lab.secret(k); });
        return o;
      }
      function pair(o) { return { ssid: o.wifiSSID, key: o.wifiPwd, ssid5: two(o) ? o.wifiSSID_5g : '', key5: two(o) ? o.wifiPwd_5g : '' }; }
      function names(w) { return !w.ssid5 || w.ssid === w.ssid5 ? '«' + w.ssid + '»' : '«' + w.ssid + '» و«' + w.ssid5 + '» (5G)'; }
      // While the two networks are joined the router may give the second the name of the first.
      function signs(w) { return [sign(w), sign({ ssid: w.ssid, key: w.key, ssid5: w.ssid5 ? w.ssid : '', key5: w.key5 ? w.key : '' })]; }

      Lab.progress('يقرأ إعداد الواي فاي');
      var now = null, why = '';
      try { now = read(); } catch (e) { why = ' (' + String(e.message).slice(0, 80) + ')'; }
      if (!now) return no('لم أستطع قراءة إعداد الواي فاي من الراوتر' + why + '.' + KEPT);
      Lab.log('RX2 WIFI ' + JSON.stringify(now, function (k, v) { return /ssid|pwd|pass|key/i.test(k) && typeof v === 'string' ? (v ? '*' : '') : v; }).slice(0, 1500));
      try {
        var sys = ask('systemCfg') || {};
        Object.keys(sys).forEach(function (k) { var m = String(sys[k]).toUpperCase().replace(/[:-]/g, ''); if (!own && /mac/i.test(k) && /^[0-9A-F]{12}$/.test(m) && !/^0+$/.test(m)) own = 'mac:' + m + '|'; });
      } catch (e) { }
      var last = kept('wifi-new'), before = kept('wifi-old'), is = pair(now), both = two(now);
      if (want === 'verify') {
        if (last && last.signs) {
          if (last.signs.indexOf(sign(is)) >= 0) return { ok: true, value: 'تأكد التغيير: قرأت من الراوتر الاسم ' + names(is) + '، والرمز مطابق للمطلوب' + (both ? ' في الشبكتين' : '') + '.' };
          return no('لم يُحفظ التغيير كما أُرسل. في الراوتر الآن: ' + names(is) + '. المطلوب كان «' + last.ssid + '».');
        }
        return no('لا يوجد تغيير محفوظ لهذا الراوتر. اسم الشبكة الآن: ' + names(is));
      }
      var to;
      if (want === 'restore') {
        if (!before || !before.ssid || !!before.ssid5 !== both) return no('لا يوجد اسم ورمز قديمان محفوظان لهذا الراوتر. اكتب القديمين في الخانتين واضغط «تغيير».' + KEPT);
        to = before;
        Lab.secret(to.key);
        if (to.key5) Lab.secret(to.key5);
        var other = otherWayBack(env, before);
        if (other) return no(other + KEPT);
      } else {
        to = { ssid: String(env.ssid), key: String(env.key || ''), ssid5: '', key5: '' };
        // Two names stay two names: "Home" and "Home_5G" become "New" and "New_5G".
        if (both) { to.ssid5 = is.ssid5 === is.ssid ? to.ssid : to.ssid + (is.ssid5.indexOf(is.ssid) === 0 ? is.ssid5.slice(is.ssid.length) : '_5G'); to.key5 = to.key; }
      }
      if ([to.ssid].concat(both ? [to.ssid5] : []).some(function (x) { return !x.trim() || x !== x.trim() || unescape(encodeURIComponent(x)).length > 32; })) return no('اسم الشبكة يجب أن يكون من 1 إلى 32 حرفاً (الحرف العربي يُحسب حرفين)، بلا فراغ في أوله أو آخره.' + (both && to.ssid5 !== to.ssid ? ' اسم شبكة 5G يكون «' + to.ssid5 + '».' : '') + KEPT);
      if ([to.key].concat(both ? [to.key5] : []).some(function (x) { return !/^[\x21-\x7e]{8,63}$/.test(x); })) return no('الرمز يجب أن يكون من 8 إلى 63 حرفاً إنجليزياً أو رقماً، بلا فراغات.' + KEPT);
      if (['wifiSecurityMode'].concat(both ? ['wifiSecurityMode_5g'] : []).some(function (k) { return /^none$/i.test(String(now[k])); })) return no('إحدى الشبكتين مفتوحة الآن بلا رمز. فعّل الحماية من صفحة الراوتر أولاً.' + KEPT);
      if (sign(is) === sign(to)) return { ok: true, value: 'هذا هو الاسم والرمز الموجودان الآن.' + KEPT };

      var give = JSON.parse(JSON.stringify(now));
      give.wifiSSID = to.ssid; give.wifiPwd = to.key;
      if (both) { give.wifiSSID_5g = to.ssid5; give.wifiPwd_5g = to.key5; }
      give.isExtend = false;
      delete give.timeZone;
      // Written before the order, in case the phone is cut off: the way back, and what to look for afterwards.
      keep('wifi-old', is);
      keep('wifi-new', { ssid: to.ssid, signs: signs(to) });
      Lab.progress('يرسل الاسم والرمز');
      var said = null, lost = '';
      // Sent once and never repeated.
      try { said = Lab.tendaSet('wifiBasicCfg', give); } catch (e) { lost = String(e.message).slice(0, 80); }
      Lab.log('RX2 WIFI answer ' + (lost || said));
      var seen = null, out = 0;
      for (var i = 0; i < 4 && out < 2; i++) {
        Lab.sleep(2500);
        try { seen = read(1); out = 0; } catch (e) { out++; }
        if (seen && signs(to).indexOf(sign(pair(seen))) >= 0) return { ok: true, value: 'تغيّر الاسم إلى ' + names(pair(seen)) + ' مع الرمز المطلوب، وقرأت ذلك من الراوتر بعد الحفظ.' };
      }
      if (said === false && seen && sign(pair(seen)) === sign(is)) {
        keep('wifi-new', last);
        keep('wifi-old', before);
        return no('لم يقبل الراوتر التغيير، وبقي الاسم والرمز كما كانا. أرسل تقرير هذه المحاولة.');
      }
      var then = ' اتصل الآن بشبكة ' + names(to) + ' بالرمز ' + (want === 'restore' ? 'القديم' : 'الجديد') + '، ثم اضغط «تأكيد التغيير».';
      if (out < 2 && seen) return no('أُرسل الأمر، لكن الاسم والرمز لم يتغيرا بعد عند القراءة. انتظر دقيقة ثم اضغط «تأكيد التغيير».');
      if (said !== true) return no('أُرسل، بانتظار التأكيد: انقطع الواي فاي قبل وصول الرد، وهذا طبيعي.' + then + ' إذا لم تظهر الشبكة، فابحث عن الاسم السابق.');
      return { ok: true, value: 'قبل الراوتر التغيير، وانقطع الواي فاي كما هو متوقع.' + then };
    }
  },
  {
    // Hours of internet for one device, kept by the RX2 Pro itself (its page parent-controls.js, parentControlList), so
    // that they hold while the phone is away. Outside the hours the device is cut off. Only rules with our name are
    // ever changed. Its devices begin with "time:", which only builds with the box for the hours ask for.
    id: 'rx2-time', step: 'وقت الاتصال', kind: 'router', devices: /^time:tenda\s*rx2/i, change: true,
    run: function (env) {
      var KEPT = ' لم يتغير شيء.', want = env.want, MODULE = 'parentControlList', OURS = /^Shmosa [0-9A-F]{6}$/;
      function no(text) { return { ok: false, text: text }; }
      function norm(m) { return String(m || '').toUpperCase().replace(/-/g, ':'); }
      function yes(v) { return v === true || Number(v) === 1; }
      function two(n) { return ('0' + n).slice(-2); }
      function clock(min) { min = (min + 1440) % 1440; return two(Math.floor(min / 60)) + ':' + two(min % 60); }
      // The first question after another sign-in can be answered with the sign-in page.
      function ask(module) {
        for (var i = 0, last; i < 3; i++) {
          if (i) Lab.sleep(1500);
          try { return Lab.tenda(module)[module]; } catch (e) { last = e; }
        }
        throw last;
      }
      function get(path) { var a = Lab.http('GET', 'http://' + env.host + path, { 'Referer': 'http://' + env.host + '/' }); return Number(a.code) === 200 ? a.body || '' : ''; }
      function macs(r) { return (r.deviceList || []).map(function (d) { return norm(d.mac); }); }
      function mine(r, mac) { return OURS.test(r.groupName || '') && macs(r).length === 1 && (!mac || macs(r)[0] === mac); }
      function hours(r) { return (r.allowDateList || []).filter(function (x) { return yes(x.accessEn); }).map(function (x) { return String(x.accessTime); }).join('، '); }
      function who(r) { var d = (r.deviceList || [])[0] || {}; return d.hostname || norm(d.mac); }
      if (!/^(read|try|save|off)$/.test(want || '')) return no('اختر من قسم «وقت الاتصال» (ساعات الإنترنت للجهاز).' + KEPT);

      Lab.progress('يقرأ قواعد الوقت');
      var rules = ask(MODULE);
      if (!Array.isArray(rules)) return no('لم أستطع قراءة قواعد الوقت من الراوتر.' + KEPT);
      var time = null, raw = '';
      try { raw = String((ask('systemTime') || {}).time || ''); } catch (e) { }
      var hm = /(\d{1,2}):(\d{2})(?::\d{2})?/.exec(raw), phone = new Date(), mobile = phone.getHours() * 60 + phone.getMinutes();
      if (hm) time = Number(hm[1]) * 60 + Number(hm[2]);
      Lab.log('RX2 TIME rules ' + rules.length + ', router clock ' + raw + ', phone ' + clock(mobile));
      var gap = time === null ? 0 : Math.min((time - mobile + 1440) % 1440, (mobile - time + 1440) % 1440);
      var note = time === null ? '\nلم أقرأ ساعة الراوتر، فتأكد منها من صفحته.' : gap > 3 ? '\nتنبيه: ساعة الراوتر ' + clock(time) + ' وساعة هاتفك ' + clock(mobile) + '. الراوتر يعمل بساعته هو، فصحّحها من صفحته.' : '';
      if (want === 'read') {
        var ours = rules.filter(function (r) { return mine(r); });
        return { ok: true, value: (ours.length ? ours.map(function (r) { return who(r) + ': الإنترنت ' + hours(r) + (yes(r.controlEn) && yes(r.timeEn) ? '' : ' (متوقف)'); }).join('\n') : 'لا يوجد وقت محدد لأي جهاز.') +
          (rules.length > ours.length ? '\nقواعد أخرى أضفتها من صفحة الراوتر: ' + (rules.length - ours.length) : '') + (time === null ? '' : '\nساعة الراوتر: ' + clock(time)) + note };
      }
      var mac = norm(env.mac);
      if (!/^([0-9A-F]{2}:){5}[0-9A-F]{2}$/.test(mac)) return no('اختر جهازاً أولاً.' + KEPT);
      var old = rules.filter(function (r) { return mine(r, mac); })[0];
      if (want === 'off' && !old) return { ok: true, value: 'لا يوجد وقت أضافه المختبر لهذا الجهاز.' + KEPT };
      if (want !== 'off' && rules.some(function (r) { return r !== old && macs(r).indexOf(mac) >= 0; })) return no('هذا الجهاز داخل قاعدة أضفتها من صفحة الراوتر، فلن أغيّرها.' + KEPT);

      // How its own page sends the rules: the whole list, or one rule with what is done to it.
      var page = get('/js/parent-controls.js').replace(/\s+/g, ' '), at = page.indexOf('$postModule({' + MODULE + ':');
      Lab.log('RX2 TIME save: ' + readable(page.slice(Math.max(0, at - 1100), at + 160)));
      if (at < 0 || !/accessTime:"\d\d:\d\d-\d\d:\d\d"/.test(page) || !/accessDate:"1{7}"/.test(page) || !/\{operateType:\w+,list:\[\w+\]\}/.test(page.slice(Math.max(0, at - 1100), at))) return no('طريقة الحفظ في صفحة الراوتر مختلفة عن المعروفة، فلم أرسل شيئاً. أرسل تقرير هذه المحاولة.' + KEPT);
      var config = get('/js/macro_config.js');
      // The older place does not answer on an RX2 Pro 16.03.30.27 and ends in a timeout, so it comes last.
      if (!/CONFIG_/.test(config)) { try { config = get('/js/libs/macro_config.js'); } catch (e) { config = ''; } }
      if (!/CONFIG_/.test(config)) return no('لم أستطع قراءة نوع نسخة الراوتر، فلم أرسل شيئاً. أرسل تقرير هذه المحاولة.' + KEPT);
      var single = /CONFIG_WEB_PROD_BUSINESS["']?\]?\s*[=:]\s*["']y["']/.test(config);
      var rest = rules.filter(function (r) { return r !== old; }), rule = null;
      if (want !== 'off') {
        var from = hourOf(env.from), to = hourOf(env.to);
        if (want === 'try') {
          // Cut off now; the allowed hours begin in three minutes by the router's own clock, and it opens by itself.
          var base = time === null ? mobile : time;
          from = clock(base + 3);
          to = clock(base - 1);
        }
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(from) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(to) || from === to) return no('اكتب الوقت هكذا: من 08:00 إلى 23:00.' + KEPT);
        var device = null;
        (ask('deviceList') || []).forEach(function (n) { ['onlineList', 'guestList'].forEach(function (k) { (n[k] || []).forEach(function (d) { if (norm(d.mac) === mac) device = d; }); }); });
        if (!device && old) device = old.deviceList[0];
        if (!device) return no('لم يعد هذا الجهاز متصلاً. حدّث القائمة ثم أعد المحاولة.' + KEPT);
        rule = {
          groupName: 'Shmosa ' + mac.replace(/:/g, '').slice(-6), controlEn: true, deviceList: [{ mac: mac, hostname: device.hostname || '', manufacturer: device.manufacturer || '' }],
          timeEn: true, allowDateList: [{ accessTime: from + '-' + to, accessDate: '1111111', accessEn: true }], urlEn: false, urlFilterMode: 'forbid', urlList: ['']
        };
        if (old && old.id !== undefined) rule.id = old.id;
      }
      var body = rule ? rest.concat([rule]) : rest;
      if (single) {
        var one = JSON.parse(JSON.stringify(rule || old));
        one.timeEn = yes(one.timeEn) ? 1 : 0; one.urlEn = yes(one.urlEn) ? 1 : 0;
        (one.allowDateList || []).forEach(function (x) { x.accessEn = yes(x.accessEn) ? 1 : 0; });
        body = { operateType: !rule ? 'del' : old ? 'set' : 'add', list: [one] };
      }
      Lab.progress(rule ? 'يحفظ الوقت في الراوتر' : 'يلغي الوقت');
      // Sent once; what counts is what the router says afterwards.
      var said = '';
      try { said = String(Lab.tendaSet(MODULE, body)); } catch (e) { said = String(e.message).slice(0, 80); }
      function done(list) {
        var r = list.filter(function (x) { return mine(x, mac); })[0];
        return rule ? !!r && yes(r.timeEn) && yes(r.controlEn) && hours(r) === rule.allowDateList[0].accessTime : !r;
      }
      var now = null;
      for (var i = 0; i < 5; i++) {
        Lab.sleep(2000);
        try { var seen = ask(MODULE); if (Array.isArray(seen)) now = seen; } catch (e) { }
        if (now && done(now)) break;
      }
      Lab.log('RX2 TIME ' + want + ' ' + (single ? body.operateType : 'whole list') + ' -> ' + said + ', rules now ' + JSON.stringify(now, function (k, v) { return v && typeof v !== 'object' && /name|mac|url|manufacturer/i.test(k) ? '*' : v; }));
      if (!now) return no('أُرسل الأمر (' + said + ')، ولم أستطع القراءة بعده. اضغط «قراءة» بعد دقيقة.');
      if (!done(now)) return no('لم يؤكد الراوتر ' + (rule ? 'حفظ الوقت' : 'إلغاء الوقت') + ' (' + said + '). أرسل تقرير هذه المحاولة.');
      if (now.filter(function (r) { return !mine(r, mac); }).length !== rest.length) note += '\nتنبيه: تغيّر عدد القواعد الأخرى في الراوتر. راجعها من صفحته.';
      if (!rule) return { ok: true, value: 'أُلغي الوقت عن ' + who(old) + '، وقرأت ذلك من الراوتر.' + note };
      if (want === 'try') return { ok: true, value: 'بدأت التجربة على ' + who(rule) + '. يجب أن ينقطع عنه الإنترنت الآن، ويعود وحده الساعة ' + from + (time === null ? '' : ' بساعة الراوتر') + '. يمكنك إغلاق التطبيق أو إطفاء واي فاي هاتفك.\nبعد أن يعود، اضغط «إلغاء الوقت»، وإلا ينقطع هذه الدقائق كل يوم.' + (old ? '\nالوقت الذي كان محفوظاً له: ' + hours(old) + '. احفظه من جديد بعد التجربة.' : '') + note };
      return { ok: true, value: 'حُفظ الوقت في الراوتر: إنترنت ' + who(rule) + ' يعمل من ' + from + ' إلى ' + to + ' كل يوم، وينقطع خارجه. قرأت ذلك من الراوتر.' + note };
    }
  },
  {
    // Hours of internet for one device on an Archer C6 or C80, kept by the router: its parental controls (block 55, the
    // one the blocking uses) have a bed time, which is the rest of the day. Four profiles share 32 devices, so devices
    // with the same hours share a profile of ours, named by them (ShmosaT08002300). Other profiles go back as they were.
    id: 'archer-time', step: 'وقت الاتصال', kind: 'router', devices: /^time:.*archer\s*c(?:6|80)\b/i, change: true,
    run: function (env) {
      var KEPT = ' لم يتغير شيء.', want = env.want, BLOCK = '55|1,0,0', OURS = /^ShmosaT\d{8}$/, NOBODY = '00:00:00:00:00:00';
      var BED = ['enableWorkdayBedTime', 'workdayBedTimeBegin', 'workdayBedTimeEnd', 'enableWeekendBedTime', 'weekendBedTimeBegin', 'weekendBedTimeEnd'];
      var DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
      var KEYS = ['rName', 'enableWorkdayTimeLimit', 'workdayDailyTime', 'enableWeekendTimeLimit', 'weekendDailyTime'].concat(BED, ['block', 'curFilterMode', 'website', 'websiteWhite'], DAYS);
      function no(text) { return { ok: false, text: text }; }
      function norm(m) { return String(m || '').toUpperCase().replace(/-/g, ':'); }
      function two(n) { return ('0' + n).slice(-2); }
      function clock(min) { min = (Number(min) + 1440) % 1440; return two(Math.floor(min / 60)) + ':' + two(min % 60); }
      function minutes(t) { return Number(t.slice(0, 2)) * 60 + Number(t.slice(3)); }
      function plain(t) { try { return decodeURIComponent(t); } catch (e) { return t; } }
      function get(path) { try { var a = Lab.http('GET', 'http://' + env.host + path, { 'Referer': 'http://' + env.host + '/' }); return Number(a.code) === 200 ? a.body || '' : ''; } catch (e) { return ''; } }
      function table() {
        var text = Lab.c80(BLOCK), t = { on: '', f: {}, devices: [] };
        if (text.indexOf('id ' + BLOCK) < 0) return null;
        text.split(/\r?\n/).forEach(function (l) {
          var m = /^(\w+) (\d+)(?: (.*))?$/.exec(l);
          if (!m) return;
          if (m[1] === 'enable') t.on = m[2]; else t.f[m[1] + ' ' + m[2]] = m[3] || '';
        });
        for (var i = 0; i < 32; i++) {
          var mac = norm(t.f['cMac ' + i]), owner = t.f['cOwnerId ' + i] || '0';
          if (mac && mac !== NOBODY && owner !== '0') t.devices.push({ mac: mac, name: t.f['cName ' + i] || '', type: t.f['cType ' + i] || '0', owner: owner });
        }
        return t;
      }
      function name(t, p) { return (t.f['rName ' + p] || '').trim(); }
      function members(t, p) { return t.devices.filter(function (d) { return d.owner === t.f['ruleId ' + p]; }); }
      function profileOf(t, mac) { return [0, 1, 2, 3].filter(function (p) { return name(t, p) && members(t, p).some(function (d) { return d.mac === mac; }); })[0]; }
      function hours(t, p) { return clock(t.f['workdayBedTimeEnd ' + p]) + '-' + clock(t.f['workdayBedTimeBegin ' + p]); }
      function works(t, p) { return t.on === '1' && t.f['enableWorkdayBedTime ' + p] === '1' && t.f['enableWeekendBedTime ' + p] === '1'; }
      function body(t) {
        var lines = ['id ' + BLOCK, 'enable ' + t.on];
        [0, 1, 2, 3].filter(function (p) { return name(t, p); }).forEach(function (p) {
          KEYS.forEach(function (k) { var v = t.f[k + ' ' + p]; lines.push(k + ' ' + p + ' ' + (v === undefined ? (/DailyTime/.test(k) ? '30' : /^website/.test(k) ? '' : '0') : v)); });
        });
        for (var i = 0; i < 32; i++) lines.push('cOwnerId ' + i + ' ' + (t.devices[i] ? t.devices[i].owner : '0'));
        t.devices.forEach(function (d, i) { lines.push('cType ' + i + ' ' + d.type, 'cName ' + i + ' ' + d.name, 'cMac ' + i + ' ' + d.mac.replace(/:/g, '-')); });
        return lines.join('\r\n');
      }
      // Nothing private: no names, no addresses.
      function shape(t) { return 'on ' + t.on + ' | ' + [0, 1, 2, 3].map(function (p) { return p + ':' + (OURS.test(name(t, p)) ? name(t, p) : name(t, p) ? '*' : '-') + ' id ' + t.f['ruleId ' + p] + ' devices ' + members(t, p).length + ' ' + BED.concat(DAYS, ['block']).map(function (k) { return t.f[k + ' ' + p]; }).join(','); }).join(' | '); }
      // How its own page writes the bed time, for the report: where its scripts are is not known yet.
      function look() {
        var seen = {}, todo = [], found = '';
        ['/', '/js/su/frame1.js', '/js/su/frame2.js', '/js/app/url.js'].forEach(function (x) {
          (get(x).match(/["'][\w.\/-]*(?:parent|modules\/|\.js)[\w.\/-]*["']/gi) || []).forEach(function (w) { w = w.slice(1, -1); if (!seen[w]) { seen[w] = 1; todo.push(w); } });
        });
        Lab.log('ARCHER TIME paths ' + todo.join(' ').slice(0, 1800));
        todo.filter(function (w) { return /parent/i.test(w); }).slice(0, 6).forEach(function (w) {
          var path = (w[0] === '/' ? '' : '/') + w, code = get(path) || get(path + '.js') || get('/js' + path + '.js'), at = code.search(/BedTime/);
          if (at >= 0) found += ' [' + w + '] ' + code.slice(Math.max(0, at - 600), at + 1800);
        });
        if (found) Lab.log('ARCHER TIME page' + readable(found).slice(0, 5000));
      }
      if (!/^(read|try|save|off|clock)$/.test(want || '')) return no('اختر من قسم «وقت الاتصال» (ساعات الإنترنت للجهاز).' + KEPT);

      Lab.progress(want === 'clock' ? 'يقرأ ساعة الراوتر' : 'يقرأ قواعد الوقت');
      var t = table();
      if (!t) return no('لم أستطع قراءة الرقابة الأبوية من الراوتر.' + KEPT);
      Lab.log('ARCHER TIME before ' + shape(t));
      if (!/^[01]$/.test(t.on) || BED.some(function (k) { return !/^\d+$/.test(t.f[k + ' 0'] || ''); })) return no('لم أجد «وقت النوم» كما أعرفه في هذا الراوتر.' + KEPT);

      // The router goes by its own clock. Which blocks hold it and its time zone is taken from the names in its own script
      // (on an Archer C6: SNTPC_TIME 29, with year to second).
      var script = get('/js/su/frame2.js'), blocks = [], m, re = /\b(\w*(?:TIME|CLOCK|DATE|NTP|ZONE)\w*)_DATA_ID=(\d+)/g, source = '', SKIP_IDS = /TIMEOUT|UPTIME|UPDATE|RUNTIME|REBOOT|SCHEDULE|WIFI|WLAN/;
      while ((m = re.exec(script))) if (!SKIP_IDS.test(m[1])) blocks.push([m[1], m[2]]);
      blocks.sort(function (x, y) { return (/SYS|NTP/.test(y[0]) ? 1 : 0) - (/SYS|NTP/.test(x[0]) ? 1 : 0); });
      blocks = blocks.slice(0, 6);
      function hourIn(text) {
        var h = /^hours? (?:0 )?(\d{1,2})\s*$/im.exec(text), n = /^min(?:ute)?s? (?:0 )?(\d{1,2})\s*$/im.exec(text), both = /^\w*time\w* .*?\b(\d{1,2}):(\d{2}):\d{2}/im.exec(text);
        return h && n ? Number(h[1]) * 60 + Number(n[1]) : both ? Number(both[1]) * 60 + Number(both[2]) : null;
      }
      function phoneNow() { var d = new Date(); return d.getHours() * 60 + d.getMinutes(); }
      // How far the phone is ahead of the router, in minutes, from -719 to 720.
      function ahead(t) { var d = (phoneNow() - t + 1440) % 1440; return d > 720 ? d - 1440 : d; }
      var time = null, zones = [];
      blocks.forEach(function (c) {
        try {
          var text = Lab.c80(c[1] + '|1,0,0'), t0 = hourIn(text), z = /^(\w*zone\w*) (.+?)\s*$/im.exec(text);
          if (time === null && t0 !== null) { time = t0; source = c[1]; }
          if (z) zones.push({ block: c[1] + '|1,0,0', field: z[1], value: z[2], text: text });
          Lab.log('ARCHER TIME clock ' + c.join(' ') + ': ' + text.replace(/\s*\r?\n/g, ' | ').slice(0, 700));
        } catch (e) { }
      });
      var at0 = script.search(/\bSNTPC?\w*_\d_\d_\d\s*=/);
      if (at0 >= 0) Lab.log('ARCHER TIME shape ' + script.slice(at0, at0 + 900));
      Lab.log('ARCHER TIME router clock ' + (time === null ? 'unknown' : clock(time)) + ', phone ' + clock(phoneNow()) + ', zone ' + zones.map(function (z) { return z.block + ' ' + z.field + '=' + z.value; }).join(' ; ') + ', names ' + blocks.map(function (c) { return c[0]; }).join(' '));
      var mobile = phoneNow(), note = '';
      function late() { return time !== null && Math.abs(ahead(time)) > 3; }
      // The hours are kept by the router's clock and always shown by the phone's.
      function shift() { if (!late()) return 0; var d = ahead(time), q = Math.round(d / 30) * 30; return Math.abs(d - q) <= 3 ? q : d; }
      function hoursHere(x, p) { var d = shift(); return clock(Number(x.f['workdayBedTimeEnd ' + p]) + d) + '-' + clock(Number(x.f['workdayBedTimeBegin ' + p]) + d); }
      function remark() { return time === null ? '\nلم أقرأ ساعة الراوتر، فتأكد من صفحته أنها صحيحة، لأنه يعمل بها.' : ''; }

      // The router's clock comes from the internet, so a difference of whole or half hours is its time zone. How its number
      // is meant (minutes, hours or seconds; an Archer C6 shows 0 for GMT) is found by trying: a value stays only when the
      // router's clock then agrees with the phone, otherwise the old one goes back.
      function fixClock() {
        var d = ahead(time), step = Math.round(d / 30) * 30, wanted = -new Date().getTimezoneOffset(), present = wanted - step, z = zones[0], next = [];
        if (!step || Math.abs(d - step) > 3 || zones.length !== 1) return '';
        if (present < -720) present += 1440; else if (present > 840) present -= 1440;
        function sign(min, sep) { var q = Math.abs(min); return (min < 0 ? '-' : '+') + two(Math.floor(q / 60)) + sep + two(q % 60); }
        var words = /^((?:GMT|UTC)?)([+-])(\d{2})(:?)(\d{2})$/i.exec(z.value);
        if (words) { if (words[2] + words[3] + words[5] === sign(present, '') || (present === 0 && /^0000$/.test(words[3] + words[5]))) next = [words[1] + sign(wanted, words[4])]; }
        else if (/^-?\d+$/.test(z.value)) next = [1, 1 / 60, 60].filter(function (u) { return Number(z.value) === present * u; }).map(function (u) { return wanted * u; }).filter(function (v) { return v === Math.round(v); }).map(String);
        next = next.filter(function (v) { return v !== z.value; });
        function zone() { var x = new RegExp('^' + z.field + ' (.+?)\\s*$', 'm').exec(Lab.c80(z.block)); return x ? x[1] : ''; }
        function write(v) { try { return Lab.c80('id ' + z.block + '\r\n' + z.field + ' ' + v, 'code=1&asyn=0').trim().slice(0, 5); } catch (e) { return String(e.message).slice(0, 60); } }
        function look() { try { var t1 = hourIn(Lab.c80(source + '|1,0,0')); if (t1 !== null) time = t1; } catch (e) { } return !late(); }
        var was = time;
        for (var n = 0; n < next.length; n++) {
          Lab.progress('يضبط ساعة الراوتر');
          var answer = write(next[n]), good = false;
          for (var i = 0; i < 4 && !good && answer === '00000'; i++) { Lab.sleep(2000); good = look(); }
          Lab.log('ARCHER TIME zone ' + z.value + ' -> ' + next[n] + ': ' + answer + ', clock ' + clock(time));
          if (good) { note = '\nضبطت ساعة الراوتر من ' + clock(was) + ' إلى ' + clock(time) + '، وقرأت ذلك منه.'; return 'done'; }
        }
        if (!next.length) { Lab.log('ARCHER TIME zone not understood'); return ''; }
        Lab.log('ARCHER TIME zone back: ' + write(z.value));
        for (var k = 0; k < 3; k++) { Lab.sleep(2000); look(); if (time === was || Math.abs((time - was + 1440) % 1440) <= 2) break; }
        var left = '';
        try { left = zone(); } catch (e) { }
        if (left !== z.value) note = '\nتنبيه: لم أتأكد من رجوع منطقة الراوتر الزمنية كما كانت. راجع إعدادات الوقت في صفحته.';
        return 'back';
      }
      function label(d) { return plain(d.name) || d.mac; }

      // The step 'ضبط الساعة' alone: no rule is touched.
      if (want === 'clock') {
        if (time === null) return no('لم أستطع قراءة ساعة الراوتر.' + KEPT);
        if (!late()) return { ok: true, value: 'ساعة الراوتر ' + clock(time) + ' صحيحة، فلم يلزم تغيير.' };
        return fixClock() === 'done' ? { ok: true, value: note.trim() } : no('ساعة الراوتر ' + clock(time) + '، وساعة هاتفك ' + clock(phoneNow()) + '، ولم أستطع ضبطها. «وقت الاتصال» يحوّل الساعات وحده.' + (note || KEPT));
      }
      if (want === 'read') {
        look();
        var list = [0, 1, 2, 3].filter(function (p) { return OURS.test(name(t, p)) && members(t, p).length; });
        var others = [0, 1, 2, 3].filter(function (p) { return name(t, p) && !/^Shmosa(T\d{8})?$/.test(name(t, p)); }).length;
        return { ok: true, value: (list.length ? list.map(function (p) { return members(t, p).map(label).join('، ') + ': الإنترنت ' + hoursHere(t, p) + (works(t, p) ? '' : ' (متوقف)'); }).join('\n') : 'لا يوجد وقت محدد لأي جهاز.') +
          (others ? '\nقواعد أخرى أضفتها من صفحة الراوتر: ' + others : '') + (time === null ? '' : '\nساعة الراوتر: ' + clock(time) + (late() ? '، والأوقات هنا بتوقيت هاتفك' : '')) + remark() };
      }
      var mac = norm(env.mac);
      if (!/^([0-9A-F]{2}:){5}[0-9A-F]{2}$/.test(mac)) return no('اختر جهازاً أولاً.' + KEPT);
      var at = profileOf(t, mac), old = at !== undefined && OURS.test(name(t, at)) ? { begin: Number(t.f['workdayBedTimeBegin ' + at]), end: Number(t.f['workdayBedTimeEnd ' + at]), device: t.devices.filter(function (d) { return d.mac === mac; })[0] } : null;
      if (want === 'off' && !old) return { ok: true, value: 'لا يوجد وقت أضافه المختبر لهذا الجهاز.' + KEPT };
      if (at !== undefined && !old) return no((name(t, at) === 'Shmosa' ? 'هذا الجهاز محظور الآن. ألغِ حظره أولاً، ثم حدّد الوقت.' : 'هذا الجهاز داخل قاعدة أضفتها من صفحة الراوتر، فلن أغيّرها.') + KEPT);
      if (want !== 'off' && t.on === '0' && [0, 1, 2, 3].some(function (p) { return name(t, p) && !OURS.test(name(t, p)) && members(t, p).length; })) return no('الرقابة الأبوية مطفأة في الراوتر وفيها قواعد محفوظة، وتشغيلها يشغّل تلك القواعد أيضاً. راجعها من صفحة الراوتر أولاً.' + KEPT);

      var rest = t.devices.filter(function (d) { return d.mac !== mac; }).length, from = '', to = '', device = old && old.device, p;
      t.devices = t.devices.filter(function (d) { return d.mac !== mac; });
      if (want !== 'off') {
        from = hourOf(env.from); to = hourOf(env.to);
        if (want === 'save' && (!/^([01]\d|2[0-3]):[0-5]\d$/.test(from) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(to) || from === to)) return no('اكتب الوقت هكذا: من 08:00 إلى 23:00.' + KEPT);
        if (late()) fixClock();
        mobile = phoneNow();
        // Where the clock could not be set, the router gets the hours by its own clock, so that they fall where they should.
        var by = shift(), shown = [from, to];
        if (by && want === 'save') {
          from = clock(minutes(from) - by); to = clock(minutes(to) - by);
          note = '\nساعة الراوتر ' + clock(time) + '، فحوّلت الوقت وحدي ليعمل بتوقيت هاتفك.' + note;
        }
        note = note || remark();
        if (want === 'try') {
          // Cut off since a minute ago; the router gives it back in three minutes by itself.
          var base = time === null ? mobile : time;
          from = clock(base + 3);
          to = clock(base - 1);
        }
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(from) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(to) || from === to) return no('اكتب الوقت هكذا: من 08:00 إلى 23:00.' + KEPT);
        if (!device) {
          var rows = {};
          ['13|1,0,0', '9|1,0,0'].forEach(function (b) { Lab.c80(b).split(/\r?\n/).forEach(function (l) { var x = /^(\w+) (\d+)(?: (.*))?$/.exec(l); if (x) { var k = b + x[2]; (rows[k] = rows[k] || {})[x[1]] = x[3] || ''; } }); });
          Object.keys(rows).forEach(function (k) { var d = rows[k]; if (!device && norm(d.mac) === mac) device = { mac: mac, name: (d.name || d.hostName || mac).replace(/ /g, '%20'), type: '0' }; });
        }
        if (!device) return no('لم يعد هذا الجهاز متصلاً. حدّث القائمة ثم أعد المحاولة.' + KEPT);
        if (t.devices.length >= 32) return no('قائمة الأجهزة في الراوتر ممتلئة (32).' + KEPT);
        var before = old && hoursHere(t, at), title = 'ShmosaT' + (from + to).replace(/:/g, '');
        function first(ok) { return [0, 1, 2, 3].filter(ok)[0]; }
        p = first(function (x) { return name(t, x) === title; });
        if (p === undefined) p = first(function (x) { return OURS.test(name(t, x)) && !members(t, x).length; });
        if (p === undefined) p = first(function (x) { return !name(t, x); });
        if (p === undefined) return no('هذا الراوتر يقبل 4 قواعد فقط، وكلها مستعملة. اختر وقتاً محفوظاً لجهاز آخر، أو احذف قاعدة من صفحة الراوتر.' + KEPT);
        KEYS.forEach(function (k) { delete t.f[k + ' ' + p]; });
        var ids = [0, 1, 2, 3].filter(function (x) { return x !== p && name(t, x); }).map(function (x) { return t.f['ruleId ' + x]; }), id = t.f['ruleId ' + p];
        if (!/^[1-9]\d*$/.test(id || '') || ids.indexOf(id) >= 0) id = [1, 2, 3, 4].map(String).filter(function (x) { return ids.indexOf(x) < 0; })[0];
        t.f['ruleId ' + p] = id;
        t.f['rName ' + p] = title;
        // The same for working days and the weekend, and for every day, whichever way the router divides the week.
        ['enableWorkdayBedTime', 'enableWeekendBedTime'].concat(DAYS).forEach(function (k) { t.f[k + ' ' + p] = '1'; });
        ['workday', 'weekend'].forEach(function (k) { t.f[k + 'BedTimeBegin ' + p] = String(minutes(to)); t.f[k + 'BedTimeEnd ' + p] = String(minutes(from)); });
        t.on = '1';
        t.devices.push({ mac: mac, name: device.name, type: device.type, owner: id });
      }
      Lab.progress(want === 'off' ? 'يلغي الوقت' : 'يحفظ الوقت في الراوتر');
      // Sent once; what counts is what the router says afterwards.
      var said = '';
      try { said = Lab.c80(body(t), 'code=1&asyn=0').trim().slice(0, 5); } catch (e) { said = String(e.message).slice(0, 80); }
      function done(x) {
        var q = profileOf(x, mac);
        return want === 'off' ? q === undefined : q !== undefined && name(x, q) === name(t, p) && works(x, q) && hours(x, q) === from + '-' + to && x.f['weekendBedTimeBegin ' + q] === x.f['workdayBedTimeBegin ' + q] && x.f['weekendBedTimeEnd ' + q] === x.f['workdayBedTimeEnd ' + q];
      }
      var now = null;
      for (var i = 0; i < 4; i++) {
        Lab.sleep(2000);
        try { now = table() || now; } catch (e) { }
        if (now && done(now)) break;
      }
      Lab.log('ARCHER TIME ' + want + ' -> ' + said + ', wanted ' + shape(t) + ' ## now ' + (now ? shape(now) : 'nothing'));
      if (!now) return no('أُرسل الأمر (' + said + ')، ولم أستطع القراءة بعده. اضغط «قراءة» بعد دقيقة.');
      if (!done(now)) { look(); return no('لم يؤكد الراوتر ' + (want === 'off' ? 'إلغاء الوقت' : 'حفظ الوقت') + ' (' + said + '). أرسل تقرير هذه المحاولة.'); }
      if (now.devices.filter(function (d) { return d.mac !== mac; }).length !== rest) note += '\nتنبيه: تغيّر عدد الأجهزة في القواعد الأخرى. راجعها من صفحة الراوتر.';
      if (want === 'off') {
        // A trial cuts for four minutes; taken back before its end, it has not shown that the router gives the internet back.
        var now1 = time === null ? mobile : time, trial = (old.end - old.begin + 1440) % 1440 === 4, early = trial && (now1 - old.begin + 1440) % 1440 < 4;
        return { ok: true, value: 'أُلغي الوقت عن ' + label(old.device) + '، وقرأت ذلك من الراوتر.' + (early ? '\nألغيت التجربة قبل نهايتها (كانت تنتهي الساعة ' + clock(old.end + shift()) + ')، فلا نعرف هل يعود الإنترنت وحده. أعدها وانتظر حتى يعود، ثم اضغط «إلغاء الوقت».' : '') };
      }
      if (want === 'try') return { ok: true, value: 'بدأت التجربة على ' + label(device) + '. يجب أن ينقطع عنه الإنترنت الآن، ويعود وحده الساعة ' + clock(minutes(from) + by) + '. يمكنك إغلاق التطبيق أو إطفاء واي فاي هاتفك.\nبعد أن يعود، اضغط «إلغاء الوقت»، وإلا ينقطع هذه الدقائق كل يوم.' + (before ? '\nالوقت الذي كان محفوظاً له: ' + before + '. احفظه من جديد بعد التجربة.' : '') + note };
      return { ok: true, value: 'حُفظ الوقت في الراوتر: إنترنت ' + label(device) + ' يعمل من ' + shown[0] + ' إلى ' + shown[1] + ' كل يوم، وينقطع خارجه. قرأت ذلك من الراوتر.' + note };
    }
  },
  {
    // The name and key of an Archer C6 or C80, written as the main app does: cSsid and cPskSecret of the two home
    // networks (33|1,1,0 and 33|2,1,0) in one order. The guest network is left alone.
    id: 'archer-wifi', step: 'تغيير الاسم والرمز', kind: 'router', devices: /^(?!time:).*archer\s*c(?:6|80)\b/i, change: true,
    run: function (env) {
      var KEPT = ' لم يتغير شيء.', want = env.want, BANDS = ['33|1,1,0', '33|2,1,0'];
      function no(text) { return { ok: false, text: text }; }
      function kept(name) { try { return JSON.parse(Lab.kept(name) || 'null'); } catch (e) { return null; } }
      function keep(name, value) { Lab.keep(name, value ? JSON.stringify(value) : null); }
      function sign(w) { return Lab.sha256([w.ssid, w.key, w.ssid5, w.key5].join('\n')); }
      // The router keeps spaces and percent signs percent-encoded.
      function code(x) { return x.replace(/%/g, '%25').replace(/ /g, '%20'); }
      function plain(x) { try { return decodeURIComponent(x); } catch (e) { return x; } }
      function names(w) { return w.ssid === w.ssid5 ? '«' + w.ssid + '»' : '«' + w.ssid + '» و«' + w.ssid5 + '» (5G)'; }
      function read() {
        var o = {}, at = '';
        Lab.c80(BANDS.join('#')).split(/\r?\n/).forEach(function (l) {
          var n = l.indexOf(' '), k = n < 0 ? l : l.slice(0, n), v = n < 0 ? '' : l.slice(n + 1);
          if (k === 'id') { at = v.trim(); o[at] = {}; } else if (at) o[at][k] = v;
        });
        if (BANDS.some(function (b) { return !o[b] || !o[b].cSsid || o[b].cPskSecret === undefined; })) return null;
        var w = { ssid: plain(o[BANDS[0]].cSsid), key: plain(o[BANDS[0]].cPskSecret), ssid5: plain(o[BANDS[1]].cSsid), key5: plain(o[BANDS[1]].cPskSecret) };
        [w.key, w.key5].forEach(function (k) { if (k.length >= 8) { Lab.secret(k); Lab.secret(code(k)); } });
        return w;
      }
      if (env.ssid === undefined) return no('هذا الزر يحتاج نسخة المختبر الجديدة، ففيها خانتا الاسم والرمز.' + KEPT);
      if (!/^(change|verify|restore)$/.test(want || '')) return no('افتح «تغيير اسم الشبكة ورمزها» واكتب الاسم والرمز.' + KEPT);
      if (env.key) Lab.secret(env.key);
      var now = read(), last = kept('wifi-new'), before = kept('wifi-old');
      if (!now) return no('لم أستطع قراءة إعداد الشبكتين من الراوتر.' + KEPT);
      if (want === 'verify') {
        if (!last && env.ssid && env.key) { var typed = { ssid: String(env.ssid), key: String(env.key), ssid5: String(env.ssid), key5: String(env.key) }; last = { ssid: typed.ssid, sign: sign(typed) }; }
        if (!last) return no('لا يوجد تغيير محفوظ لهذا الراوتر. اكتب الاسم والرمز في الخانتين ثم اضغط «تأكيد التغيير». اسم الشبكة الآن: ' + names(now));
        if (sign(now) === last.sign) return { ok: true, value: 'تأكد التغيير: قرأت من الراوتر الاسم ' + names(now) + '، والرمز مطابق للمطلوب في الشبكتين.' };
        return no('لم يُحفظ التغيير كما أُرسل. في الراوتر الآن: ' + names(now) + '. المطلوب كان «' + last.ssid + '».');
      }
      var to = { ssid: String(env.ssid), key: String(env.key || ''), ssid5: String(env.ssid), key5: String(env.key || '') };
      if (want === 'restore') {
        if (!before || !before.ssid5) return no('لا يوجد اسم ورمز قديمان محفوظان لهذا الراوتر. اكتب القديمين في الخانتين واضغط «تغيير».' + KEPT);
        to = before;
        [to.key, to.key5].forEach(function (k) { Lab.secret(k); });
        var other = otherWayBack(env, before);
        if (other) return no(other + KEPT);
      }
      if ([to.ssid, to.ssid5].some(function (x) { return !x.trim() || x !== x.trim() || /[\r\n]/.test(x) || unescape(encodeURIComponent(x)).length > 32; })) return no('اسم الشبكة يجب أن يكون من 1 إلى 32 حرفاً (الحرف العربي يُحسب حرفين)، بلا فراغ في أوله أو آخره.' + KEPT);
      if ([to.key, to.key5].some(function (x) { return !/^[\x21-\x7e]{8,63}$/.test(x); })) return no('الرمز يجب أن يكون من 8 إلى 63 حرفاً إنجليزياً أو رقماً، بلا فراغات.' + KEPT);
      if (now.key.length < 8 || now.key5.length < 8) return no('إحدى الشبكتين بلا رمز الآن. فعّل الحماية من صفحة الراوتر أولاً.' + KEPT);
      if (sign(now) === sign(to)) return { ok: true, value: 'هذا هو الاسم والرمز الموجودان الآن.' + KEPT };

      // Written before the order, in case the phone is cut off: the way back, and what to look for afterwards.
      keep('wifi-old', now);
      keep('wifi-new', { ssid: to.ssid, sign: sign(to) });
      [to.key, to.key5].forEach(function (k) { Lab.secret(code(k)); });
      Lab.progress('يرسل الاسم والرمز');
      var said = '', lost = false;
      // Sent once and never repeated.
      try {
        said = Lab.c80([[BANDS[0], to.ssid, to.key], [BANDS[1], to.ssid5, to.key5]].map(function (b) { return 'id ' + b[0] + '\r\ncSsid ' + code(b[1]) + '\r\ncPskSecret ' + code(b[2]); }).join('\r\n'), 'code=1&asyn=0').trim().slice(0, 5);
      } catch (e) { lost = true; said = String(e.message).slice(0, 80); }
      Lab.log('ARCHER WIFI ' + want + ' -> ' + said);
      if (!lost && said !== '00000') {
        keep('wifi-new', last);
        keep('wifi-old', before);
        return no('لم يقبل الراوتر التغيير (' + said + ').');
      }
      var out = lost;
      for (var i = 0; i < 4 && !out; i++) {
        Lab.sleep(2500);
        var seen = null;
        try { seen = read(); } catch (e) { out = true; }
        if (seen && sign(seen) === sign(to)) return { ok: true, value: 'تغيّر الاسم إلى ' + names(to) + ' مع الرمز المطلوب، وقرأت ذلك من الراوتر بعد الحفظ.' };
      }
      var then = ' اتصل الآن بشبكة ' + names(to) + ' بالرمز ' + (want === 'restore' ? 'القديم' : 'الجديد') + '، ثم اضغط «تأكيد التغيير».';
      if (lost) return no('أُرسل، بانتظار التأكيد: انقطع الواي فاي قبل وصول الرد، وهذا طبيعي.' + then + ' إذا لم تظهر الشبكة، فابحث عن الاسم السابق.');
      if (!out) return no('قبل الراوتر الأمر، لكن الاسم والرمز لم يتغيرا بعد عند القراءة. انتظر دقيقة ثم اضغط «تأكيد التغيير».');
      return { ok: true, value: 'قبل الراوتر التغيير، وانقطع الواي فاي كما هو متوقع.' + then };
    }
  },
  {
    // The name and key of a Deco: admin/wireless?form=wlan holds, for each band, the home network under "host" and the
    // guest one beside it, with names and keys in base64. Only the name and key of "host" change, on every band it
    // has and in one order. The main unit passes them on to the others. A Deco M4R (1.8.2) answers 500 and changes
    // nothing, the same whether the name and key go alone, with the rest of "host", or inside the whole answer. The
    // answer, once opened, is a fault of its own program: "attempt to index global 'mode' (a nil value)"; and its page
    // only shows the Wi-Fi. So the M4R is left out (see SKIP) until a new version of it, and the other models may try:
    // one order, through a sign-in of the code's own, which can open a refusal and tell why.
    id: 'deco-wifi', step: 'تغيير الاسم والرمز', kind: 'router', devices: /^(?!time:)(?!.*\bdeco\s*m4r\b).*\bdeco\b/i, change: true,
    run: function (env) {
      var KEPT = ' لم يتغير شيء.', want = env.want, WLAN = 'admin/wireless?form=wlan', rest = '', raw = null, web = null;
      function no(text) { return { ok: false, text: text }; }
      function kept(name) { try { return JSON.parse(Lab.kept(name) || 'null'); } catch (e) { return null; } }
      function keep(name, value) { Lab.keep(name, value ? JSON.stringify(value) : null); }
      function code(x) { return btoa(unescape(encodeURIComponent(x))); }
      function plain(x) { try { return decodeURIComponent(escape(atob(String(x).replace(/\s/g, '')))); } catch (e) { return String(x); } }
      // all: { band: [name, key] }. ssid to key5 are what the app shows and keeps for its own window.
      function wifi(all) {
        var b = Object.keys(all).sort(), a = all[b[0]], z = all[b[1] || b[0]];
        return { ssid: a[0], key: a[1], ssid5: z[0], key5: z[1], all: all };
      }
      function bands(w) { return Object.keys(w.all).sort(); }
      function same(a, b) { return JSON.stringify(bands(a).map(function (k) { return a.all[k]; })) === JSON.stringify(bands(b).map(function (k) { return b.all[k]; })); }
      function sign(w) { return Lab.sha256(bands(w).map(function (k) { return k + '\n' + w.all[k].join('\n'); }).join('\n')); }
      function every(like, ssid, key) { var all = {}; bands(like).forEach(function (k) { all[k] = [ssid, key]; }); return wifi(all); }
      function names(w) {
        var seen = [];
        bands(w).forEach(function (k) { if (seen.indexOf(w.all[k][0]) < 0) seen.push(w.all[k][0]); });
        return seen.map(function (x) { return '«' + x + '»'; }).join(' و');
      }
      function read() {
        var d = decoData(web ? web.ask(WLAN, { operation: 'read' }).o : Lab.decoRaw(WLAN, { operation: 'read' }, false)), all = {};
        if (!d) return null;
        // What must stay as it is: everything but the name and key of the home network.
        raw = d;
        rest = JSON.stringify(d, function (k, v) {
          if (/^channel/.test(k)) return undefined;
          return /^band/.test(k) && v && v.host ? { host: [v.host.enable, v.host.enable_hide_ssid], guest: v.guest } : v;
        });
        Object.keys(d).forEach(function (k) {
          var h = /^band/.test(k) && d[k] && d[k].host;
          if (h && typeof h.ssid === 'string' && typeof h.password === 'string') {
            all[k] = [plain(h.ssid), plain(h.password)];
            if (all[k][1].length >= 8) { Lab.secret(all[k][1]); Lab.secret(h.password); }
          }
        });
        return Object.keys(all).length ? wifi(all) : null;
      }
      if (env.ssid === undefined) return no('هذا الزر يحتاج نسخة المختبر الجديدة، ففيها خانتا الاسم والرمز.' + KEPT);
      if (!/^(change|verify|restore)$/.test(want || '')) return no('افتح «تغيير اسم الشبكة ورمزها» واكتب الاسم والرمز.' + KEPT);
      if (env.key) Lab.secret(env.key);
      var now = read(), last = kept('wifi-new'), before = kept('wifi-old');
      if (!now) return no('لم أستطع قراءة اسم الشبكة ورمزها من الديكو.' + KEPT);
      Lab.log('DECO WIFI ' + want + ' bands ' + bands(now).join(' '));
      if (want === 'verify') {
        if (!last && env.ssid && env.key) last = { ssid: String(env.ssid), sign: sign(every(now, String(env.ssid), String(env.key))) };
        if (!last) return no('لا يوجد تغيير محفوظ لهذا الراوتر. اكتب الاسم والرمز في الخانتين ثم اضغط «تأكيد التغيير». اسم الشبكة الآن: ' + names(now));
        if (sign(now) === last.sign) return { ok: true, value: 'تأكد التغيير: قرأت من الديكو الاسم ' + names(now) + '، والرمز مطابق للمطلوب.' };
        return no('لم يُحفظ التغيير كما أُرسل. في الديكو الآن: ' + names(now) + '. المطلوب كان «' + last.ssid + '».');
      }
      var to = every(now, String(env.ssid), String(env.key || ''));
      if (want === 'restore') {
        if (!before || !before.all) return no('لا يوجد اسم ورمز قديمان محفوظان لهذا الراوتر. اكتب القديمين في الخانتين واضغط «تغيير».' + KEPT);
        to = before;
        bands(to).forEach(function (k) { Lab.secret(to.all[k][1]); });
        var other = otherWayBack(env, before);
        if (other) return no(other + KEPT);
        if (bands(to).join() !== bands(now).join()) return no('شبكات هذا الديكو تغيّرت عن المحفوظة. اكتب القديمين في الخانتين واضغط «تغيير».' + KEPT);
      }
      function any(w, rule) { return bands(w).some(function (k) { return rule(w.all[k][0], w.all[k][1]); }); }
      if (any(to, function (x) { return !x.trim() || x !== x.trim() || /[\r\n]/.test(x) || unescape(encodeURIComponent(x)).length > 32; })) return no('اسم الشبكة يجب أن يكون من 1 إلى 32 حرفاً (الحرف العربي يُحسب حرفين)، بلا فراغ في أوله أو آخره.' + KEPT);
      if (any(to, function (x, key) { return !/^[\x21-\x7e]{8,63}$/.test(key); })) return no('الرمز يجب أن يكون من 8 إلى 63 حرفاً إنجليزياً أو رقماً، بلا فراغات.' + KEPT);
      if (any(now, function (x, key) { return key.length < 8; })) return no('الشبكة بلا رمز الآن. فعّل الحماية من تطبيق Deco أولاً.' + KEPT);
      if (same(now, to)) return { ok: true, value: 'هذا هو الاسم والرمز الموجودان الآن.' + KEPT };

      // The home network as it was read, with the new name and key in it.
      var params = {};
      bands(to).forEach(function (k) {
        var host = JSON.parse(JSON.stringify(raw[k].host));
        host.ssid = code(to.all[k][0]);
        host.password = code(to.all[k][1]);
        Lab.secret(host.password);
        params[k] = { host: host };
      });
      // Whether the Deco's own page changes the Wi-Fi or only shows it: each place in its scripts that speaks of it.
      function look() {
        var base = 'https://' + env.host, files = [], seen = {}, n = 0;
        function get(path) {
          if (seen[path]) return '';
          seen[path] = 1;
          try { var a = Lab.http('GET', base + path, { 'Referer': base + '/webpages/index.html' }); return Number(a.code) === 200 ? a.body || '' : ''; } catch (e) { return ''; }
        }
        var home = get('/webpages/index.html'), m, re = /src\s*=\s*["']([^"'?]+\.js)/ig;
        while ((m = re.exec(home))) files.push(m[1].charAt(0) === '/' ? m[1] : '/webpages/' + m[1].replace(/^\.\//, ''));
        ['networkMap/mapRouter', 'mapRouter', 'networkMap/wirelessInfo', 'networkMap/mapInternet'].forEach(function (x) {
          ['models', 'controllers'].forEach(function (y) { files.push('/webpages/modules/' + x + '/' + y + '.js'); });
        });
        files.slice(0, 30).forEach(function (path) {
          var body = get(path), rule = /form=wlan|wirelessInfoModel"|modules\/[\w\/]*(?:wireless|wifi)[\w\/]*/ig, end = 0, x, k = 0;
          while (k < 3 && n < 12 && (x = rule.exec(body))) {
            if (x.index < end) continue;
            end = x.index + 350; k++; n++;
            Lab.log('DECO WIFI PAGE ' + path + ': ' + readable(body.slice(Math.max(0, x.index - 250), end)));
          }
        });
        Lab.log('DECO WIFI PAGE files ' + files.length + ' places ' + n + ' first page ' + home.length);
      }

      // Written before the order, in case the phone is cut off: the way back, and what to look for afterwards.
      var rest0 = rest, out = false, lost = false, answer = '', why = '';
      Lab.progress('يدخل إلى الديكو');
      try { web = DecoWeb(env); } catch (e) { web = null; Lab.log('DECO WIFI own sign-in: ' + String(e.message).slice(0, 120)); }
      if (!web) return no('لم أستطع فتح دخول خاص إلى الديكو، فلم أرسل الأمر.' + KEPT + ' أرسل تقرير هذه المحاولة.');
      keep('wifi-old', now);
      keep('wifi-new', { ssid: to.ssid, sign: sign(to) });
      Lab.progress('يرسل الاسم والرمز');
      // Sent once and never repeated.
      try {
        var a = web.ask(WLAN, { operation: 'write', params: params }), o = a.o || {};
        answer = a.code === 200 && (o.success === true || Number(o.error_code) === 0) ? '0' : String(o.error_code === undefined ? a.code : o.error_code);
        if (answer !== '0') why = readable(a.text || (a.o ? JSON.stringify(a.o) : '')).replace(/[<>]/g, ' ').trim();
      } catch (e) { out = lost = true; answer = String(e.message).slice(0, 80); }
      var taken = answer === '0';
      for (var i = 0; i < (taken ? 4 : 2) && !out; i++) {
        Lab.sleep(3000);
        var seen = null;
        try { seen = read(); } catch (e) { out = true; }
        if (seen && sign(seen) === sign(to)) {
          Lab.log('DECO WIFI ' + want + ' -> ' + answer);
          return { ok: true, value: 'تغيّر الاسم إلى ' + names(to) + ' مع الرمز المطلوب، وقرأت ذلك من الديكو بعد الحفظ.' + (rest !== rest0 ? '\nتنبيه: تغيّر إعداد آخر في الواي فاي أيضاً. أرسل تقرير هذه المحاولة.' : '') };
        }
        // Changed, but not to what was asked: nothing more is sent.
        if (seen && sign(seen) !== sign(now)) return no('تغيّر اسم الشبكة أو رمزها إلى غير المطلوب. في الديكو الآن: ' + names(seen) + '. أرسل تقرير هذه المحاولة.');
        if (!taken && !seen) out = true;
      }
      var then = ' اتصل الآن بشبكة ' + names(to) + ' بالرمز ' + (want === 'restore' ? 'القديم' : 'الجديد') + '، ثم اضغط «تأكيد التغيير». قد تتأخر قطع الديكو الأخرى دقيقة أو دقيقتين.';
      if (lost || (out && !taken)) {
        Lab.log('DECO WIFI ' + want + ' -> ' + answer + ' ' + why.slice(0, 1500));
        return no('أُرسل، بانتظار التأكيد: انقطع الاتصال بالديكو قبل أن أعرف النتيجة.' + then + ' إذا لم تظهر الشبكة، فابحث عن الاسم السابق.');
      }
      if (out) return { ok: true, value: 'قبل الديكو التغيير، وانقطع الواي فاي كما هو متوقع.' + then };
      if (taken) return no('قبل الديكو الأمر، لكن الاسم والرمز لم يتغيرا بعد عند القراءة. انتظر دقيقة ثم اضغط «تأكيد التغيير».');
      keep('wifi-new', last && last.sign === sign(now) ? last : null);
      keep('wifi-old', before);
      look();
      // Last in the log, where a long report keeps it.
      Lab.log('DECO WIFI ' + want + ' -> ' + answer + ', it says: ' + (why ? why.slice(0, 1500) : '(لم يُفتح الرد)'));
      return no('رفض الديكو الأمر (' + answer + ')، وقرأت منه بعدها: الشبكة ما زالت ' + names(now) + ' ولم يتغير شيء. أرسل تقرير هذه المحاولة.\nما قاله الديكو: ' + (why ? why.slice(0, 500) : 'لم أستطع فتح رده.'));
    }
  },
  {
    // An ONT (fiber and router in one) of any maker: what its sign-in page shows to anyone who opens it. Nothing is
    // sent to it. The maker and the model come from here, and how its page signs in goes to the log for its code.
    id: 'ont-look', step: 'قراءة صفحة ONT', kind: 'ont', devices: /^ONT\b/i, change: false,
    run: function (env) {
      var base = 'http://' + env.host, seen = {}, server = '';
      function get(path) {
        for (var i = 0; i < 4; i++) {
          var a;
          try { a = Lab.http('GET', base + path, { 'Referer': base + '/' }); } catch (e) { return { body: '', path: path }; }
          server = server || String((a.headers || {}).server || '');
          if (!(a.code >= 300 && a.code < 400)) return { body: a.code === 200 ? a.body || '' : '', path: path, code: a.code };
          var to = String((a.headers || {}).location || '');
          if (/^https?:/i.test(to) && to.replace(/^https?:\/\//i, '').split(/[\/:]/)[0] !== env.host) return { body: '', path: path };
          to = to.replace(/^https?:\/\/[^\/]+/i, '') || '/';
          path = to.charAt(0) === '/' ? to : '/' + to;
        }
        return { body: '', path: path };
      }
      Lab.progress('قراءة صفحة الجهاز…');
      var first = get('/'), all = first.body, pages = [first];
      if (!first.code) return { ok: false, text: 'لا يرد أي جهاز على ' + env.host + '. اتصل بواي فاي جهاز ONT أولاً.' };
      function linked(page, rule) {
        var out = [], m;
        while ((m = rule.exec(page.body))) {
          var p = m[1].replace(/^https?:\/\/[^\/]+/i, '').replace(/^\.\//, '');
          if (!p || /^(data|javascript|about):/i.test(p)) continue;
          if (p.charAt(0) !== '/') p = page.path.replace(/[?#].*$/, '').replace(/[^\/]*$/, '') + p;
          if (!seen[p]) { seen[p] = 1; out.push(p); }
        }
        return out;
      }
      // The sign-in form is often in a frame, or behind a page that only moves on.
      linked(first, /<i?frame[^>]+src\s*=\s*["']([^"']+)["']/ig).concat(linked(first, /(?:location(?:\.href)?\s*=|url=)\s*["']?([^"'>\s;]+\.(?:html?|asp|php|gch|cgi))/ig))
        .slice(0, 3).forEach(function (p) { var a = get(p); pages.push(a); all += '\n' + a.body; });
      var scripts = [];
      pages.forEach(function (page) { scripts = scripts.concat(linked(page, /<script[^>]+src\s*=\s*["']([^"']+)["']/ig)); });
      scripts.filter(function (p) { return !/jquery|bootstrap|respond|html5|echarts|lang/i.test(p); }).slice(0, 10).forEach(function (p) {
        var js = get(p).body, at, last = -2000, n = 0, rule = /login|encrypt|RandCount|hex_md5|sha256|base64/ig;
        while ((at = rule.exec(js)) && n < 5) {
          if (at.index - last < 900) continue;
          last = at.index; n++;
          Lab.log('ONT script ' + p + ': ' + readable(js.slice(Math.max(0, last - 200), last + 700)));
        }
      });
      pages.forEach(function (page) {
        Lab.log('ONT page ' + page.path + ' (' + page.body.length + '): ' + readable(page.body.replace(/<style[\s\S]*?<\/style>/gi, '')).slice(0, 3500));
      });
      var title = ((/<title[^>]*>([^<]{2,60})</i.exec(all) || [])[1] || '').trim();
      var said = ((/\b(?:ProductName|ProductType|DeviceModel|ModelName|product_?name|device_?model)["']?\s*[:=]\s*["']([\w .\-]{3,24})["']/i.exec(all) || [])[1] || '').trim();
      var text = server + ' ' + title + ' ' + said + ' ' + all, maker =
        /huawei|echolife|optixstar|GetRandCount|hwlogin/i.test(text) ? 'Huawei' : /\btenda/i.test(text) ? 'Tenda' :
        /\bzte\b|ZXHN|Frm_Logintoken/i.test(text) ? 'ZTE' : /\bnokia\b|alcatel/i.test(text) ? 'Nokia' : /fiberhome/i.test(text) ? 'FiberHome' :
        /tp-?link/i.test(text) ? 'TP-Link' : /v-?sol\b/i.test(text) ? 'VSOL' : '';
      var model = /\d/.test(said) ? said : (/\b((?:HG|EG|HS|HN|OG)\d{1,4}[A-Z]?\w{0,5}|F[46]\d{2}[A-Z]{0,2}|G-\d{3,4}\w?-\w|XC?\d{3}-\w+)\b/.exec(title + ' ' + (maker ? all.replace(/<[^>]*>/g, ' ') : '')) || [])[1] || '';
      model = model.replace(/^(huawei|tenda|zte|nokia)\s*/i, '');
      var name = (maker + ' ' + model).trim();
      if (!name) return { ok: true, value: 'رد الجهاز، ولا يكتب شركته ولا موديله' + (title ? '. عنوان صفحته: ' + title : '') + '. اكتبهما من الملصق.' };
      return { ok: true, value: name + (model ? '' : ' (الموديل غير مكتوب في صفحته، اكتبه من الملصق)'), model: name };
    }
  },
  {
    // The older Tenda pages do not write their model. Once the user has written it, it is remembered on the phone under
    // the router's own address, and told the next time, whatever the network is called then.
    id: 'tenda-name', step: 'موديل الراوتر', kind: 'router', devices: /^tenda/i, change: false,
    run: function (env) {
      var old = OldTenda(env), name = String(env.device || '').replace(/^tenda\s*/i, '').trim();
      // Reads with the sign-in that is already open, and never tries one: some of them lock after a few wrong tries.
      if (!old) return { ok: false, text: 'لم أقرأ عنوان الراوتر.' };
      var id = String((old.read('systemInfo').systemInfo || {}).statusWanMAC || '').toUpperCase().replace(/[^0-9A-F]/g, '');
      if (!/^[0-9A-F]{12}$/.test(id) || /^0+$/.test(id)) return { ok: false, text: 'لم أقرأ عنوان الراوتر.' };
      // The router itself says whether it has a 5 GHz network, and so which names cannot be its own.
      var wifi = (old.json('/goform/getWifi?modules=wifiBasicCfg') || {}).wifiBasicCfg, two = wifi && typeof wifi.wifiSSID === 'string' ? wifi.wifiSSID_5G !== undefined : null;
      function fits(x) { return two === null || !(two ? /^(?:f|n)\d/i : /^ac\d/i).test(x); }
      var known = Lab.kept('mac:' + id + '|model');
      if (known && !fits(known)) { Lab.keep('mac:' + id + '|model', null); known = null; }
      if (!name) return known ? { ok: true, value: known, model: known } : { ok: false, text: 'لم يُكتب موديل هذا الراوتر من قبل.' };
      var bands = two ? 'شبكتان (2.4 و5)' : 'شبكة 2.4 فقط';
      if (!fits(name)) return { ok: false, model: known || '', text: 'الموديل المكتوب لا يطابق هذا الراوتر: كتبت ' + name + '، وفي الراوتر ' + bands + '.' + (known ? ' وهو محفوظ باسم ' + known + '.' : ' اقرأ الموديل من ملصقه.') };
      // Both could be true, so the user says which. Builds before that question take the name as it is written.
      if (known && known.toLowerCase() !== name.toLowerCase() && env.want !== 'keep' && env.build >= 13) return {
        ok: false, model: known, text: 'الموديل المكتوب يختلف عن المحفوظ: هذا الراوتر محفوظ باسم ' + known + '، وكتبت ' + name + '.',
        offer: { title: 'موديل الراوتر', text: 'يُحفظ هذا الراوتر باسم ' + name + ' بدل ' + known + '.', button: 'نعم، هو ' + name, want: 'keep' }
      };
      if (!known || known.toLowerCase() !== name.toLowerCase()) Lab.keep('mac:' + id + '|model', name);
      return { ok: true, value: name };
    }
  },
  {
    // Reading only: how a router's own page saves the name and the key of its Wi-Fi, so that the change is written
    // from what the router itself sends. Names of networks stay readable; keys are hidden.
    id: 'wifi-way', step: 'طريقة تغيير الشبكة', kind: 'router', devices: /tenda\s*(?:ac(?:6|8|19)|f3)\b|wr845n|huawei/i, change: false,
    run: function (env) {
      var tail = [], found = false, KEPT = ' لم يتغير شيء.', d = env.device || '';
      function no(text) { return { ok: false, text: text }; }
      function put(name, code) { code = readable(code); if (code.length > 30 && name.indexOf('common.js') < 0) found = true; for (var i = 0; i < code.length; i += 3500) tail.push('WIFI ' + name + ' ' + code.slice(i, i + 3500)); }
      // The parts of a script around some words, joined where they touch.
      function near(name, code, words, before, after, most) {
        var re = new RegExp(words, 'g'), m, spans = [];
        code = code.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\s+/g, ' ');
        while ((m = re.exec(code))) {
          var from = Math.max(0, m.index - before), to = Math.min(code.length, m.index + after), last = spans[spans.length - 1];
          if (last && from <= last[1]) last[1] = Math.max(last[1], to); else spans.push([from, to]);
        }
        if (spans.length) put('[' + name + ' ' + code.length + ']', spans.map(function (x) { return code.slice(x[0], x[1]); }).join(' ~~ ').slice(0, most));
      }
      function state(name, o) {
        (function learn(x) { Object.keys(x || {}).forEach(function (k) { if (x[k] && typeof x[k] === 'object') learn(x[k]); else if (/pwd|pass|key|psk/i.test(k) && String(x[k]).length >= 8) Lab.secret(String(x[k])); }); })(o);
        tail.push('WIFI now ' + name + ' ' + (o ? JSON.stringify(o, function (k, v) { return v && typeof v !== 'object' && /pwd|pass|key|psk/i.test(k) && !/^(true|false)$/.test(v) ? '(' + String(v).length + ' chars)' : v; }).slice(0, 3000) : 'no answer'));
      }
      Lab.progress('يدخل إلى الراوتر');
      if (/huawei/i.test(d)) {
        var hw = Huawei(env), not = hw.login();
        if (not) return no(not + KEPT);
        var text = function (path) { try { var a = hw.page(path); return a.code === 200 ? a.body : ''; } catch (e) { return ''; } };
        try {
          Lab.progress('يقرأ صفحة الواي فاي');
          // The pages of its menu that speak of the Wi-Fi, each with its own script.
          var views = ((text('/router/router.js').match(/\/views\/[\w\/]+/g) || []).concat(['/views/wifi/wifi', '/views/wlan/wlan', '/views/guide/guide'])).filter(function (x, i, a) { return /wi-?fi|wlan|guide/i.test(x) && a.indexOf(x) === i; });
          tail.push('WIFI views ' + views.join(' '));
          views.slice(0, 9).forEach(function (x) {
            Lab.sleep(150);
            near(x, text(x + '.js'), 'WlanGuideBasic\\w*|WpaPreSharedKey|WlanGuideSetting|(?:rsa|RSA)\\w*[eE]ncrypt|_scram\\b', 350, 900, 6000);
          });
          near('api.js', text('/js/api.js'), 'WlanGuideBasic|wlanwifisync|publickey', 60, 160, 1200);
          state('WlanGuideBasic', hw.get('ntwk/WlanGuideBasic?type=notshowpassall'));
        } finally { hw.logout(); }
      } else if (/wr845n/i.test(d)) {
        var t = TpCgi(env), why = t.login();
        if (why) return no(why + KEPT);
        Lab.progress('يقرأ صفحة الواي فاي');
        ['wlBasic.htm', 'wlSec.htm'].forEach(function (x) {
          var html = t.get('/main/' + x) || t.get('/' + x);
          Lab.sleep(150);
          if (html) near(x, t.script(html), '\\$\\.(?:act|exe|cgi)\\(', 700, 500, 7000);
        });
        // A field that it does not know makes the whole question fail; then the known ones alone.
        state('LAN_WLAN', t.ask(5, 'LAN_WLAN', ['name', 'enable', 'SSID', 'beaconType', 'basicAuthenticationMode', 'basicEncryptionModes', 'WPAAuthenticationMode', 'WPAEncryptionModes', 'IEEE11iAuthenticationMode', 'IEEE11iEncryptionModes', 'X_TP_PreSharedKey', 'X_TP_GroupKeyUpdateInterval']) || t.ask(5, 'LAN_WLAN', ['SSID', 'beaconType', 'X_TP_PreSharedKey']));
      } else if (/ac19\b/i.test(d)) {
        var m = TendaMaster(env), whyNot = m.login();
        if (whyNot) return no(whyNot + KEPT);
        Lab.progress('يقرأ صفحة الواي فاي');
        var page = (/["']wrl_ssid_pwd["']\s*:[^;]{0,120}?["']([\w.-]+\.html)["']/.exec(m.file('/js/main.js')) || /["']wrl_ssid_pwd["'][^;]{0,160}?["']([\w.-]+\.html)["']/.exec(m.file('/js/main.js')) || [])[1] || 'wireless_ssid.html', html = m.file('/' + page), all = html;
        put('[' + page + ' fields]', (html.match(/<(?:input|select|option)\b[^>]*>/gi) || []).join(' ').slice(0, 3500));
        (html.match(/src\s*=\s*["'][^"'?]+\.js/gi) || []).forEach(function (x) {
          x = x.replace(/^src\s*=\s*["']\.?\/?/i, '');
          if (/libs\/|lang\/|macro_config|public|reasy/i.test(x)) return;
          Lab.sleep(150);
          near(x, m.file('/' + x), 'getSubmitData|WifiBasicSet|checkData|encode|encrypt', 100, 2600, 9000);
        });
        state('WifiBasicGet', m.json('WifiBasicGet'));
      } else {
        var old = OldTenda(env);
        if (!old) return no('لم تظهر الصفحة المعروفة لهذا الراوتر على هذا العنوان.' + KEPT);
        if (!old.enter()) return no(old.refused + KEPT);
        Lab.progress('يقرأ صفحة الواي فاي');
        var code = old.file('/js/wireless.js');
        near('wireless.js', code, 'beforeSubmit\\s*=', 0, 1500, 1500);
        near('wireless.js', code, /moduleName\s*=\s*"wifiBasicCfg"/.test(code) ? 'moduleName\\s*=\\s*"wifiBasicCfg"' : 'getSubmitData', 100, 9000, 9000);
        near('common.js', old.file('/js/libs/common.js'), 'function objToString|objToString\\s*=', 0, 700, 700);
        state('getWifi', old.json('/goform/getWifi?modules=wifiBasicCfg'));
      }
      // Last in the log, whose end is what a long report keeps.
      tail.forEach(function (x) { Lab.log(x); });
      if (!found) return no('دخلت، لكن لم أجد في صفحات الراوتر كيف يحفظ الاسم والرمز.' + KEPT + ' أرسل تقرير الراوتر كاملاً.');
      return { ok: true, value: 'قرأت كيف يحفظ الراوتر اسم الشبكة ورمزها. لم يتغير شيء.\nأرسل تقرير الراوتر كاملاً.' };
    }
  },
  {
    // The sign-in and first readings of an AC19. Only readings that its own scripts use are asked for.
    id: 'ac19-read', step: 'فحص سريع', kind: 'router', devices: /tenda\s*ac19\b/i, change: false,
    run: function (env) {
      Lab.progress('يدخل إلى الراوتر');
      var t = TendaMaster(env), why = t.login(), lines = [], flat = [], data = {};
      if (why) return { ok: false, text: why };
      function add(name, value) { lines.push(value || value === 0 ? '✓ ' + name + ': ' + value : '✗ ' + name); }
      Lab.progress('يقرأ الأجهزة والشبكة');
      var code = ['main', 'wrl_ssid_pwd', 'online_list', 'system_status'].map(function (x) { Lab.sleep(150); return t.file('/js/' + x + '.js'); }).join('\n');
      ['GetRouterStatus', 'WifiBasicGet', 'GetSystemStatus', 'GetSysStatus', 'getOnlineList'].forEach(function (x) { if (code.indexOf('goform/' + x) >= 0) data[x] = t.json(x); });
      // The page of the Wi-Fi name and key brings its own script, whose name is read from it.
      var page = (/["']wrl_ssid_pwd["']\s*:[^;]{0,120}?["']([\w.-]+\.html)["']/.exec(code) || [])[1] || 'wrl_ssid_pwd.html', html = t.file('/' + page), own = html;
      (html.match(/src\s*=\s*["'][^"'?]+\.js/gi) || []).forEach(function (x) {
        x = x.replace(/^src\s*=\s*["']\.?\/?/i, '');
        if (/libs\/|lang\/|macro_config|public|reasy/i.test(x)) return;
        Lab.sleep(150);
        own += '\n' + t.file('/' + x);
      });
      var asks = (own.match(/goform\/\w+/g) || []).map(function (x) { return x.slice(7); }).filter(function (x, i, a) { return a.indexOf(x) === i; });
      Lab.log('AC19 Wi-Fi page ' + page + ' ' + html.length + ', scripts ' + (html.match(/src\s*=\s*["'][^"'?]+\.js/gi) || []).join(' ') + ', asks ' + asks.join(' '));
      asks.filter(function (x) { return /^get|get$/i.test(x) && !/guest/i.test(x) && !data[x]; }).slice(0, 3).forEach(function (x) { data[x] = t.json(x); });
      Lab.log('AC19 readings its scripts name: ' + (code.match(/goform\/\w+/g) || []).filter(function (x, i, a) { return a.indexOf(x) === i; }).join(' ').replace(/goform\//g, ''));
      Object.keys(data).forEach(function (x) { Lab.log('AC19 ' + x + ' ' + (data[x] ? t.show(data[x]).slice(0, 2500) : 'no answer')); });
      (function walk(o) { Object.keys(o || {}).forEach(function (k) { if (o[k] && typeof o[k] === 'object') walk(o[k]); else flat.push([k, String(o[k] === null || o[k] === undefined ? '' : o[k])]); }); })(data);
      function each(re) { return flat.filter(function (x) { return re.test(x[0]) && x[1]; }).map(function (x) { return x[1]; }).filter(function (x, i, a) { return a.indexOf(x) === i; }); }
      var up = each(/^(adv_?)?(run|up|sysRun|sysUp|running|system_?up)_?time$/i)[0], list = data.getOnlineList, count = each(/^clientNum$/i)[0];
      add('نوع الراوتر', 'Tenda AC19');
      add('الدخول', 'تم');
      add('عدد المتصلين', /^\d+$/.test(count || '') ? Number(count) : Array.isArray(list) ? list.length : null);
      add('اسم الشبكة', each(/^(?:(?:wrl|wifi|adv_wrl)?_?ssid_?(?:5g|24g|2g)?|wl(?:24|5)gName)$/i).join('، '));
      // Shown on the screen only: the lab hides it wherever it is saved or copied.
      add('رمز الشبكة', each(/^(?:wrl|wifi|wl)_?(?:24g|5g)?_?(?:pwd|password|key)_?(?:5g|24g|2g)?$/i).join('، '));
      add('مدة تشغيل الجهاز', up ? (/^\d+$/.test(up) ? Lab.time(up) : up) : null);
      var good = lines.filter(function (x) { return x.charAt(0) === '✓'; }).length;
      return { ok: true, value: 'نجح ' + good + ' من ' + lines.length + '\n' + lines.join('\n') };
    }
  },
  {
    // Reading only: the parts of the AC19's own scripts that send its orders, so that nothing is guessed later.
    id: 'ac19-orders', step: 'أوامر AC19', kind: 'router', devices: /tenda\s*ac19\b/i, change: false,
    run: function (env) {
      Lab.progress('يدخل إلى الراوتر');
      var t = TendaMaster(env), why = t.login(), tail = [], found = [], missing = [], seen = '';
      if (why) return { ok: false, text: why + ' لم يتغير شيء.' };
      Lab.progress('يقرأ ملفات الأوامر');
      function clean(code) { return code.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/^\s*\/\/.*$/gm, ' ').replace(/\s+/g, ' '); }
      function step(title, names, words, most, after) {
        var got = false, left = most;
        names.forEach(function (x) {
          if (left < 300) return;
          var code = clean(t.file('/js/' + x + '.js')), spans = [], m, re = new RegExp(words, 'g');
          Lab.sleep(150);
          // A page can carry its script in itself.
          if (!code) { var html = t.file('/' + x + '.html'); code = clean((html.match(/<script\b[^>]*>[\s\S]*?<\/script>/gi) || []).join(' ').replace(/<\/?script[^>]*>/gi, ' ')); }
          seen += ' ' + code;
          while ((m = re.exec(code))) {
            var from = Math.max(0, m.index - (after ? 60 : 700)), to = Math.min(code.length, m.index + (after || 600)), last = spans[spans.length - 1];
            if (last && from <= last[1]) last[1] = to; else spans.push([from, to]);
          }
          var out = spans.map(function (y) { return code.slice(y[0], y[1]); }).join(' ~~ ').slice(0, left);
          if (!out) return;
          got = true;
          left -= out.length;
          for (var i = 0; i < out.length; i += 3500) tail.push('ORDER ' + title + ' [' + x + ' ' + code.length + '] ' + out.slice(i, i + 3500));
        });
        (got ? found : missing).push(title);
      }
      // The other orders are written already (below): what is left is the installing of an update.
      step('الحظر', ['online_list'], 'function (?:getBlackList|delBlack\\w*|initBlackList)', 3500, 1200);
      step('الإدارة عن بعد', ['remote_web'], 'getSubmitData', 1800, 1500);
      step('التحديث', ['directupgrade'], 'function (?:queryUpgradeStatus|dowloadSoft)', 9000, 6500);
      // How they stand now, for the codes that will read them back.
      ['GetRemoteWebCfg', 'getOnlineList', 'getBlackRuleList', 'GetSystemStatus'].forEach(function (x) { if (seen.indexOf('goform/' + x) >= 0) { var o = t.json(x); tail.push('ORDER now ' + x + ' ' + (o ? t.show(o).slice(0, 700) : 'no answer')); } });
      // Last in the log, whose end is what a long report keeps.
      tail.forEach(function (x) { Lab.log(x); });
      if (!found.length) return { ok: false, text: 'دخلت، لكن لم أجد الأوامر في ملفات الراوتر. لم يتغير شيء. أرسل تقرير الراوتر كاملاً.' };
      return { ok: true, value: 'قرأت طريقة: ' + found.join('، ') + '. لم يتغير شيء.' + (missing.length ? '\nلم أجد: ' + missing.join('، ') : '') + '\nأرسل تقرير الراوتر كاملاً لأكتب أوامره.' };
    }
  },
  {
    // The form of its own system_reboot.html.
    id: 'ac19-restart', step: 'إعادة تشغيل', kind: 'router', devices: /tenda\s*ac19\b/i, change: true,
    run: function (env) {
      var t = TendaMaster(env), why = t.login(), a = null, lost = '', down = false;
      if (why) return { ok: false, text: why + ' لم يُرسل شيء.' };
      if (!/action\s*=\s*["']\/?goform\/SysToolReboot["']/.test(t.file('/system_reboot.html'))) return { ok: false, text: 'لم أجد أمر إعادة التشغيل في صفحة الراوتر، فلم يُرسل شيء.' };
      Lab.progress('يرسل أمر إعادة التشغيل');
      // Sent once and never repeated: without an answer it may still have arrived.
      try { a = t.send('SysToolReboot', 'action=0'); } catch (e) { lost = String(e.message).slice(0, 80); }
      if (a && a.code >= 400) return { ok: false, text: 'لم يقبل الراوتر أمر إعادة التشغيل (' + a.code + ').' };
      for (var i = 0; i < 12 && !down; i++) {
        Lab.sleep(2000);
        try { down = Lab.http('GET', 'http://' + env.host + '/login.html', {}).code === 0; } catch (e) { down = true; }
      }
      if (!down) return { ok: false, text: 'أُرسل الأمر' + (lost ? ' وانقطع الاتصال (' + lost + ')' : '') + '، لكن الراوتر لم ينقطع خلال 24 ثانية. لم يُعَد تشغيله على الأغلب.' };
      return { ok: true, value: 'قبل الراوتر إعادة التشغيل، وانقطع فعلاً. انتظر دقيقتين حتى يعود.' };
    }
  },
  {
    // Its own remote_web.js: 0.0.0.0 is every address. Read back afterwards.
    id: 'ac19-remote', step: 'الإدارة عن بعد', kind: 'router', devices: /tenda\s*ac19\b/i, change: true,
    run: function (env) {
      var want = /^(read|close)$/.test(env.want) ? env.want : 'open', port = String(env.port || '8080');
      function no(text) { return { ok: false, text: text }; }
      var t = TendaMaster(env), why = t.login();
      if (why) return no(why + ' لم يتغير شيء.');
      function read() { var o = t.json('GetRemoteWebCfg'); return o && /^[01]$/.test(String(o.remoteWebEn)) && /^\d+$/.test(String(o.remotePort)) && o.remoteIp !== undefined ? { on: String(o.remoteWebEn) === '1', port: String(o.remotePort), who: String(o.remoteIp) } : null; }
      function state(s) { return !s.on ? 'مغلقة' : 'مفتوحة على المنفذ ' + s.port + (s.who === '0.0.0.0' ? ' لكل العناوين' : ' للعنوان ' + s.who + ' فقط'); }
      var now = read();
      if (!now) return no('لم أستطع قراءة إعداد الإدارة عن بعد من الراوتر، ولم يتغير شيء.');
      if (want === 'read') return { ok: true, value: 'الإدارة عن بعد ' + state(now) };
      if (want === 'open' && !(Number(port) >= 1024 && Number(port) <= 65535)) return no('اختر منفذاً من 1024 إلى 65535. لم يتغير شيء.');
      function done(s) { return want === 'close' ? !s.on : s.on && s.port === port && s.who === '0.0.0.0'; }
      var already = done(now), said = '';
      if (!already) {
        Lab.progress(want === 'open' ? 'يفتح الإدارة عن بعد' : 'يغلق الإدارة عن بعد');
        // Sent once; what counts is what the router says afterwards.
        try {
          said = 'errCode ' + t.send('SetRemoteWebCfg', want === 'open' ? 'remoteWebEn=1&remoteIp=0.0.0.0&remotePort=' + port : 'remoteWebEn=0&remoteIp=' + encodeURIComponent(now.who || '0.0.0.0') + '&remotePort=' + now.port).err;
        } catch (e) { said = String(e.message).slice(0, 80); }
        now = null;
        for (var i = 0; i < 5; i++) {
          Lab.sleep(2000);
          var seen = null;
          try { seen = read(); } catch (e) { }
          if (seen) now = seen;
          if (now && done(now)) break;
        }
        if (!now) return no('أُرسل الأمر (' + said + ')، ولم أستطع قراءة الحالة بعده. اضغط «قراءة الحالة» بعد دقيقة.');
        if (!done(now)) return no('لم يقبل الراوتر التغيير (' + said + '). الإدارة عن بعد الآن ' + state(now) + '.');
      }
      var text = 'الإدارة عن بعد ' + state(now) + (already ? '، وكانت كذلك قبل المحاولة.' : '، وقرأت ذلك من الراوتر بعد الحفظ.');
      if (want === 'open') {
        var ip = '';
        try { ip = ((t.json('GetRouterStatus') || {}).wanInfo || [{}])[0].wanIp || ''; } catch (e) { }
        if (/^(?!0\.)\d+(\.\d+){3}$/.test(ip)) {
          text += ' عنوانه من الخارج: http://' + ip + ':' + now.port;
          if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(ip)) text += ' (هذا عنوان داخلي من الشبكة الأعلى، فيُفتح منها فقط لا من الإنترنت)';
        }
      }
      return { ok: true, value: text };
    }
  },
  {
    // Its own online_list.js: one order puts a device on the black list, another takes it off. How the second one is
    // written is read from that script before anything is blocked, so that no device stays blocked for good.
    id: 'ac19-block', step: 'الحظر', kind: 'router', devices: /tenda\s*ac19\b/i, change: true,
    list: function (env) { return this.run(env, true); },
    run: function (env, listOnly) {
      var MAC = /^([0-9A-F]{2}:){5}[0-9A-F]{2}$/, KEPT = ' لم يتغير شيء.';
      function no(text) { return { ok: false, text: text }; }
      function norm(m) { return String(m || '').toUpperCase().replace(/-/g, ':'); }
      var t = TendaMaster(env), why = t.login();
      if (why) return no(why + KEPT);
      Lab.progress('يقرأ الأجهزة والمحظورين');
      var names = {};
      try { names = JSON.parse(Lab.kept('ac19-names') || '{}') || {}; } catch (e) { names = {}; }
      function read() {
        var on = t.json('getOnlineList'), off = t.json('getBlackRuleList');
        if (!Array.isArray(on) || !on.length || !on[0].localhostMac || !Array.isArray(off)) return null;
        // The black list has no names, so the name is kept on the phone when a device is blocked.
        function one(x) { return { name: x.devName || names[norm(x.deviceId)] || norm(x.deviceId), ip: x.ip || '', mac: norm(x.deviceId) }; }
        var black = off.map(one).filter(function (x) { return MAC.test(x.mac); });
        return {
          type: on[0].macFilterType, me: norm(on[0].localhostMac), black: black, held: function (m) { return black.some(function (x) { return x.mac === m; }); },
          on: on.slice(1).map(one).filter(function (x) { return MAC.test(x.mac) && !black.some(function (b) { return b.mac === x.mac; }); })
        };
      }
      var now = read();
      if (!now || !MAC.test(now.me)) return no('لم أستطع قراءة قائمة الأجهزة من الراوتر.' + KEPT);
      if (listOnly) {
        now.on.forEach(function (x) { x.blocked = false; });
        now.black.forEach(function (x) { x.blocked = true; });
        return now.on.filter(function (x) { return x.mac !== now.me; }).concat(now.black);
      }
      var mac = norm(env.mac), block = env.want === 'block', one = now.on.concat(now.black).filter(function (x) { return x.mac === mac; })[0];
      if (!MAC.test(mac) || !/^(block|unblock)$/.test(env.want || '')) return no('اختر جهازاً من زر «الحظر».' + KEPT);
      if (now.held(mac) === block) return { ok: true, value: (one ? one.name : mac) + (block ? ' محظور أصلاً.' : ' غير محظور أصلاً.') };
      if (mac === now.me) return no('هذا هاتفك.' + KEPT);
      if (block && !one) return no('لم يعد هذا الجهاز متصلاً. حدّث القائمة ثم أعد المحاولة.' + KEPT);
      if (block && now.type !== 'black') return no('الراوتر مضبوط على السماح لأجهزة محددة فقط، فلا يعمل الحظر معه.' + KEPT);
      if (block && now.black.length >= 30) return no('وصل الراوتر إلى الحد الأعلى: 30 محظوراً. ألغِ حظر جهاز أولاً.' + KEPT);
      var code = t.file('/js/online_list.js').replace(/\s+/g, ' '), at = code.search(/goform\/delBlackRule/), part = at < 0 ? '' : code.slice(Math.max(code.lastIndexOf('function', at), at - 700, 0), at + 200);
      var field = at < 0 ? null : (/["'](\w+)=["']\s*\+\s*\w*(?:[mM]ac|deviceId)\w*\s*[;,)]/.exec(part) || [])[1];
      if (field !== 'mac') {
        Lab.log('AC19 unblock part: ' + code.slice(Math.max(0, at - 2200), at + 900));
        return no('لم تتضح طريقة إلغاء الحظر في ملف الراوتر، فلم أرسل شيئاً. أرسل تقرير هذه المحاولة.');
      }
      Lab.progress(block ? 'يحظر ' + one.name : 'يلغي الحظر');
      var said = '', name = one ? one.name : mac;
      // Sent once, with the address as the router itself writes it; what counts is what it says afterwards.
      try { said = 'errCode ' + t.send(block ? 'setBlackRule' : 'delBlackRule', 'mac=' + mac.toLowerCase()).err; } catch (e) { said = String(e.message).slice(0, 80); }
      now = null;
      for (var i = 0; i < 6; i++) {
        Lab.sleep(2500);
        var seen = null;
        try { seen = read(); } catch (e) { }
        if (seen) now = seen;
        if (now && now.held(mac) === block) break;
      }
      if (!now) return no('أُرسل الأمر (' + said + ')، ولم أستطع قراءة القائمة بعده. افتح «الحظر» بعد دقيقة لترى الحالة.');
      if (now.held(mac) !== block) return no('لم يقبل الراوتر التغيير (' + said + ').');
      if (block) names[mac] = name; else delete names[mac];
      try { Lab.keep('ac19-names', JSON.stringify(names)); } catch (e) { }
      return { ok: true, value: (block ? 'حُظر ' : 'أُلغي حظر ') + name + '، وقرأت ذلك من الراوتر بعد الحفظ.' + (block ? ' جرّب على ذلك الجهاز: هل انقطع الإنترنت؟ وهل بقي متصلاً بالواي فاي؟' : '') };
    }
  },
  {
    // Its own directupgrade.js: "queryversion" only asks. Installing is another order, not written yet.
    id: 'ac19-update', step: 'التحديث', kind: 'router', devices: /tenda\s*ac19\b/i, change: false,
    run: function (env) {
      function no(text) { return { ok: false, text: text + ' لم يُثبَّت شيء.' }; }
      var t = TendaMaster(env), why = t.login();
      if (why) return no(why);
      function ask(what) { return t.json('cloudv2?' + what + '&rand='); }
      var now = ((t.json('GetRouterStatus') || {}).onlineUpgradeInfo || {}).curVersion || '', wan = ask('module=wansta&opt=query'), v = null;
      if (wan && Number(wan.wan_sta) === 0) return no('لا يوجد إنترنت في الراوتر، فلم يستطع البحث.');
      Lab.progress('يطلب من الراوتر البحث عن تحديث');
      // 19 is "still connecting"; its page asks again every two seconds.
      for (var i = 0; i < 15; i++) {
        v = (ask('module=olupgrade&opt=queryversion') || {}).ver_info || null;
        if (v && Number(v.err_code) !== 19) break;
        Lab.sleep(2000);
      }
      Lab.log('AC19 UPDATE now ' + now + ', answer ' + JSON.stringify(v).slice(0, 1500));
      if (!v) return no('لم يرد الراوتر على البحث.');
      if (Number(v.err_code) !== 0) return no('لم يصل الراوتر إلى خادم التحديث (الخطأ ' + v.err_code + '). حاول لاحقاً.');
      if (Number(v.resp_type) === 1) return { ok: true, value: 'لا يوجد تحديث: بحث الراوتر ولم يجد نسخة أحدث من ' + now + '.' };
      var d = v.detail || {};
      if (Number(v.resp_type) !== 0 || !d.newest_ver) return no('لم تُعرف نتيجة البحث.');
      return { ok: true, value: 'يوجد تحديث: نسخة الراوتر ' + now + '، والجديدة ' + d.newest_ver + (d.update_date ? ' (' + d.update_date + ')' : '') + '. لم يُثبَّت شيء. التثبيت من هنا غير جاهز بعد: شغّل «أوامر AC19» وأرسل التقرير.' };
    }
  },
  {
    // The restart button of the AC6's own page (system.js): one order, answered with errCode 100.
    id: 'tenda-ac6-restart', step: 'إعادة تشغيل', kind: 'router', devices: /tenda\s*ac6\b/i, change: true,
    run: function (env) {
      var old = OldTenda(env);
      if (!old) return { ok: false, text: 'لم تظهر الصفحة المعروفة لهذا الراوتر على هذا العنوان، فلم يُرسل شيء.' };
      if (!old.enter()) return { ok: false, text: old.refused + ' لم يُرسل شيء.' };
      Lab.progress('يرسل أمر إعادة التشغيل');
      var a;
      // Sent once and never repeated: without an answer it may still have arrived.
      try { a = old.post('/goform/sysReboot', 'module1=sysOperate&action=reboot'); } catch (e) { a = { lost: String(e.message).slice(0, 80) }; }
      if (!a.lost && !(a.answer && Number(a.answer.errCode) === 100)) return { ok: false, text: 'لم يقبل الراوتر أمر إعادة التشغيل (' + (a.answer ? 'errCode ' + a.answer.errCode : a.code + ' ' + a.text) + ').' };
      var down = false;
      for (var i = 0; i < 10 && !down; i++) {
        Lab.sleep(2000);
        try { down = Lab.http('GET', 'http://' + env.host + '/login.html', {}).code === 0; } catch (e) { down = true; }
      }
      if (a.lost && !down) return { ok: false, text: 'انقطع الاتصال عند الإرسال، والراوتر ما زال يعمل. لم يُعَد تشغيله (' + a.lost + ').' };
      return { ok: true, value: 'قبل الراوتر إعادة التشغيل' + (down ? '، وانقطع فعلاً.' : '، ولم ينقطع خلال 20 ثانية.') + ' انتظر دقيقتين حتى يعود.' };
    }
  },
  {
    // The AC6's own page (net-control.js) sends its whole list each time: the devices with internet as "onlineList",
    // the blocked ones as "macFilter". Everything is read first and sent back with one device moved.
    id: 'tenda-ac6-block', step: 'الحظر', kind: 'router', devices: /tenda\s*ac6\b/i, change: true,
    list: function (env) { return this.run(env, true); },
    run: function (env, listOnly) {
      function no(text) { return { ok: false, text: text }; }
      function norm(m) { return String(m || '').toUpperCase().replace(/-/g, ':'); }
      function clean(t) { return String(t || '').replace(/[\t\r\n]/g, ' '); }
      var old = OldTenda(env), MAC = /^([0-9A-F]{2}:){5}[0-9A-F]{2}$/;
      if (!old) return no('لم تظهر الصفحة المعروفة لهذا الراوتر على هذا العنوان، ولم يتغير شيء.');
      if (!old.enter()) return no(old.refused + ' لم يتغير شيء.');
      function read() {
        var a = old.json('/goform/getQos?modules=localhost,onlineList,macFilter') || {}, f = a.macFilter;
        if (!Array.isArray(a.onlineList) || !f || !Array.isArray(f.macFilterList) || !f.curFilterMode) return null;
        var o = {
          mode: f.curFilterMode, me: (a.localhost || {}).localhost || '',
          deny: f.macFilterList.filter(function (x) { return x.filterMode !== 'pass'; }).map(function (x) { return { mac: norm(x.mac), host: clean(x.hostname), remark: clean(x.remark), ip: '' }; })
        };
        function denied(mac) { return o.deny.some(function (x) { return x.mac === mac; }); }
        o.on = a.onlineList.map(function (x) {
          return { mac: norm(x.qosListMac), host: clean(x.qosListHostname), remark: clean(x.qosListRemark), ip: x.qosListIP || '', up: parseInt(x.qosListUpLimit, 10), down: parseInt(x.qosListDownLimit, 10) };
        }).filter(function (x) { return !denied(x.mac); });
        o.whole = o.on.length > 0 && o.on.concat(o.deny).every(function (x) { return MAC.test(x.mac); }) && o.on.every(function (x) { return x.up >= 0 && x.down >= 0; });
        o.denied = denied;
        return o;
      }
      function name(x) { return x.remark || x.host || x.mac; }
      var now = read(), KEPT = ' لم يتغير شيء.';
      if (!now) return no('لم أستطع قراءة قائمة الأجهزة من الراوتر.' + KEPT);
      if (listOnly) {
        if (!now.me) return no('لم أعرف أي جهاز هو هاتفك، فلم أعرض القائمة.');
        return now.on.filter(function (x) { return x.ip !== now.me; }).map(function (x) { return { name: name(x), ip: x.ip, mac: x.mac, blocked: false }; })
          .concat(now.deny.map(function (x) { return { name: name(x), ip: '', mac: x.mac, blocked: true }; }));
      }
      var mac = norm(env.mac), block = env.want === 'block';
      if (!MAC.test(mac) || !/^(block|unblock)$/.test(env.want || '')) return no('اختر جهازاً من زر «الحظر».' + KEPT);
      if (now.mode !== 'deny') return no('الراوتر مضبوط على السماح لأجهزة محددة فقط، فلا يعمل الحظر معه.' + KEPT);
      if (!now.whole) return no('قائمة الأجهزة في الراوتر ناقصة، فلم أرسلها.' + KEPT);
      var one = now.on.concat(now.deny).filter(function (x) { return x.mac === mac; })[0];
      if (now.denied(mac) === block) return { ok: true, value: (one ? name(one) : mac) + (block ? ' محظور أصلاً.' : ' غير محظور أصلاً.') };
      if (block && !one) return no('لم يعد هذا الجهاز متصلاً. حدّث القائمة ثم أعد المحاولة.' + KEPT);
      if (block && (!now.me || one.ip === now.me)) return no('هذا هاتفك أو لم أستطع التأكد أنه ليس هاتفك.' + KEPT);
      if (block && now.deny.length >= 10) return no('وصل الراوتر إلى الحد الأعلى: 10 محظورين. ألغِ حظر جهاز أولاً.' + KEPT);
      var before = now.deny.map(function (x) { return x.mac; });
      var on = now.on.filter(function (x) { return x.mac !== mac; }), deny = now.deny.filter(function (x) { return x.mac !== mac; });
      if (block) deny.push(one);
      function lines(list, access) { return list.map(function (x) { return [x.host, x.remark, x.mac.toLowerCase(), access ? x.up : 0, access ? x.down : 0, access].join('\t'); }).join('\n'); }
      Lab.progress(block ? 'يحظر ' + name(one) : 'يلغي الحظر');
      var code = '';
      // Sent once; what counts is what the router says afterwards.
      try {
        var a = old.post('/goform/setQos', 'module1=onlineList&onlineList=' + encodeURIComponent(lines(on, true)) + '&module2=macFilter&macFilterList=' + encodeURIComponent(lines(deny, false)));
        code = a.answer ? 'errCode ' + a.answer.errCode : a.code + ' ' + a.text;
      } catch (e) { code = String(e.message).slice(0, 80); }
      now = null;
      for (var i = 0; i < 6; i++) {
        Lab.sleep(2500);
        var seen = null;
        try { seen = read() || (old.enter() ? read() : null); } catch (e) { }
        if (seen) now = seen;
        if (now && now.denied(mac) === block) break;
      }
      Lab.log('AC6 BLOCK answer ' + code + ', blocked before ' + before.length + ', now ' + (now ? now.deny.length : '?'));
      if (!now) return no('أُرسل الأمر (' + code + ')، ولم أستطع قراءة القائمة بعده. افتح «الحظر» بعد دقيقة لترى الحالة.');
      if (now.denied(mac) !== block) return no('لم يقبل الراوتر التغيير (' + code + ').');
      var gone = before.filter(function (m) { return m !== mac && !now.denied(m); }).length;
      return {
        ok: true,
        value: (block ? 'حُظر ' : 'أُلغي حظر ') + name(one) + '، وقرأت ذلك من الراوتر بعد الحفظ.' +
          (block ? ' جرّب على ذلك الجهاز: هل انقطع الإنترنت؟ وهل بقي متصلاً بالواي فاي؟' : '') +
          (gone ? ' انتبه: خرج من قائمة المحظورين ' + gone + ' غيره.' : '')
      };
    }
  },
  {
    // The AC6's own page (system.js) sends module "remoteWeb"; "any" is every address. Read back afterwards.
    id: 'tenda-ac6-remote', step: 'الإدارة عن بعد', kind: 'router', devices: /tenda\s*ac6\b/i, change: true,
    run: function (env) {
      var want = /^(read|close)$/.test(env.want) ? env.want : 'open', port = String(env.port || '8080');
      function no(text) { return { ok: false, text: text }; }
      var old = OldTenda(env);
      if (!old) return no('لم تظهر الصفحة المعروفة لهذا الراوتر على هذا العنوان، ولم يتغير شيء.');
      if (!old.enter()) return no(old.refused + ' لم يتغير شيء.');
      function read() { var o = (old.json('/goform/getSysTools?modules=remoteWeb') || {}).remoteWeb; return o && /^(true|false)$/.test(o.remoteWebEn) && /^\d+$/.test(o.remoteWebPort) ? o : null; }
      function state(s) { return s.remoteWebEn !== 'true' ? 'مغلقة' : 'مفتوحة على المنفذ ' + s.remoteWebPort + (s.remoteWebType === 'any' ? ' لكل العناوين' : ' للعنوان ' + s.remoteWebIP + ' فقط'); }
      var now = read();
      if (!now) return no('لم أجد إعداد الإدارة عن بعد في الراوتر، ولم يتغير شيء.');
      if (want === 'read') return { ok: true, value: 'الإدارة عن بعد ' + state(now) };
      if (want === 'open' && port !== '80' && !(Number(port) >= 1024 && Number(port) <= 65535)) return no('اختر المنفذ 80 أو من 1024 إلى 65535. لم يتغير شيء.');
      function done(s) { return want === 'close' ? s.remoteWebEn === 'false' : s.remoteWebEn === 'true' && s.remoteWebType === 'any' && s.remoteWebPort === port; }
      var already = done(now), code = '';
      if (!already) {
        Lab.progress(want === 'open' ? 'يفتح الإدارة عن بعد' : 'يغلق الإدارة عن بعد');
        var next = want === 'open' ? ['true', 'any', now.remoteWebIP || '', port] : ['false', now.remoteWebType || 'any', now.remoteWebIP || '', now.remoteWebPort];
        // Sent once; what counts is what the router says afterwards.
        try {
          var a = old.post('/goform/setSysTools', 'module1=remoteWeb&remoteWebEn=' + next[0] + '&remoteWebType=' + encodeURIComponent(next[1]) + '&remoteWebIP=' + encodeURIComponent(next[2]) + '&remoteWebPort=' + next[3]);
          code = a.answer ? 'errCode ' + a.answer.errCode : a.code + ' ' + a.text;
        } catch (e) { code = String(e.message).slice(0, 80); }
        now = null;
        for (var i = 0; i < 5; i++) {
          Lab.sleep(2000);
          var seen = null;
          try { seen = read() || (old.enter() ? read() : null); } catch (e) { }
          if (seen) now = seen;
          if (now && done(now)) break;
        }
        Lab.log('AC6 REMOTE answer ' + code + ', after ' + JSON.stringify(now));
        if (!now) return no('أُرسل الأمر (' + code + ')، ولم أستطع قراءة الحالة بعده. اضغط «قراءة الحالة» بعد دقيقة.');
        if (!done(now)) return no('لم يقبل الراوتر التغيير (' + code + '). الإدارة عن بعد الآن ' + state(now) + '.');
      }
      var text = 'الإدارة عن بعد ' + state(now) + (already ? '، وكانت كذلك قبل المحاولة.' : '، وقرأت ذلك من الراوتر بعد الحفظ.');
      if (want === 'open') {
        var ip = '';
        try { ip = (old.read('systemInfo').systemInfo || {}).statusWanIP || ''; } catch (e) { }
        if (/^(?!0\.)\d+(\.\d+){3}$/.test(ip)) {
          text += ' عنوانه من الخارج: http://' + ip + ':' + now.remoteWebPort;
          if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(ip)) text += ' (هذا عنوان داخلي من الشبكة الأعلى، فيُفتح منها فقط لا من الإنترنت)';
        }
      }
      return { ok: true, value: text };
    }
  },
  {
    // The AC6's own update window (index.js). Searching installs nothing; "upgrade=immediately" does, and its page
    // repeats that same address to follow the download, until "fail" or "writing". Only the offer's button sends it.
    id: 'tenda-ac6-update', step: 'التحديث', kind: 'router', devices: /tenda\s*ac6\b/i, change: false,
    run: function (env) {
      function no(text) { return { ok: false, text: text }; }
      var KEEP = ' لا تفصل الكهرباء عن الراوتر.', want = String(env.want || ''), old = OldTenda(env);
      if (!old) return no('لم تظهر الصفحة المعروفة لهذا الراوتر على هذا العنوان، ولم يُثبَّت شيء.');
      if (!old.enter()) return no(old.refused + ' لم يُثبَّت شيء.');
      function version(x) { return ((x.read('systemInfo').systemInfo || {}).softVersion || '').trim(); }
      function find(ask) { return (old.json('/goform/getHomePageInfo?sysmanage_get_NewSoftVersion=' + ask + '&modules=hasNewSoftVersion') || {}).hasNewSoftVersion || {}; }
      var now = version(old);
      if (want.indexOf('install ') === 0) return install(want.slice(8));
      Lab.progress('يطلب من الراوتر البحث عن تحديث');
      // Asking changes nothing, so a connection lost for a moment is asked again.
      var f = {}, lost = '';
      for (var i = 0; i < 5 && f.hasNewSoftVersion !== 'true'; i++) {
        if (i) Lab.sleep(4000);
        try { f = find(i ? 'false' : 'true'); lost = ''; } catch (e) { lost = String(e.message); }
      }
      if (lost && !f.hasNewSoftVersion) return no('انقطع الاتصال بالراوتر أثناء البحث، ولم يُثبَّت شيء. اقترب من الراوتر ثم أعد البحث.');
      Lab.log('AC6 UPDATE now ' + now + ', found ' + JSON.stringify(f).slice(0, 1500));
      if (f.hasNewSoftVersion === 'false') {
        var net = (old.read('sysTime').sysTime || {}).internetState;
        if (net !== 'true' && !(net === undefined && /ac8\b/i.test(env.device || ''))) return no('لا يوجد إنترنت في الراوتر، فلم يستطع البحث. لم يُثبَّت شيء.');
        return { ok: true, value: 'لا يوجد تحديث: بحث الراوتر ولم يجد نسخة أحدث من ' + now + '.' };
      }
      if (/f3\b/i.test(env.device || '') && !Object.keys(f).length) return no('هذه النسخة من الراوتر (' + now + ') لا تجيب عن البحث عن تحديث، فالأرجح أنها لا تدعم التحديث أونلاين. لم يُثبَّت شيء.');
      if (f.hasNewSoftVersion !== 'true' || !f.updateVersion || !now) return no('لم تُعرف نتيجة البحث، ولم يُثبَّت شيء.');
      var notes = [].concat(f.newVersionOptimize || []).join('\n').replace(/<[^>]*>/g, '').trim().slice(0, 700), date = f.updateDate ? ' (' + f.updateDate + ')' : '';
      return {
        ok: true,
        value: 'يوجد تحديث: نسخة الراوتر ' + now + '، والجديدة ' + f.updateVersion + date + '. لم يُثبَّت شيء بعد.',
        offer: {
          title: 'يوجد تحديث للراوتر', button: 'تحديث', want: 'install ' + f.updateVersion,
          text: 'النسخة الحالية: ' + now + '\nالنسخة الجديدة: ' + f.updateVersion + date + '\n\n• ينقطع الإنترنت والواي فاي بضع دقائق.\n• لا تفصل الكهرباء عن الراوتر حتى يعود.' + (notes ? '\n\nما كتبته الشركة:\n' + notes : '')
        }
      };

      function install(chosen) {
        var f = find('false');
        if (!now || f.hasNewSoftVersion !== 'true' || f.updateVersion !== chosen) return no('تغيّرت النسخة المعروضة منذ البحث، فلم يُثبَّت شيء. ابحث من جديد.');
        var start = Date.now(), silent = 0, writing = false, last = '';
        while (!writing) {
          var u = null;
          try { u = (old.json('/goform/getHomePageInfo?upgrade=immediately&modules=onlineUpgradeReady') || {}).onlineUpgradeReady; } catch (e) { }
          var line = u ? u.upgradeReady + ' ' + u.writing + ' ' + (u.upgradeErrorCode || '') : 'no answer';
          if (line !== last) Lab.log('AC6 UPDATE ' + (last = line) + ' at ' + Math.round((Date.now() - start) / 1000) + ' s');
          if (u && u.upgradeReady === 'fail') return no('لم يستطع الراوتر تنزيل التحديث (الخطأ ' + (u.upgradeErrorCode || '؟') + ')، وبقي على نسخته. حاول لاحقاً.');
          silent = u ? 0 : silent + 1;
          if ((u && u.writing === 'true') || silent >= 4) { writing = true; break; }
          if (Date.now() - start > 8 * 60000) return no('لم ينتهِ التنزيل خلال 8 دقائق، وقد يكمل الراوتر وحده.' + KEEP);
          var part = u && Number(u.totalSize) > 0 ? Math.floor(Number(u.downloadSize) / Number(u.totalSize) * 100) : 0;
          Lab.progress('ينزّل الراوتر التحديث' + (part > 0 ? ': ' + part + '%' : '…') + KEEP);
          Lab.sleep(2000);
        }
        // It writes the file, restarts, and forgets the sign-in: signed in again once its page is back.
        var from = Date.now(), away = false, seen = '', tries = 0;
        while (Date.now() - from < 7 * 60000 && tries < 8) {
          Lab.progress((away ? 'الراوتر يعيد التشغيل، انتظر عودته.' : 'يثبّت الراوتر التحديث.') + KEEP);
          Lab.sleep(8000);
          var up = false;
          try { up = Lab.http('GET', 'http://' + env.host + '/login.html', {}).code > 0; } catch (e) { }
          if (!up) { away = true; continue; }
          if (!away && Date.now() - from < 3 * 60000) continue;
          tries++;
          try { var x = OldTenda(env); seen = x && x.enter() ? version(x) : ''; } catch (e) { seen = ''; }
          if (seen && seen !== now) return { ok: true, value: 'تم تثبيت التحديث: كانت النسخة ' + now + ' وأصبحت ' + seen + '، وقرأتها من الراوتر بعد عودته.' };
        }
        Lab.log('AC6 UPDATE end: version ' + (seen || 'no answer') + ', away ' + away);
        if (!seen) return no('لم أستطع قراءة نسخة الراوتر بعد التثبيت.' + KEEP + ' تأكد أن الهاتف على شبكته، ثم اضغط «دخول» وابحث من جديد.');
        return no('ما زال الراوتر على النسخة ' + seen + ' بعد المحاولة.' + KEEP + ' انتظر خمس دقائق ثم أعد البحث.');
      }
    }
  },
  {
    // Seen in the RX2 Pro's own Router Info page (routerInfo.js): systemCfg.runTime.
    id: 'tenda-runtime', step: 'مدة تشغيل الجهاز', kind: 'router', devices: /tenda(?!\s*(?:ac(?:6|8|19)|f3)\b)/i, change: false,
    run: function (env) {
      var old = OldTenda(env);
      if (old) {
        if (!old.enter()) return { ok: false, text: old.refused };
        var one = old.about(), then = Date.now(), name = Object.keys(one).filter(function (k) { return /^\w*(run|up|running|work|boot)_?time$/i.test(k); });
        if (!name.length) return { ok: false, text: 'لا يعرض الراوتر مدة تشغيله في صفحة الحالة. الموجود: ' + Object.keys(one).join(' ').slice(0, 600), model: old.model };
        // Only a number that moves with the clock is a running time in seconds.
        var a = Number(one[name[0]]);
        if (one[name[0]] === '' || isNaN(a)) return { ok: true, value: one[name[0]], model: old.model };
        Lab.sleep(6000);
        var b = Number(old.about()[name[0]]), speed = (b - a) / ((Date.now() - then) / 1000);
        Lab.log('OLD TENDA ' + name[0] + ' ' + a + ' -> ' + b + ', per second ' + speed.toFixed(2));
        if (Math.abs(speed - 1) > 0.4) return { ok: false, text: 'وجدت ' + name[0] + '، لكن سرعته ' + speed.toFixed(1) + ' في الثانية، فلم أعرف وحدته.', model: old.model };
        return { ok: true, value: Lab.time(b), model: old.model };
      }
      var s = Lab.tenda('systemCfg').systemCfg;
      if (!s || s.runTime === undefined) return { ok: false, text: 'لا توجد runTime. الموجود: ' + Object.keys(s || {}).join(' ') };
      return { ok: true, value: Lab.time(s.runTime) };
    }
  },
  {
    // The Deco page's own request (advanced/system/reboot): the same command, but only for the units
    // that are connected. One disconnected unit in the list may be why the build's command is refused.
    id: 'deco-restart', step: 'إعادة تشغيل', kind: 'router', devices: /deco/i, change: true,
    run: function () {
      var units;
      try {
        units = Lab.deco('admin/device?form=device_list', { operation: 'read' }).device_list || [];
      } catch (e) {
        // Nothing was sent yet. Right after a restart the Deco does not answer, so a second press ends here.
        return { ok: false, text: 'الديكو لا يرد الآن، فلم يُرسل الأمر هذه المرة. إذا كان يعيد التشغيل فانتظر دقيقتين. (' + String(e && e.message || e) + ')' };
      }
      var on = units.filter(function (u) { return u.mac && u.group_status !== 'disconnected'; });
      var seen = units.map(function (u) { return (u.device_model || '?') + ' ' + (u.role || '') + ' ' + (u.group_status || ''); }).join(' | ');
      if (!on.length) return { ok: false, text: 'لا توجد وحدة متصلة. الموجود: ' + seen };
      var order = { operation: 'reboot', params: { mac_list: on.map(function (u) { return { mac: u.mac }; }) } };
      var path = 'admin/device?form=system', notes = [];
      function done(how) {
        return { ok: true, value: 'قبل الديكو الأمر (' + how + ')، وعدد الوحدات ' + on.length + '. انتظر نحو دقيقتين حتى تعود الشبكة.' };
      }
      var ways = Lab.decoRaw ? [['مشفر', false], ['بلا تشفير', true]] : [['مشفر', null]];
      for (var i = 0; i < ways.length; i++) {
        var how = ways[i][0];
        Lab.progress('يرسل أمر إعادة التشغيل (' + how + ')');
        try {
          if (ways[i][1] === null) { Lab.deco(path, order); return done(how); }
          var r = Lab.decoRaw(path, order, ways[i][1]);
          if (Number(r.error_code) === 0) return done(how);
          notes.push(how + ': error_code=' + r.error_code);
        } catch (e) {
          var why = String(e && e.message || e);
          // Any answer but a refusal means that the line was cut after the command was sent: do not send again.
          if (!/refused/.test(why)) return { ok: true, value: 'أُرسل الأمر ثم انقطع الرد (' + why + '). راقب الأضواء: هل أعاد التشغيل فعلاً؟' };
          notes.push(how + ': ' + why);
        }
      }
      return { ok: false, text: 'رفض الديكو الأمر. ' + notes.join('، ') + '. الوحدات: ' + seen };
    }
  },
  {
    // The WR940N's own Access Control: a rule that denies one device's packets. It stops the internet
    // of that device only; the Wi-Fi of the router is not touched (its MAC filtering restarts it).
    id: 'wr940n-internet', step: 'الحظر', kind: 'router', devices: /wr940n/i, change: true,
    list: function (env) { return this.run(env, true); },
    run: function (env, listOnly) {
      var HOSTS = 'AccessCtrlHostsListsRpm.htm', RULES = 'AccessCtrlAccessRulesRpm.htm', FILTER = 'WlanMacFilterRpm.htm';
      var macs = /([0-9A-Fa-f]{2}[-:]){5}[0-9A-Fa-f]{2}/g, one = /^([0-9A-Fa-f]{2}[-:]){5}[0-9A-Fa-f]{2}$/;
      function no(t) { return { ok: false, text: t }; }
      function norm(m) { return String(m).toUpperCase().replace(/:/g, '-'); }
      function array(html, name) {
        var m = new RegExp('var\\s+' + name + '\\s*=\\s*new\\s+Array\\s*\\(([\\s\\S]*?)\\)\\s*;').exec(html);
        if (!m) return null;
        var out = [], k = /"([^"]*)"|([^,\s"]+)/g, t;
        while ((t = k.exec(m[1]))) out.push(t[1] !== undefined ? t[1] : t[2]);
        return out;
      }
      function table(page, data, para) {
        var rows = [], n = 1, p, html;
        do {
          html = Lab.tplink(page + (n > 1 ? '?Page=' + n : ''));
          p = array(html, para);
          var d = array(html, data) || [];
          if (!p || p.length < 5) return null;
          for (var i = 0; i < Number(p[2]); i++) rows.push({ v: d.slice(i * Number(p[3]), (i + 1) * Number(p[3])), at: i, page: n, id: (n - 1) * 8 + i });
          n++;
        } while (Number(p[1]) > 0 && n <= 8);
        return { rows: rows, html: html };
      }
      function hosts() { var t = table(HOSTS, 'hosts_lists_data_param', 'hosts_lists_page_param'); return t && t.rows; }
      function rules() {
        var t = table(RULES, 'access_rules_data_param', 'access_rules_page_param'), g = t && array(t.html, 'access_global_cfg_dyn_array');
        return g && g.length > 1 ? { rows: t.rows, on: g[0] === '1', allow: g[1] === '1' } : null;
      }
      function active(r) { return r.v[7] === '1'; }
      function send(q) { try { return Lab.tplink(q); } catch (e) { return ''; } }
      function until(get, test) {
        for (var i = 0, answers = 0; i < 24 && answers < 3; i++) {
          Lab.sleep(i ? 3000 : 800);
          var now = null;
          try { now = get(); } catch (e) { }
          if (!now) continue;
          answers++;
          if (test(now)) return now;
        }
        return null;
      }
      function note(title, html) {
        var t = html.replace(/\s+/g, ' ').replace(macs, 'MAC');
        for (var i = 0; i < 6 && i * 3000 < t.length; i++) Lab.log(title + ' ' + (i + 1) + ' ' + t.slice(i * 3000, i * 3000 + 3000));
      }
      // The fields of an "add" form, each with the value it would send by itself.
      function form(html) {
        var fields = {}, tag, tags = /<(input|select)\b((?:[^>"']|\\?"[^"]*"|\\?'[^']*')*)>([\s\S]*?(?=<\/select|<input|<select|$))/gi;
        function attr(t, n) { var m = new RegExp('\\b' + n + '\\s*=\\s*\\\\?["\']?([^"\'\\s>\\\\]*)', 'i').exec(t); return m ? m[1] : null; }
        while ((tag = tags.exec(html))) {
          var name = attr(tag[2], 'name'), type = (attr(tag[2], 'type') || 'text').toLowerCase();
          if (!name || fields[name] !== undefined || /^(button|submit|reset|image)$/.test(type)) continue;
          var pick = tag[1].toLowerCase() === 'select' && (/<option[^>]*\bselected\b[^>]*>/i.exec(tag[3]) || /<option[^>]*>/i.exec(tag[3]));
          fields[name] = pick ? attr(pick[0], 'value') || '' : type === 'hidden' ? attr(tag[2], 'value') || '0' : '';
        }
        return fields;
      }
      // What the page itself puts in a hidden field: its own value, or the one its script copies from the
      // page's data, as in "forms[0].fromAdd.value = hosts_lists_adv_dyn_array[9]". Null when neither is there.
      function own(html, name) {
        var tag = new RegExp('<input\\b[^>]*\\bname\\s*=\\s*["\']?' + name + '["\'\\s][^>]*>', 'i').exec(html);
        if (!tag || !/\btype\s*=\s*["']?hidden/i.test(tag[0])) return null;
        var set = new RegExp('\\.' + name + '\\.value\\s*=\\s*(\\w+)\\[(\\d+)\\]').exec(html), from = set && array(html, set[1]);
        if (from) return from[Number(set[2])] === undefined ? null : from[Number(set[2])];
        var v = /\bvalue\s*=\s*["']?([^"'\s>]+)/i.exec(tag[0]);
        return v ? v[1] : null;
      }
      // Fills the form by the meaning of its names; a hidden field without a known meaning goes as the page
      // would send it, and any other unknown name stops the change.
      function fill(html, meanings) {
        var f = form(html), out = [], strange = [], used = {};
        Object.keys(f).forEach(function (name) {
          var value = null;
          if (/^(Changed|SelIndex)$/.test(name)) value = '0';
          else if (name === 'Page') value = '1';
          else if ((value = own(html, name)) === null) meanings.some(function (m) {
            if (!m[0].test(name)) return false;
            used[m[2]] = 1;
            value = typeof m[1] === 'function' ? m[1](f[name]) : m[1];
            return true;
          });
          if (value === null) strange.push(name); else if (value !== undefined) out.push(name + '=' + encodeURIComponent(value));
        });
        var missing = meanings.filter(function (m) { return m[3] && !used[m[2]]; }).map(function (m) { return m[2]; });
        return strange.length || missing.length ? { bad: 'حقول غير معروفة: ' + (strange.join(' ') || '-') + '، ناقصة: ' + (missing.join(' ') || '-') + '، الموجود: ' + Object.keys(f).join(' ') }
          : { query: out.concat('Save=Save').join('&') };
      }

      Lab.progress('يقرأ الأجهزة وقواعد الحظر');
      var leases = array(Lab.tplink('AssignedIpAddrListRpm.htm'), 'DHCPDynList') || [], devices = [];
      leases.forEach(function (v, i) { if (one.test(v)) devices.push({ mac: norm(v), name: leases[i - 1] || '?', ip: leases[i + 1] }); });
      var wifi = (Lab.tplink('WlanStationRpm.htm?Page=1').match(macs) || []).map(norm);
      wifi.forEach(function (m) {
        if (!devices.some(function (x) { return x.mac === m; })) devices.push({ mac: m, name: 'جهاز ينتهي بـ ' + m.slice(-5), ip: '' });
      });
      // The MAC clone page names the device that is asking: this phone must never be the one blocked.
      var mine = (Lab.tplink('MacCloneCfgRpm.htm').match(macs) || []).map(norm);
      var me = mine.filter(function (m) { return devices.some(function (x) { return x.mac === m; }); });
      var seen = ' [كودات ' + CODES_VERSION + ': الأجهزة ' + devices.length + '، منها هاتفك ' + me.length + ']';
      var hs = hosts(), rs = rules();
      if (!hs || !rs) return no('لم أستطع قراءة صفحات التحكم بالوصول، ولم يتغير شيء.' + seen);
      function hostOf(list, mac) { return list.filter(function (h) { return h.v[0] === '0' && norm(h.v[4]) === mac; }); }
      function ruleOf(r, list, mac) {
        var names = hostOf(list, mac).map(function (h) { return h.v[1]; });
        return r.rows.filter(function (x) { return names.indexOf(x.v[4]) >= 0; });
      }
      function isBlocked(mac) { return rs.on && !rs.allow && ruleOf(rs, hs, mac).some(active); }
      // Devices blocked earlier by the Wi-Fi's MAC filtering are still found, so they can be let go.
      function filtered() {
        var html = Lab.tplink(FILTER), p = array(html, 'wlanFilterPara') || [], l = array(html, 'wlanFilterList') || [], out = [];
        if (p[0] === '1' && p[1] === '0') for (var i = 0; i < Number(p[5]); i++) if (l[i * Number(p[6]) + 1] === '1') out.push({ mac: norm(l[i * Number(p[6])]), id: i, vap: p[8] });
        return out;
      }
      var old = filtered();
      hs.forEach(function (h) { if (h.v[0] === '0' && one.test(h.v[4]) && !devices.some(function (x) { return x.mac === norm(h.v[4]); }) && isBlocked(norm(h.v[4]))) devices.push({ mac: norm(h.v[4]), name: 'جهاز ينتهي بـ ' + norm(h.v[4]).slice(-5), ip: '' }); });
      old.forEach(function (x) { if (!devices.some(function (y) { return y.mac === x.mac; })) devices.push({ mac: x.mac, name: 'جهاز ينتهي بـ ' + x.mac.slice(-5), ip: '' }); });
      function held(mac) { return isBlocked(mac) || old.some(function (x) { return x.mac === mac; }); }
      if (listOnly) {
        if (!me.length) throw new Error('لم أستطع معرفة أي جهاز هو هاتفك.' + seen);
        return devices.filter(function (x) { return mine.indexOf(x.mac) < 0; })
          .map(function (x) { return { mac: x.mac, name: x.name, ip: x.ip || '', blocked: held(x.mac) }; });
      }

      var others = devices.filter(function (x) { return mine.indexOf(x.mac) < 0; });
      var d = env.mac ? devices.filter(function (x) { return x.mac === norm(env.mac); })[0]
        : devices.filter(function (x) { return x.ip && x.ip === env.address; })[0] ||
          others.filter(function (x) { return held(x.mac); })[0] || (me.length && others.length === 1 ? others[0] : null);
      if (!d) return no('لم يتغير شيء. ' + (others.length ? 'اكتب عنوان IP للجهاز في خانة «العنوان المسموح»، ثم اضغط «جرّب». الأجهزة: ' +
        others.map(function (x) { return x.name + ' ' + x.ip; }).join(' | ') : 'لا يرى الراوتر جهازاً آخر غير هاتفك.') + seen);
      var want = env.want || (held(d.mac) ? 'unblock' : 'block');

      function release() {
        // The rule goes before the host it names; the last of a page first, so the places stay right.
        ruleOf(rs, hs, d.mac).reverse().forEach(function (r) { send(RULES + '?Del=' + r.at + '&Page=' + r.page); });
        rs = until(rules, function (r) { return !ruleOf(r, hs, d.mac).length; });
        if (!rs) return false;
        hostOf(hs, d.mac).reverse().forEach(function (h) { send(HOSTS + '?Del=' + h.at + '&Page=' + h.page); });
        hs = until(hosts, function (h) { return !hostOf(h, d.mac).length; }) || hosts() || [];
        return true;
      }
      if (want === 'unblock') {
        if (!held(d.mac)) return { ok: true, value: d.name + ' غير محظور أصلاً.' };
        Lab.progress('يلغي الحظر');
        if (hostOf(hs, d.mac).length && !release()) return no('لم يؤكد الراوتر إلغاء حظر ' + d.name + '. أعد المحاولة.');
        var was = old.filter(function (x) { return x.mac === d.mac; })[0];
        if (was) {
          send(FILTER + '?Del=' + was.id + '&Page=1&vapIdx=' + (Number(was.vap) >= 1 ? was.vap : '1'));
          return { ok: true, value: 'أُلغي الحظر القديم عن ' + d.name + '. قد ينقطع الواي فاي لحظات هذه المرة فقط. هل عاد الجهاز؟' };
        }
        return { ok: true, value: 'أُلغي حظر ' + d.name + ' والتأكيد من الراوتر. هل عاد إليه الإنترنت؟' };
      }

      if (mine.indexOf(d.mac) >= 0) return no('هذا هو هاتفك نفسه، فلم يُحظر. اختر جهازاً آخر.');
      if (!me.length) return no('لم أستطع معرفة أي جهاز هو هاتفك، فلم أحظر شيئاً.' + seen);
      if (held(d.mac)) return { ok: true, value: d.name + ' محظور أصلاً. هل الإنترنت مقطوع عنه؟' };
      if (rs.allow && (rs.on || rs.rows.some(active))) return no('قواعد الراوتر الحالية تسمح لأجهزة محددة فقط، ولن أغيّر ذلك. لم يتغير شيء.');
      if (!rs.on && rs.rows.some(function (r) { return active(r) && !/^Shm/.test(r.v[0]); })) return no('في الراوتر قواعد حظر قديمة ستعمل أيضاً إذا فُعّلت. احذفها من صفحة Access Control أولاً. لم يتغير شيء.');

      var name = 'Shm' + d.mac.replace(/-/g, '').slice(-6);
      if (hostOf(hs, d.mac).some(function (x) { return !/^Shm/.test(x.v[1]); })) return no('هذا الجهاز مضاف بيدك في صفحة Access Control، فلن أغيّر قاعدتك. لم يتغير شيء.');
      if (hostOf(hs, d.mac).length && !release()) return no('بقيت محاولة سابقة لهذا الجهاز ولم تُحذف. أعد المحاولة.');
      Lab.progress('يضيف ' + d.name);
      var page = Lab.tplink(HOSTS + '?Add=Add&Page=1');
      var h = fill(page, [[/name|desc/i, name, 'name', 1], [/mac/i, d.mac, 'mac', 1], [/type|mode/i, '0', 'type', 1], [/ip/i, '', 'ip']]);
      if (h.bad) { note('HOST FORM', page); return no('نموذج إضافة الجهاز مختلف، فلم أرسل شيئاً. ' + h.bad + '. انسخ «تقرير كامل» والصقه في المحادثة.'); }
      send(HOSTS + '?' + h.query);
      hs = until(hosts, function (x) { return hostOf(x, d.mac).length > 0; });
      if (!hs) { note('HOST FORM', page); return no('لم يُضف الراوتر الجهاز. لم يُحظر شيء. انسخ «تقرير كامل» والصقه في المحادثة.'); }

      var place = hostOf(hs, d.mac)[0];
      page = Lab.tplink(RULES + '?Add=Add&Page=1');
      function any(v) { return /^\d+$/.test(v) && Number(v) > 63 ? v : '255'; }
      var r = fill(page, [[/name|desc/i, name, 'name', 1], [/host/i, String(place.id), 'host', 1], [/target/i, any, 'target', 1], [/sched|time/i, any, 'schedule', 1], [/enable|status|state/i, '1', 'enable', 1]]);
      if (r.bad) { note('RULE FORM', page); release(); return no('نموذج إضافة القاعدة مختلف، فلم يُحظر شيء. ' + r.bad + '. انسخ «تقرير كامل» والصقه في المحادثة.'); }
      send(RULES + '?' + r.query);
      // Taken only when the router shows it as meant: this device, any target, always.
      function right(x) { return x.v[4] === place.v[1] && x.v[5] === 'NA' && x.v[6] === 'NA' && active(x); }
      var now = until(rules, function (x) { return x.rows.some(right); });
      if (!now) {
        note('RULE FORM', page);
        rs = rules() || rs;
        release();
        return no('لم يقبل الراوتر قاعدة الحظر، فأُزيلت ولم يُحظر شيء. انسخ «تقرير كامل» والصقه في المحادثة.');
      }
      if (!now.on || now.allow) {
        Lab.progress('يفعّل الحظر');
        send(RULES + '?enableCtrl=1&defRule=0&Page=1');
        now = until(rules, function (x) { return x.on && !x.allow && x.rows.some(right); });
        if (!now) return no('أُضيفت القاعدة، ولم يؤكد الراوتر تفعيلها. أعد المحاولة.');
      }
      return { ok: true, value: 'قُطع الإنترنت عن ' + d.name + (d.ip ? ' (' + d.ip + ')' : '') + ' والتأكيد من الراوتر، ويبقى متصلاً بالواي فاي. افتح صفحة على ذلك الجهاز: هل انقطع عنه الإنترنت؟' };
    }
  }
];

// These models write the four orders as the AC6 does. The scripts of the AC8 (V03.03.10.03) showed it; the F3
// (V03.03.01.40) has the same pages and addresses, and signs in as the AC6 does.
[['ac8', /tenda\s*ac8\b/i], ['f3', /tenda\s*f3\b/i]].forEach(function (model) {
  ['restart', 'block', 'remote', 'update'].forEach(function (x) {
    var from = CODES.filter(function (c) { return c.id === 'tenda-ac6-' + x; })[0], to = {};
    Object.keys(from).forEach(function (k) { to[k] = from[k]; });
    to.id = 'tenda-' + model[0] + '-' + x;
    to.devices = model[1];
    CODES.push(to);
  });
});

// Whatever a code did on the pages of TpCgi, it signs out at the end.
CODES.forEach(function (c) {
  ['run', 'list'].forEach(function (name) {
    var real = c[name];
    if (real) c[name] = function () { TPCGI_OPEN = null; try { return real.apply(c, arguments); } finally { if (TPCGI_OPEN) TPCGI_OPEN.logout(); } };
  });
});

// Types still to be worked on, shown in «المطلوب».
// The firmware of an Archer, "1.15.0 Build 250729", stands in block 0; it goes with the codes that every quick check runs.
['archer-uptime', 'archer-update'].forEach(function (id) {
  CODES.filter(function (c) { return c.id === id; }).forEach(function (c) {
    var run = c.run;
    c.run = function (env) {
      var r = run(env);
      try { r.firmware = (/^softVer\s+(.+?)\s*$/m.exec(Lab.c80('0|1,0,0')) || ['', ''])[1].replace(/%20/g, ' ').replace(/ Rel\..*$/, ''); } catch (e) { }
      return r;
    };
  });
});

var TARGETS = ['Tenda RX2 Pro', 'TP-Link Archer C6', 'TP-Link Archer C80', 'TP-Link WR940N', 'TP-Link WR845N', 'TP-Link Deco', 'Tenda AC6', 'Tenda AC8', 'Tenda AC19', 'Tenda F3', 'Huawei WS5200', 'Xiaomi', 'Mercusys', 'MikroTik'];

// What has been proven on the real devices, by type and step, with where the code is. It is kept here
// so that a new install of the lab, or cleared results, never lose it. Types and steps only.
var PROVEN = {
  'Tenda RX2 PRO': {
    'الدخول': 'منقول إلى شموسة', 'اسم الشبكة': 'منقول إلى شموسة', 'رمز الشبكة': 'منقول إلى شموسة',
    'عدد المتصلين': 'منقول إلى شموسة', 'مدة تشغيل الجهاز': 'منقول إلى شموسة', 'الحظر': 'منقول إلى شموسة',
    'إعادة تشغيل': 'منقول إلى شموسة', 'التحديث': 'منقول إلى شموسة', 'الإدارة عن بعد': 'المختبر فقط'
  },
  'TP-Link Deco M4R': {
    'الدخول': 'منقول إلى شموسة', 'اسم الشبكة': 'منقول إلى شموسة', 'رمز الشبكة': 'منقول إلى شموسة', 'عدد المتصلين': 'منقول إلى شموسة',
    'إعادة تشغيل': 'منقول إلى شموسة', 'التحديث': 'منقول إلى شموسة', 'الربط بالسيرفر': 'المختبر فقط'
  },
  'Huawei WS5200': {
    'الدخول': 'منقول إلى شموسة', 'اسم الشبكة': 'منقول إلى شموسة', 'عدد المتصلين': 'منقول إلى شموسة',
    'رمز الشبكة': 'منقول إلى شموسة', 'مدة تشغيل الجهاز': 'منقول إلى شموسة', 'الحظر': 'منقول إلى شموسة',
    'إعادة تشغيل': 'منقول إلى شموسة', 'التحديث': 'منقول إلى شموسة'
  },
  'TP-Link Archer C6': {
    'الدخول': 'منقول إلى شموسة', 'اسم الشبكة': 'منقول إلى شموسة', 'رمز الشبكة': 'منقول إلى شموسة', 'عدد المتصلين': 'منقول إلى شموسة',
    'مدة تشغيل الجهاز': 'منقول إلى شموسة', 'الحظر': 'منقول إلى شموسة',
    'إعادة تشغيل': 'منقول إلى شموسة', 'التحديث': 'منقول إلى شموسة',
    'الإدارة عن بعد': 'المختبر فقط', 'الربط بالسيرفر': 'المختبر فقط',
    'تغيير الاسم والرمز': 'منقول إلى شموسة'
  },
  'TP-Link Archer C80': {
    'الدخول': 'منقول إلى شموسة', 'اسم الشبكة': 'منقول إلى شموسة', 'رمز الشبكة': 'منقول إلى شموسة', 'عدد المتصلين': 'منقول إلى شموسة',
    'مدة تشغيل الجهاز': 'منقول إلى شموسة', 'الحظر': 'منقول إلى شموسة',
    'إعادة تشغيل': 'منقول إلى شموسة', 'التحديث': 'منقول إلى شموسة',
    'الإدارة عن بعد': 'المختبر فقط', 'الربط بالسيرفر': 'المختبر فقط',
    'تغيير الاسم والرمز': 'منقول إلى شموسة'
  },
  'Tenda AC6': {
    'الدخول': 'المختبر فقط', 'اسم الشبكة': 'المختبر فقط', 'رمز الشبكة': 'المختبر فقط', 'عدد المتصلين': 'المختبر فقط',
    'الحظر': 'المختبر فقط', 'إعادة تشغيل': 'المختبر فقط', 'الإدارة عن بعد': 'المختبر فقط',
    'تغيير الاسم والرمز': 'المختبر فقط'
  },
  'Tenda AC8': {
    'الدخول': 'المختبر فقط', 'اسم الشبكة': 'المختبر فقط', 'رمز الشبكة': 'المختبر فقط', 'عدد المتصلين': 'المختبر فقط',
    'الحظر': 'المختبر فقط', 'إعادة تشغيل': 'المختبر فقط', 'الإدارة عن بعد': 'المختبر فقط',
    'تغيير الاسم والرمز': 'المختبر فقط'
  },
  'Tenda F3': {
    'الدخول': 'المختبر فقط', 'اسم الشبكة': 'المختبر فقط', 'رمز الشبكة': 'المختبر فقط', 'عدد المتصلين': 'المختبر فقط',
    'الحظر': 'المختبر فقط', 'إعادة تشغيل': 'المختبر فقط', 'الإدارة عن بعد': 'المختبر فقط',
    'تغيير الاسم والرمز': 'المختبر فقط'
  },
  'Tenda AC19': {
    'الدخول': 'المختبر فقط', 'اسم الشبكة': 'المختبر فقط', 'رمز الشبكة': 'المختبر فقط', 'عدد المتصلين': 'المختبر فقط',
    'مدة تشغيل الجهاز': 'المختبر فقط', 'الحظر': 'المختبر فقط', 'إعادة تشغيل': 'المختبر فقط', 'الإدارة عن بعد': 'المختبر فقط',
    'تغيير الاسم والرمز': 'المختبر فقط'
  },
  'TP-Link WR845N': {
    'الدخول': 'المختبر فقط', 'اسم الشبكة': 'المختبر فقط', 'رمز الشبكة': 'المختبر فقط', 'عدد المتصلين': 'المختبر فقط',
    'مدة تشغيل الجهاز': 'المختبر فقط', 'الحظر': 'المختبر فقط', 'إعادة تشغيل': 'المختبر فقط', 'الإدارة عن بعد': 'المختبر فقط',
    'تغيير الاسم والرمز': 'المختبر فقط'
  },
  'TP-Link WR940N': {
    'الدخول': 'منقول إلى شموسة', 'اسم الشبكة': 'منقول إلى شموسة', 'رمز الشبكة': 'منقول إلى شموسة', 'عدد المتصلين': 'منقول إلى شموسة',
    'مدة تشغيل الجهاز': 'منقول إلى شموسة', 'الحظر': 'منقول إلى شموسة', 'إعادة تشغيل': 'منقول إلى شموسة'
  }
};

// Models with the same programming: the card of "base" carries all their names, and "note" says which of
// them the codes were really tried on. The others start with their own steps at zero until they are tried.
// A family of ONUs or ONTs has kind: 'onu' or 'ont', and names that begin with "ONU " or "ONT ".
var FAMILIES = [
  {
    name: 'TP-Link Archer C6 / C80', base: 'TP-Link Archer C6', like: 'Archer C6',
    devices: /(?:archer|tp-link)\s*(?:archer\s*)?c(?:6|80)(?:\s*v[\d.]*)?$/i,
    note: 'برمجتهما واحدة، وجُرِّبت على الاثنين: C6 وC80.'
  }
];

// What to do for a step, when it differs from what the lab says by itself:
// { kind: 'router', devices: /c80/i, step: 'التحديث', text: '...' }
var HOW = [
  // Codes 2 searched nine of the Deco M4R's own readings (1.8.2): none holds a running time.
  { kind: 'router', devices: /deco/i, step: 'مدة تشغيل الجهاز', text: 'غير مدعومة على هذا الراوتر' },
  { kind: 'router', devices: /\bdeco\s*m4r\b/i, step: 'تغيير الاسم والرمز', text: 'غير مدعومة على هذا الراوتر (من تطبيق Deco فقط)' },
  // The WR940N updates from a file only, and its menu has no remote management page.
  { kind: 'router', devices: /wr940n/i, step: 'التحديث', text: 'غير مدعومة على هذا الراوتر (التحديث بملف فقط)' },
  { kind: 'router', devices: /wr940n/i, step: 'الإدارة عن بعد', text: 'غير مدعومة على هذا الراوتر' },
  { kind: 'router', devices: /wr845n/i, step: 'التحديث', text: 'غير مدعومة على هذا الراوتر (التحديث بملف فقط)' },
  { kind: 'router', devices: /tenda\s*f3\b/i, step: 'التحديث', text: 'غير مدعومة على هذا الراوتر' }
];

// Steps that a type does not offer at all, so they do not count against it:
// { kind: 'router', devices: /deco/i, step: '...' }
var SKIP = [
  // An ONU only gives the line to a router; the Wi-Fi is the router's, or an ONT's.
  { kind: 'onu', devices: /^ONU\b/i, step: 'أجهزة الواي فاي' },
  // Its system page does not ask for a new version as the AC8's does, and the search is answered with nothing.
  { kind: 'router', devices: /tenda\s*f3\b/i, step: 'التحديث' },
  // Only by its own button, never in a quick check.
  { kind: 'router', devices: /tenda|wr845n|huawei/i, step: 'طريقة تغيير الشبكة' },
  // The F3 (V03.03.01.40) shows how long the internet is connected only, and nine of its scripts have no TR-069.
  { kind: 'router', devices: /tenda\s*f3\b/i, step: 'مدة تشغيل الجهاز' },
  { kind: 'router', devices: /tenda\s*f3\b/i, step: 'الربط بالسيرفر' },
  // The AC8 (V03.03.10.03) shows how long the internet is connected, not how long it runs.
  { kind: 'router', devices: /tenda\s*ac8\b/i, step: 'مدة تشغيل الجهاز' },
  // Neither its switches (macro_config.js) nor the scripts read speak of TR-069.
  { kind: 'router', devices: /tenda\s*ac8\b/i, step: 'الربط بالسيرفر' },
  // The AC6 (V02.03.01.110) shows how long the internet is connected, not how long it runs; none of its scripts knows TR-069.
  { kind: 'router', devices: /tenda\s*ac6\b/i, step: 'مدة تشغيل الجهاز' },
  { kind: 'router', devices: /tenda\s*ac6\b/i, step: 'الربط بالسيرفر' },
  // The WR845N (0.9.1 3.16) updates from a file only, and its own switches leave TR-069 (INCLUDE_CWMP) out.
  { kind: 'router', devices: /wr845n/i, step: 'التحديث' },
  { kind: 'router', devices: /wr845n/i, step: 'الربط بالسيرفر' },
  // The AC19's own switches (macro_config.js) say CONFIG_CWMPD="n".
  { kind: 'router', devices: /tenda\s*ac19\b/i, step: 'الربط بالسيرفر' },
  // Only by its own button, never in a quick check.
  { kind: 'router', devices: /tenda/i, step: 'أوامر تيندا القديم' },
  { kind: 'router', devices: /deco/i, step: 'مدة تشغيل الجهاز' },
  // A Deco keeps hours for a device in TP-Link's own app only; its page has none.
  { kind: 'router', devices: /deco/i, step: 'وقت الاتصال' },
  // The M4R's own program (1.8.2) breaks on the order, whatever it holds: "attempt to index global 'mode' (a nil value)".
  { kind: 'router', devices: /\bdeco\s*m4r\b/i, step: 'تغيير الاسم والرمز' },
  { kind: 'router', devices: /wr940n/i, step: 'التحديث' },
  { kind: 'router', devices: /wr940n/i, step: 'الإدارة عن بعد' },
  { kind: 'router', devices: /huawei/i, step: 'الإدارة عن بعد' }
];

// Steps that never go to the subscribers' app, beside those that the lab knows itself.
var LAB_ONLY = ['الإدارة عن بعد', 'الربط بالسيرفر', 'نوع الخدمة', 'عنوان الإنترنت', 'ضبط الساعة'];

// What the main app reads from a Huawei ONU with the same code, and was seen working there (1 January 2027): it does
// not wait for a proof in the lab. A reading that fails on another model is still shown as failed.
var SHARED = ['الدخول', 'الإشارة', 'مدة الاتصال', 'العداد'].map(function (step) {
  return { devices: /^(?:ONU|ONT)\s+Huawei\b/i, step: step, text: 'منقول من شموسة' };
});
