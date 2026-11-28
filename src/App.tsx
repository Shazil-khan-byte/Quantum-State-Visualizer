import React, { useState, useCallback, useMemo, useEffect } from 'react';
import { Header } from './components/Header';
import { LeftControlPanel } from './components/panels/LeftControlPanel';
import { BlochSphere } from './components/bloch/BlochSphere';
import { RightStatePanel } from './components/panels/RightStatePanel';
import { BottomPanel } from './components/panels/BottomPanel';
import { LiveMatrixView } from './components/LiveMatrixView';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  RotateCcw,
  ArrowRight,
  FlaskConical,
  Info,
  BarChart3,
  Trophy,
  CheckCircle2,
  Lightbulb,
  Sparkles,
  BookOpen,
  X,
} from 'lucide-react';
import {
  QuantumStateVector,
  BlochCoordinates,
  GateDefinition,
  HistoryRecord,
} from './types/quantum';
import {
  calculateBlochCoordinates,
  applyMatrixToState,
} from './quantum/matrix';
import {
  STANDARD_BASIS_STATES,
  quantumAudio,
} from './quantum/simulator';
import { cOne, cZero, cAbs } from './quantum/complex';

interface StepSnapshot {
  gateSymbol: string | null;
  state: QuantumStateVector;
  blochCoords: BlochCoordinates;
}

interface ExperimentResults {
  count0: number;
  count1: number;
  hasRun: boolean;
  totalShots?: number;
  expProb0?: number;
  expProb1?: number;
  theoProb0?: number;
  theoProb1?: number;
  variance0?: number;
  variance1?: number;
}

interface ChallengeLevel {
  id: number;
  title: string;
  targetDescription: string;
  targetCoords: { x: number; y: number; z: number };
  hint: string;
}

const CHALLENGE_LEVELS: ChallengeLevel[] = [
  {
    id: 1,
    title: 'The Superposition',
    targetDescription: '|+⟩ state (blochCoords x = 1)',
    targetCoords: { x: 1, y: 0, z: 0 },
    hint: 'Apply a single fundamental gate to split the probability 50/50.',
  },
  {
    id: 2,
    title: 'The Phase Flip',
    targetDescription: '|-⟩ state (blochCoords x = -1)',
    targetCoords: { x: -1, y: 0, z: 0 },
    hint: 'Reach |+⟩, then flip its phase to the back of the sphere.',
  },
  {
    id: 3,
    title: 'The Complex State',
    targetDescription: '|i⟩ state (blochCoords y = 1)',
    targetCoords: { x: 0, y: 1, z: 0 },
    hint: 'Superposition first, then apply a 90-degree phase shift.',
  },
];

interface GuidedExperiment {
  id: number;
  title: string;
  objective: string;
  sequence: string[];
  expectedOutcome: string;
  mathematicalExplanation: string;
}

const GUIDED_EXPERIMENTS: GuidedExperiment[] = [
  {
    id: 1,
    title: 'Quantum Interference',
    objective: 'Demonstrate how probability amplitudes can cancel out. Sequence: H → Z → H.',
    sequence: ['H', 'Z', 'H'],
    expectedOutcome: 'Qubit returns to 100% |1⟩ excited state instead of |0⟩, proving phase matters.',
    mathematicalExplanation: 'The first H creates (|0⟩ + |1⟩)/√2. The Z gate flips the relative phase to (|0⟩ - |1⟩)/√2. The final H causes destructive interference for |0⟩ and constructive interference for |1⟩, producing strictly |1⟩.',
  },
  {
    id: 2,
    title: 'The Superposition Collapse',
    objective: 'Create a perfect 50/50 state and measure it across statistical samples.',
    sequence: ['H', 'Run 1000 shots'],
    expectedOutcome: 'Experimental variance drops, proving convergence to the Born Rule.',
    mathematicalExplanation: 'H transforms |0⟩ into equal amplitudes 1/√2. Large-sample statistical measurement shows the empirical probability converging cleanly toward the 50% Born Rule prediction.',
  },
];

interface StateInsight {
  classification: string;
  probabilitiesText: string;
  lastActionText: string;
}

/**
 * Translates the current quantum state vector and gate history into simple, human-readable insights.
 */
function generateStateInsight(
  currentState: QuantumStateVector,
  activePlaybackStep: number,
  gateHistory: string[]
): StateInsight {
  const alphaMag =
    typeof (currentState.alpha as any)?.magnitude === 'number'
      ? (currentState.alpha as any).magnitude
      : cAbs(currentState.alpha);
  const betaMag =
    typeof (currentState.beta as any)?.magnitude === 'number'
      ? (currentState.beta as any).magnitude
      : cAbs(currentState.beta);

  const prob0 = Math.min(100, Math.max(0, Math.pow(alphaMag, 2) * 100));
  const prob1 = Math.min(100, Math.max(0, Math.pow(betaMag, 2) * 100));

  // 1. State Identification
  let classification = '';
  if (alphaMag >= 0.999) {
    classification =
      'Ground Basis State |0⟩ (North Pole). The qubit is in a pure, deterministic state with 100% certainty of measuring 0.';
  } else if (betaMag >= 0.999) {
    classification =
      'Excited Basis State |1⟩ (South Pole). The qubit is in a pure, deterministic state with 100% certainty of measuring 1.';
  } else if (Math.abs(alphaMag - betaMag) < 0.05) {
    classification =
      'Equal Superposition (~0.707 amplitudes). The qubit exists simultaneously in both |0⟩ and |1⟩ with equal 50/50 probabilities, positioned directly on the Bloch sphere equator.';
  } else {
    classification = `Weighted Superposition. The qubit is in a coherent linear combination of basis states (|0⟩: ${alphaMag.toFixed(3)}, |1⟩: ${betaMag.toFixed(3)}).`;
  }

  // 2. Probabilities
  const probabilitiesText = `If measured right now under the Born rule, there is a ${prob0.toFixed(1)}% chance of collapsing to |0⟩ and a ${prob1.toFixed(1)}% chance of collapsing to |1⟩.`;

  // 3. Last Action
  let lastActionText = '';
  if (activePlaybackStep === 0 || gateHistory.length === 0) {
    lastActionText =
      'Initial state |0⟩ prepared before any quantum circuit operations.';
  } else {
    const rawGate = gateHistory[activePlaybackStep - 1] ?? '';
    const gateId = rawGate.toUpperCase().split('(')[0].trim();

    if (gateId === 'H') {
      lastActionText =
        'The last applied gate was Hadamard (H), which created an equal superposition by mapping a computational basis state onto the equator of the Bloch sphere.';
    } else if (gateId === 'X') {
      lastActionText =
        'The last applied gate was Pauli-X (NOT / Bit-Flip), which rotated the state by 180° (π radians) around the X axis, flipping the |0⟩ and |1⟩ amplitudes.';
    } else if (gateId === 'Y') {
      lastActionText =
        'The last applied gate was Pauli-Y, performing a combined bit-flip and phase-flip via a 180° rotation around the Y axis.';
    } else if (gateId === 'Z') {
      lastActionText =
        'The last applied gate was Pauli-Z (Phase-Flip), which rotated by 180° around the Z axis, flipping the relative quantum phase of |1⟩.';
    } else if (gateId === 'S') {
      lastActionText =
        'The last applied gate was S (Phase Gate), which introduced a 90° (π/2) relative phase shift around the Z axis.';
    } else if (gateId === 'T') {
      lastActionText =
        'The last applied gate was T (π/8 Gate), which introduced a 45° (π/4) relative phase shift around the Z axis.';
    } else if (rawGate.startsWith('M')) {
      lastActionText = `The last action was a Quantum Measurement, which collapsed the superposition into basis state ${rawGate}.`;
    } else {
      lastActionText = `The last applied gate was ${rawGate}, which transformed the qubit state vector.`;
    }
  }

  return {
    classification,
    probabilitiesText,
    lastActionText,
  };
}

