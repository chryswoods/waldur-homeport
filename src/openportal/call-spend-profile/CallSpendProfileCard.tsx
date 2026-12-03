import { PencilSimpleIcon, TrashIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { FC } from 'react';
import {
  CallSpendProfileDefault,
  openportalCallSpendProfilesDestroy,
} from 'waldur-js-client';

import { BaseButton } from 'waldur-ui';

import { LoadingSpinner } from '@/core/LoadingSpinner';
import { Panel } from '@/core/Panel';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { useManagedMutation } from '@/modal/useManagedMutation';

import { callSpendProfileQuery, callSpendProfileQueryKey } from './api';
import { CallSpendProfileDialog } from './CallSpendProfileDialog';

const percentages = (list: number[] | undefined) =>
  list?.length ? `${list.join('/')}%` : null;

/** "4 periods; minimums 10/20/30/40%; maximums 10/20/30/40%", or "None". */
export const callSpendProfileSummary = (
  profile: CallSpendProfileDefault | null | undefined,
): string => {
  if (!profile?.count) return translate('None');
  const minimums = percentages(profile.minimums);
  const maximums = percentages(profile.maximums);
  return [
    profile.count === 1
      ? translate('1 period')
      : translate('{count} periods', { count: profile.count }),
    minimums
      ? translate('minimums {list}', { list: minimums })
      : translate('no minimums'),
    maximums
      ? translate('maximums {list}', { list: maximums })
      : translate('no maximums'),
  ].join('; ');
};

/**
 * The spend profile each award from this call starts with, as percentages.
 * Shown to those who may update the call: Edit and Remove unless the call is
 * read-only.
 */
export const CallSpendProfileCard: FC<{
  callUuid: string;
  readOnly?: boolean;
}> = ({ callUuid, readOnly }) => {
  const { openDialog } = useModal();
  const { data, isLoading } = useQuery(callSpendProfileQuery(callUuid));
  const { mutate: remove, isPending: removing } = useManagedMutation({
    mutationFn: () =>
      openportalCallSpendProfilesDestroy({ path: { uuid: callUuid } }),
    successMessage: translate('The default spend profile has been removed.'),
    errorMessage: translate('Unable to remove the default spend profile.'),
    invalidateQueries: [{ queryKey: callSpendProfileQueryKey(callUuid) }],
    closeModal: false,
    confirmation: {
      title: translate('Remove the default spend profile'),
      body: translate(
        'New awards from this call will start without a spend profile. Awards already made keep theirs.',
      ),
      options: { type: 'danger', positiveButton: translate('Remove') },
    },
  });
  const hasDefault = Boolean(data?.count);
  return (
    <Panel
      title={translate('Default spend profile')}
      subtitle={translate(
        "Worked out into each new award's own spend profile when the award is created: its dates are divided into equal periods, each with its percentage of the awarded amount. It does not change awards already made, and allocators can adjust an award's profile afterwards.",
      )}
      cardBordered
      className="mb-5"
      actions={
        readOnly ? null : (
          <div className="d-flex gap-2">
            <BaseButton
              variant="tertiary"
              size="sm"
              iconNode={<PencilSimpleIcon weight="bold" />}
              label={translate('Edit')}
              disabled={isLoading}
              disabledReason={translate('Loading the default spend profile.')}
              onClick={() =>
                openDialog(CallSpendProfileDialog, {
                  resolve: { callUuid, current: data ?? null },
                  size: 'lg',
                })
              }
            />
            {hasDefault && (
              <BaseButton
                variant="danger"
                size="sm"
                iconNode={<TrashIcon weight="bold" />}
                label={translate('Remove')}
                disabled={removing}
                disabledReason={translate(
                  'Removing the default spend profile.',
                )}
                onClick={() => remove(undefined)}
              />
            )}
          </div>
        )
      }
    >
      {isLoading ? (
        <LoadingSpinner />
      ) : (
        <div data-testid="call-spend-profile-summary">
          {callSpendProfileSummary(data)}
        </div>
      )}
    </Panel>
  );
};
