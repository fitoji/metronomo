import './agent';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { isTauriRuntime } from '@/platform';
import App from './App.tsx';
import './index.css';

function renderApp() {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
}

if (isTauriRuntime()) {
  import('@/platform/tauri/settingsSync')
    .then((mod) => mod.initTauriSettingsSync())
    .catch(() => {
      // Fall back to existing WebView storage if settings.json fails to load.
    })
    .finally(renderApp);
} else {
  renderApp();
}