export default function App() {
  // Initial Bloch Coordinates and State for |0⟩ ground state
  const initialCoords = useMemo(
    () => calculateBlochCoordinates({ alpha: cOne(), beta: cZero() }),
    []
  );

  // Linear array of applied gate symbols for horizontal circuit timeline
  const [gateHistory, setGateHistory] = useState<string[]>([]);

  // Sequential snapshots for every step: Step 0 is the base state, step 1..N after each gate
  const [stepSnapshots, setStepSnapshots] = useState<StepSnapshot[]>([
    {
      gateSymbol: null,
      state: { alpha: cOne(), beta: cZero() },
      blochCoords: initialCoords,
    },
  ]);

  // Timeline playback state
  const [activeStep, setActiveStep] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  // Quantum Measurement Experiment Lab State
  const [shots, setShots] = useState<number>(100);
  const [experimentResults, setExperimentResults] = useState<ExperimentResults>({
    count0: 0,
    count1: 0,
    hasRun: false,
  });

  // Active gate indicator for animation feedback
  const [activeGateId, setActiveGateId] = useState<string | null>(null);

  // Toggle state for Bloch trajectory rendering
  const [showTrajectory, setShowTrajectory] = useState<boolean>(true);

  // Full history log for operations records and audit
  const [history, setHistory] = useState<HistoryRecord[]>([]);

  // Educational Quantum Challenge Mode State
  const [challengeMode, setChallengeMode] = useState<boolean>(false);
  const [currentLevel, setCurrentLevel] = useState<number>(0);
  const [isLevelWon, setIsLevelWon] = useState<boolean>(false);
  const [showHint, setShowHint] = useState<boolean>(false);

  // Guided Quantum Experiments Mode State
  const [isGuidedMode, setIsGuidedMode] = useState<boolean>(false);
  const [activeExperiment, setActiveExperiment] = useState<number>(0);

  // Derived state vector, bloch coordinates, and trajectory calculated ONLY up to activeStep
  const activeSnapshot = useMemo<StepSnapshot>(() => {
    if (stepSnapshots.length === 0) {
      const defaultState = { alpha: cOne(), beta: cZero() };
      return {
        gateSymbol: null,
        state: defaultState,
        blochCoords: calculateBlochCoordinates(defaultState),
      };
    }
    const safeIdx = Math.max(0, Math.min(activeStep, stepSnapshots.length - 1));
    return stepSnapshots[safeIdx];
  }, [activeStep, stepSnapshots]);

  const currentState = activeSnapshot.state;
  const blochCoords = activeSnapshot.blochCoords;

  // Trajectory array containing ONLY coordinates up to activeStep
  const trajectory = useMemo<BlochCoordinates[]>(() => {
    const end = Math.min(activeStep + 1, stepSnapshots.length);
    return stepSnapshots.slice(0, end).map((snap) => snap.blochCoords);
  }, [activeStep, stepSnapshots]);

  // Currently displayed gate for Live Matrix View (the gate that produced activeStep)
  const lastAppliedGate = useMemo<string | null>(() => {
    if (activeStep <= 0) return null;
    return activeSnapshot.gateSymbol;
  }, [activeStep, activeSnapshot]);

  // Theoretical probability calculation for current state
  const theoreticalP0 = useMemo<number>(() => {
    const alphaMag =
      typeof (currentState.alpha as any)?.magnitude === 'number'
        ? (currentState.alpha as any).magnitude
        : cAbs(currentState.alpha);
    return Math.min(1, Math.max(0, Math.pow(alphaMag, 2)));
  }, [currentState.alpha]);

  const theoreticalP1 = useMemo<number>(() => {
    return Math.max(0, 1 - theoreticalP0);
  }, [theoreticalP0]);

  // Dynamic Natural Language Quantum State Insight
  const stateInsight = useMemo<StateInsight>(
    () => generateStateInsight(currentState, activeStep, gateHistory),
    [currentState, activeStep, gateHistory]
  );

  // Run statistical quantum measurement experiment (Born rule simulation)
  const runExperiment = useCallback(
    (numShots: number) => {
      const alphaMag =
        typeof (currentState.alpha as any)?.magnitude === 'number'
          ? (currentState.alpha as any).magnitude
          : cAbs(currentState.alpha);
      const prob0 = Math.min(1, Math.max(0, Math.pow(alphaMag, 2)));
      const prob1 = Math.max(0, 1 - prob0);

      let count0 = 0;
      let count1 = 0;

      for (let i = 0; i < numShots; i++) {
        if (Math.random() < prob0) {
          count0++;
        } else {
          count1++;
        }
      }

      const expP0 = count0 / numShots;
      const expP1 = count1 / numShots;
      const var0 = Math.abs(expP0 - prob0) * 100;
      const var1 = Math.abs(expP1 - prob1) * 100;

      setExperimentResults({
        count0,
        count1,
        hasRun: true,
        totalShots: numShots,
        expProb0: expP0,
        expProb1: expP1,
        theoProb0: prob0,
        theoProb1: prob1,
        variance0: var0,
        variance1: var1,
      });

      quantumAudio.playGateSound(660);
    },
    [currentState]
  );

  // Reset experimentResults.hasRun to false whenever activeStep or currentState changes
  useEffect(() => {
    setExperimentResults((prev) => (prev.hasRun ? { ...prev, hasRun: false } : prev));
  }, [activeStep, currentState]);

  // Playback timer: increments activeStep every 1000ms when isPlaying is true
  useEffect(() => {
    if (!isPlaying) return;

    if (activeStep >= gateHistory.length) {
      setIsPlaying(false);
      return;
    }

    const intervalId = setInterval(() => {
      setActiveStep((prev) => {
        const next = prev + 1;
        if (next >= gateHistory.length) {
          setIsPlaying(false);
        }

        // Trigger audio feedback for the stepped gate
        const gateSymbol = gateHistory[prev]?.toLowerCase();
        const freqMap: Record<string, number> = {
          h: 440,
          x: 587.33,
          y: 659.25,
          z: 783.99,
          s: 523.25,
          t: 698.46,
        };
        quantumAudio.playGateSound(freqMap[gateSymbol] || 493.88);

        return next;
      });
    }, 1000);

    return () => clearInterval(intervalId);
  }, [isPlaying, activeStep, gateHistory]);

  // Playback Handlers
  const handlePlayPause = useCallback(() => {
    if (gateHistory.length === 0) return;
    setIsPlaying((prev) => {
      // If reached the end, restart from step 0
      if (!prev && activeStep >= gateHistory.length) {
        setActiveStep(0);
        return true;
      }
      return !prev;
    });
  }, [activeStep, gateHistory.length]);

  const handleStepForward = useCallback(() => {
    setIsPlaying(false);
    setActiveStep((prev) => {
      if (prev >= gateHistory.length) return prev;
      const next = prev + 1;
      const gateSymbol = gateHistory[prev]?.toLowerCase();
      const freqMap: Record<string, number> = {
        h: 440,
        x: 587.33,
        y: 659.25,
        z: 783.99,
        s: 523.25,
        t: 698.46,
      };
      quantumAudio.playGateSound(freqMap[gateSymbol] || 493.88);
      return next;
    });
  }, [gateHistory]);

  const handleStepBackward = useCallback(() => {
    setIsPlaying(false);
    setActiveStep((prev) => {
      if (prev <= 0) return 0;
      quantumAudio.playGateSound(370);
      return prev - 1;
    });
  }, []);

  const handleReplay = useCallback(() => {
    setActiveStep(0);
    setIsPlaying(true);
    quantumAudio.playGateSound(520);
  }, []);

  // Handle Initial State Selection
  const handleSelectInitialState = useCallback(
    (stateKey: string, customState?: QuantumStateVector) => {
      let newState: QuantumStateVector;
      let label = stateKey;

      if (customState) {
        newState = customState;
        label = 'Custom (θ, φ)';
      } else if (STANDARD_BASIS_STATES[stateKey]) {
        newState = STANDARD_BASIS_STATES[stateKey].state;
        label = STANDARD_BASIS_STATES[stateKey].symbol;
      } else {
        newState = { alpha: cOne(), beta: cZero() };
        label = '|0⟩';
      }

      const nextBloch = calculateBlochCoordinates(newState);
      quantumAudio.playGateSound(520);

      const initialSnapshot: StepSnapshot = {
        gateSymbol: null,
        state: newState,
        blochCoords: nextBloch,
      };

      setStepSnapshots([initialSnapshot]);
      setGateHistory([]);
      setActiveStep(0);
      setIsPlaying(false);
      setExperimentResults((prev) => ({ ...prev, hasRun: false }));

      // Append initialization record
      setHistory((prev) => [
        ...prev,
        {
          id: `init-${Date.now()}`,
          timestamp: Date.now(),
          gateName: `Set Initial State ${label}`,
          gateSymbol: label,
          previousState: currentState,
          nextState: newState,
          blochCoords: nextBloch,
          description: `Initialized qubit to ${label}`,
        },
      ]);
    },
    [currentState]
  );

  // Handle Applying a Quantum Gate
  const handleApplyGate = useCallback(
    (gate: GateDefinition, param?: number) => {
      setActiveGateId(gate.id);
      setTimeout(() => setActiveGateId(null), 400);

      let matrix;
      if (typeof gate.matrix === 'function') {
        matrix = gate.matrix(param);
      } else {
        matrix = gate.matrix;
      }

      // Apply to state at activeStep (branching or appending)
      const baseSnapshot = stepSnapshots[activeStep] ?? stepSnapshots[stepSnapshots.length - 1];
      const nextState = applyMatrixToState(matrix, baseSnapshot.state);
      const nextBloch = calculateBlochCoordinates(nextState);

      // Audio feedback
      const freqMap: Record<string, number> = {
        h: 440,
        x: 587.33,
        y: 659.25,
        z: 783.99,
        s: 523.25,
        t: 698.46,
      };
      quantumAudio.playGateSound(freqMap[gate.id] || 493.88);

      const nextSnapshot: StepSnapshot = {
        gateSymbol: gate.symbol,
        state: nextState,
        blochCoords: nextBloch,
      };

      // Truncate future steps if branching from an earlier playback step, then append
      const newSnapshots = [...stepSnapshots.slice(0, activeStep + 1), nextSnapshot];
      const newGateHistory = [...gateHistory.slice(0, activeStep), gate.symbol];
      const newStep = activeStep + 1;

      setStepSnapshots(newSnapshots);
      setGateHistory(newGateHistory);
      setActiveStep(newStep);
      setIsPlaying(false);
      setExperimentResults((prev) => ({ ...prev, hasRun: false }));

      const paramStr = param !== undefined ? `(${(param * (180 / Math.PI)).toFixed(0)}°)` : '';
      setHistory((prev) => [
        ...prev,
        {
          id: `op-${Date.now()}`,
          timestamp: Date.now(),
          gateName: `${gate.name}${paramStr}`,
          gateSymbol: `${gate.symbol}${paramStr}`,
          parameter: param,
          previousState: baseSnapshot.state,
          nextState,
          blochCoords: nextBloch,
          description: gate.description,
        },
      ]);
    },
    [activeStep, stepSnapshots, gateHistory]
  );

  // Handle Wavefunction Collapse from Measurement
  const handleStateCollapsed = useCallback(
    (collapsedState: QuantumStateVector, outcome: '0' | '1') => {
      const nextBloch = calculateBlochCoordinates(collapsedState);
      const nextSnapshot: StepSnapshot = {
        gateSymbol: `M|${outcome}⟩`,
        state: collapsedState,
        blochCoords: nextBloch,
      };

      const newSnapshots = [...stepSnapshots.slice(0, activeStep + 1), nextSnapshot];
      const newGateHistory = [...gateHistory.slice(0, activeStep), `M|${outcome}⟩`];
      const newStep = activeStep + 1;

      setStepSnapshots(newSnapshots);
      setGateHistory(newGateHistory);
      setActiveStep(newStep);
      setIsPlaying(false);
      setExperimentResults((prev) => ({ ...prev, hasRun: false }));

      setHistory((prev) => [
        ...prev,
        {
          id: `measure-${Date.now()}`,
          timestamp: Date.now(),
          gateName: 'Born Measurement',
          gateSymbol: `M: |${outcome}⟩`,
          previousState: currentState,
          nextState: collapsedState,
          blochCoords: nextBloch,
          description: `Wavefunction collapsed into basis state |${outcome}⟩`,
        },
      ]);
    },
    [activeStep, stepSnapshots, gateHistory, currentState]
  );

  // Undo Last Gate
  const handleUndo = useCallback(() => {
    if (gateHistory.length === 0) return;
    setIsPlaying(false);
    const newGateHistory = gateHistory.slice(0, gateHistory.length - 1);
    const newSnapshots =
      stepSnapshots.length > 1
        ? stepSnapshots.slice(0, stepSnapshots.length - 1)
        : stepSnapshots;

    setGateHistory(newGateHistory);
    setStepSnapshots(newSnapshots);
    setActiveStep((prev) => Math.min(prev, newGateHistory.length));
    setExperimentResults((prev) => ({ ...prev, hasRun: false }));
    if (history.length > 0) {
      setHistory((prev) => prev.slice(0, prev.length - 1));
    }

    quantumAudio.playGateSound(370);
  }, [gateHistory, stepSnapshots, history]);

  // Reset to Ground State |0⟩
  const handleReset = useCallback(() => {
    const defaultState: QuantumStateVector = { alpha: cOne(), beta: cZero() };
    const initialSnapshot: StepSnapshot = {
      gateSymbol: null,
      state: defaultState,
      blochCoords: initialCoords,
    };
    setStepSnapshots([initialSnapshot]);
    setGateHistory([]);
    setActiveStep(0);
    setIsPlaying(false);
    setExperimentResults({ count0: 0, count1: 0, hasRun: false });
    quantumAudio.playGateSound(330);
  }, [initialCoords]);

  const handleClearHistory = useCallback(() => {
    setHistory([]);
    setGateHistory([]);
    const currentSnap = stepSnapshots[activeStep] ?? stepSnapshots[0];
    setStepSnapshots([
      {
        gateSymbol: null,
        state: currentSnap.state,
        blochCoords: currentSnap.blochCoords,
      },
    ]);
    setActiveStep(0);
    setIsPlaying(false);
    setExperimentResults((prev) => ({ ...prev, hasRun: false }));
  }, [activeStep, stepSnapshots]);

  // Quantum Challenge Win Condition Detection
  useEffect(() => {
    if (!challengeMode) return;
    const target = CHALLENGE_LEVELS[currentLevel]?.targetCoords;
    if (!target) return;

    const epsilon = 0.02;
    const matches =
      Math.abs(blochCoords.x - target.x) < epsilon &&
      Math.abs(blochCoords.y - target.y) < epsilon &&
      Math.abs(blochCoords.z - target.z) < epsilon;

    if (matches) {
      if (!isLevelWon) {
        setIsLevelWon(true);
        quantumAudio.playGateSound(659.25);
      }
    } else {
      setIsLevelWon(false);
    }
  }, [challengeMode, currentLevel, blochCoords.x, blochCoords.y, blochCoords.z, isLevelWon]);

  // Challenge Progression Handlers
  const handleNextLevel = useCallback(() => {
    if (currentLevel < CHALLENGE_LEVELS.length - 1) {
      setCurrentLevel((prev) => prev + 1);
      setIsLevelWon(false);
      setShowHint(false);
      handleReset();
    }
  }, [currentLevel, handleReset]);

  const handleSelectLevel = useCallback(
    (lvlIndex: number) => {
      setCurrentLevel(lvlIndex);
      setIsLevelWon(false);
      setShowHint(false);
      handleReset();
    },
    [handleReset]
  );

  return (
    <div className="min-h-screen bg-[#070b14] text-slate-100 flex flex-col font-sans selection:bg-cyan-500/30 selection:text-cyan-200">
      <Header onReset={handleReset} />

      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 space-y-5">
        {/* Main Top Header Toolbar with Guided Labs & Utility Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-800 backdrop-blur-md shadow-md">
          <div className="flex items-center space-x-2.5">
            <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 shadow-[0_0_8px_#06b6d4]"></span>
            <span className="text-xs font-mono font-bold tracking-wider uppercase text-slate-200">
              Single-Qubit State Space Visualizer
            </span>
            <span className="hidden sm:inline-block text-[11px] text-slate-500 font-mono">
              • Interactive Matrix & 3D Bloch Simulator
            </span>
          </div>

          <div className="flex items-center space-x-2">
            {/* Guided Labs Toggle Button */}
            <button
              onClick={() => setIsGuidedMode((prev) => !prev)}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold transition-all border flex items-center space-x-1.5 cursor-pointer shadow-sm ${
                isGuidedMode
                  ? 'bg-emerald-500/25 border-emerald-400 text-emerald-300 shadow-[0_0_12px_rgba(16,185,129,0.35)]'
                  : 'bg-slate-800 border-slate-700 text-slate-300 hover:border-emerald-500/50 hover:text-emerald-300'
              }`}
              title="Toggle Guided Quantum Experiments"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>{isGuidedMode ? 'Guided Labs: Active' : 'Guided Labs'}</span>
            </button>

            {/* Quick Reset */}
            <button
              onClick={handleReset}
              className="px-3 py-1.5 rounded-lg text-xs font-mono text-slate-300 hover:text-white bg-slate-800/80 border border-slate-700 hover:border-slate-600 transition flex items-center space-x-1 cursor-pointer"
              title="Reset state to ground |0⟩"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Reset |0⟩</span>
            </button>
          </div>
        </div>

        {/* Top 3-Panel Scientific Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left Panel: Initial State, Gate Controls & Circuit Timeline (Col 1-3 on Desktop) */}
          <div className="lg:col-span-3 flex flex-col space-y-4">
            {/* Challenge Mode Toggle Bar */}
            <div className="flex items-center justify-between p-3 rounded-xl bg-slate-900/80 border border-slate-800 shadow-md">
              <div className="flex items-center space-x-2.5">
                <div
                  className={`p-1.5 rounded-lg transition-colors ${
                    challengeMode
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  <Trophy className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-mono font-bold text-slate-200">
                    Challenge Mode
                  </div>
                  <div className="text-[10px] text-slate-400">
                    Interactive Gate Puzzles
                  </div>
                </div>
              </div>
              <button
                onClick={() => {
                  const next = !challengeMode;
                  setChallengeMode(next);
                  if (next) {
                    setIsLevelWon(false);
                    setShowHint(false);
                  }
                }}
                className={`px-3 py-1 rounded-lg text-xs font-mono font-semibold transition-all border cursor-pointer ${
                  challengeMode
                    ? 'bg-amber-500/25 border-amber-400 text-amber-300 shadow-[0_0_12px_rgba(245,158,11,0.35)]'
                    : 'bg-slate-800 border-slate-700 text-slate-300 hover:border-amber-500/50 hover:text-amber-300'
                }`}
              >
                {challengeMode ? 'ACTIVE' : 'START'}
              </button>
            </div>

            {/* When challengeMode is active: Display Challenge Card */}
            {challengeMode && (
              <div className="flex flex-col shrink-0 gap-2 p-4 rounded-xl border border-amber-500/50 bg-gradient-to-b from-amber-950/30 via-slate-900/90 to-slate-900/90 shadow-[0_0_20px_rgba(245,158,11,0.25)] text-slate-100 transition-all">
                {/* Header: Level Number and Level Selector Tabs */}
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-mono text-[11px] font-bold border border-amber-500/30 shrink-0">
                    LEVEL {currentLevel + 1} OF {CHALLENGE_LEVELS.length}
                  </span>
                  <div className="flex items-center space-x-1">
                    {CHALLENGE_LEVELS.map((_, idx) => (
                      <button
                        key={idx}
                        onClick={() => handleSelectLevel(idx)}
                        className={`w-6 h-6 rounded text-[11px] font-mono font-bold transition-all border cursor-pointer ${
                          currentLevel === idx
                            ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-[0_0_8px_rgba(245,158,11,0.4)]'
                            : 'bg-slate-800/80 text-slate-400 border-slate-700 hover:text-slate-200'
                        }`}
                        title={`Switch to Level ${idx + 1}`}
                      >
                        {idx + 1}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Level Title */}
                <h4 className="text-sm font-bold text-amber-200 font-mono tracking-wide">
                  {CHALLENGE_LEVELS[currentLevel].title}
                </h4>

                {/* Target State Description */}
                <div className="text-xs text-slate-300 bg-slate-950/60 border border-slate-800/80 rounded-lg p-2.5 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 text-[11px]">Target State:</span>
                    <span className="text-amber-300 font-mono font-bold text-xs">
                      {CHALLENGE_LEVELS[currentLevel].targetDescription}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                    <span>Target Coords:</span>
                    <span className="text-cyan-300 font-semibold">
                      x={CHALLENGE_LEVELS[currentLevel].targetCoords.x}, y={CHALLENGE_LEVELS[currentLevel].targetCoords.y}, z={CHALLENGE_LEVELS[currentLevel].targetCoords.z}
                    </span>
                  </div>
                </div>

                {/* Show Hint Button & Collapsible Hint Box */}
                <div className="flex flex-col gap-1.5 pt-0.5">
                  <button
                    onClick={() => setShowHint((prev) => !prev)}
                    className="flex items-center space-x-1.5 text-xs font-mono text-amber-400/90 hover:text-amber-300 transition-colors self-start cursor-pointer"
                  >
                    <Lightbulb className="w-3.5 h-3.5" />
                    <span>{showHint ? 'Hide Hint' : 'Show Hint'}</span>
                  </button>
                  {showHint && (
                    <div className="text-xs font-sans text-amber-200/90 bg-amber-950/40 border border-amber-800/40 rounded-lg p-2.5">
                      💡 {CHALLENGE_LEVELS[currentLevel].hint}
                    </div>
                  )}
                </div>

                {/* Success Banner when isLevelWon is true */}
                {isLevelWon && (
                  <div className="flex flex-col gap-2 p-3 mt-1 rounded-lg bg-emerald-950/80 border border-emerald-500/60 shadow-[0_0_15px_rgba(16,185,129,0.3)]">
                    <div className="flex items-center space-x-2 text-emerald-300 font-semibold text-xs font-mono">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>Level Complete! Target State Achieved!</span>
                    </div>

                    {currentLevel < CHALLENGE_LEVELS.length - 1 ? (
                      <button
                        onClick={handleNextLevel}
                        className="mt-1 w-full py-1.5 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-mono font-bold text-xs flex items-center justify-center space-x-1.5 transition-all shadow-md cursor-pointer"
                      >
                        <span>Next Level</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <div className="flex flex-col gap-2 mt-1">
                        <div className="text-xs font-bold text-amber-300 font-mono text-center">
                          🏆 Challenge Complete! Master of Single-Qubit States!
                        </div>
                        <button
                          onClick={() => handleSelectLevel(0)}
                          className="w-full py-1.5 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-mono font-bold text-xs flex items-center justify-center space-x-1.5 transition-all shadow-md cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Restart from Level 1</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <LeftControlPanel
              onSelectInitialState={handleSelectInitialState}
              onApplyGate={handleApplyGate}
              onReset={handleReset}
              onUndo={handleUndo}
              canUndo={gateHistory.length > 0}
              activeGateId={activeGateId}
            />

            {/* Interactive Circuit Timeline with Playback Controls */}
            <div className="w-full bg-slate-800/50 border border-slate-700 rounded-xl p-3 backdrop-blur-sm shadow-md">
              {/* Header with Title and Playback Toolbar */}
              <div className="flex flex-wrap items-center justify-between mb-2.5 gap-2">
                <div className="flex items-center space-x-2 shrink-0">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-slate-300 font-semibold">
                    Circuit Timeline
                  </span>
                  <span className="text-slate-500 text-[10px] font-mono">
                    {gateHistory.length > 0 ? `${activeStep}/${gateHistory.length}` : '0 ops'}
                  </span>
                </div>

                {/* Safe Flex Container for Playback Controls */}
                <div className="flex items-center space-x-1.5 shrink-0 overflow-x-auto hide-scrollbar whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden max-w-full">
                  {/* Replay */}
                  <button
                    onClick={handleReplay}
                    disabled={gateHistory.length === 0}
                    title="Replay from start"
                    className="p-1.5 rounded-md bg-slate-900/80 border border-slate-700/80 text-slate-300 hover:text-cyan-300 hover:border-cyan-500/50 disabled:opacity-30 disabled:hover:text-slate-300 disabled:hover:border-slate-700/80 disabled:cursor-not-allowed transition-all shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>

                  {/* Step Backward */}
                  <button
                    onClick={handleStepBackward}
                    disabled={activeStep === 0}
                    title="Step backward"
                    className="p-1.5 rounded-md bg-slate-900/80 border border-slate-700/80 text-slate-300 hover:text-cyan-300 hover:border-cyan-500/50 disabled:opacity-30 disabled:hover:text-slate-300 disabled:hover:border-slate-700/80 disabled:cursor-not-allowed transition-all shrink-0 cursor-pointer"
                  >
                    <SkipBack className="w-3.5 h-3.5" />
                  </button>

                  {/* Play / Pause */}
                  <button
                    onClick={handlePlayPause}
                    disabled={gateHistory.length === 0}
                    title={
                      isPlaying
                        ? 'Pause'
                        : activeStep >= gateHistory.length
                        ? 'Replay'
                        : 'Play timeline'
                    }
                    className={`px-2 py-1 rounded-md font-mono text-xs flex items-center space-x-1 border transition-all shrink-0 cursor-pointer ${
                      isPlaying
                        ? 'bg-cyan-500/25 border-cyan-400 text-cyan-300 shadow-[0_0_8px_rgba(6,182,212,0.35)]'
                        : 'bg-slate-900/80 border-slate-700/80 text-slate-300 hover:text-cyan-300 hover:border-cyan-500/50'
                    } disabled:opacity-30 disabled:cursor-not-allowed`}
                  >
                    {isPlaying ? (
                      <>
                        <Pause className="w-3 h-3 fill-current" />
                        <span className="text-[10px]">Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3 h-3 fill-current" />
                        <span className="text-[10px]">Play</span>
                      </>
                    )}
                  </button>

                  {/* Step Forward */}
                  <button
                    onClick={handleStepForward}
                    disabled={activeStep >= gateHistory.length}
                    title="Step forward"
                    className="p-1.5 rounded-md bg-slate-900/80 border border-slate-700/80 text-slate-300 hover:text-cyan-300 hover:border-cyan-500/50 disabled:opacity-30 disabled:hover:text-slate-300 disabled:hover:border-slate-700/80 disabled:cursor-not-allowed transition-all shrink-0 cursor-pointer"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Horizontal Timeline Sequence with Visible Scrollbar */}
              <div className="flex flex-nowrap items-center space-x-2.5 overflow-x-auto w-full pb-2 pt-1">
                {/* Initial Ground State Block (Step 0) */}
                <button
                  onClick={() => {
                    setIsPlaying(false);
                    setActiveStep(0);
                  }}
                  className={`shrink-0 flex items-center justify-center min-w-[42px] h-10 px-3 rounded-lg bg-violet-950/60 border font-mono font-bold text-sm transition-all select-none cursor-pointer ${
                    activeStep === 0
                      ? 'border-cyan-400 ring-2 ring-cyan-400 shadow-[0_0_10px_#22d3ee] text-cyan-200'
                      : 'border-violet-500/40 text-violet-200 hover:border-violet-400'
                  }`}
                  title="Step 0: Initial State |0⟩"
                >
                  |0⟩
                </button>

                {/* Gate Sequence Blocks */}
                {gateHistory.map((gate, index) => {
                  const stepIndex = index + 1;
                  const isActive = activeStep === stepIndex;
                  const isPastOrActive = stepIndex <= activeStep;
                  const upperGate = gate.toUpperCase();

                  const isHadamard = upperGate === 'H';
                  const isX = upperGate === 'X';
                  const isY = upperGate === 'Y';
                  const isZ = upperGate === 'Z';

                  const baseGateStyle = isHadamard
                    ? 'bg-cyan-950/60 border-cyan-500/40 text-cyan-300 shadow-[0_0_8px_rgba(6,182,212,0.15)]'
                    : isX
                    ? 'bg-rose-950/60 border-rose-500/40 text-rose-300 shadow-[0_0_8px_rgba(244,63,94,0.15)]'
                    : isY
                    ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300 shadow-[0_0_8px_rgba(168,85,247,0.15)]'
                    : isZ
                    ? 'bg-purple-950/60 border-purple-500/40 text-purple-300 shadow-[0_0_8px_rgba(168,85,247,0.15)]'
                    : 'bg-slate-900 border-slate-700 text-cyan-300';

                  const activeHighlight = isActive
                    ? 'ring-2 ring-cyan-400 shadow-[0_0_10px_#22d3ee] border-cyan-400 brightness-125 z-10'
                    : !isPastOrActive
                    ? 'opacity-40 hover:opacity-80'
                    : 'hover:border-cyan-400/60';

                  return (
                    <React.Fragment key={`${gate}-${index}`}>
                      {/* Arrow Connector */}
                      <div
                        className={`shrink-0 flex items-center transition-colors ${
                          isPastOrActive ? 'text-cyan-400' : 'text-slate-600'
                        }`}
                      >
                        <ArrowRight className="w-4 h-4" />
                      </div>

                      {/* Gate Block */}
                      <button
                        onClick={() => {
                          setIsPlaying(false);
                          setActiveStep(stepIndex);
                        }}
                        className={`shrink-0 flex items-center justify-center min-w-[42px] h-10 px-3 rounded-lg border font-mono font-bold text-sm transition-all select-none cursor-pointer ${baseGateStyle} ${activeHighlight}`}
                        title={`Step ${stepIndex}: ${gate} gate (click to jump)`}
                      >
                        {gate}
                      </button>
                    </React.Fragment>
                  );
                })}
              </div>
            </div>

            {/* Live Matrix View Component */}
            <LiveMatrixView currentGate={lastAppliedGate} />
          </div>

          {/* Centre Panel: 3D Bloch Sphere (Col 4-8 on Desktop) */}
          <div className="lg:col-span-5 flex flex-col min-h-[460px] sm:min-h-[500px]">
            <BlochSphere
              blochCoords={blochCoords}
              stateVector={currentState}
              isAnimating={activeGateId !== null}
              trajectory={trajectory}
              showTrajectory={showTrajectory}
              onToggleTrajectory={() => setShowTrajectory((prev) => !prev)}
            />
          </div>

          {/* Right Panel: Measurement Experiment Lab & State Vector (Col 9-12 on Desktop) */}
          <div className="lg:col-span-4 flex flex-col space-y-4 max-h-[860px] lg:overflow-y-auto pr-1">
            {/* Guided Quantum Experiment UI Card */}
            {isGuidedMode && (
              <div className="bg-emerald-900/20 border border-emerald-500/50 text-emerald-50 p-4 rounded-xl shrink-0 mb-4 flex flex-col gap-3">
                {/* Header: Experiment Index, Title & Close Button */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center space-x-2">
                    <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-mono text-[11px] font-bold shrink-0">
                      LAB {activeExperiment + 1} OF {GUIDED_EXPERIMENTS.length}
                    </span>
                    <h3 className="text-sm font-bold text-emerald-200 font-mono">
                      {GUIDED_EXPERIMENTS[activeExperiment].title}
                    </h3>
                  </div>

                  <button
                    onClick={() => setIsGuidedMode(false)}
                    className="p-1 rounded-md text-emerald-400 hover:text-white hover:bg-emerald-800/40 transition cursor-pointer shrink-0"
                    title="Close Guided Lab and return to sandbox"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Objective */}
                <div className="text-xs text-emerald-100/90 font-sans leading-relaxed">
                  <span className="text-emerald-300 font-mono font-semibold">Objective: </span>
                  {GUIDED_EXPERIMENTS[activeExperiment].objective}
                </div>

                {/* Recommended Sequence */}
                <div className="flex flex-col gap-1.5 pt-0.5">
                  <span className="text-[11px] font-mono text-emerald-300 font-semibold uppercase tracking-wider">
                    Recommended Sequence:
                  </span>
                  <div className="flex items-center flex-wrap gap-2">
                    {GUIDED_EXPERIMENTS[activeExperiment].sequence.map((step, idx) => (
                      <React.Fragment key={idx}>
                        {idx > 0 && (
                          <ArrowRight className="w-3.5 h-3.5 text-emerald-400/60 shrink-0" />
                        )}
                        <span className="px-2.5 py-1 rounded-md bg-emerald-950/90 border border-emerald-500/40 text-emerald-200 font-mono font-bold text-xs shadow-sm">
                          {step}
                        </span>
                      </React.Fragment>
                    ))}
                  </div>
                </div>

                {/* Expected Mathematical Outcome */}
                <div className="p-2.5 rounded-lg bg-emerald-950/60 border border-emerald-800/50 text-xs font-sans flex flex-col gap-1.5">
                  <span className="font-mono text-emerald-300 font-semibold text-[11px] uppercase tracking-wider">
                    Expected Mathematical Outcome:
                  </span>
                  <p className="text-emerald-100/90 leading-relaxed font-semibold">
                    {GUIDED_EXPERIMENTS[activeExperiment].expectedOutcome}
                  </p>
                  <p className="text-emerald-300/80 text-[11px] pt-1 border-t border-emerald-900/60 leading-normal">
                    {GUIDED_EXPERIMENTS[activeExperiment].mathematicalExplanation}
                  </p>
                </div>

                {/* Footer Switcher & Exit Link */}
                <div className="flex items-center justify-between pt-1 border-t border-emerald-800/40 text-xs">
                  <div className="flex items-center space-x-1.5">
                    {GUIDED_EXPERIMENTS.map((exp, idx) => (
                      <button
                        key={exp.id}
                        onClick={() => setActiveExperiment(idx)}
                        className={`px-2 py-0.5 rounded text-[11px] font-mono transition-all border cursor-pointer ${
                          activeExperiment === idx
                            ? 'bg-emerald-500 text-slate-950 font-bold border-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.3)]'
                            : 'bg-emerald-950/50 text-emerald-300 border-emerald-800/60 hover:bg-emerald-900/50'
                        }`}
                      >
                        Lab {idx + 1}
                      </button>
                    ))}
                  </div>

                  <button
                    onClick={() => setIsGuidedMode(false)}
                    className="text-[11px] font-mono text-emerald-300/80 hover:text-emerald-100 underline underline-offset-2 cursor-pointer"
                  >
                    Exit to Sandbox
                  </button>
                </div>
              </div>
            )}

            {/* Quantum Measurement Experiment Lab Panel */}
            <div className="p-4 rounded-xl bg-slate-900/90 border border-slate-800 shadow-xl flex flex-col space-y-3.5 backdrop-blur-sm">
              {/* Header */}
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <div className="p-1.5 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-cyan-400">
                    <FlaskConical className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs sm:text-sm font-bold tracking-wider text-slate-200 uppercase font-mono">
                      Measurement Lab
                    </h3>
                    <span className="text-[10px] font-mono text-slate-400">
                      Statistical Variance & Born Collapse
                    </span>
                  </div>
                </div>

                <div className="flex items-center space-x-1 px-2 py-0.5 rounded bg-slate-800/80 border border-slate-700 text-[10px] font-mono text-cyan-300">
                  <BarChart3 className="w-3 h-3 text-cyan-400 mr-0.5" />
                  <span>{shots.toLocaleString()} shots</span>
                </div>
              </div>

              {/* Shot Selection Toolbar */}
              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] font-mono text-slate-400">Shot Count:</span>
                <div className="flex space-x-1.5">
                  {[100, 1000, 10000].map((option) => (
                    <button
                      key={option}
                      onClick={() => setShots(option)}
                      className={`px-2.5 py-1 text-xs font-mono rounded-md border transition-all cursor-pointer ${
                        shots === option
                          ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300 shadow-[0_0_8px_rgba(6,182,212,0.3)] font-bold'
                          : 'bg-slate-800/80 border-slate-700 text-slate-400 hover:text-slate-200 hover:bg-slate-750'
                      }`}
                    >
                      {option.toLocaleString()}
                    </button>
                  ))}
                </div>
              </div>

              {/* Prominent Run Measurement Button */}
              <button
                onClick={() => runExperiment(shots)}
                className="w-full py-2.5 px-4 rounded-xl font-mono text-xs sm:text-sm font-bold transition flex items-center justify-center space-x-2 bg-gradient-to-r from-cyan-600 via-blue-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white shadow-[0_0_15px_rgba(6,182,212,0.3)] active:scale-[0.98] cursor-pointer"
              >
                <FlaskConical className="w-4 h-4" />
                <span>Run Measurement ({shots.toLocaleString()} Shots)</span>
              </button>

              {/* Experiment Results Grid */}
              {experimentResults.hasRun ? (
                <div className="space-y-2.5 pt-1">
                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                    <span>Experiment Sampling Results:</span>
                    <span className="text-emerald-400 font-semibold text-[10px]">Active State Sampled</span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    {/* Outcome |0⟩ Card */}
                    <div className="p-3 rounded-xl bg-slate-950/90 border border-violet-500/40 font-mono shadow-sm">
                      <div className="flex items-center justify-between text-xs text-violet-300 font-bold mb-1">
                        <span>|0⟩ Ground</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-violet-950/80 border border-violet-800/60 font-semibold">
                          {experimentResults.count0.toLocaleString()}
                        </span>
                      </div>
                      <div className="space-y-1 text-[11px] pt-1">
                        <div className="flex justify-between text-slate-300">
                          <span className="text-slate-500">Exp:</span>
                          <span className="text-violet-300 font-semibold">
                            {((experimentResults.expProb0 ?? 0) * 100).toFixed(1)}%
                          </span>
                        </div>
                        <div className="flex justify-between text-slate-300">
                          <span className="text-slate-500">Theo:</span>
                          <span className="text-slate-400">
                            {((experimentResults.theoProb0 ?? 0) * 100).toFixed(1)}%
                          </span>
                        </div>
                        <div className="flex justify-between text-slate-300 pt-1 border-t border-slate-900">
                          <span className="text-slate-500">Variance:</span>
                          <span
                            className={
                              (experimentResults.variance0 ?? 0) < 2
                                ? 'text-emerald-400 font-semibold'
                                : 'text-amber-400 font-semibold'
                            }
                          >
                            {(experimentResults.variance0 ?? 0).toFixed(2)}%
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Outcome |1⟩ Card */}
                    <div className="p-3 rounded-xl bg-slate-950/90 border border-rose-500/40 font-mono shadow-sm">
                      <div className="flex items-center justify-between text-xs text-rose-300 font-bold mb-1">
                        <span>|1⟩ Excited</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-950/80 border border-rose-800/60 font-semibold">
                          {experimentResults.count1.toLocaleString()}
                        </span>
                      </div>
                      <div className="space-y-1 text-[11px] pt-1">
                        <div className="flex justify-between text-slate-300">
                          <span className="text-slate-500">Exp:</span>
                          <span className="text-rose-300 font-semibold">
                            {((experimentResults.expProb1 ?? 0) * 100).toFixed(1)}%
                          </span>
                        </div>
                        <div className="flex justify-between text-slate-300">
                          <span className="text-slate-500">Theo:</span>
                          <span className="text-slate-400">
                            {((experimentResults.theoProb1 ?? 0) * 100).toFixed(1)}%
                          </span>
                        </div>
                        <div className="flex justify-between text-slate-300 pt-1 border-t border-slate-900">
                          <span className="text-slate-500">Variance:</span>
                          <span
                            className={
                              (experimentResults.variance1 ?? 0) < 2
                                ? 'text-emerald-400 font-semibold'
                                : 'text-amber-400 font-semibold'
                            }
                          >
                            {(experimentResults.variance1 ?? 0).toFixed(2)}%
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-2.5 rounded-lg bg-slate-950/60 border border-slate-800/80 text-center text-[11px] font-mono text-slate-400">
                  Select shot count and click &quot;Run Measurement&quot; to test statistical convergence.
                </div>
              )}

              {/* Educational Variance Info Box */}
              <div className="p-2.5 rounded-lg bg-slate-950/80 border border-slate-800/90 flex items-start space-x-2 text-[11px] font-sans text-slate-400">
                <Info className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
                <span>
                  Due to the probabilistic nature of quantum mechanics (Born Rule), finite measurements introduce statistical variance. Higher shot counts converge closer to theoretical probabilities.
                </span>
              </div>
            </div>

            {/* State Vector & Wavefunction Details */}
            <RightStatePanel
              stateVector={currentState}
              blochCoords={blochCoords}
              onStateCollapsed={handleStateCollapsed}
            />

            {/* Intelligent Quantum Insight / State Analysis Panel */}
            <div className="p-4 rounded-xl bg-indigo-950/30 border border-indigo-500/40 text-indigo-100 text-sm shadow-inner backdrop-blur-sm flex flex-col space-y-3 shrink-0">
              {/* Header */}
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <div className="p-1.5 rounded-lg bg-indigo-500/20 border border-indigo-400/30 text-indigo-300">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs sm:text-sm font-bold tracking-wider text-indigo-200 uppercase font-mono">
                      Quantum Insight
                    </h3>
                    <span className="text-[10px] font-mono text-indigo-300/70">
                      Natural Language State Translation
                    </span>
                  </div>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-indigo-900/60 border border-indigo-700/60 text-indigo-300">
                  Step {activeStep}
                </span>
              </div>

              {/* Dynamic Insights Content */}
              <div className="flex flex-col space-y-2 text-xs">
                {/* 1. State Identification */}
                <div className="p-2.5 rounded-lg bg-slate-950/60 border border-indigo-900/60">
                  <span className="text-indigo-400 font-mono font-semibold block mb-0.5 text-[11px] uppercase tracking-wider">
                    • State Classification
                  </span>
                  <p className="text-indigo-100/90 leading-relaxed font-sans">
                    {stateInsight.classification}
                  </p>
                </div>

                {/* 2. Measurement Probabilities */}
                <div className="p-2.5 rounded-lg bg-slate-950/60 border border-indigo-900/60">
                  <span className="text-cyan-400 font-mono font-semibold block mb-0.5 text-[11px] uppercase tracking-wider">
                    • Measurement Probabilities
                  </span>
                  <p className="text-indigo-100/90 leading-relaxed font-sans">
                    {stateInsight.probabilitiesText}
                  </p>
                </div>

                {/* 3. Last Action Effect */}
                <div className="p-2.5 rounded-lg bg-slate-950/60 border border-indigo-900/60">
                  <span className="text-amber-400 font-mono font-semibold block mb-0.5 text-[11px] uppercase tracking-wider">
                    • Last Operation Impact
                  </span>
                  <p className="text-indigo-100/90 leading-relaxed font-sans">
                    {stateInsight.lastActionText}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Lower Section: Operation History & Guided Learning Lab */}
        <section className="w-full">
          <BottomPanel
            history={history}
            currentState={currentState}
            blochCoords={blochCoords}
            onSelectInitialState={handleSelectInitialState}
            onApplyGate={handleApplyGate}
            onReset={handleReset}
            onClearHistory={handleClearHistory}
          />
        </section>
      </main>

      {/* Footer */}
      <footer className="w-full border-t border-slate-900 bg-[#050810] py-3 text-center text-xs font-mono text-slate-400">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-1">
          <span>Quantum State Visualizer</span>
          <span>Single-Qubit State Space • Unitary Transformations • Bloch Representation</span>
        </div>
      </footer>
    </div>
  );
}
