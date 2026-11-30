// V2 開發測試台的獨立入口（/v2-dev.html）。不載入正式遊戲畫面，也不會進入正式建置。
import React from 'react';
import { createRoot } from 'react-dom/client';
import V2DevConsole from './V2DevConsole.jsx';
import './v2-dev.css';

createRoot(document.getElementById('root')).render(
  <React.StrictMode><V2DevConsole /></React.StrictMode>,
);
