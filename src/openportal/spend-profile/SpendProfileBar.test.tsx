import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { formatDate } from '@/core/dateUtils';
import { useModal } from '@/modal/actions';

import { BarPeriod, SpendBarModel } from './spendBar';
import { SpendDetailsDialog } from './SpendDetailsDialog';
import { SpendProfileBarChart, SpendProfileSummary } from './SpendProfileBar';

// The table runs its fetchData once and renders its rows' cells.
vi.mock('@/table/useTable', async () => {
  const { useEffect, useState } = await import('react');
  return {
    useTable: ({ fetchData }) => {
      const [rows, setRows] = useState([]);
      useEffect(() => {
        fetchData({}).then((result) => setRows(result.rows));
      }, []);
      return { rows, fetch: vi.fn() };
    },
  };
});
vi.mock('@/table/Table', () => ({
  default: ({ rows, columns }) => (
    <div>
      <div data-testid="table-head">
        {columns.map((column, j) => (
          <span key={j}>{column.title}</span>
        ))}
      </div>
      {rows.map((row, i) => (
        <div key={i} data-testid="table-row">
          {columns.map((column, j) => (
            <span key={j}>{column.render({ row })}</span>
          ))}
        </div>
      ))}
    </div>
  ),
}));
vi.mock('@/modal/ModalDialog', () => ({
  ModalDialog: ({ title, children }) => (
    <div>
      <h2>{title}</h2>
      {children}
    </div>
  ),
}));

const period = (overrides: Partial<BarPeriod>): BarPeriod => ({
  from: '2027-01-01',
  ends: '2027-04-11',
  lastDay: '2027-04-10',
  minimum: 1000,
  maximum: 1000,
  status: 'ended',
  spent: 600,
  forfeit: 400,
  ...overrides,
});

// The site's view, part way through the second period.
const SITE: SpendBarModel = {
  units: 'GPUHR',
  allocation: 10000,
  used: 1500,
  perPeriod: true,
  periods: [
    period({}),
    period({
      from: '2027-04-11',
      ends: '2099-01-01',
      lastDay: '2098-12-31',
      minimum: 9000,
      maximum: 9000,
      status: 'current',
      spent: 500,
      forfeit: null,
    }),
  ],
};

describe('the spend profile on the allocation card', () => {
  it('splits the bar into periods, hatching a forfeit', () => {
    render(<SpendProfileBarChart model={SITE} />);
    expect(screen.getAllByTestId('spend-bar-chunk')).toHaveLength(2);
    expect(screen.getAllByTestId('spend-bar-forfeit')).toHaveLength(1);
    expect(screen.getByText(formatDate('2027-04-11'))).toBeInTheDocument();
  });

  it('says what the current period asks for, and opens the details', async () => {
    render(
      <SpendProfileSummary model={SITE} contact={{ email: 'airr@ukri.org' }} />,
    );
    const summary = screen.getByTestId('spend-summary');
    expect(summary).toHaveTextContent(
      `Spend 8,500 GPUHR more before ${formatDate('2099-01-01')}.`,
    );
    expect(summary).toHaveTextContent(
      '400 GPUHR has been forfeited by periods that ended short.',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Details' }));
    expect(useModal().openDialog).toHaveBeenCalledWith(SpendDetailsDialog, {
      resolve: { model: SITE, contact: { email: 'airr@ukri.org' } },
      size: 'lg',
    });
  });
});

describe('the spend profile details', () => {
  it('lists periods by their first and last days, with spend and forfeits', async () => {
    render(
      <SpendDetailsDialog
        resolve={{ model: SITE, contact: { awardUrl: 'https://award' } }}
      />,
    );
    const rows = await screen.findAllByTestId('table-row');
    expect(rows[0]).toHaveTextContent(
      `${formatDate('2027-01-01')} → ${formatDate('2027-04-10')}`,
    );
    expect(rows[0]).toHaveTextContent('400 GPUHR');
    expect(
      within(screen.getByTestId('table-head')).getByText('To spend'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('spend-this-period')).toHaveTextContent(
      '500 GPUHR spent so far.',
    );
    expect(
      screen.getByRole('link', {
        name: 'Contact your allocator through your award.',
      }),
    ).toHaveAttribute('href', 'https://award');
  });

  it('shows minimum and maximum apart, and only the total where per-period spend is unknown', async () => {
    const award: SpendBarModel = {
      ...SITE,
      perPeriod: false,
      periods: SITE.periods.map((p) => ({
        ...p,
        maximum: p.maximum + 500,
        spent: null,
        forfeit: null,
      })),
    };
    render(
      <SpendDetailsDialog
        resolve={{ model: award, contact: { email: 'airr@ukri.org' } }}
      />,
    );
    await screen.findAllByTestId('table-row');
    const head = screen.getByTestId('table-head');
    expect(within(head).getByText('Minimum')).toBeInTheDocument();
    expect(within(head).getByText('Maximum')).toBeInTheDocument();
    expect(within(head).queryByText('Spent')).not.toBeInTheDocument();
    expect(
      screen.getByRole('link', {
        name: 'Email your allocator at airr@ukri.org.',
      }),
    ).toHaveAttribute('href', 'mailto:airr@ukri.org');
  });
});
