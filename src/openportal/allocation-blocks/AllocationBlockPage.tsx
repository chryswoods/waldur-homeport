import { ArrowsDownUpIcon, ArrowsLeftRightIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { useCurrentStateAndParams } from '@uirouter/react';
import { FC, useMemo } from 'react';
import {
  type AllocationBlock,
  type AllocationBlockAward,
  type AllocationBlockSummary,
  openportalAllocationBlocksRetrieve,
} from 'waldur-js-client';

import { BaseButton } from 'waldur-ui';

import { formatDate } from '@/core/dateUtils';
import { Link } from '@/core/Link';
import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { Panel } from '@/core/Panel';
import { translate } from '@/i18n';
import { canUpdateResourceOptions } from '@/marketplace/resources/options/permissions';
import { useModal } from '@/modal/actions';
import { useTitle } from '@/navigation/title';
import { inUnits } from '@/openportal/spend-profile/spendBar';
import { ActionItem } from '@/resource/actions/ActionItem';
import { ActionsDropdown } from '@/table/ActionsDropdown';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';
import { useUser } from '@/workspace/hooks';

import {
  BlockFigures,
  BlockHeading,
  BlockPace,
  BlockUsageBar,
} from './AllocationBlockCard';
import { ALLOCATION_BLOCKS_KEY, allocationBlockSummaryQuery } from './api';
import { ChangeAllocationDialog } from './ChangeAllocationDialog';
import { MoveAllocationDialog } from './MoveAllocationDialog';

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

const ChangeAllocationAction: FC<{
  award: AllocationBlockAward;
  summary: AllocationBlockSummary;
  block: AllocationBlock;
}> = ({ award, summary, block }) => {
  const { openDialog } = useModal();
  return (
    <ActionItem
      title={translate('Change allocation')}
      iconNode={<ArrowsDownUpIcon weight="bold" />}
      action={() =>
        openDialog(ChangeAllocationDialog, {
          resolve: {
            award,
            units: summary.units,
            unallocated: summary.unallocated,
            blockName: block.name,
          },
        })
      }
    />
  );
};

const openMove = (
  openDialog,
  block: AllocationBlock,
  summary: AllocationBlockSummary,
  awards: AllocationBlockAward[],
  from?: string,
) =>
  openDialog(MoveAllocationDialog, {
    resolve: {
      blockUuid: block.uuid,
      blockName: block.name,
      offeringUuid: block.offering,
      units: summary.units,
      awards,
      from,
    },
  });

const AwardsTable: FC<{
  awards: AllocationBlockAward[];
  units: string;
  removed: boolean;
  table: string;
  rowActions?: (props: { row: AllocationBlockAward }) => JSX.Element;
}> = ({ awards, units, removed, table, rowActions }) => {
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
      rowActions={rowActions}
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
  block: AllocationBlock;
  scope: string;
}> = ({ summary, block, scope }) => {
  const user = useUser();
  // Changing an award's allocation is changing its options: for those the
  // backend lets do that on the award's project or organisation, and staff.
  const canChange = (award: AllocationBlockAward) =>
    canUpdateResourceOptions(user, {
      project_uuid: award.project_uuid,
      customer_uuid: block.customer,
      // Not in the block's summary: the provider's own rights, and a site
      // that applies option changes by order, are left to the backend.
      provider_uuid: undefined,
      offering_plugin_options: undefined,
    });
  const [live, removed] = useMemo(
    () => [
      summary.awards.filter((award) => !isRemoved(award)),
      summary.awards.filter(isRemoved),
    ],
    [summary.awards],
  );
  const key = JSON.stringify(summary.awards);
  const { openDialog } = useModal();
  // Moving needs two live awards the user may change, as the backend does.
  const movable = live.filter(canChange);
  const canMove = movable.length >= 2;
  return (
    <>
      <Panel
        title={translate('Awards')}
        cardBordered
        className="mb-5"
        actions={
          canMove ? (
            <BaseButton
              variant="tertiary"
              size="sm"
              iconNode={<ArrowsLeftRightIcon weight="bold" />}
              label={translate('Move allocation')}
              onClick={() => openMove(openDialog, block, summary, movable)}
            />
          ) : null
        }
      >
        <AwardsTable
          key={`live-${key}`}
          awards={live}
          units={summary.units}
          removed={false}
          table={`allocation-block-awards-${scope}`}
          rowActions={
            live.some(canChange)
              ? ({ row }) =>
                  canChange(row) ? (
                    <ActionsDropdown row={row}>
                      <ChangeAllocationAction
                        award={row}
                        summary={summary}
                        block={block}
                      />
                      {canMove && (
                        <ActionItem
                          title={translate('Move allocation…')}
                          iconNode={<ArrowsLeftRightIcon weight="bold" />}
                          action={() =>
                            openMove(
                              openDialog,
                              block,
                              summary,
                              movable,
                              row.resource_uuid,
                            )
                          }
                        />
                      )}
                    </ActionsDropdown>
                  ) : null
              : undefined
          }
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
      <BlockAwards
        summary={summary.data}
        block={block.data}
        scope={blockUuid}
      />
    </>
  );
};
