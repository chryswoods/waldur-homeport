import { ChartBarHorizontalIcon } from '@phosphor-icons/react';
import { FC } from 'react';

import { formatDate } from '@/core/dateUtils';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { PeriodStatusBadge } from '@/openportal/remote-projects/SpendProfileTable';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';

import {
  AllocatorContact,
  BarPeriod,
  currentIndex,
  inUnits,
  minimumIsMaximum,
  SpendBarModel,
  spendSummary,
} from './spendBar';

/**
 * A period by its first and last days: "Dec 3, 2026 → Mar 10, 2027". The
 * last day is the one spending stops at the end of, so there is no
 * exclusive end date to explain.
 */
export const periodDates = (period: Pick<BarPeriod, 'from' | 'lastDay'>) =>
  period.lastDay
    ? `${formatDate(period.from)} → ${formatDate(period.lastDay)}`
    : translate('From {date}', { date: formatDate(period.from) });

export const spendColumns = (model: SpendBarModel): Column<BarPeriod>[] => {
  const amount = (value: number | null) =>
    value === null ? renderFieldOrDash(null) : inUnits(value, model.units);
  const begun = (period: BarPeriod) => period.status !== 'upcoming';
  return [
    {
      title: translate('Period'),
      render: ({ row }) => <>{periodDates(row)}</>,
    },
    ...(minimumIsMaximum(model)
      ? [
          {
            title: translate('To spend'),
            render: ({ row }) => <>{amount(row.minimum)}</>,
          },
        ]
      : [
          {
            title: translate('Minimum'),
            render: ({ row }) => <>{amount(row.minimum)}</>,
          },
          {
            title: translate('Maximum'),
            render: ({ row }) => <>{amount(row.maximum)}</>,
          },
        ]),
    // Only the site knows what each period spent and forfeited.
    ...(model.perPeriod
      ? [
          {
            title: translate('Spent'),
            render: ({ row }) => <>{begun(row) ? amount(row.spent) : '—'}</>,
          },
          {
            title: translate('Forfeit'),
            render: ({ row }) => (
              <>
                {row.status !== 'ended'
                  ? '—'
                  : row.forfeit
                    ? amount(row.forfeit)
                    : translate('None')}
              </>
            ),
          },
        ]
      : []),
    {
      title: translate('Status'),
      render: ({ row }) => <PeriodStatusBadge status={row.status} />,
    },
  ];
};

const PeriodsTable: FC<{ model: SpendBarModel }> = ({ model }) => {
  const tableProps = useTable<BarPeriod>({
    table: 'spend-profile-details',
    fetchData: () =>
      Promise.resolve({
        rows: model.periods,
        resultCount: model.periods.length,
      }),
  });
  return (
    <Table<BarPeriod>
      {...tableProps}
      columns={spendColumns(model)}
      rowClass={({ row }) => (row.status === 'current' ? 'table-active' : '')}
      verboseName={translate('periods')}
      hideTitle
      hasActionBar={false}
      placeholderHasRetry={false}
      minHeight="auto"
    />
  );
};

const ChangeLimits: FC<{ contact: AllocatorContact }> = ({ contact }) => (
  <p className="mb-0 text-gray-600" data-testid="spend-contact">
    {translate('Need these limits changed?')}{' '}
    {contact.email ? (
      <a href={`mailto:${contact.email}`}>
        {translate('Email your allocator at {email}.', {
          email: contact.email,
        })}
      </a>
    ) : contact.awardUrl ? (
      <a href={contact.awardUrl} target="_blank" rel="noopener noreferrer">
        {translate('Contact your allocator through your award.')}
      </a>
    ) : (
      translate('Contact your allocator.')
    )}
  </p>
);

/**
 * The spend profile in full: how it works, each period, the current one in
 * a sentence, and who to ask for changes.
 */
export const SpendDetailsDialog: FC<{
  resolve: { model: SpendBarModel; contact: AllocatorContact };
}> = ({ resolve: { model, contact } }) => {
  const summary = spendSummary(model);
  const current = model.periods[currentIndex(model)];
  const award = inUnits(model.allocation, model.units);
  const count = model.periods.length;
  return (
    <ModalDialog
      title={translate('Spend profile')}
      iconNode={<ChartBarHorizontalIcon weight="bold" />}
      footer={<CloseDialogButton label={translate('Close')} />}
    >
      <div className="flex flex-col gap-4">
        <p className="mb-0 text-gray-600">
          {minimumIsMaximum(model)
            ? translate(
                "Your award of {award} is spent in {count} periods. In each period you must spend that period's amount, and you cannot spend more than it. If a period ends with less spent, the shortfall is charged as a forfeit when it ends.",
                { award, count },
              )
            : translate(
                'Your award of {award} is spent in {count} periods. Each period may have a minimum to spend and a maximum you can use. If a period ends below its minimum, the shortfall is charged as a forfeit when it ends. Spending more than a minimum counts towards the next.',
                { award, count },
              )}
        </p>
        <PeriodsTable key={JSON.stringify(model.periods)} model={model} />
        {current && summary.message && (
          <div
            className="flex flex-col gap-1 rounded-lg bg-brand-50 px-4 py-3"
            data-testid="spend-this-period"
          >
            <span className="font-semibold">
              {translate('This period: {dates}', {
                dates: periodDates(current),
              })}
            </span>
            {model.perPeriod && current.spent !== null && (
              <span>
                {translate('{amount} spent so far.', {
                  amount: inUnits(current.spent, model.units),
                })}
              </span>
            )}
            <span>{summary.message}</span>
            {summary.notes.map((note) => (
              <span key={note} className="text-gray-600">
                {note}
              </span>
            ))}
          </div>
        )}
        <ChangeLimits contact={contact} />
      </div>
    </ModalDialog>
  );
};
