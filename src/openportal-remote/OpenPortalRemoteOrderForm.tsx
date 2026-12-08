import { useEffect, useRef } from 'react';
import { useForm, useFormState } from 'react-final-form';
import { Offering } from 'waldur-js-client';

import { getLatinNameValidators } from '@/core/validators';
import { translate } from '@/i18n';
import { OrderFormComponentProps } from '@/marketplace/common/types';
import { BaseDeployPage } from '@/marketplace/deploy/DeployPage';
import {
  AdditionalConfigurationStep,
  DetailsOverviewStep,
  PlanStep,
} from '@/marketplace/deploy/steps/constants';
import { OfferingConfigurationFormStep } from '@/marketplace/deploy/types';
import { OrderBlockNotice } from '@/openportal/allocation-blocks/blockControl';
import { FinalConfigurationStep } from '@/openportal/constants';

const deployOfferingSteps: OfferingConfigurationFormStep[] = [
  DetailsOverviewStep,
  PlanStep,
  AdditionalConfigurationStep,
  {
    ...FinalConfigurationStep,
    params: {
      nameLabel: translate('Allocation name'),
      nameValidate: getLatinNameValidators(),
    },
  },
];

/** The default of the site's allocation input, if it has one. */
export const defaultAllocation = (
  offering: Pick<Offering, 'options'> | undefined,
): number | undefined => {
  const value = offering?.options?.options?.allocation?.default;
  if (value === undefined || value === null || value === '') return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
};

export const OpenPortalRemoteOrderForm = (props: OrderFormComponentProps) => {
  const form = useForm();
  const hasInitialized = useRef(false);

  useEffect(() => {
    if (props.selectedOffering?.name && !hasInitialized.current) {
      form.change('attributes.name', props.selectedOffering.name);
      // The site's default allocation, which mastermind sets as the default
      // of the allocation input: shown, rather than an empty box the
      // backend would quietly fill with the same number.
      const allocation = defaultAllocation(props.selectedOffering);
      if (
        allocation !== undefined &&
        form.getState().values.attributes?.allocation === undefined
      ) {
        form.change('attributes.allocation', allocation);
      }
      hasInitialized.current = true;
    }
  }, [props.selectedOffering, form]);

  const { values } = useFormState({ subscription: { values: true } });

  return (
    <>
      {/* Under block control, a site without a block has nothing to
          allocate: said before the order, which the backend would refuse. */}
      <OrderBlockNotice
        customer={values.customer}
        project={values.project}
        offering={props.selectedOffering}
      />
      <BaseDeployPage inputFormSteps={deployOfferingSteps} {...props} />
    </>
  );
};
