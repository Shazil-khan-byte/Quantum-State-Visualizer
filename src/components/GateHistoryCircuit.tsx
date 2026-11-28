import React from 'react';
import { ArrowRight } from 'lucide-react';

export interface GateHistoryCircuitProps {
  gateHistory: string[];
  className?: string;
}

export const GateHistoryCircuit: React.FC<GateHistoryCircuitProps> = ({
  gateHistory,
  className = '',
}) => {
  return (
    <div
      className={`w-full bg-slate-800/50 border border-slate-700 rounded-xl p-3 backdrop-blur-sm shadow-md ${className}`}
    >
      <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-2 flex items-center justify-between">
        <span>Circuit Timeline</span>
        <span className="text-slate-500 text-[10px]">
          {gateHistory.length} {gateHistory.length === 1 ? 'operation' : 'operations'}
        </span>
      </div>

      {/* Horizontal Timeline Container */}
      <div className="flex items-center space-x-2.5 overflow-x-auto pb-1.5 pt-0.5 scrollbar-thin scrollbar-thumb-slate-700 scrollbar-track-transparent">
        {/* Initial Ground State Block */}
        <div className="shrink-0 flex items-center justify-center min-w-[42px] h-10 px-3 rounded-lg bg-violet-950/60 border border-violet-500/40 text-violet-200 font-mono font-bold text-sm shadow-sm select-none">
          |0⟩
        </div>

        {/* Dynamic Gate History Sequence */}
        {gateHistory.map((gate, index) => {
          const upperGate = gate.toUpperCase();

          // Gate-specific styling accents
          const isHadamard = upperGate === 'H';
          const isX = upperGate === 'X';
          const isY = upperGate === 'Y';
          const isZ = upperGate === 'Z';

          const gateStyle = isHadamard
            ? 'bg-cyan-950/60 border-cyan-500/40 text-cyan-300 shadow-[0_0_8px_rgba(6,182,212,0.15)]'
            : isX
            ? 'bg-rose-950/60 border-rose-500/40 text-rose-300 shadow-[0_0_8px_rgba(244,63,94,0.15)]'
            : isY
            ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300 shadow-[0_0_8px_rgba(16,185,129,0.15)]'
            : isZ
            ? 'bg-purple-950/60 border-purple-500/40 text-purple-300 shadow-[0_0_8px_rgba(168,85,247,0.15)]'
            : 'bg-slate-900 border-slate-700 text-cyan-300';

          return (
            <React.Fragment key={`${gate}-${index}`}>
              {/* Arrow Connector */}
              <div className="shrink-0 flex items-center text-slate-500">
                <ArrowRight className="w-4 h-4 text-slate-400" />
              </div>

              {/* Gate Block */}
              <div
                className={`shrink-0 flex items-center justify-center min-w-[42px] h-10 px-3 rounded-lg border font-mono font-bold text-sm select-none ${gateStyle}`}
                title={`Step ${index + 1}: ${gate} gate`}
              >
                {gate}
              </div>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};

export default GateHistoryCircuit;
