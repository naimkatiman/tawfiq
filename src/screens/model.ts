/**
 * `describeScreen(appState, lang, ruleset)`: everything one screen shows, as data (spec 9.2).
 *
 * It is pure: no clock, no storage, no environment flag. The same state gives the same model
 * on every machine, which is what lets a shot be a still and a law be a test. Every string in
 * the model is copied from `src/ruleset` or from `src/i18n` (and the few words of `words.ts`),
 * and the draft mark follows the data: whatever is unsigned or unapproved says so (L11).
 *
 * `lang` is passed apart from the state so one state can be rendered in both languages.
 */
import { assertNever, type DescribeScreen, type Phase, type ScreenModel } from '../contract';
import {
  companionModel,
  consentModel,
  deniedModel,
  foodLookModel,
  foodLookupModel,
  foodTypeModel,
  homeModel,
  prayerFramingModel,
  prayerLoadingModel,
  prayerStartModel,
  prayerWatchModel,
  qiblaFindModel,
  waitingModel,
} from './fixed';
import type { Frame } from './frame';
import { handoverModel } from './handover';
import { questionModel } from './question';
import { sourceModel } from './source';
import { sealedModel, verdictModel } from './verdict';

function describePhase(phase: Phase, frame: Frame): ScreenModel {
  switch (phase.at) {
    case 'home':
      return homeModel(frame);
    case 'consent':
      return consentModel(phase, frame);
    case 'waiting':
      return waitingModel(phase, frame);
    case 'denied':
      return deniedModel(phase, frame);
    case 'foodLook':
      return foodLookModel(phase, frame);
    case 'foodType':
      return foodTypeModel(phase, frame);
    case 'foodLookup':
      return foodLookupModel(phase, frame);
    case 'prayerStart':
      return prayerStartModel(phase, frame);
    case 'prayerLoading':
      return prayerLoadingModel(phase, frame);
    case 'prayerFraming':
      return prayerFramingModel(phase, frame);
    case 'prayerWatch':
      return prayerWatchModel(phase, frame);
    case 'qiblaFind':
      return qiblaFindModel(phase, frame);
    case 'question':
      return questionModel(phase, frame);
    case 'verdict':
      return verdictModel(phase, frame);
    case 'sealed':
      return sealedModel(phase, frame);
    case 'handover':
      return handoverModel(phase, frame);
    case 'source':
      // The view sits over the screen it was opened from, whose door it keeps (on the Ink stage).
      return sourceModel(phase, frame, describePhase(phase.under, frame));
    case 'companion':
      return companionModel(phase, frame);
    default:
      return assertNever(phase);
  }
}

export const describeScreen: DescribeScreen = (appState, lang, ruleset) => describePhase(appState.phase, { state: appState, lang, ruleset });
