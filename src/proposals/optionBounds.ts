import type { OfferingOptions } from 'waldur-js-client';

import { translate } from '@/i18n';

/**
 * Bounds a call's resource template puts on what an applicant requests
 * (`CallResourceTemplate.option_bounds`), per numeric option of its offering:
 *
 *     {"allocation": {"default": 10000, "min": 1000, "max": 20000}}
 *
 * Applicants get the default unless they change it, and what they enter must
 * lie within min and max. The bounds bind applicants only: an award is not
 * held to them.
 */
export interface OptionBound {
  default?: number;
  min?: number;
  max?: number;
}

export type OptionBounds = Record<string, OptionBound>;

/** A numeric option of an offering, which a template can bound. */
export interface NumericOption {
  name: string;
  /** The option's label without the unit it ends in. */
  label: string;
  /** The unit the label names in brackets, as in "Allocation (GPUHR)". */
  unit: string | null;
  integer: boolean;
  /** The offering's own limits on the option. */
  min?: number;
  max?: number;
}

const BOUND_KEYS = ['default', 'min', 'max'] as const;

const toNumber = (value: unknown): number | undefined => {
  if (typeof value === 'number')
    return Number.isFinite(value) ? value : undefined;
  if (typeof value === 'string' && value.trim() !== '') {
    const number = Number(value);
    return Number.isFinite(number) ? number : undefined;
  }
  return undefined;
};

/** A template's bounds as numbers, leaving out anything that isn't one. */
export const readOptionBounds = (raw: unknown): OptionBounds => {
  if (!raw || typeof raw !== 'object') return {};
  const bounds: OptionBounds = {};
  for (const [name, bound] of Object.entries(raw)) {
    if (!bound || typeof bound !== 'object') continue;
    const values: OptionBound = {};
    for (const key of BOUND_KEYS) {
      const number = toNumber((bound as Record<string, unknown>)[key]);
      if (number !== undefined) values[key] = number;
    }
    if (Object.keys(values).length) bounds[name] = values;
  }
  return bounds;
};

/** Splits "Allocation (GPUHR)" into its label and unit. */
const splitUnit = (label: string): [string, string | null] => {
  const match = /^(.*\S)\s*\(([^()]+)\)\s*$/.exec(label);
  return match ? [match[1], match[2]] : [label, null];
};

/** The offering's options a template can bound: its integer and money inputs. */
export const numericOptions = (
  options: Partial<OfferingOptions> | undefined | null,
): NumericOption[] => {
  const fields = options?.options ?? {};
  const order = options?.order?.length ? options.order : Object.keys(fields);
  return order
    .filter((name) => ['integer', 'money'].includes(fields[name]?.type))
    .map((name) => {
      const field = fields[name];
      const [label, unit] = splitUnit(field.label || name);
      return {
        name,
        label,
        unit,
        integer: field.type === 'integer',
        min: toNumber(field.min),
        max: toNumber(field.max),
      };
    });
};

export const formatAmount = (value: number, unit?: string | null) => {
  const number = value.toLocaleString('en-GB', { maximumFractionDigits: 2 });
  return unit ? `${number} ${unit}` : number;
};

/** Whether the bound leaves the applicant only one value. */
export const isFixed = (bound: OptionBound | undefined) =>
  bound?.min !== undefined && bound.min === bound.max;

/** The single value a fixed bound allows. */
export const fixedValue = (bound: OptionBound) => bound.min;

/** "1,000 to 20,000 GPUHR", "at least 1,000 GPUHR", or nothing. */
export const describeRange = (
  min: number | undefined,
  max: number | undefined,
  unit?: string | null,
) => {
  if (min !== undefined && max !== undefined) {
    return translate('{min} to {max}', {
      min: formatAmount(min),
      max: formatAmount(max, unit),
    });
  }
  if (min !== undefined) {
    return translate('at least {min}', { min: formatAmount(min, unit) });
  }
  if (max !== undefined) {
    return translate('at most {max}', { max: formatAmount(max, unit) });
  }
  return undefined;
};

