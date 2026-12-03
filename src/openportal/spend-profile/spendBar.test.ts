import { describe, expect, it } from 'vitest';
import type { SpendPeriodProgress, SpendProgress } from 'waldur-js-client';

import { formatDate } from '@/core/dateUtils';

import {
  barFromProfile,
  barFromProgress,
  barView,
  paceStage,
  spendSummary,
} from './spendBar';

// 10% · 20% · 30% · 40% of 10,000, each minimum also the maximum. Periods of
// 100 days, so a day is 1% of the way through.
const PROFILE = [
  { from: '2027-01-01', minimum: '1000 GPUHR', maximum: '1000 GPUHR' },
  { from: '2027-04-11', minimum: '2000 GPUHR', maximum: '2000 GPUHR' },
  { from: '2027-07-20', minimum: '3000 GPUHR', maximum: '3000 GPUHR' },
  { from: '2027-10-28', minimum: '4000 GPUHR', maximum: '4000 GPUHR' },
];
const TERMS = { total: 10000, units: 'GPUHR', end: '2028-02-05' };
const award = (used: number, today: string) =>
  barFromProfile(PROFILE, TERMS, used, today);
const MAR = '2027-04-11';
const JUN = '2027-07-20';

describe('the spend bar', () => {
  it('has a chunk per period sized by its share, with end dates', () => {
    const view = barView(award(0, '2027-01-02'), '2027-01-02');
    expect(view.segments.map((s) => s.width)).toEqual([10, 20, 30, 40]);
    expect(view.segments.map((s) => s.label)).toEqual([
      formatDate(MAR),
      formatDate(JUN),
      formatDate('2027-10-28'),
      formatDate('2028-02-05'),
    ]);
    expect(view.segments[0].current).toBe(true);
  });

  it('fills left to right, and marks today in the current chunk', () => {
    const today = '2027-05-11'; // 30 days into the second period
    const view = barView(award(1400, today), today);
    expect(view.segments.map((s) => s.filled)).toEqual([100, 20, 0, 0]);
    expect(view.today).toBeCloseTo(10 + 20 * 0.3);
  });

  it('draws a forfeit as the end of the ended period it filled', () => {
    const period = (overrides: Partial<SpendPeriodProgress>) =>
      ({
        from: '2027-01-01',
        to: '2027-04-10',
        minimum: '1000 GPUHR',
        maximum: '1000 GPUHR',
        status: 'ended',
        spend: 1000,
        cumulative_spend: 1000,
        cumulative_minimum: 1000,
        cap: 1000,
        headroom: 0,
        forfeit: null,
        ...overrides,
      }) as SpendPeriodProgress;
    const progress: SpendProgress = {
      units: 'GPUHR',
      allocation: 10000,
      spend: 1300,
      periods: [
        period({ spend: 1000, forfeit: 400 }),
        period({
          from: '2027-04-11',
          to: '2028-02-04',
          minimum: '9000 GPUHR',
          maximum: '9000 GPUHR',
          status: 'current',
          spend: 300,
        }),
      ],
    };
    const model = barFromProgress(progress);
    expect(model.periods[0]).toMatchObject({
      ends: MAR,
      lastDay: '2027-04-10',
    });
    const [first] = barView(model, '2027-05-01').segments;
    expect(first).toMatchObject({ filled: 60, forfeited: 40 });
    expect(spendSummary(model, '2027-05-01').notes).toContain(
      '400 GPUHR has been forfeited by periods that ended short.',
    );
  });

  it('leaves the award beyond the minimums as a plain last stretch', () => {
    const view = barView(
      barFromProfile([{ from: '2027-01-01', minimum: '2500 GPUHR' }], TERMS, 0),
    );
    expect(view.segments.map((s) => s.width)).toEqual([25, 75]);
    expect(view.segments[1].label).toBeNull();
  });

  it('has no bar for a profile without amounts', () => {
    expect(
      barView(barFromProfile([{ from: '2027-01-01' }], TERMS, 0)),
    ).toBeNull();
  });
});

describe('the sentence on the current period', () => {
  it('asks for the period on day one, and says it is also the limit', () => {
    const summary = spendSummary(award(0, '2027-01-02'), '2027-01-02');
    expect(summary).toEqual({
      message: `Spend 1,000 GPUHR before ${formatDate(MAR)}.`,
      stage: 'quiet',
      notes: [
        "That is also this period's limit: once it's used, jobs are held until the next period.",
      ],
    });
  });

  it('says nothing of pace in the first quarter of a period', () => {
    const today = '2027-05-01'; // 20% through, 100 spent against 400 on pace
    expect(spendSummary(award(1100, today), today)).toMatchObject({
      message: `Spend 1,900 GPUHR more before ${formatDate(JUN)}.`,
      stage: 'quiet',
    });
  });

  it('warns once behind past a quarter, and more in the last quarter', () => {
    const middle = '2027-06-10'; // 60% through
    expect(spendSummary(award(1400, middle), middle)).toMatchObject({
      message: `Spend 1,600 GPUHR more before ${formatDate(JUN)} to avoid a forfeit.`,
      stage: 'warning',
    });
    const late = '2027-07-08'; // 88% through
    expect(spendSummary(award(1600, late), late).stage).toBe('danger');
  });

  it('says jobs are held once the period limit is reached', () => {
    expect(spendSummary(award(1000, '2027-02-01'), '2027-02-01')).toMatchObject(
      {
        message: `This period's limit is reached: jobs are held until ${formatDate(MAR)}.`,
        stage: 'danger',
      },
    );
  });

  it('offers what may still be spent when only a maximum is set', () => {
    const model = barFromProfile(
      [{ from: '2027-01-01', maximum: '3000 GPUHR' }, { from: MAR }],
      TERMS,
      1200,
      '2027-02-01',
    );
    expect(spendSummary(model, '2027-02-01').message).toBe(
      `Can spend up to 1,800 GPUHR more before ${formatDate(MAR)}.`,
    );
  });

  it('names the start of a profile that has not begun', () => {
    expect(spendSummary(award(0, '2026-12-01'), '2026-12-01').message).toBe(
      `The spend profile starts on ${formatDate('2027-01-01')}.`,
    );
  });

  it('stages pace by how far through the period it is', () => {
    expect(paceStage(true, 0.2)).toBe('quiet');
    expect(paceStage(true, 0.5)).toBe('warning');
    expect(paceStage(true, 0.8)).toBe('danger');
    expect(paceStage(false, 0.9)).toBe('quiet');
  });
});
