import { screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  openportalAllocationBlocksList,
  openportalAllocationBlocksProjectDatesRetrieve,
  openportalAllocationBlocksSummaryRetrieve,
} from 'waldur-js-client';

import { ENV } from '@/core/config';
import { formatDate } from '@/core/dateUtils';
import { renderHookWithProviders, renderWithProviders } from '@/test/harness';
import { useUser } from '@/workspace/hooks';

import {
  newAwardJoinDate,
  OrderBlockNotice,
  useRaiseBlocked,
} from './blockControl';

const BLOCK = { uuid: 'b-1', offering: 'site-1' };
const FULL_BLOCK = {
  ...BLOCK,
  name: 'Winter',
  offering_name: 'Isambard-AI',
  start_date: '2099-01-01',
  end_date: '2099-12-31',
};
const CUSTOMER = { uuid: 'c-1', name: 'HEC-X' };
const PROJECT = { start_date: '2099-03-01' };

/** The organisation's blocks, and those covering the date asked. */
const blocks = (all: object[], covering: object[]) =>
  vi.mocked(openportalAllocationBlocksList).mockImplementation(
    (options: any) =>
      Promise.resolve({
        data: options.query.covers ? covering : all,
      }) as any,
  );

const openportal = ENV.plugins.WALDUR_OPENPORTAL;
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useUser).mockReturnValue({ is_staff: false } as any);
  ENV.plugins.WALDUR_OPENPORTAL = { ...openportal, ENABLED: true } as any;
});

describe('ordering a site under block control', () => {
  it('joins on the later of the project start and today', () => {
    expect(newAwardJoinDate('2027-03-01', '2026-12-07')).toBe('2027-03-01');
    expect(newAwardJoinDate('2026-01-01', '2026-12-07')).toBe('2026-12-07');
    expect(newAwardJoinDate(null, '2026-12-07')).toBe('2026-12-07');
  });

  it('says when no block on the site covers the join date', async () => {
    blocks([BLOCK], []);
    renderWithProviders(
      <OrderBlockNotice
        customer={CUSTOMER}
        project={PROJECT}
        offering={{ uuid: 'site-2', name: 'Isambard 3' }}
      />,
    );
    expect(await screen.findByTestId('order-block-notice')).toHaveTextContent(
      `HEC-X has no allocation block on Isambard 3 covering ${formatDate('2099-03-01')}`,
    );
    expect(openportalAllocationBlocksList).toHaveBeenCalledWith({
      query: { customer_uuid: 'c-1', covers: '2099-03-01', page_size: 100 },
    });
  });

  it('says what is left in the block a covered site would join', async () => {
    blocks([BLOCK], [FULL_BLOCK]);
    vi.mocked(openportalAllocationBlocksSummaryRetrieve).mockResolvedValue({
      data: { units: 'GPUHr', unallocated: 3000 },
    } as any);
    renderWithProviders(
      <OrderBlockNotice
        customer={CUSTOMER}
        project={PROJECT}
        offering={{ uuid: 'site-1' }}
      />,
    );
    const hint = await screen.findByTestId('order-block-hint');
    expect(hint).toHaveTextContent('3,000 GPUHr left to allocate');
    expect(hint).toHaveTextContent(
      `In allocation block 'Winter' on Isambard-AI (${formatDate('2099-01-01')} – ${formatDate('2099-12-30')})`,
    );
    expect(screen.queryByTestId('order-block-notice')).not.toBeInTheDocument();
  });

  it('warns nobody where blocks do not apply', async () => {
    blocks([], []);
    const free = renderWithProviders(
      <OrderBlockNotice
        customer={{ uuid: 'c-2' }}
        project={PROJECT}
        offering={{ uuid: 'site-2' }}
      />,
    );
    await waitFor(() =>
      expect(openportalAllocationBlocksList).toHaveBeenCalledTimes(2),
    );
    expect(free.container).toBeEmptyDOMElement();
    free.unmount();

    // Staff are exempt: no warning, though a site without a block has none
    // to hint at either.
    vi.clearAllMocks();
    vi.mocked(useUser).mockReturnValue({ is_staff: true } as any);
    blocks([BLOCK], []);
    const staff = renderWithProviders(
      <OrderBlockNotice
        customer={CUSTOMER}
        project={PROJECT}
        offering={{ uuid: 'site-2' }}
      />,
    );
    await waitFor(() =>
      expect(openportalAllocationBlocksList).toHaveBeenCalledTimes(1),
    );
    expect(staff.container).toBeEmptyDOMElement();
  });
});

describe('raising an award under block control', () => {
  const award = { uuid: 'r-1', customer_uuid: 'c-1', project_uuid: 'p-1' };
  const dates = (resourceUuids: string[]) =>
    vi
      .mocked(openportalAllocationBlocksProjectDatesRetrieve)
      .mockResolvedValue({
        data: {
          blocks: resourceUuids.map((resource_uuid) => ({
            resource_uuid,
            live: true,
          })),
        },
      } as any);

  it('is blocked for an award no block holds', async () => {
    blocks([BLOCK], []);
    dates([]);
    const { result } = renderHookWithProviders(() => useRaiseBlocked(award));
    await waitFor(() => expect(result.current).toBe(true));
  });

  it('is allowed for an award in a block', async () => {
    blocks([BLOCK], []);
    dates(['r-1']);
    const { result } = renderHookWithProviders(() => useRaiseBlocked(award));
    await waitFor(() =>
      expect(openportalAllocationBlocksProjectDatesRetrieve).toHaveBeenCalled(),
    );
    expect(result.current).toBe(false);
  });
});
