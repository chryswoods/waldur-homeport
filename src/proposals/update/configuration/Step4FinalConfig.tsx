import { FC, useMemo } from 'react';
import { useFormState } from 'react-final-form';

import { TextGroup } from '@/form';
import { translate } from '@/i18n';
import { numericOptions } from '@/proposals/optionBounds';
import { WizardForm, WizardFormStepProps } from '@/wizard';

import { TemplateOptionBounds } from './TemplateOptionBounds';

export const Step4FinalConfig: FC<WizardFormStepProps> = (props) => {
  const { submitting, values } = useFormState({
    subscription: { submitting: true, values: true },
  });
  const options = useMemo(
    () => numericOptions(values.mainOffering?.options),
    [values.mainOffering],
  );

  return (
    <WizardForm {...props}>
      <div className="size-lg">
        <TemplateOptionBounds options={options} />
        <TextGroup
          name="description"
          maxLength={1000}
          label={translate('Description')}
          placeholder={translate('Enter a description...')}
          disabled={submitting}
        />
      </div>
    </WizardForm>
  );
};
