import React, { useState } from 'react';
import { Calculator, Minimize2, RotateCcw, X } from 'lucide-react';
import {
  buildFunctionTable,
  evaluateSafeMathExpression,
  formatCalculatorNumber,
  solveCubic,
  solveNumericEquation,
  solveQuadratic,
  toSimpleFraction,
  type AngleMode,
} from './safeMathEngine';

export type CalculatorModelId = 'fx580' | 'fx880' | 'vinacal680';
type CalcAppMode = 'COMP' | 'EQN' | 'TABLE' | 'SOLVE';

interface NationalCalculatorModalProps {
  open: boolean;
  onClose: () => void;
}

const MODEL_META: Record<
  CalculatorModelId,
  {
    name: string;
    subtitle: string;
    shellClass: string;
    accentBtn: string;
    navLabel: string;
    screenClass: string;
  }
> = {
  fx580: {
    name: 'Casio fx-580VN X',
    subtitle: 'CLASSWIZ · SHIFT / ALPHA / MENU / SOLVE',
    shellClass: 'bg-slate-900 border-slate-700 text-white',
    accentBtn: 'bg-blue-700 hover:bg-blue-600 text-white',
    navLabel: 'SHIFT · ALPHA · MENU · CALC',
    screenClass: 'bg-[#d9e5d6] text-slate-900 border-slate-600',
  },
  fx880: {
    name: 'Casio fx-880BTG',
    subtitle: 'CLASSWIZ THẾ HỆ MỚI · HOME / OK / TOOLS',
    shellClass: 'bg-zinc-900 border-zinc-700 text-white',
    accentBtn: 'bg-indigo-600 hover:bg-indigo-500 text-white',
    navLabel: 'HOME · OK · TOOLS · FORMAT',
    screenClass: 'bg-[#e7ecef] text-slate-900 border-zinc-500',
  },
  vinacal680: {
    name: 'Vinacal 680EX Plus',
    subtitle: 'BẤM PHÍM NHANH · PHÂN SỐ / TỔ HỢP / LOG',
    shellClass: 'bg-slate-950 border-teal-700/70 text-white',
    accentBtn: 'bg-teal-600 hover:bg-teal-500 text-white',
    navLabel: 'SHIFT · MODE · PHÂN SỐ · nCr / nPr',
    screenClass: 'bg-[#d8f3dc] text-slate-950 border-teal-700',
  },
};

const SCIENTIFIC_KEYS: Array<{ label: string; insert: string; tone?: 'fn' | 'accent' }> = [
  { label: 'sin(', insert: 'sin(', tone: 'fn' },
  { label: 'cos(', insert: 'cos(', tone: 'fn' },
  { label: 'tan(', insert: 'tan(', tone: 'fn' },
  { label: '√(', insert: 'sqrt(', tone: 'fn' },
  { label: 'x²', insert: '^2', tone: 'fn' },
  { label: 'xʸ', insert: '^', tone: 'fn' },
  { label: 'log(', insert: 'log(', tone: 'fn' },
  { label: 'ln(', insert: 'ln(', tone: 'fn' },
  { label: 'nCr(', insert: 'nCr(', tone: 'fn' },
  { label: 'nPr(', insert: 'nPr(', tone: 'fn' },
  { label: 'x!', insert: '!', tone: 'fn' },
  { label: 'π', insert: 'pi', tone: 'fn' },
];

const NUMPAD_KEYS: Array<{ label: string; value: string; kind?: 'op' | 'action' | 'eq' }> = [
  { label: '7', value: '7' }, { label: '8', value: '8' }, { label: '9', value: '9' },
  { label: 'DEL', value: 'DEL', kind: 'action' }, { label: 'AC', value: 'AC', kind: 'action' },
  { label: '4', value: '4' }, { label: '5', value: '5' }, { label: '6', value: '6' },
  { label: '×', value: '*', kind: 'op' }, { label: '÷', value: '/', kind: 'op' },
  { label: '1', value: '1' }, { label: '2', value: '2' }, { label: '3', value: '3' },
  { label: '+', value: '+', kind: 'op' }, { label: '−', value: '-', kind: 'op' },
  { label: '0', value: '0' }, { label: '.', value: '.' }, { label: '(', value: '(' },
  { label: ')', value: ')' }, { label: '=', value: '=', kind: 'eq' },
];

