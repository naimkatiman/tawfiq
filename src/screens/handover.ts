/**
 * The handover notice (S16): shown once when the app has answered one check several times,
 * in place of a sealed screen or after "Done". It reports what scholars advise and where, and
 * gives a route to a person (L23). Every word is `notice.handover` as the ruleset writes it.
 */
import type { ModelOf, PhaseOf } from '../contract';
import { appText } from '../i18n/strings';
import { AT_REST, arrive, setting } from './doors';
import { chipOf, draftLine, shared, tokenOf, type Frame } from './frame';
import { isDraftEntry, needNotice, textIn } from './lines';

export function handoverModel(_phase: PhaseOf<'handover'>, { lang, ruleset }: Frame): ModelOf<'handover'> {
  const notice = needNotice(ruleset, 'notice.handover');
  if (notice.rest === null) throw new Error('notice.handover holds no body line');
  const draft = isDraftEntry(notice, lang);
  const token = tokenOf(draft);
  const title = textIn(notice.key, lang, 'notice.handover.key');
  // No motion and no reward: the token is held out on a matte door that stands at half size above the slab.
  const door = arrive(setting({ pose: 'ask', fired: true }, token, { form: 'sealed', view: 'source' }), { ...AT_REST, token }, 'dissolve');
  return {
    ...shared(lang, door, { announce: title }),
    layout: 'handover',
    screen: 'S16',
    title,
    body: textIn(notice.rest, lang, 'notice.handover.rest'),
    draft: draftLine(draft, lang),
    routes: notice.routes.map((route, i) => ({ label: textIn(route.label, lang, `notice.handover.routes.${i}`), url: route.url })),
    chip: chipOf(notice, lang, draft, 'top'),
    close: appText('action.close', lang),
  };
}
