import { useRouter } from '@uirouter/react';
import { FC } from 'react';
import {
  aiReportingSessionsList,
  type ReportingSession,
} from 'waldur-js-client';

import { formatDateTime } from '@/core/dateUtils';
import { truncate } from '@/core/utils';
import { translate } from '@/i18n';
import { createFetcher } from '@/table/api';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useTable } from '@/table/useTable';

import { AIReportingNav } from './AIReportingNav';
import { openReportingSession } from './session';
import { getAIReportingMessageRetentionDays } from './utils';

// Lists the caller's past conversations. Clicking one makes it this tab's
// active session and opens Chat, which shows its messages.
export const AIReportingHistoryPage: FC = () => {
  const router = useRouter();
  const retentionDays = getAIReportingMessageRetentionDays();

  const tableProps = useTable<ReportingSession>({
    table: 'aiReportingHistory',
    fetchData: createFetcher(aiReportingSessionsList),
  });

  const openSession = (row: ReportingSession) =>
    openReportingSession(row.uuid, (state) => router.stateService.go(state));

  const columns: Column<ReportingSession>[] = [
    {
      title: translate('Conversation'),
      // A button too, so a conversation can be opened from the keyboard.
      render: ({ row }) => (
        <button
          type="button"
          className="text-btn text-hover-primary text-start"
          title={row.first_prompt}
          onClick={(e) => {
            e.stopPropagation();
            openSession(row);
          }}
        >
          {truncate(row.title || row.first_prompt, 80)}
        </button>
      ),
    },
    {
      title: translate('Messages'),
      render: ({ row }) => row.message_count,
    },
    {
      title: translate('Last activity'),
      render: ({ row }) => formatDateTime(row.last_activity),
    },
  ];

  return (
    <div className="ai-reporting-history-page">
      <AIReportingNav />
      <p className="text-muted mb-4">
        {retentionDays != null
          ? translate(
              'Conversations are deleted automatically {days} days after they are created.',
              { days: retentionDays },
            )
          : translate('Conversations are deleted automatically after a while.')}
      </p>
      <Table<ReportingSession>
        {...tableProps}
        columns={columns}
        title={translate('History')}
        verboseName={translate('conversations')}
        hoverable
        onRowClick={openSession}
      />
    </div>
  );
};
