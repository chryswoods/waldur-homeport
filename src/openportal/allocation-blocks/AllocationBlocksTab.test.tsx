import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useSelector } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type AllocationBlock,
  marketplaceProviderOfferingsRetrieve,
  marketplacePublicOfferingsList,
  openportalAllocationBlocksCreate,
  openportalAllocationBlocksPartialUpdate,
} from 'waldur-js-client';

import { formatDate } from '@/core/dateUtils';
import { useModal } from '@/modal/actions';
import { renderWithProviders } from '@/test/harness';
import { openAndSelectOption } from '@/test/select';
import { mockListResponse } from '@/test/utils';
import { useCustomer } from '@/workspace/hooks';

import {
  AllocationBlockDialog,
  blockFieldErrors,
} from './AllocationBlockDialog';
import { AllocationBlocksTab } from './AllocationBlocksTab';

vi.mock('react-redux', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useSelector: vi.fn(),
}));
// The date pickers take no typing in tests: plain inputs in their place.
vi.mock('@/form', async (importOriginal) => {
  const form = await importOriginal<typeof import('@/form')>();
  return { ...form, DateGroup: form.StringGroup };
});
vi.mock('@/modal/ModalDialog', () => ({
  ModalDialog: ({ title, children, footer }) => (
    <div>
      <h2>{title}</h2>
      {children}
      {footer}
    </div>
  ),
}));
vi.mock('@/table/Table', () => ({
  default: ({ rows, columns, tableActions, rowActions }) => (
    <div>
      {tableActions}
      {rows.map((row, i) => (
        <div key={i} data-testid="table-row">
          {columns.map((column, j) => (
            <span key={j}>{column.render({ row })}</span>
          ))}
          {rowActions ? <span data-testid="row-actions" /> : null}
        </div>
      ))}
    </div>
  ),
}));
vi.mock('@/table/useTable', () => ({
  useTable: () => ({ rows: [BLOCK], fetch: vi.fn() }),
}));

const BLOCK: AllocationBlock = {
  uuid: 'b-1',
  name: '2026-27',
  customer: 'c-1',
  customer_name: 'HEC',
  offering: 'o-1',
  offering_name: 'Isambard 3',
  amount: '250000.00',
  units: 'COREHR',
  start_date: '2026-10-01',
  end_date: '2027-10-01',
  created_by: null,
  created: '2026-09-01',
  modified: '2026-09-01',
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useCustomer).mockReturnValue({ uuid: 'c-1' } as any);
});

describe('the allocation blocks tab', () => {
  it('lists the blocks, read-only for those who are not staff', () => {
    vi.mocked(useSelector).mockReturnValue(false);
    renderWithProviders(<AllocationBlocksTab />);
    const [row] = screen.getAllByTestId('table-row');
    expect(row).toHaveTextContent('2026-27');
    expect(row).toHaveTextContent('Isambard 3');
    expect(row).toHaveTextContent('250,000 COREHR');
    expect(row).toHaveTextContent(
      `${formatDate('2026-10-01')} – ${formatDate('2027-09-30')}`,
    );
    expect(
      screen.queryByRole('button', { name: 'Add allocation block' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId('row-actions')).not.toBeInTheDocument();
  });

  it('lets staff add, change and delete blocks', async () => {
    vi.mocked(useSelector).mockReturnValue(true);
    renderWithProviders(<AllocationBlocksTab />);
    expect(screen.getByTestId('row-actions')).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', { name: 'Add allocation block' }),
    );
    expect(useModal().openDialog).toHaveBeenCalledWith(
      AllocationBlockDialog,
      expect.objectContaining({
        resolve: expect.objectContaining({ customerUuid: 'c-1' }),
      }),
    );
  });
});

describe('adding and changing a block', () => {
  it('offers the sites this organisation can see, and sends the day after the last day', async () => {
    vi.mocked(marketplacePublicOfferingsList).mockResolvedValue(
      mockListResponse([{ uuid: 'o-1', name: 'Isambard 3' }]) as any,
    );
    vi.mocked(marketplaceProviderOfferingsRetrieve).mockResolvedValue({
      data: { service_attributes: { allocation_unit: 'COREHR' } },
    } as any);
    vi.mocked(openportalAllocationBlocksCreate).mockResolvedValue({} as any);
    const user = userEvent.setup();
    renderWithProviders(
      <AllocationBlockDialog resolve={{ customerUuid: 'c-1' }} />,
    );
    await openAndSelectOption(user, 'Site', 'Isambard 3');
    expect(marketplacePublicOfferingsList).toHaveBeenCalledWith(
      expect.objectContaining({
        query: expect.objectContaining({
          allowed_customer_uuid: 'c-1',
          type: ['Marketplace.OpenPortalRemote'],
        }),
      }),
    );
    expect(await screen.findByText('Amount (COREHR)')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Name/), '2026-27');
    await user.type(screen.getByLabelText(/Amount/), '250000');
    await user.type(screen.getByLabelText(/First day/), '2026-10-01');
    await user.type(screen.getByLabelText(/Last day/), '2027-09-30');
    await user.click(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() =>
      expect(openportalAllocationBlocksCreate).toHaveBeenCalledWith({
        body: {
          name: '2026-27',
          amount: '250000',
          start_date: '2026-10-01',
          end_date: '2027-10-01',
          customer: 'c-1',
          offering: 'o-1',
        },
      }),
    );
  });

  it('changes a block without moving it, showing a refusal beside its field', async () => {
    vi.mocked(openportalAllocationBlocksPartialUpdate).mockRejectedValue({
      status: 400,
      amount: ["The block's awards are already allocated 260,000 COREHR."],
    });
    const user = userEvent.setup();
    renderWithProviders(
      <AllocationBlockDialog resolve={{ customerUuid: 'c-1', block: BLOCK }} />,
    );
    expect(screen.getByText('Site: Isambard 3')).toBeInTheDocument();
    expect(screen.getByLabelText(/Last day/)).toHaveValue('2027-09-30');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(openportalAllocationBlocksPartialUpdate).toHaveBeenCalledWith({
        path: { uuid: 'b-1' },
        body: {
          name: '2026-27',
          amount: '250000',
          start_date: '2026-10-01',
          end_date: '2027-10-01',
        },
      }),
    );
    expect(
      await screen.findByText(
        "The block's awards are already allocated 260,000 COREHR.",
      ),
    ).toBeInTheDocument();
  });

  it('puts end date refusals on the last day, and the rest above the buttons', () => {
    expect(
      blockFieldErrors({
        status: 400,
        end_date: ['An award ends after this.'],
        non_field_errors: ['Overlaps 2025-26.'],
      }),
    ).toEqual({
      last_day: 'An award ends after this.',
      'FINAL_FORM/form-error': 'Overlaps 2025-26.',
    });
  });
});
