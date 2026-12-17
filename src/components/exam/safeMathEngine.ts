export type AngleMode = 'DEG' | 'RAD';

export interface SafeMathEvalOptions {
  angleMode?: AngleMode;
  ans?: number;
  x?: number;
}

type Token =
  | { type: 'num'; value: number }
  | { type: 'ident'; value: string }
  | { type: 'op'; value: string }
  | { type: 'lparen' }
  | { type: 'rparen' }
  | { type: 'comma' };

const FUNC_NAMES = new Set([
  'sin', 'cos', 'tan', 'asin', 'acos', 'atan',
  'sqrt', 'cbrt', 'abs', 'ln', 'log', 'exp',
  'fact', 'ncr', 'npr', 'pow', 'min', 'max',
]);

function normalizeExpr(raw: string): string {
  return String(raw || '')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/π/g, 'pi')
    .replace(/√\s*\(/g, 'sqrt(')
    .replace(/√([0-9.]+)/g, 'sqrt($1)')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/\s+/g, '');
}

function tokenize(expr: string): Token[] {
  const s = normalizeExpr(expr);
  const raw: Token[] = [];
  let i = 0;

  while (i < s.length) {
    const ch = s[i];
    if ((ch >= '0' && ch <= '9') || ch === '.') {
      let numStr = '';
      let dotCount = 0;
      while (i < s.length && ((s[i] >= '0' && s[i] <= '9') || s[i] === '.')) {
        if (s[i] === '.') dotCount += 1;
        if (dotCount > 1) throw new Error('Số thập phân không hợp lệ');
        numStr += s[i];
        i += 1;
      }
      if (i < s.length && (s[i] === 'E' || s[i] === 'e') && i + 1 < s.length && /[0-9+-]/.test(s[i + 1])) {
        numStr += s[i++];
        if (s[i] === '+' || s[i] === '-') numStr += s[i++];
        while (i < s.length && s[i] >= '0' && s[i] <= '9') numStr += s[i++];
      }
      const n = Number(numStr);
      if (!Number.isFinite(n)) throw new Error('Số không hợp lệ');
      raw.push({ type: 'num', value: n });
      continue;
    }

    if ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z')) {
      let ident = '';
      while (i < s.length && /[a-zA-Z0-9_]/.test(s[i])) {
        ident += s[i];
        i += 1;
      }
      raw.push({ type: 'ident', value: ident.toLowerCase() });
      continue;
    }

    if (ch === '(') { raw.push({ type: 'lparen' }); i += 1; continue; }
    if (ch === ')') { raw.push({ type: 'rparen' }); i += 1; continue; }
    if (ch === ',') { raw.push({ type: 'comma' }); i += 1; continue; }
    if ('+-*/^%!'.includes(ch)) { raw.push({ type: 'op', value: ch }); i += 1; continue; }
    throw new Error(`Ký tự không hỗ trợ: ${ch}`);
  }

  // Insert implicit multiplication: 2pi, 3(4+1), (2)(3), 2sin(30), 2x
  const out: Token[] = [];
  for (let idx = 0; idx < raw.length; idx++) {
    const prev = out[out.length - 1];
    const curr = raw[idx];
    if (prev) {
      const prevEndsVal =
        prev.type === 'num' ||
        prev.type === 'rparen' ||
        (prev.type === 'op' && (prev.value === '!' || prev.value === '%')) ||
        (prev.type === 'ident' && !FUNC_NAMES.has(prev.value));
      const currStartsVal = curr.type === 'lparen' || curr.type === 'ident' || curr.type === 'num';
      if (prevEndsVal && currStartsVal) {
        out.push({ type: 'op', value: '*' });
      }
    }
    out.push(curr);
  }
  return out;
}

function factorial(n: number): number {
  if (!Number.isFinite(n) || n < 0 || Math.abs(n - Math.round(n)) > 1e-9 || n > 170) {
    throw new Error('Giai thừa yêu cầu số nguyên từ 0 đến 170');
  }
  const k = Math.round(n);
  let acc = 1;
  for (let i = 2; i <= k; i++) acc *= i;
  return acc;
}

