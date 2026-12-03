import { useCallback, useMemo } from 'react';
import { Project } from 'waldur-js-client';

import { isFeatureVisible } from '@/features/connect';
import { ProjectFeatures } from '@/FeaturesEnums';
import { useModal } from '@/modal/actions';
import { PermissionEnum } from '@/permissions/enums';
import { hasPermission } from '@/permissions/hasPermission';
import { isProjectMember } from '@/permissions/isProjectMember';
import { useUser } from '@/workspace/hooks';

import { ChangeEndDateRequestFlowDialog } from './ChangeEndDateRequestFlowDialog';

/**
 * Same visibility and dialog as {@link ChangeEndDateAction}: project member
 * without UPDATE_PROJECT can request an end date change, where the site
 * allows requests.
 */
export function useChangeEndDateRequest(project: Project, refetch: () => void) {
  const user = useUser();
  const { openDialog } = useModal();

  const hasUpdatePermission = useMemo(
    () =>
      hasPermission(user, {
        permission: PermissionEnum.UPDATE_PROJECT,
        projectId: project.uuid,
      }) ||
      hasPermission(user, {
        permission: PermissionEnum.UPDATE_PROJECT,
        customerId: project.customer_uuid,
      }),
    [user, project.uuid, project.customer_uuid],
  );

  const isMember = useMemo(
    () => isProjectMember(user, project.uuid),
    [user, project.uuid],
  );

  // A site may turn requests off: the backend then refuses new ones, so
  // they are not offered. Those who may edit the end date are unaffected.
  const showRequest =
    !hasUpdatePermission &&
    isMember &&
    isFeatureVisible(ProjectFeatures.allow_end_date_change_requests);

  const open = useCallback(() => {
    openDialog(ChangeEndDateRequestFlowDialog, {
      resolve: { project, refetch },
    });
  }, [project, refetch]);

  return { showRequest, open };
}
