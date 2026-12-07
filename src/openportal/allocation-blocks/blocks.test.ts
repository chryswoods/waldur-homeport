import { describe, expect, it } from 'vitest';
import type { AllocationBlockSummary } from 'waldur-js-client';

import { formatDate } from '@/core/dateUtils';

import {
  blockDates,
  blockLastDay,
  blockStatus,
  expectedAt,
  paceMessages,
  paceTone,
  sortBlocks,
  usageParts,
} from './blocks';

const BLOCK = { start_date: '2026-10-01', end_date: '2027-10-01' };

const summary = (
  overrides: Partial<AllocationBlockSummary>,
): AllocationBlockSummary => ({
  status: 'active',
  units: 'COREHR',
  amount: 250000,
  allocated: 200000,
  unallocated: 50000,
  spent: 50000,
  unspent: 150000,
  days_total: 365,
  days_left: 200,
  expected_spent: 113000,
  projected_spent: 110000,
  projected_unspent: 140000,
  award_count: 3,
  awards: [],
  ...overrides,
});

describe('allocation block dates', () => {
  it('shows the last day, the day before the exclusive end date', () => {
    expect(blockLastDay(BLOCK)).toBe('2027-09-30');
    expect(blockDates(BLOCK)).toBe(
      `${formatDate('2026-10-01')} – ${formatDate('2027-09-30')}`,
    );
  });

  it('is active from its first day until its end date', () => {
    expect(blockStatus(BLOCK, '2026-09-30')).toBe('upcoming');
    expect(blockStatus(BLOCK, '2026-10-01')).toBe('active');
    expect(blockStatus(BLOCK, '2027-09-30')).toBe('active');
    expect(blockStatus(BLOCK, '2027-10-01')).toBe('ended');
  });

  it('lists active blocks first, then upcoming, then ended', () => {
    const blocks = [
      { name: 'ended', start_date: '2025-10-01', status: 'ended' },
      { name: 'upcoming', start_date: '2027-10-01', status: 'upcoming' },
      { name: 'active', start_date: '2026-10-01', status: 'active' },
    ] as const;
    expect(sortBlocks([...blocks], (b) => b.status).map((b) => b.name)).toEqual(
      ['active', 'upcoming', 'ended'],
    );
  });
});

describe('allocation block figures', () => {
  it('splits the amount into spent, allocated but unspent, and unallocated', () => {
    expect(
      usageParts(summary({})).map((p) => [p.key, p.amount, p.width]),
    ).toEqual([
      ['spent', 50000, 20],
      ['unspent', 150000, 60],
      ['unallocated', 50000, 20],
    ]);
  });

  it('marks where spending should be by today, while active', () => {
    expect(expectedAt(summary({}))).toBeCloseTo(45.2);
    expect(expectedAt(summary({ status: 'upcoming' }))).toBeNull();
  });

  it('warns once a quarter of the block will go unused, and more past a third', () => {
    expect(paceTone(summary({ projected_unspent: 20000 }))).toBe('quiet');
    expect(paceTone(summary({ projected_unspent: 70000 }))).toBe('warning');
    expect(paceTone(summary({ projected_unspent: 140000 }))).toBe('danger');
    expect(paceTone(summary({ projected_unspent: null }))).toBe('quiet');
  });

  it('says how spending compares with the even spread, and what will be left', () => {
    expect(paceMessages(summary({}))).toEqual({
      pace: 'Spent 50,000 COREHR against 113,000 COREHR expected by today · 200 of 365 days left.',
      projection:
        'At this rate, 140,000 COREHR will be left unused at the end.',
    });
    expect(paceMessages(summary({ projected_unspent: 0 })).projection).toBe(
      'At this rate, the whole block will be used by the end.',
    );
    expect(
      paceMessages(summary({ status: 'upcoming', projected_unspent: null })),
    ).toEqual({ pace: 'Not started yet: 365 days in all.', projection: null });
  });
});
