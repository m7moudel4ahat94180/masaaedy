/* Nova — reads .docx/.xlsx/.pptx text and builds .docx/.xlsx/.txt files, all in-page. */
(function (global) {
  'use strict';
  var enc = new TextEncoder(), dec = new TextDecoder('utf-8');

  function u16(b, o) { return b[o] | (b[o + 1] << 8); }
  function u32(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }

  function zipEntries(u8) {
    var e = -1, min = Math.max(0, u8.length - 66000);
    for (var i = u8.length - 22; i >= min; i--) {
      if (u8[i] === 0x50 && u8[i + 1] === 0x4b && u8[i + 2] === 0x05 && u8[i + 3] === 0x06) { e = i; break; }
    }
    if (e < 0) throw new Error('الملف مش ملف أوفيس صالح');
    var count = u16(u8, e + 10), off = u32(u8, e + 16), out = {}, p = off;
    for (var k = 0; k < count; k++) {
      if (!(u8[p] === 0x50 && u8[p + 1] === 0x4b && u8[p + 2] === 0x01 && u8[p + 3] === 0x02)) break;
      var method = u16(u8, p + 10), csize = u32(u8, p + 20);
      var nlen = u16(u8, p + 28), elen = u16(u8, p + 30), clen = u16(u8, p + 32), lho = u32(u8, p + 42);
      var name = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
      var lnlen = u16(u8, lho + 26), lelen = u16(u8, lho + 28);
      out[name] = { method: method, start: lho + 30 + lnlen + lelen, size: csize };
      p += 46 + nlen + elen + clen;
    }
    return { u8: u8, entries: out };
  }

  function entryText(z, name) {
    var e = z.entries[name];
    if (!e) return Promise.resolve(null);
    var data = z.u8.subarray(e.start, e.start + e.size);
    if (e.method === 0) return Promise.resolve(dec.decode(data));
    if (typeof DecompressionStream !== 'function') return Promise.reject(new Error('الجهاز مش بيدعم فك الضغط'));
    var stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Response(stream).arrayBuffer().then(function (ab) {
      return dec.decode(new Uint8Array(ab));
    });
  }

  function unesc(s) {
    return String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  }
  function collectT(xml) {
    var m = String(xml).match(/<(?:\w+:)?t[^>]*>[\s\S]*?<\/(?:\w+:)?t>/g) || [];
    return unesc(m.map(function (s) { return s.replace(/<[^>]+>/g, ''); }).join(''));
  }
  function xmlText(xml) {
    return unesc(String(xml)
      .replace(/<(?:\w+:)?tab\/>/g, '\t')
      .replace(/<(?:\w+:)?br\/>/g, '\n')
      .replace(/<\/(?:\w+:)?p>/g, '\n')
      .replace(/<[^>]+>/g, ''));
  }

  function read(file) {
    return file.arrayBuffer().then(function (buf) {
      var u8 = new Uint8Array(buf);
      var ext = (file.name.split('.').pop() || '').toLowerCase();
      if (ext === 'doc' || ext === 'xls') {
        throw new Error('الصيغة القديمة مش مدعومة — احفظ الملف .docx أو .xlsx');
      }
      var z = zipEntries(u8);
      if (ext === 'docx') {
        return entryText(z, 'word/document.xml').then(function (xml) {
          if (!xml) throw new Error('مش لاقي محتوى الملف');
          return xmlText(xml).replace(/\n{3,}/g, '\n\n').trim();
        });
      }
      if (ext === 'pptx') {
        var names = Object.keys(z.entries).filter(function (n) { return /^ppt\/slides\/slide\d+\.xml$/.test(n); })
          .sort(function (a, b) { return parseInt(a.match(/\d+/)[0], 10) - parseInt(b.match(/\d+/)[0], 10); });
        var out = '';
        var chain = Promise.resolve();
        names.forEach(function (n, i) {
          chain = chain.then(function () {
            return entryText(z, n).then(function (s) { out += '[سلايد ' + (i + 1) + ']\n' + collectT(s) + '\n\n'; });
          });
        });
        return chain.then(function () { return out.trim(); });
      }
      if (ext === 'xlsx') {
        return entryText(z, 'xl/sharedStrings.xml').then(function (ss) {
          var strings = [];
          if (ss) (ss.match(/<si>[\s\S]*?<\/si>/g) || []).forEach(function (x) { strings.push(collectT(x)); });
          var sheets = Object.keys(z.entries).filter(function (n) { return /^xl\/worksheets\/sheet\d+\.xml$/.test(n); })
            .sort(function (a, b) { return parseInt(a.match(/\d+/)[0], 10) - parseInt(b.match(/\d+/)[0], 10); });
          var res = '', chain2 = Promise.resolve();
          sheets.forEach(function (n, i) {
            chain2 = chain2.then(function () {
              return entryText(z, n).then(function (sx) {
                res += '[ورقة ' + (i + 1) + ']\n';
                var rows = String(sx).match(/<row[\s\S]*?<\/row>/g) || [];
                rows.forEach(function (r) {
                  var cells = r.match(/<c[^>]*\/>|<c[^>]*>[\s\S]*?<\/c>/g) || [];
                  var vals = cells.map(function (c) {
                    var t = /t="([^"]+)"/.exec(c);
                    var v = /<v>([\s\S]*?)<\/v>/.exec(c);
                    var is = /<is>[\s\S]*?<\/is>/.exec(c);
                    if (is) return collectT(is[0]);
                    if (t && t[1] === 's' && v) return strings[parseInt(v[1], 10)] || '';
                    return v ? unesc(v[1]) : '';
                  });
                  if (vals.some(function (x) { return x !== ''; })) res += vals.join('\t') + '\n';
                });
                res += '\n';
              });
            });
          });
          return chain2.then(function () { return res.trim(); });
        });
      }
      throw new Error('صيغة مش مدعومة: ' + ext);
    });
  }

  /* ---------------- writing ---------------- */

  function crc32(u8) {
    if (!crc32.t) {
      var t = new Uint32Array(256);
      for (var n = 0; n < 256; n++) {
        var c = n;
        for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
        t[n] = c >>> 0;
      }
      crc32.t = t;
    }
    var crc = 0xFFFFFFFF;
    for (var i = 0; i < u8.length; i++) crc = (crc >>> 8) ^ crc32.t[(crc ^ u8[i]) & 0xFF];
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }

  function concat(list) {
    var len = 0;
    list.forEach(function (a) { len += a.length; });
    var out = new Uint8Array(len), p = 0;
    list.forEach(function (a) { out.set(a, p); p += a.length; });
    return out;
  }

  function zipStore(files) {
    var names = Object.keys(files), chunks = [], central = [], offset = 0;
    names.forEach(function (name) {
      var data = enc.encode(files[name]);
      var nb = enc.encode(name);
      var crc = crc32(data);
      var lh = new Uint8Array(30 + nb.length), dv = new DataView(lh.buffer);
      dv.setUint32(0, 0x04034b50, true); dv.setUint16(4, 20, true); dv.setUint16(6, 0x0800, true);
      dv.setUint16(8, 0, true); dv.setUint16(10, 0, true); dv.setUint16(12, 0, true);
      dv.setUint32(14, crc, true); dv.setUint32(18, data.length, true); dv.setUint32(22, data.length, true);
      dv.setUint16(26, nb.length, true); dv.setUint16(28, 0, true);
      lh.set(nb, 30);

      var cd = new Uint8Array(46 + nb.length), d2 = new DataView(cd.buffer);
      d2.setUint32(0, 0x02014b50, true); d2.setUint16(4, 20, true); d2.setUint16(6, 20, true);
      d2.setUint16(8, 0x0800, true); d2.setUint16(10, 0, true);
      d2.setUint16(12, 0, true); d2.setUint16(14, 0, true);
      d2.setUint32(16, crc, true); d2.setUint32(20, data.length, true); d2.setUint32(24, data.length, true);
      d2.setUint16(28, nb.length, true); d2.setUint16(30, 0, true); d2.setUint16(32, 0, true);
      d2.setUint16(34, 0, true); d2.setUint16(36, 0, true); d2.setUint32(38, 0, true);
      d2.setUint32(42, offset, true);
      cd.set(nb, 46);

      chunks.push(lh, data);
      central.push(cd);
      offset += lh.length + data.length;
    });
    var cdSize = 0;
    central.forEach(function (c) { cdSize += c.length; });
    var eocd = new Uint8Array(22), d3 = new DataView(eocd.buffer);
    d3.setUint32(0, 0x06054b50, true); d3.setUint16(4, 0, true); d3.setUint16(6, 0, true);
    d3.setUint16(8, names.length, true); d3.setUint16(10, names.length, true);
    d3.setUint32(12, cdSize, true); d3.setUint32(16, offset, true); d3.setUint16(20, 0, true);
    return concat(chunks.concat(central, [eocd]));
  }

  function xe(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function docx(text) {
    var paras = String(text == null ? '' : text).replace(/\r/g, '').split('\n').map(function (line) {
      var rtl = /[\u0600-\u06FF\u0750-\u077F]/.test(line);
      var pPr = '<w:pPr>' + (rtl ? '<w:bidi/><w:jc w:val="right"/>' : '') + '</w:pPr>';
      var rPr = rtl ? '<w:rPr><w:rtl/></w:rPr>' : '';
      return '<w:p>' + pPr + '<w:r>' + rPr + '<w:t xml:space="preserve">' + xe(line) + '</w:t></w:r></w:p>';
    }).join('');
    var doc = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
      paras +
      '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/>' +
      '<w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/>' +
      '</w:sectPr></w:body></w:document>';
    return zipStore({
      '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
        '</Types>',
      '_rels/.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
        '</Relationships>',
      'word/document.xml': doc
    });
  }

  function colName(i) {
    var s = '';
    i = i + 1;
    while (i > 0) {
      var m = (i - 1) % 26;
      s = String.fromCharCode(65 + m) + s;
      i = Math.floor((i - 1) / 26);
    }
    return s;
  }

  function parseCsv(text) {
    var rows = [], row = [], cell = '', q = false;
    var s = String(text == null ? '' : text).replace(/\r/g, '');
    for (var i = 0; i < s.length; i++) {
      var c = s[i];
      if (q) {
        if (c === '"' && s[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') q = false;
        else cell += c;
      } else if (c === '"') q = true;
      else if (c === ',' || c === '\t') { row.push(cell); cell = ''; }
      else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += c;
    }
    row.push(cell);
    rows.push(row);
    return rows;
  }

  function xlsx(text) {
    var rows = parseCsv(text);
    var sd = rows.map(function (cells, r) {
      var cs = cells.map(function (v, c) {
        var ref = colName(c) + (r + 1);
        if (v === '') return '';
        var num = /^-?\d+(\.\d+)?$/.test(v.trim());
        if (num) return '<c r="' + ref + '"><v>' + v.trim() + '</v></c>';
        return '<c r="' + ref + '" t="inlineStr"><is><t xml:space="preserve">' + xe(v) + '</t></is></c>';
      }).join('');
      return '<row r="' + (r + 1) + '">' + cs + '</row>';
    }).join('');
    return zipStore({
      '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
        '</Types>',
      '_rels/.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
        '</Relationships>',
      'xl/workbook.xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        '<sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>',
      'xl/_rels/workbook.xml.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
        '</Relationships>',
      'xl/worksheets/sheet1.xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' + sd + '</sheetData></worksheet>'
    });
  }

  /* Text files are written as UTF-8 with a BOM by default: Google Sheets and
     Excel on a phone read a BOM-less UTF-8 file as Latin-1 and turn Arabic into
     mojibake. opts.crlf switches to CRLF, which Excel prefers. */
  function txt(text, opts) {
    var s = String(text == null ? '' : text).replace(/\r\n?/g, '\n');
    opts = opts || {};
    if (opts.crlf) s = s.replace(/\n/g, '\r\n');
    var body = enc.encode(s);
    if (!opts.bom) return body;
    var out = new Uint8Array(body.length + 3);
    out[0] = 0xEF; out[1] = 0xBB; out[2] = 0xBF;
    out.set(body, 3);
    return out;
  }

  function b64(u8) {
    var s = '', CH = 0x8000;
    for (var i = 0; i < u8.length; i += CH) {
      s += String.fromCharCode.apply(null, u8.subarray(i, i + CH));
    }
    return btoa(s);
  }


  /* ---------------- html / archives ---------------- */

  function htmlText(h) {
    var s = String(h == null ? '' : h)
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li|h[1-6]|tr|section|article|blockquote)>/gi, '\n')
      .replace(/<li[^>]*>/gi, '- ')
      .replace(/<[^>]+>/g, ' ');
    return unesc(s).replace(/[ \t\u00a0]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  function natCmp(a, b) {
    var re = /(\d+)|(\D+)/g, ax = String(a).match(re) || [], bx = String(b).match(re) || [];
    for (var i = 0; i < Math.min(ax.length, bx.length); i++) {
      if (ax[i] !== bx[i]) {
        var an = /^\d+$/.test(ax[i]), bn = /^\d+$/.test(bx[i]);
        if (an && bn) return parseInt(ax[i], 10) - parseInt(bx[i], 10);
        return ax[i] < bx[i] ? -1 : 1;
      }
    }
    return ax.length - bx.length;
  }

  var TEXTY = /\.(txt|md|markdown|csv|tsv|json|xml|x?html?|css|js|ts|py|java|c|h|cpp|cs|go|rs|rb|php|sh|sql|yml|yaml|ini|log|srt|vtt|tex|kt|swift)$/i;

  function entriesText(z, names, budget, depth) {
    var out = '', chain = Promise.resolve();
    names.forEach(function (n) {
      chain = chain.then(function () {
        if (out.length > budget) return;
        return entryText(z, n).then(function (t) {
          if (t == null) return;
          var body = /\.x?html?$/i.test(n) ? htmlText(t) : t;
          body = String(body).replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim();
          if (!body) return;
          out += '[ملف: ' + n + ']\n' + body.slice(0, Math.max(2000, budget - out.length)) + '\n\n';
        }, function () {});
      });
    });
    return chain.then(function () { return out; });
  }

  function epubText(z) {
    return entryText(z, 'META-INF/container.xml').then(function (c) {
      var m = c && /full-path="([^"]+)"/i.exec(c);
      if (!m) return null;
      var opf = m[1];
      return entryText(z, opf).then(function (xml) {
        if (!xml) return null;
        var ids = {}, hrefs = [];
        (xml.match(/<item\b[^>]*>/gi) || []).forEach(function (tag) {
          var id = /id="([^"]+)"/i.exec(tag), href = /href="([^"]+)"/i.exec(tag);
          if (id && href) ids[id[1]] = href[1];
        });
        (xml.match(/<itemref\b[^>]*>/gi) || []).forEach(function (tag) {
          var r = /idref="([^"]+)"/i.exec(tag);
          if (r && ids[r[1]]) hrefs.push(ids[r[1]]);
        });
        var dir = opf.indexOf('/') >= 0 ? opf.slice(0, opf.lastIndexOf('/') + 1) : '';
        var names = hrefs.map(function (h) { return dir + decodeURIComponent(h.split('#')[0]); })
          .filter(function (n) { return z.entries[n]; });
        return names;
      });
    });
  }

  function archiveText(file) {
    return file.arrayBuffer().then(function (buf) {
      var u8 = new Uint8Array(buf);
      var ext = (file.name.split('.').pop() || '').toLowerCase();
      if (ext === 'rar') return rarText(u8);
      var z = zipEntries(u8);
      var all = Object.keys(z.entries).filter(function (n) { return !/\/$/.test(n) && !/^__MACOSX\//.test(n); });
      if (!all.length) throw new Error('الأرشيف فاضي');
      var head = '[أرشيف: ' + file.name + ' — ' + all.length + ' ملف]\n[الملفات: ' + all.slice(0, 60).join(', ') + (all.length > 60 ? ' …' : '') + ']\n\n';
      if (ext === 'epub') {
        return epubText(z).then(function (order) {
          var names = (order && order.length ? order : all.filter(function (n) { return /\.x?html?$/i.test(n); }).sort(natCmp));
          return entriesText(z, names.slice(0, 40), 180000, 0).then(function (t) {
            if (!String(t).trim()) throw new Error('مش لاقي نص في الكتاب ده');
            return head + t.trim();
          });
        });
      }
      var texty = all.filter(function (n) { return TEXTY.test(n); }).sort(natCmp);
      var binary = all.filter(function (n) { return !TEXTY.test(n); });
      return entriesText(z, texty.slice(0, 40), 180000, 0).then(function (t) {
        var note = binary.length ? '[ملفات مش نصية جوه الأرشيف، مش مقروءة: ' + binary.slice(0, 30).join(', ') + ']\n\n' : '';
        if (!String(t).trim()) throw new Error('مفيش ملفات نصية جوه الأرشيف ده');
        return head + note + t.trim();
      });
    });
  }

  /* RAR: decompression runs on the device through a bundled WebAssembly build of
     unrar (unrarit, MIT, embedded wasm). The headers are scanned here first so an
     encrypted archive is reported instead of being handed back as garbage. */
  function rarScan(u8) {
    var out = { names: [], encrypted: false, headerEncrypted: false }, n = u8.length;
    function vint(p) {
      var v = 0, sh = 0, b;
      for (;;) {
        if (p.i >= n) throw new Error('bad rar');
        b = u8[p.i++];
        v += (b & 0x7f) * Math.pow(2, sh);
        if (!(b & 0x80)) break;
        sh += 7;
        if (sh > 49) throw new Error('bad rar');
      }
      return v;
    }
    var base = u8[0] === 0x52 && u8[1] === 0x61 && u8[2] === 0x72 && u8[3] === 0x21 && u8[4] === 0x1a && u8[5] === 0x07;
    var sig5 = base && u8[6] === 1 && u8[7] === 0;
    if (!base) throw new Error('ده مش ملف RAR');
    if (!sig5) {
      var pos = 7;
      while (pos + 7 <= n && out.names.length < 500) {
        var type = u8[pos + 2], flags = u16(u8, pos + 3), size = u16(u8, pos + 5);
        if (size < 7) break;
        var dataLen = 0;
        if (flags & 0x8000) dataLen = u32(u8, pos + 7);
        if (type === 0x74) {
          var nameSize = u16(u8, pos + 26);
          if (flags & 0x0004) out.encrypted = true;
          if (pos + 32 + nameSize <= n) out.names.push(dec.decode(u8.subarray(pos + 32, pos + 32 + nameSize)));
        }
        pos += size + dataLen;
      }
      return out;
    }
    var at = 8;
    while (at + 6 <= n && out.names.length < 500) {
      var p = { i: at + 4 };
      var headSize = vint(p), headEnd = p.i + headSize;
      if (headSize <= 0 || headEnd > n) break;
      var htype = vint(p), hflags = vint(p), extraSize = 0, dataSize = 0;
      if (hflags & 1) extraSize = vint(p);
      if (hflags & 2) dataSize = vint(p);
      if (htype === 4) out.headerEncrypted = true;
      if (htype === 2) {
        var ff = vint(p);
        vint(p);
        vint(p);
        if (ff & 2) p.i += 4;
        if (ff & 4) p.i += 4;
        vint(p);
        vint(p);
        var nameLen = vint(p);
        if (p.i + nameLen <= n) {
          out.names.push(dec.decode(u8.subarray(p.i, p.i + nameLen)));
          p.i += nameLen;
        }
        if (extraSize) {
          var q = p.i;
          while (q < headEnd) {
            var rp = { i: q }, rSize, rType;
            try { rSize = vint(rp); rType = vint(rp); } catch (e) { break; }
            if (rType === 1) out.encrypted = true;
            var next = q + vintSize(u8, q) + rSize;
            if (next <= q) break;
            q = next;
          }
        }
      }
      at = headEnd + dataSize;
    }
    return out;
  }
  function vintSize(u8, at) {
    var k = 0;
    while (at + k < u8.length && k < 8) { if (!(u8[at + k] & 0x80)) return k + 1; k++; }
    return 1;
  }

  function rarText(u8) {
    var scan;
    try { scan = rarScan(u8); } catch (e) { return Promise.reject(new Error('ده مش ملف RAR صالح')); }
    if (scan.encrypted || scan.headerEncrypted) {
      return Promise.reject(new Error('الأرشيف ده محمي بكلمة سر، ومش هقدر أقراه. فك التشفير وابعته تاني.'));
    }
    var U = global.unrarit || (typeof unrarit !== 'undefined' ? unrarit : null);
    if (!U || typeof U.unrar !== 'function') return Promise.reject(new Error('قارئ RAR مش متاح'));
    var ab = u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
    return Promise.resolve(U.unrar(ab)).then(function (res) {
      var entries = (res && res.entries) || {};
      var names = Object.keys(entries).filter(function (n) { return !/\/$/.test(n); });
      if (!names.length) throw new Error('الأرشيف فاضي');
      var head = '[أرشيف RAR: ' + names.length + ' ملف]\n[الملفات: ' + names.slice(0, 60).join(', ') + (names.length > 60 ? ' …' : '') + ']\n\n';
      var texty = names.filter(function (n) { return TEXTY.test(n); }).sort(natCmp).slice(0, 40);
      var binary = names.filter(function (n) { return !TEXTY.test(n); });
      var nested = names.filter(function (n) { return /\.(zip|epub)$/i.test(n); }).slice(0, 2);
      var out = '', chain = Promise.resolve();
      texty.forEach(function (n) {
        chain = chain.then(function () {
          if (out.length > 180000) return;
          return entries[n].arrayBuffer().then(function (b) {
            var t = dec.decode(new Uint8Array(b));
            if (/\.x?html?$/i.test(n)) t = htmlText(t);
            t = String(t).replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim();
            if (t) out += '[ملف: ' + n + ']\n' + t.slice(0, Math.max(2000, 180000 - out.length)) + '\n\n';
          }, function () {});
        });
      });
      nested.forEach(function (n) {
        chain = chain.then(function () {
          if (out.length > 180000) return;
          return entries[n].arrayBuffer().then(function (b) {
            var z = zipEntries(new Uint8Array(b));
            var inner = Object.keys(z.entries).filter(function (x) { return !/\/$/.test(x) && TEXTY.test(x); }).sort(natCmp);
            return entriesText(z, inner.slice(0, 20), 60000, 0).then(function (t) {
              if (String(t).trim()) out += '[جوه الأرشيف ' + n + ']\n' + t.trim() + '\n\n';
            }, function () {});
          }, function () {});
        });
      });
      return chain.then(function () {
        var note = binary.length ? '[ملفات مش نصية جوه الأرشيف، مش مقروءة: ' + binary.slice(0, 30).join(', ') + ']\n\n' : '';
        if (!String(out).trim()) throw new Error('مفيش ملفات نصية جوه الأرشيف ده');
        return head + note + out.trim();
      });
    }, function (e) {
      var msg = String((e && e.message) || e);
      if (/encrypt|password/i.test(msg)) throw new Error('الأرشيف ده محمي بكلمة سر، ومش هقدر أقراه. فك التشفير وابعته تاني.');
      if (/multi-?volume|volume/i.test(msg)) throw new Error('الأرشيف ده متقسم على أكتر من ملف (multi-volume)، ومش هقدر أجمعه من ملف واحد.');
      throw new Error('مقدرتش أفك ضغط الـ RAR: ' + msg);
    });
  }

  /* ---------------- PowerPoint ---------------- */

  function slideLines(text) {
    var raw = String(text == null ? '' : text).replace(/\r/g, '').split('\n');
    var slides = [], cur = [];
    raw.forEach(function (line) {
      if (/^\s*(-{3,}|={3,}|\[?\s*سلايد\s*\d*\s*\]?)\s*$/.test(line) && cur.join('').trim()) { slides.push(cur); cur = []; return; }
      cur.push(line);
    });
    if (cur.join('').trim()) slides.push(cur);
    if (!slides.length) slides.push(['']);
    return slides.map(function (lines) {
      var clean = lines.map(function (l) { return l.replace(/\s+$/, ''); });
      var i = 0;
      while (i < clean.length && !clean[i].trim()) i++;
      var title = (clean[i] || '').replace(/^#+\s*/, '').trim();
      var body = clean.slice(i + 1).filter(function (l) { return l.trim(); })
        .map(function (l) { return l.replace(/^\s*(?:[-*•–]|\d+[.)])\s*/, '').trim(); })
        .filter(Boolean).slice(0, 12);
      return { title: title, body: body };
    }).slice(0, 40);
  }

  function aRun(t, sz, bold, color) {
    return '<a:r><a:rPr lang="ar-EG" altLang="en-US" sz="' + sz + '"' + (bold ? ' b="1"' : '') + ' dirty="0">' +
      (color ? '<a:solidFill><a:srgbClr val="' + color + '"/></a:solidFill>' : '') +
      '<a:latin typeface="Arial"/><a:cs typeface="Arial"/></a:rPr><a:t>' + xe(t) + '</a:t></a:r>';
  }
  function aPara(t, sz, bold, bullet, color) {
    var rtl = /[\u0590-\u08FF]/.test(t);
    var pPr = '<a:pPr rtl="' + (rtl ? 1 : 0) + '" algn="' + (rtl ? 'r' : 'l') + '" marL="' + (bullet ? 285750 : 0) + '" indent="' + (bullet ? -285750 : 0) + '">' +
      (bullet ? '<a:buFont typeface="Arial"/><a:buChar char="•"/>' : '<a:buNone/>') + '</a:pPr>';
    return '<a:p>' + pPr + aRun(t, sz, bold, color) + '</a:p>';
  }
  function aShape(id, name, x, y, cx, cy, paras, anchor) {
    return '<p:sp><p:nvSpPr><p:cNvPr id="' + id + '" name="' + name + '"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr/></p:nvSpPr>' +
      '<p:spPr><a:xfrm><a:off x="' + x + '" y="' + y + '"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm>' +
      '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>' +
      '<p:txBody><a:bodyPr wrap="square" anchor="' + (anchor || 't') + '"><a:normAutofit/></a:bodyPr><a:lstStyle/>' + paras + '</p:txBody></p:sp>';
  }

  function pptx(text) {
    var slides = slideLines(text);
    var NS = ' xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"' +
      ' xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"' +
      ' xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
    var files = {};
    var ct = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>' +
      '<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>' +
      '<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>' +
      '<Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>';
    var sldIds = '', presRels = '', i;
    for (i = 0; i < slides.length; i++) {
      ct += '<Override PartName="/ppt/slides/slide' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>';
      sldIds += '<p:sldId id="' + (256 + i) + '" r:id="rId' + (i + 2) + '"/>';
      presRels += '<Relationship Id="rId' + (i + 2) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide' + (i + 1) + '.xml"/>';
    }
    files['[Content_Types].xml'] = ct + '</Types>';
    files['_rels/.rels'] = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>' +
      '</Relationships>';
    files['ppt/presentation.xml'] = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<p:presentation' + NS + ' saveSubsetFonts="1">' +
      '<p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>' +
      '<p:sldIdLst>' + sldIds + '</p:sldIdLst>' +
      '<p:sldSz cx="12192000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/>' +
      '</p:presentation>';
    files['ppt/_rels/presentation.xml.rels'] = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>' +
      presRels +
      '<Relationship Id="rId' + (slides.length + 2) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/>' +
      '</Relationships>';
    var accents = ['4472C4', 'ED7D31', 'A5A5A5', 'FFC000', '5B9BD5', '70AD47'];
    var clr = '<a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1>' +
      '<a:dk2><a:srgbClr val="44546A"/></a:dk2><a:lt2><a:srgbClr val="E7E6E6"/></a:lt2>';
    accents.forEach(function (c, k) { clr += '<a:accent' + (k + 1) + '><a:srgbClr val="' + c + '"/></a:accent' + (k + 1) + '>'; });
    clr += '<a:hlink><a:srgbClr val="0563C1"/></a:hlink><a:folHlink><a:srgbClr val="954F72"/></a:folHlink>';
    var solid = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
    files['ppt/theme/theme1.xml'] = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Office">' +
      '<a:themeElements><a:clrScheme name="Office">' + clr + '</a:clrScheme>' +
      '<a:fontScheme name="Office"><a:majorFont><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface="Arial"/></a:majorFont>' +
      '<a:minorFont><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface="Arial"/></a:minorFont></a:fontScheme>' +
      '<a:fmtScheme name="Office">' +
      '<a:fillStyleLst>' + solid + solid + solid + '</a:fillStyleLst>' +
      '<a:lnStyleLst><a:ln w="6350">' + solid + '</a:ln><a:ln w="12700">' + solid + '</a:ln><a:ln w="19050">' + solid + '</a:ln></a:lnStyleLst>' +
      '<a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst>' +
      '<a:bgFillStyleLst>' + solid + solid + solid + '</a:bgFillStyleLst>' +
      '</a:fmtScheme></a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>';
    files['ppt/slideMasters/slideMaster1.xml'] = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<p:sldMaster' + NS + '><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg>' +
      '<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>' +
      '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>' +
      '</p:spTree></p:cSld>' +
      '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>' +
      '<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>' +
      '<p:txStyles><p:titleStyle><a:lvl1pPr><a:defRPr sz="3200"/></a:lvl1pPr></p:titleStyle>' +
      '<p:bodyStyle><a:lvl1pPr><a:defRPr sz="2000"/></a:lvl1pPr></p:bodyStyle>' +
      '<p:otherStyle><a:lvl1pPr><a:defRPr sz="1800"/></a:lvl1pPr></p:otherStyle></p:txStyles>' +
      '</p:sldMaster>';
    files['ppt/slideMasters/_rels/slideMaster1.xml.rels'] = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/>' +
      '</Relationships>';
    files['ppt/slideLayouts/slideLayout1.xml'] = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<p:sldLayout' + NS + ' type="blank" preserve="1"><p:cSld name="Blank">' +
      '<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>' +
      '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>' +
      '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>';
    files['ppt/slideLayouts/_rels/slideLayout1.xml.rels'] = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/>' +
      '</Relationships>';
    slides.forEach(function (sl, k) {
      var title = aShape(2, 'Title', 838200, 457200, 10515600, 1200000, aPara(sl.title || ' ', 3200, true, false, '1F3864'), 'b');
      var bodyParas = sl.body.length ? sl.body.map(function (b) { return aPara(b, 2000, false, true); }).join('')
        : aPara(' ', 2000, false, false);
      var body = aShape(3, 'Body', 838200, 1800000, 10515600, 4300000, bodyParas, 't');
      files['ppt/slides/slide' + (k + 1) + '.xml'] = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<p:sld' + NS + '><p:cSld><p:spTree>' +
        '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>' +
        '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>' +
        title + body + '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>';
      files['ppt/slides/_rels/slide' + (k + 1) + '.xml.rels'] = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>' +
        '</Relationships>';
    });
    return zipStore(files);
  }

  global.Office = { read: read, docx: docx, xlsx: xlsx, pptx: pptx, txt: txt, b64: b64, zipStore: zipStore, parseCsv: parseCsv, archiveText: archiveText, htmlText: htmlText };
})(typeof window !== 'undefined' ? window : this);
