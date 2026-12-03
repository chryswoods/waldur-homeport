import classNames from 'classnames';
import { FC } from 'react';

import { BaseButton } from 'waldur-ui';

import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';

import {
  AllocatorContact,
  barView,
  BarSegment,
  PaceStage,
  SpendBarModel,
  spendSummary,
} from './spendBar';
import { SpendDetailsDialog } from './SpendDetailsDialog';

// The current chunk's empty part, by pace; and the sentence's colour.
const SHADE: Record<PaceStage, string> = {
  quiet: 'bg-gray-200',
  warning: 'bg-warning-100',
  danger: 'bg-error-100',
};
const TONE: Record<PaceStage, string> = {
  quiet: undefined,
  warning: 'text-warning-700',
  danger: 'text-error-700',
};

// What a period lost, drawn as it is in the usage reports' forfeit grey.
const HATCH = {
  backgroundImage:
    'repeating-linear-gradient(135deg, #8a8f98 0 4px, #b9bdc4 4px 8px)',
};

const Chunk: FC<{ segment: BarSegment }> = ({ segment }) => (
  <div
    className={classNames(
      'relative h-full overflow-hidden rounded',
      segment.current ? SHADE[segment.stage] : 'bg-gray-200',
      segment.current && 'ring-2 ring-inset ring-brand-600',
    )}
    style={{ flex: `${segment.width} 1 0` }}
    data-testid="spend-bar-chunk"
  >
    <div
      className="absolute inset-y-0 left-0 bg-brand-600"
      style={{ width: `${segment.filled}%` }}
    />
    {segment.forfeited > 0 && (
      <div
        className="absolute inset-y-0"
        style={{
          ...HATCH,
          left: `${segment.filled}%`,
          width: `${segment.forfeited}%`,
        }}
        data-testid="spend-bar-forfeit"
      />
    )}
  </div>
);

/**
 * The allocation bar split into the spend profile's periods: each chunk is
 * a period's share of the award, filled left to right with what has been
 * charged, a forfeit hatched at the end of the period that ended short, and
 * a line for today. Each period's end date sits under its boundary.
 */
export const SpendProfileBarChart: FC<{ model: SpendBarModel }> = ({
  model,
}) => {
  const view = barView(model);
  if (!view) return null;
  let at = 0;
  const labels = view.segments.map((segment, i) => {
    at += segment.width;
    const last = i === view.segments.length - 1;
    return segment.label
      ? { text: segment.label, at: last ? 100 : at, last }
      : null;
  });
  return (
    <div className="mt-2" data-testid="spend-bar">
      <div className="relative flex h-3 gap-[3px]" aria-hidden="true">
        {view.segments.map((segment, i) => (
          <Chunk key={i} segment={segment} />
        ))}
        {view.today !== null && (
          <div
            className="absolute -inset-y-1 w-0.5 rounded-sm bg-gray-900"
            style={{ left: `${view.today}%` }}
          />
        )}
      </div>
      <div className="relative mt-1 h-4 text-xs text-gray-500">
        {labels.map((label, i) =>
          label ? (
            <span
              key={i}
              className="absolute whitespace-nowrap"
              style={{
                left: `${label.at}%`,
                transform: label.last
                  ? 'translateX(-100%)'
                  : 'translateX(-50%)',
              }}
            >
              {label.text}
            </span>
          ) : null,
        )}
      </div>
    </div>
  );
};

/**
 * The current period in a sentence, coloured by what needs attention, with
 * the details a click away.
 */
export const SpendProfileSummary: FC<{
  model: SpendBarModel;
  contact: AllocatorContact;
}> = ({ model, contact }) => {
  const { openDialog } = useModal();
  const summary = spendSummary(model);
  return (
    <div
      className="flex items-start justify-between gap-3 border-t border-gray-200 pt-3"
      data-testid="spend-summary"
    >
      <div className="flex flex-col gap-1 text-sm">
        {summary.message && (
          <span className={classNames('font-semibold', TONE[summary.stage])}>
            {summary.message}
          </span>
        )}
        {summary.notes.map((note) => (
          <span key={note} className="text-gray-600">
            {note}
          </span>
        ))}
      </div>
      <BaseButton
        variant="text-primary"
        size="sm"
        label={translate('Details')}
        onClick={() =>
          openDialog(SpendDetailsDialog, {
            resolve: { model, contact },
            size: 'lg',
          })
        }
      />
    </div>
  );
};
