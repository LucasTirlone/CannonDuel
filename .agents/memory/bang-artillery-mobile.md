---
name: Bang Artillery mobile artifact
description: Durable quirks for the Expo/RN artillery game at artifacts/mobile
---

# Bang Artillery (artifacts/mobile)

- **Never start the Expo server via CLI.** Use `restart_workflow` on `artifacts/mobile: expo`. Starting expo manually conflicts with the managed workflow.
  **Why:** the workflow owns the port/proxy; a second server breaks the preview.

- **Orientation is PORTRAIT** (`app.json` `orientation: "portrait"`) — the user tried landscape and reverted; keep portrait unless they ask again.
  **Canvas frame must match:** set the mobile artifact frame via `applyCanvasActions` `resize` to portrait (w:450,h:910). The resize holds (does not snap back). For landscape it would be w:910,h:450. Native orientation lock does NOT rotate the web preview iframe — verify orientation on a device, not the web screenshot.

- **Aim state is a single source of truth** (`aim` = {angleDeg, power}). Four inputs all write it via `setAim`: drag layer, steppers, typed `TextInput`, and the two `AimSlider`s. Keep them converging on one state or they desync. Sliders/Stepper are module-scope components using `clamp`/`MIN_POWER`; `AimSlider` PanResponder reads an `onChangeRef` to dodge stale closures.

- **Per-player aim persists within a round** via `lastAimRef: [Aim,Aim]` — written in `fire()` at shot time, restored in `nextTurn` (`setAim(lastAimRef.current[next])`), reset to default in `startRound`. New round = fresh defaults; same round = resume last shot.

- **Shell flight speed is decoupled from physics via `ANIM_STEP` (constants/game.ts).** It is the per-frame stride over precomputed trajectory points; the ballistic sim (`SIM_DT`/`simulateShot`) is independent. Lower `ANIM_STEP` = slower visible flight, identical aim/landing. Purely point-step based, so very high arcs can run long.

- **Web layout insets are hardcoded** (top 67 / bottom 34) because `useSafeAreaInsets` returns 0 on web. Real device uses the insets.

- **RAF/PanResponder use refs, not state**, to avoid stale closures in the game loop. Keep that pattern when touching `app/game.tsx`.

- **Audio (`lib/audio.ts`, expo-audio):** `startMusic()` must stay idempotent (guard on `player.playing`) — `fire()` calls it every shot as a web-autoplay-gesture retry, so a non-idempotent version restarts the BGM loop on every shot.
  **Why:** web blocks autoplay until a user gesture; the first human fire is the gesture.

- **recordGame is per-match, not per-round.** Best-of-N: `needed = floor(bestOf/2)+1`; call `recordGame` only when a player reaches `needed` (in `finishRound`).
