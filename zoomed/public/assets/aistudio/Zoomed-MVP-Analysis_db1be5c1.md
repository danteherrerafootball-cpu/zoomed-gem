# Zoomed: MVP Analysis

A web-based (PWA) take on the core idea of Framed: **"What you see. What Zoomed sees."**
Target device: any Android phone with Chrome. Hosting: Vercel. Scope: one feature, done well.

---

## 1. What Framed actually is (from shootframed.com and your screenshots)

Framed's site is built around three ideas:

| # | Section | What it does |
|---|---------|--------------|
| 01 | **Scan** ("It finds the frame.") | Tap the ✦ button. The app marks the best shot inside the live view with a yellow frame and tells you where to move ("Move your phone up"). |
| 02 | **Develop** ("Develop it like film.") | Film looks, grain, halation, light leaks, chosen after the shot. |
| 03 | **Train your eye** | Keep the frames you love, notice more over time. |

The hero image is the whole pitch in one picture: a wide pool scene on the left ("what you see"), a yellow box around a parasol and plants, an arrow, and the tight, well-composed result as a polaroid ("what Framed sees"). That before/after is also the app's growth loop, because it makes a perfect shareable reel.

**You asked for only the Scan feature**, so Develop (filters, film, RAW) is out. A small gallery stays in because it's cheap and makes the app feel complete.

### UI details worth copying (as ideas, not assets)
- Camera screen: black UI, aspect chip (3:4) top left, "…" menu top right, a thin rule-of-thirds grid.
- A **rounded yellow frame** drawn over the live view.
- A small **"+" target** inside the frame and a **dashed line from the screen centre to that target**: it shows which way to move.
- A **yellow guidance line** under the viewfinder ("Move your phone up").
- **Zoom chips** (.5x, 1x, 2x, 5x) with the recommended one highlighted.
- Marketing/result look: warm cream background, tight high-contrast serif headline, handwritten-style italic captions, polaroid card tilted a few degrees, hand-drawn curved arrow.

---

## 2. Zoomed MVP: the one-sentence product

> Open the link, point your phone at anything, tap ✦, and Zoomed draws a frame around the best shot hiding in the scene, tells you how to move, and when you press the shutter saves both **what you saw** and **what Zoomed saw**.

### Core loop
1. Open the web app (installed to the home screen, it launches full-screen).
2. Tap ✦: the scan animation plays and the yellow frame appears.
3. Follow the guidance until the "+" meets the screen centre.
4. Press the shutter.
5. See the **What you see → What Zoomed sees** comparison card. Save, share, or retake.

---

## 3. Scope

| Feature | MVP? | Why |
|---|---|---|
| Live camera (back camera, portrait) | ✅ | Foundation |
| ✦ Scan: yellow frame on best shot | ✅ | **The product** |
| Guidance text + dashed line + "+" target | ✅ | Makes the frame actionable, not just a crop |
| Zoom chips (hardware zoom if available) | ✅ | Matches the original, cheap with `zoom` constraint |
| Capture: full photo + framed crop | ✅ | Needed for the comparison |
| "What you see vs What Zoomed sees" card (view, save, share) | ✅ | The signature moment |
| Aspect chips (3:4, 4:5, 1:1, 9:16) | ✅ | Small, changes frame shape only |
| Rule-of-thirds grid toggle | ✅ | Tiny |
| Local gallery (IndexedDB) | ✅ | Gives the "keep the frames you love" feel |
| PWA install, offline shell | ✅ | Makes it feel like an app on Android |
| Haptics when aligned (Android supports `vibrate`) | ✅ | An Android advantage over iOS Safari |
| Film looks, grain, halation, light leaks | ❌ | You said no |
| RAW capture, shutter/ISO readout | ❌ | Not available on the web |
| 0.5x ultra-wide lens | ❌ | Browsers rarely expose it (see §5) |
| Accounts, cloud sync, social feed | ❌ | Not needed; everything stays on-device |
| Pick-a-photo import | 🟡 Fallback only | For browsers without camera access and for desktop testing |

---

## 4. How the "scan" can work (my inference, not confirmed)

Framed doesn't publish how it works. A reasonable guess is that it runs a model on-device that proposes good crops and compares the best one to the current view. The Zoomed MVP does the same job with no trained model:

