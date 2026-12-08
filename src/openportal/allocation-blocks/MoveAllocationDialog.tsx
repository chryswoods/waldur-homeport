import { ArrowsLeftRightIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { FORM_ERROR } from 'final-form';
import { FC, Fragment, useMemo } from 'react';
import { Form } from 'react-final-form';
import {
  type AllocationBlockAward,
  marketplacePublicOfferingsRetrieve,
  openportalAllocationBlocksMoveAllocation,
} from 'waldur-js-client';

import { AlertItem } from 'waldur-ui';

import { getErrorBody } from '@/core/ErrorMessageFormatter';
import { NumberGroup, SelectGroup, SubmitButton } from '@/form';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { inUnits } from '@/openportal/spend-profile/spendBar';

import { ALLOCATION_BLOCKS_KEY } from './api';

/** What an award may give away: its allocation less what it has used. */
export const unspentOf = (
  award: Pick<AllocationBlockAward, 'allocation' | 'spent'>,
) => Math.max(0, award.allocation - award.spent);

export const awardLabel = (
  award: Pick<AllocationBlockAward, 'project_name' | 'resource_name'>,
) => `${award.project_name} · ${award.resource_name}`;

interface FormValues {
  from?: string;
  to?: string;
  amount?: number | string;
}

export interface MoveAllocationProps {
  blockUuid: string;
  blockName: string;
  /** The site, whose allocation option says whether amounts are whole. */
  offeringUuid: string;
  units: string;
  /** The live awards the user may change. */
  awards: AllocationBlockAward[];
  /** Preselected as the award to move from. */
  from?: string;
}

export const validateMove = (
  values: FormValues,
  awards: AllocationBlockAward[],
  units: string,
  wholeUnits: boolean,
) => {
  const errors: Record<string, string> = {};
  const required = translate('This field is required.');
  const from = awards.find((award) => award.resource_uuid === values.from);
  if (!values.from) errors.from = required;
  if (!values.to) errors.to = required;
  else if (values.to === values.from) {
    errors.to = translate('Choose a different award to move to.');
  }
  if (values.amount === undefined || values.amount === '') {
    errors.amount = required;
  } else {
    const amount = Number(values.amount);
    if (!(amount > 0)) {
      errors.amount = translate('The amount must be more than 0.');
    } else if (wholeUnits && !Number.isInteger(amount)) {
      errors.amount = translate('Enter a whole number.');
    } else if (from && amount > unspentOf(from)) {
      errors.amount = translate(
        'At most {unspent} can move: what this award has not used.',
        { unspent: inUnits(unspentOf(from), units) },
      );
    }
  }
  return errors;
};

/** The backend's refusals, on the fields they name. */
export const moveRefusal = (error: unknown): Record<string, string> => {
  const status = (error as any)?.response?.status ?? (error as any)?.status;
  if (status === 403) {
    return {
      [FORM_ERROR]: translate("You can't change both of these awards."),
    };
  }
  const body = getErrorBody(error) ?? {};
  const text = (value) => (value ? [value].flat().join(' ') : undefined);
  const errors: Record<string, string> = {};
  if (body.from_resource_uuid) errors.from = text(body.from_resource_uuid);
  if (body.to_resource_uuid) errors.to = text(body.to_resource_uuid);
  if (body.amount) errors.amount = text(body.amount);
  const general = text(body.non_field_errors ?? body.detail);
  if (general || !Object.keys(errors).length) {
    errors[FORM_ERROR] = general ?? translate('Unable to move the allocation.');
  }
  return errors;
};

/** Both awards before and after, once a valid move is entered. */
const MovePreview: FC<{
  from: AllocationBlockAward;
  to: AllocationBlockAward;
  amount: number;
  units: string;
}> = ({ from, to, amount, units }) => (
  <div
    className="mt-2 grid grid-cols-[1fr_auto_auto] gap-x-6 gap-y-1 text-sm"
    data-testid="move-preview"
  >
    <span className="text-gray-600">{translate('Award')}</span>
    <span className="text-gray-600">{translate('Now')}</span>
    <span className="text-gray-600">{translate('After')}</span>
    {[
      { award: from, change: -amount },
      { award: to, change: amount },
    ].map(({ award, change }) => (
      <Fragment key={award.resource_uuid}>
        <span>{awardLabel(award)}</span>
        <span>{inUnits(award.allocation, units)}</span>
        <span className="font-semibold">
          {inUnits(award.allocation + change, units)}
        </span>
      </Fragment>
    ))}
  </div>
);

/**
 * Move unspent allocation from one award in a block to another, in one step
 * so the block's total allocated is unchanged.
 */
export const MoveAllocationDialog: FC<{
  resolve: MoveAllocationProps & { refetch?(): void };
}> = ({ resolve }) => {
  const { blockUuid, blockName, offeringUuid, units, awards, refetch } =
    resolve;
  // Whole units where the site's allocation option is an integer.
  const { data: offering } = useQuery({
    queryKey: ['OpenPortalRemoteResourceOptions', offeringUuid],
    queryFn: () =>
      marketplacePublicOfferingsRetrieve({
        path: { uuid: offeringUuid },
      }).then((response) => response.data),
  });
  const wholeUnits =
    offering?.resource_options?.options?.allocation?.type === 'integer';
  const options = useMemo(
    () =>
      awards.map((award) => ({
        value: award.resource_uuid,
        label: translate('{award} ({unspent} unspent)', {
          award: awardLabel(award),
          unspent: inUnits(unspentOf(award), units),
        }),
      })),
    [awards, units],
  );
  const initialValues = useMemo(() => ({ from: resolve.from }), [resolve.from]);
  const { mutateAsync } = useManagedMutation({
    mutationFn: (values: FormValues) =>
      openportalAllocationBlocksMoveAllocation({
        path: { uuid: blockUuid },
        body: {
          from_resource_uuid: values.from,
          to_resource_uuid: values.to,
          amount: String(values.amount),
        },
      }),
    successMessage: translate('The allocation has been moved.'),
    errorMessage: translate('Unable to move the allocation.'),
    invalidateQueries: [{ queryKey: ALLOCATION_BLOCKS_KEY }],
    refetch,
  });
  return (
    <Form<FormValues>
      initialValues={initialValues}
      validate={(values) => validateMove(values, awards, units, wholeUnits)}
      onSubmit={async (values) => {
        try {
          await mutateAsync(values);
        } catch (error) {
          return moveRefusal(error);
        }
      }}
      render={({ handleSubmit, submitting, values, valid, submitError }) => {
        const from = awards.find((a) => a.resource_uuid === values.from);
        const to = awards.find((a) => a.resource_uuid === values.to);
        return (
          <form onSubmit={handleSubmit}>
            <ModalDialog
              title={translate('Move allocation')}
              subtitle={translate(
                'Between awards in {block}. The block’s total allocated stays the same.',
                { block: blockName },
              )}
              iconNode={<ArrowsLeftRightIcon weight="bold" />}
              footer={
                <>
                  <CloseDialogButton />
                  <SubmitButton
                    submitting={submitting}
                    label={translate('Move')}
                  />
                </>
              }
            >
              <SelectGroup
                name="from"
                label={translate('From')}
                options={options}
                simpleValue
                required
              />
              <SelectGroup
                name="to"
                label={translate('To')}
                options={options.filter(
                  (option) => option.value !== values.from,
                )}
                simpleValue
                required
              />
              <NumberGroup
                name="amount"
                label={translate('Amount ({units})', { units })}
                description={
                  from
                    ? translate('Up to {unspent}: what {award} has not used.', {
                        unspent: inUnits(unspentOf(from), units),
                        award: awardLabel(from),
                      })
                    : undefined
                }
                min={0}
                required
              />
              {valid && from && to ? (
                <MovePreview
                  from={from}
                  to={to}
                  amount={Number(values.amount)}
                  units={units}
                />
              ) : null}
              {submitError && (
                <AlertItem
                  variant="error"
                  className="mt-4"
                  title={submitError}
                  data-testid="move-error"
                />
              )}
            </ModalDialog>
          </form>
        );
      }}
    />
  );
};
