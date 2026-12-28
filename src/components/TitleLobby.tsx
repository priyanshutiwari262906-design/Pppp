import React, { useState } from 'react';
import {
  CHARACTERS,
  EMOTES,
  EmoteId,
  GUN_SKINS,
  GameMode,
  OUTFITS,
  PETS,
  PlayerProfile,
} from '../game/types';
import { getRankTier } from '../game/rules';

interface TitleLobbyProps {
  profile: PlayerProfile;
  mode: GameMode;
  emoteLabel: string;
  onModeChange: (m: GameMode) => void;
  onStart: () => void;
  onProfileChange: (next: PlayerProfile) => void;
  onEmote: (id: EmoteId) => void;
}

type DrawerTab = 'none' | 'roster' | 'loadout' | 'custom';

export const TitleLobby: React.FC<TitleLobbyProps> = ({
  profile,
  mode,
  emoteLabel,
  onModeChange,
  onStart,
  onProfileChange,
  onEmote,
}) => {
  const [drawer, setDrawer] = useState<DrawerTab>('none');
  const [emoteOpen, setEmoteOpen] = useState(false);

  const tier = getRankTier(profile.rp);
  const charDef = CHARACTERS.find((c) => c.id === profile.characterId) ?? CHARACTERS[0];
  const petDef = PETS.find((p) => p.id === profile.petId) ?? PETS[0];

  const update = (patch: Partial<PlayerProfile>) => onProfileChange({ ...profile, ...patch });
  const updateRoom = (patch: Partial<PlayerProfile['customRoom']>) =>
    onProfileChange({ ...profile, customRoom: { ...profile.customRoom, ...patch } });

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-4 sm:p-7">
      {/* Subtle left-side scrim so title lockup reads effortlessly against bright sunlit island */}
      <div
        className="fixed inset-y-0 left-0 w-[min(460px,100vw)] pointer-events-none"
        style={{ background: 'linear-gradient(90deg, rgba(7,14,26,0.78) 0%, rgba(7,14,26,0.38) 62%, transparent 100%)' }}
      />

      {/* Top row: Compact player rank readout (left) and single emote toggle (right) */}
      <div className="relative flex items-start justify-between gap-4">
        <div className="pointer-events-auto flex flex-col gap-3">
          {/* Custom inline SVG Title Lockup */}
          <div className="flex flex-col">
            <svg viewBox="0 0 360 72" className="w-[260px] sm:w-[330px] h-auto" aria-label="Dropzone Zero">
              <defs>
                <filter id="dz-shadow" x="-10%" y="-20%" width="130%" height="150%">
                  <feDropShadow dx="0" dy="4" stdDeviation="3" floodColor="#040914" floodOpacity="0.85" />
                </filter>
              </defs>
              <g filter="url(#dz-shadow)">
                <polygon points="8,14 26,14 18,58 0,58" fill="#f59e0b" />
                <polygon points="28,22 36,22 31,50 23,50" fill="#22d3ee" />
                <text
                  x="48"
                  y="44"
                  fill="#ffffff"
                  fontFamily="Chakra Petch, sans-serif"
                  fontWeight="700"
                  fontSize="40"
                  letterSpacing="2"
                >
                  DROPZONE
                </text>
                <text
                  x="48"
                  y="66"
                  fill="#fbbf24"
                  fontFamily="Chakra Petch, sans-serif"
                  fontWeight="700"
                  fontSize="21"
                  letterSpacing="7"
                >
                  ZERO
                </text>
              </g>
            </svg>
            <div className="mt-1 flex items-center gap-2 text-xs text-slate-200 hud-text-shadow">
              <span style={{ color: tier.color }} className="font-semibold">{tier.name}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">{profile.rp} RP</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">{profile.wins} Wins</span>
            </div>
          </div>
        </div>

        {/* Top-right compact Emote Wheel trigger & Mute */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => setEmoteOpen((v) => !v)}
            className="hud-panel px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800/90 transition-colors cursor-pointer whitespace-nowrap shrink-0 clip-slant-sm"
            aria-label="Toggle lobby emote wheel"
          >
            Emotes
          </button>
          <button
            type="button"
            onClick={() => update({ muted: !profile.muted })}
            className="hud-panel px-3 py-2 text-xs font-semibold text-slate-200 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0 clip-slant-sm"
            aria-label={profile.muted ? 'Unmute audio' : 'Mute audio'}
          >
            {profile.muted ? 'Muted' : 'SFX On'}
          </button>
        </div>
      </div>

      {/* Emote radial strip when open */}
      {emoteOpen && (
        <div className="pointer-events-auto fixed top-16 right-4 sm:right-7 hud-panel p-2 flex items-center gap-2 rounded">
          {EMOTES.map((em) => (
            <button
              key={em.id}
              type="button"
              onClick={() => {
                onEmote(em.id);
                setEmoteOpen(false);
              }}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-800/90 hover:bg-amber-500 hover:text-slate-950 transition-colors rounded cursor-pointer whitespace-nowrap"
            >
              {em.label}
            </button>
          ))}
        </div>
      )}

      {emoteLabel && (
        <div className="pointer-events-none fixed top-20 right-[26%] hud-panel px-3 py-1 text-xs font-semibold text-amber-300 rounded">
          {emoteLabel}
        </div>
      )}

      {/* Middle-left: Compact drawer panels (Character/Pet, Cosmetics, Custom Room) */}
      <div className="relative flex-1 flex items-center">
        {drawer !== 'none' && (
          <div className="pointer-events-auto hud-panel w-full max-w-[340px] p-4 rounded-sm flex flex-col gap-3 max-h-[60vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <h2 className="font-display text-base font-bold text-white tracking-wide">
                {drawer === 'roster' ? 'Operator & Pet' : drawer === 'loadout' ? 'Cosmetic Loadout' : 'Custom Room'}
              </h2>
              <button
                type="button"
                onClick={() => setDrawer('none')}
                className="text-xs text-slate-300 hover:text-white px-2 py-1 cursor-pointer"
                aria-label="Close panel"
              >
                Close
              </button>
            </div>

            {drawer === 'roster' && (
              <>
                <div className="flex flex-col gap-1.5">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">Operator</div>
                  {CHARACTERS.map((c) => {
                    const active = profile.characterId === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => update({ characterId: c.id })}
                        className={`text-left p-2.5 rounded-sm border transition-colors cursor-pointer ${
                          active ? 'bg-slate-800 border-amber-400' : 'bg-slate-900/60 border-white/10 hover:border-white/25'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-display font-bold text-sm text-white">{c.name}</span>
                          <span className="text-[11px] text-slate-300">{c.role}</span>
                        </div>
                        <div className="text-[11px] text-amber-300 mt-0.5">{c.activeName} · {c.cooldown}s CD</div>
                        <div className="text-[11px] text-slate-300">{c.activeDesc}</div>
                      </button>
                    );
                  })}
                </div>
                <div className="flex flex-col gap-1.5">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">Pet Companion</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {PETS.map((pet) => {
                      const active = profile.petId === pet.id;
                      return (
                        <button
                          key={pet.id}
                          type="button"
                          onClick={() => update({ petId: pet.id })}
                          className={`p-2 text-left rounded-sm border transition-colors cursor-pointer ${
                            active ? 'bg-slate-800 border-cyan-400' : 'bg-slate-900/60 border-white/10 hover:border-white/25'
                          }`}
                        >
                          <div className="text-xs font-semibold text-white">{pet.name}</div>
                          <div className="text-[10px] text-slate-300 mt-0.5 leading-tight">{pet.perk}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {drawer === 'loadout' && (
              <>
                <div className="text-[11px] text-slate-300">Cosmetic finishes only — zero stat bloat.</div>
                <div className="flex flex-col gap-1.5">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">Outfit</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {OUTFITS.map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => update({ outfitId: o.id })}
                        className={`p-2 rounded-sm border text-left cursor-pointer ${
                          profile.outfitId === o.id ? 'bg-slate-800 border-amber-400' : 'bg-slate-900/60 border-white/10'
                        }`}
                      >
                        <div className="w-full h-3 rounded-xs mb-1.5" style={{ background: o.primary }} />
                        <div className="text-[11px] font-semibold text-white leading-tight">{o.name}</div>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex flex-col gap-1.5">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">Weapon Finish</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {GUN_SKINS.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => update({ gunSkinId: g.id })}
                        className={`p-2 rounded-sm border text-left cursor-pointer ${
                          profile.gunSkinId === g.id ? 'bg-slate-800 border-cyan-400' : 'bg-slate-900/60 border-white/10'
                        }`}
                      >
                        <div className="w-full h-3 rounded-xs mb-1.5" style={{ background: g.accent }} />
                        <div className="text-[11px] font-semibold text-white leading-tight">{g.name}</div>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {drawer === 'custom' && (
              <div className="flex flex-col gap-3 text-xs">
                <label className="flex flex-col gap-1">
                  <div className="flex justify-between text-slate-200">
                    <span>Lobby Size</span>
                    <span className="font-mono-num">{profile.customRoom.botCount + 1} Players</span>
                  </div>
                  <input
                    type="range"
                    min={15}
                    max={49}
                    step={2}
                    value={profile.customRoom.botCount}
                    onChange={(e) => updateRoom({ botCount: Number(e.target.value) })}
                    className="accent-amber-400"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <div className="flex justify-between text-slate-200">
                    <span>Starting Gloo Walls</span>
                    <span className="font-mono-num">{profile.customRoom.startGloo}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={6}
                    step={1}
                    value={profile.customRoom.startGloo}
                    onChange={(e) => updateRoom({ startGloo: Number(e.target.value) })}
                    className="accent-cyan-400"
                  />
                </label>
                <div className="flex items-center justify-between">
                  <span className="text-slate-200">Bot Difficulty</span>
                  <div className="flex gap-1">
                    {(['casual', 'standard', 'pro'] as const).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => updateRoom({ difficulty: d })}
                        className={`px-2 py-1 capitalize rounded-xs cursor-pointer ${
                          profile.customRoom.difficulty === d ? 'bg-amber-500 text-slate-950 font-semibold' : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-200">Zone Speed</span>
                  <div className="flex gap-1">
                    {[0.75, 1, 1.5].map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => updateRoom({ zoneSpeed: s })}
                        className={`px-2 py-1 rounded-xs font-mono-num cursor-pointer ${
                          profile.customRoom.zoneSpeed === s ? 'bg-cyan-400 text-slate-950 font-semibold' : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {s}x
                      </button>
                    ))}
                  </div>
                </div>
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-slate-200">Headshot Only</span>
                  <input
                    type="checkbox"
                    checked={profile.customRoom.headshotOnly}
                    onChange={(e) => updateRoom({ headshotOnly: e.target.checked })}
                    className="accent-amber-400 w-4 h-4"
                  />
                </label>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom bar: Primary Start CTA + Mode Switch + Quiet Control Hint */}
      <div className="relative flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="pointer-events-auto flex flex-col gap-2.5">
            {/* Mode Segmented Toggle */}
            <div className="hud-panel inline-flex p-1 gap-1 w-fit rounded-sm">
              <button
                type="button"
                onClick={() => onModeChange('br')}
                className={`px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap rounded-xs ${
                  mode === 'br' ? 'bg-amber-500 text-slate-950' : 'text-slate-200 hover:text-white'
                }`}
              >
                Battle Royale · {profile.customRoom.botCount + 1}P
              </button>
              <button
                type="button"
                onClick={() => onModeChange('clash')}
                className={`px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap rounded-xs ${
                  mode === 'clash' ? 'bg-amber-500 text-slate-950' : 'text-slate-200 hover:text-white'
                }`}
              >
                Clash Squad · 4v4
              </button>
            </div>

            {/* Primary Start Action + 3 compact drawer triggers */}
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                data-start="true"
                onClick={onStart}
                className="hud-panel-amber px-9 py-3 font-display text-lg font-bold tracking-wider text-slate-950 hover:bg-amber-400 active:scale-95 transition-transform cursor-pointer whitespace-nowrap clip-slant"
              >
                PLAY
              </button>
              <button
                type="button"
                onClick={() => setDrawer(drawer === 'roster' ? 'none' : 'roster')}
                className={`hud-panel px-4 py-3 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap clip-slant-sm ${
                  drawer === 'roster' ? 'text-amber-300 border-amber-400/60' : 'text-white hover:bg-slate-800/90'
                }`}
              >
                {charDef.name} & {petDef.name.split(' ')[1]}
              </button>
              <button
                type="button"
                onClick={() => setDrawer(drawer === 'loadout' ? 'none' : 'loadout')}
                className={`hud-panel px-4 py-3 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap clip-slant-sm ${
                  drawer === 'loadout' ? 'text-amber-300 border-amber-400/60' : 'text-white hover:bg-slate-800/90'
                }`}
              >
                Loadout
              </button>
              <button
                type="button"
                onClick={() => setDrawer(drawer === 'custom' ? 'none' : 'custom')}
                className={`hud-panel px-4 py-3 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap clip-slant-sm ${
                  drawer === 'custom' ? 'text-amber-300 border-amber-400/60' : 'text-white hover:bg-slate-800/90'
                }`}
              >
                Room
              </button>
            </div>
          </div>
        </div>

        {/* Single flat borderless control hint */}
        <div className="text-[11px] text-slate-200/90 hud-text-shadow">
          WASD / Joystick Move · Drag / Mouse Aim · G / Wall Button Gloo Cover · Q Skill · C Slide · H Heal · Esc Pause
        </div>
      </div>
    </div>
  );
};
