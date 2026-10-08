import React from 'react';
import { createRoot } from 'react-dom/client';
import { WorkspaceApp } from '../../../packages/ui/src/workspace';
import '../../../packages/ui/src/styles.css';
createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <WorkspaceApp mode="console" />
  </React.StrictMode>,
);
