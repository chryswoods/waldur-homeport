import { ENV } from '@/core/config';
import { lazyComponent } from '@/core/lazyComponent';
import { StateDeclaration } from '@/core/types';
import { isFeatureVisible } from '@/features/connect';
import { CustomerFeatures } from '@/FeaturesEnums';
import { translate } from '@/i18n';
import {
  isStaffOrSupport,
  isOwnerOrStaff,
  isOwnerOrStaffOrReader,
  isProjectMember,
} from '@/workspace/selectors';

const isOrganisationMemberOrStaffOrSupport = (state) =>
  isOwnerOrStaff(state) || isStaffOrSupport(state);

// The organisation's usage report and allocation are read-only, so its
// readers (viewers) see them too, as they see each project's usage.
export const canViewOrganisationUsage = (state) =>
  isStaffOrSupport(state) || isOwnerOrStaffOrReader(state);

// A project's usage is for its own team as well: the backend returns it for
// any project the user can see, its members as well as the organisation's
// owners and readers.
export const canViewProjectUsage = (state) =>
  isStaffOrSupport(state) ||
  isOwnerOrStaffOrReader(state) ||
  isProjectMember(state);

// The remote project pages are read-only views of organisation data, so
// organisation readers belong here too, alongside owners, staff and support.
// Roles alone are not enough: the organisation feature decides whether remote
// projects exist for this deployment at all, and without it the tabs appeared
// for anyone with the role even where the feature was switched off.
const canViewRemoteProjects = (state) =>
  isFeatureVisible(CustomerFeatures.show_openportal_remote_projects) &&
  (isOrganisationMemberOrStaffOrSupport(state) ||
    isOwnerOrStaffOrReader(state));

