import React, { useState } from 'react';
import { Volume2, VolumeX, HelpCircle, Atom } from 'lucide-react';
import { quantumAudio } from '../quantum/simulator';
import { GuideModal } from './GuideModal';

interface HeaderProps {
  onReset: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onReset }) => {
  const [soundOn, setSoundOn] = useState<boolean>(true);
  const [showInfoModal, setShowInfoModal] = useState<boolean>(false);

  const toggleSound = () => {
    const nextState = !soundOn;
    setSoundOn(nextState);
    quantumAudio.setSoundEnabled(nextState);
  };

  return (
    <>
      <header className="w-full bg-[#070b14]/90 border-b border-slate-800/80 backdrop-blur-md sticky top-0 z-40 px-4 sm:px-6 py-3">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          {/* Logo & Project Identity */}
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-cyan-600 via-indigo-600 to-violet-600 p-0.5 shadow-[0_0_15px_rgba(6,182,212,0.35)] flex items-center justify-center">
              <div className="w-full h-full bg-[#070b14] rounded-[10px] flex items-center justify-center">
                <Atom className="w-5 h-5 text-cyan-400 animate-spin-slow" />
              </div>
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h1 className="text-base sm:text-lg font-bold font-mono tracking-tight text-slate-100">
                  Quantum State Visualizer
                </h1>
              </div>
              <p className="text-[11px] text-slate-400 font-sans hidden sm:block">
                Interactive Single-Qubit Simulator • Matrix Transformations & 3D Bloch Sphere
              </p>
            </div>
          </div>

          {/* Action Toolbar */}
          <div className="flex items-center space-x-2">
            <button
              onClick={toggleSound}
              className={`p-2 rounded-lg border transition text-xs font-mono flex items-center space-x-1.5 ${
                soundOn
                  ? 'bg-slate-900 border-slate-700 text-cyan-300 hover:border-cyan-500'
                  : 'bg-slate-900 border-slate-800 text-slate-500 hover:text-slate-300'
              }`}
              title={soundOn ? 'Mute Audio Synthesizer' : 'Unmute Audio Synthesizer'}
            >
              {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              <span className="hidden sm:inline-block text-[11px]">
                {soundOn ? 'Audio ON' : 'Audio OFF'}
              </span>
            </button>

            <button
              onClick={() => setShowInfoModal(true)}
              className="p-2 rounded-lg bg-slate-900 border border-slate-700 text-slate-300 hover:text-white hover:border-slate-600 transition text-xs font-mono flex items-center space-x-1"
              title="Project Info & Documentation"
            >
              <HelpCircle className="w-4 h-4 text-violet-400" />
              <span className="hidden sm:inline-block text-[11px]">Guide</span>
            </button>
          </div>
        </div>
      </header>

      {/* Modern Open-Source Guide Modal */}
      <GuideModal isOpen={showInfoModal} onClose={() => setShowInfoModal(false)} />
    </>
  );
};
