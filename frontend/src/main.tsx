import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { initAppAutoUpdater } from './utils/appUpdater';

initAppAutoUpdater();

createRoot(document.getElementById('root')!).render(<App />);

// Tutup splash pembuka setelah aplikasi tampil. Tampil minimal ±0,8 detik
// supaya animasi tidak berkedip; bila memuat sudah lama, langsung ditutup.
const splash = document.getElementById('app-splash');
if (splash) {
  if (document.documentElement.hasAttribute('data-skip-splash')) {
    splash.remove();
  } else {
    const MIN_VISIBLE_MS = 800;
    const wait = Math.max(0, MIN_VISIBLE_MS - performance.now());
    requestAnimationFrame(() => {
      window.setTimeout(() => {
        splash.classList.add('is-hiding');
        window.setTimeout(() => splash.remove(), 600);
      }, wait);
    });
  }
}
