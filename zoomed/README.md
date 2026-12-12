# Zoomed — *What you see. What Zoomed sees.*

A mobile-first Progressive Web App camera that finds the strongest composition hiding inside your live view — running 100% on-device with no backend, no accounts, and no uploads.

## Quick start

```bash
npm install
npm run icons   # regenerate PWA PNG icons from public/icon.svg
npm test        # run pure scan engine & crop mapping unit tests
npm run dev -- --host
```

Open `http://localhost:3000` on your desktop. Append `?demo` to jump straight into sample/drag-and-drop photo mode, or `?debug=1` to inspect the live saliency heatmap, score breakdown, top-3 alternative boxes, and scan FPS.

## Why camera access requires HTTPS (and how to test on a phone)

Browsers only expose `navigator.mediaDevices.getUserMedia` in a **secure context** (`https://` or `localhost`). Accessing your computer's LAN IP (`http://192.168.x.x:3000`) from a phone will not allow camera access.

Two easy ways to test on an Android phone:

1. **Vercel preview deployment (recommended):** push to GitHub, connect to Vercel, and open the automatic `https://*.vercel.app` preview URL on your phone.
2. **USB port forwarding via Chrome DevTools:** connect your Android phone with USB debugging enabled, open `chrome://inspect/#devices` on desktop Chrome, click **Port forwarding…**, forward port `3000` to `localhost:3000`, and open `http://localhost:3000` on your phone.

## Deploying to Vercel

1. Push this repository to GitHub.
2. Go to [vercel.com/new](https://vercel.com/new) and import the repository.
3. Keep the **Framework Preset** set to **Vite** (`npm run build`, output directory `dist`).
4. Click **Deploy**. `vercel.json` automatically configures `Permissions-Policy: camera=(self)`, SPA rewrites, immutable asset caching, and `no-cache` for `index.html` and `sw.js`.

## Installing on Android (Add to Home Screen)

1. Open the deployed HTTPS link in Chrome on Android.
2. Tap **Install app** inside Zoomed (or open Chrome's `⋮` menu → **Add to Home screen** / **Install app**).
3. Launch **Zoomed** from your home screen — it opens full-screen (`standalone`) and works offline after the first load.

## Tuning the scan engine

All composition weights and smoothing thresholds live in `src/scan/config.ts`. Enable `?debug=1` (or toggle **Debug overlay** in the `···` camera menu) to see the live CIE Lab + Sobel saliency heatmap and per-term scores while pointing at real scenes.

The three constants to tune first if suggested frames feel off:
1. `weights.cutPenalty` (`0.25`) — increase if frames slice through subjects; decrease if frames feel overly conservative/wide.
2. `preferredBoxWidth` (`0.62`) — lower toward `0.52` for tighter crops, or raise toward `0.70` for wider crops.
3. `weights.thirds` (`0.20`) vs `weights.mass` (`0.28`) — raise `thirds` to push subjects closer to rule-of-thirds intersections, or raise `mass` to prioritise capturing more of the salient area.

## Design decisions & notes

- **Orientation safety:** the viewfinder container locks its CSS `aspect-ratio` directly to `videoWidth / videoHeight` so overlay coordinates map 1:1 with the camera feed, and `ImageCapture.takePhoto()` stills are verified within 2% of the live preview aspect before cropping (falling back to a video frame grab if rotated or slower than 1.2 s).
- **Local-only storage:** captures (`fullBlob`, `cropBlob`, `thumbBlob`) are stored in IndexedDB via `idb-keyval` with an automatic 200-photo cap (oldest pruned first).
