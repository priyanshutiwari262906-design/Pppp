import React from 'react';
import { MatchStats } from '../game/types';

interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onLobby: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({ onResume, onRestart, onLobby }) => (
  <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/65 p-4">
    <div className="hud-panel w-full max-w-[340px] p-6 rounded-sm flex flex-col gap-4 items-center text-center">
      <h2 className="font-display text-2xl font-bold tracking-wider text-white">Paused</h2>
      <div className="w-full flex flex-col gap-2">
        <button
          type="button"
          onClick={onResume}
          className="hud-panel-amber w-full py-2.5 font-display text-base font-bold text-slate-950 clip-slant-sm cursor-pointer"
        >
          Resume
        </button>
        <button
          type="button"
          onClick={onRestart}
          className="hud-panel w-full py-2.5 text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer rounded-xs"
        >
          Restart Match
        </button>
        <button
          type="button"
          onClick={onLobby}
          className="w-full py-2 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
        >
          Return to Lobby
        </button>
      </div>
    </div>
  </div>
);

interface MatchResultModalProps {
  stats: MatchStats;
  onPlayAgain: () => void;
  onLobby: () => void;
}

export const MatchResultModal: React.FC<MatchResultModalProps> = ({ stats, onPlayAgain, onLobby }) => (
  <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/70 p-4">
    <div className="hud-panel w-full max-w-[400px] p-6 rounded-sm flex flex-col gap-5 items-center text-center">
      <div className="flex flex-col gap-1">
        <span className="text-xs uppercase tracking-widest text-slate-300">
          {stats.mode === 'clash' ? `Clash Squad · ${stats.clashScore}` : `Rank #${stats.placement} / ${stats.totalPlayers}`}
        </span>
        <h2
          className={`font-display text-4xl font-bold tracking-wider ${
            stats.victory ? 'text-amber-300' : 'text-rose-400'
          }`}
        >
          {stats.victory ? 'BOOYAH!' : 'ELIMINATED'}
        </h2>
        <div className="text-xs font-semibold text-cyan-300 font-mono-num">
          {stats.tierName} · {stats.newRp} RP ({stats.rpDelta >= 0 ? `+${stats.rpDelta}` : stats.rpDelta})
        </div>
      </div>

      <div className="w-full grid grid-cols-3 gap-2">
        <div className="bg-slate-900/80 border border-white/10 p-3 rounded-xs">
          <div className="text-[10px] uppercase text-slate-400">Kills</div>
          <div className="font-display text-2xl font-bold text-white font-mono-num">{stats.kills}</div>
        </div>
        <div className="bg-slate-900/80 border border-white/10 p-3 rounded-xs">
          <div className="text-[10px] uppercase text-slate-400">Damage</div>
          <div className="font-display text-2xl font-bold text-amber-300 font-mono-num">{stats.damage}</div>
        </div>
        <div className="bg-slate-900/80 border border-white/10 p-3 rounded-xs">
          <div className="text-[10px] uppercase text-slate-400">Time</div>
          <div className="font-display text-2xl font-bold text-white font-mono-num">
            {Math.floor(stats.survivalSeconds / 60)}:{String(stats.survivalSeconds % 60).padStart(2, '0')}
          </div>
        </div>
      </div>

      <div className="w-full flex flex-col gap-2">
        <button
          type="button"
          data-start="true"
          onClick={onPlayAgain}
          className="hud-panel-amber w-full py-3 font-display text-base font-bold tracking-wider text-slate-950 clip-slant cursor-pointer"
        >
          Play Again
        </button>
        <button
          type="button"
          onClick={onLobby}
          className="w-full py-2 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
        >
          Return to Lobby
        </button>
      </div>
    </div>
  </div>
);
