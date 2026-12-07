import { screen } from '@testing-library/react';
import { useSelector } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  openportalAllocationBlocksProjectDatesRetrieve,
  type ProjectAllocationDates,
} from 'waldur-js-client';

import { ENV } from '@/core/config';
import { formatDate } from '@/core/dateUtils';
import { fieldRefusal } from '@/form/EditFieldDialog';
import { renderWithProviders } from '@/test/harness';

import {
  blockNotes,
  dateLimits,
  endDateError,
  laterDate,
  NO_LIMITS,
  ProjectAllocationBlocks,
  startDateError,
} from './projectDates';

vi.mock('react-redux', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useSelector: vi.fn(),
}));

const BLOCK = {
  uuid: 'b-1',
  name: '2026-27',
  offering_uuid: 'o-1',
  offering_name: 'Isambard 3',
  start_date: '2026-10-01',
  end_date: '2027-10-01',
  resource_uuid: 'r-1',
  joined: '2026-10-15',
  live: true,
};

const DATES: ProjectAllocationDates = {
  project_uuid: 'p-1',
  in_allocation_block: true,
  earliest_start_date: '2026-10-01',
  latest_start_date: '2026-10-15',
  latest_end_date: '2027-10-01',
  end_date_required: true,
  blocks: [BLOCK, { ...BLOCK, uuid: 'b-0', name: 'Old', live: false }],
};

describe("a project's dates in an allocation block", () => {
  it('reads the limits, and none outside a block', () => {
    expect(dateLimits(DATES)).toEqual({
      minStart: '2026-10-01',
      maxStart: '2026-10-15',
      maxEnd: '2027-10-01',
      endRequired: true,
    });
    expect(dateLimits({ ...DATES, in_allocation_block: false })).toEqual(
      NO_LIMITS,
    );
    expect(dateLimits(null)).toEqual(NO_LIMITS);
  });

  it('allows an end date up to the block end, which is exclusive like it', () => {
    const limits = dateLimits(DATES);
    expect(endDateError('2027-10-01', limits)).toBeUndefined();
    expect(endDateError('2027-10-02', limits)).toBe(
      `The end date can be no later than ${formatDate('2027-10-01')}, when its allocation block ends.`,
    );
    expect(endDateError('', limits)).toBe(
      'This project needs an end date while it is in an allocation block.',
    );
    expect(endDateError('', NO_LIMITS)).toBeUndefined();
  });

  it('keeps the start date within its bounds', () => {
    const limits = dateLimits(DATES);
    expect(startDateError('2026-10-10', limits)).toBeUndefined();
    expect(startDateError('2026-10-16', limits)).toBe(
      `The start date must be between ${formatDate('2026-10-01')} and ${formatDate('2026-10-15')} to keep its awards in their allocation blocks.`,
    );
    expect(laterDate('2026-12-07', '2026-10-01')).toBe('2026-12-07');
    expect(laterDate('2026-12-07', null)).toBe('2026-12-07');
  });

  it('explains each block the project holds a site in', () => {
    expect(blockNotes(DATES)).toEqual([
      `This award is in allocation block '2026-27' on Isambard 3 (${formatDate('2026-10-01')} – ${formatDate('2027-09-30')}). Its dates must stay within it while it holds that site.`,
    ]);
  });

  it("shows an edit field's own refusal beside it", () => {
    expect(
      fieldRefusal(
        { status: 400, start_date: ['Would move an award out of its block.'] },
        'start_date',
      ),
    ).toEqual({ value: 'Would move an award out of its block.' });
    expect(fieldRefusal({ status: 400, name: ['x'] }, 'start_date')).toBe(
      undefined,
    );
  });
});

describe('the project page', () => {
  const openportal = ENV.plugins.WALDUR_OPENPORTAL;
  beforeEach(() => {
    ENV.plugins.WALDUR_OPENPORTAL = { ...openportal, ENABLED: true } as any;
    vi.mocked(openportalAllocationBlocksProjectDatesRetrieve).mockResolvedValue(
      { data: DATES } as any,
    );
  });

  it('names each block it is in, linked for those who may see them', async () => {
    vi.mocked(useSelector).mockReturnValue(true);
    renderWithProviders(
      <ProjectAllocationBlocks projectUuid="p-1" customerUuid="c-1" />,
    );
    const lines = await screen.findByTestId('project-allocation-blocks');
    expect(lines).toHaveTextContent(
      "In allocation block '2026-27' on Isambard 3",
    );
    expect(lines).not.toHaveTextContent('Old');
    expect(screen.getByRole('link', { name: "'2026-27'" })).toBeInTheDocument();
  });

  it('names them without a link for others', async () => {
    vi.mocked(useSelector).mockReturnValue(false);
    renderWithProviders(
      <ProjectAllocationBlocks projectUuid="p-1" customerUuid="c-1" />,
    );
    await screen.findByTestId('project-allocation-blocks');
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
