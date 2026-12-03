/**
 * Internal consistency of the pixel targets. Each check compares two statements the spec
 * makes independently (a y range against a type style's line height, a size against a
 * position, one zone against the next), so a typo in one of them shows up here before a
 * shot is rendered. Whether the 3D door really lands on these targets is gate G16, in
 * `src/door/layout.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import {
  BACKDROP,
  CANVAS,
  CENTRE_X,
  CONSENT,
  DENIED,
  DOCK_LINE,
  DOCK_PANEL,
  DOCK_ROW,
  DOOR,
  FOOD_LOOK,
  FRAME,
  HOME,
  HOME_CENTRE,
  HOME_DOOR,
  HOME_DROP,
  HOME_LIFT,
  LIMITS,
  LINE_WIDTH,
  PRAYER_START,
  PRAYER_WATCH,
  QUESTION,
  SCRIM,
  SEALED,
  SOURCE,
  STANDARD_DROP,
  TOP_BAR,
  TOP_PANEL,
  TYPE,
  VERDICT,
  ZONES,
  boxOfDisc,
  height,
  toCanvas,
  width,
  type Box,
  type Span,
  type TextBox,
} from './stage';

const inside = (inner: Box, outer: Box): boolean =>
  inner.left >= outer.left && inner.right <= outer.right && inner.top >= outer.top && inner.bottom <= outer.bottom;
const within = (inner: Span, outer: Span): boolean => inner.top >= outer.top && inner.bottom <= outer.bottom;
const overlaps = (a: Box, b: Box): boolean => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const midX = (box: Box): number => (box.left + box.right) / 2;
const midY = (span: Span): number => (span.top + span.bottom) / 2;
const SCREEN: Box = { left: 0, top: 0, right: FRAME.width, bottom: FRAME.height };

describe('shared frame', () => {
  it('orders the zones top to bottom inside the safe area', () => {
    expect(ZONES.topBar.top).toBe(FRAME.safeTop);
    expect(ZONES.dock.bottom).toBe(FRAME.height - FRAME.safeBottom);
    expect(ZONES.topBar.bottom).toBeLessThanOrEqual(ZONES.line.top);
    expect(ZONES.line.bottom).toBeLessThan(ZONES.dock.top);
    expect(ZONES.stage.bottom).toBeLessThanOrEqual(ZONES.dock.top);
    for (const zone of Object.values(ZONES)) expect(zone.bottom).toBeGreaterThan(zone.top);
  });

  it('makes the canvas the stage zone at full width, 390 x 524 (section 4.3)', () => {
    expect(CANVAS).toEqual({ left: 0, right: FRAME.width, top: ZONES.stage.top, bottom: ZONES.stage.bottom });
    expect([width(CANVAS), height(CANVAS)]).toEqual([390, 524]);
  });

  it('sets text 342 wide between the gutters and centres on x 195', () => {
    expect(LINE_WIDTH).toBe(342);
    expect(CENTRE_X).toBe(195);
    expect(LINE_WIDTH + 2 * FRAME.gutter).toBe(FRAME.width);
  });

  it('keeps the top panel solid over the whole line zone, then fades to nothing in order', () => {
    expect(TOP_PANEL.solidTo).toBe(ZONES.line.bottom);
    const ys = [TOP_PANEL.solidTo, ...TOP_PANEL.stops.map((s) => s.y)];
    const opacities = [TOP_PANEL.opacity, ...TOP_PANEL.stops.map((s) => s.opacity)];
    for (let i = 1; i < ys.length; i += 1) {
      expect(ys[i]).toBeGreaterThan(ys[i - 1] ?? Infinity);
      expect(opacities[i]).toBeLessThan(opacities[i - 1] ?? -Infinity);
    }
    expect(opacities.at(-1)).toBe(0);
    // The door apex must sit under the fade's end or the panel reads as a letterbox bar.
    expect(DOOR.frame.top).toBeGreaterThan(TOP_PANEL.solidTo);
  });

  it('starts the dock panel where the canvas ends and fades in above it', () => {
    expect(DOCK_PANEL.solidFrom).toBe(CANVAS.bottom);
    expect(DOCK_PANEL.fadeFrom).toBeLessThan(DOCK_PANEL.solidFrom);
    expect(DOCK_PANEL.opacity).toBeGreaterThan(TOP_PANEL.opacity);
    expect(DOCK_PANEL.solidFrom).toBeLessThanOrEqual(ZONES.dock.top);
  });

  it('fits the top bar controls to the bar', () => {
    expect(height(TOP_BAR.close)).toBe(ZONES.topBar.bottom - ZONES.topBar.top);
    expect(width(TOP_BAR.close)).toBe(height(TOP_BAR.close));
    expect(TOP_BAR.close.top).toBe(ZONES.topBar.top);
    expect(TOP_BAR.wordmarkX).toBe(FRAME.gutter);
    expect(TOP_BAR.privacy.x).toBe(CENTRE_X);
    expect(TOP_BAR.privacy.y).toBe(midY(ZONES.topBar));
    expect(TOP_BAR.langHitHeight).toBeGreaterThanOrEqual(LIMITS.minTouch);
  });
});

describe('door targets', () => {
  const symmetric: readonly Box[] = [DOOR.frame, DOOR.doorway, DOOR.boltsDown, DOOR.plinthFront];

  it('are symmetric about the centre line', () => {
    for (const box of symmetric) expect(midX(box)).toBe(CENTRE_X);
    expect(DOOR.tokenSeat.x).toBe(CENTRE_X);
    expect(DOOR.tokenOffered.x).toBe(CENTRE_X);
    const [left, centre, right] = DOOR.roundels;
    expect(centre.x).toBe(CENTRE_X);
    expect(centre.x - left.x).toBe(right.x - centre.x);
    expect(new Set(DOOR.roundels.map((r) => r.y)).size).toBe(1);
    expect(new Set(DOOR.roundels.map((r) => r.diameter)).size).toBe(1);
  });

  it('all lie inside the canvas', () => {
    const boxes: readonly Box[] = [
      DOOR.frame, DOOR.doorway, DOOR.boltsDown, DOOR.plinthFront, DOOR.dial,
      boxOfDisc(DOOR.tokenSeat), ...DOOR.roundels.map(boxOfDisc),
    ];
    for (const box of boxes) expect(inside(box, CANVAS)).toBe(true);
    for (const span of [DOOR.plinthTop, DOOR.ground, SOURCE.door]) expect(within(span, CANVAS)).toBe(true);
  });

  it('nest the way the object is built: doorway in frame, seat above the doorway, plinth under the frame', () => {
    expect(inside(DOOR.doorway, DOOR.frame)).toBe(true);
    expect(inside(boxOfDisc(DOOR.tokenSeat), DOOR.frame)).toBe(true);
    expect(boxOfDisc(DOOR.tokenSeat).bottom).toBeLessThanOrEqual(DOOR.doorway.top);
    expect(DOOR.plinthTop.top).toBe(DOOR.frame.bottom);
    expect(DOOR.plinthFront.top).toBe(DOOR.plinthTop.bottom);
    expect(width(DOOR.plinthFront)).toBeGreaterThan(width(DOOR.frame));
    for (const roundel of DOOR.roundels) expect(inside(boxOfDisc(roundel), DOOR.plinthFront)).toBe(true);
  });

  it('put the offered token below its seat and in front of the leaves', () => {
    expect(DOOR.tokenOffered.y).toBeGreaterThan(boxOfDisc(DOOR.tokenSeat).bottom);
    expect(DOOR.tokenOffered.y).toBeGreaterThan(DOOR.doorway.top);
    expect(DOOR.tokenOffered.y).toBeLessThan(DOOR.boltsDown.top);
  });

  it('lay the bolts across the whole doorway, anchored on the jambs', () => {
    expect(DOOR.boltsDown.left).toBeLessThan(DOOR.doorway.left);
    expect(DOOR.boltsDown.right).toBeGreaterThan(DOOR.doorway.right);
    expect(DOOR.boltsDown.left).toBeGreaterThan(DOOR.frame.left);
    expect(DOOR.boltsDown.right).toBeLessThan(DOOR.frame.right);
    expect(within(DOOR.boltsDown, DOOR.doorway)).toBe(true);
  });

  it('agree with the openings section 4.3 computes from the 158 px doorway', () => {
    expect(width(DOOR.doorway)).toBe(158);
    expect(DOOR.lookingOpening).toBeLessThan(width(DOOR.doorway));
    // 85 degrees is less open than 88, and far more open than the 24 degree gap.
    const proceedOpening = width(DOOR.doorway) - 2 * DOOR.proceedBlade;
    expect(proceedOpening).toBeLessThan(DOOR.lookingOpening);
    expect(DOOR.heldGap).toBeLessThan(proceedOpening);
    expect(DOOR.heldGap).toBeGreaterThan(0);
    expect(DOOR.tokenSeat.diameter).toBe(62);
    expect(DOOR.tokenOffered.diameter).toBe(DOOR.tokenSeat.diameter);
    expect(DOOR.roundels[0].diameter).toBe(54);
  });

  it('start the doorway arch between its top and its threshold, above the bolts', () => {
    expect(DOOR.doorwaySpring).toBeGreaterThan(DOOR.doorway.top);
    expect(DOOR.doorwaySpring).toBeLessThan(DOOR.boltsDown.top);
    expect(DOOR.doorwaySpring).toBeLessThan(DOOR.doorway.bottom);
  });

  it('meet the floors gate G16 names', () => {
    expect(DOOR.plinthTop.bottom - DOOR.plinthTop.top).toBeGreaterThanOrEqual(LIMITS.minPlinthBand);
    for (const roundel of DOOR.roundels) expect(roundel.diameter).toBeGreaterThanOrEqual(LIMITS.minTouch);
    // Cook round 34: the S01 labels hang under home's plinth, which stands HOME_LIFT higher.
    expect(HOME.labels.top).toBeGreaterThanOrEqual(HOME_DOOR.plinthFront.bottom);
    expect(inside(DOOR.dial, CANVAS)).toBe(true);
    // Cook round 23: the dial's lowest mark stands under the door and plinth, inside the canvas with a few px to spare.
    expect(DOOR.dialFoot).toBeGreaterThan(DOOR.dial.bottom);
    expect(DOOR.dialFoot).toBeLessThanOrEqual(CANVAS.bottom - 8);
  });

  // Cook round 34, lead decision: home's picture is the standard one lifted, its crown still inside the canvas.
  it('lift every home target by HOME_LIFT, x unmoved, the crown inside the canvas', () => {
    expect(HOME_DROP).toBe(STANDARD_DROP - HOME_LIFT);
    expect(DOOR.frame.top - HOME_DOOR.frame.top).toBe(HOME_LIFT);
    expect(HOME_DOOR.frame.left).toBe(DOOR.frame.left);
    expect(DOOR.plinthFront.bottom - HOME_DOOR.plinthFront.bottom).toBe(HOME_LIFT);
    expect(DOOR.ground.bottom - HOME_DOOR.ground.bottom).toBe(HOME_LIFT);
    HOME_DOOR.roundels.forEach((roundel, i) => expect((DOOR.roundels[i]?.y ?? 0) - roundel.y).toBe(HOME_LIFT));
    expect(HOME_DOOR.frame.top).toBeGreaterThanOrEqual(CANVAS.top);
    expect(HOME_CENTRE.pillBottom).toBe(721);
  });

  it('convert to canvas coordinates by the canvas origin only', () => {
    const local = toCanvas(DOOR.frame);
    expect([width(local), height(local)]).toEqual([width(DOOR.frame), height(DOOR.frame)]);
    expect(local.top).toBe(DOOR.frame.top - CANVAS.top);
    expect(local.left).toBe(DOOR.frame.left - CANVAS.left);
    expect(toCanvas(CANVAS)).toEqual({ left: 0, top: 0, right: width(CANVAS), bottom: height(CANVAS) });
  });

  it('centre the backdrop falloff on the door, inside the doorway', () => {
    expect(BACKDROP.centre.x).toBe(CENTRE_X);
    expect(BACKDROP.centre.y).toBeGreaterThan(DOOR.doorway.top);
    expect(BACKDROP.centre.y).toBeLessThan(DOOR.doorway.bottom);
    expect(BACKDROP.proceedRadius).toBeGreaterThan(BACKDROP.radius);
  });
});

describe('text boxes', () => {
  const boxes: Readonly<Record<string, TextBox>> = {
    'V key': VERDICT.key, 'V rest': VERDICT.rest, 'V draft': VERDICT.draft, 'dock line': DOCK_LINE,
    'Q subject': QUESTION.subject, 'Q question': QUESTION.question, 'Q draft': QUESTION.draft, 'Q labels': QUESTION.labels,
    'S01 labels': HOME.labels, 'S02 link': FOOD_LOOK.link, 'S07 title': SEALED.title, 'S07 time': SEALED.time,
    'S17 title': DENIED.title, 'S17 detail': DENIED.detail,
  };

  it('are exactly as tall as their lines of their type style', () => {
    for (const [name, box] of Object.entries(boxes)) {
      expect(box.bottom - box.top, name).toBe(box.lines * TYPE[box.style].line);
    }
  });

  it('use the styles section 3.2 assigns', () => {
    expect([VERDICT.key.style, VERDICT.rest.style, VERDICT.draft.style, DOCK_LINE.style]).toEqual(['key', 'line', 'small', 'body']);
    expect([QUESTION.question.style, QUESTION.question.lines]).toEqual(['question', 2]);
    expect([SEALED.title.style, SEALED.time.style]).toEqual(['sealed', 'lead']);
    expect([DENIED.title.style, HOME.labels.style]).toEqual(['question', 'small']);
  });

  it('stack inside the line zone without touching', () => {
    const stacks: readonly (readonly TextBox[])[] = [
      [VERDICT.key, VERDICT.rest, VERDICT.draft],
      [QUESTION.subject, QUESTION.question, QUESTION.draft],
      [SEALED.title, SEALED.time, VERDICT.draft],
      [DENIED.title, DENIED.detail],
    ];
    for (const stack of stacks) {
      stack.forEach((box, i) => {
        expect(within(box, ZONES.line)).toBe(true);
        const previous = stack[i - 1];
        if (previous !== undefined) expect(box.top).toBeGreaterThanOrEqual(previous.bottom);
      });
    }
  });

  it('have a line height above the font size in every style', () => {
    for (const style of Object.values(TYPE)) {
      expect(style.line).toBeGreaterThan(style.size);
      expect(style.strong).toBeGreaterThanOrEqual(style.weight);
    }
  });
});

describe('dock controls', () => {
  it('split the dock into its line and its row', () => {
    expect(DOCK_LINE.top).toBe(ZONES.dock.top);
    expect(DOCK_ROW).toEqual({ top: DOCK_LINE.bottom, bottom: ZONES.dock.bottom });
  });

  it('end the Done and Walk away pills on the right gutter, centred in the row', () => {
    for (const pill of [VERDICT.done, SEALED.leave]) {
      expect(pill.right).toBe(FRAME.width - FRAME.gutter);
      expect(midY(pill)).toBe(midY(DOCK_ROW));
      expect(height(pill)).toBeGreaterThanOrEqual(LIMITS.minTouch);
    }
    expect([VERDICT.done.left, width(VERDICT.done), height(VERDICT.done)]).toEqual([270, 96, 44]);
    expect([width(SEALED.leave), height(SEALED.leave)]).toEqual([140, 44]);
    expect(VERDICT.chip.left).toBe(FRAME.gutter);
    expect(height(VERDICT.chip)).toBe(36);
    expect(midY(VERDICT.chip)).toBe(midY(DOCK_ROW));
    expect(VERDICT.chip.hitHeight).toBeGreaterThanOrEqual(LIMITS.minTouch);
    expect(height(VERDICT.chip)).toBeLessThanOrEqual(VERDICT.chip.hitHeight);
  });

  it('mirror the two answer sockets about the centre, same footprint', () => {
    const { hollowSocket, solidSocket, speak } = QUESTION;
    expect(midX(hollowSocket) + midX(solidSocket)).toBe(FRAME.width);
    expect(midY(hollowSocket)).toBe(midY(solidSocket));
    expect([width(hollowSocket), height(hollowSocket)]).toEqual([88, 88]);
    expect([width(solidSocket), height(solidSocket)]).toEqual([88, 88]);
    expect(midX(speak)).toBe(CENTRE_X);
    expect(midY(speak)).toBe(midY(hollowSocket));
    expect(overlaps(speak, hollowSocket) || overlaps(speak, solidSocket)).toBe(false);
    expect(width(speak)).toBeGreaterThanOrEqual(LIMITS.minTouch);
  });

  it('seat the sockets under the stage objects and above their labels', () => {
    expect(QUESTION.hollowSocket.top).toBeGreaterThanOrEqual(DOOR.ground.bottom);
    expect(QUESTION.hollowSocket.bottom).toBeLessThanOrEqual(QUESTION.labels.top);
    expect(QUESTION.labels.bottom).toBe(ZONES.dock.bottom);
    expect(inside(QUESTION.hollowSocket, SCREEN) && inside(QUESTION.solidSocket, SCREEN)).toBe(true);
  });

  it('keep the ring and the disc inside a socket at a bright-area ratio of about 1.65', () => {
    const { ring, disc, hollowSocket } = QUESTION;
    expect(ring.diameter).toBeLessThanOrEqual(width(hollowSocket));
    expect(disc.diameter).toBeLessThanOrEqual(ring.diameter);
    const inner = ring.diameter - 2 * ring.stroke;
    expect(inner).toBeGreaterThan(0);
    const ringArea = ring.diameter ** 2 - inner ** 2;
    expect(disc.diameter ** 2 / ringArea).toBeCloseTo(1.65, 2);
  });

  it('give every other control the 44 px floor and keep it on screen', () => {
    const controls: Readonly<Record<string, Box>> = {
      consent: CONSENT.button, ring: boxOfDisc(PRAYER_START.ring),
      stack0: PRAYER_START.stacks[0], stack1: PRAYER_START.stacks[1], stack2: PRAYER_START.stacks[2],
    };
    for (const [name, box] of Object.entries(controls)) {
      expect(Math.min(width(box), height(box)), name).toBeGreaterThanOrEqual(LIMITS.minTouch);
      expect(box.left, name).toBeGreaterThanOrEqual(FRAME.gutter);
      expect(box.right, name).toBeLessThanOrEqual(FRAME.width - FRAME.gutter);
      expect(box.bottom, name).toBeLessThanOrEqual(ZONES.dock.bottom);
    }
    expect(FOOD_LOOK.linkHitHeight).toBeGreaterThanOrEqual(LIMITS.minTouch);
    expect(within(FOOD_LOOK.link, DOCK_ROW)).toBe(true);
    expect(within(HOME.pill, DOCK_ROW)).toBe(true);
  });

  it('size the consent button to the text width', () => {
    expect([width(CONSENT.button), height(CONSENT.button)]).toEqual([LINE_WIDTH, 52]);
    expect(CONSENT.button.top).toBe(748);
  });

  it('draw the stair stacks inside their hit areas, on the ring row, without overlap', () => {
    const { stacks, ring, barHeight, barWidths } = PRAYER_START;
    expect(stacks.map((s) => s.left)).toEqual([44, 112, 180]);
    for (const stack of stacks) {
      expect([width(stack), height(stack)]).toEqual([56, 56]);
      expect(midY(stack)).toBe(ring.y);
      expect(barHeight * barWidths.length).toBeLessThanOrEqual(height(stack));
      expect(Math.max(...barWidths)).toBeLessThanOrEqual(width(stack));
    }
    expect(overlaps(stacks[0], stacks[1]) || overlaps(stacks[1], stacks[2])).toBe(false);
    expect(overlaps(stacks[2], boxOfDisc(ring))).toBe(false);
    expect([...barWidths].sort((a, b) => b - a)).toEqual([...barWidths]);
    expect(barWidths).toHaveLength(4);
  });

  it('put the dark screen marks inside the dock', () => {
    expect(PRAYER_WATCH.noteY).toBeGreaterThan(ZONES.dock.top);
    expect(PRAYER_WATCH.privacyY).toBeGreaterThan(PRAYER_WATCH.noteY);
    expect(PRAYER_WATCH.privacyY).toBeLessThanOrEqual(ZONES.dock.bottom);
  });
});

describe('source view and scrims', () => {
  it('shrinks the door to about half and raises the slab under it', () => {
    const ratio = (SOURCE.door.bottom - SOURCE.door.top) / height(DOOR.frame);
    expect(ratio).toBeGreaterThan(0.45);
    expect(ratio).toBeLessThan(0.65);
    expect(SOURCE.slabTop).toBeGreaterThan(SOURCE.door.bottom);
    expect(SOURCE.footer.top).toBeGreaterThan(SOURCE.slabTop);
    expect(SOURCE.footer.bottom).toBeLessThanOrEqual(ZONES.dock.bottom);
    expect(SOURCE.footer.bottom - SOURCE.footer.top).toBeGreaterThanOrEqual(SOURCE.rowHeight);
    expect(SOURCE.rowHeight).toBeGreaterThanOrEqual(LIMITS.minTouch);
  });

  it('never darkens the inside of the doorway more than the outside', () => {
    for (const [name, scrim] of Object.entries(SCRIM)) {
      expect(scrim.inside, name).toBeLessThanOrEqual(scrim.outside);
      expect(scrim.outside, name).toBeGreaterThan(0);
      expect(scrim.outside, name).toBeLessThan(1);
    }
  });

  it('orders the scrims by how closed the door is, with stop the darkest stage', () => {
    expect(SCRIM.looking.outside).toBeLessThan(SCRIM.held.outside);
    expect(SCRIM.held.outside).toBeLessThan(SCRIM.stop.outside);
    expect(SCRIM.stop.inside).toBe(Math.max(...Object.values(SCRIM).map((s) => s.inside)));
    expect(Object.values(SCRIM).filter((s) => s.blurPx > 0)).toEqual([SCRIM.proceed]);
  });
});
