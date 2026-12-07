import { useQuery } from '@tanstack/react-query';
import { uniqBy } from 'lodash-es';
import { FC } from 'react';
import { useSelector } from 'react-redux';
import type { ProjectAllocationDates } from 'waldur-js-client';

import { AlertItem } from 'waldur-ui';

import { ENV } from '@/core/config';
import { formatDate } from '@/core/dateUtils';
import { Link } from '@/core/Link';
import { translate } from '@/i18n';
import { canViewOrganisationUsage } from '@/openportal/routes';

import { projectAllocationDatesQuery } from './api';
import { blockDates } from './blocks';

/*
 * The limits a project's allocation blocks put on its dates, while it holds
 * a site in one. Guidance for the pickers only: the backend has the final
 * say, and its refusals are shown beside the fields.
 *
 * Dates here are as the project stores them: its end date is exclusive, and
 * so is `latest_end_date`, so the one may equal the other.
 */

export interface ProjectDateLimits {
  /** Inclusive bounds on the start date; null where free. */
  minStart: string | null;
  maxStart: string | null;
  /** The latest end date allowed (exclusive, like the end date itself). */
  maxEnd: string | null;
  endRequired: boolean;
}

export const NO_LIMITS: ProjectDateLimits = {
  minStart: null,
  maxStart: null,
  maxEnd: null,
  endRequired: false,
};

export const dateLimits = (
  dates: ProjectAllocationDates | null | undefined,
): ProjectDateLimits =>
  dates?.in_allocation_block
    ? {
        minStart: dates.earliest_start_date,
        maxStart: dates.latest_start_date,
        maxEnd: dates.latest_end_date,
        endRequired: dates.end_date_required,
      }
    : NO_LIMITS;

/** The later of two ISO dates, either of which may be missing. */
export const laterDate = (a: string | null, b: string | null) =>
  !a ? b : !b ? a : a > b ? a : b;

/** The project's blocks and their limits; none where OpenPortal is off. */
export const useProjectDateLimits = (projectUuid: string) => {
  const { data } = useQuery({
    ...projectAllocationDatesQuery(projectUuid),
    enabled: Boolean(ENV.plugins.WALDUR_OPENPORTAL?.ENABLED && projectUuid),
  });
  return { dates: data ?? null, limits: dateLimits(data) };
};

/** Why an end date is outside its blocks, or undefined. */
export const endDateError = (
  value: string | null | undefined,
  limits: ProjectDateLimits,
): string | undefined => {
  if (!value) {
    return limits.endRequired
      ? translate(
          'This project needs an end date while it is in an allocation block.',
        )
      : undefined;
  }
  if (limits.maxEnd && value.slice(0, 10) > limits.maxEnd) {
    return translate(
      'The end date can be no later than {date}, when its allocation block ends.',
      { date: formatDate(limits.maxEnd) },
    );
  }
  return undefined;
};

/** Why a start date is outside its blocks, or undefined. */
export const startDateError = (
  value: string | null | undefined,
  limits: ProjectDateLimits,
): string | undefined => {
  if (!value) return undefined;
  const day = value.slice(0, 10);
  if (
    (limits.minStart && day < limits.minStart) ||
    (limits.maxStart && day > limits.maxStart)
  ) {
    return limits.minStart && limits.maxStart
      ? translate(
          'The start date must be between {first} and {last} to keep its awards in their allocation blocks.',
          {
            first: formatDate(limits.minStart),
            last: formatDate(limits.maxStart),
          },
        )
      : limits.minStart
        ? translate(
            'The start date can be no earlier than {date} to keep its awards in their allocation blocks.',
            { date: formatDate(limits.minStart) },
          )
        : translate(
            'The start date can be no later than {date} to keep its awards in their allocation blocks.',
            { date: formatDate(limits.maxStart) },
          );
  }
  return undefined;
};

/** One line per block the project holds a site in. */
export const blockNotes = (
  dates: ProjectAllocationDates | null | undefined,
): string[] =>
  (dates?.blocks ?? [])
    .filter((block) => block.live)
    .map((block) =>
      translate(
        "This award is in allocation block '{name}' on {site} ({dates}). Its dates must stay within it while it holds that site.",
        {
          name: block.name,
          site: block.offering_name,
          dates: blockDates(block),
        },
      ),
    );

/** Says why a project's dates are limited, when they are. */
export const ProjectBlockNote: FC<{
  dates: ProjectAllocationDates | null | undefined;
  className?: string;
}> = ({ dates, className }) => {
  const notes = blockNotes(dates);
  if (!notes.length) return null;
  return (
    <AlertItem
      variant="info"
      className={className}
      title={notes[0]}
      body={
        notes.length > 1 ? (
          <ul className="mb-0 ps-4">
            {notes.slice(1).map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        ) : undefined
      }
      data-testid="project-block-note"
    />
  );
};

/**
 * A line per allocation block the project has an award in, linked to the
 * block's page for those who may see the organisation's blocks.
 */
export const ProjectAllocationBlocks: FC<{
  projectUuid: string;
  /** The project's organisation, whose blocks they are. */
  customerUuid: string;
}> = ({ projectUuid, customerUuid }) => {
  const { dates } = useProjectDateLimits(projectUuid);
  const canSeeBlocks = useSelector(canViewOrganisationUsage);
  const blocks = uniqBy(
    (dates?.blocks ?? []).filter((block) => block.live),
    'uuid',
  );
  if (!dates?.in_allocation_block || !blocks.length) return null;
  return (
    <div
      className="mb-5 flex flex-col gap-1 text-sm"
      data-testid="project-allocation-blocks"
    >
      {blocks.map((block) => {
        const name = `'${block.name}'`;
        return (
          <span key={block.uuid} className="text-gray-700">
            {translate('In allocation block')}{' '}
            {canSeeBlocks ? (
              <Link
                state="organization-allocation-block"
                params={{ uuid: customerUuid, blockUuid: block.uuid }}
              >
                {name}
              </Link>
            ) : (
              name
            )}{' '}
            {translate('on {site}', { site: block.offering_name })}
          </span>
        );
      })}
    </div>
  );
};
