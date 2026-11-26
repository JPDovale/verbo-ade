import './design-system/tokens.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AppView } from './modules/shell/views/app.view';

const root = document.getElementById('root');
if (root === null) throw new Error('O index.html não tem o elemento #root.');

createRoot(root).render(
  <StrictMode>
    <AppView />
  </StrictMode>,
);
