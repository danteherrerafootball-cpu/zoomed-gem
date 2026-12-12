# Build "Zoomed": a mobile-web camera that finds the best shot inside the scene

> Paste everything below this line into your coding AI (Claude Code, Cursor, Lovable, v0, Bolt, etc.).
> Works best in a tool that can run `npm` commands and tests.

---

You are a senior front-end engineer and product designer. Build **Zoomed**, a production-quality, mobile-first **Progressive Web App** that works in Android Chrome (and iOS Safari as a bonus), deployable to **Vercel** as a static site. Everything runs on-device. No backend, no accounts, no image uploads.

## 1. Product in one paragraph

The user opens the link on their phone and sees a live camera. They tap the **✦ Scan** button. Zoomed analyses the live view, draws a **rounded yellow frame** around the best photo hiding inside the scene, shows a small **"+" target** inside that frame with a **dashed line** from the screen centre to the target, and shows a short **guidance line** such as "Move your phone up". When the user presses the shutter, Zoomed saves two images: **what you see** (the full frame) and **what Zoomed sees** (the crop inside the yellow frame). It then shows a **comparison card**: the full photo with a yellow rectangle on it, a hand-drawn curved arrow, and the cropped result as a tilted polaroid. The user can save it, share it, retake, or find it later in a local gallery.

The tagline is **"What you see. What Zoomed sees."**

## 2. Scope

**In scope:** live camera, ✦ Scan with frame + guidance, zoom chips, shutter, capture + crop, comparison card (view / save / share), aspect chips, thirds grid toggle, local gallery, haptics, PWA install, offline shell, onboarding/permission screen, error states, debug overlay.

**Out of scope (do not build):** film looks, grain, filters, light leaks, RAW, ISO/shutter controls, accounts, cloud sync, social features, analytics, ads, a marketing site.

## 3. Tech stack and constraints

- **Vite + React 18 + TypeScript** (strict mode). Plain CSS with CSS variables (no UI framework). Keep dependencies minimal.
- Dependencies allowed: `idb-keyval` (storage), `vite-plugin-pwa` (service worker + manifest), `vitest` (tests). Dev only: `sharp` (to generate PNG icons from an SVG).
- Fonts: **Instrument Serif** (display + italic captions) and **Inter** (UI), self-hosted or via Google Fonts with `font-display: swap`. Precache them in the service worker.
- All image analysis runs in a **Web Worker**. No ML libraries in v0.1.
- Target: Android Chrome on a mid-range phone, portrait. Also usable on iOS Safari.
- First load app shell under ~150 KB gzipped.
- Must work over HTTPS only (camera requirement). On `localhost` it also works.

## 4. Project structure

```
zoomed/
  index.html
  vercel.json
  vite.config.ts
  public/
    icon.svg  (+ generated icon-192.png, icon-512.png, icon-maskable-512.png, apple-touch-icon.png)
    sample/   (2-3 royalty-free sample images for demo mode; may be generated gradients/shapes if none)
  scripts/make-icons.mjs
  src/
    main.tsx
    App.tsx                      // simple state-based screen router: onboarding | camera | result | gallery
    styles/ tokens.css, base.css, camera.css, result.css, gallery.css
    camera/
      useCamera.ts               // getUserMedia, track capabilities, zoom, torch-free, flip, stop/start, visibility handling
      capture.ts                 // takePhoto / video-frame grab, orientation check, crop to box
      CameraScreen.tsx
      Viewfinder.tsx             // <video> + overlay canvas/SVG
      FrameOverlay.tsx           // yellow frame, "+" target, dashed line, crosshair, animations
      Guidance.tsx               // yellow guidance text
      ZoomChips.tsx
      ShutterBar.tsx
      TopBar.tsx                 // aspect chip, grid toggle, menu
    scan/
      types.ts                   // Box, ScanResult, ScanConfig
      worker.ts                  // receives downscaled RGBA frame, returns ScanResult
      saliency.ts                // pure functions
      candidates.ts              // box search + scoring (pure)
      integral.ts                // summed-area table helpers (pure)
      guidance.ts                // box -> guidance text/zoom suggestion (pure)
      smoothing.ts               // EMA + hysteresis (pure)
      useScanner.ts              // main-thread loop, throttling, worker messaging
      __tests__/*.test.ts
    result/
      ResultScreen.tsx
      ComparisonCard.tsx         // on-screen version
      renderComparison.ts        // canvas export (1080x1350 PNG/JPEG)
    gallery/
      GalleryScreen.tsx
      store.ts                   // idb-keyval wrapper
    ui/ Button.tsx, Icon.tsx (inline SVGs: sparkle, grid, flip, close, share, download, trash, chevron), Toast.tsx
    util/ haptics.ts, wakeLock.ts, download.ts, share.ts, debug.ts
```

