import React, { useState } from 'react';
import { Calculator, Copy, Delete, Send, X } from 'lucide-react';
import {
  evaluateExpression,
  solveQuadratic,
  toFractionString,
  type AngleMode,
} from '../../lib/scientificCalcEngine';

export interface MoetCalculatorWidgetProps {
  isOpen: boolean;
  onClose: () => void;
  contextLabel?: string;
  role?: string;
  onInsertResult?: (resultText: string) => void;
}

const KEYPAD_ROWS: Array<Array<{ label: string; insert: string; kind?: 'op' | 'fn' | 'num' }>> = [
  [
    { label: 'sin(', insert: 'sin(', kind: 'fn' },
    { label: 'cos(', insert: 'cos(', kind: 'fn' },
    { label: 'tan(', insert: 'tan(', kind: 'fn' },
    { label: 'sqrt(', insert: 'sqrt(', kind: 'fn' },
    { label: 'pi', insert: 'pi', kind: 'fn' },
  ],
  [
    { label: 'log(', insert: 'log(', kind: 'fn' },
    { label: 'ln(', insert: 'ln(', kind: 'fn' },
    { label: '^', insert: '^', kind: 'op' },
    { label: '(', insert: '(', kind: 'op' },
    { label: ')', insert: ')', kind: 'op' },
  ],
  [
    { label: '7', insert: '7', kind: 'num' },
    { label: '8', insert: '8', kind: 'num' },
    { label: '9', insert: '9', kind: 'num' },
    { label: '÷', insert: '/', kind: 'op' },
    { label: 'abs(', insert: 'abs(', kind: 'fn' },
  ],
  [
    { label: '4', insert: '4', kind: 'num' },
    { label: '5', insert: '5', kind: 'num' },
    { label: '6', insert: '6', kind: 'num' },
    { label: '×', insert: '*', kind: 'op' },
    { label: 'e', insert: 'e', kind: 'fn' },
  ],
  [
    { label: '1', insert: '1', kind: 'num' },
    { label: '2', insert: '2', kind: 'num' },
    { label: '3', insert: '3', kind: 'num' },
    { label: '−', insert: '-', kind: 'op' },
    { label: 'Ans', insert: 'Ans', kind: 'fn' },
  ],
  [
    { label: '0', insert: '0', kind: 'num' },
    { label: '.', insert: '.', kind: 'num' },
    { label: '+', insert: '+', kind: 'op' },
  ],
];

