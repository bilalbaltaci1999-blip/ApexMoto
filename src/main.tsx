import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

// Register PWA service worker safely with auto-update behavior
registerSW({
  immediate: true,
  onRegisterError(error) {
    console.warn('[PWA] Service worker kaydı başarısız:', error);
  },
});

createRoot(document.getElementById('root')!).render(<App />);
