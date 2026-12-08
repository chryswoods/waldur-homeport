import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Form } from 'react-final-form';
import { describe, expect, it } from 'vitest';

import { countCharacters } from '@/core/validators';

import { CharacterCount } from './CharacterCount';
import { ReadOnlyText } from './ReadOnlyText';

import { StringGroup, TextGroup } from './index';

describe('counting characters', () => {
  it('counts as the backend does, an emoji as one', () => {
    expect(countCharacters('abc')).toBe(3);
    expect(countCharacters('a😀b')).toBe(3);
    expect(countCharacters(undefined)).toBe(0);
  });

  it('shows n / max, red only when the user has gone over', () => {
    const { rerender } = render(<CharacterCount value="abcd" max={5} />);
    expect(screen.getByTestId('character-count')).toHaveTextContent('4 / 5');
    expect(screen.getByTestId('character-count')).toHaveClass('text-muted');
    rerender(<CharacterCount value="abcdef" max={5} />);
    expect(screen.getByTestId('character-count')).toHaveClass('text-danger');
    // Stored over the limit before it existed: not the user's doing.
    rerender(<CharacterCount value="abcdef" max={5} pristine />);
    expect(screen.getByTestId('character-count')).toHaveClass('text-muted');
  });
});

describe('a field with a character limit', () => {
  const renderField = (Group, initial = '') =>
    render(
      <Form onSubmit={() => undefined} initialValues={{ text: initial }}>
        {() => <Group name="text" label="Text" maxCharacters={10} />}
      </Form>,
    );

  it('counts down as you type and stops at the limit', async () => {
    renderField(TextGroup);
    const box = screen.getByRole('textbox');
    expect(box).toHaveAttribute('maxLength', '10');
    await userEvent.type(box, 'Hello world, again');
    expect(box).toHaveValue('Hello worl');
    expect(screen.getByTestId('character-count')).toHaveTextContent('10 / 10');
  });

  it('stops a single-line field at its limit too', async () => {
    renderField(StringGroup);
    const box = screen.getByRole('textbox');
    await userEvent.type(box, 'A very long title');
    expect(box).toHaveValue('A very lon');
    expect(screen.getByTestId('character-count')).toHaveTextContent('10 / 10');
  });
});

describe('read-only text', () => {
  it('keeps the whole text and its line breaks, and a dash when empty', () => {
    const { rerender } = render(
      <ReadOnlyText value={'First line\nSecond line'} />,
    );
    const text = screen.getByTestId('read-only-text');
    expect(text.textContent).toBe('First line\nSecond line');
    expect(text).toHaveClass('whitespace-pre-wrap');
    rerender(<ReadOnlyText value="" />);
    expect(screen.getByTestId('read-only-text')).toHaveTextContent('—');
  });
});
