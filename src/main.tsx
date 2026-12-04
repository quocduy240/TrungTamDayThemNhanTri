import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { installGlobalChunkErrorRecovery } from './lib/chunkRecovery.ts';
import 'katex/dist/katex.min.css';
import 'mafs/core.css';
import './index.css';

installGlobalChunkErrorRecovery();

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
);
