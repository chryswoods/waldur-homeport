import classNames from 'classnames';
import { FC, useCallback } from 'react';
import { Form, FormControlProps } from 'react-bootstrap';
import { FieldRenderProps } from 'react-final-form';

import { CharacterCount } from './CharacterCount';

// ── Base (Pure UI) ──────────────────────────────────────

interface BaseTextFieldProps extends FormControlProps {
  rows?: number;
  solid?: boolean;
}

export const BaseTextField: FC<BaseTextFieldProps> = ({
  rows = 5,
  solid,
  className,
  isInvalid,
  ...rest
}) => {
  const storeScroll = useCallback((e) => {
    const target = (e.target || e.currentTarget) as HTMLTextAreaElement;
    target.dataset.scroll = String(target.scrollTop);
  }, []);

  return (
    <Form.Control
      isInvalid={isInvalid}
      as="textarea"
      className={classNames(solid && 'form-control-solid', className)}
      placeholder="  "
      onScroll={storeScroll}
      rows={rows}
      {...rest}
    />
  );
};

// ── Field Adapter ───────────────────────────────────────

export interface TextFieldProps extends Omit<
  BaseTextFieldProps,
  'value' | 'onChange' | 'onBlur' | 'onFocus' | 'name'
> {
  input: FieldRenderProps<any>['input'];
  meta: FieldRenderProps<any>['meta'];
  /** Shows `n / max` under the control, and stops typing at the limit (the
   * browser's maxLength). Pair it with a validator too, as upstream does,
   * so a value over the limit is refused in the open should the stop go. */
  maxCharacters?: number;
  /** Shows the length alone, for a field with no limit. */
  showCharacterCount?: boolean;
}

export const TextField: FC<TextFieldProps> = ({
  input,
  meta,
  maxCharacters,
  showCharacterCount,
  ...rest
}) => (
  <>
    <BaseTextField
      isInvalid={meta.touched && meta.error}
      maxLength={maxCharacters}
      {...rest}
      {...input}
    />
    {(maxCharacters !== undefined || showCharacterCount) && (
      <CharacterCount
        value={input.value}
        max={maxCharacters}
        pristine={meta.pristine}
      />
    )}
  </>
);
