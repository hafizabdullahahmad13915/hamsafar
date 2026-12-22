/**
 * HumSafar PWA Service Worker Registration & Android Install Prompt Handler
 */

let deferredPrompt: any = null;

export function registerServiceWorker() {
  if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('/sw.js')
        .then((registration) => {
          console.log('[HumSafar PWA] Service Worker registered successfully:', registration.scope);

          registration.onupdatefound = () => {
            const installingWorker = registration.installing;
            if (installingWorker) {
              installingWorker.onstatechange = () => {
                if (installingWorker.state === 'installed') {
                  if (navigator.serviceWorker.controller) {
                    console.log('[HumSafar PWA] New content available; please refresh.');
                  } else {
                    console.log('[HumSafar PWA] Content cached for offline use.');
                  }
                }
              };
            }
          };
        })
        .catch((error) => {
          console.warn('[HumSafar PWA] Service Worker registration failed:', error);
        });
    });

    // Capture Android beforeinstallprompt event
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredPrompt = e;
      window.dispatchEvent(new CustomEvent('pwa-install-ready'));
      console.log('[HumSafar PWA] Android Install Prompt captured.');
    });

    window.addEventListener('appinstalled', () => {
      deferredPrompt = null;
      console.log('[HumSafar PWA] HumSafar successfully installed on Android/device!');
    });
  }
}

export async function promptPwaInstall(): Promise<boolean> {
  if (deferredPrompt) {
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    deferredPrompt = null;
    return outcome === 'accepted';
  }
  return false;
}

export function isPwaInstallable(): boolean {
  return Boolean(deferredPrompt);
}
