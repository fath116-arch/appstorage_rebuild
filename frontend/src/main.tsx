import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { initAppAutoUpdater } from './utils/appUpdater';

initAppAutoUpdater();

createRoot(document.getElementById('root')!).render(<App />);

// Tutup splash pembuka setelah aplikasi siap & minimal 1,3 detik supaya animasi shimmer tuntas
// sebelum masuk ke layar login; jika sesi aktif (data-skip-splash), langsung lewati.
const splash = document.getElementById('app-splash');
if (splash) {
  if (document.documentElement.hasAttribute('data-skip-splash')) {
    splash.remove();
  } else {
    const MIN_VISIBLE_MS = 1300;
    const minDelayPromise = new Promise<void>((resolve) => {
      const wait = Math.max(0, MIN_VISIBLE_MS - performance.now());
      window.setTimeout(resolve, wait);
    });
    const authReadyPromise = new Promise<void>((resolve) => {
      if ((window as Window & { __FIELDOPS_AUTH_READY?: boolean }).__FIELDOPS_AUTH_READY) {
        resolve();
        return;
      }
      const onReady = () => {
        window.removeEventListener('fieldops:auth-ready', onReady);
        resolve();
      };
      window.addEventListener('fieldops:auth-ready', onReady);
      // Pengaman agar splash tidak tertahan selamanya jika pemeriksaan sesi tertunda
      window.setTimeout(() => {
        window.removeEventListener('fieldops:auth-ready', onReady);
        resolve();
      }, 6000);
    });

    Promise.all([minDelayPromise, authReadyPromise]).then(() => {
      requestAnimationFrame(() => {
        splash.classList.add('is-hiding');
        window.setTimeout(() => splash.remove(), 500);
      });
    });
  }
}
