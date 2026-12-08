import { FC } from 'react';
import { CallResourceTemplate } from 'waldur-js-client';

import { translate } from '@/i18n';
import { describeBound, readOptionBounds } from '@/proposals/optionBounds';
import { Field } from '@/resource/summary';
import { ExpandableContainer } from '@/table/ExpandableContainer';

interface OwnProps {
  row: CallResourceTemplate;
}

export const ResourceTemplateExpandableRow: FC<OwnProps> = ({ row }) => (
  <ExpandableContainer asTable>
    {Object.entries(readOptionBounds(row.option_bounds)).map(
      ([name, bound]) => (
        <Field
          key={name}
          label={translate('Applicants request {option}', { option: name })}
          value={describeBound(bound)}
        />
      ),
    )}

    <Field
      label={translate('Termination date')}
      value={(row.attributes as any).end_date}
    />

    <Field label={translate('Description')} value={row.description} />

    <Field
      label={translate('Additional information')}
      value={(row.attributes as any).additional_info}
    />
  </ExpandableContainer>
);
