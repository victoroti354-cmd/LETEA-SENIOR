'use client';

import { useSyncExternalStore } from 'react';

const pathnameChangeEvent = 'lettea-pathname-change';
type PortalWindow = Window & { __letteaPathnameHistoryPatched?: boolean };

function getPathname() {
  return window.location.pathname;
}

function getServerPathname() {
  return '';
}

function getSearch() {
  return window.location.search;
}

function subscribeToPathname(onChange: () => void) {
  const portalWindow = window as PortalWindow;
  const { history } = window;

  if (!portalWindow.__letteaPathnameHistoryPatched) {
    const originalPushState = history.pushState;
    const originalReplaceState = history.replaceState;

    history.pushState = function (data, unused, url) {
      originalPushState.call(history, data, unused, url);
      queueMicrotask(() => window.dispatchEvent(new Event(pathnameChangeEvent)));
    };
    history.replaceState = function (data, unused, url) {
      originalReplaceState.call(history, data, unused, url);
      queueMicrotask(() => window.dispatchEvent(new Event(pathnameChangeEvent)));
    };
    portalWindow.__letteaPathnameHistoryPatched = true;
  }

  window.addEventListener('popstate', onChange);
  window.addEventListener(pathnameChangeEvent, onChange);
  return () => {
    window.removeEventListener('popstate', onChange);
    window.removeEventListener(pathnameChangeEvent, onChange);
  };
}

export function useBrowserPathname() {
  return useSyncExternalStore(subscribeToPathname, getPathname, getServerPathname);
}

export function useBrowserSearch() {
  return useSyncExternalStore(subscribeToPathname, getSearch, getServerPathname);
}
