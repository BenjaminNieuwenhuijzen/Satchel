/*
 * Maakt een ZIP-bestand in de browser, zonder externe bibliotheken.
 * Gebruik: SatchelZip.create([{ name, file }], { onProgress, signal })
 */
(function (global) {
  'use strict';

  var MAX_UINT32 = 0xffffffff;
  var MAX_ENTRIES = 0xffff;

  // Bestandstypen die al gecomprimeerd zijn: opnieuw comprimeren kost alleen tijd.
  var STORED_EXTENSIONS = /\.(zip|7z|rar|gz|bz2|xz|jpe?g|png|gif|webp|heic|avif|mp3|m4a|ogg|mp4|mov|mkv|webm|docx|xlsx|pptx)$/i;

  var CRC_TABLE = (function () {
    var table = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    var crc = MAX_UINT32;
    for (var i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    return (crc ^ MAX_UINT32) >>> 0;
  }

  function canDeflate() {
    return typeof global.CompressionStream === 'function';
  }

  async function deflateRaw(bytes) {
    var stream = new Blob([bytes]).stream().pipeThrough(new global.CompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  function dosDateTime(timestamp) {
    var d = new Date(timestamp || Date.now());
    var year = Math.max(d.getFullYear(), 1980);
    return {
      time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
      date: ((year - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()
    };
  }

  // Houdt paden binnen het pakket: geen schijfletters, geen "..", geen lege delen.
  function cleanPath(name) {
    var parts = String(name).replace(/\\/g, '/').split('/').filter(function (part) {
      return part && part !== '.' && part !== '..';
    });
    return parts.join('/') || 'bestand';
  }

  function uniquePath(path, used) {
    if (!used.has(path)) return path;
    var slash = path.lastIndexOf('/');
    var dot = path.lastIndexOf('.');
    var hasExt = dot > slash + 1;
    var base = hasExt ? path.slice(0, dot) : path;
    var ext = hasExt ? path.slice(dot) : '';
    for (var n = 2; ; n++) {
      var candidate = base + ' (' + n + ')' + ext;
      if (!used.has(candidate)) return candidate;
    }
  }

  function fail(code, message, fileName) {
    var error = new Error(message);
    error.code = code;
    if (fileName) error.fileName = fileName;
    return error;
  }

  function throwIfAborted(signal) {
    if (signal && signal.aborted) throw new DOMException('Geannuleerd', 'AbortError');
  }

  async function create(files, options) {
    options = options || {};
    var signal = options.signal;
    var onProgress = options.onProgress || function () {};

    if (files.length > MAX_ENTRIES) throw fail('TOO_MANY', 'Te veel bestanden voor één ZIP.');

    var totalBytes = files.reduce(function (sum, entry) { return sum + entry.file.size; }, 0);
    var doneBytes = 0;
    var encoder = new TextEncoder();
    var used = new Set();
    var parts = [];
    var central = [];
    var offset = 0;

    for (var i = 0; i < files.length; i++) {
      throwIfAborted(signal);
      var entry = files[i];
      var path = uniquePath(cleanPath(entry.name), used);
      used.add(path);
      onProgress(doneBytes, totalBytes, path);

      var data;
      try {
        data = new Uint8Array(await entry.file.arrayBuffer());
      } catch (cause) {
        throw fail('UNREADABLE', 'Bestand kon niet worden gelezen.', path);
      }
      throwIfAborted(signal);

      var crc = crc32(data);
      var body = data;
      var method = 0;
      if (canDeflate() && data.length > 64 && !STORED_EXTENSIONS.test(path)) {
        var packed = await deflateRaw(data);
        if (packed.length < data.length) {
          body = packed;
          method = 8;
        }
      }

      var nameBytes = encoder.encode(path);
      var stamp = dosDateTime(entry.file.lastModified);
      if (data.length >= MAX_UINT32 || offset + 30 + nameBytes.length + body.length >= MAX_UINT32) {
        throw fail('TOO_LARGE', 'Het pakket is groter dan 4 GB.');
      }

      var local = new DataView(new ArrayBuffer(30));
      local.setUint32(0, 0x04034b50, true);
      local.setUint16(4, 20, true);
      local.setUint16(6, 0x0800, true); // bestandsnamen in UTF-8
      local.setUint16(8, method, true);
      local.setUint16(10, stamp.time, true);
      local.setUint16(12, stamp.date, true);
      local.setUint32(14, crc, true);
      local.setUint32(18, body.length, true);
      local.setUint32(22, data.length, true);
      local.setUint16(26, nameBytes.length, true);
      local.setUint16(28, 0, true);
      parts.push(local.buffer, nameBytes, body);

      var header = new DataView(new ArrayBuffer(46));
      header.setUint32(0, 0x02014b50, true);
      header.setUint16(4, 0x0314, true); // gemaakt als Unix: oudere uitpakkers lezen de naam dan als UTF-8
      header.setUint16(6, 20, true);
      header.setUint16(8, 0x0800, true);
      header.setUint16(10, method, true);
      header.setUint16(12, stamp.time, true);
      header.setUint16(14, stamp.date, true);
      header.setUint32(16, crc, true);
      header.setUint32(20, body.length, true);
      header.setUint32(24, data.length, true);
      header.setUint16(28, nameBytes.length, true);
      header.setUint32(38, 0x81a40000, true); // gewoon bestand, rechten 644
      header.setUint32(42, offset, true);
      central.push(header.buffer, nameBytes);

      offset += 30 + nameBytes.length + body.length;
      doneBytes += data.length;
    }

    throwIfAborted(signal);
    var centralSize = central.reduce(function (sum, part) { return sum + part.byteLength; }, 0);
    if (offset + centralSize >= MAX_UINT32) throw fail('TOO_LARGE', 'Het pakket is groter dan 4 GB.');

    var end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, files.length, true);
    end.setUint16(10, files.length, true);
    end.setUint32(12, centralSize, true);
    end.setUint32(16, offset, true);

    onProgress(totalBytes, totalBytes, '');
    return new Blob(parts.concat(central, [end.buffer]), { type: 'application/zip' });
  }

  global.SatchelZip = { create: create, crc32: crc32 };
})(typeof window !== 'undefined' ? window : globalThis);
