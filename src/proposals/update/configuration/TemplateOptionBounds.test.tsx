import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Form } from 'react-final-form';
import { describe, expect, it, vi } from 'vitest';

import { numericOptions } from '@/proposals/optionBounds';
import { renderWithProviders } from '@/test/harness';

import { boundsRefusal } from './ResourceTemplateFormDialog';
import { TemplateOptionBounds } from './TemplateOptionBounds';

const OPTIONS = numericOptions({
  order: ['allocation'],
  options: {
    allocation: {
      type: 'integer',
      label: 'Allocation (GPUHR)',
      min: 100,
      max: 50000,
    },
  },
});

const renderBounds = (
  initialValues = {},
  onSubmit: (values: object) => unknown = vi.fn(),
) =>
  renderWithProviders(
    <Form
      onSubmit={onSubmit}
      initialValues={initialValues}
      render={({ handleSubmit }) => (
        <form onSubmit={handleSubmit}>
          <TemplateOptionBounds options={OPTIONS} />
          <button type="submit">Save</button>
        </form>
      )}
    />,
  );

describe('the template editor’s bounds', () => {
  it('asks for a default, min and max, with the offering’s own limits as a hint', () => {
    renderBounds();
    const section = screen.getByTestId('option-bounds-allocation');
    expect(section).toHaveTextContent('Allocation (GPUHR)');
    expect(section).toHaveTextContent(
      'The offering allows 100 to 50,000 GPUHR.',
    );
    expect(screen.getByLabelText('Default')).toBeInTheDocument();
    expect(screen.getByLabelText('Min')).toBeInTheDocument();
    expect(screen.getByLabelText('Max')).toBeInTheDocument();
  });

  it('shows a fixed amount as fixed', () => {
    renderBounds({
      option_bounds: {
        allocation: { default: 10000, min: 10000, max: 10000 },
      },
    });
    expect(screen.getByTestId('option-bounds-summary')).toHaveTextContent(
      'Fixed: 10,000 GPUHR',
    );
  });

  it('shows the backend’s refusal as it comes', async () => {
    const user = userEvent.setup();
    renderBounds({}, () => ({
      option_bounds: boundsRefusal({
        status: 400,
        option_bounds: [
          "The default of 'allocation' is 60,000, but HPC allows no more than 50,000.",
        ],
      }),
    }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByTestId('option-bounds-error')).toHaveTextContent(
      "The default of 'allocation' is 60,000, but HPC allows no more than 50,000.",
    );
  });
});
