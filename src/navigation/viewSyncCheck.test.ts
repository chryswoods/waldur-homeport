import { captureMessage } from '@sentry/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { router } from '@/router';

import {
  CHECK_AFTER_MS,
  checkViewsShow,
  findStaleViews,
} from './viewSyncCheck';

vi.mock('@sentry/react', () => ({ captureMessage: vi.fn() }));

const config = (state: string, view = '$default') => ({
  viewDecl: { $context: { name: state }, $uiViewName: view },
});
const uiView = (fqn: string, state?: string) => ({
  fqn,
  config: state ? config(state) : undefined,
});

describe('finding a page left behind by a navigation', () => {
  it('is content when a view shows the current state', () => {
    expect(
      findStaleViews(
        'dashboard',
        [
          uiView('$default', 'organization'),
          uiView('$default.$default', 'dashboard'),
        ],
        [config('organization'), config('dashboard')],
      ),
    ).toBeNull();
  });

  it('reports what each view shows when none shows the current state', () => {
    expect(
      findStaleViews(
        'dashboard',
        [
          uiView('$default', 'organization'),
          uiView('$default.$default', 'remote-projects'),
        ],
        [config('organization'), config('dashboard')],
      ),
    ).toEqual({
      state: 'dashboard',
      views: ['$default → organization', '$default.$default → remote-projects'],
      active: ['organization @ $default', 'dashboard @ $default'],
    });
  });

  it('expects nothing of a state without a view', () => {
    expect(
      findStaleViews('redirect', [uiView('$default', 'organization')], []),
    ).toBeNull();
  });
});

describe('checking after a navigation', () => {
  let views;
  const api = () => ({
    _registeredUIViews: () => views,
    _activeViewConfigs: () => [config('organization'), config('dashboard')],
  });

  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    (router as any).viewService = { _pluginapi: api(), sync: vi.fn() };
    (router.globals as any).current = { name: 'dashboard' };
    delete (router.globals as any).transition;
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.mocked(captureMessage).mockClear();
  });

  it('resyncs a stuck page and reports whether that recovered it', () => {
    views = [
      uiView('$default', 'organization'),
      uiView('$default.$default', 'remote-projects'),
    ];
    vi.mocked(router.viewService.sync).mockImplementation(() => {
      views = [
        uiView('$default', 'organization'),
        uiView('$default.$default', 'dashboard'),
      ];
    });
    checkViewsShow('dashboard');
    vi.advanceTimersByTime(CHECK_AFTER_MS * 2);
    expect(router.viewService.sync).toHaveBeenCalled();
    expect(captureMessage).toHaveBeenCalledWith(
      'Page did not change after navigation',
      expect.objectContaining({
        extra: expect.objectContaining({ state: 'dashboard', recovered: true }),
      }),
    );
  });

  it('stays quiet when the page shows the state, or the user moved on', () => {
    views = [
      uiView('$default', 'organization'),
      uiView('$default.$default', 'dashboard'),
    ];
    checkViewsShow('dashboard');
    vi.advanceTimersByTime(CHECK_AFTER_MS * 2);
    views = [uiView('$default.$default', 'remote-projects')];
    (router.globals as any).transition = {};
    checkViewsShow('dashboard');
    vi.advanceTimersByTime(CHECK_AFTER_MS * 2);
    expect(router.viewService.sync).not.toHaveBeenCalled();
    expect(captureMessage).not.toHaveBeenCalled();
  });
});