## 5. Screens and behaviour (be exact)

### 5.1 Onboarding / permission screen
- Cream background, serif headline **"What you see. What Zoomed sees."** (two lines, tight letter-spacing), subline "Point at anything. It finds the shot inside."
- Small note: "Your photos never leave your phone."
- One primary button **"Open camera"** that calls `getUserMedia`. Do not request the camera on page load; request it on this tap. If permission was already granted (check `navigator.permissions.query({name:'camera'})` when supported), skip straight to the camera.
- If `getUserMedia` is missing, or the context is insecure, or no camera exists: show a friendly message and a **"Pick a photo instead"** button (`<input type="file" accept="image/*">`) that runs the Scan on the chosen image (see 5.7).
- Permission denied: show how to re-enable (Chrome: lock icon, Permissions, Camera) and a "Try again" button.

### 5.2 Camera screen (portrait, full screen, black UI)
Layout top to bottom (safe-area aware, `100dvh`):
1. **Top bar**: left, aspect chip (e.g. `3:4`, tap cycles 3:4 → 4:5 → 1:1 → 9:16, label in small caps); right, grid toggle icon and a `···` menu (flip camera, debug overlay, about/privacy).
2. **Viewfinder**: `<video autoplay playsinline muted>` inside a container whose **aspect ratio equals the real `videoWidth/videoHeight`** (do not rely on `object-fit: cover`; avoid any hidden cropping so overlay coordinates map 1:1 to the video). Rounded 4px corners. Optional faint rule-of-thirds grid (1px, 25% white) when toggled.
3. **Guidance line** under the viewfinder, centred, yellow (`--yellow`), 15px medium weight. Empty when Scan is off.
4. **Zoom chips** row: `1x`, `2x`, `3x`, `5x`, small dark pills (`--chip`), only show chips within the device's real zoom capability range (`track.getCapabilities().zoom`). If the device exposes no zoom at all, show only `1x` and hide the row. Selected chip: yellow text on yellow-tinted background (`rgba(255,214,10,.18)`). The chip recommended by the scanner pulses softly.
5. **Shutter bar**: left, last-photo thumbnail (opens gallery; empty state is a rounded square outline); centre, large white shutter ring (72px) with inner white circle; right, round **✦ Scan** button (56px) that is outlined when off and filled yellow with a black sparkle when on.

