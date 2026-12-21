import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/dm-sans';
import App from './App.jsx';
import './styles.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Ask the browser not to clear workout data under storage pressure (granted automatically for installed apps on most phones).
navigator.storage?.persist?.().catch(() => {});

// Offline support (production builds only). Some embedded viewers block service workers; that's fine.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
