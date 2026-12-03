import { PercentIcon } from '@phosphor-icons/react';
import { FORM_ERROR } from 'final-form';
import { FC, useMemo } from 'react';
import { Form } from 'react-final-form';
import {
  CallSpendProfileDefault,
  openportalCallSpendProfilesUpdate,
} from 'waldur-js-client';

import { AlertItem } from 'waldur-ui';

import { getErrorBody } from '@/core/ErrorMessageFormatter';
import { SubmitButton } from '@/form';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';
import {
  PatternValues,
  PercentagePatternFields,
  patternValues,
  readPattern,
} from '@/openportal/spend-profile/PercentagePatternFields';
import { patternShapeError } from '@/openportal/spendProfile';

import { callSpendProfileQueryKey } from './api';

interface FormValues {
  pattern: PatternValues;
}

/** Why the server refused a pattern, as it said it. */
export const refusalReason = (error: unknown): string => {
  const body = getErrorBody(error);
  const reason = ['non_field_errors', 'count', 'minimums', 'maximums', 'detail']
    .map((key) => body?.[key])
    .find(Boolean);
  if (reason) return [reason].flat().join(' ');
  return translate('Unable to save the default spend profile.');
};

/**
 * The call's default spend profile as percentages, the same inputs as the
 * award editor's "Fill from percentages". There are no award dates here, so
 * only the pattern's own rules apply.
 */
export const CallSpendProfileDialog: FC<{
  resolve: { callUuid: string; current: CallSpendProfileDefault | null };
}> = ({ resolve: { callUuid, current } }) => {
  const initialValues = useMemo<FormValues>(
    () => ({ pattern: patternValues(current?.count ? current : null) }),
    [current],
  );
  const { mutateAsync } = useManagedMutation({
    mutationFn: (body: ReturnType<typeof readPattern>['pattern']) =>
      openportalCallSpendProfilesUpdate({ path: { uuid: callUuid }, body }),
    successMessage: translate('The default spend profile has been saved.'),
    errorMessage: translate('Unable to save the default spend profile.'),
    invalidateQueries: [{ queryKey: callSpendProfileQueryKey(callUuid) }],
  });
  return (
    <Form<FormValues>
      initialValues={initialValues}
      validate={(values) => {
        const read = readPattern(values.pattern);
        const problem = read.error ?? patternShapeError(read.pattern);
        return problem ? { [FORM_ERROR]: problem } : {};
      }}
      onSubmit={async (values) => {
        try {
          await mutateAsync(readPattern(values.pattern).pattern);
        } catch (error) {
          return { [FORM_ERROR]: refusalReason(error) };
        }
      }}
      render={({ handleSubmit, submitting, error, submitError, touched }) => {
        // The rules' message once something has been typed; the server's
        // after a refused save.
        const message =
          submitError ??
          (Object.values(touched ?? {}).some(Boolean) ? error : undefined);
        return (
          <form onSubmit={handleSubmit}>
            <ModalDialog
              title={translate('Default spend profile')}
              iconNode={<PercentIcon weight="bold" />}
              footer={
                <>
                  <CloseDialogButton />
                  <SubmitButton
                    submitting={submitting}
                    disabled={Boolean(error)}
                    label={translate('Save')}
                  />
                </>
              }
            >
              <p className="text-muted">
                {translate(
                  'When an award is made from this call, its dates are divided into this many equal periods, each with its percentage of the awarded amount as its minimum and maximum. Leave a list empty for no minimums or no maximums.',
                )}
              </p>
              <PercentagePatternFields name="pattern" />
              {message && (
                <AlertItem
                  variant="error"
                  className="mt-4"
                  title={message}
                  data-testid="call-spend-profile-error"
                />
              )}
            </ModalDialog>
          </form>
        );
      }}
    />
  );
};
