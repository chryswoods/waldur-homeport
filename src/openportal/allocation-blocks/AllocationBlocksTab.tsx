import { PencilSimpleIcon, PlusIcon, TrashIcon } from '@phosphor-icons/react';
import { useQueryClient } from '@tanstack/react-query';
import { FC, useMemo } from 'react';
import { useSelector } from 'react-redux';
import {
  type AllocationBlock,
  openportalAllocationBlocksDestroy,
  openportalAllocationBlocksList,
} from 'waldur-js-client';

import { BaseButton } from 'waldur-ui';

import { Link } from '@/core/Link';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { ActionItem } from '@/resource/actions/ActionItem';
import { ActionsDropdown } from '@/table/ActionsDropdown';
import { createFetcher } from '@/table/api';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useTable } from '@/table/useTable';
import { useCustomer } from '@/workspace/hooks';
import { isStaff } from '@/workspace/selectors';

import { BlockStatusBadge } from './AllocationBlockCard';
import { AllocationBlockDialog } from './AllocationBlockDialog';
import { ALLOCATION_BLOCKS_KEY } from './api';
import { blockDates, blockStatus } from './blocks';

const EditBlockAction: FC<{
  block: AllocationBlock;
  customerUuid: string;
  refetch(): void;
}> = ({ block, customerUuid, refetch }) => {
  const { openDialog } = useModal();
  return (
    <ActionItem
      title={translate('Edit')}
      iconNode={<PencilSimpleIcon weight="bold" />}
      action={() =>
        openDialog(AllocationBlockDialog, {
          resolve: { customerUuid, block, refetch },
        })
      }
    />
  );
};

const DeleteBlockAction: FC<{ block: AllocationBlock; refetch(): void }> = ({
  block,
  refetch,
}) => {
  const queryClient = useQueryClient();
  const { mutate } = useManagedMutation({
    mutationFn: () =>
      openportalAllocationBlocksDestroy({ path: { uuid: block.uuid } }),
    successMessage: translate('The allocation block has been deleted.'),
    errorMessage: translate('Unable to delete the allocation block.'),
    closeModal: false,
    onSuccess: async () => {
      refetch();
      await queryClient.invalidateQueries({ queryKey: ALLOCATION_BLOCKS_KEY });
    },
    confirmation: {
      title: translate('Delete allocation block'),
      body: translate(
        'Delete {name}? A block that has awards cannot be deleted.',
        { name: block.name },
      ),
      options: { type: 'danger', positiveButton: translate('Delete') },
    },
  });
  return (
    <ActionItem
      title={translate('Delete')}
      iconNode={<TrashIcon weight="bold" />}
      className="text-danger"
      action={() => mutate(undefined)}
    />
  );
};

/**
 * The organisation's allocation blocks. Everyone the backend lets list them
 * sees them; only staff may add, change or delete one.
 */
export const AllocationBlocksTab: FC = () => {
  const customer = useCustomer();
  const staff = useSelector(isStaff);
  const { openDialog } = useModal();
  const filter = useMemo(
    () => ({ customer_uuid: customer.uuid }),
    [customer.uuid],
  );
  const tableProps = useTable<AllocationBlock>({
    table: `allocation-blocks-${customer.uuid}`,
    fetchData: createFetcher(openportalAllocationBlocksList),
    filter,
  });
  const columns: Column<AllocationBlock>[] = [
    {
      title: translate('Name'),
      render: ({ row }) => (
        <Link
          state="organization-allocation-block"
          params={{ blockUuid: row.uuid }}
        >
          {row.name}
        </Link>
      ),
    },
    {
      title: translate('Site'),
      render: ({ row }) => <>{row.offering_name}</>,
    },
    {
      title: translate('Amount'),
      render: ({ row }) => (
        <>
          {Number(row.amount).toLocaleString('en-GB')} {row.units}
        </>
      ),
    },
    {
      title: translate('Dates'),
      render: ({ row }) => <>{blockDates(row)}</>,
    },
    {
      title: translate('Status'),
      render: ({ row }) => <BlockStatusBadge status={blockStatus(row)} />,
    },
  ];
  return (
    <Table<AllocationBlock>
      {...tableProps}
      columns={columns}
      title={translate('Allocation blocks')}
      verboseName={translate('allocation blocks')}
      tableActions={
        staff ? (
          <BaseButton
            variant="primary"
            iconNode={<PlusIcon weight="bold" />}
            label={translate('Add allocation block')}
            onClick={() =>
              openDialog(AllocationBlockDialog, {
                resolve: {
                  customerUuid: customer.uuid,
                  refetch: tableProps.fetch,
                },
              })
            }
          />
        ) : null
      }
      rowActions={
        staff
          ? ({ row }) => (
              <ActionsDropdown row={row} refetch={tableProps.fetch}>
                <EditBlockAction
                  block={row}
                  customerUuid={customer.uuid}
                  refetch={tableProps.fetch}
                />
                <DeleteBlockAction block={row} refetch={tableProps.fetch} />
              </ActionsDropdown>
            )
          : undefined
      }
    />
  );
};
