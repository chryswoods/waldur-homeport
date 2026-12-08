import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Form } from 'react-final-form';
import { describe, expect, it, vi } from 'vitest';

import { numericOptions } from '@/proposals/optionBounds';
import { renderWithProviders } from '@/test/harness';

import { attributesRefusal, changedTemplateRequests } from '../utils';

import { amountsFromForm, TemplateAmount } from './ResourceRequestTemplates';

const TEMPLATE = { uuid: 'a1', url: 'http://x/templates/a1/' } as any;
const OTHER = { uuid: 'b2', url: 'http://x/templates/b2/' } as any;

describe('amounts an applicant requests through templates', () => {
  it('reads the entered amounts as numbers, by template', () => {
    expect(
      amountsFromForm(
        { amounts: { t_a1: { allocation: '15000', budget: '' } } },
        [TEMPLATE, OTHER],
      ),
    ).toEqual({ a1: { allocation: 15000 } });
  });

  it('finds the kept requests whose amounts changed', () => {
    const saved = {
      uuid: 'r1',
      call_resource_template: TEMPLATE.url,
      attributes: { allocation: 10000 },
    } as any;
    expect(
      changedTemplateRequests([TEMPLATE], [saved], {
        a1: { allocation: 10000 },
      }),
    ).toEqual([]);
    expect(
      changedTemplateRequests([TEMPLATE], [saved], {
        a1: { allocation: 12000 },
      }),
    ).toEqual([{ template: TEMPLATE, resource: saved }]);
  });

  it('takes the backend’s refusal of the attributes as it comes', () => {
    expect(
      attributesRefusal({
        status: 400,
        attributes: [
          "The value of 'allocation' is 25,000, but this template allows no more than 20,000.",
        ],
      }),
    ).toBe(
      "The value of 'allocation' is 25,000, but this template allows no more than 20,000.",
    );
    expect(attributesRefusal({ status: 400, detail: 'Nope' })).toBeUndefined();
  });
});

const [ALLOCATION] = numericOptions({
  order: ['allocation'],
  options: {
    allocation: { type: 'integer', label: 'Allocation (GPUHR)', max: 50000 },
  },
});

const renderAmount = (bound, selected = true) =>
  renderWithProviders(
    <Form
      onSubmit={vi.fn()}
      initialValues={{ amounts: { t_a1: { allocation: bound.default } } }}
      render={() => (
        <TemplateAmount
          template={{ ...TEMPLATE, name: 'Standard' }}
          option={ALLOCATION}
          bound={bound}
          selected={selected}
        />
      )}
    />,
  );

describe('the amount asked of a template', () => {
  it('starts at the default, and takes only what the bounds allow', async () => {
    const user = userEvent.setup();
    renderAmount({ default: 10000, min: 1000, max: 20000 });
    const input = screen.getByLabelText('Allocation for Standard');
    expect(input).toHaveValue(10000);
    expect(input).toHaveAttribute('min', '1000');
    expect(input).toHaveAttribute('max', '20000');
    await user.clear(input);
    await user.type(input, '25000');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Enter 1,000 to 20,000 GPUHR.',
    );
    // Leaving the field brings it back within the bounds.
    await user.tab();
    expect(input).toHaveValue(20000);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows a fixed amount read-only', () => {
    renderAmount({ default: 10000, min: 10000, max: 10000 });
    expect(screen.getByTestId('template-amount-fixed')).toHaveTextContent(
      'Fixed: 10,000 GPUHR',
    );
    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument();
  });

  it('describes the bounds until the template is picked', () => {
    renderAmount({ default: 10000, min: 1000, max: 20000 }, false);
    expect(
      screen.getByText('10,000 GPUHR by default, 1,000 to 20,000 GPUHR'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument();
  });
});
