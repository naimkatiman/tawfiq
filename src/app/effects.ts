/**
 * `runEffect`: the only place an effect of the machine is carried out (spec 9.2, 9.3).
 *
 * Everything that touches the phone comes in as `Devices` (see `ports.ts`), so the logic here
 * (the scan loop, the qibla gate, which answer still counts after a stop) runs in a test
 * against stand-ins. `runEffect` is synchronous up to the device call: a request that needs
 * the tap is made before it returns (L24).
 *
 * The one thing it holds back is a cue that carries a `beat`: the vibration and the sound of a
 * verdict. The door speaks first, so they are given when the door reports that beat on its own
 * clock (`doorBeat`), at the beat's deadline if the door never reports, and not at all if the
 * door is sent on another move first. A vibration needs no more than a page that was tapped
 * (src/feedback/haptics.ts), and the audio context is still built inside the tap.
 *
 * Each of the camera, the lookup and the sensors has a session number. A stop moves it on, and
 * an answer that comes back for an older number is dropped: a prompt can be answered long
 * after the person has left the screen.
 */
import { assertNever, type CameraErrorName, type CameraFacing, type DoorBeat, type Effect } from '../contract';
import { beatDeadlineMs } from '../door/beat';
import { DETECTOR_TICK_MS, GATE_START, reduceGate, type GateState } from '../food/barcode';
import { classifyFood, productName, type LookupResult } from '../food/classify';
import type { FoodDetector } from '../food/detector';
import { initialQiblaGate, reduceQibla, type QiblaGateState, type QiblaInput } from '../qibla/gate';
import type { Devices, EffectHost, EffectRunner, PrayerSession } from './ports';
import { DIAL_UPDATES_PER_SECOND } from './timing';

/** A detector that rejects this many frames in a row is broken, not unlucky: the typed number remains. */
const MAX_DETECT_FAILURES = 5;
const SECOND_MS = 1000;
const DIAL_INTERVAL_MS = SECOND_MS / DIAL_UPDATES_PER_SECOND;

const FAILED: LookupResult = { status: 'failed' };