### 5.3 Scan behaviour
- **Tap ✦ (off → on):** play a ~600 ms "scanning" animation (a soft white vertical gradient sweep from top to bottom across the viewfinder). Then the yellow frame springs in (scale 1.06 → 1, opacity 0 → 1, 280 ms, `cubic-bezier(.2,.9,.3,1)`). Scanning then stays **on and live**: the frame keeps updating as the user moves.
- **Tap ✦ (on → off):** frame and guidance fade out, analysis loop stops (saves battery).
- **Frame look:** rounded rectangle (radius 14px), 3px `--yellow` stroke, soft outer glow (`0 0 18px rgba(255,214,10,.35)`), plus a slightly darkened mask outside the frame (rgba(0,0,0,.28)) so the shot "pops". Draw it on an overlay `<canvas>` or SVG positioned over the video; animate toward the latest target box with exponential interpolation each `requestAnimationFrame` (about 18% per frame) so motion feels fluid even though scans run at about 8 Hz.
- **Target "+":** a small yellow plus (14px) at the centre of the box. A **dashed yellow line** (6px dash, 4px gap, 1.5px, 70% opacity) goes from the screen centre to the target. A small crosshair "+" (white, 40% opacity) marks the screen centre.
- **Ready state:** when the box centre is within 6% of the frame centre on both axes (normalised to frame size) **and** stays so for 400 ms: stroke becomes solid brighter yellow, dashed line fades out, guidance reads **"Hold it. Shoot."**, and the device vibrates once (`navigator.vibrate(15)`).
- **Nothing found:** if the scene is too flat or the best score is below threshold, hide the frame and show guidance **"Nothing stands out. Try moving closer."**
- **Guidance text rules** (implement as a pure function in `guidance.ts`, with tests). Let `dx = boxCx - 0.5`, `dy = boxCy - 0.5` in normalised frame coordinates (y down), `bw` = box width as a fraction of frame width.
  1. Pick the axis with the larger `|offset|`, and only if it exceeds 0.07.
  2. `dy < 0` → "Move your phone up"; `dy > 0` → "Move your phone down"; `dx < 0` → "Move your phone left"; `dx > 0` → "Move your phone right".
  3. If both offsets are within 0.07 and `bw < 0.5` → "Step closer" (or "Zoom in 2x" if the device has zoom and 2x/3x is a good fit; the suggested chip = nearest of the available chips to `1/bw`).
  4. Otherwise → "Hold it. Shoot."
  Debounce text changes: do not change the guidance string more often than every 350 ms, to prevent flicker.

### 5.4 Shutter behaviour
- Tapping the shutter works whether Scan is on or off.
- **Scan on:** capture a full still, crop to the **current smoothed box**, produce both images.
- **Scan off:** the crop is just the full frame cropped to the selected aspect ratio, and the result screen shows only the single photo (no comparison).
- Visual feedback: quick white flash (80 ms) and a haptic tick (`vibrate(10)`). No shutter sound.
- Navigate to the result screen with the new capture. Save it to the gallery automatically.

### 5.5 Result screen ("What you see vs What Zoomed sees")
Cream background, mirrors the product's hero:
- Top-left: close button (back to camera). Top-right: gallery button.
- **Left/main**: the full photo ("what you see") with a rounded **yellow rectangle** drawn on the region that was cropped. Under it, handwritten-style italic serif caption: *what you see*.
- A **hand-drawn curved arrow** (inline SVG path with a slightly wobbly stroke, 2px, ink colour) that starts near the yellow rectangle and curves down and left to the polaroid.
- **Polaroid card** overlapping the lower right of the main photo: off-white (`#FAF8F3`), 10px padding, 56px bottom caption area, rotated about **+3°**, soft shadow. It holds the cropped image ("what Zoomed sees"). Caption in italic serif: *what Zoomed sees.* A small orange monospace date stamp in the photo's bottom-right corner is optional; leave it out if it gets fiddly.
- On mount: staggered entrance (photo fades in, rectangle draws in, arrow draws via `stroke-dashoffset` over 500 ms, polaroid slides and settles).
- Bottom action bar: **Save** (primary, black pill), **Share**, **Retake** (ghost). A toggle **"Original / Framed"** lets the user preview each image full-screen.
- **Save:** if the Web Share API supports files (`navigator.canShare({files})`), open the share sheet with the framed JPEG (this lets Android users save straight to the gallery). Otherwise trigger a download via `<a download>`.
- **Share comparison**: render the comparison card to a **1080×1350** image with `renderComparison.ts` (canvas), and share/download that. It must visually match the on-screen card: cream background, full photo top-left with yellow rectangle, curved arrow, polaroid with tilt, captions in Instrument Serif italic. Wait for `document.fonts.ready` before drawing. Export JPEG quality 0.92.