function nPr(n: number, r: number): number {
  const ni = Math.round(n);
  const ri = Math.round(r);
  if (ni < 0 || ri < 0 || ri > ni || ni > 170) throw new Error('nPr không hợp lệ');
  let acc = 1;
  for (let i = 0; i < ri; i++) acc *= ni - i;
  return acc;
}

function nCr(n: number, r: number): number {
  const ni = Math.round(n);
  const ri = Math.round(r);
  if (ni < 0 || ri < 0 || ri > ni || ni > 170) throw new Error('nCr không hợp lệ');
  const k = Math.min(ri, ni - ri);
  let acc = 1;
  for (let i = 1; i <= k; i++) acc = (acc * (ni - k + i)) / i;
  return Math.round(acc);
}

export function evaluateSafeMathExpression(rawExpr: string, opts: SafeMathEvalOptions = {}): number {
  const tokens = tokenize(rawExpr);
  if (tokens.length === 0) return 0;
  const angleMode = opts.angleMode || 'DEG';
  const toRad = (v: number) => (angleMode === 'DEG' ? (v * Math.PI) / 180 : v);
  const fromRad = (v: number) => (angleMode === 'DEG' ? (v * 180) / Math.PI : v);
  let pos = 0;

  const peek = (): Token | undefined => tokens[pos];
  const consume = (): Token => tokens[pos++];

  function parseAddSub(): number {
    let left = parseMulDiv();
    while (peek()?.type === 'op' && ((peek() as { value: string }).value === '+' || (peek() as { value: string }).value === '-')) {
      const op = (consume() as { value: string }).value;
      const right = parseMulDiv();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseMulDiv(): number {
    let left = parseUnary();
    while (peek()?.type === 'op' && ((peek() as { value: string }).value === '*' || (peek() as { value: string }).value === '/')) {
      const op = (consume() as { value: string }).value;
      const right = parseUnary();
      if (op === '/' && right === 0) throw new Error('Lỗi chia cho 0');
      left = op === '*' ? left * right : left / right;
    }
    return left;
  }

  function parseUnary(): number {
    if (peek()?.type === 'op' && (peek() as { value: string }).value === '-') {
      consume();
      return -parseUnary();
    }
    if (peek()?.type === 'op' && (peek() as { value: string }).value === '+') {
      consume();
      return parseUnary();
    }
    return parsePower();
  }

  function parsePower(): number {
    const base = parsePostfix();
    if (peek()?.type === 'op' && (peek() as { value: string }).value === '^') {
      consume();
      const exp = parseUnary();
      return Math.pow(base, exp);
    }
    return base;
  }

  function parsePostfix(): number {
    let val = parsePrimary();
    while (peek()?.type === 'op' && ((peek() as { value: string }).value === '!' || (peek() as { value: string }).value === '%')) {
      const op = (consume() as { value: string }).value;
      val = op === '!' ? factorial(val) : val / 100;
    }
    return val;
  }

  function applyFunc(name: string, args: number[]): number {
    const a = args[0];
    const b = args[1];
    switch (name) {
      case 'sin': return Math.sin(toRad(a));
      case 'cos': return Math.cos(toRad(a));
      case 'tan': return Math.tan(toRad(a));
      case 'asin': return fromRad(Math.asin(a));
      case 'acos': return fromRad(Math.acos(a));
      case 'atan': return fromRad(Math.atan(a));
      case 'sqrt': if (a < 0) throw new Error('Căn bậc hai số âm'); return Math.sqrt(a);
      case 'cbrt': return Math.cbrt(a);
      case 'abs': return Math.abs(a);
      case 'ln': if (a <= 0) throw new Error('ln yêu cầu số dương'); return Math.log(a);
      case 'log': if (a <= 0) throw new Error('log yêu cầu số dương'); return Math.log10(a);
      case 'exp': return Math.exp(a);
      case 'fact': return factorial(a);
      case 'ncr': return nCr(a, b ?? 0);
      case 'npr': return nPr(a, b ?? 0);
      case 'pow': return Math.pow(a, b ?? 1);
      case 'min': return Math.min(...args);
      case 'max': return Math.max(...args);
      default: throw new Error(`Hàm không hỗ trợ: ${name}`);
    }
  }

  function parsePrimary(): number {
    const tk = peek();
    if (!tk) throw new Error('Biểu thức chưa hoàn chỉnh');
    if (tk.type === 'num') { consume(); return tk.value; }
    if (tk.type === 'lparen') {
      consume();
      const val = parseAddSub();
      if (peek()?.type !== 'rparen') throw new Error('Thiếu dấu ngoặc đóng )');
      consume();
      return val;
    }
    if (tk.type === 'ident') {
      consume();
      const id = tk.value;
      if (id === 'pi') return Math.PI;
      if (id === 'e') return Math.E;
      if (id === 'ans') return opts.ans ?? 0;
      if (id === 'x') return opts.x ?? 0;
      if (FUNC_NAMES.has(id)) {
        if (peek()?.type === 'lparen') {
          consume();
          const args: number[] = [];
          if (peek()?.type !== 'rparen') {
            args.push(parseAddSub());
            while (peek()?.type === 'comma') {
              consume();
              args.push(parseAddSub());
            }
          }
          if (peek()?.type !== 'rparen') throw new Error(`Thiếu dấu ) cho hàm ${id}`);
          consume();
          return applyFunc(id, args);
        }
        return applyFunc(id, [parseUnary()]);
      }
      throw new Error(`Biến hoặc hàm không hợp lệ: ${id}`);
    }
    throw new Error('Cú pháp biểu thức không hợp lệ');
  }

  const result = parseAddSub();
  if (pos < tokens.length) throw new Error('Biểu thức thừa ký tự');
  if (!Number.isFinite(result)) throw new Error('Kết quả vượt giới hạn tính toán');
  return Math.abs(result) < 1e-12 ? 0 : Number(result.toPrecision(12));
}

export function formatCalculatorNumber(n: number): string {
  if (!Number.isFinite(n)) return 'Math ERROR';
  if (Math.abs(n) < 1e-12) return '0';
  if (Math.abs(n) >= 1e10 || (Math.abs(n) > 0 && Math.abs(n) < 1e-6)) {
    return n.toExponential(6).replace(/\.?0+e/, 'e');
  }
  return String(Number(n.toFixed(10)));
}

export function toSimpleFraction(val: number, maxDen = 1000): string | null {
  if (!Number.isFinite(val) || Math.abs(val) > 1e6) return null;
  if (Math.abs(val - Math.round(val)) < 1e-9) return String(Math.round(val));
  const sign = val < 0 ? -1 : 1;
  const x = Math.abs(val);
  let bestNum = 1, bestDen = 1, bestErr = Math.abs(x - 1);
  for (let d = 2; d <= maxDen; d++) {
    const n = Math.round(x * d);
    const err = Math.abs(x - n / d);
    if (err < bestErr) {
      bestErr = err;
      bestNum = n;
      bestDen = d;
      if (err < 1e-8) break;
    }
  }
  if (bestErr > 1e-6) return null;
  return `${sign < 0 ? '-' : ''}${bestNum}/${bestDen}`;
}

export function solveQuadratic(a: number, b: number, c: number): string[] {
  if (Math.abs(a) < 1e-12) {
    if (Math.abs(b) < 1e-12) return [Math.abs(c) < 1e-12 ? 'Vô số nghiệm' : 'Vô nghiệm'];
    return [`x = ${formatCalculatorNumber(-c / b)}`];
  }
  const delta = b * b - 4 * a * c;
  if (delta > 1e-12) {
    const s = Math.sqrt(delta);
    return [
      `x₁ = ${formatCalculatorNumber((-b + s) / (2 * a))}`,
      `x₂ = ${formatCalculatorNumber((-b - s) / (2 * a))}`,
    ];
  }
  if (Math.abs(delta) <= 1e-12) return [`Nghiệm kép x₁ = x₂ = ${formatCalculatorNumber(-b / (2 * a))}`];
  const re = formatCalculatorNumber(-b / (2 * a));
  const im = formatCalculatorNumber(Math.sqrt(-delta) / (2 * a));
  return [`x₁ = ${re} + ${im}i`, `x₂ = ${re} - ${im}i`];
}

export function solveCubic(a: number, b: number, c: number, d: number): string[] {
  if (Math.abs(a) < 1e-12) return solveQuadratic(b, c, d);
  const p = (3 * a * c - b * b) / (3 * a * a);
  const q = (2 * b * b * b - 9 * a * b * c + 27 * a * a * d) / (27 * a * a * a);
  const shift = -b / (3 * a);
  const disc = (q * q) / 4 + (p * p * p) / 27;

  if (disc > 1e-12) {
    const s = Math.sqrt(disc);
    const root = Math.cbrt(-q / 2 + s) + Math.cbrt(-q / 2 - s) + shift;
    return [`x₁ = ${formatCalculatorNumber(root)} (1 nghiệm thực)`];
  }
  if (Math.abs(disc) <= 1e-12) {
    const u = Math.cbrt(-q / 2);
    const r1 = 2 * u + shift;
    const r2 = -u + shift;
    return [`x₁ = ${formatCalculatorNumber(r1)}`, `x₂ = x₃ = ${formatCalculatorNumber(r2)}`];
  }
  const r = Math.sqrt(-(p * p * p) / 27);
  const phi = Math.acos(Math.max(-1, Math.min(1, -q / (2 * r))));
  const m = 2 * Math.cbrt(r);
  return [0, 1, 2].map((k) => {
    const val = m * Math.cos((phi + 2 * Math.PI * k) / 3) + shift;
    return `x${k + 1} = ${formatCalculatorNumber(val)}`;
  });
}

export function buildFunctionTable(
  expr: string,
  start: number,
  end: number,
  step: number,
  angleMode: AngleMode = 'DEG',
): Array<{ x: number; fx: string }> {
  const safeStep = step > 0 ? step : 1;
  const rows: Array<{ x: number; fx: string }> = [];
  for (let i = 0; i < 31; i++) {
    const xVal = Number((start + i * safeStep).toPrecision(10));
    if (xVal > end + 1e-9) break;
    try {
      const y = evaluateSafeMathExpression(expr, { angleMode, x: xVal });
      rows.push({ x: xVal, fx: formatCalculatorNumber(y) });
    } catch {
      rows.push({ x: xVal, fx: 'ERROR' });
    }
  }
  return rows;
}

export function solveNumericEquation(
  rawEquation: string,
  initialGuess = 1,
  angleMode: AngleMode = 'DEG',
): { root: number; residual: number } {
  const parts = rawEquation.split('=');
  const fnExpr = parts.length === 2 ? `(${parts[0]})-(${parts[1]})` : rawEquation;
  let x = Number.isFinite(initialGuess) ? initialGuess : 1;
  const h = 1e-6;
  for (let iter = 0; iter < 60; iter++) {
    const fx = evaluateSafeMathExpression(fnExpr, { angleMode, x });
    if (Math.abs(fx) < 1e-9) return { root: Number(x.toPrecision(10)), residual: fx };
    const fxh = evaluateSafeMathExpression(fnExpr, { angleMode, x: x + h });
    const df = (fxh - fx) / h;
    if (!Number.isFinite(df) || Math.abs(df) < 1e-12) {
      x += 0.37;
      continue;
    }
    const next = x - fx / df;
    if (!Number.isFinite(next)) break;
    if (Math.abs(next - x) < 1e-9) {
      const finalFx = evaluateSafeMathExpression(fnExpr, { angleMode, x: next });
      return { root: Number(next.toPrecision(10)), residual: finalFx };
    }
    x = next;
  }
  const residual = evaluateSafeMathExpression(fnExpr, { angleMode, x });
  if (Math.abs(residual) > 1e-2) throw new Error('Không hội tụ nghiệm quanh giá trị x₀ này');
  return { root: Number(x.toPrecision(10)), residual };
}
