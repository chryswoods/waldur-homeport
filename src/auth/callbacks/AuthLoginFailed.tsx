import Qs from 'qs';
import { FunctionComponent, ReactNode, useMemo } from 'react';

import { Link } from '@/core/Link';
import { getQueryString } from '@/core/utils';
import { translate } from '@/i18n';

// The text helpers below are ported from upstream (2090d2545). Upstream's
// backend now sends a failure code rather than text; until ours does, the
// message read from the URL is shown as text only.
const URL_PATTERN = /https?:\/\/[^\s<>"'`]+/gi;
const BIDI_CONTROLS = /[\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;
const TRAILING = new Set(['.', ',', ';', ':', '!', '?', '…', '。', '）']);
const CLOSERS: Record<string, string> = { ')': '(', ']': '[' };

const count = (text: string, char: string) => text.split(char).length - 1;

/** Drops sentence punctuation after a URL, keeping balanced closing brackets. */
const trimTrailing = (candidate: string): string => {
  let end = candidate.length;
  while (end > 0) {
    const char = candidate[end - 1];
    const opener = CLOSERS[char];
    const body = candidate.slice(0, end);
    if (
      TRAILING.has(char) ||
      (opener && count(body, char) > count(body, opener))
    ) {
      end -= 1;
    } else {
      break;
    }
  }
  return candidate.slice(0, end);
};

/** The URL as it will be linked, or null when it should stay text. */
const toLink = (candidate: string): string | null => {
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return null;
  }
  if (
    !['http:', 'https:'].includes(parsed.protocol) ||
    !parsed.hostname ||
    parsed.username ||
    parsed.password
  ) {
    return null;
  }
  // Shows the host in punycode, so a look-alike domain reads as what it is.
  return parsed.href;
};

/** Without bidi controls or long runs of blank lines. */
export const normalizeMessage = (message: string): string =>
  message
    .replace(BIDI_CONTROLS, '')
    .replace(/\r\n?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

/**
 * The message as text, with bare http(s) URLs turned into links whose visible
 * text is the URL itself. The query string is attacker-controllable, so no
 * HTML or markdown in it is interpreted: a crafted link could otherwise carry
 * its own label or utility classes and cover the page. URLs with credentials
 * stay text, since `https://trusted@evil.example` reads as the wrong host.
 */
export const linkifyMessage = (message: string): ReactNode[] => {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const match of message.matchAll(URL_PATTERN)) {
    const start = match.index;
    const candidate = trimTrailing(match[0]);
    const href = toLink(candidate);
    if (!href) {
      continue;
    }
    if (start > last) {
      parts.push(message.slice(last, start));
    }
    parts.push(
      <a key={start} href={href} target="_blank" rel="noopener noreferrer">
        {href}
      </a>,
    );
    last = start + candidate.length;
  }
  if (last < message.length) {
    parts.push(message.slice(last));
  }
  return parts;
};

export const AuthLoginFailed: FunctionComponent = () => {
  const message = Qs.parse(getQueryString())?.message;
  // The query string is attacker-controllable and Qs.parse can yield arrays or
  // objects, so only a plain string is shown, and only as text: no markdown or
  // HTML, so a link cannot carry its own label or cover the page.
  const content = useMemo(
    () =>
      typeof message === 'string'
        ? linkifyMessage(normalizeMessage(message))
        : null,
    [message],
  );

  return (
    <div className="middle-box text-center">
      <h3 className="app-title centered">{translate('Login failed')}</h3>
      {content?.length ? (
        <p
          className="mt-3"
          style={{ whiteSpace: 'pre-line' }}
          data-testid="login-failed-message"
        >
          {content}
        </p>
      ) : null}
      <p className="mt-3">
        <Link state="login"> &lt; {translate('Back to login')} </Link>
      </p>
    </div>
  );
};
