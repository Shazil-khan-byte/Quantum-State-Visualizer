import React from 'react';
import {
  Compass,
  Layers,
  Sparkles,
  Binary,
  Cpu,
  X,
  ExternalLink,
} from 'lucide-react';

interface GuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const GuideModal: React.FC<GuideModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150"
    >
      <div className="relative w-full max-w-2xl bg-[#090d19] border border-slate-700/80 rounded-2xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden text-slate-200">
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-slate-800/90 flex items-center justify-between bg-slate-950/70">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-lg bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
              <Compass className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold font-mono text-slate-100 tracking-tight">
                Quantum State Visualizer Guide
              </h2>
              <p className="text-[11px] text-slate-400 font-sans">
                Interactive reference for navigating states, gates, and probabilities
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80 transition font-mono text-sm"
            aria-label="Close Guide"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="px-5 py-4 overflow-y-auto space-y-5 text-xs font-sans leading-relaxed text-slate-300">
          {/* Section 1: The Sandbox */}
          <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800/80 space-y-2">
            <div className="flex items-center space-x-2 text-cyan-300 font-mono font-semibold text-xs uppercase tracking-wider">
              <Compass className="w-3.5 h-3.5 text-cyan-400" />
              <span>1. The Sandbox</span>
            </div>
            <p>
              Think of this visualizer as an interactive 3D laboratory for a single quantum bit (<strong>qubit</strong>).
            </p>
            <ul className="space-y-1.5 text-slate-300 list-disc list-inside">
              <li>
                <strong>The 3D Sphere is the State:</strong> The glowing vector pointing from the center to the sphere&apos;s surface represents the qubit&apos;s exact physical state at any instant.
              </li>
              <li>
                <strong>Gates are 3D Rotations:</strong> Clicking any quantum gate applies a physical transformation that smoothly rotates the state vector across the sphere.
              </li>
              <li>
                <strong>Orbit &amp; Inspect:</strong> Click and drag anywhere on the central viewport to inspect the vector from any angle, or use the camera view buttons (<span className="font-mono text-cyan-300">Top</span>, <span className="font-mono text-cyan-300">Side</span>, <span className="font-mono text-cyan-300">3D Iso</span>).
              </li>
            </ul>
          </div>

          {/* Section 2: Qubits & Superposition */}
          <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800/80 space-y-2">
            <div className="flex items-center space-x-2 text-violet-300 font-mono font-semibold text-xs uppercase tracking-wider">
              <Binary className="w-3.5 h-3.5 text-violet-400" />
              <span>2. Qubits &amp; Superposition</span>
            </div>
            <p>
              Classical bits are strictly deterministic: either <span className="font-mono text-violet-300 font-semibold">0</span> or <span className="font-mono text-rose-300 font-semibold">1</span>. A qubit, however, can exist in a <strong>linear superposition</strong> of both states simultaneously:
            </p>
            <div className="py-2 px-3 rounded-lg bg-slate-950 border border-slate-800 font-mono text-center text-slate-200">
              <span className="text-cyan-300">|ψ⟩</span> = <span className="text-violet-300">α|0⟩</span> + <span className="text-rose-300">β|1⟩</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] pt-1">
              <div className="p-2.5 rounded-lg bg-slate-950/80 border border-slate-800/80">
                <span className="font-mono font-bold text-violet-400 block mb-0.5">North Pole: |0⟩</span>
                Deterministic ground state. Measurement yields 0 with 100% probability (<span className="font-mono">P(0) = 1.0</span>).
              </div>
              <div className="p-2.5 rounded-lg bg-slate-950/80 border border-slate-800/80">
                <span className="font-mono font-bold text-rose-400 block mb-0.5">South Pole: |1⟩</span>
                Deterministic excited state. Measurement yields 1 with 100% probability (<span className="font-mono">P(1) = 1.0</span>).
              </div>
            </div>
            <p className="text-[11px] text-slate-400 pt-1">
              Any position between the poles is a superposition. The probability of measuring an outcome corresponds to squared amplitude magnitudes (<span className="font-mono text-slate-300">P(0) = |α|²</span>, <span className="font-mono text-slate-300">P(1) = |β|²</span>). When you click <em>Measure Qubit</em>, the wavefunction collapses irreversibly into either |0⟩ or |1⟩.
            </p>
          </div>

          {/* Section 3: Quantum Gates */}
          <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800/80 space-y-2.5">
            <div className="flex items-center space-x-2 text-emerald-300 font-mono font-semibold text-xs uppercase tracking-wider">
              <Layers className="w-3.5 h-3.5 text-emerald-400" />
              <span>3. Quantum Gates (Your Toolkit)</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono">
              <div className="p-2.5 rounded-lg bg-slate-950/70 border border-rose-900/40">
                <div className="flex items-center space-x-1.5 font-bold text-rose-300 mb-1">
                  <span className="w-5 h-5 rounded bg-rose-950 text-rose-300 flex items-center justify-center border border-rose-800 text-[11px]">X</span>
                  <span>Pauli-X (NOT)</span>
                </div>
                <p className="text-[11px] font-sans text-slate-400">
                  Bit-flip gate. Swaps |0⟩ and |1⟩ by performing a 180° rotation around the X-axis.
                </p>
              </div>

              <div className="p-2.5 rounded-lg bg-slate-950/70 border border-violet-900/40">
                <div className="flex items-center space-x-1.5 font-bold text-violet-300 mb-1">
                  <span className="w-5 h-5 rounded bg-violet-950 text-violet-300 flex items-center justify-center border border-violet-800 text-[11px]">Z</span>
                  <span>Pauli-Z (Phase Flip)</span>
                </div>
                <p className="text-[11px] font-sans text-slate-400">
                  Phase-flip gate. Leaves |0⟩ unchanged and maps |1⟩ to -|1⟩ (180° around the Z-axis).
                </p>
              </div>

              <div className="p-2.5 rounded-lg bg-slate-950/70 border border-emerald-900/40">
                <div className="flex items-center space-x-1.5 font-bold text-emerald-300 mb-1">
                  <span className="w-5 h-5 rounded bg-emerald-950 text-emerald-300 flex items-center justify-center border border-emerald-800 text-[11px]">Y</span>
                  <span>Pauli-Y</span>
                </div>
                <p className="text-[11px] font-sans text-slate-400">
                  Combined bit-flip and phase-flip. Rotates 180° around the Y-axis into imaginary amplitudes.
                </p>
              </div>

              <div className="p-2.5 rounded-lg bg-slate-950/70 border border-cyan-900/40">
                <div className="flex items-center space-x-1.5 font-bold text-cyan-300 mb-1">
                  <span className="w-5 h-5 rounded bg-cyan-950 text-cyan-300 flex items-center justify-center border border-cyan-800 text-[11px]">H</span>
                  <span>Hadamard</span>
                </div>
                <p className="text-[11px] font-sans text-slate-400">
                  Superposition builder. Maps |0⟩ to the equator state (|+⟩ = (|0⟩ + |1⟩)/√2) for a 50/50 probability split.
                </p>
              </div>
            </div>
            <p className="text-[11px] text-slate-400 font-sans">
              Need finer control? Use the <span className="font-mono text-slate-300">S</span> and <span className="font-mono text-slate-300">T</span> phase gates, or dial continuous rotation angles with <span className="font-mono text-amber-300">Rx(θ)</span>, <span className="font-mono text-emerald-300">Ry(θ)</span>, and <span className="font-mono text-violet-300">Rz(θ)</span>.
            </p>
          </div>

          {/* Section 4: For the Experts */}
          <div className="p-4 rounded-xl bg-slate-950 border border-slate-800/90 space-y-2">
            <div className="flex items-center space-x-2 text-cyan-400 font-mono font-semibold text-xs uppercase tracking-wider">
              <Cpu className="w-3.5 h-3.5 text-cyan-400" />
              <span>4. For the Experts</span>
            </div>
            <p className="text-slate-300">
              Under the hood, the engine simulates state evolution strictly through unitary group actions on a 2D complex Hilbert space (<span className="font-mono text-slate-200">U ∈ SU(2)</span>):
            </p>
            <ul className="space-y-1 text-[11px] text-slate-400 list-disc list-inside">
              <li>
                <strong>2 × 2 Unitary Transformations:</strong> Every gate is calculated via complex matrix multiplication: <span className="font-mono text-slate-300">|ψ′⟩ = U |ψ⟩</span>.
              </li>
              <li>
                <strong>Exact Bloch Coordinate Mapping:</strong> The spherical coordinates are derived from expectation values of Pauli matrices:
              </li>
            </ul>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 text-center font-mono text-[11px] my-1">
              <div className="p-1.5 rounded bg-slate-900 border border-slate-800 text-rose-300">
                x = 2 Re(α* β)
              </div>
              <div className="p-1.5 rounded bg-slate-900 border border-slate-800 text-emerald-300">
                y = 2 Im(α* β)
              </div>
              <div className="p-1.5 rounded bg-slate-900 border border-slate-800 text-violet-300">
                z = |α|² − |β|²
              </div>
            </div>
            <p className="text-[11px] text-slate-400 font-sans">
              Because global phase factors (<span className="font-mono text-slate-300">e^(iγ)</span>) are physically indistinguishable in projective Hilbert space (<span className="font-mono text-slate-300">ℂP¹ ≅ S²</span>), the visualizer naturally isolates the observable relative phase <span className="font-mono text-slate-300">φ</span> and polar angle <span className="font-mono text-slate-300">θ</span>.
            </p>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3.5 border-t border-slate-800/90 bg-slate-950/80 flex items-center justify-between">
          <span className="text-[11px] text-slate-500 font-mono hidden sm:inline-block">
            Open-Source Quantum Simulator
          </span>
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-mono text-xs font-bold transition shadow-lg shadow-cyan-900/30 w-full sm:w-auto"
          >
            Got It • Start Exploring
          </button>
        </div>
      </div>
    </div>
  );
};
