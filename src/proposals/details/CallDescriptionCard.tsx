import { Fragment } from 'react';
import { Card } from 'react-bootstrap';

import { SafeMarkdown } from '@/core/SafeMarkdown';
import { translate } from '@/i18n';

import { Call } from '../types';

import { CallDetailsFields } from './CallDetailsFields';

interface CallDescriptionCardProps {
  call: Call;
}

/** `<CallDetailsFields></CallDetailsFields>` or `<CallDetailsFields />`. */
const DETAILS_PLACEHOLDER =
  /<CallDetailsFields\s*(?:\/>|>\s*<\/CallDetailsFields>)/i;

/**
 * The description is authored by call managers and shown on a public page, so
 * it goes through the shared sanitizer: raw HTML keeps only allowlisted tags
 * and attributes, never class or style. The details placeholder is split out
 * and rendered as a component between the sanitized parts.
 *
 * Ported from upstream 252ae2fc4.
 */
export const CallDescriptionCard = ({ call }: CallDescriptionCardProps) => {
  const parts = (call.description || '').split(DETAILS_PLACEHOLDER);
  const showDetailsOnly = !call.description;

  return (
    <Card className="card-bordered">
      <Card.Header>
        <Card.Title>
          <h3>{translate('Description')}</h3>
        </Card.Title>
      </Card.Header>
      <Card.Body>
        {showDetailsOnly ? (
          <CallDetailsFields call={call} />
        ) : (
          parts.map((part, index) => (
            <Fragment key={index}>
              {index > 0 && <CallDetailsFields call={call} />}
              {part.trim() && <SafeMarkdown text={part} />}
            </Fragment>
          ))
        )}
      </Card.Body>
    </Card>
  );
};