### 5.6 Gallery
- Grid of 3 columns, square thumbnails of the framed crops, newest first. Tap to open the result screen for that item (comparison + actions). Long-press or an edit button enables delete (with confirm).
- Store in IndexedDB via `idb-keyval`: for each capture keep `{id, createdAt, aspect, box, fullBlob, cropBlob, thumbBlob}`. Create `thumbBlob` at 480px. Cap at 200 items; delete oldest beyond that with a toast.
- Empty state: serif italic line "Nothing here yet. Point at something."

### 5.7 Demo / fallback mode
- If there is no camera (desktop, denied permission, unsupported browser) or the URL has `?demo`, allow **choosing an image** or **dragging one onto the page**. The image is shown in the viewfinder container, Scan runs on it exactly like the live camera, and the "shutter" crops from the image. This lets the algorithm be tested on desktop and gives a graceful fallback.

## 6. The Scan engine (implement precisely)

All pure functions live in `src/scan/` with unit tests. The worker only wires them together.

### 6.1 Frame in
Every analysis tick on the main thread: draw the `<video>` into a hidden 2D canvas whose **short side is 96 px** (keep aspect, e.g. 96×128 for 3:4), `getImageData`, and `postMessage` the `ArrayBuffer` to the worker (transfer it). Run at **about 8 Hz** (setInterval 120 ms or rAF with a time gate). If the worker is still busy, **drop the frame**, never queue.

### 6.2 Saliency map `S(x, y)` in [0, 1]
1. Convert RGB → **CIE Lab** (sRGB → linear → XYZ D65 → Lab; use a precomputed 256-entry gamma LUT for speed).
2. For each of L, a, b compute **centre–surround contrast**: `|blur_fine − blur_coarse|` for coarse box-blur radii **8 and 16 px** (fine radius 1 px). Implement blur as a separable box blur using running sums (O(n)).
3. Normalise each channel's contrast map by its 99th percentile, clamp to [0, 1], and combine: `C = 0.40·L + 0.30·a + 0.30·b`.
4. **Edge density**: Sobel magnitude on L, blurred radius 2, normalised → `E`.
5. **Centre prior**: `G = exp(−((x−0.5)²/(2·0.35²) + (y−0.5)²/(2·0.35²)))` with normalised coordinates.
6. `S = (0.75·C + 0.25·E) · (0.7 + 0.3·G)`, then `S = S^1.5`, then normalise to [0, 1].
7. Flat-scene check: if `max(S) < 0.08` or the standard deviation of S is below 0.03, return `{found: false}`.
8. Build a **summed-area table (integral image)** of `S` for O(1) rectangle sums.

### 6.3 Candidate boxes
- Output aspect `A = outW / outH` from the aspect chip (3:4 → 0.75, 4:5 → 0.8, 1:1 → 1, 9:16 → 0.5625).
- Work in normalised coordinates (0–1 of the frame). For a box with normalised width `bw`, the normalised height is `bh = bw · (frameW / frameH) / A`. Discard any box with `bh > 1`.
- Sizes: `bw` from **0.40 to 0.95 in steps of 0.05**. Positions: box centre `(cx, cy)` on a **0.04 grid**, keeping the whole box inside the frame.
- That is roughly 4–5k candidates; scoring each in O(1) via the integral image is cheap.

### 6.4 Scoring (all terms 0–1 unless noted)
For each candidate compute:
- `mass` = sum of S inside the box ÷ total sum of S (how much attention it captures).
- `density` = `meanIn / (meanIn + meanOut + ε)` (how much it stands out from the rest).
- `ring` = mean S in a ring just inside the box edge, ring thickness 5% of box width. `cutPenalty = clamp(ring / (meanIn + ε) − 0.8, 0, 1)` (penalise boxes that slice through the subject).
- `thirds`: compute the S-weighted centroid **inside the box** in box-local coordinates `(u, v)`. Distance `d` = minimum of the distances to the four thirds points `(1/3,1/3) (2/3,1/3) (1/3,2/3) (2/3,2/3)`, and to the centre `(0.5, 0.5)` plus 0.05. `thirdsScore = 1 − clamp(d / 0.35, 0, 1)`.
- `sizePrior = exp(−(bw − 0.62)² / (2·0.15²))` (prefer boxes about 60% of frame width; protects against tiny, low-resolution crops).
- `move` = distance between box centre and frame centre, normalised to [0, 1] (prefer frames that are easy to reach).
- `stability` = IoU with the previously chosen box (0 if none).

