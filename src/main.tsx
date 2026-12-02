import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import { applyCachedAppearance } from './utils/appAppearance';
import { restoreDeviceIdFromVault } from './utils/deviceIdentity';

applyCachedAppearance();
void restoreDeviceIdFromVault();

if ('serviceWorker' in navigator) {
  try {
    registerSW({ immediate: true });
  } catch {
    // Ignore SW registration failures in restricted contexts
  }
}

createRoot(document.getElementById('root')!).render(<App />);
