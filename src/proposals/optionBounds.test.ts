import { describe, expect, it } from 'vitest';

import {
  amountError,
  boundsErrors,
  boundsFromForm,
  describeBound,
  numericOptions,
  readOptionBounds,
} from './optionBounds';

const OPTIONS = {
  order: ['allocation', 'name', 'budget'],
  options: {
    allocation: {
      type: 'integer' as const,
      label: 'Allocation (GPUHR)',
      min: 100,
      max: 50000,
    },
    name: { type: 'string' as const, label: 'Name' },
    budget: { type: 'money' as const, label: 'Budget' },
  },
};
const [ALLOCATION, BUDGET] = numericOptions(OPTIONS);

describe('bounds on what applicants request', () => {
  it('offers the integer and money options, with the unit their label names', () => {
    expect(numericOptions(OPTIONS)).toEqual([
      {
        name: 'allocation',
        label: 'Allocation',
        unit: 'GPUHR',
        integer: true,
        min: 100,
        max: 50000,
      },
      {
        name: 'budget',
        label: 'Budget',
        unit: null,
        integer: false,
        min: undefined,
        max: undefined,
      },
    ]);
    expect(BUDGET.name).toBe('budget');
  });

  it('reads stored bounds as numbers, dropping what is not one', () => {
    expect(
      readOptionBounds({
        allocation: { default: '10000', min: 1000, max: 'lots' },
        broken: 'yes',
        empty: {},
      }),
    ).toEqual({ allocation: { default: 10000, min: 1000 } });
    expect(readOptionBounds(undefined)).toEqual({});
  });

  it('says when the bound fixes the amount', () => {
    expect(
      describeBound({ default: 10000, min: 10000, max: 10000 }, 'GPUHR'),
    ).toBe('Fixed: 10,000 GPUHR');
    expect(
      describeBound({ default: 10000, min: 1000, max: 20000 }, 'GPUHR'),
    ).toBe('10,000 GPUHR by default, 1,000 to 20,000 GPUHR');
    expect(describeBound({ min: 1000 }, 'GPUHR')).toBe('at least 1,000 GPUHR');
  });

  it('keeps what the applicant enters within the bounds and the offering', () => {
    const bound = { default: 10000, min: 1000, max: 20000 };
    expect(amountError(15000, ALLOCATION, bound)).toBeUndefined();
    expect(amountError('', ALLOCATION, bound)).toBeUndefined();
    expect(amountError(25000, ALLOCATION, bound)).toBe(
      'Enter 1,000 to 20,000 GPUHR.',
    );
    expect(amountError(1500.5, ALLOCATION, bound)).toBe(
      'Enter a whole number.',
    );
    // Unbounded above by the template: the offering's max applies.
    expect(amountError(60000, ALLOCATION, { min: 1000 })).toBe(
      'Enter 1,000 to 50,000 GPUHR.',
    );
  });

  it('saves only the bounds entered, as numbers', () => {
    expect(
      boundsFromForm(
        {
          allocation: { default: '10000', min: '', max: 20000 },
          budget: {},
          gone: { min: 1 },
        },
        [ALLOCATION, BUDGET],
      ),
    ).toEqual({ allocation: { default: 10000, max: 20000 } });
  });

  it('points out bounds the backend would refuse', () => {
    expect(
      boundsErrors({ allocation: { default: 500, min: 1000, max: 20000 } }, [
        ALLOCATION,
      ]),
    ).toEqual({
      allocation: { default: 'The default must lie within min and max.' },
    });
    expect(
      boundsErrors({ allocation: { min: 3000, max: 2000 } }, [ALLOCATION]),
    ).toEqual({ allocation: { max: 'Max must not be less than min.' } });
    expect(
      boundsErrors({ allocation: { max: 60000, min: 10.5 } }, [ALLOCATION]),
    ).toEqual({
      allocation: {
        min: 'Enter a whole number.',
        max: 'The offering allows 100 to 50,000 GPUHR.',
      },
    });
    expect(
      boundsErrors({ allocation: { default: 1000 } }, [ALLOCATION]),
    ).toEqual({});
  });
});