**Score** = `0.28·mass + 0.22·density + 0.20·thirdsScore + 0.15·sizePrior + 0.06·stability − 0.25·cutPenalty − 0.10·move`

Keep these constants in one `config.ts` object so they are easy to tune. Return the best candidate and its score, plus the top-3 alternatives (for the debug overlay).

### 6.5 Smoothing and hysteresis (`smoothing.ts`)
- Keep a `currentBox`. A new best box replaces the target only if its score is **at least 8% higher** than the current box's re-scored value on the new frame, **or** IoU(current, new) < 0.5 for **3 consecutive scans**.
- Smooth the target with an exponential moving average on `(cx, cy, bw)`, alpha 0.25 per scan.
- If `found: false` for 5 consecutive scans, hide the frame; if found again, spring it in again.

### 6.6 Debug overlay (`?debug=1` or from the `···` menu)
Draw the saliency heatmap semi-transparently over the viewfinder (warm colours), print the best score, term breakdown, and scan fps in a small monospace HUD, and outline the top-3 alternative boxes in thin white lines. This is essential for tuning on a real phone.

### 6.7 Stretch (build only after everything else works and passes tests)
Optional subject boost with `@mediapipe/tasks-vision` ObjectDetector (EfficientDet-Lite0), lazy-loaded, wrapped in try/catch with a silent fallback to the heuristic. Add detected boxes (person, plant, umbrella, cup, bird, cat, dog, car, etc.) as extra saliency mass inside the box (+0.5 of local max). Behind a feature flag, off by default.

## 7. Camera layer details (the places this usually breaks)

- Request: `{ video: { facingMode: { ideal: 'environment' }, width: { ideal: 4032 }, height: { ideal: 3024 } }, audio: false }`. **Never assume orientation.** Read the actual `videoWidth` / `videoHeight` after `loadedmetadata` and set the viewfinder container's `aspect-ratio` from them (portrait phones usually report 3024×4032 or 1080×1440 in Chrome, but verify).
- **Zoom:** read `track.getCapabilities().zoom` (`min`, `max`, `step`). Apply with `track.applyConstraints({ advanced: [{ zoom }] })`. Show chips only inside `[min, max]`. If unsupported, hide the zoom row.
- **Still capture:** prefer `new ImageCapture(track).takePhoto()` when available. Decode with `createImageBitmap(blob, { imageOrientation: 'from-image' })`. **Check that the still's aspect ratio matches the video's** (within 2%); if it is rotated or does not match, discard it and fall back to grabbing the current video frame with `canvas.drawImage(video, 0, 0)` at `videoWidth × videoHeight`. If `takePhoto` is slow (over 1.2 s), fall back automatically.
- **Crop mapping:** the box is normalised to the frame, so for any still of size `W×H`: `sx = (cx − bw/2)·W`, `sy = (cy − bh/2)·H`, `sw = bw·W`, `sh = bh·H` (round to integers). Export the crop as JPEG quality 0.92. If the crop's short edge is under 1080 px, still save it, but show a subtle toast: "Zoom in less for sharper photos."
- **Lifecycle:** stop all tracks on `visibilitychange` (hidden) and restart on return; stop tracks when leaving the camera screen. Request a **Screen Wake Lock** while the camera screen is open (ignore failures).
- **Flip camera:** toggles `facingMode` between `environment` and `user` (mirror the preview for `user` only).
- Always call `video.play()` after setting `srcObject`; set `playsInline` and `muted`.

