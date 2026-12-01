/**
 * The root. It draws the app a person uses, and in a review build it first lets the query
 * string choose between that app, a shot and perf mode.
 *
 * L19: the public build has no reviewer mode, no shot mode and no perf mode. The flag below is
 * a literal the bundler replaces, so the import of the review code, the code itself and every
 * reading of the query string are gone from that build. It also never names the full ruleset:
 * the strings of an entry the block rule withholds are not in the file a user downloads.
 */
import { Suspense, lazy } from 'react';
import { LiveApp } from './app/LiveApp';
import { RULESET_FOR_USERS } from './ruleset/ruleset';

const ReviewShell = import.meta.env.DEV || import.meta.env.VITE_REVIEW === '1' ? lazy(() => import('./app/review/ReviewShell')) : null;

export function App() {
  if (ReviewShell === null) return <LiveApp ruleset={RULESET_FOR_USERS} review={false} />;
  return (
    <Suspense fallback={null}>
      <ReviewShell />
    </Suspense>
  );
}
