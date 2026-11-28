import React from 'react';
import { Layers, Activity } from 'lucide-react';

export type QuantumGateType = 'H' | 'X' | 'Y' | 'Z' | string | null;

export interface LiveMatrixViewProps {
  currentGate: QuantumGateType;
  className?: string;
}

interface MatrixData {
  name: string;
  symbol: string;
  prefactor?: string;
  elements: [[string, string], [string, string]];
  color: {
    badge: string;
    text: string;
    border: string;
  };
  description: string;
}

const GATE_MATRICES: Record<string, MatrixData> = {
  H: {
    name: 'Hadamard Gate',
    symbol: 'H',
    prefactor: '1/√2',
    elements: [
      ['1', '1'],
      ['1', '-1'],
    ],
    color: {
      badge: 'bg-cyan-950/70 border-cyan-500/40 text-cyan-300',
      text: 'text-cyan-300',
      border: 'border-cyan-400/70',
    },
    description: 'Creates equal superposition |+⟩ or |-⟩',
  },
  X: {
    name: 'Pauli-X (NOT)',
    symbol: 'X',
    elements: [
      ['0', '1'],
      ['1', '0'],
    ],
    color: {
      badge: 'bg-rose-950/70 border-rose-500/40 text-rose-300',
      text: 'text-rose-300',
      border: 'border-rose-400/70',
    },
    description: 'Bit-flip operator: |0⟩ ↔ |1⟩',
  },
  Y: {
    name: 'Pauli-Y',
    symbol: 'Y',
    elements: [
      ['0', '-i'],
      ['i', '0'],
    ],
    color: {
      badge: 'bg-emerald-950/70 border-emerald-500/40 text-emerald-300',
      text: 'text-emerald-300',
      border: 'border-emerald-400/70',
    },
    description: 'Bit and phase-flip operator',
  },
  Z: {
    name: 'Pauli-Z (Phase)',
    symbol: 'Z',
    elements: [
      ['1', '0'],
      ['0', '-1'],
    ],
    color: {
      badge: 'bg-violet-950/70 border-violet-500/40 text-violet-300',
      text: 'text-violet-300',
      border: 'border-violet-400/70',
    },
    description: 'Phase-flip operator: |1⟩ → -|1⟩',
  },
  S: {
    name: 'Phase Gate (S)',
    symbol: 'S',
    elements: [
      ['1', '0'],
      ['0', 'i'],
    ],
    color: {
      badge: 'bg-sky-950/70 border-sky-500/40 text-sky-300',
      text: 'text-sky-300',
      border: 'border-sky-400/70',
    },
    description: 'π/2 phase rotation around Z',
  },
  T: {
    name: 'T Gate (π/8)',
    symbol: 'T',
    elements: [
      ['1', '0'],
      ['0', 'e^(iπ/4)'],
    ],
    color: {
      badge: 'bg-pink-950/70 border-pink-500/40 text-pink-300',
      text: 'text-pink-300',
      border: 'border-pink-400/70',
    },
    description: 'π/4 phase rotation around Z',
  },
};

export const LiveMatrixView: React.FC<LiveMatrixViewProps> = ({
  currentGate,
  className = '',
}) => {
  // Normalize gate string (e.g., 'h' -> 'H')
  const normalizedKey = currentGate ? currentGate.toUpperCase().trim() : null;
  const matrixInfo = normalizedKey ? GATE_MATRICES[normalizedKey] : null;

  return (
    <div
      className={`w-full bg-slate-800/50 border border-slate-700 rounded-xl backdrop-blur-md p-4 shadow-xl transition-all duration-300 ${className}`}
    >
      {/* Header Bar */}
      <div className="flex items-center justify-between pb-3 border-b border-slate-700/60 mb-3">
        <div className="flex items-center space-x-2">
          <Layers className="w-4 h-4 text-cyan-400" />
          <span className="text-xs font-mono font-semibold tracking-wider uppercase text-slate-200">
            Live Matrix View
          </span>
        </div>

        {matrixInfo ? (
          <span
            className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-full border ${matrixInfo.color.badge}`}
          >
            U = {matrixInfo.symbol}
          </span>
        ) : (
          <span className="text-[10px] font-mono text-slate-500 bg-slate-900/60 px-2 py-0.5 rounded border border-slate-800">
            Awaiting Input
          </span>
        )}
      </div>

      {/* Main Content Area */}
      <div className="min-h-[90px] flex items-center justify-center">
        {matrixInfo ? (
          <div className="flex flex-col items-center space-y-2">
            {/* Mathematical Matrix Representation */}
            <div className="flex items-center space-x-2.5 font-mono">
              {/* Operator Label */}
              <span className={`text-base font-bold ${matrixInfo.color.text}`}>
                {matrixInfo.symbol} =
              </span>

              {/* Prefactor (for H gate: 1/√2) */}
              {matrixInfo.prefactor && (
                <div className="flex flex-col items-center justify-center text-xs font-semibold text-slate-300 px-1">
                  <span className="leading-none pb-0.5 border-b border-slate-500">1</span>
                  <span className="leading-none pt-0.5">√2</span>
                </div>
              )}

              {/* 2x2 Matrix with Bracket Styling */}
              <div className="relative px-3.5 py-2.5 flex items-center justify-center">
                {/* Left Bracket */}
                <div
                  className={`absolute left-0 top-0 bottom-0 w-2.5 border-l-2 border-t-2 border-b-2 rounded-l-sm ${matrixInfo.color.border}`}
                />

                {/* 2x2 Grid */}
                <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-center text-sm sm:text-base font-semibold text-slate-100 min-w-[70px]">
                  <span className="px-1 text-slate-200">{matrixInfo.elements[0][0]}</span>
                  <span className="px-1 text-slate-200">{matrixInfo.elements[0][1]}</span>
                  <span className="px-1 text-slate-200">{matrixInfo.elements[1][0]}</span>
                  <span className="px-1 text-slate-200">{matrixInfo.elements[1][1]}</span>
                </div>

                {/* Right Bracket */}
                <div
                  className={`absolute right-0 top-0 bottom-0 w-2.5 border-r-2 border-t-2 border-b-2 rounded-r-sm ${matrixInfo.color.border}`}
                />
              </div>
            </div>

            {/* Description Subtext */}
            <p className="text-[11px] font-sans text-slate-400 text-center">
              {matrixInfo.name} • {matrixInfo.description}
            </p>
          </div>
        ) : (
          /* Empty / Awaiting State */
          <div className="flex flex-col items-center justify-center py-3 text-center space-y-1.5">
            <Activity className="w-5 h-5 text-slate-500 stroke-[1.5]" />
            <p className="text-xs font-mono text-slate-400">
              Awaiting gate operation...
            </p>
            <p className="text-[11px] font-sans text-slate-500">
              Select or apply H, X, Y, or Z to view its unitary matrix
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
