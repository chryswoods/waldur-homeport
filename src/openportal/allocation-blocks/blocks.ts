import type { AllocationBlock, AllocationBlockSummary } from 'waldur-js-client';

import { formatDate } from '@/core/dateUtils';
import { translate } from '@/i18n';
import { inUnits } from '@/openportal/spend-profile/spendBar';
import { dayBefore, todayUtc } from '@/openportal/spendProfile';

/*
 * An allocation block: the budget an organisation allocates to its awards on
 * one OpenPortal-Remote site, between two dates. Its end date is exclusive,
 * as a project's is, so the last day shown is the day before.
 */

export type BlockStatus = AllocationBlockSummary['status'];

/** The block's last day: the day before its (exclusive) end date. */
export const blockLastDay = (block: Pick<AllocationBlock, 'end_date'>) =>
  dayBefore(block.end_date);

/** "1 Oct 2026 – 30 Sep 2027", the last day inclusive. */
export const blockDates = (
  block: Pick<AllocationBlock, 'start_date' | 'end_date'>,
) => `${formatDate(block.start_date)} – ${formatDate(blockLastDay(block))}`;

/** Where a block stands today, from its dates alone (no summary needed). */
export const blockStatus = (
  block: Pick<AllocationBlock, 'start_date' | 'end_date'>,
  today: string = todayUtc(),
): BlockStatus =>
  block.start_date > today
    ? 'upcoming'
    : block.end_date <= today
      ? 'ended'
      : 'active';

/** Active first, then upcoming, then ended; by start date within each. */
export const sortBlocks = <T extends Pick<AllocationBlock, 'start_date'>>(
  blocks: T[],
  statusOf: (block: T) => BlockStatus,
): T[] => {
  const rank: Record<BlockStatus, number> = {
    active: 0,
    upcoming: 1,
    ended: 2,
  };
  return [...blocks].sort(
    (a, b) =>
      rank[statusOf(a)] - rank[statusOf(b)] ||
      a.start_date.localeCompare(b.start_date),
  );
};

export interface UsagePart {
  key: 'spent' | 'unspent' | 'unallocated';
  label: string;
  amount: number;
  /** Share of the block, as a percentage. */
  width: number;
}

/**
 * The block's amount in three parts: spent, allocated but not yet spent, and
 * not yet allocated. Overspending or over-allocating past the amount is
 * drawn as a full bar, the figures saying by how much.
 */
export const usageParts = (summary: AllocationBlockSummary): UsagePart[] => {
  const total = Math.max(summary.amount, summary.allocated, summary.spent, 0);
  const share = (amount: number) =>
    total > 0 ? (Math.max(0, amount) / total) * 100 : 0;
  return [
    {
      key: 'spent',
      label: translate('Spent'),
      amount: summary.spent,
      width: share(summary.spent),
    },
    {
      key: 'unspent',
      label: translate('Allocated, not yet spent'),
      amount: summary.unspent,
      width: share(summary.unspent),
    },
    {
      key: 'unallocated',
      label: translate('Unallocated'),
      amount: summary.unallocated,
      width: share(summary.unallocated),
    },
  ];
};

/** Where spending should be by today, as a percentage along the bar. */
export const expectedAt = (summary: AllocationBlockSummary): number | null => {
  if (summary.status !== 'active' || summary.amount <= 0) return null;
  return Math.min(100, (summary.expected_spent / summary.amount) * 100);
};

export type PaceTone = 'quiet' | 'warning' | 'danger';

/**
 * How loudly to report what will be left unused, as the award pace card
 * does: a quarter of the block is worth a warning, a third is serious.
 */
export const paceTone = (summary: AllocationBlockSummary): PaceTone => {
  const unused = summary.projected_unspent;
  if (unused === null || summary.amount <= 0) return 'quiet';
  const fraction = unused / summary.amount;
  return fraction >= 1 / 3 ? 'danger' : fraction >= 0.25 ? 'warning' : 'quiet';
};

/** The pace in words: spending against the even spread, and what is left. */
export const paceMessages = (
  summary: AllocationBlockSummary,
): { pace: string | null; projection: string | null } => {
  const units = summary.units;
  if (summary.status === 'upcoming') {
    return {
      pace: translate('Not started yet: {days} days in all.', {
        days: summary.days_total,
      }),
      projection: null,
    };
  }
  if (summary.status === 'ended') {
    return {
      pace: translate('Ended. {spent} of {amount} was spent.', {
        spent: inUnits(summary.spent, units),
        amount: inUnits(summary.amount, units),
      }),
      projection: null,
    };
  }
  const pace = translate(
    'Spent {spent} against {expected} expected by today · {left} of {total} days left.',
    {
      spent: inUnits(summary.spent, units),
      expected: inUnits(summary.expected_spent, units),
      left: summary.days_left,
      total: summary.days_total,
    },
  );
  const unused = summary.projected_unspent;
  const projection =
    unused === null
      ? null
      : unused > 0
        ? translate('At this rate, {amount} will be left unused at the end.', {
            amount: inUnits(unused, units),
          })
        : translate('At this rate, the whole block will be used by the end.');
  return { pace, projection };
};
