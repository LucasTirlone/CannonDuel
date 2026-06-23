import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "bang.stats.v1";

export interface Stats {
  duels: number;
  cpuGames: number;
  cpuWins: number;
}

const EMPTY: Stats = { duels: 0, cpuGames: 0, cpuWins: 0 };

export async function loadStats(): Promise<Stats> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return { ...EMPTY };
    const parsed = JSON.parse(raw) as Partial<Stats>;
    return {
      duels: parsed.duels ?? 0,
      cpuGames: parsed.cpuGames ?? 0,
      cpuWins: parsed.cpuWins ?? 0,
    };
  } catch {
    return { ...EMPTY };
  }
}

export async function recordGame(
  mode: "cpu" | "2p",
  humanWon: boolean,
): Promise<void> {
  try {
    const s = await loadStats();
    s.duels += 1;
    if (mode === "cpu") {
      s.cpuGames += 1;
      if (humanWon) s.cpuWins += 1;
    }
    await AsyncStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // best-effort persistence
  }
}
