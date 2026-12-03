import { queryOptions } from '@tanstack/react-query';
import { openportalCallSpendProfilesRetrieve } from 'waldur-js-client';

export const callSpendProfileQueryKey = (callUuid: string) => [
  'CallSpendProfile',
  callUuid,
];

/** The call's default spend profile; `count` null when it has none. */
export const callSpendProfileQuery = (callUuid: string) =>
  queryOptions({
    queryKey: callSpendProfileQueryKey(callUuid),
    queryFn: () =>
      openportalCallSpendProfilesRetrieve({ path: { uuid: callUuid } }).then(
        (response) => response.data,
      ),
  });
