import { useQuery } from '@tanstack/react-query';
import { useCurrentStateAndParams } from '@uirouter/react';
import { FC, useMemo } from 'react';
import {
  type AllocationBlockAward,
  type AllocationBlockSummary,
  openportalAllocationBlocksRetrieve,
} from 'waldur-js-client';

import { formatDate } from '@/core/dateUtils';
import { Link } from '@/core/Link';
import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { Panel } from '@/core/Panel';
import { translate } from '@/i18n';
import { useTitle } from '@/navigation/title';
import { inUnits } from '@/openportal/spend-profile/spendBar';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';

import {
  BlockFigures,
  BlockHeading,
  BlockPace,
  BlockUsageBar,
} from './AllocationBlockCard';
import { ALLOCATION_BLOCKS_KEY, allocationBlockSummaryQuery } from './api';

/** A removed award stays in its block: what it used still counts. */
export const isRemoved = (award: Pick<AllocationBlockAward, 'state'>) =>
  award.state === 'Terminated';

const percentUsed = (award: AllocationBlockAward) =>
  award.allocation > 0
    ? `${Math.round((award.spent / award.allocation) * 100)}%`
    : renderFieldOrDash(null);

export const awardColumns = (
  units: string,
  removed: boolean,
): Column<AllocationBlockAward>[] => [
  {
    title: translate('Project'),
    render: ({ row }) => (
      <Link state="project.dashboard" params={{ uuid: row.project_uuid }}>
        {row.project_name}
      </Link>
    ),
  },
  {
    title: translate('Resource'),
    render: ({ row }) => (
      <Link
        state="marketplace-resource-details"
        params={{ resource_uuid: row.resource_uuid }}
      >
        {row.resource_name}
      </Link>
    ),
  },
  {
    title: translate('Project start date'),
    render: ({ row }) => (
      <>
        {row.start_date ? formatDate(row.start_date) : renderFieldOrDash(null)}
      </>
    ),
  },
  {
    // As the project shows it: Waldur's end dates are exclusive.
    title: translate('Project end date'),
    render: ({ row }) => (
      <>{row.end_date ? formatDate(row.end_date) : renderFieldOrDash(null)}</>
    ),
  },
  {
    title: translate('Joined the site'),
    render: ({ row }) => <>{formatDate(row.joined)}</>,
  },
  removed
    ? {
        title: translate('Used'),
        render: ({ row }) => (
          <>
            {translate('used {amount}', {
              amount: inUnits(row.allocation, units),
            })}
          </>
        ),
      }
    : {
        title: translate('Allocation'),
        render: ({ row }) => <>{inUnits(row.allocation, units)}</>,
      },
  ...(removed
    ? []
    : [
        {
          title: translate('Spent'),
          render: ({ row }) => <>{inUnits(row.spent, units)}</>,
        },
        {
          title: translate('Used'),
          render: ({ row }) => <>{percentUsed(row)}</>,
        },
      ]),
];

const AwardsTable: FC<{
  awards: AllocationBlockAward[];
  units: string;
  removed: boolean;
  table: string;
}> = ({ awards, units, removed, table }) => {
  const tableProps = useTable<AllocationBlockAward>({
    table,
    fetchData: () =>
      Promise.resolve({ rows: awards, resultCount: awards.length }),
  });
  return (
    <Table<AllocationBlockAward>
      {...tableProps}
      columns={awardColumns(units, removed)}
      rowClass={() => (removed ? 'text-muted' : '')}
      verboseName={translate('awards')}
      hideTitle
      hasActionBar={false}
      placeholderHasRetry={false}
      minHeight="auto"
    />
  );
};

/** The block's awards: the live ones, then those removed from the site. */
export const BlockAwards: FC<{
  summary: AllocationBlockSummary;
  scope: string;
}> = ({ summary, scope }) => {
  const [live, removed] = useMemo(
    () => [
      summary.awards.filter((award) => !isRemoved(award)),
      summary.awards.filter(isRemoved),
    ],
    [summary.awards],
  );
  const key = JSON.stringify(summary.awards);
  return (
    <>
      <Panel title={translate('Awards')} cardBordered className="mb-5">
        <AwardsTable
          key={`live-${key}`}
          awards={live}
          units={summary.units}
          removed={false}
          table={`allocation-block-awards-${scope}`}
        />
      </Panel>
      {removed.length > 0 && (
        <Panel
          title={translate('Removed')}
          subtitle={translate(
            'Awards whose site has been removed from the project. What they used still counts against the block.',
          )}
          cardBordered
          className="mb-5"
        >
          <AwardsTable
            key={`removed-${key}`}
            awards={removed}
            units={summary.units}
            removed
            table={`allocation-block-removed-${scope}`}
          />
        </Panel>
      )}
    </>
  );
};

/** One allocation block in full: its figures, pace and awards. */
export const AllocationBlockPage: FC = () => {
  const {
    params: { blockUuid },
  } = useCurrentStateAndParams();
  const block = useQuery({
    queryKey: [...ALLOCATION_BLOCKS_KEY, 'block', blockUuid],
    queryFn: () =>
      openportalAllocationBlocksRetrieve({ path: { uuid: blockUuid } }).then(
        (response) => response.data,
      ),
  });
  const summary = useQuery(allocationBlockSummaryQuery(blockUuid));
  useTitle(block.data?.name ?? translate('Allocation block'));

  if (block.isLoading || summary.isLoading) return <LoadingSpinner />;
  if (block.error || summary.error || !block.data || !summary.data) {
    return (
      <LoadingErred
        loadData={() => Promise.all([block.refetch(), summary.refetch()])}
        message={translate('Unable to load the allocation block.')}
      />
    );
  }
  return (
    <>
      <Panel cardBordered className="mb-5" bodyClassName="flex flex-col gap-4">
        <BlockHeading block={block.data} status={summary.data.status} />
        <BlockFigures summary={summary.data} />
        <BlockUsageBar summary={summary.data} />
        <BlockPace summary={summary.data} />
      </Panel>
      <BlockAwards summary={summary.data} scope={blockUuid} />
    </>
  );
};
