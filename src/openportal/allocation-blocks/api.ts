import { queryOptions } from '@tanstack/react-query';
import {
  openportalAllocationBlocksList,
  openportalAllocationBlocksProjectDatesRetrieve,
  openportalAllocationBlocksSummaryRetrieve,
} from 'waldur-js-client';

/** Invalidating this refreshes every block query: lists and summaries. */
export const ALLOCATION_BLOCKS_KEY = ['AllocationBlocks'];

/** An organisation's blocks, on every site. */
export const allocationBlocksQuery = (customerUuid: string) =>
  queryOptions({
    queryKey: [...ALLOCATION_BLOCKS_KEY, 'list', customerUuid],
    queryFn: () =>
      openportalAllocationBlocksList({
        query: { customer_uuid: customerUuid, page_size: 100 },
      }).then((response) => response.data ?? []),
  });

/** A block's figures and awards. */
export const allocationBlockSummaryQuery = (blockUuid: string) =>
  queryOptions({
    queryKey: [...ALLOCATION_BLOCKS_KEY, 'summary', blockUuid],
    queryFn: () =>
      openportalAllocationBlocksSummaryRetrieve({
        path: { uuid: blockUuid },
      }).then((response) => response.data),
  });

/** The limits a project's blocks put on its dates. */
export const projectAllocationDatesQuery = (projectUuid: string) =>
  queryOptions({
    queryKey: [...ALLOCATION_BLOCKS_KEY, 'project-dates', projectUuid],
    queryFn: () =>
      openportalAllocationBlocksProjectDatesRetrieve({
        query: { project_uuid: projectUuid },
      }).then((response) => response.data),
  });