export function createEffectRunner(host: EffectHost, devices: Devices): EffectRunner {
  let cameraSession = 0;
  /** The facing of the camera that is running, null while none is. */
  let running: CameraFacing | null = null;
  let scanTimer: ReturnType<typeof setTimeout> | null = null;
  let detector: Promise<FoodDetector> | null = null;
  let lookupInHand: AbortController | null = null;
  let sensorSession = 0;
  let gate: QiblaGateState | null = null;
  let dialAt = Number.NEGATIVE_INFINITY;
  let prayer: PrayerSession | null = null;
  /** The cues of a verdict, taken in its tap and held until the door reaches the beat they belong to. */
  let held: { readonly beat: DoorBeat; readonly cues: (() => void)[]; readonly deadline: ReturnType<typeof setTimeout> } | null = null;

  function dropCues(): void {
    if (held !== null) clearTimeout(held.deadline);
    held = null;
  }

  /** The door has reached this beat, or its deadline has come with no word from the door: the cues held for it are given, once. */
  function giveCues(beat: DoorBeat): void {
    if (held === null || held.beat !== beat) return;
    const { cues } = held;
    dropCues();
    for (const give of cues) give();
  }

  function holdCue(beat: DoorBeat, give: () => void): void {
    if (held !== null && held.beat !== beat) dropCues();
    held ??= { beat, cues: [], deadline: setTimeout(() => giveCues(beat), beatDeadlineMs(beat)) };
    held.cues.push(give);
  }

  function stopScan(): void {
    if (scanTimer !== null) clearTimeout(scanTimer);
    scanTimer = null;
  }

  function endPrayer(): void {
    prayer?.stop();
    prayer = null;
  }

  /** Reads the feed one frame at a time, a tick apart, and runs each read through the gate. */
  function scan(session: number, video: HTMLVideoElement, reader: FoodDetector): void {
    let state: GateState = GATE_START;
    let failures = 0;
    const tick = (): void => {
      scanTimer = null;
      if (session !== cameraSession) return;
      const started = host.monotonic();
      reader
        .detect(video)
        .then(
          (digits) => {
            failures = 0;
            return digits;
          },
          () => {
            failures += 1;
            return null;
          },
        )
        .then((digits) => {
          if (session !== cameraSession) return;
          const now = host.monotonic();
          host.probe?.decodeMs?.(now - started);
          const result = reduceGate(state, digits, now);
          state = result.state;
          if (result.event !== null) {
            if (result.event.type === 'barcodeLocked') host.probe?.decoded?.(result.event.gtin14);
            host.dispatch(result.event);
          }
          if (session !== cameraSession || state.phase === 'locked' || failures >= MAX_DETECT_FAILURES) return;
          // The next read starts a tick after this one started, so a slow decode does not stretch the gate.
          scanTimer = setTimeout(tick, Math.max(0, DETECTOR_TICK_MS - (now - started)));
        });
    };
    tick();
  }

  function startScan(session: number, video: HTMLVideoElement): void {
    detector ??= devices.createDetector();
    detector.then(
      (reader) => {
        if (session !== cameraSession) return;
        host.probe?.detector?.(reader.path);
        scan(session, video, reader);
      },
      () => {
        // No detector on this phone. "Type the number" is on the screen, and the next look tries again.
        detector = null;
      },
    );
  }

  function startCamera(facing: CameraFacing): void {
    stopScan();
    endPrayer();
    const session = (cameraSession += 1);
    running = null;
    const failed = (name: CameraErrorName): void => {
      if (session === cameraSession) host.dispatch({ type: 'cameraFailed', name });
    };
    const video = host.video();
    if (video === null) {
      failed('NotFoundError');
      return;
    }
    host.dropStill();
    devices
      .startCamera(facing, video, () => {
        if (session !== cameraSession) return;
        running = null;
        failed('AbortError');
      })
      .then(
        (result) => {
          if (session !== cameraSession) return;
          if (!result.ok) {
            failed(result.name);
            return;
          }
          running = facing;
          host.dispatch({ type: 'cameraStarted' });
          if (session === cameraSession && facing === 'rear') startScan(session, video);
        },
        () => failed('AbortError'),
      );
  }

  function stopCamera(): void {
    cameraSession += 1;
    stopScan();
    endPrayer();
    // Only the rear camera leaves a still: the front camera looks at a person.
    if (running === 'rear') host.holdStill();
    running = null;
    devices.stopCamera();
  }

  function lookup(gtin14: string): void {
    lookupInHand?.abort();
    const mine = new AbortController();
    lookupInHand = mine;
    const answer = (result: LookupResult): void => {
      if (lookupInHand !== mine) return;
      lookupInHand = null;
      host.dispatch({ type: 'lookupDone', gtin14, observation: classifyFood(result), name: productName(result) });
    };
    devices.lookup(gtin14, mine.signal, host.cachedFact).then(answer, () => answer(FAILED));
  }

  function abortLookup(): void {
    lookupInHand?.abort();
    lookupInHand = null;
  }

  /** One input to the qibla gate, and what the machine should hear of it. */
  function feed(input: QiblaInput): void {
    if (gate === null) return;
    const now = host.monotonic();
    const result = reduceQibla(gate, input, now);
    gate = result.state;
    const settled = result.observation !== null;
    // A position moves no dial. A heading moves it at most thirty times a second. The settle is never held back.
    if (!settled && (input.kind === 'location' || now - dialAt < DIAL_INTERVAL_MS)) return;
    dialAt = now;
    // One settle per opening: after it the gate is put down, whatever the sensors still send.
    if (settled) gate = null;
    host.dispatch({ type: 'qiblaReading', deltaDeg: result.deltaDeg, trusted: result.trusted, accuracy: result.accuracy, observation: result.observation });
  }

  function startSensors(): void {
    const session = (sensorSession += 1);
    gate = null;
    dialAt = Number.NEGATIVE_INFINITY;
    devices
      .startSensors((input) => {
        if (session === sensorSession) feed(input);
      })
      .then(
        (outcome) => {
          if (session !== sensorSession) return;
          if (!outcome.started) {
            // A session that was stopped was not refused.
            if (outcome.reason !== 'stopped') host.dispatch({ type: 'sensorsRefused' });
            return;
          }
          // The 12 s the gate allows run from here and not from the tap, or the prompts would eat them.
          gate = initialQiblaGate(host.monotonic());
          host.dispatch({ type: 'sensorsStarted' });
          if (session === sensorSession) feed({ kind: 'location', position: outcome.position });
        },
        () => {
          if (session === sensorSession) host.dispatch({ type: 'sensorsRefused' });
        },
      );
  }

  function stopSensors(): void {
    sensorSession += 1;
    gate = null;
    devices.stopSensors();
  }

  function loadPose(): void {
    const session = cameraSession;
    const failed = (): void => {
      if (session === cameraSession) host.dispatch({ type: 'poseFailed' });
    };
    if (devices.filmed === null) {
      failed();
      return;
    }
    devices
      .filmed()
      .then(async (filmed) => {
        await filmed.loadPose((fraction) => {
          if (session === cameraSession) host.dispatch({ type: 'poseProgress', fraction });
        });
        if (session !== cameraSession) {
          // The person backed out while it loaded. The model is given back, or its memory stays taken for the life of the page.
          filmed.closePose();
          return;
        }
        const video = host.video();
        const intended = host.intended();
        if (video === null || intended === null) {
          // Nothing to watch: the model is given back before the machine hears of the failure.
          filmed.closePose();
          failed();
          return;
        }
        host.dispatch({ type: 'poseReady' });
        if (session !== cameraSession) return;
        endPrayer();
        prayer = filmed.startSession({ video, intended, dispatch: host.dispatch, busy: host.doorMoving, probe: host.probe });
      })
      .catch(failed);
  }

  function runEffect(effect: Effect): void {
    switch (effect.type) {
      case 'startCamera':
        return startCamera(effect.facing);
      case 'stopCamera':
        return stopCamera();
      case 'startSensors':
        return startSensors();
      case 'stopSensors':
        return stopSensors();
      case 'lookup':
        return lookup(effect.gtin14);
      case 'abortLookup':
        return abortLookup();
      case 'loadPose':
        return loadPose();
      case 'holdWake':
        // False is unsupported, refused or hidden. None of them is an error to act on.
        void devices.holdWake().catch(() => false);
        return undefined;
      case 'releaseWake':
        return devices.releaseWake();
      case 'vibrate': {
        const { cue, beat } = effect;
        if (beat === undefined) devices.vibrate(cue);
        else holdCue(beat, () => devices.vibrate(cue));
        return undefined;
      }
      case 'sound': {
        // A cue is only asked for while sound is on. A preference saved on an earlier visit has
        // no audio context yet, so it is built here, on the first cue, and not when the page loads.
        // That is inside the tap also when the cue itself waits for the door.
        devices.setSoundEnabled(true);
        const { cue, beat } = effect;
        if (beat === undefined) devices.cue(cue);
        else holdCue(beat, () => devices.cue(cue));
        return undefined;
      }
      case 'speak':
        devices.speak(effect.texts, effect.lang);
        return undefined;
      case 'focusInput':
        return host.focusDigits();
      case 'saveSound':
        // The store writes the preference. The audio context has to be built inside this tap as well.
        return devices.setSoundEnabled(effect.on);
      case 'animate':
        // The canvas draws from the screen model's door, which says the same thing. A door sent on a new move leaves
        // the beat of its last one behind: a person who left before the answer, or a sealed repeat, is given no cue (L13).
        return dropCues();
      case 'fire':
        // Drawn by the canvas as well.
        return undefined;
      case 'seal':
      case 'recordRepeat':
      case 'recordScan':
      case 'recordStop':
      case 'recordOpening':
      case 'holdQuestion':
      case 'cacheFact':
      case 'markMaxim':
      case 'markHandover':
      case 'saveConsent':
      case 'saveLang':
        // Guard writes: the store applies them.
        return undefined;
      default:
        return assertNever(effect);
    }
  }

  return {
    runEffect,
    doorBeat: giveCues,
    readWitness: () => prayer?.witness() ?? 'none',
    dispose() {
      dropCues();
      stopCamera();
      stopSensors();
      abortLookup();
      devices.releaseWake();
    },
  };
}
