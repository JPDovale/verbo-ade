import './design-system/tokens.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { WelcomeView } from './modules/home/views/welcome.view';

const root = document.getElementById('root');
if (root === null) throw new Error('O index.html não tem o elemento #root.');

createRoot(root).render(
  <StrictMode>
    <WelcomeView />
  </StrictMode>,
);
