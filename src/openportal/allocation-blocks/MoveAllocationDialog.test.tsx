import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FORM_ERROR } from 'final-form';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type AllocationBlockAward,
  marketplacePublicOfferingsRetrieve,
  openportalAllocationBlocksMoveAllocation,
} from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';
import { openAndSelectOption } from '@/test/select';

import {
  MoveAllocationDialog,
  moveRefusal,
  validateMove,
} from './MoveAllocationDialog';

vi.mock('@/modal/ModalDialog', () => ({
  ModalDialog: ({ title, children, footer }) => (
    <div>
      <h2>{title}</h2>
      {children}
      {footer}
    </div>
  ),
}));

const award = (
  overrides: Partial<AllocationBlockAward>,
): AllocationBlockAward => ({
  resource_uuid: 'r-1',
  resource_name: 'Isambard-AI',
  project_uuid: 'p-1',
  project_name: 'Climate',
  start_date: null,
  end_date: '2027-03-04',
  joined: '2026-12-07',
  state: 'OK',
  allocation: 2000,
  spent: 500,
  ...overrides,
});
const FROM = award({});
const TO = award({
  resource_uuid: 'r-2',
  project_uuid: 'p-2',
  project_name: 'Oceans',
  allocation: 1000,
  spent: 0,
});
const AWARDS = [FROM, TO];
const PROPS = {
  blockUuid: 'b-1',
  blockName: 'Winter 2026 Allocations',
  offeringUuid: 'o-1',
  units: 'GPUHr',
  awards: AWARDS,
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(marketplacePublicOfferingsRetrieve).mockResolvedValue({
    data: {
      resource_options: { options: { allocation: { type: 'integer' } } },
    },
  } as any);
});

describe('moving allocation between awards', () => {
  it('moves up to what the first award has not used, to another award', () => {
    // A move's form values: from one award to another, with an amount.
    const check = (
      [from, into, amount]: [string, string, number],
      whole = true,
    ) => validateMove({ from, to: into, amount }, AWARDS, 'GPUHr', whole);
    expect(check(['r-1', 'r-2', 1500])).toEqual({});
    expect(check(['r-1', 'r-2', 1501]).amount).toBe(
      'At most 1,500 GPUHr can move: what this award has not used.',
    );
    expect(check(['r-1', 'r-1', 10]).to).toBe(
      'Choose a different award to move to.',
    );
    expect(check(['r-1', 'r-2', 0]).amount).toBe(
      'The amount must be more than 0.',
    );
    expect(check(['r-1', 'r-2', 10.5]).amount).toBe('Enter a whole number.');
    expect(check(['r-1', 'r-2', 10.5], false)).toEqual({});
  });

  it('shows both awards before and after, then moves', async () => {
    vi.mocked(openportalAllocationBlocksMoveAllocation).mockResolvedValue(
      {} as any,
    );
    const user = userEvent.setup();
    renderWithProviders(
      <MoveAllocationDialog resolve={{ ...PROPS, from: 'r-1' }} />,
    );
    await openAndSelectOption(user, 'To', /Oceans/);
    await user.type(screen.getByLabelText(/Amount/), '600');
    expect(await screen.findByTestId('move-preview')).toHaveTextContent(
      'Climate · Isambard-AI2,000 GPUHr1,400 GPUHrOceans · Isambard-AI1,000 GPUHr1,600 GPUHr',
    );
    await user.click(screen.getByRole('button', { name: 'Move' }));
    await waitFor(() =>
      expect(openportalAllocationBlocksMoveAllocation).toHaveBeenCalledWith({
        path: { uuid: 'b-1' },
        body: {
          from_resource_uuid: 'r-1',
          to_resource_uuid: 'r-2',
          amount: '600',
        },
      }),
    );
  });

  it('puts refusals on the fields they name, and a 403 in words', () => {
    expect(
      moveRefusal({
        status: 400,
        to_resource_uuid: ['An order is in progress on this award.'],
        amount: ['Only 1,200 GPUHr is unspent.'],
      }),
    ).toEqual({
      to: 'An order is in progress on this award.',
      amount: 'Only 1,200 GPUHr is unspent.',
    });
    expect(moveRefusal({ status: 403, detail: 'Forbidden' })).toEqual({
      [FORM_ERROR]: "You can't change both of these awards.",
    });
  });
});
