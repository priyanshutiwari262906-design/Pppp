import React, { useEffect, useRef } from 'react';
import {
  CHARACTERS,
  HudSnapshot,
  ISLAND_POIS,
  WEAPONS,
  WeaponId,
} from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  muted: boolean;
  showTouchControls: boolean;
  onToggleTouchControls: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onRestart: () => void;
  onJumpAircraft: () => void;
  onTouchMove: (dx: number, dy: number) => void;
  onLookDelta: (dx: number, dy: number) => void;
  onFire: (active: boolean) => void;
  onToggleAds: () => void;
  onJump: () => void;
  onCrouch: () => void;
  onProne: () => void;
  onReload: () => void;
  onSelectSlot: (idx: number) => void;
  onGlooTap: () => void;
  onGlooPreviewStart: () => void;
  onGlooPreviewRelease: () => void;
  onGlooPreviewCancel: () => void;
  onToggleSmartBlock: () => void;
  onSkill: () => void;
  onHeal: () => void;
  onGrenade: () => void;
  onToggleRadial: (open: boolean) => void;
  onBuyClash: (item: WeaponId | 'gloo' | 'armor' | 'medkit' | 'grenade') => void;
  onSkipBuy: () => void;
}

const BUY_ITEMS: { id: WeaponId | 'gloo' | 'armor' | 'medkit' | 'grenade'; label: string; cost: number; tag: string }[] = [
  { id: 'mp40', label: 'MP40 SMG', cost: 1000, tag: 'Rapid' },
  { id: 'm4a1', label: 'M4A1 AR', cost: 1200, tag: 'Balanced' },
  { id: 'm1887', label: 'M1887', cost: 1400, tag: 'Shotgun' },
  { id: 'awm', label: 'AWM', cost: 1900, tag: 'Sniper' },
  { id: 'gloo', label: 'Gloo x2', cost: 300, tag: 'Cover' },
  { id: 'armor', label: 'Vest+Helm', cost: 400, tag: 'Armor' },
  { id: 'medkit', label: 'Medkit', cost: 250, tag: 'Heal' },
  { id: 'grenade', label: 'Frag', cost: 300, tag: 'Blast' },
];

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  muted,
  showTouchControls,
  onToggleTouchControls,
  onToggleMute,
  onPause,
  onRestart,
  onJumpAircraft,
  onTouchMove,
  onLookDelta,
  onFire,
  onToggleAds,
  onJump,
  onCrouch,
  onProne,
  onReload,
  onSelectSlot,
  onGlooTap,
  onGlooPreviewStart,
  onGlooPreviewRelease,
  onGlooPreviewCancel,
  onToggleSmartBlock,
  onSkill,
  onHeal,
  onGrenade,
  onToggleRadial,
  onBuyClash,
  onSkipBuy,
}) => {
  const miniCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const joyKnobRef = useRef<HTMLDivElement | null>(null);
  const joyPointerId = useRef<number | null>(null);
  const lookPointerId = useRef<number | null>(null);
  const lastLookPos = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const glooHoldTimer = useRef<number | null>(null);
  const glooDidPreview = useRef(false);

  const charDef = CHARACTERS.find((c) => c.id === hud.characterId) ?? CHARACTERS[0];
  const activeSlot = hud.slots[hud.activeSlot];
  const activeDef = activeSlot ? WEAPONS[activeSlot.id] : null;

  // Render real-time tactical minimap with terrain, POIs, shrinking zone, gunfire & radar pings
  useEffect(() => {
    const canvas = miniCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const s = canvas.width;
    const halfWorld = hud.worldSize;
    const toMapX = (wx: number) => ((wx + halfWorld) / (halfWorld * 2)) * s;
    const toMapY = (wz: number) => ((wz + halfWorld) / (halfWorld * 2)) * s;

    ctx.clearRect(0, 0, s, s);
    // Ocean + island base
    ctx.fillStyle = '#0c4a6e';
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = hud.mode === 'clash' ? '#475569' : '#3f6e49';
    if (hud.mode === 'clash') {
      ctx.fillRect(4, 4, s - 8, s - 8);
    } else {
      ctx.beginPath();
      ctx.arc(s / 2, s / 2, s * 0.45, 0, Math.PI * 2);
      ctx.fill();
      // Roads cross
      ctx.strokeStyle = 'rgba(226,232,240,0.28)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(s / 2, s * 0.14);
      ctx.lineTo(s / 2, s * 0.86);
      ctx.moveTo(s * 0.14, s * 0.56);
      ctx.lineTo(s * 0.86, s * 0.56);
      ctx.stroke();
      // POI dots
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.font = 'bold 7px Outfit, sans-serif';
      for (const poi of ISLAND_POIS) {
        const px = toMapX(poi.x);
        const py = toMapY(poi.z);
        ctx.fillRect(px - 2, py - 2, 4, 4);
      }
    }

    // Current safe zone blue ring
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(toMapX(hud.zone.centerX), toMapY(hud.zone.centerZ), (hud.zone.currentRadius / (halfWorld * 2)) * s, 0, Math.PI * 2);
    ctx.stroke();

    // Next safe zone white dashed ring
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(toMapX(hud.zone.targetX), toMapY(hud.zone.targetZ), (hud.zone.targetRadius / (halfWorld * 2)) * s, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Gunfire, radar, ally blips
    for (const b of hud.minimapBlips) {
      const bx = toMapX(b.x);
      const by = toMapY(b.z);
      ctx.fillStyle = b.kind === 'ally' ? '#22c55e' : b.kind === 'radar' ? '#f43f5e' : '#f97316';
      ctx.beginPath();
      ctx.arc(bx, by, b.kind === 'gunfire' ? 3.2 : 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player chevron arrow
    const px = toMapX(hud.playerX);
    const py = toMapY(hud.playerZ);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-hud.playerYaw);
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(3.5, 4);
    ctx.lineTo(-3.5, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }, [hud]);

  // === Virtual Joystick handlers ===
  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    joyPointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateJoy(e.clientX, e.clientY);
  };
  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    updateJoy(e.clientX, e.clientY);
  };
  const handleJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    joyPointerId.current = null;
    onTouchMove(0, 0);
    if (joyKnobRef.current) joyKnobRef.current.style.transform = 'translate(-50%, -50%)';
  };
  const updateJoy = (cx: number, cy: number) => {
    const base = joyBaseRef.current;
    if (!base) return;
    const rect = base.getBoundingClientRect();
    const ox = rect.left + rect.width / 2;
    const oy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.42;
    let dx = cx - ox;
    let dy = cy - oy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    onTouchMove(dx / maxR, -dy / maxR);
    if (joyKnobRef.current) {
      joyKnobRef.current.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    }
  };

  // === Right-half swipe-to-aim touch zone ===
  const handleLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'touch') return;
    lookPointerId.current = e.pointerId;
    lastLookPos.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    const dx = e.clientX - lastLookPos.current.x;
    const dy = e.clientY - lastLookPos.current.y;
    lastLookPos.current = { x: e.clientX, y: e.clientY };
    onLookDelta(dx * 1.4, dy * 1.2);
  };
  const handleLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current === e.pointerId) lookPointerId.current = null;
  };

  // === Instant Tap vs Hold-to-Preview Gloo-Wall Button ===
  const handleGlooDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    glooDidPreview.current = false;
    glooHoldTimer.current = window.setTimeout(() => {
      glooDidPreview.current = true;
      onGlooPreviewStart();
    }, 170);
  };
  const handleGlooUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (glooHoldTimer.current !== null) {
      clearTimeout(glooHoldTimer.current);
      glooHoldTimer.current = null;
    }
    if (glooDidPreview.current) {
      onGlooPreviewRelease();
    } else {
      onGlooTap();
    }
  };
  const handleGlooCancel = () => {
    if (glooHoldTimer.current !== null) {
      clearTimeout(glooHoldTimer.current);
      glooHoldTimer.current = null;
    }
    onGlooPreviewCancel();
  };

  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const hpGhostPct = Math.max(hpPct, Math.min(100, (hud.hpGhost / hud.maxHp) * 100));
  const glooReady = hud.glooCount > 0 && hud.glooCooldown <= 0 && hud.phase === 'combat';
  const glooCdPct = hud.glooMaxCooldown > 0 ? Math.min(1, hud.glooCooldown / hud.glooMaxCooldown) : 0;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none overflow-hidden">
      {/* Low-HP & Outside-Zone Peripheral Vignette */}
      {(hud.hp < 65 || hud.zone.outsideWarning) && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: hud.zone.outsideWarning
              ? 'inset 0 0 90px rgba(14, 165, 233, 0.55)'
              : 'inset 0 0 85px rgba(239, 68, 68, 0.55)',
          }}
        />
      )}

      {/* Touch Aim Zone (right half, only active on touch) */}
      {showTouchControls && (
        <div
          className="fixed inset-y-0 right-0 w-1/2 pointer-events-auto"
          style={{ touchAction: 'none' }}
          onPointerDown={handleLookDown}
          onPointerMove={handleLookMove}
          onPointerUp={handleLookUp}
          onPointerCancel={handleLookUp}
        />
      )}

      {/* Projected 3D Damage Numbers */}
      {hud.damageNumbers.map((dn) => (
        <div
          key={dn.id}
          className="fixed pointer-events-none font-display font-bold hud-text-shadow"
          style={{
            left: dn.x,
            top: dn.y,
            opacity: dn.alpha,
            transform: 'translate(-50%, -50%)',
            color: dn.shield ? '#7dd3fc' : dn.headshot ? '#facc15' : '#ffffff',
            fontSize: dn.headshot ? '22px' : '16px',
          }}
        >
          {dn.amount}
        </div>
      ))}

      {/* Center Crosshair + Hit Marker + Directional Damage/Gunfire Arcs */}
      {hud.phase === 'combat' && (
        <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none">
          <div className="relative w-10 h-10 flex items-center justify-center">
            <div className={`w-1.5 h-1.5 rounded-full ${hud.ads ? 'bg-amber-300' : 'bg-white'}`} />
            <span className={`absolute top-0.5 w-0.5 ${hud.ads ? 'h-3' : 'h-2'} bg-white/90`} />
            <span className={`absolute bottom-0.5 w-0.5 ${hud.ads ? 'h-3' : 'h-2'} bg-white/90`} />
            <span className={`absolute left-0.5 h-0.5 ${hud.ads ? 'w-3' : 'w-2'} bg-white/90`} />
            <span className={`absolute right-0.5 h-0.5 ${hud.ads ? 'w-3' : 'w-2'} bg-white/90`} />
            {hud.hitMarker !== 'none' && (
              <svg viewBox="0 0 28 28" className="absolute w-7 h-7">
                <g
                  stroke={hud.hitMarker === 'kill' ? '#ef4444' : hud.hitMarker === 'head' ? '#facc15' : '#ffffff'}
                  strokeWidth="2.6"
                  strokeLinecap="round"
                >
                  <line x1="4" y1="4" x2="10" y2="10" />
                  <line x1="24" y1="4" x2="18" y2="10" />
                  <line x1="4" y1="24" x2="10" y2="18" />
                  <line x1="24" y1="24" x2="18" y2="18" />
                </g>
              </svg>
            )}
          </div>
          {/* Directional gunfire / damage indicator ticks */}
          {hud.cues.map((c) => (
            <div
              key={c.id}
              className="fixed left-1/2 top-1/2 w-24 h-24 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
              style={{ transform: `translate(-50%, -50%) rotate(${(c.angle * 180) / Math.PI}deg)`, opacity: c.alpha }}
            >
              <div
                className="mx-auto w-5 h-1.5 rounded-full"
                style={{ background: c.kind === 'damage' ? '#ef4444' : '#fb923c' }}
              />
            </div>
          ))}
        </div>
      )}

      {/* === Top-Left Cluster: Real Minimap & Zone Timer === */}
      <div className="fixed top-3 left-3 flex flex-col sm:flex-row items-start gap-1.5 sm:gap-2.5">
        <div className="hud-panel p-1 rounded-sm">
          <canvas ref={miniCanvasRef} width={96} height={96} className="w-[74px] h-[74px] sm:w-[96px] sm:h-[96px] block rounded-xs" />
        </div>
        <div className="flex flex-col gap-1">
          <div className="hud-panel px-2 sm:px-2.5 py-1 text-xs flex items-center gap-1.5 sm:gap-2 rounded-xs">
            <span className="text-[10px] uppercase tracking-wider text-cyan-300">
              {hud.zone.shrinking ? 'Shrink' : `Z${hud.zone.phase}`}
            </span>
            <span className="font-mono-num font-bold text-white">
              {Math.max(0, Math.ceil(hud.zone.timer))}s
            </span>
          </div>
          {hud.zone.outsideWarning && (
            <div className="px-2 py-0.5 bg-sky-600/90 text-[10px] sm:text-[11px] font-bold text-white rounded-xs">
              Outside Zone
            </div>
          )}
          {hud.glooBlockedDamage > 0 && (
            <div className="hud-panel px-2 py-0.5 text-[10px] sm:text-[11px] text-cyan-200 font-mono-num rounded-xs">
              Blocked {hud.glooBlockedDamage}
            </div>
          )}
        </div>
      </div>

      {/* === Top-Right Cluster: Alive / Kills / Clash Score + Utility Icons === */}
      <div className="fixed top-3 right-3 flex flex-col items-end gap-2">
        <div className="flex flex-col sm:flex-row items-end sm:items-center gap-1.5">
          {hud.mode === 'clash' ? (
            <div className="hud-panel px-3 py-1.5 flex items-center gap-3 clip-slant-sm">
              <div className="flex flex-col items-center leading-none">
                <span className="text-[9px] uppercase text-cyan-300">Ally</span>
                <span className="font-display text-lg font-bold text-white font-mono-num">{hud.clashAllyWins}</span>
              </div>
              <span className="text-slate-400 text-xs">R{hud.clashRound}</span>
              <div className="flex flex-col items-center leading-none">
                <span className="text-[9px] uppercase text-rose-400">Enemy</span>
                <span className="font-display text-lg font-bold text-white font-mono-num">{hud.clashEnemyWins}</span>
              </div>
            </div>
          ) : (
            <div className="hud-panel px-3 py-1.5 flex items-center gap-3 clip-slant-sm">
              <div className="flex items-baseline gap-1.5">
                <span className="text-[10px] uppercase text-slate-300">Alive</span>
                <span className="font-display text-lg font-bold text-white font-mono-num">{hud.alive}</span>
              </div>
              <div className="w-px h-4 bg-white/20" />
              <div className="flex items-baseline gap-1.5">
                <span className="text-[10px] uppercase text-amber-300">Kills</span>
                <span className="font-display text-lg font-bold text-amber-300 font-mono-num">{hud.kills}</span>
              </div>
            </div>
          )}

          {/* Compact Utility Square Buttons */}
          <div className="pointer-events-auto flex items-center gap-1">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleTouchControls();
              }}
              className={`hud-panel w-8 h-8 flex items-center justify-center rounded-xs cursor-pointer text-[10px] font-bold ${
                showTouchControls ? 'text-cyan-300' : 'text-slate-300'
              }`}
              aria-label="Toggle touch controls"
              title="Touch HUD"
            >
              UI
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="hud-panel w-8 h-8 flex items-center justify-center rounded-xs cursor-pointer text-white"
              aria-label={muted ? 'Unmute' : 'Mute'}
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                {muted ? <path d="M22 9l-6 6M16 9l6 6" /> : <path d="M15.5 8.5a5 5 0 010 7" />}
              </svg>
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              className="hud-panel w-8 h-8 flex items-center justify-center rounded-xs cursor-pointer text-white"
              aria-label="Pause"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
                <rect x="6" y="4" width="4" height="16" rx="1" />
                <rect x="14" y="4" width="4" height="16" rx="1" />
              </svg>
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              className="hud-panel w-8 h-8 flex items-center justify-center rounded-xs cursor-pointer text-white"
              aria-label="Restart match"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M3 12a9 9 0 103-6.7L3 8" />
                <path d="M3 3v5h5" />
              </svg>
            </button>
          </div>
        </div>

        {/* Kill feed (compact, unboxed) */}
        <div className="flex flex-col items-end gap-0.5 text-[11px] hud-text-shadow">
          {hud.killFeed.map((kf) => (
            <div key={kf.id} className="px-2 py-0.5 bg-slate-950/60 rounded-xs flex items-center gap-1.5">
              <span className={kf.isPlayer ? 'text-amber-300 font-semibold' : 'text-white'}>{kf.killer}</span>
              <span className="text-slate-400">[{kf.weapon}{kf.headshot ? ' HS' : ''}]</span>
              <span className="text-rose-300">{kf.victim}</span>
            </div>
          ))}
        </div>
      </div>

      {/* === Aircraft Drop Banner === */}
      {hud.phase === 'aircraft' && (
        <div className="fixed left-1/2 bottom-28 sm:bottom-32 -translate-x-1/2 pointer-events-auto flex flex-col items-center gap-2">
          <div className="hud-panel px-3 py-1 rounded-xs text-xs text-white font-semibold">
            Aircraft Route · Choose Drop Zone
          </div>
          <button
            type="button"
            onClick={onJumpAircraft}
            className="hud-panel-amber px-8 py-3 font-display text-lg font-bold tracking-wider text-slate-950 clip-slant cursor-pointer"
          >
            EJECT [Space]
          </button>
        </div>
      )}

      {/* === Parachute Altitude Gauge === */}
      {hud.phase === 'parachute' && (
        <div className="fixed left-1/2 top-20 -translate-x-1/2 hud-panel px-4 py-1.5 rounded-sm flex items-center gap-3 whitespace-nowrap">
          <span className="text-[11px] uppercase text-amber-300">Altitude</span>
          <span className="font-mono-num font-bold text-lg text-white">{hud.altitude}m</span>
          <span className="hidden sm:inline text-xs text-slate-300">Steer with WASD / Joystick</span>
        </div>
      )}

      {/* === Round Banner (Clash Squad) === */}
      {hud.roundBanner && hud.mode === 'clash' && hud.phase !== 'buy' && (
        <div className="fixed left-1/2 top-1/4 -translate-x-1/2 font-display text-3xl font-bold text-amber-300 hud-text-shadow tracking-widest">
          {hud.roundBanner}
        </div>
      )}

      {/* === Clash Squad Buy Phase Shop === */}
      {hud.mode === 'clash' && hud.phase === 'buy' && (
        <div className="fixed inset-x-0 top-20 flex justify-center px-3 pointer-events-none">
          <div className="pointer-events-auto hud-panel p-3 sm:p-4 rounded-sm w-full max-w-[540px] flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="font-display text-base sm:text-lg font-bold text-white">Round {hud.clashRound} Armory</span>
                <span className="font-mono-num text-sm font-bold text-amber-300">${hud.clashCash}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-300 font-mono-num">{hud.buyTimer}s</span>
                <button
                  type="button"
                  onClick={onSkipBuy}
                  className="px-3 py-1 bg-amber-500 text-slate-950 font-semibold text-xs rounded-xs cursor-pointer"
                >
                  Ready [B]
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {BUY_ITEMS.map((item) => {
                const canAfford = hud.clashCash >= item.cost;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={!canAfford}
                    onClick={() => onBuyClash(item.id)}
                    className={`p-2 rounded-xs border text-left transition-colors ${
                      canAfford
                        ? 'bg-slate-800/90 border-white/15 hover:border-amber-400 cursor-pointer'
                        : 'bg-slate-900/50 border-white/5 opacity-45 cursor-not-allowed'
                    }`}
                  >
                    <div className="text-xs font-bold text-white">{item.label}</div>
                    <div className="flex items-center justify-between mt-1">
                      <span className="text-[10px] text-slate-400">{item.tag}</span>
                      <span className="text-[11px] font-mono-num text-amber-300">${item.cost}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* === Bottom-Center Cluster (desktop) / Clear Mid-Bottom Band (portrait mobile) === */}
      <div className="fixed bottom-[228px] sm:bottom-3 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 pointer-events-none">
        {hud.nearbyLootLabel && hud.phase === 'combat' && (
          <div className="text-[11px] text-emerald-300 font-semibold hud-text-shadow">
            Auto-Loot: {hud.nearbyLootLabel}
          </div>
        )}
        {hud.healing && (
          <div className="hud-panel px-3 py-1 flex items-center gap-2 rounded-xs">
            <span className="text-[11px] text-emerald-300 font-semibold">Healing</span>
            <div className="w-24 h-1.5 bg-slate-800 rounded-full overflow-hidden">
              <div className="h-full bg-emerald-400" style={{ width: `${hud.healProgress * 100}%` }} />
            </div>
          </div>
        )}
        {hud.reloading && (
          <div className="hud-panel px-3 py-1 flex items-center gap-2 rounded-xs">
            <span className="text-[11px] text-amber-300 font-semibold">Reloading</span>
            <div className="w-24 h-1.5 bg-slate-800 rounded-full overflow-hidden">
              <div className="h-full bg-amber-400" style={{ width: `${hud.reloadProgress * 100}%` }} />
            </div>
          </div>
        )}

        {/* Weapon Slots */}
        {hud.phase === 'combat' && (
          <div className="pointer-events-auto flex items-center gap-1.5">
            {hud.slots.map((slot, i) => {
              if (!slot) return null;
              const def = WEAPONS[slot.id];
              const active = hud.activeSlot === i;
              return (
                <button
                  key={`${slot.id}-${i}`}
                  type="button"
                  onClick={() => onSelectSlot(i)}
                  className={`hud-panel px-2 sm:px-2.5 py-1 flex items-center gap-1.5 rounded-xs cursor-pointer transition-colors ${
                    active ? 'border-amber-400 bg-slate-800/95' : 'opacity-75 hover:opacity-100'
                  }`}
                >
                  <span className="hidden sm:inline text-[10px] text-slate-400 font-mono-num">{i + 1}</span>
                  <span className="font-display text-xs font-bold text-white">{def.shortName}</span>
                  {slot.id !== 'pan' && (
                    <span className="font-mono-num text-[11px] text-amber-300">
                      {slot.ammo}/{slot.reserve}
                    </span>
                  )}
                  {slot.attachmentLevel > 0 && (
                    <span className="text-[9px] text-cyan-300">+{slot.attachmentLevel}</span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* HP + Ghost Drain Bar + EP + Armor */}
        {hud.phase !== 'aircraft' && (
          <div className="hud-panel px-3 py-1.5 rounded-xs w-[178px] sm:w-[270px] flex flex-col gap-1">
            <div className="flex items-center justify-between text-[10px] text-slate-300">
              <span className="flex items-center gap-2">
                <span>HP <strong className="font-mono-num text-white text-xs">{hud.hp}</strong></span>
                <span className="text-amber-300">EP <strong className="font-mono-num">{hud.ep}</strong></span>
              </span>
              <span className="text-cyan-300">Vest <strong className="font-mono-num">{hud.armor}</strong></span>
            </div>
            <div className="relative h-2 bg-slate-900 rounded-xs overflow-hidden">
              <div
                className="absolute inset-y-0 left-0 bg-amber-300/75"
                style={{ width: `${hpGhostPct}%` }}
              />
              <div
                className="absolute inset-y-0 left-0 transition-transform"
                style={{
                  width: `${hpPct}%`,
                  background: hpPct < 30 ? '#ef4444' : '#f8fafc',
                }}
              />
            </div>
            <div className="relative h-1 bg-slate-900 rounded-xs overflow-hidden">
              <div className="absolute inset-y-0 left-0 bg-amber-400" style={{ width: `${(hud.ep / hud.maxEp) * 100}%` }} />
            </div>
          </div>
        )}
      </div>

      {/* === Left Virtual Touch Joystick === */}
      {showTouchControls && hud.phase !== 'aircraft' && (
        <div className="fixed bottom-5 sm:bottom-12 left-3 sm:left-5 pointer-events-auto flex flex-col items-center gap-2">
          <div
            ref={joyBaseRef}
            onPointerDown={handleJoyDown}
            onPointerMove={handleJoyMove}
            onPointerUp={handleJoyUp}
            onPointerCancel={handleJoyUp}
            className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-full border-2 border-white/25 bg-slate-950/35"
            style={{ touchAction: 'none' }}
            aria-label="Virtual movement joystick"
          >
            <div
              ref={joyKnobRef}
              className="absolute left-1/2 top-1/2 w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-white/75 border-2 border-amber-300 pointer-events-none"
              style={{ transform: 'translate(-50%, -50%)' }}
            />
          </div>
        </div>
      )}

      {/* === Right Responsive Combat & Instant Gloo-Wall Thumb Arc === */}
      {showTouchControls && hud.phase === 'combat' && (
        <div className="fixed bottom-5 right-4 pointer-events-auto flex flex-col items-end gap-2">
          {/* Quick Utility Row: Smart-Block Gloo Mode, Active Skill, Quick Heal/Grenade Wheel */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleSmartBlock}
              className={`hud-panel px-2.5 h-9 text-[10px] font-bold rounded-sm cursor-pointer flex items-center gap-1 ${
                hud.glooSmartBlock ? 'text-cyan-300 border-cyan-400/70' : 'text-slate-300'
              }`}
              title="Auto-angle Gloo Wall toward last incoming fire"
              aria-label="Toggle smart gloo wall threat alignment"
            >
              <span>Smart Wall: {hud.glooSmartBlock ? 'ON' : 'OFF'}</span>
            </button>

            <button
              type="button"
              onClick={onSkill}
              disabled={hud.skillCooldown > 0}
              className={`hud-panel w-12 h-12 rounded-full flex flex-col items-center justify-center cursor-pointer relative ${
                hud.skillCooldown > 0 ? 'opacity-65' : 'border-cyan-400'
              }`}
              aria-label={`Activate ${charDef.activeName} skill`}
            >
              <span className="text-[10px] font-bold text-white leading-none">
                {hud.skillCooldown > 0 ? Math.ceil(hud.skillCooldown) : 'Q'}
              </span>
              <span className="text-[8px] text-cyan-300 uppercase leading-none mt-0.5">{charDef.activeName.split(' ')[0]}</span>
            </button>

            {/* Quick Heal / Grenade Radial Wheel Trigger */}
            <div className="relative">
              <button
                type="button"
                onClick={() => onToggleRadial(!hud.radialOpen)}
                className="hud-panel w-12 h-12 rounded-full flex flex-col items-center justify-center cursor-pointer border-emerald-400/60"
                aria-label="Open quick heal and grenade wheel"
              >
                <span className="text-[10px] font-bold text-emerald-300 leading-none">+{hud.medkitCount}</span>
                <span className="text-[8px] text-rose-300 leading-none mt-0.5">F:{hud.grenadeCount}</span>
              </button>
              {hud.radialOpen && (
                <div className="absolute bottom-14 right-0 hud-panel p-2 rounded-sm flex flex-col gap-1.5 min-w-[116px]">
                  <button
                    type="button"
                    disabled={hud.medkitCount <= 0}
                    onClick={onHeal}
                    className="px-2.5 py-1.5 bg-emerald-600/85 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold rounded-xs cursor-pointer text-left"
                  >
                    Medkit ({hud.medkitCount})
                  </button>
                  <button
                    type="button"
                    disabled={hud.grenadeCount <= 0}
                    onClick={onGrenade}
                    className="px-2.5 py-1.5 bg-rose-600/85 hover:bg-rose-500 disabled:opacity-40 text-white text-xs font-bold rounded-xs cursor-pointer text-left"
                  >
                    Grenade ({hud.grenadeCount})
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Primary Thumb Arc: Instant Gloo-Wall Cover + Stances + ADS + Big Fire */}
          <div className="flex items-end gap-2.5">
            {/* Crouch/Slide & Prone */}
            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                onClick={onProne}
                className={`hud-panel w-11 h-11 rounded-full text-[10px] font-bold cursor-pointer ${
                  hud.stance === 'prone' ? 'border-amber-400 text-amber-300' : 'text-white'
                }`}
                aria-label="Toggle prone"
              >
                Prone
              </button>
              <button
                type="button"
                onClick={onCrouch}
                className={`hud-panel w-11 h-11 rounded-full text-[10px] font-bold cursor-pointer ${
                  hud.stance === 'crouch' || hud.stance === 'slide' ? 'border-amber-400 text-amber-300' : 'text-white'
                }`}
                aria-label="Crouch or sprint slide"
              >
                {hud.sprinting ? 'Slide' : 'Crouch'}
              </button>
            </div>

            {/* DEDICATED INSTANT GLOO-WALL COVER BUTTON (Tap = Instant Deploy, Hold = Preview Arc) */}
            <div className="flex flex-col items-center gap-1">
              <button
                type="button"
                data-testid="gloo-deploy-btn"
                disabled={hud.glooCount <= 0 || hud.phase !== 'combat'}
                onPointerDown={handleGlooDown}
                onPointerUp={handleGlooUp}
                onPointerCancel={handleGlooCancel}
                className={`relative w-[68px] h-[68px] rounded-full flex flex-col items-center justify-center cursor-pointer transition-transform active:scale-90 select-none ${
                  glooReady
                    ? 'bg-sky-500/90 border-2 border-cyan-100 shadow-lg shadow-sky-500/40'
                    : 'bg-slate-800/80 border-2 border-white/20 opacity-60'
                }`}
                style={{ touchAction: 'none' }}
                aria-label="Deploy gloo wall cover instantly (hold to preview)"
              >
                {/* Crystalline shield SVG icon */}
                <svg viewBox="0 0 24 24" className="w-6 h-6 text-white" fill="none" stroke="currentColor" strokeWidth="2.1">
                  <path d="M4 18V7l8-3 8 3v11H4z" fill="rgba(224,242,254,0.28)" />
                  <path d="M12 4v14M4 11h16" />
                </svg>
                <span className="font-mono-num text-[11px] font-bold text-white leading-none">
                  {hud.glooCount}/{hud.maxGloo}
                </span>
                {/* Subtle cooldown sweep overlay */}
                {glooCdPct > 0 && (
                  <div
                    className="absolute inset-0 rounded-full border-4 border-amber-300"
                    style={{ opacity: glooCdPct }}
                  />
                )}
              </button>
              <span className="text-[9px] font-semibold text-cyan-200 hud-text-shadow whitespace-nowrap">
                {hud.glooPreviewActive ? 'Release to Place' : 'GLOO [G]'}
              </span>
            </div>

            {/* Jump / Reload + ADS / Big Fire */}
            <div className="flex flex-col items-center gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onReload}
                  className="hud-panel w-10 h-10 rounded-full text-[10px] font-bold text-white cursor-pointer"
                  aria-label="Reload weapon"
                >
                  R
                </button>
                <button
                  type="button"
                  onClick={onToggleAds}
                  className={`hud-panel w-11 h-11 rounded-full text-[10px] font-bold cursor-pointer ${
                    hud.ads ? 'border-amber-400 text-amber-300 bg-slate-800' : 'text-white'
                  }`}
                  aria-label="Toggle aim down sights"
                >
                  ADS
                </button>
                <button
                  type="button"
                  onClick={onJump}
                  className="hud-panel w-11 h-11 rounded-full text-[10px] font-bold text-white cursor-pointer"
                  aria-label="Jump"
                >
                  Jump
                </button>
              </div>
              <button
                type="button"
                data-testid="fire-btn"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  onFire(true);
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  onFire(false);
                }}
                onPointerCancel={() => onFire(false)}
                className="w-20 h-20 rounded-full bg-amber-500/95 border-2 border-amber-100 shadow-lg shadow-amber-500/35 active:scale-95 transition-transform flex flex-col items-center justify-center cursor-pointer"
                style={{ touchAction: 'none' }}
                aria-label="Fire weapon"
              >
                <svg viewBox="0 0 24 24" className="w-7 h-7 text-slate-950" fill="none" stroke="currentColor" strokeWidth="2.4">
                  <circle cx="12" cy="12" r="7" />
                  <path d="M12 2v5M12 17v5M2 12h5M17 12h5" />
                </svg>
                <span className="text-[10px] font-bold text-slate-950 leading-none">
                  {activeDef ? activeDef.shortName : 'FIRE'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
