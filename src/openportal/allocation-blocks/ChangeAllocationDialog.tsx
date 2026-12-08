import { ArrowsDownUpIcon } from '@phosphor-icons/react';
import { FC, useMemo } from 'react';
import { Form } from 'react-final-form';
import {
  type AllocationBlockAward,
  marketplaceResourcesUpdateOptions,
} from 'waldur-js-client';

import { getErrorBody } from '@/core/ErrorMessageFormatter';
import { NumberGroup, SubmitButton } from '@/form';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { inUnits } from '@/openportal/spend-profile/spendBar';

import { ALLOCATION_BLOCKS_KEY } from './api';

export interface ChangeAllocationProps {
  award: AllocationBlockAward;
  units: string;
  /** What the block has left to allocate. */
  unallocated: number;
  blockName: string;
}

/** The most the award may have: its allocation and all the block has left. */
export const allocationCeiling = ({
  award,
  unallocated,
}: Pick<ChangeAllocationProps, 'award' | 'unallocated'>) =>
  award.allocation + Math.max(0, unallocated);

/** Why a new allocation cannot be, or undefined. */
export const allocationError = (
  value: number | string | undefined,
  props: Pick<ChangeAllocationProps, 'award' | 'unallocated' | 'units'>,
): string | undefined => {
  if (value === undefined || value === '' || value === null) {
    return translate('This field is required.');
  }
  const amount = Number(value);
  if (!Number.isInteger(amount)) return translate('Enter a whole number.');
  if (amount < props.award.spent) {
    return translate(
      'The award has already used {used}, so its allocation cannot be less.',
      { used: inUnits(props.award.spent, props.units) },
    );
  }
  const ceiling = allocationCeiling(props);
  if (amount > ceiling) {
    return translate(
      'Only {left} is left to allocate in the block, so the most this award can have is {ceiling}.',
      {
        left: inUnits(Math.max(0, props.unallocated), props.units),
        ceiling: inUnits(ceiling, props.units),
      },
    );
  }
  return undefined;
};

/** The backend's refusal of the allocation, wherever it put it. */
const allocationRefusal = (error: unknown): string | undefined => {
  const body = getErrorBody(error);
  const reason =
    body?.options?.allocation ??
    body?.allocation ??
    body?.non_field_errors ??
    body?.detail;
  return reason ? [reason].flat().join(' ') : undefined;
};

/**
 * Change one award's allocation from its block's page, within what the block
 * has left and not below what the award has used. Saved as the award's own
 * page saves it, so mastermind checks it the same way.
 */
export const ChangeAllocationDialog: FC<{
  resolve: ChangeAllocationProps & { refetch?(): void };
}> = ({ resolve }) => {
  const { award, units, unallocated, blockName, refetch } = resolve;
  const initialValues = useMemo(
    () => ({ allocation: award.allocation }),
    [award.allocation],
  );
  const { mutateAsync } = useManagedMutation({
    mutationFn: (allocation: number) =>
      marketplaceResourcesUpdateOptions({
        path: { uuid: award.resource_uuid },
        body: { options: { allocation } },
      }),
    successMessage: translate('The allocation has been changed.'),
    errorMessage: translate('Unable to change the allocation.'),
    invalidateQueries: [{ queryKey: ALLOCATION_BLOCKS_KEY }],
    refetch,
  });
  return (
    <Form<{ allocation?: number | string }>
      initialValues={initialValues}
      onSubmit={async (values) => {
        try {
          await mutateAsync(Number(values.allocation));
        } catch (error) {
          const reason = allocationRefusal(error);
          if (reason) return { allocation: reason };
        }
      }}
      render={({ handleSubmit, submitting, pristine }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={translate('Change allocation')}
            subtitle={translate('{project} in {block}', {
              project: award.project_name,
              block: blockName,
            })}
            iconNode={<ArrowsDownUpIcon weight="bold" />}
            footer={
              <>
                <CloseDialogButton />
                <SubmitButton
                  submitting={submitting}
                  disabled={pristine}
                  label={translate('Save')}
                />
              </>
            }
          >
            <dl
              className="mb-5 grid grid-cols-3 gap-4"
              data-testid="allocation-figures"
            >
              {[
                [translate('Allocation now'), award.allocation],
                [translate('Used'), award.spent],
                [translate('Left in the block'), Math.max(0, unallocated)],
              ].map(([label, amount]) => (
                <div key={label as string}>
                  <dt className="text-sm text-gray-600">{label}</dt>
                  <dd className="mb-0 text-lg font-semibold">
                    {inUnits(amount as number, units)}
                  </dd>
                </div>
              ))}
            </dl>
            <NumberGroup
              name="allocation"
              label={translate('New allocation ({units})', { units })}
              description={translate(
                'Between {used} (what it has used) and {ceiling} (its allocation and all the block has left).',
                {
                  used: inUnits(award.spent, units),
                  ceiling: inUnits(allocationCeiling(resolve), units),
                },
              )}
              validate={(value) => allocationError(value, resolve)}
              required
            />
          </ModalDialog>
        </form>
      )}
    />
  );
};
