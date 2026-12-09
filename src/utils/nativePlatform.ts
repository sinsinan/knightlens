import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';

let shellInitialized = false;

export function isNativePlatform(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function isJsonApiResponse(res: Response): boolean {
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  return ct.includes('application/json');
}

export async function tryDiskJsonApi<T>(
  url: string,
  init?: RequestInit,
): Promise<T | null> {
  if (isNativePlatform()) {
    return null;
  }
  try {
    const res = await fetch(url, init);
    if (!res.ok || !isJsonApiResponse(res)) {
      return null;
    }
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function initNativeShell(): Promise<void> {
  if (shellInitialized || !isNativePlatform()) return;
  shellInitialized = true;

  try {
    await StatusBar.setStyle({ style: Style.Dark });
    if (Capacitor.getPlatform() === 'android') {
      await StatusBar.setBackgroundColor({ color: '#12100e' });
    }
  } catch {
    // Ignore status bar errors on unsupported platforms
  }

  try {
    await CapApp.addListener('backButton', ({ canGoBack }) => {
      if (canGoBack && window.history.length > 1) {
        window.history.back();
      } else {
        CapApp.exitApp();
      }
    });
  } catch {
    // Ignore backButton listener registration errors outside native runtime
  }
}