## 8. Design system

Style direction: warm editorial camera. Cream paper, ink-black type, one electric yellow accent. Original wordmark, no logos or imagery borrowed from any other app.

```
--paper:        #EAE3D9;   /* onboarding + result background */
--paper-soft:   #F3EEE6;
--ink:          #1A1612;   /* headlines, primary buttons */
--ink-muted:    #6B6259;   /* sublines */
--cam-black:    #000000;
--chip:         #1C1C1E;
--chip-active:  rgba(255, 214, 10, .18);
--yellow:       #FFD60A;   /* frame, guidance, scan button */
--polaroid:     #FAF8F3;
--shadow-card:  0 18px 40px rgba(26, 22, 18, .18), 0 2px 6px rgba(26, 22, 18, .10);
--radius-frame: 14px;
```

Typography:
- Display: **Instrument Serif**, weight 400, `letter-spacing: -0.03em`, `line-height: 0.95`, size `clamp(44px, 14vw, 72px)` for the hero.
- Captions: Instrument Serif *italic*, 18–22px, ink-muted ("what you see", "what Zoomed sees.").
- UI: **Inter**, 15px / 500 for buttons and chips, 12px / 500 uppercase with `letter-spacing: .06em` for the aspect chip.

Wordmark: "Zoomed" in Instrument Serif, with a small ✦ sparkle after it. Icon: a rounded yellow frame (the "found frame") with a ✦ inside, on a cream or black square.

Buttons: primary = ink background, paper text, full-pill, 52px high; ghost = transparent with 1px ink border. Tap targets at least 44×44 px. Respect `prefers-reduced-motion` (replace springs with simple fades).

## 9. Motion and haptics

- Scan sweep: 600 ms ease-in-out, 12% white gradient.
- Frame spring-in: 280 ms.
- Frame interpolation: ~18% per rAF toward the target.
- Ready state: stroke brightness pulse once (120 ms), `vibrate(15)`.
- Shutter: 80 ms white flash, `vibrate(10)`.
- Result screen: staggered entrance as described, total under 900 ms.
- Wrap `navigator.vibrate` in a helper that silently no-ops on unsupported browsers.

## 10. PWA and deployment

- `vite-plugin-pwa` with `registerType: 'autoUpdate'`, precache the app shell, fonts, icons, and the worker. Manifest: `name: "Zoomed"`, `short_name: "Zoomed"`, `display: "standalone"`, `orientation: "portrait"`, `background_color: "#EAE3D9"`, `theme_color: "#000000"`, `start_url: "/"`, icons 192, 512, and maskable 512.
- `index.html`: `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`, theme-color meta, apple-touch-icon, `apple-mobile-web-app-capable`, an OG title "Zoomed — What you see. What Zoomed sees."
- `scripts/make-icons.mjs`: generate the PNG icons from `public/icon.svg` using `sharp`; wire it to `npm run icons`.
- `vercel.json`:
  - `rewrites`: all non-asset routes to `/index.html`.
  - `headers`: `Permissions-Policy: camera=(self)` on all routes.
  - Long-cache hashed assets; no-cache for `index.html` and `sw.js`.
- Provide a **README.md** with: run locally (`npm i`, `npm run dev -- --host`), why camera access needs HTTPS (suggest testing through a Vercel preview deployment on the phone, or `localhost` over USB with `chrome://inspect` port forwarding), deploy steps (push to GitHub → Import on Vercel → Framework preset "Vite" → Deploy), and how to Add to Home Screen on Android.

## 11. Edge cases and error states (each needs UI, not a console log)

