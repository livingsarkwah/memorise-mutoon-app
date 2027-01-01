import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { CmsApp } from './CmsApp';
import '../styles/app.css';
import './cms.css';

// The colours follow the computer's light or dark setting. The app's own colours
// (tokens.css) need data-theme for that; without it only the brand ones turn dark.
const dark = window.matchMedia('(prefers-color-scheme: dark)');
const applyTheme = () => { document.documentElement.dataset.theme = dark.matches ? 'dark' : 'light'; };
applyTheme();
dark.addEventListener('change', applyTheme);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CmsApp />
  </StrictMode>,
);
