import React, { useState, useRef, useEffect } from 'react';
import { Canvas } from '@react-three/fiber';
import { useGLTF, Environment, ContactShadows, CameraControls } from '@react-three/drei';
import * as THREE from 'three';

const generateUnits = (prefix, c1, c2, c3 = 0) => {
  let units = [];
  for (let i = 1; i <= c1; i++) units.push(`${prefix}1-${String(i).padStart(2, '0')}`);
  for (let i = 1; i <= c2; i++) units.push(`${prefix}2-${String(i).padStart(2, '0')}`);
  for (let i = 1; i <= c3; i++) units.push(`${prefix}3-${String(i).padStart(2, '0')}`);
  return units;
};
const UNITS_A = generateUnits('A', 12, 12);
const UNITS_B = generateUnits('B', 14, 14);
const UNITS_C = generateUnits('C', 12, 6, 6);

// === 3D 模型與發光、彈窗邏輯 ===
function FactoryModel({ viewMode, selectedUnit, onSelectUnit, setPopupInfo, cameraRef }) {
  const { scene } = useGLTF('/park.glb');

  // 控制屋頂 (360 內部模式時，強制隱藏屋頂)
  useEffect(() => {
    scene.traverse((child) => {
      if (child.isMesh) {
        const trueName = decodeURIComponent(child.name);
        if (trueName.includes('屋頂')) {
          child.visible = viewMode !== 'pano'; 
        }
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
  }, [viewMode, scene]);

  // 發光點亮邏輯
  useEffect(() => {
    scene.traverse((child) => {
      if (child.isMesh && child.material && child.material.emissive) {
        child.material.emissive.setHex(0x000000);
      }
    });

    if (selectedUnit) {
      scene.traverse((child) => {
        if (child.isMesh) {
          const trueName = decodeURIComponent(child.name);
          if (trueName.startsWith(selectedUnit)) {
            if (!child.userData.matCloned) {
              child.material = child.material.clone();
              child.userData.matCloned = true;
            }
            child.material.emissive.setHex(0x1a3a5a);
          }
        }
      });
    }
  }, [selectedUnit, scene]);

  // 🌟 【核心修復】：熱點點擊邏輯 🌟
  const handleClick = (e) => {
    e.stopPropagation();
    const trueName = decodeURIComponent(e.object.name); 
    const match = trueName.match(/([A-C][1-3]-\d{2})/);
    
    if (match) {
      const clickedUnit = match[0];
      
      // 通知外層：我點擊了某個戶號
      onSelectUnit(clickedUnit);
      
      // 判斷點擊到的物件，並顯示對應說明
      if (trueName.includes('H柱')) {
        setPopupInfo({ title: '重型 H 鋼主結構', desc: '規格：H鋼 400 * 200，提供極佳的耐震與廠房支撐力。', x: e.clientX, y: e.clientY });
      } else if (trueName.includes('捲門')) {
        setPopupInfo({ title: '大型電動捲門', desc: '規格：寬 5 米 * 高 5 米，大貨車與堆高機進出無礙。', x: e.clientX, y: e.clientY });
      } else if (trueName.includes('地板')) {
        setPopupInfo({ title: '高強度地坪', desc: '規格：3000磅混凝土，耐重壓，適合重機具與大型機台進駐。', x: e.clientX, y: e.clientY });
      } else if (trueName.includes('矮牆')) {
        setPopupInfo({ title: '1.8米 防護共同壁', desc: '加厚 RC 結構底牆，防撞且堅固，提供廠房最佳基座。', x: e.clientX, y: e.clientY });
      } else if (trueName.includes('浪板')) {
        setPopupInfo({ title: '安全防火外牆', desc: '規格：3合1浪板，具備「防火一小時」時效認證，保障財產安全。', x: e.clientX, y: e.clientY });
      } else {
        setPopupInfo(null);
      }
    } else {
      setPopupInfo(null);
    }
  };

  return <primitive object={scene} onClick={handleClick} />;
}

// === 主介面 UI ===
export default function FactoryViewer() {
  const [selectedUnit, setSelectedUnit] = useState("");
  const [viewMode, setViewMode] = useState("global"); // 模式：全景 'global', 外觀 'exterior', 內部360 'pano'
  const [popupInfo, setPopupInfo] = useState(null); 
  const cameraControlRef = useRef();
  const { scene } = useGLTF('/park.glb');

  // 鍵盤移動設定
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (!cameraControlRef.current) return;
      const speed = 1.0; 
      switch (e.key.toLowerCase()) {
        case 'w': cameraControlRef.current.forward(speed, true); break;
        case 's': cameraControlRef.current.forward(-speed, true); break;
        case 'a': cameraControlRef.current.truck(-speed, 0, true); break;
        case 'd': cameraControlRef.current.truck(speed, 0, true); break;
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // 🌟 【智慧運鏡引擎】：處理視角跳轉 🌟
  useEffect(() => {
    if (!cameraControlRef.current) return;

    if (viewMode === 'global') {
      // 園區全景
      cameraControlRef.current.setLookAt(0, 150, 50, 0, 0, -100, true);
    } else if (selectedUnit) {
      // 尋找該戶廠房的中心座標 (以地板為基準)
      let centerX = 0, centerZ = 0;
      let found = false;
      
      scene.traverse((c) => {
        if (c.isMesh && !found) {
          const name = decodeURIComponent(c.name);
          if (name.startsWith(`${selectedUnit}_地板`)) {
            const pos = new THREE.Vector3();
            c.getWorldPosition(pos);
            centerX = pos.x;
            centerZ = pos.z;
            found = true;
          }
        }
      });

      if (found) {
        const isRight = selectedUnit.includes('1-');
        const isLeft = selectedUnit.includes('2-');
        const isCross = selectedUnit.includes('3-');

        if (viewMode === 'exterior') {
          // 【外觀模式】：退到門口 15 米處，看向廠房
          let camX = centerX, camZ = centerZ;
          if (isRight) camX -= 15;
          if (isLeft)  camX += 15;
          if (isCross) camZ += 15;
          
          cameraControlRef.current.setLookAt(camX, 3.5, camZ, centerX, 1.6, centerZ, true);
        
        } else if (viewMode === 'pano') {
          // 【360 內部環景模式】：鏡頭站在房間正中央，看向大門
          let dx = 0, dz = 0;
          if (isRight) dx = -0.1; // 看向 -X 方向 (大門)
          if (isLeft)  dx = 0.1;  // 看向 +X 方向 (大門)
          if (isCross) dz = 0.1;  // 看向 +Z 方向 (大門)

          // 當鏡頭與注視目標只有 0.1 的微小差距時，就會變成完美的「原地 360 度轉頭」！
          cameraControlRef.current.setLookAt(
            centerX, 1.6, centerZ,               // 鏡頭站在中心
            centerX + dx, 1.6, centerZ + dz,     // 視線望向大門方向
            true
          );
        }
      }
    }
  }, [viewMode, selectedUnit, scene]);

  // 處理點擊或選單切換
  const handleUnitSelect = (unit) => {
    // 只有在「點擊了不同的一戶」時，才強制切換回外觀模式！
    // 如果點擊的是「同一戶」的內部零件，就不會打斷目前的 360 環景視角。
    if (unit !== selectedUnit) {
      setSelectedUnit(unit);
      setViewMode('exterior');
      setPopupInfo(null);
    }
  };

  return (
    <div style={{ width: '100vw', height: '100vh', position: 'relative' }}>
      
      {/* 資訊彈窗 */}
      {popupInfo && (
        <div style={{
          position: 'absolute', top: popupInfo.y + 15, left: popupInfo.x + 15, zIndex: 50,
          backgroundColor: 'rgba(25, 30, 36, 0.95)', color: 'white', padding: '16px',
          borderRadius: '8px', boxShadow: '0 8px 20px rgba(0,0,0,0.4)', width: '260px',
          borderLeft: '4px solid #4fc3f7', pointerEvents: 'none'
        }}>
          <h4 style={{ margin: '0 0 8px 0', color: '#81d4fa', fontSize: '16px' }}>{popupInfo.title}</h4>
          <p style={{ margin: 0, fontSize: '14px', lineHeight: '1.5', color: '#e0e0e0' }}>{popupInfo.desc}</p>
        </div>
      )}

      {/* 左側 UI 面板 */}
      <div style={{
        position: 'absolute', top: 20, left: 20, zIndex: 10,
        backgroundColor: 'rgba(255, 255, 255, 0.95)', padding: '20px',
        borderRadius: '10px', boxShadow: '0 4px 15px rgba(0,0,0,0.15)', width: '320px'
      }}>
        <h2 style={{ margin: '0 0 15px 0', color: '#333' }}>大成工業城 展示</h2>
        
        <label style={{ display: 'block', marginBottom: '5px', fontWeight: 'bold' }}>選單選擇：</label>
        <select 
          value={selectedUnit} 
          onChange={(e) => handleUnitSelect(e.target.value)} 
          style={{ width: '100%', padding: '10px', marginBottom: '15px' }}
        >
          <option value="">-- 請選擇廠房戶號 --</option>
          <optgroup label="A 區 (橘色)">{UNITS_A.map(u => <option key={u} value={u}>{u}</option>)}</optgroup>
          <optgroup label="B 區 (紅色)">{UNITS_B.map(u => <option key={u} value={u}>{u}</option>)}</optgroup>
          <optgroup label="C 區 (藍色)">{UNITS_C.map(u => <option key={u} value={u}>{u}</option>)}</optgroup>
        </select>

        {/* 依據模式顯示對應按鈕 */}
        {selectedUnit && viewMode !== 'pano' && (
          <button 
            onClick={() => { setViewMode('pano'); setPopupInfo(null); }}
            style={{ padding: '12px', width: '100%', backgroundColor: '#f57c00', color: 'white', border: 'none', borderRadius: '5px', marginBottom: '10px', cursor: 'pointer', fontWeight: 'bold' }}
          >
            👁️ 進入 360 內部環景
          </button>
        )}

        {selectedUnit && viewMode === 'pano' && (
          <button 
            onClick={() => { setViewMode('exterior'); setPopupInfo(null); }}
            style={{ padding: '12px', width: '100%', backgroundColor: '#1976d2', color: 'white', border: 'none', borderRadius: '5px', marginBottom: '10px', cursor: 'pointer', fontWeight: 'bold' }}
          >
            🏠 回到外觀視角
          </button>
        )}

        <button 
          onClick={() => {
            setSelectedUnit("");
            setViewMode('global');
            setPopupInfo(null);
          }}
          style={{ padding: '12px', width: '100%', backgroundColor: '#424242', color: 'white', border: 'none', borderRadius: '5px', cursor: 'pointer', fontWeight: 'bold' }}
        >
          🚁 回到園區全景
        </button>

        <div style={{ marginTop: '20px', padding: '12px', backgroundColor: '#e3f2fd', borderRadius: '8px', border: '1px solid #90caf9' }}>
          <p style={{ margin: '0 0 5px 0', fontWeight: 'bold', color: '#1565c0', fontSize: '14px' }}>🖱️ 360 環景操作</p>
          <p style={{ margin: '0', fontSize: '13px', color: '#555', lineHeight: '1.5' }}>
            進入內部後，按住 <b>滑鼠左鍵</b> 即可原地 360 度轉頭觀看，並可直接點擊零件看說明。
          </p>
        </div>
      </div>

      <Canvas shadows>
        {/* minDistance={0} 是能支援「原地 360 度轉頭」的最關鍵設定！ */}
        <CameraControls 
          ref={cameraControlRef} 
          makeDefault 
          maxPolarAngle={Math.PI / 1.9} 
          minDistance={0} 
        />
        <ambientLight intensity={0.6} />
        <directionalLight position={[100, 150, 50]} intensity={1.5} castShadow />
        <Environment preset="city" />
        <FactoryModel 
          viewMode={viewMode} 
          selectedUnit={selectedUnit} 
          onSelectUnit={handleUnitSelect} 
          setPopupInfo={setPopupInfo}
          cameraRef={cameraControlRef} 
        />
      </Canvas>
    </div>
  );
}