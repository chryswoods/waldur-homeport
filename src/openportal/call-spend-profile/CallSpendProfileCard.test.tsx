import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  openportalCallSpendProfilesDestroy,
  openportalCallSpendProfilesRetrieve,
  openportalCallSpendProfilesUpdate,
} from 'waldur-js-client';

import { ENV } from '@/core/config';
import { useModal } from '@/modal/actions';
import { GeneralConfigurationTab } from '@/proposals/update/configuration/GeneralConfigurationTab';
import { renderWithProviders } from '@/test/harness';
import { useUser } from '@/workspace/hooks';

import {
  callSpendProfileSummary,
  CallSpendProfileCard,
} from './CallSpendProfileCard';
import { CallSpendProfileDialog } from './CallSpendProfileDialog';

vi.mock('@/modal/ModalDialog', () => ({
  ModalDialog: ({ title, children, footer }) => (
    <div>
      <h2>{title}</h2>
      {children}
      {footer}
    </div>
  ),
}));
vi.mock('@/proposals/update/configuration/GeneralConfigurationSection', () => ({
  GeneralConfigurationSection: () => <div>General configuration</div>,
}));
vi.mock('@/proposals/utils', () => ({
  canUpdateCall: (user) => Boolean(user?.is_staff),
}));

const CALL = 'call-1';
const DEFAULT = {
  call_uuid: CALL,
  count: 4,
  minimums: [10, 20, 30, 40],
  maximums: [10, 20, 30, 40],
};
const NONE = { call_uuid: CALL, count: null, minimums: [], maximums: [] };

const respond = (data) =>
  vi.mocked(openportalCallSpendProfilesRetrieve).mockResolvedValue({
    data,
  } as any);

describe("a call's default spend profile", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useModal().confirm).mockResolvedValue(undefined);
  });

  it('says None when the call has no default, with nothing to remove', async () => {
    respond(NONE);
    renderWithProviders(<CallSpendProfileCard callUuid={CALL} />);
    expect(
      await screen.findByTestId('call-spend-profile-summary'),
    ).toHaveTextContent('None');
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Remove' }),
    ).not.toBeInTheDocument();
  });

  it('summarises a default, and says what it does to awards', async () => {
    respond(DEFAULT);
    renderWithProviders(<CallSpendProfileCard callUuid={CALL} />);
    expect(
      await screen.findByTestId('call-spend-profile-summary'),
    ).toHaveTextContent(
      '4 periods; minimums 10/20/30/40%; maximums 10/20/30/40%',
    );
    expect(
      screen.getByText(/does not change awards already made/),
    ).toBeInTheDocument();
    expect(
      callSpendProfileSummary({
        ...DEFAULT,
        count: 1,
        minimums: [],
        maximums: [100],
      }),
    ).toBe('1 period; no minimums; maximums 100%');
  });

  it('opens the editor with the current default', async () => {
    respond(DEFAULT);
    renderWithProviders(<CallSpendProfileCard callUuid={CALL} />);
    await screen.findByText(/4 periods/);
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(useModal().openDialog).toHaveBeenCalledWith(
      CallSpendProfileDialog,
      expect.objectContaining({
        resolve: { callUuid: CALL, current: DEFAULT },
      }),
    );
  });

  it('removes the default once confirmed', async () => {
    respond(DEFAULT);
    vi.mocked(openportalCallSpendProfilesDestroy).mockResolvedValue({} as any);
    renderWithProviders(<CallSpendProfileCard callUuid={CALL} />);
    await screen.findByText(/4 periods/);
    await userEvent.click(screen.getByRole('button', { name: 'Remove' }));
    await waitFor(() =>
      expect(openportalCallSpendProfilesDestroy).toHaveBeenCalledWith({
        path: { uuid: CALL },
      }),
    );
    expect(useModal().confirm).toHaveBeenCalled();
  });

  it('is read-only while the call is', async () => {
    respond(DEFAULT);
    renderWithProviders(<CallSpendProfileCard callUuid={CALL} readOnly />);
    await screen.findByText(/4 periods/);
    expect(
      screen.queryByRole('button', { name: 'Edit' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Remove' }),
    ).not.toBeInTheDocument();
  });

  it('is shown only to those who may update the call, where OpenPortal is on', async () => {
    respond(DEFAULT);
    const openportal = ENV.plugins.WALDUR_OPENPORTAL;
    ENV.plugins.WALDUR_OPENPORTAL = { ...openportal, ENABLED: true } as any;
    try {
      const call = { uuid: CALL } as any;
      vi.mocked(useUser).mockReturnValue({ is_staff: false } as any);
      const { unmount } = renderWithProviders(
        <GeneralConfigurationTab call={call} refetch={vi.fn()} />,
      );
      expect(screen.getByText('General configuration')).toBeInTheDocument();
      expect(
        screen.queryByText('Default spend profile'),
      ).not.toBeInTheDocument();
      expect(openportalCallSpendProfilesRetrieve).not.toHaveBeenCalled();
      unmount();

      vi.mocked(useUser).mockReturnValue({ is_staff: true } as any);
      renderWithProviders(
        <GeneralConfigurationTab call={call} refetch={vi.fn()} />,
      );
      expect(await screen.findByText(/4 periods/)).toBeInTheDocument();
    } finally {
      ENV.plugins.WALDUR_OPENPORTAL = openportal;
    }
  });
});

describe('editing the default', () => {
  beforeEach(() => vi.clearAllMocks());

  const open = (current = null) =>
    renderWithProviders(
      <CallSpendProfileDialog resolve={{ callUuid: CALL, current }} />,
    );

  it('sets a default from a shape', async () => {
    vi.mocked(openportalCallSpendProfilesUpdate).mockResolvedValue({
      data: DEFAULT,
    } as any);
    open();
    await userEvent.type(screen.getByLabelText('Number of periods'), '4');
    await userEvent.click(screen.getByRole('button', { name: 'Rising' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(openportalCallSpendProfilesUpdate).toHaveBeenCalledWith({
        path: { uuid: CALL },
        body: {
          count: 4,
          minimums: [10, 20, 30, 40],
          maximums: [10, 20, 30, 40],
        },
      }),
    );
  });

  it('says why a pattern is wrong before it is sent', async () => {
    open();
    await userEvent.type(screen.getByLabelText('Number of periods'), '2');
    await userEvent.type(screen.getByLabelText('Maximums (%)'), '60, 60');
    expect(
      await screen.findByTestId('call-spend-profile-error'),
    ).toHaveTextContent('The percentages add up to more than 100.');
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it("shows the server's reason when it refuses a pattern", async () => {
    vi.mocked(openportalCallSpendProfilesUpdate).mockRejectedValue({
      status: 400,
      non_field_errors: ['Calls under this scheme may not set maximums.'],
    });
    open(DEFAULT);
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByTestId('call-spend-profile-error'),
    ).toHaveTextContent('Calls under this scheme may not set maximums.');
  });
});
