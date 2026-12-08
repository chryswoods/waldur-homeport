import { describe, expect, it } from 'vitest';

import { defaultAllocation } from './OpenPortalRemoteOrderForm';

const offering = (allocation?: object) =>
  ({
    options: {
      order: ['allocation'],
      options: allocation ? { allocation } : {},
    },
  }) as any;

describe('the order form’s allocation', () => {
  it('starts at the default of the site’s allocation input', () => {
    expect(
      defaultAllocation(offering({ type: 'integer', default: '10000' })),
    ).toBe(10000);
  });

  it('starts empty where the input has no default', () => {
    expect(defaultAllocation(offering({ type: 'integer' }))).toBeUndefined();
    expect(defaultAllocation(offering())).toBeUndefined();
    expect(defaultAllocation(undefined)).toBeUndefined();
  });
});
