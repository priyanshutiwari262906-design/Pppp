import { PlayerProfile } from './types';

const STORAGE_KEY = 'dropzone_zero_profile_v1';

export const DEFAULT_PROFILE: PlayerProfile = {
  callsign: 'Striker',
  rp: 1560,
  wins: 3,
  matches: 14,
  kills: 42,
  bestDamage: 1180,
  characterId: 'aegis',
  petId: 'hound',
  outfitId: 'sunset_runner',
  gunSkinId: 'amber_stripe',
  customRoom: {
    botCount: 49,
    difficulty: 'standard',
    zoneSpeed: 1,
    startGloo: 2,
    headshotOnly: false,
  },
  touchControlsMode: 'auto',
  muted: false,
};

export function loadProfile(): PlayerProfile {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROFILE, customRoom: { ...DEFAULT_PROFILE.customRoom } };
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    return {
      ...DEFAULT_PROFILE,
      ...parsed,
      customRoom: {
        ...DEFAULT_PROFILE.customRoom,
        ...(parsed.customRoom ?? {}),
      },
    };
  } catch {
    return { ...DEFAULT_PROFILE, customRoom: { ...DEFAULT_PROFILE.customRoom } };
  }
}

export function saveProfile(profile: PlayerProfile): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors in sandboxed iframes
  }
}
