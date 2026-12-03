import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  customersAddUser,
  customersUsersList,
  projectsAddUser,
  projectsListUsersList,
  projectsOtherUsersList,
  rolesList,
  usersList,
  usersMeRetrieve,
} from 'waldur-js-client';

import { ENV } from '@/core/config';
import { renderWithProviders } from '@/test/harness';
import { openAndSelectOption, typeAndSelectOption } from '@/test/select';
import { mockListResponse } from '@/test/utils';
import { useCustomer, useProject, useUser } from '@/workspace/hooks';

import { AddUserDialog } from './AddUserDialog';

const mockProps = {
  refetch: vi.fn(),
  level: 'project' as const,
  title: 'Add team member',
};

const mockCustomerProps = {
  refetch: vi.fn(),
  level: 'customer' as const,
  title: 'Add team member',
};

const renderComponent = (props: any = mockProps) => {
  return renderWithProviders(<AddUserDialog {...props} />);
};

const mockUserData = [
  {
    uuid: 'user1-uuid',
    full_name: 'John Doe',
    username: 'john',
    email: 'john@example.com',
  },
];

describe('AddUserDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Staff by default so getGrantableRoles is a pass-through here — these tests
    // exercise the dialog wiring, not the grantable-role permission filter (a
    // non-staff user with no grant permission would see an empty role list).
    vi.mocked(useUser).mockReturnValue({
      uuid: 'current-user',
      is_staff: true,
    } as any);
    vi.mocked(useCustomer).mockReturnValue({ uuid: 'customer-uuid' } as any);
    vi.mocked(useProject).mockReturnValue({ uuid: 'project-uuid' } as any);

    vi.mocked(customersUsersList).mockResolvedValue(
      mockListResponse(mockUserData),
    );
    vi.mocked(projectsOtherUsersList).mockResolvedValue(
      mockListResponse(mockUserData),
    );
    vi.mocked(usersList).mockResolvedValue(mockListResponse(mockUserData));
    vi.mocked(usersMeRetrieve).mockResolvedValue({
      data: { uuid: 'user-uuid', full_name: 'Test User' },
    } as any);
    // RoleGroup now fetches the organization's roles via available_for_customer
    // when a customer is in scope (see useCustomer mock above).
    vi.mocked(rolesList).mockResolvedValue(
      mockListResponse([
        {
          uuid: 'customer-role-uuid',
          name: 'customer_role',
          description: 'customer role',
          content_type: 'customer',
          is_active: true,
        },
        {
          uuid: 'project-role-uuid',
          name: 'project_role',
          description: 'project role',
          content_type: 'project',
          is_active: true,
        },
      ]),
    );
  });

  it('renders dialog with correct title and form fields', () => {
    renderComponent();

    expect(screen.getByText('Add team member')).toBeInTheDocument();
    expect(screen.getByText('User')).toBeInTheDocument();
    expect(screen.getByText('Add role')).toBeInTheDocument();
    expect(screen.getByText('Role')).toBeInTheDocument();
    expect(screen.getByText('Role expires on')).toBeInTheDocument();
    expect(
      screen.getByText(/Leave blank to keep this person on the project/),
    ).toBeInTheDocument();
  });

  it('shows staff-only checkbox when user is staff', () => {
    vi.mocked(useUser).mockReturnValue({
      uuid: 'staff-user',
      is_staff: true,
    } as any);
    renderComponent();

    expect(
      screen.getByLabelText('Show users outside organization'),
    ).toBeInTheDocument();
  });

  it('renders role group with appropriate types for customer level', async () => {
    const user = userEvent.setup();
    vi.mocked(useUser).mockReturnValue({
      uuid: 'staff-user',
      is_staff: true,
    } as any);
    renderComponent(mockCustomerProps);

    await openAndSelectOption(user, 'Role', 'customer role');
    expect(screen.getByText('customer role')).toBeInTheDocument();

    const combobox = screen.getByRole('combobox', { name: 'Role' });
    await user.click(combobox);

    expect(await screen.findByText('project role')).toBeInTheDocument();
  });

  it('renders role group with single type for project level', async () => {
    const user = userEvent.setup();
    renderComponent({ ...mockProps, level: 'project' });

    const combobox = screen.getByRole('combobox', { name: 'Role' });
    await user.click(combobox);

    expect(await screen.findByText('project role')).toBeInTheDocument();
    expect(screen.queryByText('customer role')).not.toBeInTheDocument();
  });

  it('enables submit button when form is valid', async () => {
    const user = userEvent.setup();
    renderComponent();

    // Fill the form
    await typeAndSelectOption(user, 'User', 'John', /John Doe/);
    await openAndSelectOption(user, 'Role', 'project role');

    const submitButton = screen.getByRole('button', { name: 'Add role' });
    await waitFor(() => expect(submitButton).not.toBeDisabled());
  });

  it('calls correct API endpoint for project role', async () => {
    const user = userEvent.setup();
    const mockProjectsAddUser = vi
      .mocked(projectsAddUser)
      .mockResolvedValue({} as any);

    renderComponent();

    await typeAndSelectOption(user, 'User', 'John', /John Doe/);
    await openAndSelectOption(user, 'Role', 'project role');

    const submitButton = screen.getByRole('button', { name: 'Add role' });
    await waitFor(() => expect(submitButton).not.toBeDisabled());
    await user.click(submitButton);

    await waitFor(() => {
      expect(mockProjectsAddUser).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { uuid: 'project-uuid' },
          body: expect.objectContaining({
            user: 'user1-uuid',
            role: 'project_role',
          }),
        }),
      );
    });
  });

  it('calls correct API endpoint for customer role', async () => {
    const user = userEvent.setup();
    const mockCustomersAddUser = vi
      .mocked(customersAddUser)
      .mockResolvedValue({} as any);

    renderComponent(mockCustomerProps);

    await typeAndSelectOption(user, 'User', 'John', /John Doe/);
    await openAndSelectOption(user, 'Role', 'customer role');

    const submitButton = screen.getByRole('button', { name: 'Add role' });
    await waitFor(() => expect(submitButton).not.toBeDisabled());
    await user.click(submitButton);

    await waitFor(() => {
      expect(mockCustomersAddUser).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { uuid: 'customer-uuid' },
          body: expect.objectContaining({
            user: 'user1-uuid',
            role: 'customer_role',
          }),
        }),
      );
    });
  });

  it('starts with a just-created user picked, so only the role is left to choose', async () => {
    const user = userEvent.setup();
    const mockProjectsAddUser = vi
      .mocked(projectsAddUser)
      .mockResolvedValue({} as any);

    renderComponent({
      ...mockProps,
      initialUser: {
        uuid: 'new-user-uuid',
        full_name: 'Jane New',
        username: 'jane',
        email: 'jane@example.com',
      },
    });

    expect(screen.getByText('Jane New (jane@example.com)')).toBeInTheDocument();
    expect(
      screen.getByLabelText('Show users outside organization'),
    ).toBeChecked();

    await openAndSelectOption(user, 'Role', 'project role');
    const submitButton = screen.getByRole('button', { name: 'Add role' });
    await waitFor(() => expect(submitButton).not.toBeDisabled());
    await user.click(submitButton);

    await waitFor(() =>
      expect(mockProjectsAddUser).toHaveBeenCalledWith(
        expect.objectContaining({
          body: expect.objectContaining({
            user: 'new-user-uuid',
            role: 'project_role',
          }),
        }),
      ),
    );
  });

  describe('creating a user from the dropdown', () => {
    const openUsers = async () => {
      const user = userEvent.setup();
      await user.click(screen.getByRole('combobox', { name: 'User' }));
      await screen.findByText(/John Doe/);
    };

    beforeEach(() => {
      ENV.FEATURES = { user: { allow_user_creation: true } } as any;
    });
    afterEach(() => {
      ENV.FEATURES = undefined;
    });

    it('is offered to staff', async () => {
      renderComponent();
      await openUsers();
      expect(screen.getByText('Create user')).toBeInTheDocument();
    });

    it('is not offered to a project manager, whom the backend would refuse', async () => {
      vi.mocked(useUser).mockReturnValue({
        uuid: 'lead',
        is_staff: false,
      } as any);
      renderComponent();
      await openUsers();
      expect(screen.queryByText('Create user')).not.toBeInTheDocument();
    });

    it('is not offered where the site does not create accounts', async () => {
      ENV.FEATURES = { user: { allow_user_creation: false } } as any;
      renderComponent();
      await openUsers();
      expect(screen.queryByText('Create user')).not.toBeInTheDocument();
    });
  });

  it('uses default title when none provided', () => {
    renderComponent({ ...mockProps, title: undefined });

    expect(screen.getByText('Add user')).toBeInTheDocument();
  });

  describe('a site role counted as the project manager', () => {
    beforeEach(() => {
      ENV.plugins.WALDUR_CORE.ONLY_ONE_PROJECT_MANAGER = true;
      ENV.plugins.WALDUR_CORE.PROJECT_MANAGER_ROLES = ['PROJECT.LEAD'];
      vi.mocked(rolesList).mockResolvedValue(
        mockListResponse([
          {
            uuid: 'lead-uuid',
            name: 'PROJECT.LEAD',
            description: 'Project Lead',
            content_type: 'project',
            is_active: true,
          },
          {
            uuid: 'member-uuid',
            name: 'PROJECT.MEMBER',
            description: 'Project member',
            content_type: 'project',
            is_active: true,
          },
        ]),
      );
      // The project's Lead is someone else; the user picked holds no role.
      vi.mocked(projectsListUsersList).mockImplementation((({ query }) =>
        Promise.resolve(
          mockListResponse(
            query?.role
              ? [{ role_name: 'PROJECT.LEAD', user_uuid: 'lead-user' }]
              : [],
          ),
        )) as any);
    });
    afterEach(() => {
      ENV.plugins.WALDUR_CORE.ONLY_ONE_PROJECT_MANAGER = false;
      ENV.plugins.WALDUR_CORE.PROJECT_MANAGER_ROLES = undefined;
    });

    it('will not add a second Lead', async () => {
      const user = userEvent.setup();
      renderComponent();
      await typeAndSelectOption(user, 'User', 'John', /John Doe/);
      await openAndSelectOption(user, 'Role', 'Project Lead');

      await waitFor(() =>
        expect(screen.getByRole('button', { name: 'Add role' })).toBeDisabled(),
      );
      expect(projectsListUsersList).toHaveBeenCalledWith(
        expect.objectContaining({
          query: expect.objectContaining({
            role: ['PROJECT.MANAGER', 'PROJECT.LEAD'],
          }),
        }),
      );
    });

    it('still adds a member', async () => {
      const user = userEvent.setup();
      renderComponent();
      await typeAndSelectOption(user, 'User', 'John', /John Doe/);
      await openAndSelectOption(user, 'Role', 'Project member');

      await waitFor(() =>
        expect(
          screen.getByRole('button', { name: 'Add role' }),
        ).not.toBeDisabled(),
      );
    });
  });

  describe('existing role feedback', () => {
    const mockExistingRole = (roleUuid: string, roleName: string) =>
      vi.mocked(projectsListUsersList).mockResolvedValue(
        mockListResponse([
          {
            role_uuid: roleUuid,
            role_name: roleName,
            user_uuid: 'user1-uuid',
            user_email: 'john@example.com',
          },
        ]) as any,
      );

    const fillForm = async (user: ReturnType<typeof userEvent.setup>) => {
      await typeAndSelectOption(user, 'User', 'John', /John Doe/);
      await openAndSelectOption(user, 'Role', 'project role');
    };

    beforeEach(() => {
      ENV.plugins.WALDUR_CORE.INVITATION_DISABLE_MULTIPLE_ROLES = false;
    });

    it('blocks submission when the user already has the requested role', async () => {
      const user = userEvent.setup();
      mockExistingRole('project-role-uuid', 'project role');
      renderComponent();

      await fillForm(user);

      expect(
        await screen.findByText(
          'User already has this role in this scope. Update their existing role instead.',
        ),
      ).toBeInTheDocument();
      await waitFor(() =>
        expect(screen.getByRole('button', { name: 'Add role' })).toBeDisabled(),
      );
    });

    it('warns without blocking when the user has a different role', async () => {
      const user = userEvent.setup();
      mockExistingRole('other-role-uuid', 'Project administrator');
      renderComponent();

      await fillForm(user);

      expect(
        await screen.findByText(
          'User already has the "Project administrator" role in this scope.',
        ),
      ).toBeInTheDocument();
      await waitFor(() =>
        expect(
          screen.getByRole('button', { name: 'Add role' }),
        ).not.toBeDisabled(),
      );
    });

    it('blocks a different role when multiple roles per scope are disabled', async () => {
      ENV.plugins.WALDUR_CORE.INVITATION_DISABLE_MULTIPLE_ROLES = true;
      const user = userEvent.setup();
      mockExistingRole('other-role-uuid', 'Project administrator');
      renderComponent();

      await fillForm(user);

      expect(
        await screen.findByText(
          'User already has the "Project administrator" role in this scope. Only one role per scope is allowed.',
        ),
      ).toBeInTheDocument();
      await waitFor(() =>
        expect(screen.getByRole('button', { name: 'Add role' })).toBeDisabled(),
      );
    });
  });
});
