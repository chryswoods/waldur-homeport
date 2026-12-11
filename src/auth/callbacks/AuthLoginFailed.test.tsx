import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthLoginFailed } from './AuthLoginFailed';

const { getQueryStringMock } = vi.hoisted(() => ({
  getQueryStringMock: vi.fn(),
}));

vi.mock('@/core/utils', () => ({
  getQueryString: getQueryStringMock,
}));

vi.mock('@/core/Link', () => ({
  Link: ({ children }) => <span>{children}</span>,
}));

describe('AuthLoginFailed', () => {
  beforeEach(() => {
    getQueryStringMock.mockReset();
  });

  it('renders URLs in the message as clickable links', () => {
    getQueryStringMock.mockReturnValue(
      'message=Apply at https://access.example.eu/ for access.',
    );
    render(<AuthLoginFailed />);
    const link = screen.getByRole('link', {
      name: 'https://access.example.eu/',
    });
    expect(link.getAttribute('href')).toBe('https://access.example.eu/');
  });

  it('shows no message block when none is provided', () => {
    getQueryStringMock.mockReturnValue('');
    render(<AuthLoginFailed />);
    expect(screen.queryByTestId('login-failed-message')).toBeNull();
  });

  it('renders nothing when the message is not a string (array/object query)', () => {
    getQueryStringMock.mockReturnValue('message=a&message=b');
    render(<AuthLoginFailed />);
    expect(screen.queryByTestId('login-failed-message')).toBeNull();
  });

  // A crafted link could carry its own label, or utility classes to cover
  // the page: neither markdown nor HTML is interpreted.
  it('shows markdown and HTML as text, and a link only as its own address', () => {
    getQueryStringMock.mockReturnValue(
      `message=${encodeURIComponent(
        'Sign in again at [the portal](https://evil.example/login) <a class="fixed inset-0" href="https://evil.example/">here</a>',
      )}`,
    );
    render(<AuthLoginFailed />);
    const message = screen.getByTestId('login-failed-message');
    expect(message).toHaveTextContent('[the portal](');
    expect(message).toHaveTextContent('<a class="fixed inset-0"');
    for (const link of screen.getAllByRole('link')) {
      expect(link).toHaveTextContent(link.getAttribute('href'));
      expect(link.hasAttribute('class')).toBe(false);
    }
  });
});