export const states: StateDeclaration[] = [
  {
    name: 'project.openportal-reports',
    url: 'openportal-reports/',
    component: lazyComponent(() =>
      import('./reports/OpenPortalReportsTab').then((m) => ({
        default: m.OpenPortalReportsTab,
      })),
    ),
    data: {
      breadcrumb: () => translate('Usage report'),
      priority: 105,
      permissions: [
        canViewProjectUsage,
        () => ENV.plugins.WALDUR_OPENPORTAL?.ENABLED,
      ],
    },
  },
  {
    name: 'organization-openportal-reports',
    url: 'openportal-reports/',
    parent: 'organization',
    component: lazyComponent(() =>
      import('./reports/OrganisationReportsTab').then((m) => ({
        default: m.OrganisationReportsTab,
      })),
    ),
    data: {
      breadcrumb: () => translate('Usage report'),
      priority: 105,
      permissions: [
        canViewOrganisationUsage,
        () => ENV.plugins.WALDUR_OPENPORTAL?.ENABLED,
      ],
    },
  },
  {
    name: 'support-openportal-usage',
    url: 'openportal-usage/',
    parent: 'support',
    component: lazyComponent(() =>
      import('./reports/SystemUsageTab').then((m) => ({
        default: m.SystemUsageTab,
      })),
    ),
    data: {
      breadcrumb: () => translate('Usage report'),
      priority: 101,
      permissions: [
        isStaffOrSupport,
        () => ENV.plugins.WALDUR_OPENPORTAL?.ENABLED,
      ],
    },
  },
  {
    name: 'organization-openportal-allocation',
    url: 'openportal-allocation/',
    parent: 'organization',
    component: lazyComponent(() =>
      import('./reports/OrganisationAllocationTab').then((m) => ({
        default: m.OrganisationAllocationTab,
      })),
    ),
    data: {
      breadcrumb: () => translate('Allocation summary'),
      priority: 106,
      permissions: [
        canViewOrganisationUsage,
        () => ENV.plugins.WALDUR_OPENPORTAL?.ENABLED,
      ],
    },
  },

  {
    name: 'support.access-for-email',
    url: 'access-for-email/',
    component: lazyComponent(() =>
      import('./AccessForEmail').then((module) => ({
        default: module.AccessForEmail,
      })),
    ),
    data: {
      breadcrumb: () => translate('Check user access'),
      priority: 102,
      permissions: [() => ENV.plugins.WALDUR_OPENPORTAL?.ENABLED],
    },
  },
  {
    name: 'organization-remote-projects',
    url: 'remote-projects/',
    parent: 'organization',
    component: lazyComponent(() =>
      import('./remote-projects/RemoteProjectsList').then((module) => ({
        default: module.RemoteProjectsList,
      })),
    ),
    data: {
      breadcrumb: () => translate('Remote Projects'),
      priority: 107,
      permissions: [
        canViewRemoteProjects,
        () => ENV.plugins.WALDUR_OPENPORTAL?.ENABLED,
      ],
    },
  },
  {
    name: 'organization-allocation-blocks',
    url: 'allocation-blocks/',
    parent: 'organization',
    component: lazyComponent(() =>
      import('./allocation-blocks/AllocationBlocksTab').then((module) => ({
        default: module.AllocationBlocksTab,
      })),
    ),
    data: {
      breadcrumb: () => translate('Allocation blocks'),
      priority: 108,
      // Whoever the backend lets list the organisation's blocks; only staff
      // may change them, which the page decides.
      permissions: [
        canViewOrganisationUsage,
        () => ENV.plugins.WALDUR_OPENPORTAL?.ENABLED,
      ],
    },
  },
  {
    name: 'organization-allocation-block',
    url: 'allocation-blocks/:blockUuid/',
    parent: 'organization',
    component: lazyComponent(() =>
      import('./allocation-blocks/AllocationBlockPage').then((module) => ({
        default: module.AllocationBlockPage,
      })),
    ),
    data: {
      breadcrumb: () => translate('Allocation block'),
      // Reached from a card or a project, with a uuid the tab bar lacks.
      skipBreadcrumb: true,
      priority: 108,
      // Whoever the backend lets list the organisation's blocks.
      permissions: [
        canViewOrganisationUsage,
        () => ENV.plugins.WALDUR_OPENPORTAL?.ENABLED,
      ],
    },
  },
  {
    name: 'organization-remote-project-detail',
    url: 'remote-projects/:remoteProjectUuid/',
    parent: 'organization',
    component: lazyComponent(() =>
      import('./remote-projects/RemoteProjectDetail').then((module) => ({
        default: module.RemoteProjectDetail,
      })),
    ),
    data: {
      breadcrumb: () => translate('Remote project'),
      // Same as the managed project detail route: reached from a row, and
      // needs a uuid the tab bar cannot supply. Its sibling audit route
      // already does this.
      skipBreadcrumb: true,
      priority: 107,
      permissions: [
        canViewRemoteProjects,
        () => ENV.plugins.WALDUR_OPENPORTAL?.ENABLED,
      ],
    },
  },
  {
    name: 'organization-remote-project-audit',
    url: 'remote-projects/:remoteProjectUuid/audit/',
    parent: 'organization',
    component: lazyComponent(() =>
      import('./remote-projects/RemoteProjectAuditLog').then((module) => ({
        default: module.RemoteProjectAuditLog,
      })),
    ),
    data: {
      breadcrumb: () => translate('Audit Log'),
      skipBreadcrumb: true,
      priority: 107,
      permissions: [
        canViewRemoteProjects,
        () => ENV.plugins.WALDUR_OPENPORTAL?.ENABLED,
      ],
    },
  },
  {
    name: 'organization-remote-projects-audit',
    url: 'remote-projects-audit/',
    parent: 'organization',
    component: lazyComponent(() =>
      import('./remote-projects/AllRemoteProjectsAuditLog').then((module) => ({
        default: module.AllRemoteProjectsAuditLog,
      })),
    ),
    data: {
      breadcrumb: () => translate('Remote Projects Audit Log'),
      priority: 107,
      permissions: [
        canViewRemoteProjects,
        () => ENV.plugins.WALDUR_OPENPORTAL?.ENABLED,
      ],
    },
  },
];
