/**
 * Pure utility functions for OmniTool 2026
 */

export function removeVN(str: string): string {
  return (str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

export function formatBytes(b: number): string {
  if (b < 1024) return b + ' B';
  if (b < 1048576) return (b / 1024).toFixed(1) + ' KB';
  if (b < 1073741824) return (b / 1048576).toFixed(2) + ' MB';
  return (b / 1073741824).toFixed(2) + ' GB';
}

export function utf8ToB64(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...Array.from(bytes.subarray(i, i + 0x8000)));
  }
  return btoa(bin);
}

export function b64ToUtf8(b64: string): string {
  let clean = b64.trim().replace(/-/g, '+').replace(/_/g, '/').replace(/\s+/g, '');
  while (clean.length % 4) clean += '=';
  const bin = atob(clean);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

export function wordsOf(s: string): string[] {
  return removeVN(s)
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((w) => w.toLowerCase());
}

export type CaseType =
  | 'upper'
  | 'lower'
  | 'title'
  | 'sentence'
  | 'camel'
  | 'pascal'
  | 'snake'
  | 'constant'
  | 'kebab';

export function convertCase(s: string, type: CaseType): string {
  switch (type) {
    case 'upper':
      return s.toUpperCase();
    case 'lower':
      return s.toLowerCase();
    case 'title':
      return s.toLowerCase().replace(/(^|\s)(\S)/g, (_, a, b) => a + b.toUpperCase());
    case 'sentence':
      return s.toLowerCase().replace(/(^\s*|[.!?]\s+|\n\s*)(\S)/g, (_, a, b) => a + b.toUpperCase());
    case 'camel':
      return wordsOf(s)
        .map((w, i) => (i ? w[0].toUpperCase() + w.slice(1) : w))
        .join('');
    case 'pascal':
      return wordsOf(s)
        .map((w) => w[0].toUpperCase() + w.slice(1))
        .join('');
    case 'snake':
      return wordsOf(s).join('_');
    case 'constant':
      return wordsOf(s).join('_').toUpperCase();
    case 'kebab':
      return wordsOf(s).join('-');
  }
}

export function generateSlug(val: string, sep: '-' | '_' = '-'): { clean: string; slug: string } {
  const clean = removeVN(val);
  const slug = clean
    .toLowerCase()
    .replace(/[^a-z0-9\s_-]/g, '')
    .trim()
    .replace(/[\s_-]+/g, sep)
    .replace(new RegExp('^\\' + sep + '+|\\' + sep + '+$', 'g'), '');
  return { clean, slug };
}

export interface WordStats {
  words: number;
  chars: number;
  charsNoSpace: number;
  lines: number;
  sentences: number;
  paragraphs: number;
  readTimeSec: number;
  speakTimeSec: number;
}

export function computeWordStats(txt: string): WordStats {
  const t = txt.trim();
  const words = t ? t.split(/\s+/).length : 0;
  const chars = txt.length;
  const charsNoSpace = txt.replace(/\s/g, '').length;
  const lines = t ? txt.split('\n').length : 0;
  const sentences = t ? (t.match(/[^.!?…]+[.!?…]*/g) || []).filter((s) => s.trim()).length : 0;
  const paragraphs = t ? t.split(/\n\s*\n/).filter((p) => p.trim()).length : 0;
  const readTimeSec = Math.round((words / 200) * 60);
  const speakTimeSec = Math.round((words / 130) * 60);
  return {
    words,
    chars,
    charsNoSpace,
    lines,
    sentences,
    paragraphs,
    readTimeSec,
    speakTimeSec,
  };
}

export interface DiffOp {
  t: ' ' | '+' | '-';
  s: string;
}

export function lineDiff(a: string[], b: string[]): DiffOp[] {
  let pre = 0;
  while (pre < a.length && pre < b.length && a[pre] === b[pre]) pre++;
  let suf = 0;
  while (suf < a.length - pre && suf < b.length - pre && a[a.length - 1 - suf] === b[b.length - 1 - suf]) suf++;
  const A = a.slice(pre, a.length - suf);
  const B = b.slice(pre, b.length - suf);
  const ops: DiffOp[] = [];
  for (let i = 0; i < pre; i++) ops.push({ t: ' ', s: a[i] });
  const n = A.length;
  const m = B.length;
  if (n * m > 4e6) {
    A.forEach((s) => ops.push({ t: '-', s }));
    B.forEach((s) => ops.push({ t: '+', s }));
  } else {
    const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    let i = 0;
    let j = 0;
    while (i < n && j < m) {
      if (A[i] === B[j]) {
        ops.push({ t: ' ', s: A[i] });
        i++;
        j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        ops.push({ t: '-', s: A[i++] });
      } else {
        ops.push({ t: '+', s: B[j++] });
      }
    }
    while (i < n) ops.push({ t: '-', s: A[i++] });
    while (j < m) ops.push({ t: '+', s: B[j++] });
  }
  for (let i = a.length - suf; i < a.length; i++) ops.push({ t: ' ', s: a[i] });
  return ops;
}

export function sortKeys(o: unknown): unknown {
  if (Array.isArray(o)) return o.map(sortKeys);
  if (o && typeof o === 'object') {
    const obj = o as Record<string, unknown>;
    return Object.keys(obj)
      .sort()
      .reduce((r, k) => {
        r[k] = sortKeys(obj[k]);
        return r;
      }, {} as Record<string, unknown>);
  }
  return o;
}

export function prettyHtml(src: string): string {
  const voids = new Set([
    'area',
    'base',
    'br',
    'col',
    'embed',
    'hr',
    'img',
    'input',
    'link',
    'meta',
    'param',
    'source',
    'track',
    'wbr',
  ]);
  const raw: string[] = [];
  const keep = (m: string) => {
    raw.push(m);
    return '\x00' + (raw.length - 1) + '\x00';
  };
  let processed = src
    .replace(/<(script|style|pre|textarea)\b[\s\S]*?<\/\1>/gi, keep)
    .replace(/<!--[\s\S]*?-->/g, keep);
  const tokens = processed.replace(/>\s+</g, '><').match(/<[^>]+>|[^<]+/g) || [];
  let depth = 0;
  const out: string[] = [];
  for (let t of tokens) {
    t = t.trim();
    if (!t) continue;
    if (/^<\//.test(t)) depth = Math.max(0, depth - 1);
    out.push('  '.repeat(depth) + t);
    if (/^<[a-zA-Z]/.test(t) && !/\/>$/.test(t)) {
      const m = t.match(/^<([a-zA-Z0-9-]+)/);
      if (m) {
        const tag = m[1].toLowerCase();
        if (!voids.has(tag)) depth++;
      }
    }
  }
  return out.join('\n').replace(/\x00(\d+)\x00/g, (_, i) => raw[Number(i)]);
}

export function minifyHtmlStr(src: string): string {
  const raw: string[] = [];
  const keep = (m: string) => {
    raw.push(m);
    return '\x00' + (raw.length - 1) + '\x00';
  };
  let processed = src.replace(/<!--(?!\[if)[\s\S]*?-->/g, '');
  processed = processed.replace(/<style\b([^>]*)>([\s\S]*?)<\/style>/gi, (_, a, css) =>
    keep(
      '<style' +
        a +
        '>' +
        css
          .replace(/\/\*[\s\S]*?\*\//g, '')
          .replace(/\s+/g, ' ')
          .replace(/\s*([{};,])\s*/g, '$1')
          .trim() +
        '</style>'
    )
  );
  processed = processed.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (_, a, js) =>
    keep(
      '<script' +
        a +
        '>' +
        js
          .split('\n')
          .map((l: string) => l.trim())
          .filter(Boolean)
          .join('\n') +
        '</script>'
    )
  );
  processed = processed.replace(/<(pre|textarea)\b[\s\S]*?<\/\1>/gi, keep);
  processed = processed.replace(/\s+/g, ' ').replace(/>\s+</g, '><').trim();
  return processed.replace(/\x00(\d+)\x00/g, (_, i) => raw[Number(i)]);
}

export function htmlToJsx(rawSrc: string): { code: string; removedScripts: number } {
  let src = rawSrc;
  let css = '';
  let scripts = 0;
  src = src.replace(/<style[^>]*>([\s\S]*?)<\/style>/gi, (_, c) => {
    css += c.trim() + '\n';
    return '';
  });
  src = src.replace(/<script[\s\S]*?<\/script>/gi, () => {
    scripts++;
    return '';
  });
  const bm = src.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  if (bm) src = bm[1];
  else
    src = src
      .replace(/<!DOCTYPE[^>]*>/i, '')
      .replace(/<head[\s\S]*?<\/head>/i, '')
      .replace(/<\/?html[^>]*>/gi, '');
  src = src.trim();
  src = src.replace(/<!--([\s\S]*?)-->/g, (_, c) => '{/*' + c.replace(/\*\//g, '* /') + '*/}');
  src = src
    .replace(/\sclass=/g, ' className=')
    .replace(/\sfor=/g, ' htmlFor=')
    .replace(/\stabindex=/g, ' tabIndex=')
    .replace(/\smaxlength=/g, ' maxLength=')
    .replace(/\sreadonly(?=[\s>/])/g, ' readOnly');
  src = src.replace(/\son([a-z]+)="([^"]*)"/g, (_, ev, code) => ` on${ev[0].toUpperCase()}${ev.slice(1)}={() => { ${code.trim()} }}`);
  src = src.replace(/\sstyle="([^"]*)"/g, (_, s) => {
    const o = s
      .split(';')
      .map((x: string) => x.trim())
      .filter(Boolean)
      .map((x: string) => {
        const i = x.indexOf(':');
        const k = x
          .slice(0, i)
          .trim()
          .replace(/-([a-z])/g, (__, ch) => ch.toUpperCase());
        const v = x
          .slice(i + 1)
          .trim()
          .replace(/'/g, "\\'");
        return `${k}: '${v}'`;
      })
      .join(', ');
    return ` style={{ ${o} }}`;
  });
  src = src.replace(/<(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)\b([^>]*?)\s*\/?>/gi, '<$1$2 />');
  const body = src
    .split('\n')
    .map((l) => '      ' + l)
    .join('\n');
  let out = "import React from 'react';\n\n";
  if (css)
    out +=
      'const css = `\n' +
      css.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${') +
      '`;\n\n';
  out += 'export default function Component() {\n  return (\n    <>\n';
  if (css) out += '      <style>{css}</style>\n';
  out += body + '\n    </>\n  );\n}\n';
  return { code: out, removedScripts: scripts };
}

function factorial(n: number): number {
  if (n < 0 || !Number.isFinite(n)) throw new Error('Invalid factorial');
  const k = Math.round(n);
  if (Math.abs(n - k) > 1e-9) throw new Error('Factorial requires integer');
  if (k > 170) return Infinity;
  let res = 1;
  for (let i = 2; i <= k; i++) res *= i;
  return res;
}

function gcdTwo(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x;
}

function lcmTwo(a: number, b: number): number {
  const x = Math.abs(Math.round(a));
  const y = Math.abs(Math.round(b));
  if (x === 0 || y === 0) return 0;
  return Math.abs((x / gcdTwo(x, y)) * y);
}

export function safeEval(
  expr: string,
  angleOrOpts:
    | 'deg'
    | 'rad'
    | { angleUnit?: 'deg' | 'rad'; vars?: Record<string, number> } = 'deg',
  varsArg: Record<string, number> = {}
): number {
  const angleMode: 'deg' | 'rad' =
    typeof angleOrOpts === 'string' ? angleOrOpts : angleOrOpts?.angleUnit || 'deg';
  const vars: Record<string, number> =
    typeof angleOrOpts === 'object' && angleOrOpts !== null
      ? angleOrOpts.vars || varsArg
      : varsArg;

  const normalized = (expr || '')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/π/g, 'pi')
    .replace(/√\s*\(/g, 'sqrt(')
    .replace(/√(\d+(?:\.\d+)?)/g, 'sqrt($1)')
    .replace(/\s+/g, '');

  if (!normalized) throw new Error('Empty expression');

  // Tokenize numbers, identifiers, operators, parens, commas
  const rawTokens =
    normalized.match(/\d+(?:\.\d+)?(?:e[+-]?\d+)?|\.\d+|[a-zA-Z_][a-zA-Z0-9_]*|[-+*/%^(),!]/gi) || [];

  // Insert implicit multiplication where appropriate: e.g. 2(3), (2)(3), 2pi, 2sin(30), )2
  const t: string[] = [];
  const isValEnd = (tk: string) =>
    /^\d/.test(tk) ||
    /^\.\d/.test(tk) ||
    tk === ')' ||
    tk === '!' ||
    tk === '%' ||
    /^(pi|e|phi|ans|x|a|b|c)$/i.test(tk);
  const isValStart = (tk: string) =>
    /^\d/.test(tk) ||
    /^\.\d/.test(tk) ||
    tk === '(' ||
    /^[a-zA-Z_]/.test(tk);

  for (let idx = 0; idx < rawTokens.length; idx++) {
    const cur = rawTokens[idx];
    if (idx > 0) {
      const prev = rawTokens[idx - 1];
      if (isValEnd(prev) && isValStart(cur)) {
        t.push('*');
      }
    }
    t.push(cur);
  }

  let i = 0;
  const toRad = (v: number) => (angleMode === 'deg' ? (v * Math.PI) / 180 : v);
  const fromRad = (v: number) => (angleMode === 'deg' ? (v * 180) / Math.PI : v);

  const post = (v: number): number => {
    let cur = v;
    while (t[i] === '%' || t[i] === '!') {
      const op = t[i++];
      if (op === '%') cur /= 100;
      else if (op === '!') cur = factorial(cur);
    }
    return cur;
  };

  function primary(): number {
    const tk = t[i++];
    if (tk === '(') {
      const v = addsub();
      if (t[i] === ')') i++; // allow unclosed trailing paren for live preview
      return post(v);
    }
    if (tk === '-') return -power();
    if (tk === '+') return power();
    if (tk === undefined) throw new Error('Unexpected end');

    // Identifier: constant, variable, or function call
    if (/^[a-zA-Z_]/.test(tk)) {
      const name = tk.toLowerCase();
      if (t[i] === '(') {
        i++; // consume '('
        const args: number[] = [];
        if (t[i] !== ')') {
          args.push(addsub());
          while (t[i] === ',') {
            i++;
            args.push(addsub());
          }
        }
        if (t[i] === ')') i++;
        const a0 = args[0] ?? 0;
        const a1 = args[1] ?? 0;
        let res = 0;
        switch (name) {
          case 'sin':
            res = Math.sin(toRad(a0));
            break;
          case 'cos':
            res = Math.cos(toRad(a0));
            break;
          case 'tan':
            res = Math.tan(toRad(a0));
            break;
          case 'asin':
            res = fromRad(Math.asin(a0));
            break;
          case 'acos':
            res = fromRad(Math.acos(a0));
            break;
          case 'atan':
            res = fromRad(Math.atan(a0));
            break;
          case 'sqrt':
            res = Math.sqrt(a0);
            break;
          case 'cbrt':
            res = Math.cbrt(a0);
            break;
          case 'abs':
            res = Math.abs(a0);
            break;
          case 'log':
            res = args.length >= 2 ? Math.log(a0) / Math.log(a1) : Math.log10(a0);
            break;
          case 'ln':
            res = Math.log(a0);
            break;
          case 'exp':
            res = Math.exp(a0);
            break;
          case 'round':
            res = Math.round(a0);
            break;
          case 'floor':
            res = Math.floor(a0);
            break;
          case 'ceil':
            res = Math.ceil(a0);
            break;
          case 'pow':
            res = Math.pow(a0, a1);
            break;
          case 'mod':
            res = a0 % a1;
            break;
          case 'gcd':
            res = args.reduce((acc, val) => gcdTwo(acc, val), args[0] ?? 0);
            break;
          case 'lcm':
            res = args.reduce((acc, val) => lcmTwo(acc, val), args[0] ?? 1);
            break;
          case 'npr':
            res = factorial(a0) / factorial(a0 - a1);
            break;
          case 'ncr':
            res = factorial(a0) / (factorial(a1) * factorial(a0 - a1));
            break;
          default:
            throw new Error(`Unknown function: ${name}`);
        }
        return post(res);
      }

      if (name === 'pi') return post(Math.PI);
      if (name === 'e') return post(Math.E);
      if (name === 'phi') return post((1 + Math.sqrt(5)) / 2);
      const varVal = vars[tk] ?? vars[name] ?? vars[tk.toUpperCase()];
      if (varVal !== undefined) return post(varVal);
      throw new Error(`Unknown symbol: ${name}`);
    }

    const num = Number(tk);
    if (Number.isNaN(num)) throw new Error('Invalid number');
    return post(num);
  }

  function power(): number {
    const base = primary();
    if (t[i] === '^') {
      i++;
      const exp = power(); // right-associative
      return Math.pow(base, exp);
    }
    return base;
  }

  function muldiv(): number {
    let v = power();
    while (t[i] === '*' || t[i] === '/') {
      const o = t[i++];
      const r = power();
      v = o === '*' ? v * r : v / r;
    }
    return v;
  }

  function addsub(): number {
    let v = muldiv();
    while (t[i] === '+' || t[i] === '-') {
      const o = t[i++];
      const r = muldiv();
      v = o === '+' ? v + r : v - r;
    }
    return v;
  }

  const r = addsub();
  if (i < t.length || !Number.isFinite(r)) throw new Error('Evaluation error');
  // Clean floating point noise like sin(180 deg) = 1.22e-16
  return Math.abs(r) < 1e-14 ? 0 : r;
}

const VN_DIGITS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];

function readThreeDigitsVN(num: number, readZeroHundred: boolean): string {
  const h = Math.floor(num / 100);
  const t = Math.floor((num % 100) / 10);
  const u = num % 10;
  const parts: string[] = [];

  if (h > 0 || readZeroHundred) {
    parts.push(`${VN_DIGITS[h]} trăm`);
  }
  if (t > 1) {
    parts.push(`${VN_DIGITS[t]} mươi`);
    if (u === 1) parts.push('mốt');
    else if (u === 4) parts.push('tư');
    else if (u === 5) parts.push('lăm');
    else if (u > 0) parts.push(VN_DIGITS[u]);
  } else if (t === 1) {
    parts.push('mười');
    if (u === 5) parts.push('lăm');
    else if (u > 0) parts.push(VN_DIGITS[u]);
  } else if (t === 0 && u > 0) {
    if (h > 0 || readZeroHundred) parts.push('linh');
    parts.push(VN_DIGITS[u]);
  }
  return parts.join(' ');
}

export function numberToVietnameseWords(n: number): string {
  if (!Number.isFinite(n)) return 'Không xác định';
  if (n === 0) return 'Không';
  const isNeg = n < 0;
  const absVal = Math.abs(n);
  const intPart = Math.floor(absVal);
  const decStr = absVal.toString().includes('.') ? absVal.toFixed(6).split('.')[1].replace(/0+$/, '') : '';

  const units = ['', 'nghìn', 'triệu', 'tỷ', 'nghìn tỷ', 'triệu tỷ'];
  let rem = intPart;
  const groups: number[] = [];
  while (rem > 0) {
    groups.push(rem % 1000);
    rem = Math.floor(rem / 1000);
  }

  let outParts: string[] = [];
  if (groups.length === 0) {
    outParts.push('không');
  } else {
    for (let idx = groups.length - 1; idx >= 0; idx--) {
      const grp = groups[idx];
      if (grp === 0) continue;
      const readZeroH = idx < groups.length - 1;
      const txt = readThreeDigitsVN(grp, readZeroH);
      const uLabel = units[idx] || '';
      outParts.push(uLabel ? `${txt} ${uLabel}` : txt);
    }
  }

  let res = outParts.join(' ').trim();
  if (decStr && decStr.length > 0) {
    const decWords = decStr
      .split('')
      .map((d) => VN_DIGITS[Number(d)] || '')
      .join(' ');
    res += ` phẩy ${decWords}`;
  }
  if (isNeg) res = `âm ${res}`;
  return res.charAt(0).toUpperCase() + res.slice(1);
}

export const UNIT_FACTORS: Record<string, Record<string, number>> = {
  length: {
    m: 1,
    km: 1000,
    cm: 0.01,
    mm: 0.001,
    mi: 1609.344,
    yd: 0.9144,
    ft: 0.3048,
    in: 0.0254,
    nmi: 1852,
  },
  weight: {
    kg: 1,
    g: 0.001,
    mg: 1e-6,
    t: 1000,
    luong_vang: 0.0375, // 1 Lượng/Cây vàng VN = 37.5g
    chi_vang: 0.00375, // 1 Chỉ vàng VN = 3.75g
    phan_vang: 0.000375, // 1 Phân vàng VN = 0.375g
    lb: 0.45359237,
    oz: 0.028349523125,
  },
  area: {
    'm²': 1,
    m2: 1,
    'km²': 1e6,
    km2: 1e6,
    ha: 1e4,
    cong_nam_bo: 1000, // 1 Công đất Nam Bộ = 1000 m²
    sao_trung_bo: 500, // 1 Sào Trung Bộ = 500 m²
    sao_bac_bo: 360, // 1 Sào Bắc Bộ = 360 m²
    mau_bac_bo: 3600, // 1 Mẫu Bắc Bộ = 3600 m²
    'cm²': 1e-4,
    cm2: 1e-4,
    'ft²': 0.09290304,
    ft2: 0.09290304,
    ac: 4046.8564224,
  },
  volume: {
    l: 1,
    ml: 0.001,
    m3: 1000,
    cm3: 0.001,
    gal: 3.785411784,
    qt: 0.946352946,
    pt: 0.473176473,
    cup: 0.2365882365,
    fl_oz: 0.0295735296,
  },
  currency: {
    VND: 1,
    USD: 25450,
    EUR: 27600,
    JPY: 168,
    KRW: 18.5,
    CNY: 3520,
    GBP: 32400,
    SGD: 19100,
    THB: 745,
    AUD: 16800,
    SJC_luong: 89500000,
    SJC_chi: 8950000,
  },
  data: {
    B: 1,
    KB: 1024,
    MB: 1048576,
    GB: 1073741824,
    TB: 1099511627776,
    PB: 1125899906842624,
    bit: 0.125,
  },
  datarate: {
    Mbps: 1,
    Kbps: 0.001,
    Gbps: 1000,
    'MB/s': 8,
    'KB/s': 0.008,
    'GB/s': 8000,
  },
  speed: {
    ms: 1,
    kmh: 1 / 3.6,
    mph: 0.44704,
    kn: 0.514444,
    mach: 343,
  },
  time: {
    s: 1,
    ms_time: 0.001,
    min: 60,
    h: 3600,
    d: 86400,
    w: 604800,
    month_30: 2592000,
    year_365: 31536000,
  },
  pressure: {
    bar: 1,
    Pa: 1e-5,
    kPa: 0.01,
    MPa: 10,
    psi: 0.06894757,
    atm: 1.01325,
    mmHg: 0.00133322,
  },
  energy: {
    kWh: 1,
    Wh: 0.001,
    J: 2.77777778e-7,
    kJ: 0.0002777778,
    cal: 1.162222e-6,
    kcal: 0.001162222,
    BTU: 0.000293071,
  },
  fuel: {
    'km/L': 1,
    'L/100km': 1,
    km_l: 1,
    l_100km: 1,
    mpg_us: 1,
    mpg_uk: 1,
  },
  temp: { C: 1, F: 1, K: 1 },
};

export function convertUnitValue(
  cat: string,
  v: number,
  from: string,
  to: string,
  customRates?: Record<string, number>
): number {
  if (!Number.isFinite(v)) return 0;
  if (cat === 'temp') {
    const c = from === 'C' ? v : from === 'F' ? ((v - 32) * 5) / 9 : v - 273.15;
    return to === 'C' ? c : to === 'F' ? (c * 9) / 5 + 32 : c + 273.15;
  }
  if (cat === 'fuel') {
    if (v <= 0) return 0;
    // Convert input to base km/L
    let kml = v;
    if (from === 'l_100km' || from === 'L/100km') kml = 100 / v;
    else if (from === 'mpg_us') kml = v * 0.425143707;
    else if (from === 'mpg_uk') kml = v * 0.35400619;

    if (to === 'km_l' || to === 'km/L') return kml;
    if (to === 'l_100km' || to === 'L/100km') return kml > 0 ? 100 / kml : 0;
    if (to === 'mpg_us') return kml / 0.425143707;
    if (to === 'mpg_uk') return kml / 0.35400619;
    return kml;
  }
  const d = cat === 'currency' && customRates ? { ...UNIT_FACTORS.currency, ...customRates } : UNIT_FACTORS[cat];
  if (!d || !d[from] || !d[to]) return 0;
  return (v * d[from]) / d[to];
}

export interface LoanRow {
  period: number;
  payment: number;
  principal: number;
  interest: number;
  extraPrincipal?: number;
  balance: number;
  annualRate?: number;
  annualRateApplied?: number;
}

export function calculateLoanSchedule(
  principal: number,
  annualRatePercent: number,
  months: number,
  method: 'emi' | 'flat',
  options?: {
    promoMonths?: number;
    floatingRate?: number;
    floatingRatePercent?: number;
    extraMonthlyPayment?: number;
    extraMonthlyPrincipal?: number;
  }
): {
  rows: LoanRow[];
  totalInterest: number;
  totalPayable: number;
  actualMonths: number;
  monthsSaved: number;
  interestSaved: number;
} {
  const P = Math.max(0, principal || 0);
  const n = Math.min(600, Math.max(1, Math.floor(months) || 1));
  const promoM = Math.max(0, Math.floor(options?.promoMonths || 0));
  const rawFloat = options?.floatingRate ?? options?.floatingRatePercent;
  const floatRatePct =
    rawFloat !== undefined && rawFloat >= 0 ? rawFloat : annualRatePercent;
  const extraMonthly = Math.max(
    0,
    options?.extraMonthlyPayment ?? options?.extraMonthlyPrincipal ?? 0
  );

  const runSchedule = (extraAmt: number) => {
    let bal = P;
    let totalInt = 0;
    const list: LoanRow[] = [];

    for (let k = 1; k <= n; k++) {
      if (bal <= 0.5) break;
      const activeAnnualPct = promoM > 0 && k > promoM ? floatRatePct : annualRatePercent || 0;
      const rate = activeAnnualPct / 1200;
      const remMonths = n - k + 1;

      const interest = bal * rate;
      let scheduledPrinc: number;
      let scheduledPayment: number;

      if (method === 'emi') {
        scheduledPayment =
          rate === 0 ? bal / remMonths : (bal * rate) / (1 - Math.pow(1 + rate, -remMonths));
        scheduledPrinc = scheduledPayment - interest;
      } else {
        scheduledPrinc = P / n;
        if (scheduledPrinc > bal) scheduledPrinc = bal;
        scheduledPayment = scheduledPrinc + interest;
      }

      const actualExtra = Math.min(extraAmt, Math.max(0, bal - scheduledPrinc));
      const totalPrinc = Math.min(bal, scheduledPrinc + actualExtra);
      const totalPayment = totalPrinc + interest;

      bal = Math.max(0, bal - totalPrinc);
      totalInt += interest;

      list.push({
        period: k,
        payment: totalPayment,
        principal: totalPrinc,
        extraPrincipal: actualExtra,
        interest,
        balance: bal,
        annualRate: activeAnnualPct,
        annualRateApplied: activeAnnualPct,
      });
    }
    return { list, totalInt };
  };

  const main = runSchedule(extraMonthly);
  const baseline = extraMonthly > 0 ? runSchedule(0) : main;

  return {
    rows: main.list,
    totalInterest: main.totalInt,
    totalPayable: P + main.totalInt,
    actualMonths: main.list.length,
    monthsSaved: Math.max(0, baseline.list.length - main.list.length),
    interestSaved: Math.max(0, baseline.totalInt - main.totalInt),
  };
}

export interface CommerceMarginResult {
  revenue: number;
  costOfGoods: number;
  platformFeeAmount: number;
  operatingCost: number;
  totalCost: number;
  netProfit: number;
  grossMarginPercent: number;
  netMarginPercent: number;
  markupPercent: number;
  roiPercent: number;
  breakEvenPrice: number;
  breakEvenUnits: number;
}

export function calculateCommerceMargin(
  costPrice: number,
  sellingPrice: number,
  platformFeePercent = 0,
  adsAndOpsCost = 0,
  fixedOverhead = 0
): CommerceMarginResult {
  const cost = Math.max(0, costPrice || 0);
  const price = Math.max(0, sellingPrice || 0);
  const feeRatio = Math.min(0.95, Math.max(0, (platformFeePercent || 0) / 100));
  const feeAmt = price * feeRatio;
  const ops = Math.max(0, adsAndOpsCost || 0);
  const totalCost = cost + feeAmt + ops;
  const grossProfit = price - cost;
  const netProfit = price - totalCost;

  const grossMarginPercent = price > 0 ? (grossProfit / price) * 100 : 0;
  const netMarginPercent = price > 0 ? (netProfit / price) * 100 : 0;
  const markupPercent = cost > 0 ? (grossProfit / cost) * 100 : 0;
  const roiPercent = totalCost > 0 ? (netProfit / totalCost) * 100 : 0;
  const breakEvenPrice = (cost + ops) / (1 - feeRatio);
  const breakEvenUnits =
    netProfit > 0 && fixedOverhead > 0 ? Math.ceil(fixedOverhead / netProfit) : 0;

  return {
    revenue: price,
    costOfGoods: cost,
    platformFeeAmount: feeAmt,
    operatingCost: ops,
    totalCost,
    netProfit,
    grossMarginPercent,
    netMarginPercent,
    markupPercent,
    roiPercent,
    breakEvenPrice,
    breakEvenUnits,
  };
}

export function calculateDoubleDiscount(
  originalPrice: number,
  discount1Percent: number,
  discount2Percent = 0,
  extraVoucherAmount = 0,
  vatPercent = 0
) {
  const orig = Math.max(0, originalPrice || 0);
  const d1 = clampPct(discount1Percent);
  const d2 = clampPct(discount2Percent);
  const afterD1 = orig * (1 - d1 / 100);
  const afterD2 = afterD1 * (1 - d2 / 100);
  const afterVoucher = Math.max(0, afterD2 - Math.max(0, extraVoucherAmount || 0));
  const vatAmt = afterVoucher * (Math.max(0, vatPercent || 0) / 100);
  const finalPayable = afterVoucher + vatAmt;
  const totalSaved = Math.max(0, orig - afterVoucher);
  const effectiveDiscountPercent = orig > 0 ? (totalSaved / orig) * 100 : 0;

  return {
    originalPrice: orig,
    afterDiscount1: afterD1,
    afterDiscount2: afterD2,
    afterVoucher,
    netAfterDiscount: afterVoucher,
    vatAmount: vatAmt,
    finalPayable,
    totalSaved,
    effectiveDiscountPercent,
  };
}

function clampPct(v: number): number {
  return Math.min(100, Math.max(0, v || 0));
}

export function calculateBillSplit(
  billTotal: number,
  vatPercent: number,
  tipPercent: number,
  peopleCount: number,
  roundTo1000: boolean
) {
  const b = Math.max(0, billTotal || 0);
  const vat = b * ((vatPercent || 0) / 100);
  const tip = b * ((tipPercent || 0) / 100);
  const cnt = Math.max(1, Math.floor(peopleCount) || 1);
  const total = b + vat + tip;
  let each = total / cnt;
  if (roundTo1000) each = Math.ceil(each / 1000) * 1000;
  return {
    base: b,
    vat,
    tip,
    total,
    each,
    collectedTotal: each * cnt,
  };
}

export function rgbToHsl([r, g, b]: [number, number, number]): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const mx = Math.max(rn, gn, bn);
  const mn = Math.min(rn, gn, bn);
  const l = (mx + mn) / 2;
  const d = mx - mn;
  let h = 0;
  let s = 0;
  if (d) {
    s = d / (1 - Math.abs(2 * l - 1));
    h = mx === rn ? ((gn - bn) / d) % 6 : mx === gn ? (bn - rn) / d + 2 : (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return [Math.round(h), Math.round(s * 100), Math.round(l * 100)];
}

export function toHex([r, g, b]: [number, number, number]): string {
  return (
    '#' +
    [r, g, b]
      .map((x) => Math.round(x).toString(16).padStart(2, '0'))
      .join('')
  );
}

export function relativeLuminance([r, g, b]: [number, number, number]): number {
  const f = (v: number) => {
    const n = v / 255;
    return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

export function colorContrast(a: [number, number, number], b: [number, number, number]): number {
  const x = relativeLuminance(a);
  const y = relativeLuminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

export interface PdfMetricItem {
  label: string;
  value: string;
}

export interface PdfSectionItem {
  heading: string;
  content: string;
  mono?: boolean;
}

export interface PdfTableData {
  headers: string[];
  rows: string[][];
}

export interface PdfReportData {
  toolId: string;
  toolTitle: string;
  categoryLabel: string;
  description: string;
  generatedAt: string;
  documentId: string;
  customNote?: string;
  metrics: PdfMetricItem[];
  sections: PdfSectionItem[];
  tables: PdfTableData[];
}

export function sanitizePdfFilename(toolId: string, customTitle?: string): string {
  const base =
    customTitle && customTitle.trim()
      ? generateSlug(customTitle, '-').slug
      : generateSlug(toolId || 'workspace', '-').slug;
  const safeBase = base || 'workspace';
  return `omnitool-${safeBase}-report.pdf`;
}

export function normalizePdfReport(input: Partial<PdfReportData> & { toolId: string; toolTitle: string }): PdfReportData {
  const metrics = (input.metrics || [])
    .map((m) => ({ label: (m.label || '').trim(), value: (m.value || '').trim() }))
    .filter((m) => m.label && m.value)
    .slice(0, 12);

  const sections = (input.sections || [])
    .map((s) => ({
      heading: (s.heading || 'Output').trim(),
      content: (s.content || '').replace(/\r\n/g, '\n').trim(),
      mono: Boolean(s.mono),
    }))
    .filter((s) => s.content.length > 0);

  const tables = (input.tables || []).filter((t) => t.headers.length > 0 && t.rows.length > 0);

  return {
    toolId: input.toolId,
    toolTitle: input.toolTitle,
    categoryLabel: input.categoryLabel || 'OmniTool Utility',
    description: input.description || '',
    generatedAt: input.generatedAt || new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC',
    documentId: input.documentId || `OMNI-${input.toolId.toUpperCase().slice(0, 8)}-2026`,
    customNote: input.customNote ? input.customNote.trim() : undefined,
    metrics,
    sections:
      sections.length > 0 || tables.length > 0 || metrics.length > 0
        ? sections
        : [
            {
              heading: 'Workspace Snapshot',
              content: 'Active utility ready — no custom text or input data entered yet.',
              mono: false,
            },
          ],
    tables,
  };
}

export interface PdfJpegPage {
  jpegBytes: Uint8Array;
  widthPx: number;
  heightPx: number;
}

/**
 * Pure PDF 1.4 binary builder that packages one or more A4 page JPEG buffers
 * into a multi-page standards-compliant PDF document.
 */
export function buildPdfFromJpegPages(pages: PdfJpegPage[], title = 'OmniTool 2026 Monochrome Report'): Uint8Array {
  if (!pages.length) {
    throw new Error('At least one page is required to build a PDF document');
  }
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let offset = 0;

  const pushStr = (s: string) => {
    const b = enc.encode(s);
    chunks.push(b);
    offset += b.byteLength;
  };

  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    offset += b.byteLength;
  };

  // PDF Header + binary comment marker
  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  const offsets: number[] = [0]; // 1-indexed object offsets

  // Object 1: Catalog
  offsets[1] = offset;
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // Object 2: Pages root
  const pageCount = pages.length;
  const kidsRefs = pages.map((_, idx) => `${3 + idx * 3} 0 R`).join(' ');
  offsets[2] = offset;
  pushStr(`2 0 obj\n<< /Type /Pages /Kids [ ${kidsRefs} ] /Count ${pageCount} >>\nendobj\n`);

  // Each page uses 3 objects: Page (3+i*3), Contents (4+i*3), Image XObject (5+i*3)
  const pageWidthPt = 595.28;
  const pageHeightPt = 841.89;

  pages.forEach((p, idx) => {
    const pageObjId = 3 + idx * 3;
    const contentObjId = 4 + idx * 3;
    const imgObjId = 5 + idx * 3;

    offsets[pageObjId] = offset;
    pushStr(
      `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidthPt} ${pageHeightPt}] /Resources << /ProcSet [/PDF /ImageC] /XObject << /Im0 ${imgObjId} 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`
    );

    const contentStream = `q\n${pageWidthPt} 0 0 ${pageHeightPt} 0 0 cm\n/Im0 Do\nQ\n`;
    const contentBytes = enc.encode(contentStream);
    offsets[contentObjId] = offset;
    pushStr(`${contentObjId} 0 obj\n<< /Length ${contentBytes.byteLength} >>\nstream\n`);
    pushBytes(contentBytes);
    pushStr('endstream\nendobj\n');

    offsets[imgObjId] = offset;
    pushStr(
      `${imgObjId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${Math.max(1, Math.round(p.widthPx))} /Height ${Math.max(
        1,
        Math.round(p.heightPx)
      )} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpegBytes.byteLength} >>\nstream\n`
    );
    pushBytes(p.jpegBytes);
    pushStr('\nendstream\nendobj\n');
  });

  // Info Object
  const infoObjId = 3 + pageCount * 3;
  const safeAsciiTitle = removeVN(title).replace(/[()\\]/g, '');
  offsets[infoObjId] = offset;
  pushStr(
    `${infoObjId} 0 obj\n<< /Title (${safeAsciiTitle}) /Producer (OmniTool 2026 Monochrome PDF Studio) /Creator (OmniTool 2026) >>\nendobj\n`
  );

  // Xref table
  const xrefOffset = offset;
  const totalObjects = infoObjId + 1;
  pushStr(`xref\n0 ${totalObjects}\n0000000000 65535 f \n`);
  for (let id = 1; id < totalObjects; id++) {
    const padded = String(offsets[id]).padStart(10, '0');
    pushStr(`${padded} 00000 n \n`);
  }

  pushStr(
    `trailer\n<< /Size ${totalObjects} /Root 1 0 R /Info ${infoObjId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
  );

  const out = new Uint8Array(offset);
  let pos = 0;
  for (const chunk of chunks) {
    out.set(chunk, pos);
    pos += chunk.byteLength;
  }
  return out;
}

export interface AndroidProjectConfig {
  appName: string;
  packageId: string;
  versionName: string;
  versionCode: number;
  hostUrl: string;
  themeColor: string;
}

export function sanitizeAndroidPackageId(raw: string): string {
  const cleaned = removeVN(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9.]/g, '')
    .replace(/\.+/g, '.')
    .replace(/^\.|\.$/g, '');
  const segments = cleaned
    .split('.')
    .map((s) => s.replace(/^[0-9]+/, ''))
    .filter(Boolean);
  if (segments.length < 2) {
    return 'com.omnitool.saas2026';
  }
  return segments.join('.');
}

export function generateAndroidStudioProjectFiles(cfg: AndroidProjectConfig): Record<string, string> {
  const pkg = sanitizeAndroidPackageId(cfg.packageId);
  const appName = (cfg.appName || 'OmniTool 2026').trim();
  const versionName = (cfg.versionName || '2.6.0').trim();
  const versionCode = Math.max(1, Math.floor(cfg.versionCode || 26));
  const hostUrl = (cfg.hostUrl || 'https://omnitool.app').trim();
  const themeColor = cfg.themeColor || '#09090B';
  const pkgPath = pkg.replace(/\./g, '/');

  const manifestXml = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="${pkg}">

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.VIBRATE" />

    <application
        android:allowBackup="true"
        android:hardwareAccelerated="true"
        android:label="${appName}"
        android:supportsRtl="true"
        android:theme="@android:style/Theme.DeviceDefault.NoActionBar">

        <activity
            android:name=".MainActivity"
            android:configChanges="orientation|screenSize|keyboardHidden"
            android:exported="true"
            android:launchMode="singleTask">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
`;

  const buildGradleKts = `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "${pkg}"
    compileSdk = 35

    defaultConfig {
        applicationId = "${pkg}"
        minSdk = 26
        targetSdk = 35
        versionCode = ${versionCode}
        versionName = "${versionName}"
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.webkit:webkit:1.11.0")
}
`;

  const mainActivityKt = `package ${pkg}

import android.annotation.SuppressLint
import android.app.Activity
import android.graphics.Color
import android.os.Bundle
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient

class MainActivity : Activity() {
    private lateinit var webView: WebView

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        window.statusBarColor = Color.parseColor("${themeColor}")
        window.navigationBarColor = Color.parseColor("${themeColor}")

        webView = WebView(this)
        setContentView(webView)

        val settings: WebSettings = webView.settings
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.databaseEnabled = true
        settings.allowFileAccess = true
        settings.loadWithOverviewMode = true
        settings.useWideViewPort = true
        settings.cacheMode = WebSettings.LOAD_DEFAULT

        webView.setBackgroundColor(Color.parseColor("${themeColor}"))
        webView.webViewClient = WebViewClient()
        webView.webChromeClient = WebChromeClient()

        webView.loadUrl("${hostUrl}")
    }

    override fun onBackPressed() {
        if (this::webView.isInitialized && webView.canGoBack()) {
            webView.goBack()
        } else {
            super.onBackPressed()
        }
    }
}
`;

  const capacitorJson = JSON.stringify(
    {
      appId: pkg,
      appName,
      webDir: 'dist',
      server: {
        androidScheme: 'https',
      },
      plugins: {
        SplashScreen: {
          launchShowDuration: 1200,
          backgroundColor: themeColor,
          showSpinner: false,
        },
      },
    },
    null,
    2
  );

  const twaManifestJson = JSON.stringify(
    {
      packageId: pkg,
      host: hostUrl.replace(/^https?:\/\//, '').replace(/\/.*$/, ''),
      name: appName,
      launcherName: appName.slice(0, 12),
      display: 'standalone',
      themeColor,
      navigationColor: themeColor,
      backgroundColor: themeColor,
      enableNotifications: true,
      startUrl: '/',
      iconUrl: `${hostUrl.replace(/\/$/, '')}/pwa-512x512.png`,
      maskableIconUrl: `${hostUrl.replace(/\/$/, '')}/pwa-maskable-512x512.png`,
      appVersionName: versionName,
      appVersionCode: versionCode,
    },
    null,
    2
  );

  const readmeMd = `# ${appName} — Android App & APK Build Guide

Package ID: \`${pkg}\`
Version: \`${versionName} (${versionCode})\`

## Cách 1: Cài đặt trực tiếp lên điện thoại Android (PWA Standalone)
1. Mở trang web trên trình duyệt **Chrome** hoặc **Edge** trên Android.
2. Nhấn nút **"Cài đặt App Android"** ngay trên thanh công cụ ứng dụng (hoặc chọn **Thêm vào màn hình chính / Install App**).
3. Ứng dụng sẽ chạy full-screen độc lập như Native Android App và hoạt động 100% Offline nhờ Service Worker.

## Cách 2: Xuất file APK bằng Android Studio (Native WebView)
1. Giải nén gói ZIP này và mở thư mục trong **Android Studio**.
2. Chọn **Build > Build Bundle(s) / APK(s) > Build APK(s)** hoặc chạy lệnh:
   \`\`\`bash
   ./gradlew assembleDebug
   \`\`\`
3. File APK xuất ra tại \`app/build/outputs/apk/debug/app-debug.apk\`.

## Cách 3: Đóng gói bằng Capacitor hoặc Google Bubblewrap TWA
- **Capacitor**: \`npm install @capacitor/core @capacitor/cli @capacitor/android && npx cap add android && npx cap open android\`
- **Bubblewrap TWA**: \`npx @bubblewrap/cli init --manifest=${hostUrl.replace(/\/$/, '')}/manifest.webmanifest && npx @bubblewrap/cli build\`
`;

  return {
    'app/src/main/AndroidManifest.xml': manifestXml,
    'app/build.gradle.kts': buildGradleKts,
    [`app/src/main/java/${pkgPath}/MainActivity.kt`]: mainActivityKt,
    'capacitor.config.json': capacitorJson,
    'twa-manifest.json': twaManifestJson,
    'README-ANDROID-APK.md': readmeMd,
  };
}

// ============================================================================
// VIETNAMESE PERPETUAL CALENDAR ENGINE (ÂM - DƯƠNG LỊCH, CAN CHI, HOÀNG ĐẠO)
// Astronomical calculation in UTC+7 (Vietnam Standard Time)
// ============================================================================

export interface LunarDateVN {
  day: number;
  month: number;
  year: number;
  leap: boolean;
  jd: number;
}

export interface AuspiciousHourItem {
  chiIndex: number;
  chiName: string;
  timeRange: string;
  starName: string;
  isHoangDao: boolean;
}

export interface LunarDayDetails {
  solar: { day: number; month: number; year: number; dayOfWeek: number; iso: string };
  lunar: LunarDateVN;
  canChiYear: string;
  canChiMonth: string;
  canChiDay: string;
  canChiHourTy: string;
  zodiacAnimal: string;
  tietKhi: string;
  trucName: string;
  trucQuality: 'tot' | 'xau' | 'binh';
  trucDesc: string;
  starName: string;
  dayStatus: 'hoang-dao' | 'hac-dao' | 'binh-thuong';
  auspiciousHours: AuspiciousHourItem[];
  allHours: AuspiciousHourItem[];
  goodFor: string[];
  avoidFor: string[];
  directions: {
    hyThan: string;
    taiThan: string;
    hacThan: string;
  };
  holiday?: string;
}

const THIEN_CAN = ['Giáp', 'Ất', 'Bính', 'Đinh', 'Mậu', 'Kỷ', 'Canh', 'Tân', 'Nhâm', 'Quý'];
const DIA_CHI = ['Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi', 'Thân', 'Dậu', 'Tuất', 'Hợi'];
const CON_GIAP = [
  'Chuột (Tý)',
  'Trâu (Sửu)',
  'Hổ (Dần)',
  'Mèo (Mão)',
  'Rồng (Thìn)',
  'Rắn (Tỵ)',
  'Ngựa (Ngọ)',
  'Dê (Mùi)',
  'Khỉ (Thân)',
  'Gà (Dậu)',
  'Chó (Tuất)',
  'Hợi (Lợn)',
];

const HOUR_RANGES = [
  '23:00–01:00',
  '01:00–03:00',
  '03:00–05:00',
  '05:00–07:00',
  '07:00–09:00',
  '09:00–11:00',
  '11:00–13:00',
  '13:00–15:00',
  '15:00–17:00',
  '17:00–19:00',
  '19:00–21:00',
  '21:00–23:00',
];

const TIET_KHI_LIST: { deg: number; name: string }[] = [
  { deg: 0, name: 'Xuân Phân (Giữa xuân)' },
  { deg: 15, name: 'Thanh Minh (Trời trong sáng)' },
  { deg: 30, name: 'Cốc Vũ (Mưa rào mùa xuân)' },
  { deg: 45, name: 'Lập Hạ (Bắt đầu mùa hè)' },
  { deg: 60, name: 'Tiểu Mãn (Lúa kết hạt)' },
  { deg: 75, name: 'Mang Chủng (Chòm sao Tua Rua)' },
  { deg: 90, name: 'Hạ Chí (Giữa mùa hè)' },
  { deg: 105, name: 'Tiểu Thử (Nóng nhẹ)' },
  { deg: 120, name: 'Đại Thử (Nóng oi bức)' },
  { deg: 135, name: 'Lập Thu (Bắt đầu mùa thu)' },
  { deg: 150, name: 'Xử Thử (Mưa ngâu mát mẻ)' },
  { deg: 165, name: 'Bạch Lộ (Sương trắng)' },
  { deg: 180, name: 'Thu Phân (Giữa mùa thu)' },
  { deg: 195, name: 'Hàn Lộ (Sương lạnh)' },
  { deg: 210, name: 'Sương Giáng (Sương mù xuất hiện)' },
  { deg: 225, name: 'Lập Đông (Bắt đầu mùa đông)' },
  { deg: 240, name: 'Tiểu Tuyết (Tuyết nhẹ)' },
  { deg: 255, name: 'Đại Tuyết (Tuyết dày)' },
  { deg: 270, name: 'Đông Chí (Giữa mùa đông)' },
  { deg: 285, name: 'Tiểu Hàn (Rét nhẹ)' },
  { deg: 300, name: 'Đại Hàn (Rét đậm)' },
  { deg: 315, name: 'Lập Xuân (Bắt đầu mùa xuân)' },
  { deg: 330, name: 'Vũ Thủy (Mưa ẩm mùa xuân)' },
  { deg: 345, name: 'Kinh Trập (Sâu nở dậy)' },
];

const TRUC_INFO: {
  name: string;
  quality: 'tot' | 'xau' | 'binh';
  desc: string;
  good: string[];
  avoid: string[];
}[] = [
  {
    name: 'Trực Kiến',
    quality: 'binh',
    desc: 'Khởi đầu vạn vật, thuận lợi cho việc xuất hành, nhậm chức, ký kết.',
    good: ['Xuất hành', 'Nhậm chức', 'Đàm phán thương mại', 'Khai mở kế hoạch mới'],
    avoid: ['Động thổ đào đất', 'Mở kho xuất vốn lớn'],
  },
  {
    name: 'Trực Trừ',
    quality: 'tot',
    desc: 'Tẩy trừ điều cũ, rất tốt để dọn dẹp, chữa bệnh, cầu an, giải hạn.',
    good: ['Dọn dẹp nhà cửa', 'Khám chữa bệnh', 'Cầu phúc giải hạn', 'Giao dịch tài chính'],
    avoid: ['Đi xa dài ngày', 'Ký hợp đồng vay nợ'],
  },
  {
    name: 'Trực Mãn',
    quality: 'tot',
    desc: 'Viên mãn sung túc, đại cát cho khai trương, mở cửa hàng, cầu tài lộc.',
    good: ['Khai trương cửa hàng', 'Cầu tài lộc', 'Nhập kho hàng hóa', 'Tổ chức tiệc mừng'],
    avoid: ['Kiện tụng tranh chấp', 'Nhận chức vụ mới'],
  },
  {
    name: 'Trực Bình',
    quality: 'binh',
    desc: 'Bình ổn cân bằng, thích hợp sửa sang nhà cửa, thương lượng hòa giải.',
    good: ['Sửa chữa nhà cửa', 'Hòa giải đối tác', 'Mua sắm thiết bị', 'Làm việc thiện'],
    avoid: ['Đầu tư mạo hiểm', 'Thay đổi nhân sự đột ngột'],
  },
  {
    name: 'Trực Định',
    quality: 'tot',
    desc: 'Ổn định vững chắc, tốt cho cưới hỏi, ký hợp đồng dài hạn, nhập học.',
    good: ['Ký kết hợp đồng', 'Cưới hỏi đính hôn', 'Xây dựng nền móng', 'Nhập học, nghiên cứu'],
    avoid: ['Thưa kiện', 'Xuất hành đường xa'],
  },
  {
    name: 'Trực Chấp',
    quality: 'binh',
    desc: 'Giữ gìn bảo toàn, tốt cho tu sửa, tuyển dụng, lập kế hoạch nội bộ.',
    good: ['Tuyển dụng nhân sự', 'Bảo dưỡng máy móc', 'Gửi tiết kiệm', 'Lập sổ sách'],
    avoid: ['Chuyển nhà', 'Mở rộng chi nhánh xa'],
  },
  {
    name: 'Trực Phá',
    quality: 'xau',
    desc: 'Phá bỏ cái cũ, chỉ hợp tháo dỡ công trình cũ hoặc điều trị bệnh tật.',
    good: ['Tháo dỡ công trình cũ', 'Khám chữa bệnh', 'Thanh lý đồ cũ'],
    avoid: ['Khai trương', 'Cưới hỏi', 'Ký hợp đồng lớn', 'Mua nhà đất'],
  },
  {
    name: 'Trực Nguy',
    quality: 'xau',
    desc: 'Cần thận trọng, nên ưu tiên nghỉ ngơi, tĩnh tâm và kiểm tra an toàn.',
    good: ['Cầu an', 'Nghỉ ngơi dưỡng sức', 'Rà soát sổ sách nội bộ'],
    avoid: ['Đi thuyền hoặc leo núi cao', 'Khởi công xây dựng', 'Đầu tư lớn'],
  },
  {
    name: 'Trực Thành',
    quality: 'tot',
    desc: 'Thành tựu trọn vẹn, đại cát cho mọi việc khai trương, cưới hỏi, dọn nhà.',
    good: ['Khai trương lớn', 'Cưới hỏi', 'Nhập trạch về nhà mới', 'Ký kết dự án', 'Xuất hành'],
    avoid: ['Tranh chấp kiện tụng'],
  },
  {
    name: 'Trực Thu',
    quality: 'binh',
    desc: 'Thu hoạch cất giữ, rất tốt để thu hồi công nợ, gửi tiền, mua tích trữ.',
    good: ['Thu hồi công nợ', 'Gửi tiết kiệm', 'Nhập kho tài sản', 'Hoàn tất dự án'],
    avoid: ['Khởi công mới', 'Chi tiêu đầu tư dàn trải'],
  },
  {
    name: 'Trực Khai',
    quality: 'tot',
    desc: 'Khai thông mở lối, đại lợi cho khai trương, động thổ, xuất hành, nhậm chức.',
    good: ['Khai trương', 'Động thổ xây dựng', 'Xuất hành đầu tư', 'Bắt đầu công việc mới'],
    avoid: ['Chôn cất', 'Vay mượn nặng lãi'],
  },
  {
    name: 'Trực Bế',
    quality: 'xau',
    desc: 'Đóng khép tàng trữ, hợp việc kiểm kê, đắp đê, tu bổ nội bộ.',
    good: ['Kiểm kê tài sản', 'Đóng gói lưu trữ', 'Nghỉ ngơi tổng kết'],
    avoid: ['Khai trương mở hàng', 'Cưới hỏi', 'Nhậm chức mới'],
  },
];

const TWELVE_STARS: { name: string; status: 'hoang-dao' | 'hac-dao' }[] = [
  { name: 'Thanh Long Hoàng Đạo', status: 'hoang-dao' },
  { name: 'Minh Đường Hoàng Đạo', status: 'hoang-dao' },
  { name: 'Thiên Hình Hắc Đạo', status: 'hac-dao' },
  { name: 'Chu Tước Hắc Đạo', status: 'hac-dao' },
  { name: 'Kim Quỹ Hoàng Đạo', status: 'hoang-dao' },
  { name: 'Bảo Quang Hoàng Đạo', status: 'hoang-dao' },
  { name: 'Bạch Hổ Hắc Đạo', status: 'hac-dao' },
  { name: 'Ngọc Đường Hoàng Đạo', status: 'hoang-dao' },
  { name: 'Thiên Lao Hắc Đạo', status: 'hac-dao' },
  { name: 'Nguyên Vũ Hắc Đạo', status: 'hac-dao' },
  { name: 'Tư Mệnh Hoàng Đạo', status: 'hoang-dao' },
  { name: 'Câu Trận Hắc Đạo', status: 'hac-dao' },
];

export function jdFromDate(dd: number, mm: number, yy: number): number {
  const a = Math.floor((14 - mm) / 12);
  const y = yy + 4800 - a;
  const m = mm + 12 * a - 3;
  let jd =
    dd +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045;
  if (jd < 2299161) {
    jd = dd + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - 32083;
  }
  return jd;
}

export function jdToDate(jd: number): { day: number; month: number; year: number } {
  let a: number;
  let b: number;
  let c: number;
  if (jd > 2299160) {
    a = jd + 32044;
    b = Math.floor((4 * a + 3) / 146097);
    c = a - Math.floor((b * 146097) / 4);
  } else {
    b = 0;
    c = jd + 32082;
  }
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor((1461 * d) / 4);
  const m = Math.floor((5 * e + 2) / 153);
  const day = e - Math.floor((153 * m + 2) / 5) + 1;
  const month = m + 3 - 12 * Math.floor(m / 10);
  const year = b * 100 + d - 4800 + Math.floor(m / 10);
  return { day, month, year };
}

function getNewMoonDay(k: number, timeZone = 7): number {
  const T = k / 1236.85;
  const T2 = T * T;
  const T3 = T2 * T;
  const dr = Math.PI / 180;
  let Jd1 = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3;
  Jd1 = Jd1 + 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr);
  const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
  const Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
  const F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
  let C1 = (0.1734 - 0.000393 * T) * Math.sin(M * dr) + 0.0021 * Math.sin(2 * dr * M);
  C1 = C1 - 0.4068 * Math.sin(Mpr * dr) + 0.0161 * Math.sin(dr * 2 * Mpr);
  C1 = C1 - 0.0004 * Math.sin(dr * 3 * Mpr);
  C1 = C1 + 0.0104 * Math.sin(dr * 2 * F) - 0.0051 * Math.sin(dr * (M + Mpr));
  C1 = C1 - 0.0074 * Math.sin(dr * (M - Mpr)) + 0.0004 * Math.sin(dr * (2 * F + M));
  C1 = C1 - 0.0004 * Math.sin(dr * (2 * F - M)) - 0.0006 * Math.sin(dr * (2 * F + Mpr));
  C1 = C1 + 0.001 * Math.sin(dr * (2 * F - Mpr)) + 0.0005 * Math.sin(dr * (2 * Mpr + M));
  let deltat: number;
  if (T < -11) {
    deltat = 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3;
  } else {
    deltat = -0.000278 + 0.000265 * T + 0.000262 * T2;
  }
  const JdNew = Jd1 + C1 - deltat;
  return Math.floor(JdNew + 0.5 + timeZone / 24);
}

function getSunLongitudeDeg(jdn: number, timeZone = 7): number {
  const T = (jdn - 0.5 - timeZone / 24 - 2451545.0) / 36525;
  const T2 = T * T;
  const dr = Math.PI / 180;
  const M = 357.5291 + 35999.0503 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
  const L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
  let DL = (1.9146 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M);
  DL = DL + (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.00029 * Math.sin(dr * 3 * M);
  let L = L0 + DL;
  L = L * dr;
  L = L - Math.PI * 2 * Math.floor(L / (Math.PI * 2));
  return (L * 180) / Math.PI;
}

function getSunLongitudeSector(jdn: number, timeZone = 7): number {
  return Math.floor((getSunLongitudeDeg(jdn, timeZone) / 360) * 12);
}

function getLunarMonth11(yy: number, timeZone = 7): number {
  const off = jdFromDate(31, 12, yy) - 2415021;
  const k = Math.floor(off / 29.530588853);
  let nm = getNewMoonDay(k, timeZone);
  const sunLong = getSunLongitudeSector(nm, timeZone);
  if (sunLong >= 9) {
    nm = getNewMoonDay(k - 1, timeZone);
  }
  return nm;
}

function getLeapMonthOffset(a11: number, timeZone = 7): number {
  const k = Math.floor((a11 - 2415021.076998695) / 29.530588853 + 0.5);
  let last = 0;
  let i = 1;
  let arc = getSunLongitudeSector(getNewMoonDay(k + i, timeZone), timeZone);
  do {
    last = arc;
    i++;
    arc = getSunLongitudeSector(getNewMoonDay(k + i, timeZone), timeZone);
  } while (arc !== last && i < 14);
  return i - 1;
}

export function solarToLunarVN(dd: number, mm: number, yy: number, timeZone = 7): LunarDateVN {
  const dayNumber = jdFromDate(dd, mm, yy);
  const k = Math.floor((dayNumber - 2415021.076998695) / 29.530588853);
  let monthStart = getNewMoonDay(k + 1, timeZone);
  if (monthStart > dayNumber) {
    monthStart = getNewMoonDay(k, timeZone);
  }
  let a11 = getLunarMonth11(yy, timeZone);
  let b11 = a11;
  let lunarYear: number;
  if (a11 >= monthStart) {
    lunarYear = yy;
    a11 = getLunarMonth11(yy - 1, timeZone);
  } else {
    lunarYear = yy + 1;
    b11 = getLunarMonth11(yy + 1, timeZone);
  }
  const lunarDay = dayNumber - monthStart + 1;
  const diff = Math.floor((monthStart - a11) / 29);
  let lunarLeap = false;
  let lunarMonth = diff + 11;
  if (b11 - a11 > 365) {
    const leapMonthDiff = getLeapMonthOffset(a11, timeZone);
    if (diff >= leapMonthDiff) {
      lunarMonth = diff + 10;
      if (diff === leapMonthDiff) {
        lunarLeap = true;
      }
    }
  }
  if (lunarMonth > 12) {
    lunarMonth = lunarMonth - 12;
  }
  if (lunarMonth >= 11 && diff < 4) {
    lunarYear -= 1;
  }
  return {
    day: lunarDay,
    month: lunarMonth,
    year: lunarYear,
    leap: lunarLeap,
    jd: dayNumber,
  };
}

export function lunarToSolarVN(
  lunarDay: number,
  lunarMonth: number,
  lunarYear: number,
  lunarLeap = false,
  timeZone = 7
): { day: number; month: number; year: number } {
  let a11: number;
  let b11: number;
  if (lunarMonth < 11) {
    a11 = getLunarMonth11(lunarYear - 1, timeZone);
    b11 = getLunarMonth11(lunarYear, timeZone);
  } else {
    a11 = getLunarMonth11(lunarYear, timeZone);
    b11 = getLunarMonth11(lunarYear + 1, timeZone);
  }
  const k = Math.floor(0.5 + (a11 - 2415021.076998695) / 29.530588853);
  let off = lunarMonth - 11;
  if (off < 0) {
    off += 12;
  }
  if (b11 - a11 > 365) {
    const leapOff = getLeapMonthOffset(a11, timeZone);
    let leapMonth = leapOff - 2;
    if (leapMonth < 0) {
      leapMonth += 12;
    }
    if (lunarLeap && lunarMonth !== leapMonth) {
      return { day: 1, month: 1, year: lunarYear };
    } else if (lunarLeap || off >= leapOff) {
      off += 1;
    }
  }
  const monthStart = getNewMoonDay(k + off, timeZone);
  return jdToDate(monthStart + lunarDay - 1);
}

function getHolidayLabel(
  sDay: number,
  sMonth: number,
  lDay: number,
  lMonth: number
): string | undefined {
  const solarKey = `${sDay}/${sMonth}`;
  const lunarKey = `${lDay}/${lMonth}`;

  const lunarHolidays: Record<string, string> = {
    '1/1': 'Mùng 1 Tết Nguyên Đán',
    '2/1': 'Mùng 2 Tết Nguyên Đán',
    '3/1': 'Mùng 3 Tết Nguyên Đán',
    '15/1': 'Tết Nguyên Tiêu (Rằm tháng Giêng)',
    '3/3': 'Tết Hàn Thực (Bánh trôi bánh chay)',
    '10/3': 'Giỗ Tổ Hùng Vương (10/3 ÂL)',
    '15/4': 'Đại lễ Phật Đản (Rằm tháng 4)',
    '5/5': 'Tết Đoan Ngọ (5/5 ÂL)',
    '15/7': 'Lễ Vu Lan Báo Hiếu (Rằm tháng 7)',
    '15/8': 'Tết Trung Thu (Rằm tháng 8)',
    '23/12': 'Tiễn Ông Công Ông Táo về trời',
  };

  const solarHolidays: Record<string, string> = {
    '1/1': 'Tết Dương Lịch',
    '14/2': 'Lễ Tình Nhân (Valentine)',
    '8/3': 'Quốc tế Phụ nữ 8/3',
    '30/4': 'Ngày Giải phóng miền Nam 30/4',
    '1/5': 'Quốc tế Lao động 1/5',
    '1/6': 'Quốc tế Thiếu nhi 1/6',
    '2/9': 'Quốc khánh Việt Nam 2/9',
    '20/10': 'Ngày Phụ nữ Việt Nam 20/10',
    '20/11': 'Ngày Nhà giáo Việt Nam 20/11',
    '24/12': 'Lễ Giáng Sinh (Noel)',
  };

  if (lunarHolidays[lunarKey]) return lunarHolidays[lunarKey];
  if (solarHolidays[solarKey]) return solarHolidays[solarKey];
  if (lDay === 1) return `Mùng 1 đầu tháng Âm lịch`;
  if (lDay === 15) return `Ngày Rằm tháng ${lMonth} Âm lịch`;
  return undefined;
}

export function getLunarDayDetails(dd: number, mm: number, yy: number): LunarDayDetails {
  const lunar = solarToLunarVN(dd, mm, yy, 7);
  const jd = lunar.jd;
  const iso = `${yy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
  // Day of week: 0 = Sunday, 1 = Monday ... 6 = Saturday
  const dayOfWeek = (jd + 1) % 7;

  // Can Chi of Year
  const yearCanIdx = (lunar.year + 6) % 10;
  const yearChiIdx = (lunar.year + 8) % 12;
  const canChiYear = `${THIEN_CAN[yearCanIdx]} ${DIA_CHI[yearChiIdx]}`;
  const zodiacAnimal = CON_GIAP[yearChiIdx];

  // Can Chi of Month (Tháng Giêng là Dần = index 2)
  const monthCanIdx = (lunar.year * 12 + lunar.month + 3) % 10;
  const monthChiIdx = (lunar.month + 1) % 12;
  const canChiMonth = `${THIEN_CAN[monthCanIdx]} ${DIA_CHI[monthChiIdx]}` + (lunar.leap ? ' (Nhuận)' : '');

  // Can Chi of Day
  const dayCanIdx = (jd + 9) % 10;
  const dayChiIdx = (jd + 1) % 12;
  const canChiDay = `${THIEN_CAN[dayCanIdx]} ${DIA_CHI[dayChiIdx]}`;

  // Can Chi of Starting Hour (Giờ Tý 23:00-01:00)
  const hourTyCanIdx = (dayCanIdx * 2) % 10;
  const canChiHourTy = `${THIEN_CAN[hourTyCanIdx]} Tý`;

  // Tiết khí from Solar Longitude
  const sunDeg = getSunLongitudeDeg(jd + 1, 7);
  const tietIdx = Math.floor(sunDeg / 15) % 24;
  const tietKhi = TIET_KHI_LIST[tietIdx]?.name || 'Xuân Phân';

  // 12 Trực: Tháng Giêng khởi Kiến tại ngày Dần (monthChiIdx)
  const trucIdx = (dayChiIdx - monthChiIdx + 12) % 12;
  const truc = TRUC_INFO[trucIdx];

  // 12 Sao Hoàng Đạo / Hắc Đạo theo tháng Âm lịch
  // Tháng 1, 7 khởi Thanh Long tại Tý (0); Tháng 2, 8 khởi tại Dần (2); Tháng 3, 9 tại Thìn (4);
  // Tháng 4, 10 tại Ngọ (6); Tháng 5, 11 tại Thân (8); Tháng 6, 12 tại Tuất (10)
  const startChiForThanhLong = (((lunar.month - 1) % 6) * 2) % 12;
  const starIdx = (dayChiIdx - startChiForThanhLong + 12) % 12;
  const star = TWELVE_STARS[starIdx];

  // 12 Hours of the Day (Giờ Hoàng Đạo)
  const startHourChiForThanhLong = (((dayChiIdx % 6) * 2) % 12);
  const allHours: AuspiciousHourItem[] = DIA_CHI.map((chiName, hChiIdx) => {
    const hStarIdx = (hChiIdx - startHourChiForThanhLong + 12) % 12;
    const hStar = TWELVE_STARS[hStarIdx];
    return {
      chiIndex: hChiIdx,
      chiName,
      timeRange: HOUR_RANGES[hChiIdx],
      starName: hStar.name.replace(' Hoàng Đạo', '').replace(' Hắc Đạo', ''),
      isHoangDao: hStar.status === 'hoang-dao',
    };
  });
  const auspiciousHours = allHours.filter((h) => h.isHoangDao);

  // Hướng xuất hành theo Thiên Can của ngày
  const hyThanMap = [
    'Đông Bắc', // Giáp
    'Tây Bắc',  // Ất
    'Tây Nam',  // Bính
    'Chính Nam',// Đinh
    'Đông Nam', // Mậu
    'Đông Bắc', // Kỷ
    'Tây Bắc',  // Canh
    'Tây Nam',  // Tân
    'Chính Nam',// Nhâm
    'Đông Nam', // Quý
  ];
  const taiThanMap = [
    'Đông Nam', // Giáp
    'Đông Nam', // Ất
    'Chính Đông',// Bính
    'Chính Đông',// Đinh
    'Chính Bắc', // Mậu
    'Chính Nam', // Kỷ
    'Tây Nam',  // Canh
    'Tây Nam',  // Tân
    'Tây Bắc',  // Nhâm
    'Tây Bắc',  // Quý
  ];
  const hacThanMap = [
    'Đông Nam',
    'Chính Đông',
    'Chính Bắc',
    'Tây Bắc',
    'Chính Tây',
    'Tây Nam',
    'Đông Bắc',
    'Chính Nam',
    'Đông Bắc',
    'Tây Nam',
  ];

  const holiday = getHolidayLabel(dd, mm, lunar.day, lunar.month);

  return {
    solar: { day: dd, month: mm, year: yy, dayOfWeek, iso },
    lunar,
    canChiYear,
    canChiMonth,
    canChiDay,
    canChiHourTy,
    zodiacAnimal,
    tietKhi,
    trucName: truc.name,
    trucQuality: truc.quality,
    trucDesc: truc.desc,
    starName: star.name,
    dayStatus: star.status,
    auspiciousHours,
    allHours,
    goodFor: truc.good,
    avoidFor: truc.avoid,
    directions: {
      hyThan: hyThanMap[dayCanIdx],
      taiThan: taiThanMap[dayCanIdx],
      hacThan: hacThanMap[dayCanIdx],
    },
    holiday,
  };
}

// ============================================================================
// GROUP & TRAVEL EXPENSE LEDGER ENGINE (SỔ THU CHI NHÓM & CẤN TRỪ NỢ)
// ============================================================================

export type GroupExpenseCategory =
  | 'travel'
  | 'hotel'
  | 'food'
  | 'transport'
  | 'ticket'
  | 'shopping'
  | 'other';

export interface GroupMember {
  id: string;
  name: string;
  fundContribution: number; // Đóng quỹ ban đầu (nếu có)
}

export interface GroupExpenseItem {
  id: string;
  title: string;
  amount: number;
  category: GroupExpenseCategory;
  paidById: string; // Member ID hoặc 'FUND' nếu trích từ quỹ chung
  splitMode: 'equal' | 'exact' | 'shares';
  participantIds: string[];
  exactAmounts: Record<string, number>;
  shares: Record<string, number>;
  note: string;
  createdAt: string;
}

export interface GroupSettledPayment {
  id: string;
  fromId: string;
  toId: string;
  amount: number;
  settledAt: string;
}

export interface MemberFinancialSummary {
  memberId: string;
  name: string;
  fundContribution: number; // Tiền đã đóng vào quỹ chung
  paidForBills: number;     // Tiền tự bỏ túi trả trực tiếp hóa đơn
  totalPaidOut: number;     // Tổng tiền đã rút ví (fundContribution + paidForBills)
  consumedShare: number;    // Tổng thiệt hại thực tế (phần chi phí thực tế phải chịu)
  settledSent: number;      // Tiền đã chuyển trả nợ cho người khác
  settledReceived: number;  // Tiền đã nhận lại từ người nợ
  netBeforeSettle: number;  // Chênh lệch gốc (totalPaidOut - consumedShare)
  netBalance: number;       // Số dư ròng hiện tại (>0: cần thu về, <0: còn đang nợ)
}

export interface GroupDebtTransfer {
  key: string;
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  amount: number;
}

export interface GroupExpenseReport {
  totalSpent: number;
  totalFundContribution: number;
  totalPaidFromFund: number;
  fundRemaining: number;
  averageConsumed: number;
  categoryTotals: Record<GroupExpenseCategory, number>;
  memberSummaries: MemberFinancialSummary[];
  transfers: GroupDebtTransfer[];
}

export function computeGroupExpenseReport(
  members: GroupMember[],
  expenses: GroupExpenseItem[],
  settledPayments: GroupSettledPayment[] = [],
  roundTo1000 = false
): GroupExpenseReport {
  const categoryTotals: Record<GroupExpenseCategory, number> = {
    travel: 0,
    hotel: 0,
    food: 0,
    transport: 0,
    ticket: 0,
    shopping: 0,
    other: 0,
  };

  const validMembers = members.filter((m) => m && m.id);
  const memberIds = new Set(validMembers.map((m) => m.id));

  const depositMap: Record<string, number> = {};
  const directPaidMap: Record<string, number> = {};
  const consumedMap: Record<string, number> = {};
  const settledSentMap: Record<string, number> = {};
  const settledReceivedMap: Record<string, number> = {};

  for (const m of validMembers) {
    depositMap[m.id] = Math.max(0, Number(m.fundContribution) || 0);
    directPaidMap[m.id] = 0;
    consumedMap[m.id] = 0;
    settledSentMap[m.id] = 0;
    settledReceivedMap[m.id] = 0;
  }

  let totalSpent = 0;
  let totalPaidFromFund = 0;

  for (const exp of expenses) {
    const amt = Math.max(0, Number(exp.amount) || 0);
    if (amt <= 0) continue;

    const participants = (exp.participantIds || []).filter((id) => memberIds.has(id));
    const activeParticipants = participants.length > 0 ? participants : validMembers.map((m) => m.id);
    if (activeParticipants.length === 0) continue;

    totalSpent += amt;
    const cat = exp.category && categoryTotals[exp.category] !== undefined ? exp.category : 'other';
    categoryTotals[cat] += amt;

    if (exp.paidById === 'FUND' || exp.paidById === '__fund__') {
      totalPaidFromFund += amt;
    } else if (memberIds.has(exp.paidById)) {
      directPaidMap[exp.paidById] += amt;
    } else if (validMembers[0]) {
      directPaidMap[validMembers[0].id] += amt;
    }

    // Split consumption ("Đã thiệt hại bao nhiêu") across activeParticipants
    if (exp.splitMode === 'exact' && exp.exactAmounts) {
      let sumExact = 0;
      for (const pid of activeParticipants) {
        sumExact += Math.max(0, Number(exp.exactAmounts[pid]) || 0);
      }
      if (sumExact > 0) {
        for (const pid of activeParticipants) {
          const v = Math.max(0, Number(exp.exactAmounts[pid]) || 0);
          consumedMap[pid] += (amt * v) / sumExact;
        }
      } else {
        const share = amt / activeParticipants.length;
        for (const pid of activeParticipants) {
          consumedMap[pid] += share;
        }
      }
    } else if (exp.splitMode === 'shares' && exp.shares) {
      let totalShares = 0;
      for (const pid of activeParticipants) {
        const sh = Number(exp.shares[pid]);
        totalShares += sh > 0 ? sh : 1;
      }
      for (const pid of activeParticipants) {
        const sh = Number(exp.shares[pid]);
        const weight = sh > 0 ? sh : 1;
        consumedMap[pid] += (amt * weight) / (totalShares || 1);
      }
    } else {
      const share = amt / activeParticipants.length;
      for (const pid of activeParticipants) {
        consumedMap[pid] += share;
      }
    }
  }

  for (const sp of settledPayments) {
    const sAmt = Math.max(0, Number(sp.amount) || 0);
    if (sAmt <= 0) continue;
    if (memberIds.has(sp.fromId) && memberIds.has(sp.toId)) {
      settledSentMap[sp.fromId] += sAmt;
      settledReceivedMap[sp.toId] += sAmt;
    }
  }

  const totalFundContribution = Object.values(depositMap).reduce((a, b) => a + b, 0);
  const fundRemaining = totalFundContribution - totalPaidFromFund;

  const fundAdjustmentPerMember: Record<string, number> = {};
  for (const m of validMembers) {
    fundAdjustmentPerMember[m.id] = 0;
  }
  if (totalFundContribution !== totalPaidFromFund && validMembers.length > 0) {
    if (totalFundContribution > 0) {
      for (const m of validMembers) {
        const ratio = depositMap[m.id] / totalFundContribution;
        fundAdjustmentPerMember[m.id] = -fundRemaining * ratio;
      }
    } else if (totalPaidFromFund > 0) {
      fundAdjustmentPerMember[validMembers[0].id] = totalPaidFromFund;
    }
  }

  const memberSummaries: MemberFinancialSummary[] = validMembers.map((m) => {
    const fundContribution = depositMap[m.id] || 0;
    const paidForBills = directPaidMap[m.id] || 0;
    const totalPaidOut = fundContribution + paidForBills;
    const consumedShare = Math.round(consumedMap[m.id] || 0);
    const settledSent = settledSentMap[m.id] || 0;
    const settledReceived = settledReceivedMap[m.id] || 0;

    const effectivePaidTowardExpenses = totalPaidOut + (fundAdjustmentPerMember[m.id] || 0);
    const netBeforeSettle = Math.round(effectivePaidTowardExpenses - consumedShare);
    const netBalance = Math.round(netBeforeSettle + settledSent - settledReceived);

    return {
      memberId: m.id,
      name: m.name,
      fundContribution,
      paidForBills,
      totalPaidOut,
      consumedShare,
      settledSent,
      settledReceived,
      netBeforeSettle,
      netBalance,
    };
  });

  // Compute minimum-transfer debt settlement ("Ai nợ ai bao nhiêu")
  const debtors = memberSummaries
    .filter((m) => m.netBalance < -1)
    .map((m) => ({ id: m.memberId, name: m.name, debt: -m.netBalance }))
    .sort((a, b) => b.debt - a.debt);

  const creditors = memberSummaries
    .filter((m) => m.netBalance > 1)
    .map((m) => ({ id: m.memberId, name: m.name, credit: m.netBalance }))
    .sort((a, b) => b.credit - a.credit);

  const transfers: GroupDebtTransfer[] = [];
  let dIdx = 0;
  let cIdx = 0;

  while (dIdx < debtors.length && cIdx < creditors.length) {
    const debtor = debtors[dIdx];
    const creditor = creditors[cIdx];
    const rawTransfer = Math.min(debtor.debt, creditor.credit);

    if (rawTransfer > 1) {
      const finalAmt = roundTo1000
        ? Math.round(rawTransfer / 1000) * 1000 || Math.round(rawTransfer)
        : Math.round(rawTransfer);
      if (finalAmt > 0) {
        transfers.push({
          key: `${debtor.id}->${creditor.id}`,
          fromId: debtor.id,
          fromName: debtor.name,
          toId: creditor.id,
          toName: creditor.name,
          amount: finalAmt,
        });
      }
    }

    debtor.debt -= rawTransfer;
    creditor.credit -= rawTransfer;
    if (debtor.debt <= 1) dIdx++;
    if (creditor.credit <= 1) cIdx++;
  }

  return {
    totalSpent,
    totalFundContribution,
    totalPaidFromFund,
    fundRemaining,
    averageConsumed: validMembers.length > 0 ? Math.round(totalSpent / validMembers.length) : 0,
    categoryTotals,
    memberSummaries,
    transfers,
  };
}

// ============================================================================
// SMART MEDIA DOWNLOADER & AUDIO STUDIO PURE HELPERS
// ============================================================================

export type SmartMediaInputKind =
  | 'empty'
  | 'youtube-watch'
  | 'youtube-shorts'
  | 'youtube-music'
  | 'tiktok-video'
  | 'search-keyword';

export interface SmartMediaInputAnalysis {
  kind: SmartMediaInputKind;
  isUrl: boolean;
  platform: 'youtube' | 'tiktok' | 'search';
  cleanUrl: string;
  mediaId: string;
  timestampSec: number;
  badgeLabelVi: string;
  badgeLabelEn: string;
}

export function parseUrlTimestampSec(rawUrl: string): number {
  if (!rawUrl) return 0;
  const m = rawUrl.match(/[?&](?:t|start)=([0-9hmsHMS]+)/);
  if (!m) return 0;
  const token = m[1].toLowerCase();
  if (/^\d+$/.test(token)) {
    return Math.min(36000, Math.max(0, parseInt(token, 10)));
  }
  let total = 0;
  const h = token.match(/(\d+)h/);
  const min = token.match(/(\d+)m/);
  const s = token.match(/(\d+)s/);
  if (h) total += parseInt(h[1], 10) * 3600;
  if (min) total += parseInt(min[1], 10) * 60;
  if (s) total += parseInt(s[1], 10);
  return Math.min(36000, Math.max(0, total));
}

export function analyzeSmartMediaInput(rawInput: string): SmartMediaInputAnalysis {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) {
    return {
      kind: 'empty',
      isUrl: false,
      platform: 'youtube',
      cleanUrl: '',
      mediaId: '',
      timestampSec: 0,
      badgeLabelVi: 'Chưa có dữ liệu',
      badgeLabelEn: 'Empty Input',
    };
  }

  // Extract last valid http(s) URL if user pasted over an existing link
  const segments = trimmed
    .split(/(?=https?:\/\/)/i)
    .map((s) => s.trim())
    .filter((s) => /^https?:\/\//i.test(s));
  let candidateUrl = trimmed;
  if (segments.length > 0) {
    const lastSeg = segments[segments.length - 1];
    const m = lastSeg.match(/https?:\/\/[^\s"'<>]+/i);
    if (m) candidateUrl = m[0].replace(/[),.!;]+$/, '');
  } else {
    const m = trimmed.match(/https?:\/\/[^\s"'<>]+/i);
    if (m) candidateUrl = m[0].replace(/[),.!;]+$/, '');
  }

  if (/(?:tiktok\.com|vt\.tiktok\.com|vm\.tiktok\.com)/i.test(candidateUrl)) {
    const m =
      candidateUrl.match(/\/(?:video|photo|v)\/(\d+)/) ||
      candidateUrl.match(/[?&]item_id=(\d+)/) ||
      candidateUrl.match(/(\d{15,22})/) ||
      candidateUrl.match(/(?:vt|vm)\.tiktok\.com\/([A-Za-z0-9_-]+)/) ||
      candidateUrl.match(/tiktok\.com\/t\/([A-Za-z0-9_-]+)/);
    return {
      kind: 'tiktok-video',
      isUrl: true,
      platform: 'tiktok',
      cleanUrl: candidateUrl,
      mediaId: m ? m[1] : 'tiktok',
      timestampSec: 0,
      badgeLabelVi: 'TikTok HD · Tự động tách No-Logo & MP3',
      badgeLabelEn: 'TikTok HD · Auto No-Watermark & MP3',
    };
  }

  const ytMatch =
    candidateUrl.match(/(?:[?&]v=|youtu\.be\/|shorts\/|embed\/|live\/|\/v\/)([a-zA-Z0-9_-]{11})/) ||
    (/^[a-zA-Z0-9_-]{11}$/.test(candidateUrl) ? [candidateUrl, candidateUrl] : null);

  if (ytMatch && (/(?:youtube\.com|youtu\.be)/i.test(candidateUrl) || /^[a-zA-Z0-9_-]{11}$/.test(candidateUrl))) {
    const id = ytMatch[1];
    const ts = parseUrlTimestampSec(candidateUrl);
    const isShorts = /\/shorts\//i.test(candidateUrl);
    const isMusic = /music\.youtube\.com/i.test(candidateUrl);
    const kind: SmartMediaInputKind = isShorts
      ? 'youtube-shorts'
      : isMusic
      ? 'youtube-music'
      : 'youtube-watch';
    return {
      kind,
      isUrl: true,
      platform: 'youtube',
      cleanUrl: /^[a-zA-Z0-9_-]{11}$/.test(candidateUrl)
        ? `https://www.youtube.com/watch?v=${id}`
        : candidateUrl,
      mediaId: id,
      timestampSec: ts,
      badgeLabelVi: isShorts
        ? 'YouTube Shorts · Trích xuất MP3 / MP4'
        : isMusic
        ? 'YouTube Music · Chuẩn Studio 320kbps'
        : `YouTube Studio · ID: ${id}`,
      badgeLabelEn: isShorts
        ? 'YouTube Shorts · MP3 / MP4 Ready'
        : isMusic
        ? 'YouTube Music · 320kbps Studio'
        : `YouTube Studio · ID: ${id}`,
    };
  }

  return {
    kind: 'search-keyword',
    isUrl: false,
    platform: 'search',
    cleanUrl: trimmed,
    mediaId: '',
    timestampSec: 0,
    badgeLabelVi: 'Từ khóa bài hát · Nhấn để tìm nhạc ngay',
    badgeLabelEn: 'Song Keyword · Click to search tracks',
  };
}

export function parseFlexibleTimecode(input: string | number): number {
  if (typeof input === 'number') {
    return Number.isFinite(input) ? Math.max(0, Math.round(input)) : 0;
  }
  const s = (input || '').trim().toLowerCase();
  if (!s) return 0;
  if (/^\d+(?:\.\d+)?$/.test(s)) {
    return Math.max(0, Math.round(Number(s)));
  }
  if (s.includes(':')) {
    const parts = s.split(':').map((p) => parseInt(p.trim(), 10) || 0);
    if (parts.length === 3) {
      return Math.max(0, parts[0] * 3600 + parts[1] * 60 + parts[2]);
    }
    if (parts.length === 2) {
      return Math.max(0, parts[0] * 60 + parts[1]);
    }
  }
  let total = 0;
  const hm = s.match(/(\d+)\s*(?:h|g|giờ|gio)/);
  const mm = s.match(/(\d+)\s*(?:m|p|phút|phut)/);
  const sm = s.match(/(\d+)\s*(?:s|giây|giay)/);
  if (hm) total += parseInt(hm[1], 10) * 3600;
  if (mm) total += parseInt(mm[1], 10) * 60;
  if (sm) total += parseInt(sm[1], 10);
  return Math.max(0, total);
}

export function formatTimecodeMMSS(sec: number): string {
  const clean = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(clean / 3600);
  const m = Math.floor((clean % 3600) / 60);
  const s = clean % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export interface SmartTrackMetadata {
  cleanTitle: string;
  cleanArtist: string;
  versionTag: string;
  genreHint: string;
}

export function parseSmartTrackMetadata(rawTitle: string, rawAuthor: string): SmartTrackMetadata {
  const cleanedRaw = (rawTitle || 'OmniTool Audio')
    .replace(/\[(?:official|mv|video|audio|hd|4k|lyrics?|karaoke|full)[^\]]*\]/gi, '')
    .replace(/\((?:official|mv|video|audio|hd|4k|lyrics?|karaoke)[^)]*\)/gi, '')
    .replace(/#[a-zA-Z0-9_]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  let versionTag = 'Original Studio';
  if (/\b(?:nonstop|liên khúc|lien khuc|vietmix)\b/i.test(cleanedRaw)) {
    versionTag = 'Nonstop / DJ Set';
  } else if (/\b(?:slowed|reverb)\b/i.test(cleanedRaw)) {
    versionTag = 'Slowed + Reverb';
  } else if (/\b(?:nightcore|speed\s*up|sped\s*up)\b/i.test(cleanedRaw)) {
    versionTag = 'Speed Up / Nightcore';
  } else if (/\b(?:lofi|lo-fi|chill|acoustic)\b/i.test(cleanedRaw)) {
    versionTag = 'Lofi / Acoustic';
  } else if (/\b(?:remix|vinahouse|house|edm)\b/i.test(cleanedRaw)) {
    versionTag = 'Club Remix';
  }

  let genreHint = 'Pop / Studio';
  if (versionTag === 'Club Remix' || versionTag === 'Nonstop / DJ Set') {
    genreHint = 'EDM / VinaHouse · 128–140 BPM';
  } else if (versionTag === 'Lofi / Acoustic' || versionTag === 'Slowed + Reverb') {
    genreHint = 'Chill / Ambient · 75–95 BPM';
  } else if (versionTag === 'Speed Up / Nightcore') {
    genreHint = 'Upbeat / Nightcore · 145+ BPM';
  }

  // Split pipe or dash if author is generic
  const segments = cleanedRaw
    .split(/\s*\|\s*|\s+-\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const cleanTitle = (segments[0] || cleanedRaw || 'OmniTool Track').slice(0, 90);
  const genericAuthor = /^(?:youtube|tiktok|unknown|user)/i.test(rawAuthor || '');
  const cleanArtist = (
    !genericAuthor && rawAuthor
      ? rawAuthor
      : segments.length > 1
      ? segments[1]
      : rawAuthor || 'OmniTool Studio'
  ).slice(0, 60);

  return {
    cleanTitle,
    cleanArtist,
    versionTag,
    genreHint,
  };
}

export function estimateMediaFileSize(
  durationSec: number,
  transcodeMode: string,
  type: 'audio' | 'video' | 'image'
): { bytes: number; sizeLabel: string; specLabel: string } {
  if (type === 'image') {
    const bytes = 185 * 1024;
    return {
      bytes,
      sizeLabel: '~185 KB',
      specLabel: '1280×720 HD · Progressive JPEG',
    };
  }
  const dur = Math.max(5, durationSec || 180);
  let bytesPerSec = 40000;
  let specLabel = '320 kbps CBR · 48kHz Stereo · ID3v2.3';

  if (transcodeMode === 'mp3-320') {
    bytesPerSec = 40000; // 320 kbps = 40 KB/s
    specLabel = '320 kbps CBR · 48kHz Stereo · ID3v2.3';
  } else if (transcodeMode === 'mp3-128') {
    bytesPerSec = 16000; // 128 kbps = 16 KB/s
    specLabel = '128 kbps CBR · 44.1kHz Stereo · ID3v2.3';
  } else if (transcodeMode === 'm4a') {
    bytesPerSec = 24000; // 192 kbps = 24 KB/s
    specLabel = '192 kbps AAC-LC · Apple / Android Native';
  } else if (type === 'video') {
    bytesPerSec = 115000; // ~920 kbps H.264 + AAC
    specLabel = 'H.264 MP4 + AAC Stereo · 60fps / HD';
  }

  const bytes = Math.round(dur * bytesPerSec + 4096);
  const sizeLabel =
    bytes >= 1024 * 1024
      ? `~${(bytes / (1024 * 1024)).toFixed(1)} MB`
      : `~${Math.round(bytes / 1024)} KB`;

  return { bytes, sizeLabel, specLabel };
}

export type FilenameTemplateMode = 'title' | 'artist-title' | 'title-quality';

export function buildCustomMediaFilename(
  template: FilenameTemplateMode,
  meta: { title: string; artist: string; badge?: string; dspLabel?: string },
  ext: string
): string {
  const cleanExt = (ext || 'mp3').replace(/^\.+/, '').toLowerCase() || 'mp3';
  const sanitizePart = (s: string, maxLen = 48) =>
    removeVN(s || '')
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, maxLen);

  const t = sanitizePart(meta.title || 'omnitool-media', 52) || 'omnitool-media';
  const a = sanitizePart(meta.artist || 'artist', 32);
  const q = sanitizePart(meta.badge || cleanExt.toUpperCase(), 16);
  const dsp = meta.dspLabel ? sanitizePart(meta.dspLabel, 16) : '';

  let base = t;
  if (template === 'artist-title' && a) {
    base = `${a}_${t}`;
  } else if (template === 'title-quality' && q) {
    base = `${t}_${q}`;
  }
  if (dsp) {
    base = `${base}_${dsp}`;
  }
  return `${base}.${cleanExt}`;
}

export function computeCrc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= (payload.charCodeAt(i) & 0xff) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function sanitizeTransferNote(note: string, maxLen = 40): string {
  return (
    removeVN(note || '')
      .toUpperCase()
      .replace(/[^A-Z0-9 ]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, maxLen) || 'OMNITOOL UNG HO'
  );
}

export function buildVietQrEmvPayload(params: {
  bankBin: string;
  accountNo: string;
  amount?: number;
  note?: string;
}): string {
  const tlv = (id: string, val: string) =>
    `${id}${String(val.length).padStart(2, '0')}${val}`;

  const bin = (params.bankBin || '970422').replace(/\D/g, '') || '970422';
  const acc = (params.accountNo || '0888999666').replace(/[^a-zA-Z0-9]/g, '') || '0888999666';
  const amount = Math.max(0, Math.round(Number(params.amount) || 0));
  const cleanNote = sanitizeTransferNote(params.note || 'OMNITOOL UNG HO', 36);

  const beneficiaryOrg = tlv('00', bin) + tlv('01', acc);
  const consumerAccountInfo =
    tlv('00', 'A000000727') + tlv('01', beneficiaryOrg) + tlv('02', 'QRIBFTTA');

  let body =
    tlv('00', '01') +
    tlv('01', amount > 0 ? '12' : '11') +
    tlv('38', consumerAccountInfo) +
    tlv('53', '704');

  if (amount > 0) {
    body += tlv('54', String(amount));
  }

  body += tlv('58', 'VN');

  if (cleanNote) {
    body += tlv('62', tlv('08', cleanNote));
  }

  const withCrcTag = `${body}6304`;
  return `${withCrcTag}${computeCrc16Ccitt(withCrcTag)}`;
}

export function buildVietQrImageUrl(params: {
  bankCode: string;
  accountNo: string;
  accountName: string;
  amount?: number;
  note?: string;
}): string {
  const bank = encodeURIComponent((params.bankCode || 'MB').trim());
  const acc = encodeURIComponent((params.accountNo || '0888999666').trim());
  const amt = Math.max(0, Math.round(Number(params.amount) || 0));
  const cleanNote = sanitizeTransferNote(params.note || 'OMNITOOL UNG HO', 36);
  const cleanName = removeVN(params.accountName || 'NGUYEN NHAT DUY')
    .toUpperCase()
    .trim();

  const qs = new URLSearchParams();
  if (amt > 0) qs.set('amount', String(amt));
  if (cleanNote) qs.set('addInfo', cleanNote);
  if (cleanName) qs.set('accountName', cleanName);

  return `https://img.vietqr.io/image/${bank}-${acc}-compact2.png?${qs.toString()}`;
}

