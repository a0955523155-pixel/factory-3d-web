import React from 'react';
import ReactDOM from 'react-dom/client';
import FactoryViewer from './FactoryViewer'; // 直接引入你的 3D 組件

// 抓取 HTML 裡的 root，並把 3D 畫面渲染進去
ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <FactoryViewer />
  </React.StrictMode>
);