import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as Haptics from "expo-haptics";
import React, { useCallback, useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from "react-native-svg";

import { theme } from "@/constants/theme";
import { initAudio, playSfx } from "@/lib/audio";
import { Difficulty } from "@/lib/ai";
import { loadStats, Stats } from "@/lib/storage";
import { ridgePath } from "@/lib/terrain";

type Mode = "cpu" | "2p";
type BestOf = 3 | 5;

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

const DIFFS: { key: Difficulty; label: string }[] = [
  { key: "easy", label: "Fácil" },
  { key: "medium", label: "Médio" },
  { key: "hard", label: "Difícil" },
];

export default function MenuScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [mode, setMode] = useState<Mode>("cpu");
  const [difficulty, setDifficulty] = useState<Difficulty>("medium");
  const [bestOf, setBestOf] = useState<BestOf>(3);
  const [stats, setStats] = useState<Stats | null>(null);

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  useFocusEffect(
    useCallback(() => {
      let active = true;
      initAudio();
      loadStats().then((s) => {
        if (active) setStats(s);
      });
      return () => {
        active = false;
      };
    }, []),
  );

  const start = () => {
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    playSfx("tap");
    router.push({
      pathname: "/game",
      params: { mode, difficulty, bestOf: String(bestOf) },
    });
  };

  const select = (m: Mode) => {
    if (Platform.OS !== "web") Haptics.selectionAsync();
    playSfx("tap");
    setMode(m);
  };

  const ridge1 = ridgePath(width, height, 0.82, 0.05, 1.2);
  const ridge2 = ridgePath(width, height, 0.9, 0.04, 3.7);

  // Short viewports (phone in landscape) need a compact title so the
  // mode/start buttons stay reachable.
  const compact = height < 560;

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <LinearGradient
        colors={[theme.skyTop, theme.skyMid, theme.skyGlow]}
        locations={[0, 0.55, 1]}
        style={StyleSheet.absoluteFill}
      />
      <Svg
        width={width}
        height={height}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      >
        <Defs>
          <RadialGradient id="msun" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#fff3c4" stopOpacity={1} />
            <Stop offset="0.6" stopColor={theme.sun} stopOpacity={0.85} />
            <Stop offset="1" stopColor={theme.sun} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        {Array.from({ length: 40 }).map((_, i) => (
          <Circle
            key={i}
            cx={(i * 97.13) % width}
            cy={((i * 53.7) % (height * 0.55))}
            r={i % 5 === 0 ? 1.6 : 1}
            fill="#ffffff"
            opacity={0.5 + ((i * 13) % 5) * 0.08}
          />
        ))}
        <Circle cx={width * 0.5} cy={height * 0.46} r={width * 0.26} fill="url(#msun)" />
        <Path d={ridge1} fill={theme.hillFar} opacity={0.85} />
        <Path d={ridge2} fill={theme.hillMid} />
      </Svg>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          { paddingTop: topPad + (compact ? 14 : 24), paddingBottom: bottomPad + 24 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={FadeInDown.duration(600)} style={styles.titleWrap}>
          <Text style={styles.kicker}>ARTILLERY DUEL</Text>
          <Text style={[styles.title, compact && styles.titleCompact]}>BANG</Text>
          {!compact && (
            <Text style={styles.subtitle}>
              Calcule o ângulo, a força e o vento. Acerte primeiro.
            </Text>
          )}
        </Animated.View>

        <View style={styles.bottomBlock}>
          <Animated.View entering={FadeInDown.delay(120).duration(600)} style={styles.modeRow}>
            <ModeCard
              icon="hardware-chip-outline"
              label="1 Jogador"
              hint="contra a CPU"
              selected={mode === "cpu"}
              accent={theme.p1}
              onPress={() => select("cpu")}
            />
            <ModeCard
              icon="people-outline"
              label="2 Jogadores"
              hint="no mesmo celular"
              selected={mode === "2p"}
              accent={theme.p2}
              onPress={() => select("2p")}
            />
          </Animated.View>

          {mode === "cpu" && (
            <Animated.View
              entering={FadeIn.duration(350)}
              style={styles.diffRow}
            >
              {DIFFS.map((d) => {
                const on = difficulty === d.key;
                return (
                  <Pressable
                    key={d.key}
                    onPress={() => {
                      if (Platform.OS !== "web") Haptics.selectionAsync();
                      playSfx("tap");
                      setDifficulty(d.key);
                    }}
                    style={[styles.pill, on && styles.pillOn]}
                  >
                    <Text style={[styles.pillText, on && styles.pillTextOn]}>
                      {d.label}
                    </Text>
                  </Pressable>
                );
              })}
            </Animated.View>
          )}

          <View style={styles.diffRow}>
            {([3, 5] as BestOf[]).map((b) => {
              const on = bestOf === b;
              return (
                <Pressable
                  key={b}
                  onPress={() => {
                    if (Platform.OS !== "web") Haptics.selectionAsync();
                    playSfx("tap");
                    setBestOf(b);
                  }}
                  style={[styles.pill, on && styles.pillOn]}
                >
                  <Text style={[styles.pillText, on && styles.pillTextOn]}>
                    Melhor de {b}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <AnimatedPressable
            entering={FadeInDown.delay(220).duration(600)}
            onPress={start}
            style={({ pressed }) => [styles.startBtn, pressed && styles.startPressed]}
          >
            <LinearGradient
              colors={[theme.p1, "#2bb6c9"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.startGrad}
            >
              <Ionicons name="flame" size={22} color="#06121a" />
              <Text style={styles.startText}>JOGAR</Text>
            </LinearGradient>
          </AnimatedPressable>

          {stats && stats.duels > 0 && (
            <Animated.Text entering={FadeIn.delay(400)} style={styles.statsText}>
              {stats.duels} duelos · {stats.cpuWins}/{stats.cpuGames} vitórias contra a CPU
            </Animated.Text>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

function ModeCard({
  icon,
  label,
  hint,
  selected,
  accent,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  hint: string;
  selected: boolean;
  accent: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.modeCard,
        selected && { borderColor: accent, backgroundColor: "rgba(255,255,255,0.06)" },
        pressed && { opacity: 0.85 },
      ]}
    >
      <View style={[styles.modeIcon, { backgroundColor: selected ? accent : "rgba(255,255,255,0.08)" }]}>
        <Ionicons name={icon} size={26} color={selected ? "#06121a" : theme.text} />
      </View>
      <Text style={styles.modeLabel}>{label}</Text>
      <Text style={styles.modeHint}>{hint}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.bg },
  scroll: { flex: 1 },
  content: {
    flexGrow: 1,
    paddingHorizontal: 22,
    justifyContent: "space-between",
    gap: 20,
  },
  titleWrap: { marginTop: 12 },
  kicker: {
    color: theme.shellGlow,
    fontFamily: "Inter_600SemiBold",
    letterSpacing: 6,
    fontSize: 13,
  },
  title: {
    color: theme.text,
    fontFamily: "Inter_700Bold",
    fontSize: 76,
    letterSpacing: 2,
    marginTop: 2,
  },
  titleCompact: {
    fontSize: 44,
  },
  subtitle: {
    color: theme.muted,
    fontFamily: "Inter_400Regular",
    fontSize: 15,
    marginTop: 6,
    maxWidth: 280,
    lineHeight: 21,
  },
  bottomBlock: { gap: 16 },
  modeRow: { flexDirection: "row", gap: 12 },
  modeCard: {
    flex: 1,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: theme.cardBorder,
    backgroundColor: theme.card,
    padding: 16,
    gap: 8,
  },
  modeIcon: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  modeLabel: { color: theme.text, fontFamily: "Inter_600SemiBold", fontSize: 17 },
  modeHint: { color: theme.muted, fontFamily: "Inter_400Regular", fontSize: 13 },
  diffRow: { flexDirection: "row", gap: 10 },
  pill: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  pillOn: { backgroundColor: theme.p1, borderColor: theme.p1 },
  pillText: { color: theme.muted, fontFamily: "Inter_500Medium", fontSize: 14 },
  pillTextOn: { color: "#06121a", fontFamily: "Inter_600SemiBold" },
  startBtn: { borderRadius: 18, overflow: "hidden", marginTop: 4 },
  startPressed: { opacity: 0.9, transform: [{ scale: 0.99 }] },
  startGrad: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingVertical: 18,
  },
  startText: {
    color: "#06121a",
    fontFamily: "Inter_700Bold",
    fontSize: 18,
    letterSpacing: 2,
  },
  statsText: {
    color: theme.muted,
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    textAlign: "center",
  },
});
