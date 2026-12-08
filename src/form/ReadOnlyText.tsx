import classNames from 'classnames';
import { FC } from 'react';

import { renderFieldOrDash } from '@/table/utils';

/**
 * A read-only text value that reads like a filled-in field but wraps and
 * grows with its text: a single-line input cuts a long title or summary off,
 * and a fixed-height textarea makes a reviewer scroll inside a small box.
 * Line breaks the author typed are kept.
 */
export const ReadOnlyText: FC<{
  value?: string | null;
  className?: string;
}> = ({ value, className }) => (
  <div
    className={classNames(
      'form-control form-control-solid h-auto whitespace-pre-wrap text-break',
      className,
    )}
    data-testid="read-only-text"
  >
    {value ? value : renderFieldOrDash(null)}
  </div>
);
