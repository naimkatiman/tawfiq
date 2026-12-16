# Physical Phone Verification Runbook (iPhone and Android)

Current verification status: **0 of 2 physical devices verified** (see `docs/validation/device-checks.json`).
Headless Chromium laptop runs render on SwiftShader and prove logic/policy only; they never satisfy Gate G14 or physical-handset claims. Never claim iPhone or Android frame times, sensor behavior, or barcode decode speed until measured on real phones and recorded in `docs/validation/device-checks.json`.

---

## 1. Prerequisites and Secure Context Routes (Spec Section 9.7)

Camera (`getUserMedia`), orientation (`DeviceOrientationEvent`), and geolocation require a secure context (`https://` or `http://localhost`). Plain LAN `http://192.168.x.x` will fail.

### Route A: Android Chrome over USB (`adb reverse`)

1. Build and start the review preview under exact CSP headers on the laptop:
   ```bash
   pnpm build:review
   pnpm preview
   ```
2. Connect the Android phone via USB with USB Debugging enabled and run:
   ```bash
   node scripts/phone-lab.mjs --android --port 4173
   ```
3. Open `http://localhost:4173/` in Chrome on the Android phone.

### Route B: iPhone Safari over LAN HTTPS (or Hosted HTTPS Draft)

1. Build the review bundle:
   ```bash
   pnpm build:review
   ```
2. Start the local self-signed HTTPS server (serves `dist/` with the exact `Content-Security-Policy` and `Permissions-Policy` from `scripts/headers.mjs`):
   ```bash
   node scripts/phone-lab.mjs --iphone --port 4173
   ```
3. On iPhone Safari (same Wi-Fi network), open the printed `https://<LAN-IP>:4173/` URL and accept the self-signed certificate warning.
4. Record Spec **U22** (whether Safari allows camera and Service Worker on the self-signed cert). If iOS Safari blocks the Service Worker on a self-signed cert, run the live verification on the hosted HTTPS draft (`https://tawfiq-preview--ggv0nngmfh.expo.app/`).

---

## 2. Gate G14 Performance Benchmarks (Both Phones)

Open each `/?perf=<state>` URL on the phone and copy the on-screen result line (also exposed as `window.__perf`) into `docs/validation/device-checks.json`.

| Row | URL | Target Budget | Notes |
|---|---|---|---|
| `food-proceed` (first run) | `/?perf=food-proceed` | `p95 <= 16.7 ms`, `max <= 33 ms` | First run after cold page load (reported separately from runs 2-5) |
| `food-proceed` (runs 2-5) | `/?perf=food-proceed` | `p95 <= 16.7 ms`, `max <= 33 ms` | Warm runs; verify no shader program compilation |
| `food-look` (5 s detector) | `/?perf=food-look` | `p95 <= 16.7 ms`, record `decode_ms p95` | Record active detector path (`native` vs `ponyfill`) |
| `qibla-find` (5 s sweep) | `/?perf=qibla-find` | `p95 <= 16.7 ms`, `max <= 33 ms` | Synthetic heading sweep |
| `startup` | shown on perf overlay | `geometry <= 50 ms`, `open_to_question_ms <= 5000 ms` | Record `geometry`, `env`, `compile`, `first_frame` |
| iOS Low Power Mode | `/?perf=food-proceed` (30 fps) | Animation durations stay accurate (no half-speed slow motion) | iPhone only |

---

## 3. Physical Device Verification Checklist (Spec U-Items + Pitch Flow)

### Core Pitch Flow (Run on BOTH iPhone and Android)

- [ ] **P1 Prayer first tap:** `Home -> Prayer -> After salam -> Not sure` opens ceramic door cleanly (`Prayer is done. Do not repeat.`), draft line visible.
- [ ] **P2 Source view & Arabic:** Tap `Minhaj al-Talibin · draft`; Arabic text renders cleanly with full diacritics (`U14`), external link opens in new tab, sound toggle works.
- [ ] **P3 Second tap (sealed repeat):** Tap `Done`, then tap `Prayer` again within 10 minutes -> immediate sealed screen `Already answered.` / `Answered at <time>.` with zero camera start, zero long animation, zero vibration.
- [ ] **P4 Referral path:** Test `Sure, or other` -> `Ask in person. Your local imam or ustaz.`
- [ ] **P5 Bilingual switch:** Toggle `Melayu` -> verify `"Solat sudah selesai."` and `"Lebih kurang ke sini."` fit without clipping (`U24`).
- [ ] **P6 Food manual fallback:** `Food -> Type the number` -> valid barcode resolves or returns honest `Not answered yet.` without network leaks.
- [ ] **P7 Stage projection cable (`U16`):** Test wired USB-C / Lightning video-out or screen mirroring for live stage demonstration.

### Android-Specific Checks

- [ ] **U2 (Offline native barcode):** Reboot phone, turn on Airplane Mode, scan 3 packaged food barcodes; record whether native `BarcodeDetector` decodes or falls back to ZXing WASM ponyfill.
- [ ] **U7 (Local Malay TTS):** Verify whether `speechSynthesis.getVoices()` has a `localService: true` Malay voice; confirm Speak button hides cleanly if absent.
- [ ] **U9 (Camera permission):** Reload tab and verify camera permission persists.
- [ ] **U10 (Magnetic declination):** Compare Android Qibla heading side-by-side with iPhone at the same spot.
- [ ] **U12 (Sticky haptics):** Scan a barcode with no touch after tapping Food; verify lock/verdict vibration fires.

### iPhone-Specific Checks

- [ ] **U3 (ZXing WASM ponyfill):** Open Food Looking on iPhone; confirm ponyfill decodes `ean_13` and `ean_8` smoothly.
- [ ] **U7 (Local Malay TTS):** Verify local Malay voice availability and button visibility.
- [ ] **U9 (Camera permission):** Reload tab and verify camera permission behavior.
- [ ] **U12 (One-tap dual permission):** Tap `Find qibla` -> confirm iOS `DeviceOrientationEvent.requestPermission()` prompts synchronously inside the tap, followed by Geolocation; repeat across a page reload.
- [ ] **U19 (Indoor compass accuracy):** Hold flat for 60 s in 2 indoor rooms; record whether `webkitCompassAccuracy <= 5` occurs reliably.
- [ ] **U22 (Self-signed HTTPS):** Record whether Safari allows camera and Service Worker on local self-signed HTTPS.

---

## 4. Recording Results

Update `docs/validation/device-checks.json` with measured values and set each device's `status` to `"verified"` once all required rows pass. Audit the ledger anytime with:

```bash
node scripts/phone-lab.mjs --check-ledger
node scripts/phone-lab.mjs --check-ledger --strict
```
