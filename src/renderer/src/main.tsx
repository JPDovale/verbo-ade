import './design-system/tokens.css';
import { StrictMode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { AppView } from './modules/shell/views/app.view';

const root = document.getElementById('root');
if (root === null) throw new Error('O index.html não tem o elemento #root.');

// O primeiro render sai na hora, antes de a janela pintar: ele já põe o tema e o idioma guardados.
flushSync(() =>
  createRoot(root).render(
    <StrictMode>
      <AppView />
    </StrictMode>,
  ),
);
