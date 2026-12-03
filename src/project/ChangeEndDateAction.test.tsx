import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Project } from 'waldur-js-client';

import { isFeatureVisible } from '@/features/connect';
import { ProjectFeatures } from '@/FeaturesEnums';
import { hasPermission } from '@/permissions/hasPermission';
import { isProjectMember } from '@/permissions/isProjectMember';

import { ChangeEndDateAction } from './ChangeEndDateAction';
import { ChangeEndDateCardButton } from './ChangeEndDateCardButton';

vi.mock('@/features/connect', () => ({ isFeatureVisible: vi.fn() }));
vi.mock('@/permissions/hasPermission', () => ({ hasPermission: vi.fn() }));
vi.mock('@/permissions/isProjectMember', () => ({
  isProjectMember: vi.fn(),
}));
vi.mock('@/resource/actions/ActionItem', () => ({
  ActionItem: ({ title }) => <button type="button">{title}</button>,
}));
vi.mock('./ChangeEndDateRequestFlowDialog', () => ({
  ChangeEndDateRequestFlowDialog: () => null,
}));

const PROJECT = { uuid: 'p-1', customer_uuid: 'c-1' } as Project;

/** A project member who cannot edit the end date: the request flow. */
const requester = (requestsAllowed: boolean) => {
  vi.mocked(hasPermission).mockReturnValue(false);
  vi.mocked(isProjectMember).mockReturnValue(true);
  vi.mocked(isFeatureVisible).mockImplementation(
    (feature) =>
      feature !== ProjectFeatures.allow_end_date_change_requests ||
      requestsAllowed,
  );
};

describe('requesting a change of end date', () => {
  beforeEach(() => vi.clearAllMocks());

  it('is offered to a member who cannot edit it, where requests are allowed', () => {
    requester(true);
    render(<ChangeEndDateAction project={PROJECT} refetch={vi.fn()} />);
    expect(
      screen.getByRole('button', { name: 'Change end date' }),
    ).toBeInTheDocument();
    render(<ChangeEndDateCardButton project={PROJECT} refetch={vi.fn()} />);
    expect(screen.getAllByRole('button')).toHaveLength(2);
  });

  it('is not offered where the site has turned requests off', () => {
    requester(false);
    const { container } = render(
      <ChangeEndDateAction project={PROJECT} refetch={vi.fn()} />,
    );
    expect(container).toBeEmptyDOMElement();
    const { container: card } = render(
      <ChangeEndDateCardButton project={PROJECT} refetch={vi.fn()} />,
    );
    expect(card).toBeEmptyDOMElement();
  });

  it('is never a request for someone who may edit the end date', () => {
    requester(true);
    vi.mocked(hasPermission).mockReturnValue(true);
    const { container } = render(
      <ChangeEndDateAction project={PROJECT} refetch={vi.fn()} />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
