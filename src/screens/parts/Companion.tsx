/**
 * S27: Daily Muslim Companion slab seated under the elevated compact 3D ceramic door.
 *
 * Six daily Muslim activities — Prayer Times & Hijri, Purity / Taharah checks, In-Prayer doubts,
 * Authentic Adhkar & Tasbih, Fasting Tracker & checks, and Zakat Calculator — running 100% offline
 * with local-only persistence (L18) and RAW-verified primary citations.
 */
import { useEffect, useMemo, useState } from 'react';
import { COMPANION_TABS, type CompanionTab, type Lang, type ModelOf } from '../../contract';
import { SOURCE } from '../../contract/stage';
import { ADHKAR_GROUPS, ADHKAR_GROUP_LABELS, ADHKAR_ITEMS, type AdhkarGroup } from '../../daily/adhkar';
import { fastingHighlight, formatHijri, toHijri } from '../../daily/hijri';
import {
  CITIES,
  METHOD_IDS,
  PRAYER_LABELS,
  PRAYER_METHODS,
  PRAYER_SLOTS,
  computePrayerTimes,
  findNextPrayer,
  formatCountdown,
  formatMinutes,
  type AsrSchool,
  type Coords,
  type MethodId,
  type PrayerSlot,
} from '../../daily/prayerTimes';
import { DAILY_RULINGS, rulingsByDomain, type DailyBranch, type DailyRuling, type DailyRulingDomain } from '../../daily/rulings';
import {
  loadProgress,
  loadSettings,
  saveProgress,
  saveSettings,
  todayDateKey,
  type DailyProgress,
  type DailySettings,
  type FastKind,
} from '../../daily/storage';
import {
  CURRENCIES,
  CURRENCY_PRESETS,
  NISAB_GOLD_GRAMS,
  ZAKAT_SOURCES,
  calculateFitrah,
  calculateIncomeZakat,
  calculateWealthZakat,
  nisabValue,
  type CurrencyCode,
} from '../../daily/zakat';
import { vars } from '../place';
import { SOURCE_VIEW } from '../targets';
import type { Send } from './controls';
import { ChevronGlyph } from './glyphs';

const COMP_SLAB = vars({
  '--slab-t': SOURCE_VIEW.slabTop,
  '--slab-r': SOURCE.slabRadius,
  '--row': SOURCE.rowHeight,
  '--foot-t': SOURCE.footer.top,
  '--foot-h': SOURCE.footer.bottom - SOURCE.footer.top,
});

const TAB_LABELS: Readonly<Record<CompanionTab, Readonly<Record<Lang, string>>>> = {
  times: { en: 'Times', ms: 'Waktu' },
  purity: { en: 'Purity', ms: 'Taharah' },
  prayer: { en: 'Prayer', ms: 'Solat' },
  adhkar: { en: 'Adhkar', ms: 'Zikir' },
  fasting: { en: 'Fasting', ms: 'Puasa' },
  zakat: { en: 'Zakat', ms: 'Zakat' },
};

function OutsideLink({ href, children }: { readonly href: string; readonly children: React.ReactNode }) {
  return (
    <a className="tq-row tq-row-link tq-small" href={href} target="_blank" rel="noopener noreferrer">
      <span className="tq-row-main">{children}</span>
      <ChevronGlyph />
    </a>
  );
}

