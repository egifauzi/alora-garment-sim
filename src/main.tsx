import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { AppErrorBoundary } from './components/shared/AppErrorBoundary';
import { installVitePreloadErrorRecovery } from './utils/chunkPreloadRecovery';
import './index.css';

installVitePreloadErrorRecovery();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppErrorBoundary scope="app">
      <App />
    </AppErrorBoundary>
  </React.StrictMode>
);
