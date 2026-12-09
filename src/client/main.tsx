import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource-variable/archivo/wdth.css';
import './styles.css';
import { App } from './App.tsx';
import { LiquidGlass } from './components/LiquidGlass.tsx';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <LiquidGlass />
    <App />
  </React.StrictMode>
);
