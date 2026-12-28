/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import { BattleRoyaleEngine } from './game/engine';
import { loadProfile, saveProfile } from './game/storage';
import { GameMode, HudSnapshot, MatchStats, PlayerProfile } from './game/types';
import { TitleLobby } from './components/TitleLobby';
import { GameHud } from './components/GameHud';
import { MatchResultModal, PauseModal } from './components/Modals';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BattleRoyaleEngine | null>(null);

  const [profile, setProfile] = useState<PlayerProfile>(() => loadProfile());
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [result, setResult] = useState<MatchStats | null>(null);
  const [mode, setMode] = useState<GameMode>('br');
  const [showTouchControls, setShowTouchControls] = useState(true);

  const profileRef = useRef(profile);
  profileRef.current = profile;

  useEffect(() => {
    if (!mountRef.current) return;
    const engine = new BattleRoyaleEngine(mountRef.current, profileRef.current, {
      onHudUpdate: (snap) => setHud(snap),
      onMatchEnd: (stats) => {
        setResult(stats);
        setProfile((prev) => {
          const updated: PlayerProfile = {
            ...prev,
            rp: stats.newRp,
            wins: prev.wins + (stats.victory ? 1 : 0),
            matches: prev.matches + 1,
            kills: prev.kills + stats.kills,
            bestDamage: Math.max(prev.bestDamage, stats.damage),
          };
          saveProfile(updated);
          return updated;
        });
      },
    });
    engineRef.current = engine;

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      const m = params.get('mode') === 'clash' ? 'clash' : 'br';
      setMode(m);
      engine.startMatch(m);
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleProfileChange = (next: PlayerProfile) => {
    setProfile(next);
    saveProfile(next);
    engineRef.current?.updateProfile(next);
  };

  const handleModeChange = (m: GameMode) => {
    setMode(m);
    engineRef.current?.setMode(m);
  };

  const handleStart = () => {
    setResult(null);
    engineRef.current?.startMatch(mode);
  };

  const handleToggleMute = () => {
    const next = { ...profile, muted: !profile.muted };
    handleProfileChange(next);
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0b1320]">
      {/* Isolated WebGL canvas mount container */}
      <div
        ref={mountRef}
        data-testid="game-canvas"
        className="w-full h-full"
      />

      {hud?.screen === 'title' && (
        <TitleLobby
          profile={profile}
          mode={mode}
          emoteLabel={hud.emoteLabel}
          onModeChange={handleModeChange}
          onStart={handleStart}
          onProfileChange={handleProfileChange}
          onEmote={(id) => engineRef.current?.triggerEmote(id)}
        />
      )}

      {(hud?.screen === 'playing' || hud?.screen === 'paused') && (
        <GameHud
          hud={hud}
          muted={profile.muted}
          showTouchControls={showTouchControls}
          onToggleTouchControls={() => setShowTouchControls((v) => !v)}
          onToggleMute={handleToggleMute}
          onPause={() => engineRef.current?.togglePause()}
          onRestart={() => {
            setResult(null);
            engineRef.current?.startMatch(hud.mode);
          }}
          onJumpAircraft={() => engineRef.current?.ejectFromAircraft()}
          onTouchMove={(dx, dy) => engineRef.current?.setTouchMove(dx, dy)}
          onLookDelta={(dx, dy) => engineRef.current?.addLookDelta(dx, dy)}
          onFire={(active) => engineRef.current?.setTouchFire(active)}
          onToggleAds={() => engineRef.current?.toggleAds()}
          onJump={() => engineRef.current?.triggerJump()}
          onCrouch={() => engineRef.current?.toggleCrouch()}
          onProne={() => engineRef.current?.toggleProne()}
          onReload={() => engineRef.current?.triggerReload()}
          onSelectSlot={(idx) => engineRef.current?.selectSlot(idx)}
          onGlooTap={() => engineRef.current?.deployGlooWall()}
          onGlooPreviewStart={() => engineRef.current?.startGlooPreview()}
          onGlooPreviewRelease={() => engineRef.current?.releaseGlooDeploy()}
          onGlooPreviewCancel={() => engineRef.current?.cancelGlooPreview()}
          onToggleSmartBlock={() => engineRef.current?.toggleSmartBlock()}
          onSkill={() => engineRef.current?.activateSkill()}
          onHeal={() => engineRef.current?.useMedkit()}
          onGrenade={() => engineRef.current?.throwGrenade()}
          onToggleRadial={(open) => engineRef.current?.setRadialOpen(open)}
          onBuyClash={(item) => engineRef.current?.buyClashItem(item)}
          onSkipBuy={() => engineRef.current?.skipBuyPhase()}
        />
      )}

      {hud?.screen === 'paused' && (
        <PauseModal
          onResume={() => engineRef.current?.togglePause()}
          onRestart={() => {
            setResult(null);
            engineRef.current?.startMatch(hud.mode);
          }}
          onLobby={() => {
            setResult(null);
            engineRef.current?.returnToLobby();
          }}
        />
      )}

      {hud?.screen === 'gameover' && result && (
        <MatchResultModal
          stats={result}
          onPlayAgain={handleStart}
          onLobby={() => {
            setResult(null);
            engineRef.current?.returnToLobby();
          }}
        />
      )}
    </div>
  );
}