- Insecure context / no `mediaDevices` → explainer + photo-picker fallback.
- Permission denied or dismissed → re-enable instructions + retry.
- Camera busy or hardware error → "Another app may be using your camera" + retry.
- Tab hidden → camera stops; resumes on return with a brief "Resuming…".
- Device rotated to landscape → show a polite "Rotate your phone upright" overlay (do not attempt a landscape layout in v0.1).
- Zoom change while Scan is on → keep the scanner running; re-map is automatic because analysis uses the current frame.
- Storage full or IndexedDB unavailable → keep working without the gallery; toast "Couldn't save to gallery."
- Share cancelled → no error toast.
- Worker crash → restart the worker once, then fall back to "Scan unavailable" with the camera still working.

## 12. Performance budgets

- Scan loop ≥ 6 updates/sec on a mid-range Android phone; main thread stays under ~4 ms per tick (the `drawImage` + `getImageData` only).
- Overlay renders at 60 fps (use `requestAnimationFrame`, do not set React state per frame; keep box animation state in a ref and draw to canvas).
- Shutter to result screen under 1 s.
- No layout thrash: overlay canvas sized once and on resize; use `devicePixelRatio` capped at 2.
- Avoid memory leaks: revoke object URLs, close `ImageBitmap`s, reuse canvases.

## 13. Tests (vitest)

Write unit tests for the pure modules:
1. `integral.ts`: rectangle sums equal brute-force sums on random arrays.
2. `candidates.ts` box geometry, using the formula in 6.3: for a 3:4 frame and a 3:4 output aspect, `bh === bw`; for a 3:4 frame and a 1:1 output aspect, `bh = 0.75 · bw`.
3. **Synthetic scene tests:** (a) a dark image with one bright blob in the upper right → best box contains the blob and does not cut it; (b) a uniform image → `found: false`; (c) two blobs of different strength → the stronger one wins; (d) the same scene run twice with slight noise → box moves less than 3% (stability).
4. `guidance.ts`: table-driven tests for every branch in 5.3.
5. `smoothing.ts`: hysteresis does not switch for a <8% improvement; does switch after 3 low-IoU scans.
6. `capture.ts` crop mapping: normalised box → pixel rect is correct for portrait and landscape stills.

## 14. Acceptance criteria (verify each before you say you are done)

1. `npm run build` and `npm test` pass with zero TypeScript errors.
2. On a phone, opening the deployed URL → "Open camera" → live camera appears at the correct aspect with no stretching.
3. Tapping ✦ shows the sweep, then a yellow frame around the most prominent subject; moving the phone updates the frame smoothly and the guidance text matches the direction needed.
4. Following the guidance until the "+" meets the screen centre triggers the "Hold it. Shoot." state with a vibration.
5. The shutter saves both images; the result screen shows the full photo with a yellow rectangle in the **same region** that appears in the polaroid crop (check for off-by-orientation bugs).
6. Save/Share works (share sheet on Android; download fallback on desktop).
7. The shared 1080×1350 comparison image looks like the on-screen card.
8. The gallery persists across reloads and works offline after the first load.
9. Installable from Chrome's menu ("Add to Home Screen"), launches full-screen without browser chrome.
10. `?debug=1` shows the heatmap, scores, and fps.
11. Demo mode works on desktop with a dragged-in image.

## 15. Build order

Work in these milestones; after each one run the build and tests, and fix before moving on.
1. Scaffold (Vite, React, TS, tokens, fonts, router) + onboarding + live camera with correct aspect.
2. Scan engine: pure functions + tests + worker + debug heatmap (test on synthetic images first).
3. Overlay: frame, "+", dashed line, guidance, ready state, animations.
4. Capture + crop pipeline with orientation safety checks.
5. Result screen + comparison card + canvas export + save/share.
6. Gallery (IndexedDB), thumbnails, delete.
7. Zoom chips, aspect chips, grid, flip, wake lock, haptics.
8. PWA, icons, Vercel config, README.
9. Polish: reduced motion, error states, perf pass, final acceptance run.

At the end, output: the file tree, the commands to run, a short list of anything you could not verify without a physical phone (for example real-device zoom support), and the three constants in `config.ts` you would tune first if the suggested frames feel off.

Do not ask me questions unless you are blocked. Make sensible decisions, note them in the README, and keep going.