1. **Saliency map**: where would the eye go? Colour/brightness contrast against the surroundings (centre–surround), plus edge density, plus a mild centre bias.
2. **Candidate boxes**: thousands of frames in the chosen aspect ratio at several sizes and positions, each scored in constant time with a summed-area table.
3. **Composition score**: how much attention it captures, how much it stands out from outside the box, whether the subject sits near a rule-of-thirds point, whether the box edge slices through the subject, whether the size is sensible, and how easy it is to reach.
4. **Temporal smoothing**: the frame glides and doesn't jitter.
5. **Guidance**: the offset between box centre and screen centre becomes "Move your phone up/left/…" plus a zoom suggestion.

**Honest expectation:** a heuristic is good at "the bright, contrasty, colourful thing" (umbrellas, palms, a person in a bright jacket) and weaker at "meaning" (a face in a crowd, a quiet minimalist subject). The upgrade path is in §7.

---

## 5. Web vs native feasibility on Android Chrome

| Capability | Web support | Notes |
|---|---|---|
| Live camera | ✅ `getUserMedia` | Needs HTTPS (Vercel gives it) |
| High-res still | ✅ mostly | `ImageCapture.takePhoto()` on Chrome Android; fall back to grabbing a video frame |
| Hardware zoom | 🟡 device dependent | `track.getCapabilities().zoom`; hide chips the device doesn't support |
| Ultra-wide (0.5x) | ❌ usually | Browsers normally expose only the main back camera; treat .5x as unavailable |
| Haptics | ✅ Android | `navigator.vibrate` |
| Share to gallery | ✅ | Web Share API with files; fallback to download |
| Full-screen app feel | ✅ | PWA "Add to Home Screen" |
| Keep screen awake | ✅ | Screen Wake Lock API |
| Image analysis speed | ✅ | Small downscaled frame in a Web Worker; 6–10 scans/sec is realistic on mid-range phones |
| RAW, manual ISO/shutter | ❌ | Not exposed to the web |

Bonus: because it's a website it also works on iPhone Safari, so you can share the link with friends.

---

## 6. Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Heuristic picks a boring frame | The product feels dumb | Debug heatmap to tune weights on real scenes; "nothing stands out" state instead of a bad box; upgrade path below |
| Frame jitters | Looks cheap | EMA smoothing, hysteresis (switch only if clearly better), 60 fps overlay interpolation |
| Preview vs captured-still mismatch (orientation/aspect) | Crop lands in the wrong place | Match viewfinder aspect to real `videoWidth/Height`; verify the still's aspect; fall back to a video frame grab |
| Battery/heat | Phone warms up | Throttle scan to ~8 fps, pause when tab hidden, stop camera on background |
| Camera permission denied | Dead end | Clear explainer screen, retry button, photo-picker fallback |
| Low-res crop | Soft photo | Prefer larger boxes (size prior), warn when the crop is under ~1080 px on the short edge |
| Copying the original | Legal/ethical | Own name, wordmark, copy, icons and layout; copy only the *idea* |

---

## 7. Roadmap

**v0.1 (this MVP):** everything marked ✅ above.

**v0.2 (quality):** add a lightweight on-device object detector (e.g. MediaPipe Object Detector in the browser) to boost boxes around people, animals, plants, food, umbrellas, vehicles; face-aware headroom.

**v0.3 (taste):** a small trained "aesthetic crop" model, or a user-feedback loop: thumbs up/down on suggested frames to tune weights per user.

**v1 (optional):** simple film looks after capture, collections, a share-ready comparison video.

---

## 8. Success criteria for the MVP

- First paint under 2 s on 4G; app shell under ~150 KB gzipped (no ML in v0.1).
- Scan runs at **≥ 6 updates/sec** on a mid-range Android phone.
- Shutter to result card in **under 1 second**.
- Frame is visually stable: no flicker when the phone is held still for 2 seconds.
- In 10 varied scenes (street, café table, pool, plants, skyline, portrait, food, architecture, sunset, interior), the suggested frame is one you'd actually keep in **at least 6 out of 10**.
- Works offline after first load (camera, scan, gallery).
- Everything on-device: no images ever leave the phone.

---

## 9. Name and branding

**Zoomed** is a clean, distinct name. Keep the visual identity your own: different wordmark, different icon, own copy. The cream-and-yellow camera palette in the prompt is a style direction, not a copy of their assets or text.
