import { captureMessage } from '@sentry/react';

import { router } from '@/router';

/*
 * A diagnostic for navigation that "sticks" in Safari: the address bar moves
 * to the destination but the page keeps showing the old view, and every later
 * click is stuck the same way until a reload. After each navigation it checks
 * that some view is showing the state the router is in. If none is, it logs
 * what each view shows, asks the router to sync its views again, and reports
 * whether that recovered the page, to the console and to Sentry.
 */

interface ViewDeclLike {
  $context?: { name?: string };
  $uiViewName?: string;
}
interface UIViewLike {
  fqn: string;
  config?: { viewDecl?: ViewDeclLike };
}
interface ViewConfigLike {
  viewDecl?: ViewDeclLike;
}

export interface StaleViews {
  state: string;
  /** Each view, and the state it shows. */
  views: string[];
  /** The views the router wants shown. */
  active: string[];
}

const stateOf = (decl?: ViewDeclLike) => decl?.$context?.name;

/** What is wrong, or null when the current state is on the page. */
export const findStaleViews = (
  state: string,
  uiViews: UIViewLike[],
  configs: ViewConfigLike[],
): StaleViews | null => {
  // A state with no view of its own has nothing to show.
  if (!configs.some((config) => stateOf(config.viewDecl) === state)) {
    return null;
  }
  if (uiViews.some((view) => stateOf(view.config?.viewDecl) === state)) {
    return null;
  }
  return {
    state,
    views: uiViews.map(
      (view) => `${view.fqn} → ${stateOf(view.config?.viewDecl) ?? 'empty'}`,
    ),
    active: configs.map(
      (config) =>
        `${stateOf(config.viewDecl)} @ ${config.viewDecl?.$uiViewName}`,
    ),
  };
};

/** Long enough for a lazily loaded page to have rendered. */
export const CHECK_AFTER_MS = 2000;

const pluginApi = () =>
  (router.viewService as any)._pluginapi as {
    _registeredUIViews(): UIViewLike[];
    _activeViewConfigs(): ViewConfigLike[];
  };

const staleNow = (state: string) => {
  // Another navigation is under way, or this one has been left: not stuck.
  if (router.globals.transition || router.globals.current?.name !== state) {
    return null;
  }
  const api = pluginApi();
  return findStaleViews(
    state,
    api._registeredUIViews(),
    api._activeViewConfigs(),
  );
};

/** Checks, after the page has had time to render, that it shows `state`. */
export const checkViewsShow = (state: string) => {
  setTimeout(() => {
    const stale = staleNow(state);
    if (!stale) return;
    router.viewService.sync();
    setTimeout(() => {
      const recovered = !staleNow(state);
      // eslint-disable-next-line no-console
      console.warn(
        `The page did not change to ${state} after navigating; syncing the views again ${recovered ? 'recovered it' : 'did not recover it'}.`,
        stale,
      );
      captureMessage('Page did not change after navigation', {
        level: 'warning',
        extra: { ...stale, recovered, userAgent: navigator.userAgent },
      });
    }, CHECK_AFTER_MS);
  }, CHECK_AFTER_MS);
};
