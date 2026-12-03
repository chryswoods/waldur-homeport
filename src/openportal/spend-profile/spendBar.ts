import { DateTime } from 'luxon';
import type { SpendProfileEntry, SpendProgress } from 'waldur-js-client';

import { formatDate } from '@/core/dateUtils';
import { translate } from '@/i18n';
import {
  amountOf,
  dayAfter,
  dayBefore,
  PeriodStatus,
  runningTotals,
  spendPeriods,
  todayUtc,
} from '@/openportal/spendProfile';

/*
 * One model of an award's spend profile for the allocation card, built from
 * either portal's data: the site's spend progress (which knows what each
 * period spent and forfeited) or the award portal's profile and total use
 * (which knows only the total). The bar, its sentence and the details popup
 * all read it.
 */

/** Where to ask for the limits to be changed. */
export interface AllocatorContact {
  /** The allocator's email, on the award portal. */
  email?: string;
  /** The award on the funder's system, on the site. */
  awardUrl?: string;
}

export interface BarPeriod {
  from: string;
  /** Exclusive, as Waldur's end dates are: the next period's start. */
  ends: string | null;
  /** The last day of spending: the day before `ends`. */
  lastDay: string | null;
  minimum: number | null;
  maximum: number | null;
  status: PeriodStatus;
  /** Charged on the period's days; null where unknown or not begun. */
  spent: number | null;
  /** Charged when the period ended short; null where none or unknown. */
  forfeit: number | null;
}

export interface SpendBarModel {
  units: string | null;
  /** The award; 0 when unknown. */
  allocation: number;
  /** Charged to the award so far, forfeits included. */
  used: number;
  periods: BarPeriod[];
  /** Whether each period's spend and forfeit are known (the site's view). */
  perPeriod: boolean;
}

/** From the site's spend progress. */
export const barFromProgress = (progress: SpendProgress): SpendBarModel => ({
  units: progress.units,
  allocation: progress.allocation ?? 0,
  used: progress.spend,
  perPeriod: true,
  periods: progress.periods.map((period, i) => {
    const next = progress.periods[i + 1];
    const ends = next ? next.from : period.to ? dayAfter(period.to) : null;
    return {
      from: period.from,
      ends,
      lastDay: ends ? dayBefore(ends) : null,
      minimum: amountOf(period.minimum),
      maximum: amountOf(period.maximum),
      status: period.status,
      spent: period.spend,
      forfeit: period.forfeit,
    };
  }),
});

/** From the award portal's profile and what the award has used. */
export const barFromProfile = (
  entries: ReadonlyArray<SpendProfileEntry>,
  terms: { total: number; units?: string; end: string | null },
  used: number,
  today: string = todayUtc(),
): SpendBarModel => ({
  units: terms.units ?? null,
  allocation: terms.total,
  used,
  perPeriod: false,
  periods: spendPeriods(entries, terms.end, today).map((period) => ({
    ...period,
    lastDay: period.ends ? dayBefore(period.ends) : null,
    spent: null,
    forfeit: null,
  })),
});

/** "1,000 GPUHR". */
export const inUnits = (amount: number, units: string | null): string => {
  const number = amount.toLocaleString('en-GB', { maximumFractionDigits: 2 });
  return units ? `${number} ${units}` : number;
};

/** What a period's chunk stands for: its minimum, else its maximum. */
const chunkOf = (period: BarPeriod) => period.minimum ?? period.maximum ?? 0;

/** How far through a period today is, 0 to 1; null without an end. */
export const fractionThrough = (
  period: Pick<BarPeriod, 'from' | 'ends'>,
  today: string,
): number | null => {
  if (!period.ends) return null;
  const from = DateTime.fromISO(period.from, { zone: 'utc' });
  const days = DateTime.fromISO(period.ends, { zone: 'utc' }).diff(
    from,
    'days',
  ).days;
  if (days <= 0) return null;
  const done = DateTime.fromISO(today, { zone: 'utc' }).diff(from, 'days').days;
  return Math.min(1, Math.max(0, done / days));
};

/**
 * Whether to say anything about pace. Behind a straight line from the
 * period's start: nothing in its first quarter, orange after, red in its
 * last quarter.
 */
export type PaceStage = 'quiet' | 'warning' | 'danger';

export const paceStage = (behind: boolean, through: number): PaceStage =>
  !behind || through < 0.25 ? 'quiet' : through >= 0.75 ? 'danger' : 'warning';

export interface BarSegment {
  /** Share of the bar, as a percentage. */
  width: number;
  /** Share of the segment spent, and forfeited after it, as percentages. */
  filled: number;
  forfeited: number;
  current: boolean;
  stage: PaceStage;
  /** The period's end date under its boundary; none for the leftover. */
  label: string | null;
}

export interface SpendBarView {
  segments: BarSegment[];
  /** Where today is along the bar, as a percentage; null outside a period. */
  today: number | null;
}

/**
 * The bar: a chunk per period, sized by its share of the award, filled left
 * to right with what has been charged. An ended period's forfeit is the end
 * of its fill, drawn hatched. Any award beyond the chunks is a last, plain
 * stretch.
 */
