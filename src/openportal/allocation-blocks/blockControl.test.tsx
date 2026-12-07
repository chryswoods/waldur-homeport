import { screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  openportalAllocationBlocksList,
  openportalAllocationBlocksProjectDatesRetrieve,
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

  it('says nothing on a covered site, without blocks, or to staff', async () => {
    blocks([BLOCK], [BLOCK]);
    const covered = renderWithProviders(
      <OrderBlockNotice
        customer={CUSTOMER}
        project={PROJECT}
        offering={{ uuid: 'site-1' }}
      />,
    );
    await waitFor(() =>
      expect(openportalAllocationBlocksList).toHaveBeenCalledTimes(2),
    );
    expect(covered.container).toBeEmptyDOMElement();
    covered.unmount();

    blocks([], []);
    const free = renderWithProviders(
      <OrderBlockNotice
        customer={{ uuid: 'c-2' }}
        project={PROJECT}
        offering={{ uuid: 'site-2' }}
      />,
    );
    await waitFor(() =>
      expect(openportalAllocationBlocksList).toHaveBeenCalledTimes(3),
    );
    expect(free.container).toBeEmptyDOMElement();
    free.unmount();

    vi.clearAllMocks();
    vi.mocked(useUser).mockReturnValue({ is_staff: true } as any);
    const staff = renderWithProviders(
      <OrderBlockNotice
        customer={CUSTOMER}
        project={PROJECT}
        offering={{ uuid: 'site-2' }}
      />,
    );
    expect(staff.container).toBeEmptyDOMElement();
    expect(openportalAllocationBlocksList).not.toHaveBeenCalled();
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