/** Interactive binary fiqh check list that drives the live 3D Ceramic Door above the slab. */
function RulingChecks({
  domain,
  lang,
  send,
  selectedId,
  onSelect,
}: {
  readonly domain: DailyRulingDomain;
  readonly lang: Lang;
  readonly send: Send;
  readonly selectedId: string | null;
  readonly onSelect: (id: string | null) => void;
}) {
  const rulings = useMemo(() => rulingsByDomain(domain), [domain]);
  const active: DailyRuling | null = useMemo(
    () => (selectedId === null ? null : DAILY_RULINGS.find((item) => item.id === selectedId) ?? null),
    [selectedId],
  );
  const [branch, setBranch] = useState<'hollow' | 'solid' | null>(null);

  useEffect(() => {
    setBranch(null);
  }, [selectedId]);

  const choose = (choice: 'hollow' | 'solid', chosen: DailyBranch): void => {
    setBranch(choice);
    send({ type: 'companionOutcome', outcome: chosen.outcome });
  };

  const closeCheck = (): void => {
    setBranch(null);
    onSelect(null);
    send({ type: 'companionOutcome', outcome: null });
  };

  if (active === null) {
    return (
      <ul className="tq-rows">
        {rulings.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              className="tq-row tq-row-link tq-body is-strong"
              onClick={() => {
                onSelect(item.id);
                send({ type: 'companionOutcome', outcome: null });
              }}
            >
              <span className="tq-row-main">{item.title[lang]}</span>
              <ChevronGlyph />
            </button>
          </li>
        ))}
      </ul>
    );
  }

  const resolved = branch === null ? null : active[branch];

  return (
    <div className="tq-comp-stack">
      <div className="tq-comp-row-between">
        <button type="button" className="tq-comp-btn is-small" onClick={closeCheck}>
          {lang === 'en' ? 'All checks' : 'Semua semakan'}
        </button>
        <span className="tq-comp-badge">{active.evidence[0]?.short ?? ''}</span>
      </div>

      <div className="tq-comp-card">
        <p className="tq-body is-strong">{active.title[lang]}</p>
        <p className="tq-small is-mist">{active.question[lang]}</p>
        <div className="tq-comp-stack">
          <button
            type="button"
            className={`tq-comp-btn${branch === 'hollow' ? ' is-primary' : ''}`}
            onClick={() => choose('hollow', active.hollow)}
          >
            {active.hollow.answerLabel[lang]}
          </button>
          <button
            type="button"
            className={`tq-comp-btn${branch === 'solid' ? ' is-primary' : ''}`}
            onClick={() => choose('solid', active.solid)}
          >
            {active.solid.answerLabel[lang]}
          </button>
        </div>
      </div>

      {resolved === null ? null : (
        <div className="tq-comp-card">
          <p className="tq-comp-verdict-key">{resolved.key[lang]}</p>
          <p className="tq-small is-mist">{resolved.rest[lang]}</p>
          {active.maximArabic === null ? null : (
            <p className="tq-comp-arabic" lang="ar" dir="rtl">
              {active.maximArabic}
            </p>
          )}
          {active.maximText === null ? null : <p className="tq-small is-mist">{active.maximText[lang]}</p>}
          {active.schoolNote === null ? null : <p className="tq-small is-hush">{active.schoolNote[lang]}</p>}
          {active.limits.length === 0 ? null : (
            <ul className="tq-limits tq-small is-hush">
              {active.limits.map((limit, idx) => (
                <li key={idx}>{limit[lang]}</li>
              ))}
            </ul>
          )}
          <ul className="tq-rows">
            {active.evidence.map((ev) => (
              <li key={ev.url}>
                <OutsideLink href={ev.url}>
                  <span className="tq-body is-strong">{lang === 'ms' ? (ev.shortMs ?? ev.short) : ev.short}</span>
                  <span className="tq-small is-mist">
                    {ev.label[lang]}
                    {ev.grade === null ? '' : ` · ${ev.grade}`}
                  </span>
                </OutsideLink>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Tab 1: Offline Solar Prayer Times + Hijri Date + 5-Prayer Checklist. */
function TimesView({
  lang,
  settings,
  progress,
  onSettings,
  onTogglePrayer,
  send,
  now,
}: {
  readonly lang: Lang;
  readonly settings: DailySettings;
  readonly progress: DailyProgress;
  readonly onSettings: (next: DailySettings) => void;
  readonly onTogglePrayer: (slot: PrayerSlot) => void;
  readonly send: Send;
  readonly now: Date;
}) {
  const [locError, setLocError] = useState<string | null>(null);
  const [showConfig, setShowConfig] = useState(false);

  const activeCity = CITIES.find((c) => c.id === settings.cityId) ?? CITIES[0];
  const coords: Coords = settings.customCoords ?? {
    lat: activeCity?.lat ?? 3.139,
    lon: activeCity?.lon ?? 101.6869,
    tzHours: activeCity?.tzHours ?? 8,
  };
  const placeName = settings.customCoords ? settings.customCoords.label : (activeCity?.name ?? 'Kuala Lumpur');

  const times = useMemo(() => computePrayerTimes(now, coords, settings.method, settings.asr), [now, coords, settings.method, settings.asr]);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const next = useMemo(() => findNextPrayer(times, nowMinutes), [times, nowMinutes]);
  const hijri = useMemo(() => toHijri(now, settings.hijriOffset), [now, settings.hijriOffset]);
  const doneCount = PRAYER_SLOTS.filter((slot) => progress.prayers[slot]).length;

  const requestGps = (): void => {
    setLocError(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocError(lang === 'en' ? 'Location is unavailable on this browser.' : 'Lokasi tidak tersedia pada pelayar ini.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const tzHours = -new Date().getTimezoneOffset() / 60;
        onSettings({
          ...settings,
          customCoords: {
            lat: Math.round(pos.coords.latitude * 10000) / 10000,
            lon: Math.round(pos.coords.longitude * 10000) / 10000,
            tzHours,
            label: lang === 'en' ? 'This phone (GPS)' : 'Telefon ini (GPS)',
          },
        });
      },
      () => setLocError(lang === 'en' ? 'Could not read phone location.' : 'Tidak dapat membaca lokasi telefon.'),
      { maximumAge: 600_000, timeout: 8000 },
    );
  };

  const adjustHijri = (delta: number): void => {
    const nextOffset = Math.max(-2, Math.min(2, settings.hijriOffset + delta));
    onSettings({ ...settings, hijriOffset: nextOffset });
  };

  return (
    <div className="tq-comp-stack">
      <div className="tq-comp-card">
        <div className="tq-comp-row-between">
          <div>
            <p className="tq-small is-mist">{formatHijri(hijri, lang)}</p>
            <p className="tq-comp-hero-time">
              {PRAYER_LABELS[next.slot][lang]} · {formatMinutes(next.timeMin, lang)}
            </p>
            <p className="tq-small is-hush">
              {lang === 'en'
                ? `${placeName} · in ${formatCountdown(next.inMinutes, lang)}`
                : `${placeName} · ${formatCountdown(next.inMinutes, lang)} lagi`}
            </p>
          </div>
          <span className="tq-comp-badge is-active">{`${doneCount}/5`}</span>
        </div>
        <div className="tq-comp-btn-grid">
          <button type="button" className="tq-comp-btn" onClick={() => send({ type: 'openCheck', check: 'qibla' })}>
            {lang === 'en' ? 'Qibla compass' : 'Kompas kiblat'}
          </button>
          <button type="button" className="tq-comp-btn" onClick={() => setShowConfig((open) => !open)}>
            {showConfig
              ? lang === 'en'
                ? 'Hide settings'
                : 'Tutup tetapan'
              : lang === 'en'
                ? 'City & method'
                : 'Bandar & kaedah'}
          </button>
        </div>
      </div>

      {!showConfig ? null : (
        <div className="tq-comp-card">
          <div className="tq-comp-field">
            <label htmlFor="tq-city">{lang === 'en' ? 'City preset (offline)' : 'Bandar (luar talian)'}</label>
            <select
              id="tq-city"
              className="tq-comp-select"
              value={settings.customCoords ? 'gps' : settings.cityId}
              onChange={(e) => {
                const chosen = CITIES.find((c) => c.id === e.target.value);
                if (chosen) onSettings({ ...settings, cityId: chosen.id, customCoords: null, method: chosen.method });
              }}
            >
              {settings.customCoords ? <option value="gps">{settings.customCoords.label}</option> : null}
              {CITIES.map((city) => (
                <option key={city.id} value={city.id}>
                  {city.name}
                </option>
              ))}
            </select>
          </div>
          <button type="button" className="tq-comp-btn" onClick={requestGps}>
            {lang === 'en' ? 'Use phone GPS (stays on phone)' : 'Guna GPS telefon (kekal di telefon)'}
          </button>
          {locError === null ? null : <p className="tq-small is-mist">{locError}</p>}

          <div className="tq-comp-field">
            <label htmlFor="tq-method">{lang === 'en' ? 'Calculation method' : 'Kaedah kiraan'}</label>
            <select
              id="tq-method"
              className="tq-comp-select"
              value={settings.method}
              onChange={(e) => onSettings({ ...settings, method: e.target.value as MethodId })}
            >
              {METHOD_IDS.map((id) => (
                <option key={id} value={id}>
                  {PRAYER_METHODS[id].label[lang]}
                </option>
              ))}
            </select>
          </div>

          <div className="tq-comp-row-between">
            <span className="tq-small is-mist">{lang === 'en' ? 'Asr school' : 'Mazhab Asar'}</span>
            <div className="tq-comp-pills">
              {(['shafii', 'hanafi'] as readonly AsrSchool[]).map((school) => (
                <button
                  key={school}
                  type="button"
                  className={`tq-comp-btn is-small${settings.asr === school ? ' is-primary' : ''}`}
                  onClick={() => onSettings({ ...settings, asr: school })}
                >
                  {school === 'shafii' ? "Shafi'i (1x)" : 'Hanafi (2x)'}
                </button>
              ))}
            </div>
          </div>

          <div className="tq-comp-row-between">
            <span className="tq-small is-mist">
              {lang === 'en' ? `Hijri adjustment (${settings.hijriOffset >= 0 ? '+' : ''}${settings.hijriOffset}d)` : `Larasan Hijri (${settings.hijriOffset >= 0 ? '+' : ''}${settings.hijriOffset}h)`}
            </span>
            <div className="tq-comp-pills">
              <button type="button" className="tq-comp-btn is-small" onClick={() => adjustHijri(-1)}>
                -1
              </button>
              <button type="button" className="tq-comp-btn is-small" onClick={() => adjustHijri(1)}>
                +1
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="tq-comp-meta-row">
        <span>{`${PRAYER_LABELS.imsak[lang]} ${formatMinutes(times.imsak, lang)}`}</span>
        <span>{`${PRAYER_LABELS.sunrise[lang]} ${formatMinutes(times.sunrise, lang)}`}</span>
      </div>

      <div className="tq-comp-stack">
        {PRAYER_SLOTS.map((slot) => {
          const checked = progress.prayers[slot];
          const isNext = next.slot === slot && !next.tomorrow;
          return (
            <button
              key={slot}
              type="button"
              className={`tq-comp-prayer-row${isNext ? ' is-next' : ''}${checked ? ' is-done' : ''}`}
              aria-pressed={checked}
              onClick={() => onTogglePrayer(slot)}
            >
              <span className="tq-comp-row-between" style={{ gap: 'calc(10 * var(--u))' }}>
                <span className={`tq-comp-check${checked ? ' is-checked' : ''}`} aria-hidden="true">
                  {checked ? '✓' : ''}
                </span>
                <span className="tq-body is-strong">{PRAYER_LABELS[slot][lang]}</span>
              </span>
              <span className="tq-body">{formatMinutes(times[slot], lang)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Tab 4: Verified Adhkar & Digital Tasbih Counter. */
function AdhkarView({
  lang,
  progress,
  onProgress,
}: {
  readonly lang: Lang;
  readonly progress: DailyProgress;
  readonly onProgress: (next: DailyProgress) => void;
}) {
  const [mode, setMode] = useState<'adhkar' | 'tasbih'>('adhkar');
  const [group, setGroup] = useState<AdhkarGroup>('morning');
  const [tasbihTarget, setTasbihTarget] = useState<33 | 99 | 0>(33);

  const items = useMemo(() => ADHKAR_ITEMS.filter((item) => item.group === group), [group]);

  const bumpDhikr = (id: string, target: number): void => {
    const current = progress.adhkarCounts[id] ?? 0;
    const nextCount = current >= target ? target : current + 1;
    onProgress({ ...progress, adhkarCounts: { ...progress.adhkarCounts, [id]: nextCount } });
  };

  const resetDhikr = (id: string): void => {
    onProgress({ ...progress, adhkarCounts: { ...progress.adhkarCounts, [id]: 0 } });
  };

  return (
    <div className="tq-comp-stack">
      <div className="tq-comp-btn-grid">
        <button
          type="button"
          className={`tq-comp-btn${mode === 'adhkar' ? ' is-primary' : ''}`}
          onClick={() => setMode('adhkar')}
        >
          {lang === 'en' ? 'Daily adhkar' : 'Zikir harian'}
        </button>
        <button
          type="button"
          className={`tq-comp-btn${mode === 'tasbih' ? ' is-primary' : ''}`}
          onClick={() => setMode('tasbih')}
        >
          {lang === 'en' ? 'Tasbih counter' : 'Kira tasbih'}
        </button>
      </div>

      {mode === 'tasbih' ? (
        <div className="tq-comp-card">
          <div className="tq-comp-row-between">
            <span className="tq-small is-mist">{lang === 'en' ? 'Target' : 'Sasaran'}</span>
            <div className="tq-comp-pills">
              {([33, 99, 0] as const).map((target) => (
                <button
                  key={target}
                  type="button"
                  className={`tq-comp-btn is-small${tasbihTarget === target ? ' is-primary' : ''}`}
                  onClick={() => setTasbihTarget(target)}
                >
                  {target === 0 ? (lang === 'en' ? 'Free' : 'Bebas') : String(target)}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            className="tq-comp-tasbih-btn"
            onClick={() => onProgress({ ...progress, tasbihCount: progress.tasbihCount + 1 })}
          >
            <span className="tq-comp-tasbih-count">{progress.tasbihCount}</span>
            <span className="tq-small is-mist">
              {tasbihTarget > 0
                ? `${progress.tasbihCount % tasbihTarget || (progress.tasbihCount > 0 ? tasbihTarget : 0)} / ${tasbihTarget}`
                : lang === 'en'
                  ? 'Tap to count'
                  : 'Sentuh untuk kira'}
            </span>
          </button>

          <div className="tq-comp-row-between">
            <span className="tq-small is-hush">
              {lang === 'en' ? 'Saved on this phone today' : 'Disimpan di telefon hari ini'}
            </span>
            <button
              type="button"
              className="tq-comp-btn is-small"
              onClick={() => onProgress({ ...progress, tasbihCount: 0 })}
            >
              {lang === 'en' ? 'Reset' : 'Set semula'}
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="tq-comp-pills">
            {ADHKAR_GROUPS.map((g) => (
              <button
                key={g}
                type="button"
                className={`tq-comp-btn is-small${group === g ? ' is-primary' : ''}`}
                onClick={() => setGroup(g)}
              >
                {ADHKAR_GROUP_LABELS[g][lang]}
              </button>
            ))}
          </div>

          {items.map((item) => {
            const count = progress.adhkarCounts[item.id] ?? 0;
            const complete = count >= item.target;
            return (
              <div key={item.id} className="tq-comp-card">
                <div className="tq-comp-row-between">
                  <span className="tq-body is-strong">{item.title[lang]}</span>
                  <a className="tq-comp-badge" href={item.url} target="_blank" rel="noopener noreferrer">
                    {item.sourceShort}
                  </a>
                </div>
                <p className="tq-comp-arabic" lang="ar" dir="rtl">
                  {item.arabic}
                </p>
                <p className="tq-small is-hush">{item.transliteration}</p>
                <p className="tq-small is-mist">{item.translation[lang]}</p>
                <div className="tq-comp-row-between">
                  <button
                    type="button"
                    className={`tq-comp-btn${complete ? ' is-primary' : ''}`}
                    onClick={() => bumpDhikr(item.id, item.target)}
                  >
                    {complete
                      ? lang === 'en'
                        ? `Done (${item.target}/${item.target})`
                        : `Selesai (${item.target}/${item.target})`
                      : `${count} / ${item.target}`}
                  </button>
                  {count === 0 ? null : (
                    <button type="button" className="tq-comp-btn is-small" onClick={() => resetDhikr(item.id)}>
                      {lang === 'en' ? 'Reset' : 'Ulang'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </>
      )}
    </div>
  );
}

/** Tab 5: Fasting Tracker (Imsak/Iftar, Sunnah Days, Qada) + 2 RAW-verified Fasting Checks. */
function FastingView({
  lang,
  settings,
  progress,
  onProgress,
  send,
  selectedRulingId,
  onSelectRuling,
  now,
}: {
  readonly lang: Lang;
  readonly settings: DailySettings;
  readonly progress: DailyProgress;
  readonly onProgress: (next: DailyProgress) => void;
  readonly send: Send;
  readonly selectedRulingId: string | null;
  readonly onSelectRuling: (id: string | null) => void;
  readonly now: Date;
}) {
  const activeCity = CITIES.find((c) => c.id === settings.cityId) ?? CITIES[0];
  const coords: Coords = settings.customCoords ?? {
    lat: activeCity?.lat ?? 3.139,
    lon: activeCity?.lon ?? 101.6869,
    tzHours: activeCity?.tzHours ?? 8,
  };
  const times = useMemo(() => computePrayerTimes(now, coords, settings.method, settings.asr), [now, coords, settings.method, settings.asr]);
  const hijri = useMemo(() => toHijri(now, settings.hijriOffset), [now, settings.hijriOffset]);
  const highlight = fastingHighlight(now, hijri);

  const highlightText =
    highlight === 'ramadan'
      ? lang === 'en'
        ? 'Ramadan obligatory fast'
        : 'Puasa wajib Ramadan'
      : highlight === 'ayyamulBidh'
        ? lang === 'en'
          ? 'Ayyamul Bidh (White Days, 13-15 Hijri)'
          : 'Puasa Hari Putih (13-15 Hijri)'
        : highlight === 'mondayThursday'
          ? lang === 'en'
            ? 'Sunnah Monday / Thursday fast'
            : 'Puasa sunat Isnin / Khamis'
          : null;

  const fastKinds: readonly { readonly id: FastKind; readonly label: Readonly<Record<Lang, string>> }[] = [
    { id: 'none', label: { en: 'Not fasting', ms: 'Tidak berpuasa' } },
    { id: 'wajib', label: { en: 'Ramadan / Wajib', ms: 'Ramadan / Wajib' } },
    { id: 'qada', label: { en: 'Qada makeup', ms: 'Puasa Qada' } },
    { id: 'sunnah', label: { en: 'Sunnah', ms: 'Puasa Sunat' } },
  ];

  const adjustQada = (delta: number): void => {
    onProgress({ ...progress, qadaRemaining: Math.max(0, progress.qadaRemaining + delta) });
  };

  return (
    <div className="tq-comp-stack">
      <div className="tq-comp-card">
        <div className="tq-comp-row-between">
          <div>
            <p className="tq-small is-mist">{lang === 'en' ? 'Imsak (Suhoor cutoff)' : 'Imsak (Had sahur)'}</p>
            <p className="tq-body is-strong">{formatMinutes(times.imsak, lang)}</p>
          </div>
          <div style={{ textAlign: 'end' }}>
            <p className="tq-small is-mist">{lang === 'en' ? 'Maghrib (Iftar)' : 'Maghrib (Berbuka)'}</p>
            <p className="tq-body is-strong">{formatMinutes(times.maghrib, lang)}</p>
          </div>
        </div>
        {highlightText === null ? null : <span className="tq-comp-badge is-active">{highlightText}</span>}
      </div>

      <div className="tq-comp-card">
        <p className="tq-small is-mist">{lang === 'en' ? "Today's fast (saved on phone)" : 'Status puasa hari ini'}</p>
        <div className="tq-comp-pills">
          {fastKinds.map((kind) => (
            <button
              key={kind.id}
              type="button"
              className={`tq-comp-btn is-small${progress.fastToday === kind.id ? ' is-primary' : ''}`}
              onClick={() => onProgress({ ...progress, fastToday: kind.id })}
            >
              {kind.label[lang]}
            </button>
          ))}
        </div>
        <div className="tq-comp-row-between">
          <span className="tq-small is-mist">
            {lang === 'en' ? `Qada days remaining: ${progress.qadaRemaining}` : `Baki puasa qada: ${progress.qadaRemaining} hari`}
          </span>
          <div className="tq-comp-pills">
            <button type="button" className="tq-comp-btn is-small" onClick={() => adjustQada(-1)}>
              -1
            </button>
            <button type="button" className="tq-comp-btn is-small" onClick={() => adjustQada(1)}>
              +1
            </button>
          </div>
        </div>
      </div>

      <p className="tq-small is-mist">{lang === 'en' ? 'Fasting doubt checks (sourced)' : 'Semakan ragu ketika berpuasa'}</p>
      <RulingChecks domain="fasting" lang={lang} send={send} selectedId={selectedRulingId} onSelect={onSelectRuling} />
    </div>
  );
}

const parseAmount = (raw: string): number => Number.parseFloat(raw.replaceAll(',', '')) || 0;

/** Tab 6: Offline Zakat Calculator (Wealth, Income, Fitrah). */
function ZakatView({
  lang,
  settings,
  onSettings,
}: {
  readonly lang: Lang;
  readonly settings: DailySettings;
  readonly onSettings: (next: DailySettings) => void;
}) {
  const [kind, setKind] = useState<'wealth' | 'income' | 'fitrah'>('wealth');
  const [cash, setCash] = useState('');
  const [gold, setGold] = useState('');
  const [invest, setInvest] = useState('');
  const [debts, setDebts] = useState('');
  const [income, setIncome] = useState('');
  const [period, setPeriod] = useState<'monthly' | 'annual'>('monthly');
  const [deductions, setDeductions] = useState('');
  const [people, setPeople] = useState('1');
  const [fitrahRate, setFitrahRate] = useState(String(CURRENCY_PRESETS[settings.currency].defaultFitrah));

  const preset = CURRENCY_PRESETS[settings.currency];
  const sym = preset.symbol;
  const money = (value: number): string => `${sym} ${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const switchCurrency = (code: CurrencyCode): void => {
    const nextPreset = CURRENCY_PRESETS[code];
    onSettings({ ...settings, currency: code, goldPricePerGram: nextPreset.defaultGoldPerGram });
    setFitrahRate(String(nextPreset.defaultFitrah));
  };

  const nisab = nisabValue(settings.goldPricePerGram);
  const wealth = calculateWealthZakat({
    cash: parseAmount(cash),
    gold: parseAmount(gold),
    investments: parseAmount(invest),
    debts: parseAmount(debts),
    goldPricePerGram: settings.goldPricePerGram,
  });
  const incomeRes = calculateIncomeZakat({
    amount: parseAmount(income),
    period,
    annualDeductions: parseAmount(deductions),
    goldPricePerGram: settings.goldPricePerGram,
  });
  const fitrah = calculateFitrah(parseAmount(people), parseAmount(fitrahRate));

  return (
    <div className="tq-comp-stack">
      <div className="tq-comp-pills">
        {(['wealth', 'income', 'fitrah'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            className={`tq-comp-btn is-small${kind === tab ? ' is-primary' : ''}`}
            onClick={() => setKind(tab)}
          >
            {tab === 'wealth'
              ? lang === 'en'
                ? 'Savings / Wealth'
                : 'Simpanan / Harta'
              : tab === 'income'
                ? lang === 'en'
                  ? 'Income'
                  : 'Pendapatan'
                : 'Fitrah'}
          </button>
        ))}
      </div>

      <div className="tq-comp-card">
        <div className="tq-comp-row-between">
          <span className="tq-small is-mist">{lang === 'en' ? 'Currency' : 'Mata wang'}</span>
          <div className="tq-comp-pills">
            {CURRENCIES.map((code) => (
              <button
                key={code}
                type="button"
                className={`tq-comp-btn is-small${settings.currency === code ? ' is-primary' : ''}`}
                onClick={() => switchCurrency(code)}
              >
                {code}
              </button>
            ))}
          </div>
        </div>
        {kind === 'fitrah' ? null : (
          <div className="tq-comp-field">
            <label htmlFor="tq-gold-rate">
              {lang === 'en'
                ? `24K Gold price / gram (${sym}) · Nisab (${NISAB_GOLD_GRAMS}g) = ${money(nisab)}`
                : `Harga emas 24K / gram (${sym}) · Nisab (${NISAB_GOLD_GRAMS}g) = ${money(nisab)}`}
            </label>
            <input
              id="tq-gold-rate"
              className="tq-comp-input"
              inputMode="decimal"
              value={String(settings.goldPricePerGram)}
              onChange={(e) => {
                const parsed = Number.parseFloat(e.target.value);
                if (Number.isFinite(parsed) && parsed > 0) onSettings({ ...settings, goldPricePerGram: parsed });
              }}
            />
          </div>
        )}
      </div>

      {kind === 'wealth' ? (
        <div className="tq-comp-card">
          <div className="tq-comp-field">
            <label htmlFor="tq-z-cash">{lang === 'en' ? `Cash & bank savings (${sym})` : `Tunai & simpanan bank (${sym})`}</label>
            <input id="tq-z-cash" className="tq-comp-input" inputMode="decimal" placeholder="0" value={cash} onChange={(e) => setCash(e.target.value)} />
          </div>
          <div className="tq-comp-field">
            <label htmlFor="tq-z-gold">{lang === 'en' ? `Gold & silver value (${sym})` : `Nilai emas & perak (${sym})`}</label>
            <input id="tq-z-gold" className="tq-comp-input" inputMode="decimal" placeholder="0" value={gold} onChange={(e) => setGold(e.target.value)} />
          </div>
          <div className="tq-comp-field">
            <label htmlFor="tq-z-inv">{lang === 'en' ? `Zakatable shares / funds (${sym})` : `Saham / pelaburan (${sym})`}</label>
            <input id="tq-z-inv" className="tq-comp-input" inputMode="decimal" placeholder="0" value={invest} onChange={(e) => setInvest(e.target.value)} />
          </div>
          <div className="tq-comp-field">
            <label htmlFor="tq-z-debt">{lang === 'en' ? `Short-term debts due (${sym})` : `Hutang segera yang perlu dibayar (${sym})`}</label>
            <input id="tq-z-debt" className="tq-comp-input" inputMode="decimal" placeholder="0" value={debts} onChange={(e) => setDebts(e.target.value)} />
          </div>
          <div className="tq-comp-row-between">
            <span className="tq-small is-mist">{lang === 'en' ? 'Net zakatable wealth' : 'Harta bersih'}</span>
            <span className="tq-body is-strong">{money(wealth.netWealth)}</span>
          </div>
          <div className="tq-comp-row-between">
            <span className="tq-small is-mist">{lang === 'en' ? 'Zakat payable (2.5% after 1 haul)' : 'Zakat wajib (2.5% cukup haul)'}</span>
            <span className="tq-comp-hero-time">{money(wealth.due)}</span>
          </div>
          <p className="tq-small is-hush">
            {wealth.eligible
              ? lang === 'en'
                ? 'Meets 85g gold nisab. Confirm haul (1 lunar year held) with your state zakat authority.'
                : 'Melebihi nisab 85g emas. Sahkan tempoh haul (1 tahun Hijri) dengan pusat zakat negeri anda.'
              : lang === 'en'
                ? `Below nisab by ${money(wealth.shortfall)}. No wealth zakat due yet.`
                : `Di bawah nisab sebanyak ${money(wealth.shortfall)}. Belum diwajibkan zakat harta.`}
          </p>
        </div>
      ) : kind === 'income' ? (
        <div className="tq-comp-card">
          <div className="tq-comp-pills">
            {(['monthly', 'annual'] as const).map((p) => (
              <button
                key={p}
                type="button"
                className={`tq-comp-btn is-small${period === p ? ' is-primary' : ''}`}
                onClick={() => setPeriod(p)}
              >
                {p === 'monthly' ? (lang === 'en' ? 'Monthly' : 'Bulanan') : lang === 'en' ? 'Annual' : 'Tahunan'}
              </button>
            ))}
          </div>
          <div className="tq-comp-field">
            <label htmlFor="tq-z-inc">{lang === 'en' ? `Gross income (${sym})` : `Pendapatan kasar (${sym})`}</label>
            <input id="tq-z-inc" className="tq-comp-input" inputMode="decimal" placeholder="0" value={income} onChange={(e) => setIncome(e.target.value)} />
          </div>
          <div className="tq-comp-field">
            <label htmlFor="tq-z-ded">{lang === 'en' ? `Annual basic living deductions (${sym})` : `Tolakan had kifayah tahunan (${sym})`}</label>
            <input id="tq-z-ded" className="tq-comp-input" inputMode="decimal" placeholder="0" value={deductions} onChange={(e) => setDeductions(e.target.value)} />
          </div>
          <div className="tq-comp-row-between">
            <span className="tq-small is-mist">{lang === 'en' ? 'Annual net income' : 'Pendapatan bersih tahunan'}</span>
            <span className="tq-body is-strong">{money(incomeRes.annualNet)}</span>
          </div>
          <div className="tq-comp-row-between">
            <span className="tq-small is-mist">{lang === 'en' ? 'Annual zakat (2.5%)' : 'Zakat tahunan (2.5%)'}</span>
            <span className="tq-comp-hero-time">{money(incomeRes.annualDue)}</span>
          </div>
          <p className="tq-small is-hush">
            {incomeRes.eligible
              ? lang === 'en'
                ? `Monthly equivalent: ${money(incomeRes.monthlyDue)} / month.`
                : `Anggaran bulanan: ${money(incomeRes.monthlyDue)} / bulan.`
              : lang === 'en'
                ? 'Below 85g gold nisab.'
                : 'Di bawah nisab 85g emas.'}
          </p>
        </div>
      ) : (
        <div className="tq-comp-card">
          <div className="tq-comp-field">
            <label htmlFor="tq-z-people">{lang === 'en' ? 'Household members' : 'Bilangan ahli keluarga'}</label>
            <input id="tq-z-people" className="tq-comp-input" inputMode="numeric" value={people} onChange={(e) => setPeople(e.target.value)} />
          </div>
          <div className="tq-comp-field">
            <label htmlFor="tq-z-rate">{lang === 'en' ? `Local fitrah rate per person (${sym})` : `Kadar fitrah negeri seorang (${sym})`}</label>
            <div className="tq-comp-pills">
              {preset.fitrahTiers.map((tier) => (
                <button
                  key={tier}
                  type="button"
                  className={`tq-comp-btn is-small${parseAmount(fitrahRate) === tier ? ' is-primary' : ''}`}
                  onClick={() => setFitrahRate(String(tier))}
                >
                  {`${sym} ${tier}`}
                </button>
              ))}
            </div>
            <input id="tq-z-rate" className="tq-comp-input" inputMode="decimal" value={fitrahRate} onChange={(e) => setFitrahRate(e.target.value)} />
          </div>
          <div className="tq-comp-row-between">
            <span className="tq-small is-mist">{lang === 'en' ? 'Total Zakat Fitrah' : 'Jumlah Zakat Fitrah'}</span>
            <span className="tq-comp-hero-time">{money(fitrah.totalDue)}</span>
          </div>
        </div>
      )}

      <ul className="tq-rows">
        {ZAKAT_SOURCES.map((src) => (
          <li key={src.url}>
            <OutsideLink href={src.url}>
              <span className="tq-body is-strong">{src.short}</span>
              <span className="tq-small is-mist">{src.label[lang]}</span>
            </OutsideLink>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Companion({ model, send }: { readonly model: ModelOf<'companion'>; readonly send: Send }) {
  const { lang, tab } = model;
  const [settings, setSettings] = useState<DailySettings>(() => loadSettings());
  const [progress, setProgress] = useState<DailyProgress>(() => loadProgress());
  const [selectedRulingId, setSelectedRulingId] = useState<string | null>(null);
  const [now, setNow] = useState<Date>(() => new Date());

  // Refresh clock once a minute while the companion is open so prayer countdowns stay live.
  useEffect(() => {
    const timer = setInterval(() => {
      const current = new Date();
      setNow(current);
      const key = todayDateKey(current);
      setProgress((prev) => (prev.dateKey === key ? prev : loadProgress(key)));
    }, 60_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    setSelectedRulingId(null);
  }, [tab]);

  const updateSettings = (next: DailySettings): void => {
    setSettings(next);
    saveSettings(next);
  };

  const updateProgress = (next: DailyProgress): void => {
    setProgress(next);
    saveProgress(next);
  };

  const togglePrayer = (slot: PrayerSlot): void => {
    updateProgress({
      ...progress,
      prayers: { ...progress.prayers, [slot]: !progress.prayers[slot] },
    });
  };

  return (
    <section className="tq-slab" style={COMP_SLAB} data-source="" data-companion="">
      <h1 className="tq-hidden">{model.title}</h1>
      <nav className="tq-comp-tabs" role="tablist" aria-label={model.title}>
        {COMPANION_TABS.map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={tab === item}
            className="tq-comp-tab"
            onClick={() => send({ type: 'companionTab', tab: item })}
          >
            {TAB_LABELS[item][lang]}
          </button>
        ))}
      </nav>

      <div className="tq-slab-pane tq-comp-pane">
        {tab === 'times' ? (
          <TimesView
            lang={lang}
            settings={settings}
            progress={progress}
            onSettings={updateSettings}
            onTogglePrayer={togglePrayer}
            send={send}
            now={now}
          />
        ) : tab === 'purity' ? (
          <RulingChecks
            domain="purity"
            lang={lang}
            send={send}
            selectedId={selectedRulingId}
            onSelect={setSelectedRulingId}
          />
        ) : tab === 'prayer' ? (
          <div className="tq-comp-stack">
            <button
              type="button"
              className="tq-row tq-row-link tq-body is-strong"
              onClick={() => send({ type: 'openCheck', check: 'prayer' })}
            >
              <span className="tq-row-main">
                <span>{lang === 'en' ? 'Finished prayer? Open post-salam check' : 'Selesai solat? Buka semakan lepas salam'}</span>
                <span className="tq-small is-mist">
                  {lang === 'en' ? 'Full ceramic door ruling & optional camera witness' : 'Pintu penuh & pilihan saksi kamera'}
                </span>
              </span>
              <ChevronGlyph />
            </button>
            <p className="tq-small is-mist">
              {lang === 'en' ? 'In-prayer doubt checks (sourced)' : 'Semakan waswas semasa solat'}
            </p>
            <RulingChecks
              domain="prayer"
              lang={lang}
              send={send}
              selectedId={selectedRulingId}
              onSelect={setSelectedRulingId}
            />
          </div>
        ) : tab === 'adhkar' ? (
          <AdhkarView lang={lang} progress={progress} onProgress={updateProgress} />
        ) : tab === 'fasting' ? (
          <FastingView
            lang={lang}
            settings={settings}
            progress={progress}
            onProgress={updateProgress}
            send={send}
            selectedRulingId={selectedRulingId}
            onSelectRuling={setSelectedRulingId}
            now={now}
          />
        ) : (
          <ZakatView lang={lang} settings={settings} onSettings={updateSettings} />
        )}
      </div>

      <footer className="tq-comp-foot">
        <p className="tq-small is-mist">{model.draft ?? ''}</p>
        <button type="button" className="tq-comp-btn is-small" onClick={() => send({ type: 'leave' })}>
          {model.close}
        </button>
      </footer>
    </section>
  );
}
