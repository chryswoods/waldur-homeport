import { FC } from 'react';
import { useFormState } from 'react-final-form';

import { AlertItem } from 'waldur-ui';

import { NumberGroup } from '@/form';
import { translate } from '@/i18n';
import {
  boundsFromForm,
  describeBound,
  describeRange,
  NumericOption,
} from '@/proposals/optionBounds';

const OptionBoundFields: FC<{
  option: NumericOption;
  values: Record<string, Record<string, unknown>> | undefined;
  disabled: boolean;
}> = ({ option, values, disabled }) => {
  const offeringRange = describeRange(option.min, option.max, option.unit);
  const summary = describeBound(
    boundsFromForm(values, [option])[option.name],
    option.unit,
  );
  const step = option.integer ? 1 : 'any';
  return (
    <div className="mb-6" data-testid={`option-bounds-${option.name}`}>
      <div className="fw-bold mb-1">
        {option.unit ? `${option.label} (${option.unit})` : option.label}
      </div>
      <div className="text-muted fs-7 mb-3">
        {offeringRange
          ? translate('The offering allows {range}.', { range: offeringRange })
          : translate('The offering sets no limits on this.')}
      </div>
      <div className="row">
        {[
          { key: 'default', label: translate('Default') },
          { key: 'min', label: translate('Min') },
          { key: 'max', label: translate('Max') },
        ].map(({ key, label }) => (
          <div className="col-sm-4" key={key}>
            <NumberGroup
              name={`option_bounds.${option.name}.${key}`}
              label={label}
              min={option.min}
              max={option.max}
              step={step}
              disabled={disabled}
              spaceless
            />
          </div>
        ))}
      </div>
      {summary ? (
        <div className="fs-7 mt-2" data-testid="option-bounds-summary">
          {summary}
        </div>
      ) : null}
    </div>
  );
};

/**
 * What applicants may request of each numeric option of the template's
 * offering: a default they get unless they change it, and the least and most
 * they may enter. Left empty, an option is not bounded.
 */
export const TemplateOptionBounds: FC<{ options: NumericOption[] }> = ({
  options,
}) => {
  const { values, submitting, submitErrors } = useFormState({
    subscription: { values: true, submitting: true, submitErrors: true },
  });
  if (!options.length) return null;
  return (
    <div className="mb-7">
      <h5 className="mb-1">{translate('Amounts applicants may request')}</h5>
      <p className="text-muted fs-7 mb-5">
        {translate(
          'Applicants get the default unless they change it, and can enter only values within min and max. Set all three the same to fix the amount. Leave them empty to let applicants enter anything the offering allows.',
        )}
      </p>
      {options.map((option) => (
        <OptionBoundFields
          key={option.name}
          option={option}
          values={values.option_bounds}
          disabled={submitting}
        />
      ))}
      {submitErrors?.option_bounds ? (
        <AlertItem
          variant="error"
          title={submitErrors.option_bounds}
          data-testid="option-bounds-error"
        />
      ) : null}
    </div>
  );
};