export const NationalCalculatorModal: React.FC<NationalCalculatorModalProps> = ({ open, onClose }) => {
  const [model, setModel] = useState<CalculatorModelId>('fx580');
  const [mode, setMode] = useState<CalcAppMode>('COMP');
  const [angleMode, setAngleMode] = useState<AngleMode>('DEG');
  const [minimized, setMinimized] = useState(false);

  const [expr, setExpr] = useState('');
  const [displayResult, setDisplayResult] = useState('0');
  const [asFraction, setAsFraction] = useState(false);
  const [lastAns, setLastAns] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [history, setHistory] = useState<Array<{ expr: string; res: string }>>([]);

  const [eqnDegree, setEqnDegree] = useState<2 | 3>(2);
  const [coef, setCoef] = useState({ a: '1', b: '-5', c: '6', d: '0' });
  const [eqnRoots, setEqnRoots] = useState<string[]>([]);

  const [tableExpr, setTableExpr] = useState('x^2 - 2x + 1');
  const [tableRange, setTableRange] = useState({ start: '-2', end: '4', step: '1' });
  const [tableRows, setTableRows] = useState<Array<{ x: number; fx: string }>>([]);

  const [solveExpr, setSolveExpr] = useState('2x + 5 = 17');
  const [solveGuess, setSolveGuess] = useState('1');
  const [solveOutput, setSolveOutput] = useState('');

  if (!open) return null;

  const meta = MODEL_META[model];

  if (minimized) {
    return (
      <div className="fixed bottom-20 right-4 z-[85]">
        <button
          type="button"
          onClick={() => setMinimized(false)}
          className="min-h-[44px] px-4 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white border border-amber-400/60 shadow-2xl inline-flex items-center gap-2 text-xs font-extrabold cursor-pointer"
        >
          <Calculator className="w-4 h-4 text-amber-300" />
          <span>{meta.name}</span>
          <span className="font-mono-num px-2 py-0.5 rounded-md bg-white/10 text-amber-200">
            = {displayResult}
          </span>
        </button>
      </div>
    );
  }

  function evaluateCurrent() {
    if (!expr.trim()) return;
    setErrorMsg('');
    try {
      const val = evaluateSafeMathExpression(expr, { angleMode, ans: lastAns });
      const formatted = formatCalculatorNumber(val);
      setLastAns(val);
      setAsFraction(false);
      setDisplayResult(formatted);
      setHistory((prev) => [{ expr, res: formatted }, ...prev].slice(0, 6));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi cú pháp');
    }
  }

  function handleKeyPress(val: string) {
    setErrorMsg('');
    if (val === 'AC') {
      setExpr('');
      setDisplayResult('0');
      setAsFraction(false);
      return;
    }
    if (val === 'DEL') {
      setExpr((prev) => prev.slice(0, -1));
      return;
    }
    if (val === '=') {
      evaluateCurrent();
      return;
    }
    setExpr((prev) => `${prev}${val}`);
  }

  function toggleFractionView() {
    if (!Number.isFinite(lastAns)) return;
    if (!asFraction) {
      const frac = toSimpleFraction(lastAns);
      if (frac) {
        setDisplayResult(frac);
        setAsFraction(true);
      }
    } else {
      setDisplayResult(formatCalculatorNumber(lastAns));
      setAsFraction(false);
    }
  }

  function handleSolveEquationForm() {
    const a = Number(coef.a), b = Number(coef.b), c = Number(coef.c), d = Number(coef.d);
    if ([a, b, c, d].some((n) => Number.isNaN(n))) {
      setEqnRoots(['Vui lòng nhập hệ số là số hợp lệ.']);
      return;
    }
    setEqnRoots(eqnDegree === 2 ? solveQuadratic(a, b, c) : solveCubic(a, b, c, d));
  }

  function handleBuildTable() {
    const start = Number(tableRange.start);
    const end = Number(tableRange.end);
    const step = Number(tableRange.step);
    if ([start, end, step].some((n) => Number.isNaN(n)) || step <= 0) {
      setErrorMsg('Khoảng Start / End / Step không hợp lệ.');
      return;
    }
    setErrorMsg('');
    setTableRows(buildFunctionTable(tableExpr, start, end, step, angleMode));
  }

  function handleNumericSolve() {
    setErrorMsg('');
    try {
      const res = solveNumericEquation(solveExpr, Number(solveGuess) || 1, angleMode);
      setSolveOutput(`Nghiệm x ≈ ${formatCalculatorNumber(res.root)} (sai số ${res.residual.toExponential(2)})`);
    } catch (err) {
      setSolveOutput('');
      setErrorMsg(err instanceof Error ? err.message : 'Không dò được nghiệm.');
    }
  }

  return (
    <div className="fixed bottom-4 right-4 z-[85] w-[calc(100vw-2rem)] sm:w-[410px] max-h-[88dvh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden bg-slate-950 text-white border-slate-700">
      {/* Header + 3 National Models Switcher */}
      <div className={`px-3.5 py-2.5 border-b border-white/10 space-y-2 ${meta.shellClass}`}>
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-extrabold flex items-center gap-1.5">
              <Calculator className="w-3.5 h-3.5 text-amber-300" />
              <span>{meta.name}</span>
            </p>
            <p className="text-[10px] text-slate-300 truncate">{meta.subtitle}</p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setMinimized(true)}
              aria-label="Thu nhỏ máy tính"
              title="Thu nhỏ thành nút nổi"
              className="min-h-[34px] px-2 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Minimize2 className="w-3.5 h-3.5" />
              <span>Thu nhỏ</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng máy tính"
              className="min-h-[34px] min-w-[34px] rounded-lg bg-white/10 hover:bg-white/20 inline-flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1 bg-black/30 p-1 rounded-xl text-[11px] font-bold">
          {([
            ['fx580', 'fx-580VN X'],
            ['fx880', 'fx-880BTG'],
            ['vinacal680', 'Vinacal 680'],
          ] as Array<[CalculatorModelId, string]>).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setModel(id)}
              className={`min-h-[34px] rounded-lg cursor-pointer transition-colors ${
                model === id ? 'bg-amber-400 text-slate-950 font-extrabold' : 'text-slate-300 hover:bg-white/10'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Mode Tabs + Angle Indicator */}
      <div className="px-3.5 pt-2.5 pb-1.5 flex items-center justify-between gap-2 bg-slate-900/90 border-b border-white/10">
        <div className="flex items-center gap-1 text-[11px] font-bold">
          {([
            ['COMP', 'Tính'],
            ['EQN', 'PT B2/3'],
            ['TABLE', 'Bảng f(x)'],
            ['SOLVE', 'SOLVE'],
          ] as Array<[CalcAppMode, string]>).map(([m, label]) => (
            <button
              key={m}
              type="button"
              onClick={() => { setMode(m); setErrorMsg(''); }}
              className={`min-h-[32px] px-2.5 rounded-lg cursor-pointer ${
                mode === m ? meta.accentBtn : 'bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setAngleMode((a) => (a === 'DEG' ? 'RAD' : 'DEG'))}
          className="min-h-[32px] px-2.5 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[11px] font-mono-num font-extrabold cursor-pointer"
        >
          {angleMode}
        </button>
      </div>

      {/* Body */}
      <div className="p-3.5 overflow-y-auto space-y-3 bg-slate-900">
        {mode === 'COMP' && (
          <>
            {/* LCD Screen */}
            <div className={`rounded-xl border-2 p-3 space-y-1.5 font-mono-num ${meta.screenClass}`}>
              <div className="flex items-center justify-between text-[10px] font-bold opacity-70">
                <span>{meta.navLabel}</span>
                <span>{angleMode} · {asFraction ? 'a/b' : 'DEC'}</span>
              </div>
              <input
                type="text"
                value={expr}
                onChange={(e) => setExpr(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') evaluateCurrent(); }}
                placeholder="Nhập phép tính (vd: sin(30)+sqrt(16))"
                className="w-full bg-transparent text-sm font-bold outline-none placeholder:text-slate-500/70"
              />
              <div className="text-right text-xl font-extrabold truncate">
                {errorMsg ? <span className="text-xs text-rose-700">{errorMsg}</span> : displayResult}
              </div>
            </div>

            {/* Quick Utility Row */}
            <div className="grid grid-cols-4 gap-1.5 text-[11px] font-bold">
              <button type="button" onClick={toggleFractionView} className="min-h-[34px] rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 cursor-pointer">
                S⇔D
              </button>
              <button type="button" onClick={() => handleKeyPress('Ans')} className="min-h-[34px] rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer">
                Ans
              </button>
              <button type="button" onClick={() => handleKeyPress(',')} className="min-h-[34px] rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer">
                Dấu ,
              </button>
              <button type="button" onClick={() => handleKeyPress('e')} className="min-h-[34px] rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer">
                Hằng e
              </button>
            </div>

            {/* Scientific Keys */}
            <div className="grid grid-cols-4 gap-1.5">
              {SCIENTIFIC_KEYS.map((k) => (
                <button
                  key={k.label}
                  type="button"
                  onClick={() => handleKeyPress(k.insert)}
                  className="min-h-[36px] rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs font-mono-num font-bold text-sky-200 cursor-pointer"
                >
                  {k.label}
                </button>
              ))}
            </div>

            {/* Main Numpad */}
            <div className="grid grid-cols-5 gap-1.5">
              {NUMPAD_KEYS.map((k) => (
                <button
                  key={k.label}
                  type="button"
                  onClick={() => handleKeyPress(k.value)}
                  className={`min-h-[42px] rounded-xl text-sm font-extrabold cursor-pointer ${
                    k.kind === 'eq'
                      ? meta.accentBtn
                      : k.kind === 'action'
                        ? 'bg-rose-700/85 hover:bg-rose-600 text-white text-xs'
                        : k.kind === 'op'
                          ? 'bg-slate-700 hover:bg-slate-600 text-amber-200'
                          : 'bg-slate-800 hover:bg-slate-700 text-white border border-white/10'
                  }`}
                >
                  {k.label}
                </button>
              ))}
            </div>

            {history.length > 0 && (
              <div className="pt-1 border-t border-white/10 space-y-1">
                <p className="text-[10px] font-bold text-slate-400 uppercase">Lịch sử bấm gần nhất</p>
                <div className="max-h-20 overflow-y-auto space-y-1">
                  {history.map((h, idx) => (
                    <button
                      key={`${h.expr}_${idx}`}
                      type="button"
                      onClick={() => setExpr(h.expr)}
                      className="w-full text-left px-2 py-1 rounded bg-white/5 hover:bg-white/10 text-[11px] font-mono-num flex justify-between gap-2 cursor-pointer"
                    >
                      <span className="truncate text-slate-300">{h.expr}</span>
                      <span className="text-amber-300 font-bold shrink-0">= {h.res}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {mode === 'EQN' && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setEqnDegree(2)}
                className={`min-h-[38px] rounded-xl font-bold cursor-pointer ${eqnDegree === 2 ? meta.accentBtn : 'bg-slate-800 text-slate-300'}`}
              >
                Bậc 2: ax² + bx + c = 0
              </button>
              <button
                type="button"
                onClick={() => setEqnDegree(3)}
                className={`min-h-[38px] rounded-xl font-bold cursor-pointer ${eqnDegree === 3 ? meta.accentBtn : 'bg-slate-800 text-slate-300'}`}
              >
                Bậc 3: ax³ + bx² + cx + d = 0
              </button>
            </div>
            <div className={`grid gap-2 ${eqnDegree === 3 ? 'grid-cols-4' : 'grid-cols-3'}`}>
              {(['a', 'b', 'c', ...(eqnDegree === 3 ? ['d'] : [])] as Array<'a' | 'b' | 'c' | 'd'>).map((k) => (
                <label key={k} className="space-y-1">
                  <span className="text-[11px] text-slate-300 font-bold uppercase">{k} =</span>
                  <input
                    type="number"
                    step="any"
                    value={coef[k]}
                    onChange={(e) => setCoef((prev) => ({ ...prev, [k]: e.target.value }))}
                    className="w-full min-h-[40px] px-2.5 rounded-lg bg-slate-800 border border-white/15 font-mono-num text-white"
                  />
                </label>
              ))}
            </div>
            <button
              type="button"
              onClick={handleSolveEquationForm}
              className={`w-full min-h-[42px] rounded-xl font-extrabold cursor-pointer ${meta.accentBtn}`}
            >
              Giải phương trình
            </button>
            {eqnRoots.length > 0 && (
              <div className={`rounded-xl p-3 font-mono-num space-y-1 ${meta.screenClass}`}>
                {eqnRoots.map((r) => (
                  <p key={r} className="text-sm font-extrabold">{r}</p>
                ))}
              </div>
            )}
          </div>
        )}

        {mode === 'TABLE' && (
          <div className="space-y-3 text-xs">
            <label className="block space-y-1">
              <span className="text-[11px] text-slate-300 font-bold">Hàm số f(x) =</span>
              <input
                type="text"
                value={tableExpr}
                onChange={(e) => setTableExpr(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-lg bg-slate-800 border border-white/15 font-mono-num text-white"
              />
            </label>
            <div className="grid grid-cols-3 gap-2">
              {([['start', 'Start'], ['end', 'End'], ['step', 'Step']] as const).map(([k, lbl]) => (
                <label key={k} className="space-y-1">
                  <span className="text-[11px] text-slate-300 font-bold">{lbl}</span>
                  <input
                    type="number"
                    step="any"
                    value={tableRange[k]}
                    onChange={(e) => setTableRange((prev) => ({ ...prev, [k]: e.target.value }))}
                    className="w-full min-h-[38px] px-2.5 rounded-lg bg-slate-800 border border-white/15 font-mono-num text-white"
                  />
                </label>
              ))}
            </div>
            <button type="button" onClick={handleBuildTable} className={`w-full min-h-[40px] rounded-xl font-extrabold cursor-pointer ${meta.accentBtn}`}>
              Lập bảng giá trị TABLE
            </button>
            {errorMsg && <p className="text-rose-300 font-semibold">{errorMsg}</p>}
            {tableRows.length > 0 && (
              <div className="max-h-48 overflow-y-auto rounded-xl border border-white/10">
                <table className="w-full text-xs font-mono-num text-left">
                  <thead className="bg-slate-800 text-amber-200 sticky top-0">
                    <tr><th className="px-3 py-1.5">x</th><th className="px-3 py-1.5">f(x)</th></tr>
                  </thead>
                  <tbody>
                    {tableRows.map((row) => (
                      <tr key={row.x} className="border-t border-white/10">
                        <td className="px-3 py-1.5 text-slate-300">{row.x}</td>
                        <td className="px-3 py-1.5 text-emerald-300 font-bold">{row.fx}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {mode === 'SOLVE' && (
          <div className="space-y-3 text-xs">
            <label className="block space-y-1">
              <span className="text-[11px] text-slate-300 font-bold">Phương trình ẩn x (vd: x^3 - 3x = 2)</span>
              <input
                type="text"
                value={solveExpr}
                onChange={(e) => setSolveExpr(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-lg bg-slate-800 border border-white/15 font-mono-num text-white"
              />
            </label>
            <div className="flex items-end gap-2">
              <label className="flex-1 space-y-1">
                <span className="text-[11px] text-slate-300 font-bold">Giá trị dò ban đầu x₀</span>
                <input
                  type="number"
                  step="any"
                  value={solveGuess}
                  onChange={(e) => setSolveGuess(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-lg bg-slate-800 border border-white/15 font-mono-num text-white"
                />
              </label>
              <button
                type="button"
                onClick={handleNumericSolve}
                className={`min-h-[40px] px-4 rounded-xl font-extrabold cursor-pointer inline-flex items-center gap-1.5 ${meta.accentBtn}`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>SHIFT SOLVE</span>
              </button>
            </div>
            {errorMsg && <p className="text-rose-300 font-semibold">{errorMsg}</p>}
            {solveOutput && (
              <div className={`rounded-xl p-3 font-mono-num text-sm font-extrabold ${meta.screenClass}`}>
                {solveOutput}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
