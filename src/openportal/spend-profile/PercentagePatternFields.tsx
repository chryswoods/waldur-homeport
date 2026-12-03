import { get } from 'lodash-es';
import { FC, ReactNode } from 'react';
import { useForm, useFormState } from 'react-final-form';

import { BaseButton } from 'waldur-ui';

import { NumberGroup, StringGroup } from '@/form';
import { translate } from '@/i18n';
import {
  MAX_PATTERN_PERIODS,
  parsePercentages,
  PercentagePattern,
  percentagePattern,
} from '@/openportal/spendProfile';

/** The inputs as typed: a count and two lists of percentages. */
export interface PatternValues {
  count?: number | string | null;
  minimums?: string;
  maximums?: string;
}

/** The typed inputs read as a pattern, or why they cannot be read. */
export const readPattern = (
  values: PatternValues | undefined,
): { pattern?: PercentagePattern; error?: string } => {
  const minimums = parsePercentages(values?.minimums);
  const maximums = parsePercentages(values?.maximums);
  if (minimums === null || maximums === null) {
    return {
      error: translate(
        'List the percentages as numbers, for example 10, 20, 30, 40.',
      ),
    };
  }
  return { pattern: { count: Number(values?.count), minimums, maximums } };
};

/** A pattern as the inputs show it. */
export const patternValues = (
  pattern: Partial<PercentagePattern> | null | undefined,
): PatternValues => ({
  count: pattern?.count ?? null,
  minimums: (pattern?.minimums ?? []).join(', '),
  maximums: (pattern?.maximums ?? []).join(', '),
});

/**
 * A spend profile as percentages: how many equal periods, and each one's
 * minimum and maximum share. Equal and Rising fill both lists with a common
 * shape for the number of periods.
 */
export const PercentagePatternFields: FC<{
  /** Where the inputs live in the form's values. */
  name: string;
  /** Beside the shape buttons, e.g. a dialog's own Cancel and Fill. */
  actions?: ReactNode;
}> = ({ name, actions }) => {
  const form = useForm();
  const { values } = useFormState({ subscription: { values: true } });
  const current: PatternValues = get(values, name) ?? {};
  const count = Number(current.count);
  const canShape =
    Number.isInteger(count) && count >= 1 && count <= MAX_PATTERN_PERIODS;
  const shape = (kind: 'equal' | 'rising') => {
    const list = percentagePattern(count, kind).join(', ');
    form.change(name, { ...current, minimums: list, maximums: list });
  };
  const shapeButton = (kind: 'equal' | 'rising', label: string) => (
    <BaseButton
      size="sm"
      variant="tertiary"
      label={label}
      onClick={() => shape(kind)}
      disabled={!canShape}
      disabledReason={translate('Choose the number of periods first.')}
    />
  );
  return (
    <>
      <div className="row g-3">
        <div className="col-sm-4">
          <NumberGroup
            name={`${name}.count`}
            label={translate('Number of periods')}
            min={1}
            spaceless
          />
        </div>
        <div className="col-sm-4">
          <StringGroup
            name={`${name}.minimums`}
            label={translate('Minimums (%)')}
            placeholder="10, 20, 30, 40"
            spaceless
          />
        </div>
        <div className="col-sm-4">
          <StringGroup
            name={`${name}.maximums`}
            label={translate('Maximums (%)')}
            placeholder="10, 20, 30, 40"
            spaceless
          />
        </div>
      </div>
      <div className="d-flex flex-wrap align-items-center gap-2 mt-3">
        {shapeButton('equal', translate('Equal'))}
        {shapeButton('rising', translate('Rising'))}
        {actions && <div className="ms-auto d-flex gap-2">{actions}</div>}
      </div>
    </>
  );
};
