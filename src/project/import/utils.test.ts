import { describe, expect, it } from 'vitest';

import {
  generateTemplateData,
  importDate,
  orderAttributes,
  orderLimits,
} from './utils';

// An OpenPortal-Remote site: one usage-billed component, and the allocation
// its order form asks for.
const SITE = {
  name: 'Isambard-AI',
  components: [{ type: 'node', billing_type: 'usage' }],
  plans: [{ name: 'Default' }],
  attributes: {},
  options: {
    order: ['allocation'],
    options: {
      allocation: {
        type: 'integer',
        label: 'Allocation (GPUHR)',
        default: '10000',
      },
    },
  },
} as any;

describe('importing resources in bulk', () => {
  it('orders amounts only of components billed by limit', () => {
    expect(orderLimits({ node: '1' }, SITE)).toEqual({});
    expect(
      orderLimits(
        { cpu: '4', ram: '', node: '1' },
        {
          ...SITE,
          components: [
            { type: 'cpu', billing_type: 'limit' },
            { type: 'ram', billing_type: 'limit' },
            { type: 'node', billing_type: 'usage' },
          ],
        },
      ),
    ).toEqual({ cpu: '4' });
  });

  it('sends numeric options as numbers, and leaves out empty ones', () => {
    expect(
      orderAttributes(
        { name: 'Climate', allocation: '20000', description: '' },
        SITE,
      ),
    ).toEqual({ name: 'Climate', allocation: 20000 });
  });

  it('offers a column for what the order form asks, not for usage components', () => {
    const { fields, data } = generateTemplateData('c-1', SITE);
    expect(fields).toContain('allocation');
    expect(fields).not.toContain('node_limit');
    const resourceRow = data[1];
    expect(resourceRow[fields.indexOf('allocation')]).toBe('10000');
  });

  it('reads day-first dates, as spreadsheets save them', () => {
    expect(importDate('01/12/2026')).toBe('2026-12-01');
    expect(importDate('1.2.2027')).toBe('2027-02-01');
    expect(importDate('2026-12-31')).toBe('2026-12-31');
    expect(importDate('soon')).toBe('soon');
  });
});