/** How the call manager's bound reads: "Fixed: 10,000 GPUHR" when it fixes the amount. */
export const describeBound = (
  bound: OptionBound | undefined,
  unit?: string | null,
) => {
  if (!bound) return undefined;
  if (
    isFixed(bound) &&
    (bound.default === undefined || bound.default === bound.min)
  ) {
    return translate('Fixed: {amount}', {
      amount: formatAmount(fixedValue(bound), unit),
    });
  }
  const range = describeRange(bound.min, bound.max, unit);
  if (bound.default === undefined) return range;
  const byDefault = translate('{amount} by default', {
    amount: formatAmount(bound.default, unit),
  });
  return range ? `${byDefault}, ${range}` : byDefault;
};

/** What an applicant may enter: within the template's bounds and the offering's. */
export const amountError = (
  value: unknown,
  option: NumericOption,
  bound: OptionBound | undefined,
): string | undefined => {
  if (value === undefined || value === null || value === '') return undefined;
  const number = toNumber(value);
  if (number === undefined) return translate('Enter a number.');
  if (option.integer && !Number.isInteger(number)) {
    return translate('Enter a whole number.');
  }
  const low = Math.max(bound?.min ?? -Infinity, option.min ?? -Infinity);
  const high = Math.min(bound?.max ?? Infinity, option.max ?? Infinity);
  if (number < low || number > high) {
    return translate('Enter {range}.', {
      range: describeRange(
        Number.isFinite(low) ? low : undefined,
        Number.isFinite(high) ? high : undefined,
        option.unit,
      ),
    });
  }
  return undefined;
};

/** The bounds form values as the template's `option_bounds`: numbers only, empty ones dropped. */
export const boundsFromForm = (
  values: Record<string, Record<string, unknown>> | undefined,
  options: NumericOption[],
): OptionBounds => {
  const bounds: OptionBounds = {};
  for (const option of options) {
    const entered = values?.[option.name];
    if (!entered) continue;
    const bound: OptionBound = {};
    for (const key of BOUND_KEYS) {
      const number = toNumber(entered[key]);
      if (number !== undefined) bound[key] = number;
    }
    if (Object.keys(bound).length) bounds[option.name] = bound;
  }
  return bounds;
};

/**
 * Mistakes the editor can point out before saving. The backend checks the
 * same and more, and its refusal is shown as it comes.
 */
export const boundsErrors = (
  values: Record<string, Record<string, unknown>> | undefined,
  options: NumericOption[],
) => {
  const errors: Record<string, Record<string, string>> = {};
  for (const option of options) {
    const entered = values?.[option.name] ?? {};
    const optionErrors: Record<string, string> = {};
    const numbers: OptionBound = {};
    for (const key of BOUND_KEYS) {
      const value = entered[key];
      if (value === undefined || value === null || value === '') continue;
      const number = toNumber(value);
      if (number === undefined) {
        optionErrors[key] = translate('Enter a number.');
      } else if (option.integer && !Number.isInteger(number)) {
        optionErrors[key] = translate('Enter a whole number.');
      } else if (
        (option.min !== undefined && number < option.min) ||
        (option.max !== undefined && number > option.max)
      ) {
        optionErrors[key] = translate('The offering allows {range}.', {
          range: describeRange(option.min, option.max, option.unit),
        });
      } else {
        numbers[key] = number;
      }
    }
    if (
      numbers.min !== undefined &&
      numbers.max !== undefined &&
      numbers.min > numbers.max
    ) {
      optionErrors.max = translate('Max must not be less than min.');
    } else if (
      numbers.default !== undefined &&
      ((numbers.min !== undefined && numbers.default < numbers.min) ||
        (numbers.max !== undefined && numbers.default > numbers.max))
    ) {
      optionErrors.default = translate(
        'The default must lie within min and max.',
      );
    }
    if (Object.keys(optionErrors).length) errors[option.name] = optionErrors;
  }
  return errors;
};