export const barView = (
  model: SpendBarModel,
  today: string = todayUtc(),
): SpendBarView | null => {
  const chunks = model.periods.map(chunkOf);
  const sum = chunks.reduce((a, b) => a + b, 0);
  const total = Math.max(model.allocation, sum);
  if (sum <= 0 || total <= 0) return null;
  const { stage, through } = currentPace(model, today);
  let start = 0;
  let todayAt: number | null = null;
  const segments: BarSegment[] = [];
  model.periods.forEach((period, i) => {
    const chunk = chunks[i];
    if (chunk <= 0) return;
    const used = Math.min(chunk, Math.max(0, model.used - start));
    const forfeit = Math.min(used, period.forfeit ?? 0);
    const current = period.status === 'current';
    if (current && through !== null) {
      todayAt = ((start + chunk * through) / total) * 100;
    }
    segments.push({
      width: (chunk / total) * 100,
      filled: ((used - forfeit) / chunk) * 100,
      forfeited: (forfeit / chunk) * 100,
      current,
      stage: current ? stage : 'quiet',
      label: period.ends ? formatDate(period.ends) : null,
    });
    start += chunk;
  });
  if (total > sum) {
    const rest = total - sum;
    segments.push({
      width: (rest / total) * 100,
      filled: (Math.min(rest, Math.max(0, model.used - sum)) / rest) * 100,
      forfeited: 0,
      current: false,
      stage: 'quiet',
      label: null,
    });
  }
  return { segments, today: todayAt };
};

export const currentIndex = (model: SpendBarModel) =>
  model.periods.findIndex((period) => period.status === 'current');

/** The minimums due before the current period, and in it so far. */
const currentPace = (model: SpendBarModel, today: string) => {
  const i = currentIndex(model);
  if (i < 0) return { stage: 'quiet' as PaceStage, through: null };
  const period = model.periods[i];
  const through = fractionThrough(period, today);
  if (through === null || period.minimum === null) {
    return { stage: 'quiet' as PaceStage, through };
  }
  const before = model.periods
    .slice(0, i)
    .reduce((a, p) => a + (p.minimum ?? 0), 0);
  const behind = model.used < before + period.minimum * through;
  return { stage: paceStage(behind, through), through };
};

export interface SpendSummary {
  /** One sentence on what to do now; null when there is nothing to say. */
  message: string | null;
  /** 'danger' when jobs are held; otherwise the pace. */
  stage: PaceStage;
  /** Quieter lines under it. */
  notes: string[];
}

/** The current period in a sentence, and what else is worth a line. */
export const spendSummary = (
  model: SpendBarModel,
  today: string = todayUtc(),
): SpendSummary => {
  const notes: string[] = [];
  const forfeited = model.periods.reduce((a, p) => a + (p.forfeit ?? 0), 0);
  const i = currentIndex(model);
  if (i < 0) {
    const first = model.periods.find((p) => p.status === 'upcoming');
    return {
      message: first
        ? translate('The spend profile starts on {date}.', {
            date: formatDate(first.from),
          })
        : null,
      stage: 'quiet',
      notes,
    };
  }
  const period = model.periods[i];
  const units = model.units;
  const totals = runningTotals(model.periods, model.allocation)[i];
  const before = model.periods
    .slice(0, i)
    .reduce((a, p) => a + (p.minimum ?? 0), 0);
  const date = period.ends ? formatDate(period.ends) : null;
  const { stage } = currentPace(model, today);

  if (totals.cap !== null && model.used >= totals.cap) {
    return {
      message: date
        ? translate(
            "This period's limit is reached: jobs are held until {date}.",
            { date },
          )
        : translate("This period's limit is reached: jobs are held."),
      stage: 'danger',
      notes: forfeitNote(forfeited, units, notes),
    };
  }

  let message: string | null = null;
  const shortfall = totals.minimum - model.used;
  if (period.minimum !== null && shortfall > 0) {
    const amount = inUnits(shortfall, units);
    const started = model.used > before;
    const warn = stage !== 'quiet';
    message = date
      ? started
        ? warn
          ? translate('Spend {amount} more before {date} to avoid a forfeit.', {
              amount,
              date,
            })
          : translate('Spend {amount} more before {date}.', { amount, date })
        : warn
          ? translate('Spend {amount} before {date} to avoid a forfeit.', {
              amount,
              date,
            })
          : translate('Spend {amount} before {date}.', { amount, date })
      : translate('Spend {amount} more to avoid a forfeit.', { amount });
    if (totals.cap !== null && totals.cap - model.used <= shortfall) {
      notes.push(
        i < model.periods.length - 1
          ? translate(
              "That is also this period's limit: once it's used, jobs are held until the next period.",
            )
          : translate(
              "That is also this period's limit: once it's used, jobs are held.",
            ),
      );
    }
  } else if (totals.cap !== null) {
    const amount = inUnits(totals.cap - model.used, units);
    message = date
      ? translate('Can spend up to {amount} more before {date}.', {
          amount,
          date,
        })
      : translate('Can spend up to {amount} more.', { amount });
  } else if (period.minimum !== null) {
    message = translate("This period's minimum is met.");
  }
  return {
    message,
    stage: message && shortfall > 0 ? stage : 'quiet',
    notes: forfeitNote(forfeited, units, notes),
  };
};

const forfeitNote = (
  forfeited: number,
  units: string | null,
  notes: string[],
) =>
  forfeited > 0
    ? [
        ...notes,
        translate('{amount} has been forfeited by periods that ended short.', {
          amount: inUnits(forfeited, units),
        }),
      ]
    : notes;

/** Whether every period's minimum is also its maximum: one figure to show. */
export const minimumIsMaximum = (model: SpendBarModel) =>
  model.periods.every((p) => p.minimum === p.maximum);
