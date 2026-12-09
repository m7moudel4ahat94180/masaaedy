/* Nova — web glue: saving and sharing files, online state, office text reader.
   In the app this layer was the Android shell; in a browser the same calls
   become a download, the Web Share API and the page's own file readers. */
(function () {
  'use strict';
  var N = window.Nova = window.Nova || {};
  function say(m) { var el = document.getElementById('st'); if (el) el.textContent = m || ''; }
  function blobOf(b64, mime) {
    var bin = atob(String(b64 || '')), n = bin.length, u8 = new Uint8Array(n);
    for (var i = 0; i < n; i++) u8[i] = bin.charCodeAt(i);
    return new Blob([u8], { type: mime || 'application/octet-stream' });
  }
  N.saveFile = function (name, b64, mime) {
    try {
      var url = URL.createObjectURL(blobOf(b64, mime));
      var a = document.createElement('a');
      a.href = url; a.download = name || 'nova';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) {} }, 5000);
      return true;
    } catch (e) { say('مش قادر أحفظ الملف: ' + e.message); return false; }
  };
  N.shareFile = function (name, b64, mime) {
    try {
      var f = new File([blobOf(b64, mime)], name || 'nova.png', { type: mime || 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [f] }) && navigator.share) {
        navigator.share({ files: [f] });
        return true;
      }
    } catch (e) {}
    return N.saveFile(name, b64, mime);
  };
  N.share = function (text) {
    try {
      if (navigator.share) { navigator.share({ text: String(text || '') }); return true; }
    } catch (e) {}
    return false;
  };
  N.online = function () { return navigator.onLine !== false; };
  N.ttsState = function () { return '{}'; };
  N.ttsSettings = function () { return false; };
  window.officeText = function (file) {
    if (!window.Office) return Promise.reject(new Error('قارئ الملفات مش متاح'));
    return window.Office.read(file);
  };
})();

/* ---- مفتاح الإيقاف: بيتقرا من status.json اللي جانب الصفحة ---- */
(function () {
  'use strict';
  var URLF = 'status.json', TTL = 45000, st = { ok: true, at: 0 };
  function banner(on) {
    var b = document.getElementById('nvpaused');
    if (on && !b) {
      b = document.createElement('div'); b.id = 'nvpaused';
      b.textContent = 'الخدمة متوقفة مؤقتًا. جرّب تاني بعد شوية.';
      b.style.cssText = 'position:fixed;inset-inline:0;bottom:0;z-index:99;background:#8a1f1f;color:#fff;padding:10px 14px;text-align:center;font:15px/1.6 Cairo,system-ui,sans-serif';
      document.body.appendChild(b);
    } else if (!on && b) { b.remove(); }
  }
  function fetchFlag() {
    var t = Date.now();
    return fetch(URLF + '?t=' + t, { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('flag ' + r.status);
      return r.json();
    }).then(function (j) {
      st.ok = !(j && j.paused === true); st.at = Date.now(); banner(!st.ok); return st.ok;
    }).catch(function () { st.at = Date.now(); return st.ok; });
  }
  window.__nvGate = function () {
    if (st.at && (Date.now() - st.at) < TTL) return Promise.resolve(st.ok);
    return fetchFlag();
  };
  fetchFlag();
})();
