import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { CmsApp } from './CmsApp';
import '../styles/app.css';
import './cms.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CmsApp />
  </StrictMode>,
);
