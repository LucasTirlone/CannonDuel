import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from "expo-audio";

const sources = {
  music: require("../assets/audio/music.mp3"),
  fire: require("../assets/audio/fire.mp3"),
  explosion: require("../assets/audio/explosion.mp3"),
  win: require("../assets/audio/win.mp3"),
  tap: require("../assets/audio/tap.mp3"),
};

export type Sfx = "fire" | "explosion" | "win" | "tap";

let musicPlayer: AudioPlayer | null = null;
const sfxPlayers: Partial<Record<Sfx, AudioPlayer>> = {};
let muted = false;
let initialized = false;

const SFX_VOLUME: Record<Sfx, number> = {
  fire: 0.6,
  explosion: 0.75,
  win: 0.7,
  tap: 0.5,
};

export function initAudio(): void {
  if (initialized) return;
  initialized = true;
  void Promise.resolve(setAudioModeAsync({ playsInSilentMode: true })).catch(
    () => {
      // audio mode is best-effort
    },
  );
  try {
    musicPlayer = createAudioPlayer(sources.music);
    musicPlayer.loop = true;
    musicPlayer.volume = 0.32;
  } catch {
    musicPlayer = null;
  }
  (Object.keys(SFX_VOLUME) as Sfx[]).forEach((k) => {
    try {
      const p = createAudioPlayer(sources[k]);
      p.volume = SFX_VOLUME[k];
      sfxPlayers[k] = p;
    } catch {
      // skip a failed sfx
    }
  });
}

export function startMusic(): void {
  initAudio();
  if (muted || !musicPlayer) return;
  // Idempotent: if it is already playing, leave it alone so the loop is not
  // restarted on every call (e.g. when retried after a user gesture on web).
  if (musicPlayer.playing) return;
  try {
    musicPlayer.play();
  } catch {
    // autoplay may be blocked until a user gesture
  }
}

export function stopMusic(): void {
  try {
    musicPlayer?.pause();
  } catch {
    // best-effort
  }
}

export function playSfx(k: Sfx): void {
  initAudio();
  if (muted) return;
  const p = sfxPlayers[k];
  if (!p) return;
  try {
    p.seekTo(0);
    p.play();
  } catch {
    // best-effort
  }
}

export function setMuted(m: boolean): void {
  muted = m;
  try {
    if (!musicPlayer) return;
    if (m) musicPlayer.pause();
    else musicPlayer.play();
  } catch {
    // best-effort
  }
}

export function isMuted(): boolean {
  return muted;
}