export const MoetCalculatorWidget: React.FC<MoetCalculatorWidgetProps> = ({
  isOpen,
  onClose,
  contextLabel = 'Máy tính Khoa học GD&ĐT',
  onInsertResult,
}) => {
  const [tab, setTab] = useState<'CALC' | 'QUAD'>('CALC');
  const [angleMode, setAngleMode] = useState<AngleMode>('DEG');
  const [expr, setExpr] = useState('');
  const [ans, setAns] = useState(0);
  const [output, setOutput] = useState<string>('0');
  const [fractionText, setFractionText] = useState<string | undefined>(undefined);
  const [errorText, setErrorText] = useState('');

  const [qa, setQa] = useState('1');
  const [qb, setQb] = useState('-5');
  const [qc, setQc] = useState('6');
  const [quadSummary, setQuadSummary] = useState('');

  if (!isOpen) return null;

  function runEval() {
    if (!expr.trim()) return;
    const res = evaluateExpression(expr, { angleMode, ans });
    if (!res.ok || res.value === undefined) {
      setErrorText(res.error || 'Biểu thức chưa hợp lệ');
      return;
    }
    setErrorText('');
    setAns(res.value);
    setOutput(res.display || String(res.value));
    setFractionText(toFractionString(res.value));
  }

  function runQuad() {
    const sol = solveQuadratic(Number(qa), Number(qb), Number(qc));
    setQuadSummary(sol.summary);
  }

  const insertValue = tab === 'CALC' ? (fractionText || output) : quadSummary;

  return (
    <div className="fixed inset-0 z-[95] bg-slate-950/60 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden">
        <div className="bg-[#0F2D52] text-white px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Calculator className="w-4 h-4 text-amber-300 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-extrabold truncate">Máy tính Khoa học · Casio / Vinacal</p>
              <p className="text-[10px] text-blue-200 truncate">{contextLabel}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng máy tính"
            className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex p-0.5 bg-slate-100 rounded-lg text-xs font-bold">
              <button
                type="button"
                onClick={() => setTab('CALC')}
                className={`px-3 py-1.5 rounded-md cursor-pointer ${
                  tab === 'CALC' ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600'
                }`}
              >
                Tính biểu thức
              </button>
              <button
                type="button"
                onClick={() => setTab('QUAD')}
                className={`px-3 py-1.5 rounded-md cursor-pointer ${
                  tab === 'QUAD' ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600'
                }`}
              >
                Giải PT bậc 2
              </button>
            </div>

            {tab === 'CALC' && (
              <button
                type="button"
                onClick={() => setAngleMode((m) => (m === 'DEG' ? 'RAD' : 'DEG'))}
                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-mono-num font-bold text-slate-800 cursor-pointer"
              >
                {angleMode}
              </button>
            )}
          </div>

          {tab === 'CALC' ? (
            <>
              <div className="rounded-xl bg-slate-900 text-emerald-300 p-3 font-mono-num space-y-1">
                <input
                  type="text"
                  value={expr}
                  onChange={(e) => setExpr(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      runEval();
                    }
                  }}
                  placeholder="Nhập biểu thức (VD: sqrt(25) + sin(30))"
                  className="w-full bg-transparent text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none"
                />
                <div className="flex items-baseline justify-between gap-2 pt-1 border-t border-slate-800">
                  <span className="text-[11px] text-amber-300">{fractionText || ''}</span>
                  <span className="text-xl font-extrabold text-white tabular-nums">{output}</span>
                </div>
                {errorText && <p className="text-[11px] text-rose-400">{errorText}</p>}
              </div>

              <div className="space-y-1.5">
                {KEYPAD_ROWS.map((row, ri) => (
                  <div key={ri} className="grid grid-cols-5 gap-1.5">
                    {row.map((btn) => (
                      <button
                        key={btn.label}
                        type="button"
                        onClick={() => setExpr((prev) => prev + btn.insert)}
                        className={`h-9 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                          btn.kind === 'num'
                            ? 'bg-slate-100 hover:bg-slate-200 text-slate-900'
                            : btn.kind === 'op'
                              ? 'bg-blue-50 hover:bg-blue-100 text-blue-950'
                              : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200'
                        }`}
                      >
                        {btn.label}
                      </button>
                    ))}
                    {ri === KEYPAD_ROWS.length - 1 && (
                      <>
                        <button
                          type="button"
                          onClick={() => setExpr((prev) => prev.slice(0, -1))}
                          className="h-9 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 inline-flex items-center justify-center cursor-pointer"
                          title="Xóa 1 ký tự"
                        >
                          <Delete className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={runEval}
                          className="h-9 rounded-lg bg-[#0F2D52] hover:bg-blue-900 text-white text-sm font-extrabold cursor-pointer"
                        >
                          =
                        </button>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-slate-600">
                Nhập hệ số phương trình <strong className="font-mono-num">ax² + bx + c = 0</strong>:
              </p>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: 'a', val: qa, set: setQa },
                  { label: 'b', val: qb, set: setQb },
                  { label: 'c', val: qc, set: setQc },
                ].map((f) => (
                  <label key={f.label} className="text-xs font-bold text-slate-700 space-y-1">
                    <span>Hệ số {f.label}</span>
                    <input
                      type="number"
                      step="any"
                      value={f.val}
                      onChange={(e) => f.set(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-300 font-mono-num"
                    />
                  </label>
                ))}
              </div>
              <button
                type="button"
                onClick={runQuad}
                className="w-full h-9 rounded-xl bg-[#0F2D52] hover:bg-blue-900 text-white text-xs font-bold cursor-pointer"
              >
                Giải phương trình
              </button>
              {quadSummary && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-900">
                  {quadSummary}
                </div>
              )}
            </div>
          )}

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setExpr('');
                setOutput('0');
                setFractionText(undefined);
                setErrorText('');
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
            >
              AC
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigator.clipboard?.writeText(insertValue || '').catch(() => {})}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Chép</span>
              </button>
              {onInsertResult && insertValue && (
                <button
                  type="button"
                  onClick={() => {
                    onInsertResult(insertValue);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-[#0F2D52] hover:bg-blue-900 text-white text-xs font-bold cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Chèn vào đề</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
