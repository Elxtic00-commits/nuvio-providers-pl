'use strict';

/**
 * Czysty JS (kompatybilny z Hermesem) dekoder P.A.C.K.E.R. (Dean Edwards),
 * dekoder Base64 (bez zależności od Node Buffer i bez polegania na globalnym atob)
 * oraz dekoder XOR — ZERO użycia eval() / new Function().
 */

const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=';

function base64Decode(input) {
  const str = String(input || '')
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .replace(/[^A-Za-z0-9+/=]/g, '');

  const padded = str.length % 4 === 0 ? str : str + '===='.slice(str.length % 4);
  let out = '';
  let i = 0;

  while (i < padded.length) {
    const enc1 = B64_CHARS.indexOf(padded.charAt(i++));
    const enc2 = B64_CHARS.indexOf(padded.charAt(i++));
    const enc3 = B64_CHARS.indexOf(padded.charAt(i++));
    const enc4 = B64_CHARS.indexOf(padded.charAt(i++));

    if (enc1 < 0 || enc2 < 0) break;

    const chr1 = (enc1 << 2) | (enc2 >> 4);
    const chr2 = ((enc2 & 15) << 4) | (enc3 >> 2);
    const chr3 = ((enc3 & 3) << 6) | enc4;

    out += String.fromCharCode(chr1);
    if (enc3 !== 64 && enc3 >= 0) out += String.fromCharCode(chr2);
    if (enc4 !== 64 && enc4 >= 0) out += String.fromCharCode(chr3);
  }

  return out;
}

function xorDecode(dataStr, keyStr) {
  const data = String(dataStr || '');
  const key = String(keyStr || '');
  if (!key) return data;
  let out = '';
  for (let i = 0; i < data.length; i++) {
    out += String.fromCharCode(data.charCodeAt(i) ^ key.charCodeAt(i % key.length));
  }
  return out;
}

function encodeBase(c, radix) {
  const first = c < radix ? '' : encodeBase(Math.floor(c / radix), radix);
  const rem = c % radix;
  const digit = rem > 35 ? String.fromCharCode(rem + 29) : rem.toString(36);
  return first + digit;
}

function unescapeJsString(str) {
  return String(str || '')
    .replace(/\\'/g, "'")
    .replace(/\\"/g, '"')
    .replace(/\\\\/g, '\\');
}

function unpackSinglePacker(payload, radix, count, symtab) {
  const dict = {};
  let c = count;
  while (c--) {
    const token = encodeBase(c, radix);
    dict[token] = symtab[c] || token;
  }
  return payload.replace(/\b\w+\b/g, function (word) {
    return Object.prototype.hasOwnProperty.call(dict, word) ? dict[word] : word;
  });
}

/**
 * Wykrywa i rozpakowuje wszystkie bloki spakowane P.A.C.K.E.R. w tekście HTML/JS
 * bez użycia natywnego wywołania dynamicznego kodu.
 */
function unpackAllPacker(source) {
  if (typeof source !== 'string' || source.indexOf('function(p,a,c,k,e,') === -1) {
    return [];
  }

  const unpackedList = [];
  const regex =
    /function\(p,a,c,k,e,[dr]\)\{[\s\S]*?\}\(\s*'((?:\\'|[^'])*)'\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*'((?:\\'|[^'])*)'\.split\(\s*'\|'\s*\)/g;

  let match;
  while ((match = regex.exec(source)) !== null) {
    const payload = unescapeJsString(match[1]);
    const radix = parseInt(match[2], 10);
    const count = parseInt(match[3], 10);
    const symtab = unescapeJsString(match[4]).split('|');

    if (radix >= 2 && radix <= 62 && count >= 0) {
      unpackedList.push(unpackSinglePacker(payload, radix, count, symtab));
    }
  }

  return unpackedList;
}

function extractStreamUrlFromText(text) {
  if (typeof text !== 'string' || !text) return null;

  // Priorytet: HLS (.m3u8) przed bezpośrednim MP4
  const hlsMatch = text.match(/https?:\/\/[^"'\\\s<>]+?\.m3u8(?:\?[^"'\\\s<>]*)?/i);
  if (hlsMatch) {
    return hlsMatch[0].replace(/\\\//g, '/');
  }

  const mp4Match = text.match(/https?:\/\/[^"'\\\s<>]+?\.mp4(?:\?[^"'\\\s<>]*)?/i);
  if (mp4Match) {
    return mp4Match[0].replace(/\\\//g, '/');
  }

  return null;
}

module.exports = {
  base64Decode,
  xorDecode,
  unpackAllPacker,
  extractStreamUrlFromText,
};
