/**
 * Fintech App Entry Point
 * 
 * React application entry for the standalone fintech anomaly detection interface
 */

import React from 'react';
import { createRoot } from 'react-dom/client';
import FintechApp from './fintech-app';
import './styles.css';

// Mount the React app when DOM is ready
const mountApp = () => {
  const rootElement = document.getElementById('fintech-app-root');
  
  if (rootElement) {
    const root = createRoot(rootElement);
    root.render(React.createElement(FintechApp));
    
    // Hide fallback chat interface
    const fallbackChat = document.getElementById('fallback-chat');
    if (fallbackChat) {
      fallbackChat.style.display = 'none';
    }
  } else {
    console.error('Could not find fintech-app-root element');
  }
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mountApp);
} else {
  mountApp();
}