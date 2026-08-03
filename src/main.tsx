import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import './styles/global.css';

// La config par défaut est portée par DEFAULT_CONFIG côté useAppConfig tant que
// le document `app_config/main` n'existe pas dans Firestore : rien à amorcer ici.

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
