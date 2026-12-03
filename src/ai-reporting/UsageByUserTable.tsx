import { FC, useCallback } from 'react';
import type { UsageStatsByUser } from 'waldur-js-client';

import { formatUsageValue } from '@/core/formatNumber';
import { translate } from '@/i18n';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useTable } from '@/table/useTable';

interface UsageByUserTableProps {
  byUser: UsageStatsByUser[];
  days: number;
}

// The rows are already in memory from usage_stats, so fetchData just
// returns them.
export const UsageByUserTable: FC<UsageByUserTableProps> = ({
  byUser,
  days,
}) => {
  const fetchData = useCallback(
    () => Promise.resolve({ rows: byUser, resultCount: byUser.length }),
    [byUser],
  );

  const tableProps = useTable<UsageStatsByUser>({
    table: 'aiReportingUsageByUser',
    fetchData,
    // The table caches by key, not by fetchData, so the period must be in it.
    filter: { days },
  });

  const columns: Column<UsageStatsByUser>[] = [
    {
      title: translate('User'),
      render: ({ row }) =>
        row.username ? (
          <>
            <span className="fw-semibold">{row.full_name || row.username}</span>{' '}
            <span className="text-muted fs-8">@{row.username}</span>
          </>
        ) : (
          <span className="text-muted">{translate('Deleted user')}</span>
        ),
      export: 'username',
      exportTitle: translate('User'),
    },
    {
      title: translate('Requests'),
      render: ({ row }) => formatUsageValue(row.requests),
      export: 'requests',
      exportTitle: translate('Requests'),
    },
    {
      title: translate('Input tokens'),
      render: ({ row }) => formatUsageValue(row.input_tokens),
      export: 'input_tokens',
      exportTitle: translate('Input tokens'),
    },
    {
      title: translate('Output tokens'),
      render: ({ row }) => formatUsageValue(row.output_tokens),
      export: 'output_tokens',
      exportTitle: translate('Output tokens'),
    },
  ];

  return (
    <Table<UsageStatsByUser>
      {...tableProps}
      title={translate('Usage by user')}
      columns={columns}
      enableExport
    />
  );
};
