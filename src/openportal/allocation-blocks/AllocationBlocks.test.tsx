import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useCurrentStateAndParams } from '@uirouter/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type AllocationBlock,
  type AllocationBlockSummary,
  openportalAllocationBlocksList,
  openportalAllocationBlocksRetrieve,
  openportalAllocationBlocksSummaryRetrieve,
} from 'waldur-js-client';

import { formatDate } from '@/core/dateUtils';
import { renderWithProviders } from '@/test/harness';

import { AllocationBlockCard } from './AllocationBlockCard';
import { AllocationBlockPage } from './AllocationBlockPage';
import { AllocationBlocksSection } from './AllocationBlocksSection';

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

const block = (overrides: Partial<AllocationBlock>): AllocationBlock => ({
  uuid: 'b-1',
  name: '2026-27',
  customer: 'c-1',
  customer_name: 'HEC',
  offering: 'o-1',
  offering_name: 'Isambard 3',
  amount: '250000',
  units: 'COREHR',
  start_date: '2026-10-01',
  end_date: '2027-10-01',
  created_by: null,
  created: '2026-09-01',
  modified: '2026-09-01',
  ...overrides,
});

const SUMMARY: AllocationBlockSummary = {
  status: 'active',
  units: 'COREHR',
  amount: 250000,
  allocated: 200000,
  unallocated: 50000,
  spent: 50000,
  unspent: 150000,
  days_total: 365,
  days_left: 300,
  expected_spent: 45000,
  projected_spent: 260000,
  projected_unspent: 100000,
  award_count: 2,
  awards: [
    {
      resource_uuid: 'r-1',
      resource_name: 'Isambard 3 award',
      project_uuid: 'p-1',
      project_name: 'Climate',
      start_date: '2026-10-01',
      end_date: '2027-10-01',
      joined: '2026-10-15',
      state: 'OK',
      allocation: 100000,
      spent: 25000,
    },
    {
      resource_uuid: 'r-2',
      resource_name: 'Old award',
      project_uuid: 'p-2',
      project_name: 'Oceans',
      start_date: '2026-10-01',
      end_date: '2027-10-01',
      joined: '2026-10-01',
      state: 'Terminated',
      allocation: 12000,
      spent: 12000,
    },
  ],
};

beforeEach(() => {
  vi.mocked(openportalAllocationBlocksSummaryRetrieve).mockResolvedValue({
    data: SUMMARY,
  } as any);
});

describe('an allocation block card', () => {
  it('shows the block, its site and dates with the last day inclusive', async () => {
    renderWithProviders(<AllocationBlockCard block={block({})} />);
    expect(screen.getByText('2026-27')).toBeInTheDocument();
    expect(
      screen.getByText(
        `Isambard 3 · ${formatDate('2026-10-01')} – ${formatDate('2027-09-30')}`,
      ),
    ).toBeInTheDocument();
    expect(await screen.findByText('Active')).toBeInTheDocument();
  });

  it('splits the amount into spent, allocated and unallocated, and paces it', async () => {
    renderWithProviders(<AllocationBlockCard block={block({})} />);
    const usage = await screen.findByTestId('block-usage');
    expect(usage).toHaveTextContent('Spent50,000 COREHR');
    expect(usage).toHaveTextContent('Allocated, not yet spent150,000 COREHR');
    expect(usage).toHaveTextContent('Unallocated50,000 COREHR');
    expect(usage).toHaveTextContent('Expected by today');
    const pace = screen.getByTestId('block-pace');
    expect(pace).toHaveTextContent('300 of 365 days left');
    // 100,000 of 250,000 left unused: past a third, so in the danger colour.
    expect(
      within(pace).getByText(
        'At this rate, 100,000 COREHR will be left unused at the end.',
      ),
    ).toHaveClass('text-error-700');
    expect(screen.getByText('2 awards ›')).toBeInTheDocument();
  });
});

describe('the dashboard section', () => {
  it('is hidden for an organisation without blocks', async () => {
    vi.mocked(openportalAllocationBlocksList).mockResolvedValue({
      data: [],
    } as any);
    const { container } = renderWithProviders(
      <AllocationBlocksSection customerUuid="c-1" />,
    );
    await vi.waitFor(() =>
      expect(openportalAllocationBlocksList).toHaveBeenCalled(),
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('shows the active blocks, and the rest on request', async () => {
    vi.mocked(openportalAllocationBlocksList).mockResolvedValue({
      data: [
        block({
          uuid: 'old',
          name: '2024-25',
          start_date: '2024-10-01',
          end_date: '2025-10-01',
        }),
        block({
          uuid: 'now',
          name: 'Current',
          start_date: '2020-01-01',
          end_date: '2099-01-01',
        }),
      ],
    } as any);
    renderWithProviders(<AllocationBlocksSection customerUuid="c-1" />);
    expect(await screen.findByText('Current')).toBeInTheDocument();
    expect(screen.queryByText('2024-25')).not.toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('checkbox', { name: 'Show upcoming and ended blocks' }),
    );
    expect(screen.getByText('2024-25')).toBeInTheDocument();
  });
});

describe('the block page', () => {
  it('lists its awards, with removed ones apart and their use', async () => {
    vi.mocked(useCurrentStateAndParams).mockReturnValue({
      params: { blockUuid: 'b-1' },
    } as any);
    vi.mocked(openportalAllocationBlocksRetrieve).mockResolvedValue({
      data: block({}),
    } as any);
    renderWithProviders(<AllocationBlockPage />);
    const rows = await screen.findAllByTestId('table-row');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('Climate');
    expect(rows[0]).toHaveTextContent(formatDate('2026-10-15'));
    expect(rows[0]).toHaveTextContent('100,000 COREHR');
    expect(rows[0]).toHaveTextContent('25%');
    expect(screen.getByText('Removed')).toBeInTheDocument();
    expect(rows[1]).toHaveTextContent('Oceans');
    expect(rows[1]).toHaveTextContent('used 12,000 COREHR');
    expect(screen.getAllByText('Joined the site')).toHaveLength(2);
  });
});
