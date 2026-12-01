// The two faces are self-hosted: the header policy allows no other origin (spec 3.2). The app's
// own stylesheet declares them from the installed font packages, the Latin and Arabic files only.
import './app/fonts.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
