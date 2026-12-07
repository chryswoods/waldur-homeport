import { CubeIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { FORM_ERROR } from 'final-form';
import { FC, useMemo } from 'react';
import { Form, useFormState } from 'react-final-form';
import {
  type AllocationBlock,
  marketplaceProviderOfferingsRetrieve,
  marketplacePublicOfferingsList,
  openportalAllocationBlocksCreate,
  openportalAllocationBlocksPartialUpdate,
} from 'waldur-js-client';

import { AlertItem } from 'waldur-ui';

import { getErrorBody } from '@/core/ErrorMessageFormatter';
import {
  AsyncSelectGroup,
  DateGroup,
  NumberGroup,
  StringGroup,
  SubmitButton,
} from '@/form';
import { createLoadOptions } from '@/form/select/createLoadOptions';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { dayAfter } from '@/openportal/spendProfile';
import { OPENPORTAL_REMOTE_PLUGIN } from '@/openportal-remote/constants';

import { ALLOCATION_BLOCKS_KEY } from './api';
import { blockLastDay } from './blocks';

interface SiteOption {
  uuid: string;
  name: string;
}

interface FormValues {
  site?: SiteOption | null;
  name?: string;
  amount?: number | string;
  start_date?: string | null;
  /** The block's last day; sent as end_date, the day after. */
  last_day?: string | null;
}

/** The fields' own messages, from a refusal, with end_date on the last day. */
export const blockFieldErrors = (error: unknown): Record<string, string> => {
  const body = getErrorBody(error) ?? {};
  const text = (value) => (value ? [value].flat().join(' ') : undefined);
  const errors: Record<string, string> = {};
  const fields: Array<[string, string]> = [
    ['name', 'name'],
    ['amount', 'amount'],
    ['start_date', 'start_date'],
    ['end_date', 'last_day'],
    ['offering', 'site'],
  ];
  for (const [from, to] of fields) {
    if (body[from]) errors[to] = text(body[from]);
  }
  const general = text(
    body.non_field_errors ??
      body.detail ??
      body.customer ??
      (Object.keys(errors).length
        ? undefined
        : translate('Unable to save the allocation block.')),
  );
  if (general) errors[FORM_ERROR] = general;
  return errors;
};

export const validateBlock = (values: FormValues, creating: boolean) => {
  const errors: Record<string, string> = {};
  const required = translate('This field is required.');
  if (creating && !values.site) errors.site = required;
  if (!values.name?.trim()) errors.name = required;
  if (values.amount === undefined || values.amount === '') {
    errors.amount = required;
  } else if (!(Number(values.amount) > 0)) {
    errors.amount = translate('The amount must be more than 0.');
  }
  if (!values.start_date) errors.start_date = required;
  if (!values.last_day) {
    errors.last_day = required;
  } else if (values.start_date && values.last_day < values.start_date) {
    errors.last_day = translate('The last day cannot be before the first.');
  }
  return errors;
};

/** The site's allocation unit, which only staff and its provider can read. */
const useSiteUnits = (siteUuid: string | undefined) =>
  useQuery({
    queryKey: ['OpenPortalRemoteUnits', siteUuid],
    queryFn: () =>
      marketplaceProviderOfferingsRetrieve({ path: { uuid: siteUuid } }).then(
        (response) =>
          (response.data.service_attributes?.allocation_unit as string) ?? null,
      ),
    enabled: Boolean(siteUuid),
  });

const AmountField: FC<{ block?: AllocationBlock }> = ({ block }) => {
  const { values } = useFormState<FormValues>({
    subscription: { values: true },
  });
  const { data: siteUnits } = useSiteUnits(
    block ? undefined : values.site?.uuid,
  );
  const units = block?.units ?? siteUnits;
  return (
    <NumberGroup
      name="amount"
      label={
        units ? translate('Amount ({units})', { units }) : translate('Amount')
      }
      description={translate("In the site's allocation unit.")}
      min={0}
      required
    />
  );
};

/**
 * Create or change an allocation block. Staff only: the backend refuses
 * everyone else. Its site and organisation are fixed once it exists. The
 * last day is asked for, and sent as the (exclusive) end date the day after.
 */
export const AllocationBlockDialog: FC<{
  resolve: {
    customerUuid: string;
    block?: AllocationBlock;
    /** Reloads a table of blocks after a save. */
    refetch?(): void;
  };
}> = ({ resolve: { customerUuid, block, refetch } }) => {
  const creating = !block;
  const loadSites = useMemo(
    () =>
      createLoadOptions(marketplacePublicOfferingsList, 'name', {
        // Waldur's own rules on which offerings this organisation may see.
        allowed_customer_uuid: customerUuid,
        type: [OPENPORTAL_REMOTE_PLUGIN],
        state: ['Active', 'Paused'],
      }),
    [customerUuid],
  );
  const initialValues = useMemo<FormValues>(
    () =>
      block
        ? {
            name: block.name,
            amount: Number(block.amount),
            start_date: block.start_date,
            last_day: blockLastDay(block),
          }
        : {},
    [block],
  );
  const { mutateAsync } = useManagedMutation({
    mutationFn: (values: FormValues) => {
      const body = {
        name: values.name.trim(),
        amount: String(values.amount),
        start_date: values.start_date,
        end_date: dayAfter(values.last_day),
      };
      return block
        ? openportalAllocationBlocksPartialUpdate({
            path: { uuid: block.uuid },
            body,
          })
        : openportalAllocationBlocksCreate({
            body: {
              ...body,
              customer: customerUuid,
              offering: values.site.uuid,
            },
          });
    },
    successMessage: block
      ? translate('The allocation block has been updated.')
      : translate('The allocation block has been created.'),
    errorMessage: translate('Unable to save the allocation block.'),
    invalidateQueries: [{ queryKey: ALLOCATION_BLOCKS_KEY }],
    refetch,
  });
  return (
    <Form<FormValues>
      initialValues={initialValues}
      validate={(values) => validateBlock(values, creating)}
      onSubmit={async (values) => {
        try {
          await mutateAsync(values);
        } catch (error) {
          return blockFieldErrors(error);
        }
      }}
      render={({ handleSubmit, submitting, submitError, values }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={
              block
                ? translate('Edit allocation block')
                : translate('Add allocation block')
            }
            iconNode={<CubeIcon weight="bold" />}
            footer={
              <>
                <CloseDialogButton />
                <SubmitButton
                  submitting={submitting}
                  label={block ? translate('Save') : translate('Create')}
                />
              </>
            }
          >
            {creating ? (
              <AsyncSelectGroup
                name="site"
                label={translate('Site')}
                description={translate(
                  'An OpenPortal-Remote offering this organisation can see.',
                )}
                loadOptions={loadSites}
                defaultOptions
                getOptionValue={(option: SiteOption) => option.uuid}
                getOptionLabel={(option: SiteOption) => option.name}
                required
              />
            ) : (
              <p className="text-muted">
                {translate('Site: {site}', { site: block.offering_name })}
              </p>
            )}
            <StringGroup name="name" label={translate('Name')} required />
            <AmountField block={block} />
            <div className="row">
              <div className="col-sm-6">
                <DateGroup
                  name="start_date"
                  label={translate('First day')}
                  required
                />
              </div>
              <div className="col-sm-6">
                <DateGroup
                  name="last_day"
                  label={translate('Last day')}
                  description={translate(
                    "Awards in the block must end by the day after: that is the block's end date.",
                  )}
                  minDate={values.start_date ?? undefined}
                  required
                />
              </div>
            </div>
            {submitError && (
              <AlertItem
                variant="error"
                className="mt-2"
                title={submitError}
                data-testid="block-error"
              />
            )}
          </ModalDialog>
        </form>
      )}
    />
  );
};
