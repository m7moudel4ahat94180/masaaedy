/* Nova — reads the text out of a PDF on the phone, with no server and no key. */
(function (global) {
  'use strict';

  var latin = (function () {
    var t = new TextDecoder('latin1');
    return function (u8) { return t.decode(u8); };
  })();

  function inflate(u8) {
    if (typeof DecompressionStream === 'undefined') return Promise.resolve(null);
    function run(fmt) {
      try {
        var ds = new DecompressionStream(fmt);
        var st = new Blob([u8]).stream().pipeThrough(ds);
        return new Response(st).arrayBuffer().then(function (b) { return new Uint8Array(b); });
      } catch (e) { return Promise.reject(e); }
    }
    return run('deflate').catch(function () { return run('deflate-raw'); }).catch(function () { return null; });
  }

  function hexBytes(h) {
    h = h.replace(/[^0-9a-fA-F]/g, '');
    if (h.length % 2) h += '0';
    var out = new Uint8Array(h.length / 2);
    for (var i = 0; i < out.length; i++) out[i] = parseInt(h.substr(i * 2, 2), 16);
    return out;
  }

  /* ---- ToUnicode CMaps: the table that turns a font's codes into letters ---- */
  function parseCMap(txt, map) {
    var m;
    var reChar = /beginbfchar([\s\S]*?)endbfchar/g;
    while ((m = reChar.exec(txt))) {
      var body = m[1];
      var pr = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g, p;
      while ((p = pr.exec(body))) {
        var src = hexBytes(p[1]), dst = hexBytes(p[2]);
        if (!src.length) continue;
        map[src.length === 1 ? src[0] : (src[0] << 8 | src[1])] = utf16(dst);
      }
    }
    var reRange = /beginbfrange([\s\S]*?)endbfrange/g;
    while ((m = reRange.exec(txt))) {
      var b = m[1];
      var rr = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(<([0-9a-fA-F]+)>|\[([\s\S]*?)\])/g, r;
      while ((r = rr.exec(b))) {
        var lo = hexBytes(r[1]), hi = hexBytes(r[2]);
        var a = lo.length === 1 ? lo[0] : (lo[0] << 8 | lo[1]);
        var z = hi.length === 1 ? hi[0] : (hi[0] << 8 | hi[1]);
        if (z < a || z - a > 65535) continue;
        if (r[4]) {
          var base = hexBytes(r[4]);
          for (var c = a; c <= z; c++) {
            var copy = new Uint8Array(base);
            var add = c - a;
            copy[copy.length - 1] = (copy[copy.length - 1] + add) & 0xff;
            copy[copy.length - 2] = (copy[copy.length - 2] + ((add >> 8) & 0xff)) & 0xff;
            map[c] = utf16(copy);
          }
        } else if (r[5]) {
          var list = r[5].match(/<([0-9a-fA-F]+)>/g) || [];
          for (var k = 0; k < list.length && a + k <= z; k++) {
            map[a + k] = utf16(hexBytes(list[k].replace(/[<>]/g, '')));
          }
        }
      }
    }
  }

  function utf16(u8) {
    var s = '';
    for (var i = 0; i + 1 < u8.length; i += 2) s += String.fromCharCode((u8[i] << 8) | u8[i + 1]);
    if (u8.length % 2) s += String.fromCharCode(u8[u8.length - 1]);
    return s;
  }

  function cmapDecoder(map, twoByte) {
    return function (u8) {
      var s = '';
      if (twoByte) {
        for (var i = 0; i + 1 < u8.length; i += 2) {
          var code = (u8[i] << 8) | u8[i + 1];
          s += map[code] !== undefined ? map[code] : '';
        }
      } else {
        for (var j = 0; j < u8.length; j++) {
          var c1 = u8[j];
          s += map[c1] !== undefined ? map[c1] : String.fromCharCode(c1);
        }
      }
      return s;
    };
  }

  function plain(u8) {
    var s = '';
    for (var i = 0; i < u8.length; i++) {
      var c = u8[i];
      if (c === 9 || c === 10 || c === 13) s += ' ';
      else if (c >= 32) s += String.fromCharCode(c);
    }
    return s;
  }

  /* ---- content stream: pull the strings out of Tj / TJ / ' / " ---- */
  function contentText(txt, decode) {
    var out = '', i = 0, n = txt.length, stack = [], inArr = false;
    function push(s) { if (s) out += s; }
    while (i < n) {
      var ch = txt.charAt(i);
      if (ch === '(') {
        var depth = 1, buf = [], j = i + 1;
        while (j < n && depth > 0) {
          var c = txt.charAt(j);
          if (c === '\\') {
            var e = txt.charAt(j + 1);
            if (e === 'n') { buf.push(10); j += 2; continue; }
            if (e === 'r') { buf.push(13); j += 2; continue; }
            if (e === 't') { buf.push(9); j += 2; continue; }
            if (e === 'b') { buf.push(8); j += 2; continue; }
            if (e === 'f') { buf.push(12); j += 2; continue; }
            if (e === '(' || e === ')' || e === '\\') { buf.push(e.charCodeAt(0)); j += 2; continue; }
            var oct = /^[0-7]{1,3}/.exec(txt.substr(j + 1, 3));
            if (oct) { buf.push(parseInt(oct[0], 8) & 0xff); j += 1 + oct[0].length; continue; }
            j += 2; continue;
          }
          if (c === '(') depth++;
          if (c === ')') { depth--; if (!depth) { j++; break; } }
          buf.push(c.charCodeAt(0) & 0xff);
          j++;
        }
        var arr = new Uint8Array(buf);
        if (inArr) stack.push(decode(arr)); else push(decode(arr));
        i = j; continue;
      }
      if (ch === '<' && txt.charAt(i + 1) !== '<') {
        var k = txt.indexOf('>', i);
        if (k < 0) break;
        var s2 = decode(hexBytes(txt.slice(i + 1, k)));
        if (inArr) stack.push(s2); else push(s2);
        i = k + 1; continue;
      }
      if (ch === '[') { inArr = true; stack = []; i++; continue; }
      if (ch === ']') {
        inArr = false;
        var joined = stack.join('');
        stack = [];
        if (joined) push(joined);
        i++; continue;
      }
      if (ch === 'T' && (txt.charAt(i + 1) === 'j' || txt.charAt(i + 1) === 'J')) {
        i += 2; continue;
      }
      if (ch === "'" || ch === '"') { push('\n'); i++; continue; }
      if (ch === 'T' && (txt.charAt(i + 1) === 'd' || txt.charAt(i + 1) === 'D')) {
        var seg = txt.slice(i, i + 40);
        if (/T[dD]\s*-?\d/.test(seg) && /-\d/.test(seg)) push('\n');
        i += 2; continue;
      }
      if (ch === 'T' && txt.charAt(i + 1) === '*') { push('\n'); i += 2; continue; }
      if (ch === 'E' && txt.charAt(i + 1) === 'T') { push('\n'); i += 2; continue; }
      i++;
    }
    return out;
  }

  function tidy(s) {
    return String(s || '')
      .replace(/\r/g, '\n')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/ *\n */g, '\n')
      .trim();
  }

  function extract(buffer) {
    var u8 = new Uint8Array(buffer);
    var raw = latin(u8);
    var map = {}, hasMap = false;
    var streams = [];
    var re = /(?:^|[^A-Za-z0-9])stream\r?\n/g, m;
    while ((m = re.exec(raw))) {
      var start = m.index + m[0].length;
      var end = raw.indexOf('endstream', start);
      if (end < 0) break;
      var head = raw.slice(Math.max(0, m.index - 500), m.index);
      var flate = /\/FlateDecode/.test(head);
      streams.push({ start: start, end: end, flate: flate, head: head });
      re.lastIndex = end;
    }
    var jobs = streams.map(function (st) {
      var bytes = u8.subarray(st.start, st.end);
      /* a stream ends where endstream starts, so it usually carries the newline
         before it; a strict inflater refuses the trailing byte */
      var end = bytes.length;
      while (end > 0 && bytes[end - 1] <= 0x20) end--;
      if (end > 0 && end < bytes.length) bytes = bytes.subarray(0, end);
      var zlibish = bytes.length > 2 && bytes[0] === 0x78 && (bytes[1] === 0x01 || bytes[1] === 0x9c || bytes[1] === 0xda || bytes[1] === 0x5e);
      if (!st.flate && !zlibish) return Promise.resolve(bytes);
      return inflate(bytes).then(function (d) {
        if (d) return d;
        if (bytes.length > 4) return inflate(bytes.subarray(0, bytes.length - 1)).then(function (d2) { return d2 || bytes; });
        return bytes;
      });
    });
    return Promise.all(jobs).then(function (decoded) {
      var parts = [];
      decoded.forEach(function (d) {
        if (!d || !d.length) return;
        var t = latin(d);
        if (/beginbfchar|beginbfrange/.test(t)) {
          parseCMap(t, map);
          if (/codespacerange[\s\S]*?<[0-9a-fA-F]{4}>/.test(t)) hasMap = true;
          return;
        }
        if (/BT[\s\S]*?(Tj|TJ)/.test(t)) parts.push({ text: t });
      });
      if (!parts.length) return '';
      var two = hasMap;
      var decode = two ? cmapDecoder(map, true) : cmapDecoder(map, false);
      var out = parts.map(function (p) { return contentText(p.text, decode); }).join('\n\n');
      if (!two) {
        /* no ToUnicode at all: fall back to raw bytes so plain latin PDFs still read */
        out = parts.map(function (p) { return contentText(p.text, plain); }).join('\n\n');
      }
      return tidy(out);
    });
  }

  global.PdfText = { extract: extract, tidy: tidy };
})(typeof window !== 'undefined' ? window : this);
