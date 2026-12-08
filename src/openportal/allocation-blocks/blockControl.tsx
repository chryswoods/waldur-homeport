import { useQuery } from '@tanstack/react-query';
import { FC } from 'react';
import { openportalAllocationBlocksList } from 'waldur-js-client';

import { AlertItem } from 'waldur-ui';

import { ENV } from '@/core/config';
import { formatDate } from '@/core/dateUtils';
import { translate } from '@/i18n';
import { inUnits } from '@/openportal/spend-profile/spendBar';
import { todayUtc } from '@/openportal/spendProfile';
import { useUser } from '@/workspace/hooks';

import {
  ALLOCATION_BLOCKS_KEY,
  allocationBlockSummaryQuery,
  allocationBlocksQuery,
  projectAllocationDatesQuery,
} from './api';
import { blockDates } from './blocks';
import { laterDate } from './projectDates';

/*
 * Block control. An organisation with any allocation block may allocate only
 * on the sites it has blocks on, on the dates they cover; any other site has
 * nothing to allocate. Organisations without blocks are not limited, and
 * staff are exempt. Mastermind enforces it; this only says so before a
 * refusal. Someone who cannot list the organisation's blocks (a project
 * member who is not an organisation member) sees no guidance, and gets the
 * backend's refusal.
 */

/** UUIDs compared as the backend may write them, with or without dashes. */
const sameUuid = (a: string | undefined, b: string | undefined) =>
  Boolean(a && b) &&
  a.replace(/-/g, '').toLowerCase() === b.replace(/-/g, '').toLowerCase();

const openPortalOn = () => Boolean(ENV.plugins.WALDUR_OPENPORTAL?.ENABLED);

/** Whether block control limits the current user in this organisation. */
export const useUnderBlockControl = (customerUuid: string | undefined) => {
  // Mastermind exempts exactly `is_staff`, so that is the test here too.
  const staff = Boolean(useUser()?.is_staff);
  const enabled = Boolean(customerUuid) && !staff && openPortalOn();
  const { data } = useQuery({
    ...allocationBlocksQuery(customerUuid),
    enabled,
  });
  return enabled && (data?.length ?? 0) > 0;
};

/**
 * The date a new award would join the site: the later of its project's
 * start date and today.
 */
export const newAwardJoinDate = (
  projectStart: string | null | undefined,
  today: string = todayUtc(),
) => laterDate(today, projectStart?.slice(0, 10) ?? null);

/** The organisation's block on this site covering the date, once known. */
export const useCoveringBlock = (
  customerUuid: string | undefined,
  offeringUuid: string | undefined,
  date: string,
  enabled: boolean,
) => {
  const { data } = useQuery({
    queryKey: [...ALLOCATION_BLOCKS_KEY, 'covers', customerUuid, date],
    queryFn: () =>
      openportalAllocationBlocksList({
        query: { customer_uuid: customerUuid, covers: date, page_size: 100 },
      }).then((response) => response.data ?? []),
    enabled: enabled && Boolean(customerUuid && offeringUuid),
  });
  return {
    loaded: data !== undefined,
    block: data?.find((block) => sameUuid(block.offering, offeringUuid)),
  };
};

/**
 * On the order page for an OpenPortal-Remote site: what is left to allocate
 * in the block the award would join, or, under block control, that no block
 * covers it so nothing could be allocated.
 */
export const OrderBlockNotice: FC<{
  customer?: { uuid: string; name?: string };
  project?: { start_date?: string | null };
  offering?: { uuid: string; name?: string };
}> = ({ customer, project, offering }) => {
  const controlled = useUnderBlockControl(customer?.uuid);
  const joined = newAwardJoinDate(project?.start_date);
  const { block, loaded } = useCoveringBlock(
    customer?.uuid,
    offering?.uuid,
    joined,
    openPortalOn(),
  );
  const { data: summary } = useQuery({
    ...allocationBlockSummaryQuery(block?.uuid),
    enabled: Boolean(block),
  });
  if (block) {
    if (!summary) return null;
    return (
      <AlertItem
        variant="info"
        className="mb-5"
        title={translate('{left} left to allocate', {
          left: inUnits(Math.max(0, summary.unallocated), summary.units),
        })}
        body={translate(
          "In allocation block '{name}' on {site} ({dates}), which this award would join. An allocation above that will be refused.",
          {
            name: block.name,
            site: block.offering_name,
            dates: blockDates(block),
          },
        )}
        data-testid="order-block-hint"
      />
    );
  }
  if (!controlled || !loaded) return null;
  return (
    <AlertItem
      variant="warning"
      className="mb-5"
      title={translate('No allocation block on this site')}
      body={translate(
        '{organization} has no allocation block on {site} covering {date}, so nothing can be allocated there. Choose a site the organisation has a block on, or ask your allocator.',
        {
          organization: customer?.name ?? translate('This organisation'),
          site: offering?.name ?? translate('this site'),
          date: formatDate(joined),
        },
      )}
      data-testid="order-block-notice"
    />
  );
};

/**
 * Whether an existing award may not have its allocation raised: its
 * organisation is under block control and no block holds it.
 */
export const useRaiseBlocked = (resource: {
  uuid: string;
  customer_uuid?: string;
  project_uuid?: string;
}) => {
  const controlled = useUnderBlockControl(resource.customer_uuid);
  const { data } = useQuery({
    ...projectAllocationDatesQuery(resource.project_uuid),
    enabled: controlled && Boolean(resource.project_uuid),
  });
  if (!controlled || !data) return false;
  return !data.blocks.some(
    (block) => block.live && sameUuid(block.resource_uuid, resource.uuid),
  );
};
