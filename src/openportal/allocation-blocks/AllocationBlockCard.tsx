import { useQuery } from '@tanstack/react-query';
import classNames from 'classnames';
import { FC } from 'react';
import type { AllocationBlock, AllocationBlockSummary } from 'waldur-js-client';

import { Badge, BadgeVariant } from 'waldur-ui';

import { Link } from '@/core/Link';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { Panel } from '@/core/Panel';
import { translate } from '@/i18n';
import { inUnits } from '@/openportal/spend-profile/spendBar';

import { allocationBlockSummaryQuery } from './api';
import {
  blockDates,
  BlockStatus,
  expectedAt,
  paceMessages,
  paceTone,
  PaceTone,
  usageParts,
  UsagePart,
} from './blocks';

const STATUS_LABEL: Record<BlockStatus, () => string> = {
  active: () => translate('Active'),
  upcoming: () => translate('Upcoming'),
  ended: () => translate('Ended'),
};
const STATUS_VARIANT: Record<BlockStatus, BadgeVariant> = {
  active: 'success',
  upcoming: 'primary',
  ended: 'neutral',
};

export const BlockStatusBadge: FC<{ status: BlockStatus }> = ({ status }) => (
  <Badge variant={STATUS_VARIANT[status]} shape="pill" tone="light">
    {STATUS_LABEL[status]()}
  </Badge>
);

const PART_CLASS: Record<UsagePart['key'], string> = {
  spent: 'bg-brand-600',
  unspent: 'bg-brand-200',
  unallocated: 'bg-gray-200',
};
const TONE_CLASS: Record<PaceTone, string | undefined> = {
  quiet: undefined,
  warning: 'text-warning-700',
  danger: 'text-error-700',
};

/**
 * The block's amount as one bar: spent, allocated but unspent, and
 * unallocated, with a line where spending should be by today if spread
 * evenly over the block.
 */
export const BlockUsageBar: FC<{ summary: AllocationBlockSummary }> = ({
  summary,
}) => {
  const parts = usageParts(summary);
  const expected = expectedAt(summary);
  return (
    <div data-testid="block-usage">
      <div className="relative flex h-3 overflow-hidden rounded bg-gray-200">
        {parts.map((part) => (
          <div
            key={part.key}
            className={PART_CLASS[part.key]}
            style={{ width: `${part.width}%` }}
          />
        ))}
      </div>
      {expected !== null && (
        <div className="relative h-2" aria-hidden="true">
          <div
            className="absolute -top-4 h-5 w-0.5 rounded-sm bg-gray-900"
            style={{ left: `${expected}%` }}
          />
        </div>
      )}
      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {parts.map((part) => (
          <span key={part.key} className="flex items-center gap-2">
            <span
              className={classNames(
                'inline-block h-2.5 w-4 rounded-sm',
                PART_CLASS[part.key],
              )}
            />
            <span className="text-gray-600">{part.label}</span>
            <span className="font-semibold">
              {inUnits(part.amount, summary.units)}
            </span>
          </span>
        ))}
        {expected !== null && (
          <span className="flex items-center gap-2">
            <span className="inline-block h-3.5 w-0.5 bg-gray-900" />
            <span className="text-gray-600">
              {translate('Expected by today')}
            </span>
          </span>
        )}
      </div>
    </div>
  );
};

/** How spending compares with the even spread, and what will be left. */
export const BlockPace: FC<{ summary: AllocationBlockSummary }> = ({
  summary,
}) => {
  const { pace, projection } = paceMessages(summary);
  const tone = paceTone(summary);
  return (
    <div className="flex flex-col gap-1 text-sm" data-testid="block-pace">
      {pace && <span className="text-gray-600">{pace}</span>}
      {projection && (
        <span className={classNames('font-semibold', TONE_CLASS[tone])}>
          {projection}
        </span>
      )}
    </div>
  );
};

/** The headline figures: the block's amount, what is allocated, and spent. */
export const BlockFigures: FC<{ summary: AllocationBlockSummary }> = ({
  summary,
}) => (
  <div className="flex flex-wrap gap-x-10 gap-y-2">
    {[
      [translate('Amount'), summary.amount],
      [translate('Allocated'), summary.allocated],
      [translate('Spent'), summary.spent],
    ].map(([label, value]) => (
      <div key={label as string} className="flex flex-col">
        <span className="text-sm text-gray-600">{label}</span>
        <span className="text-2xl font-bold">
          {inUnits(value as number, summary.units)}
        </span>
      </div>
    ))}
  </div>
);

/** The block's name, site and dates, for a card or page title. */
export const BlockHeading: FC<{
  block: AllocationBlock;
  status?: BlockStatus;
}> = ({ block, status }) => (
  <div className="flex flex-wrap items-start justify-between gap-3">
    <div className="flex flex-col">
      <span className="text-lg font-semibold">{block.name}</span>
      <span className="text-sm text-gray-600">
        {block.offering_name} · {blockDates(block)}
      </span>
    </div>
    {status && <BlockStatusBadge status={status} />}
  </div>
);

/**
 * One allocation block on the organisation dashboard: how much of it is
 * spent, allocated and free, and how spending is pacing, with its awards a
 * click away.
 */
export const AllocationBlockCard: FC<{ block: AllocationBlock }> = ({
  block,
}) => {
  const { data: summary, isLoading } = useQuery(
    allocationBlockSummaryQuery(block.uuid),
  );
  return (
    <Panel cardBordered className="h-100" bodyClassName="flex flex-col gap-4">
      <BlockHeading block={block} status={summary?.status} />
      {isLoading ? (
        <LoadingSpinner />
      ) : summary ? (
        <>
          <BlockFigures summary={summary} />
          <BlockUsageBar summary={summary} />
          <div className="flex items-end justify-between gap-3 border-t border-gray-200 pt-3">
            <BlockPace summary={summary} />
            <Link
              state="organization-allocation-block"
              params={{ blockUuid: block.uuid }}
              className="whitespace-nowrap text-sm font-semibold"
            >
              {summary.award_count === 1
                ? translate('1 award ›')
                : translate('{count} awards ›', { count: summary.award_count })}
            </Link>
          </div>
        </>
      ) : (
        <span className="text-gray-600">
          {translate('Unable to load this block.')}
        </span>
      )}
    </Panel>
  );
};
