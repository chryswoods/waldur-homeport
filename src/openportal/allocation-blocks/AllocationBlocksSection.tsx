import { useQuery } from '@tanstack/react-query';
import { FC, useMemo, useState } from 'react';
import { Col, Row } from 'react-bootstrap';

import { Switch } from 'waldur-ui';

import { translate } from '@/i18n';

import { AllocationBlockCard } from './AllocationBlockCard';
import { allocationBlocksQuery } from './api';
import { blockStatus, sortBlocks } from './blocks';

/**
 * The organisation's allocation blocks on the dashboard, a card each: the
 * active ones, or every one with the switch. Hidden when it has none.
 */
export const AllocationBlocksSection: FC<{ customerUuid: string }> = ({
  customerUuid,
}) => {
  const { data: blocks } = useQuery(allocationBlocksQuery(customerUuid));
  const [showAll, setShowAll] = useState(false);
  const sorted = useMemo(
    () => sortBlocks(blocks ?? [], (block) => blockStatus(block)),
    [blocks],
  );
  if (!sorted.length) return null;
  const shown = showAll
    ? sorted
    : sorted.filter((block) => blockStatus(block) === 'active');
  const hidden = sorted.length - shown.length;
  return (
    <div className="mb-5" data-testid="allocation-blocks">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="mb-0 text-lg font-semibold">
          {translate('Allocation blocks')}
        </h2>
        {(hidden > 0 || showAll) && (
          <Switch
            checked={showAll}
            onCheckedChange={setShowAll}
            size="sm"
            label={translate('Show upcoming and ended blocks')}
          />
        )}
      </div>
      {shown.length ? (
        <Row>
          {shown.map((block) => (
            <Col key={block.uuid} md={6} sm={12} className="mb-5">
              <AllocationBlockCard block={block} />
            </Col>
          ))}
        </Row>
      ) : (
        <p className="text-gray-600">
          {translate(
            'No allocation block is active today. Show upcoming and ended blocks to see them.',
          )}
        </p>
      )}
    </div>
  );
};
