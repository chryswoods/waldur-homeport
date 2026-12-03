import { DateTime } from 'luxon';
import { FunctionComponent, ReactNode } from 'react';

import { DateGroup } from '@/form';
import { translate } from '@/i18n';

/**
 * What a project role's expiry does. Waldur never fills the date in: it is
 * only what the person adding the member picks. It is sent as a bare date,
 * which mastermind stores as midnight UTC at the start of that day, and its
 * daily sweep (check_expired_permissions, every 24 hours) removes the member
 * on its first run after that: at some point on that day, not after it.
 */
export const projectRoleExpiryHelp = () =>
  translate(
    'Optional. Leave blank to keep this person on the project until it ends. If you set a date, they will be removed from the project on that date, even if the project is still running.',
  );

export const ExpirationTimeGroup: FunctionComponent<{
  disabled?: boolean;
  description?: ReactNode;
}> = ({ disabled, description }) => {
  return (
    <DateGroup
      name="expiration_time"
      disabled={disabled}
      minDate={DateTime.now().plus({ days: 1 }).toISO()}
      placeholder="YYYY-MM-DD"
      label={translate('Role expires on')}
      description={description}
      spaceless
    />
  );
};
