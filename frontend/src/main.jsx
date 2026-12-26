import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { LanguageProvider } from './context/LanguageContext.jsx';
import { PWAProvider } from './context/PWAContext.jsx';
import { CallProvider } from './context/CallContext.jsx';
import { UIProvider } from './context/UIContext.jsx';
import './styles/index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <LanguageProvider>
        <PWAProvider>
          <UIProvider>
            <AuthProvider>
              <CallProvider>
                <App />
              </CallProvider>
            </AuthProvider>
          </UIProvider>
        </PWAProvider>
      </LanguageProvider>
    </BrowserRouter>
  </React.StrictMode>
);
