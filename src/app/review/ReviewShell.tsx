/**
 * The door into the review build's extras: shot mode, perf mode, reviewer mode and the live
 * network check. It is the only module of the app that reads the query string.
 *
 * `src/App.tsx` imports this file behind a build flag, as a chunk of its own, so none of it
 * is in the public build, and neither is the full ruleset it hands to the app (L19).
 */
import { useMemo, useState } from 'react';
import type { DetectorPath } from '../../food/detector';
import { RULESET } from '../../ruleset/ruleset';
import { LiveApp, type LiveProbe } from '../LiveApp';
import { PerfApp } from './PerfApp';
import { ShotApp } from './ShotApp';
import { LIVE_OPENINGS, readRequest } from './request';

/** What `scripts/live-net.mjs` reads off the page once the real camera path has run (G12b). */
export interface LiveReport {
  detector: DetectorPath | null;
  /** The digits of the last lock, in their 14 digit form. */
  decoded: string | null;
  /** The phase the app is in. */
  at: string;
}

declare global {
  interface Window {
    __live?: LiveReport;
  }
}

function liveProbe(): LiveProbe {
  const report: LiveReport = { detector: null, decoded: null, at: 'home' };
  window.__live = report;
  return {
    detector: (path) => {
      report.detector = path;
    },
    decoded: (gtin14) => {
      report.decoded = gtin14;
    },
    state: (state) => {
      report.at = state.phase.at;
    },
  };
}

export default function ReviewShell() {
  const [request] = useState(() => readRequest(window.location.search));
  const open = request.kind === 'live' ? request.open : null;
  const probe = useMemo(() => (open === null ? undefined : liveProbe()), [open]);

  switch (request.kind) {
    case 'shot':
      return <ShotApp shot={request.shot} lang={request.lang} longest={request.longest} />;
    case 'perf':
      return <PerfApp request={request.perf} />;
    case 'live':
      return <LiveApp ruleset={RULESET} review={request.review} auto={open === null ? undefined : LIVE_OPENINGS[open]} probe={probe} />;
  }
}
