import { FC } from 'react';

import { ENV } from '@/core/config';
import { CallSpendProfileCard } from '@/openportal/call-spend-profile/CallSpendProfileCard';
import { Call } from '@/proposals/types';
import { canUpdateCall } from '@/proposals/utils';
import { useUser } from '@/workspace/hooks';

import { GeneralConfigurationSection } from './GeneralConfigurationSection';

/**
 * The call's general configuration and, where OpenPortal awards are made,
 * the default spend profile for its awards. That is only readable by those
 * who may update the call, so it is hidden from others, and read-only while
 * the call is.
 */
export const GeneralConfigurationTab: FC<{
  call: Call;
  refetch: () => void;
  isReadOnly?: boolean;
}> = (props) => {
  const user = useUser();
  return (
    <>
      <GeneralConfigurationSection {...props} />
      {ENV.plugins.WALDUR_OPENPORTAL?.ENABLED &&
        canUpdateCall(user, props.call) && (
          <CallSpendProfileCard
            callUuid={props.call.uuid}
            readOnly={props.isReadOnly}
          />
        )}
    </>
  );
};
