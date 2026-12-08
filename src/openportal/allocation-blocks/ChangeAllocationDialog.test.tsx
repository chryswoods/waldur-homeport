import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type AllocationBlockAward,
  marketplaceResourcesUpdateOptions,
} from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import {
  allocationError,
  ChangeAllocationDialog,
} from './ChangeAllocationDialog';

vi.mock('@/modal/ModalDialog', () => ({
  ModalDialog: ({ title, children, footer }) => (
    <div>
      <h2>{title}</h2>
      {children}
      {footer}
    </div>
  ),
}));

const AWARD: AllocationBlockAward = {
  resource_uuid: 'r-1',
  resource_name: 'Isambard-AI',
  project_uuid: 'p-1',
  project_name: 'Test Project',
  start_date: null,
  end_date: '2027-03-04',
  joined: '2026-12-07',
  state: 'OK',
  allocation: 2000,
  spent: 500,
};
const PROPS = {
  award: AWARD,
  units: 'GPUHr',
  unallocated: 3000,
  blockName: 'Winter 2026 Allocations',
};

beforeEach(() => vi.clearAllMocks());

describe('changing an award allocation in its block', () => {
  it('allows from what it has used to its allocation and all the block has left', () => {
    expect(allocationError(500, PROPS)).toBeUndefined();
    expect(allocationError(5000, PROPS)).toBeUndefined();
    expect(allocationError(499, PROPS)).toBe(
      'The award has already used 500 GPUHr, so its allocation cannot be less.',
    );
    expect(allocationError(5001, PROPS)).toBe(
      'Only 3,000 GPUHr is left to allocate in the block, so the most this award can have is 5,000 GPUHr.',
    );
    expect(allocationError(1200.5, PROPS)).toBe('Enter a whole number.');
  });

  it('shows the figures, and saves the new allocation as the award option', async () => {
    vi.mocked(marketplaceResourcesUpdateOptions).mockResolvedValue({} as any);
    const user = userEvent.setup();
    renderWithProviders(<ChangeAllocationDialog resolve={PROPS} />);
    expect(screen.getByTestId('allocation-figures')).toHaveTextContent(
      'Allocation now2,000 GPUHrUsed500 GPUHrLeft in the block3,000 GPUHr',
    );
    const input = screen.getByLabelText(/New allocation/);
    await user.clear(input);
    await user.type(input, '4000');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(marketplaceResourcesUpdateOptions).toHaveBeenCalledWith({
        path: { uuid: 'r-1' },
        body: { options: { allocation: 4000 } },
      }),
    );
  });

  it("shows the backend's refusal beside the field", async () => {
    vi.mocked(marketplaceResourcesUpdateOptions).mockRejectedValue({
      status: 400,
      allocation: ['Only 2,500 GPUHr is left to allocate, not 3,000 GPUHr.'],
    });
    const user = userEvent.setup();
    renderWithProviders(<ChangeAllocationDialog resolve={PROPS} />);
    const input = screen.getByLabelText(/New allocation/);
    await user.clear(input);
    await user.type(input, '3000');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByText(
        'Only 2,500 GPUHr is left to allocate, not 3,000 GPUHr.',
      ),
    ).toBeInTheDocument();
  });
});
