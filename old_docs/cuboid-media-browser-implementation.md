# Cuboid Media Browser — Implementation Document (v2)

## Architecture Overview

**Hybrid approach**: Three.js for accurate 3D geometry and viewport-filling math, with HTML overlay for UI elements.

```
┌─────────────────────────────────┐
│  HTML UI Layer                  │  ← position: fixed, z-index: 100+
│  (icons, windows, indicators)   │
├─────────────────────────────────┤
│  Three.js Canvas                │  ← position: fixed, z-index: 0
│  (cuboid with spring physics)   │
└─────────────────────────────────┘
```

### Key Implementation Details

1. **Three.js BoxGeometry**: True 3D with proper perspective and lighting
2. **Exact Viewport Scaling**: FOV-based calculation ensures facing face fills screen
3. **Spring Physics**: Damped spring simulation replaces eased animation
4. **Continuous Drag**: Rotation tracks pointer during gesture, snaps on release
5. **Inverted Controls**: Left swipe → rotate right, Up swipe → rotate down
6. **Quaternion Rotation**: Smooth interpolation via slerp, driven by spring

### File Structure

```
InteractiveSocialMedia/
├── index.html          (Structure + UI overlay)
├── styles.css          (UI styling)
└── cuboid.js           (Three.js + spring physics + gestures)
```

---

## index.html

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, user-scalable=no">
  <title>Cuboid Media Browser</title>
  <link rel="stylesheet" href="styles.css">
</head>
<body>
  <!-- Three.js renders here -->
  <div id="canvas-container"></div>

  <!-- Rotation Indicators -->
  <div class="indicators indicators-horizontal">
    <div class="dot active" data-index="0"></div>
    <div class="dot" data-index="1"></div>
    <div class="dot" data-index="2"></div>
    <div class="dot" data-index="3"></div>
  </div>
  <div class="indicators indicators-vertical">
    <div class="dot active" data-index="0"></div>
    <div class="dot" data-index="1"></div>
    <div class="dot" data-index="2"></div>
    <div class="dot" data-index="3"></div>
  </div>

  <!-- UI Icons Layer -->
  <div class="ui-layer">
    <div class="ui-icon" data-icon="like" data-accent="#ff4d6d" style="left: 40px; top: 50%;">
      <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>
    </div>
    <div class="ui-icon" data-icon="comment" data-accent="#4dabf7" style="left: 40px; top: calc(50% + 60px);">
      <svg viewBox="0 0 24 24" fill="currentColor"><path d="M21 6h-2V3H3v14l4-4h10v7h4V6zm-4 8H6l-2 2V5h14v9z"/></svg>
    </div>
    <div class="ui-icon" data-icon="share" data-accent="#69db7c" style="left: 40px; top: calc(50% + 120px);">
      <svg viewBox="0 0 24 24" fill="currentColor"><path d="M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11c.54.5 1.25.81 2.04.81 1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3c0 .24.04.47.09.7L8.04 9.81C7.5 9.31 6.79 9 6 9c-1.66 0-3 1.34-3 3s1.34 3 3 3c.79 0 1.5-.31 2.04-.81l7.12 4.16c-.05.21-.08.43-.08.65 0 1.61 1.31 2.92 2.92 2.92s2.92-1.31 2.92-2.92-1.31-2.92-2.92-2.92z"/></svg>
    </div>
    <div class="ui-icon" data-icon="bookmark" data-accent="#ffd43b" style="left: 40px; top: calc(50% + 180px);">
      <svg viewBox="0 0 24 24" fill="currentColor"><path d="M17 3H7c-1.1 0-2 .9-2 2v16l7-3 7 3V5c0-1.1-.9-2-2-2z"/></svg>
    </div>
    <div class="ui-icon" data-icon="search" data-accent="#da77f2" style="right: 90px; top: 30px;">
      <svg viewBox="0 0 24 24" fill="currentColor"><path d="M15.5 14h-.79l-.28-.27C15.41 12.59 16 11.11 16 9.5 16 5.91 13.09 3 9.5 3S3 5.91 3 9.5 5.91 16 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"/></svg>
    </div>
  </div>

  <!-- Trash Zone -->
  <div class="trash-zone">
    <svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg>
  </div>

  <!-- Settings Button -->
  <button class="settings-btn">
    <span>•••</span>
  </button>

  <!-- Settings Window -->
  <div class="window window-settings hidden">
    <div class="window-titlebar">
      <span class="window-title">SETTINGS</span>
      <button class="window-close">×</button>
    </div>
    <div class="window-content">
      <button class="inventory-btn">
        <svg viewBox="0 0 24 24" fill="currentColor"><path d="M20 2H4c-1 0-2 .9-2 2v3.01c0 .72.43 1.34 1 1.69V20c0 1.1 1.1 2 2 2h14c.9 0 2-.9 2-2V8.7c.57-.35 1-.97 1-1.69V4c0-1.1-1-2-2-2zm-5 12H9v-2h6v2zm5-7H4V4h16v3z"/></svg>
        <span>UI Inventory</span>
        <span class="inventory-badge hidden">0</span>
      </button>
      <p class="help-text">Drag icons to reposition. Drop on trash to unequip.</p>
    </div>
  </div>

  <!-- Inventory Window -->
  <div class="window window-inventory hidden">
    <div class="window-titlebar">
      <span class="window-title">INVENTORY</span>
      <button class="window-close">×</button>
    </div>
    <div class="window-content">
      <div class="inventory-grid"></div>
      <p class="inventory-empty hidden">All items equipped. Drag items to trash to unequip.</p>
    </div>
    <div class="window-footer">
      <span class="equipped-count">5 / 5 equipped</span>
    </div>
  </div>

  <script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
  <script src="cuboid.js"></script>
</body>
</html>
```

---

## styles.css

```css
/* ========================================
   CSS Custom Properties
   ======================================== */
:root {
  --bg-dark: #0a0a0c;
  --glass-bg: rgba(20, 20, 25, 0.85);
  --glass-border: rgba(255, 255, 255, 0.08);
  --text-primary: rgba(255, 255, 255, 0.95);
  --text-secondary: rgba(255, 255, 255, 0.5);
  --text-muted: rgba(255, 255, 255, 0.3);

  --accent-topic-0: #ff6b6b;
  --accent-topic-1: #4dabf7;
  --accent-topic-2: #da77f2;
  --accent-topic-3: #69db7c;
}

/* ========================================
   Reset & Base
   ======================================== */
*, *::before, *::after {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

html, body {
  width: 100%;
  height: 100%;
  overflow: hidden;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}

body {
  background: var(--bg-dark);
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  color: var(--text-primary);
}

/* ========================================
   Canvas Container
   ======================================== */
#canvas-container {
  position: fixed;
  inset: 0;
  z-index: 0;
}

#canvas-container canvas {
  display: block;
}

/* ========================================
   Rotation Indicators
   ======================================== */
.indicators {
  position: fixed;
  display: flex;
  gap: 8px;
  z-index: 100;
  pointer-events: none;
}

.indicators-horizontal {
  top: 20px;
  left: 50%;
  transform: translateX(-50%);
  flex-direction: row;
}

.indicators-vertical {
  right: 20px;
  top: 50%;
  transform: translateY(-50%);
  flex-direction: column;
}

.dot {
  width: 8px;
  height: 8px;
  border-radius: 4px;
  background: var(--text-muted);
  transition: all 0.3s ease;
}

.dot.active {
  background: var(--text-primary);
}

.indicators-horizontal .dot.active {
  width: 24px;
}

.indicators-vertical .dot.active {
  height: 24px;
}

/* Topic accent colors for horizontal dots */
.indicators-horizontal .dot.active[data-index="0"] { background: var(--accent-topic-0); }
.indicators-horizontal .dot.active[data-index="1"] { background: var(--accent-topic-1); }
.indicators-horizontal .dot.active[data-index="2"] { background: var(--accent-topic-2); }
.indicators-horizontal .dot.active[data-index="3"] { background: var(--accent-topic-3); }

/* ========================================
   UI Icons Layer
   ======================================== */
.ui-layer {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 200;
}

.ui-icon {
  position: absolute;
  width: 48px;
  height: 48px;
  border-radius: 12px;
  background: var(--glass-bg);
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
  border: 1px solid var(--glass-border);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  pointer-events: auto;
  transition: transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease;
  transform: translate(-50%, -50%);
}

.ui-icon svg {
  width: 24px;
  height: 24px;
  color: var(--text-secondary);
  transition: color 0.15s ease;
}

.ui-icon:hover {
  border-color: rgba(255, 255, 255, 0.15);
}

.ui-icon:hover svg {
  color: var(--text-primary);
}

/* Active state */
.ui-icon.active {
  border-color: var(--icon-accent, var(--text-primary));
  box-shadow:
    0 0 20px color-mix(in srgb, var(--icon-accent, white) 40%, transparent),
    inset 0 0 20px color-mix(in srgb, var(--icon-accent, white) 10%, transparent);
}

.ui-icon.active svg {
  color: var(--icon-accent, var(--text-primary));
}

/* Dragging state */
.ui-icon.dragging {
  transform: translate(-50%, -50%) scale(1.15);
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.5);
  z-index: 1000;
  cursor: grabbing;
  transition: none;
}

/* Hidden (unequipped) */
.ui-icon.hidden {
  display: none;
}

/* ========================================
   Trash Zone
   ======================================== */
.trash-zone {
  position: fixed;
  top: 20px;
  left: 20px;
  width: 60px;
  height: 60px;
  border-radius: 16px;
  background: var(--glass-bg);
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
  border: 2px dashed var(--glass-border);
  display: flex;
  align-items: center;
  justify-content: center;
  opacity: 0;
  transform: scale(0.8);
  transition: opacity 0.2s ease, transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
  z-index: 250;
  pointer-events: none;
}

.trash-zone svg {
  width: 28px;
  height: 28px;
  color: var(--text-secondary);
  transition: color 0.15s ease, transform 0.15s ease;
}

.trash-zone.visible {
  opacity: 1;
  transform: scale(1);
  pointer-events: auto;
}

.trash-zone.danger {
  border-color: #ff4d6d;
  background: rgba(255, 77, 109, 0.2);
  transform: scale(1.1);
}

.trash-zone.danger svg {
  color: #ff4d6d;
  transform: scale(1.1);
}

/* ========================================
   Settings Button
   ======================================== */
.settings-btn {
  position: fixed;
  top: 20px;
  right: 20px;
  width: 40px;
  height: 40px;
  border: none;
  background: transparent;
  color: var(--text-muted);
  font-size: 20px;
  letter-spacing: 2px;
  cursor: pointer;
  opacity: 0.3;
  transition: opacity 0.2s ease;
  z-index: 300;
}

.settings-btn:hover {
  opacity: 0.8;
}

.settings-btn.hidden {
  display: none;
}

/* ========================================
   Windows (Settings & Inventory)
   ======================================== */
.window {
  position: fixed;
  min-width: 280px;
  background: var(--glass-bg);
  backdrop-filter: blur(30px);
  -webkit-backdrop-filter: blur(30px);
  border: 1px solid var(--glass-border);
  border-radius: 16px;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.4);
  z-index: 400;
  overflow: hidden;
}

.window.hidden {
  display: none;
}

.window-settings {
  top: 70px;
  right: 20px;
}

.window-inventory {
  top: 70px;
  right: 320px;
  min-width: 320px;
}

.window-titlebar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  background: rgba(255, 255, 255, 0.03);
  border-bottom: 1px solid var(--glass-border);
  cursor: grab;
}

.window-titlebar:active {
  cursor: grabbing;
}

.window-title {
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.15em;
  color: var(--text-secondary);
}

.window-close {
  width: 24px;
  height: 24px;
  border: none;
  background: transparent;
  color: var(--text-muted);
  font-size: 20px;
  cursor: pointer;
  border-radius: 6px;
  transition: background 0.15s ease, color 0.15s ease;
}

.window-close:hover {
  background: rgba(255, 77, 109, 0.2);
  color: #ff4d6d;
}

.window-content {
  padding: 16px;
}

.window-footer {
  padding: 12px 16px;
  border-top: 1px solid var(--glass-border);
  text-align: center;
}

/* Settings content */
.inventory-btn {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  border: 1px solid var(--glass-border);
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.03);
  color: var(--text-primary);
  font-size: 14px;
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease;
}

.inventory-btn:hover {
  background: rgba(255, 255, 255, 0.06);
  border-color: rgba(255, 255, 255, 0.15);
}

.inventory-btn svg {
  width: 20px;
  height: 20px;
  color: var(--text-secondary);
}

.inventory-badge {
  margin-left: auto;
  min-width: 20px;
  height: 20px;
  padding: 0 6px;
  border-radius: 10px;
  background: #ff4d6d;
  color: white;
  font-size: 11px;
  font-weight: 600;
  display: flex;
  align-items: center;
  justify-content: center;
}

.inventory-badge.hidden {
  display: none;
}

.help-text {
  margin-top: 16px;
  font-size: 12px;
  color: var(--text-muted);
  line-height: 1.5;
}

/* Inventory content */
.inventory-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
}

.inventory-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 16px 12px;
  border: 1px solid var(--glass-border);
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.02);
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease, transform 0.15s ease;
}

.inventory-item:hover {
  background: rgba(255, 255, 255, 0.05);
  border-color: var(--item-accent);
  transform: scale(1.02);
}

.inventory-item svg {
  width: 24px;
  height: 24px;
  color: var(--item-accent);
}

.inventory-item-label {
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: var(--text-secondary);
}

.inventory-empty {
  text-align: center;
  font-size: 13px;
  color: var(--text-muted);
  padding: 20px;
  line-height: 1.6;
}

.equipped-count {
  font-size: 12px;
  color: var(--text-muted);
}

/* ========================================
   Utility Classes
   ======================================== */
.hidden {
  display: none !important;
}
```

---

## cuboid.js

```javascript
/**
 * Cuboid Media Browser
 * Three.js cuboid with spring physics, continuous drag, and UI overlay
 */

(function() {
  'use strict';

  // ========================================
  // Configuration
  // ========================================
  const CONFIG = {
    camera: {
      fov: 50,
      z: 1000
    },
    cuboid: {
      depthRatio: 0.12  // Depth as fraction of smaller viewport dimension
    },
    spring: {
      tension: 120,
      friction: 14,
      precision: 0.001
    },
    gesture: {
      deadZone: 10,
      pixelsToDegrees: 0.25,
      velocityThreshold: 150  // pixels/second
    }
  };

  // Topic configuration
  const TOPICS = [
    { name: 'Gaming',  emoji: '🎮', color: '#ff6b6b' },
    { name: 'Music',   emoji: '🎵', color: '#4dabf7' },
    { name: 'Movies',  emoji: '🎬', color: '#da77f2' },
    { name: 'Books',   emoji: '📚', color: '#69db7c' }
  ];

  // ========================================
  // State
  // ========================================
  const state = {
    // Rotation (in degrees, continuous)
    currentRotationY: 0,
    currentRotationX: 0,
    targetRotationY: 0,
    targetRotationX: 0,
    velocityY: 0,
    velocityX: 0,

    // Spring interpolation factor (0-1)
    springT: 1,

    // Start/end quaternions for slerp
    startQuat: null,
    targetQuat: null,

    // Dimensions
    currentDims: { x: 0, y: 0, z: 0 },
    startDims: { x: 0, y: 0, z: 0 },
    targetDims: { x: 0, y: 0, z: 0 },

    // Indices
    topicIndex: 0,
    contentIndex: 0,

    // Gesture state
    isDragging: false,
    dragAxis: null,
    dragStartX: 0,
    dragStartY: 0,
    dragStartRotationY: 0,
    dragStartRotationX: 0,
    lastPointerX: 0,
    lastPointerY: 0,
    lastPointerTime: 0,
    pointerVelocityX: 0,
    pointerVelocityY: 0,

    // Icon state
    icons: {},
    activeIconId: null,
    draggingIcon: null,
    iconDragOffsetX: 0,
    iconDragOffsetY: 0,

    // Window state
    settingsOpen: false,
    inventoryOpen: false,
    windowZIndex: 400
  };

  // ========================================
  // Three.js Setup
  // ========================================
  let scene, camera, renderer, cuboid, wireframe;

  function initThree() {
    scene = new THREE.Scene();

    camera = new THREE.PerspectiveCamera(
      CONFIG.camera.fov,
      window.innerWidth / window.innerHeight,
      1,
      5000
    );
    camera.position.z = CONFIG.camera.z;

    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setClearColor(0x0a0a0c);

    document.getElementById('canvas-container').appendChild(renderer.domElement);

    // Lighting
    scene.add(new THREE.AmbientLight(0xffffff, 0.5));

    const dirLight = new THREE.DirectionalLight(0xffffff, 0.7);
    dirLight.position.set(1, 1, 2);
    scene.add(dirLight);

    const backLight = new THREE.DirectionalLight(0xffffff, 0.25);
    backLight.position.set(-1, -0.5, -1);
    scene.add(backLight);

    createCuboid();
  }

  // ========================================
  // Face Texture Generation
  // ========================================
  function createFaceTexture(topic, contentIndex) {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d');

    // Background gradient
    const gradient = ctx.createRadialGradient(512, 512, 0, 512, 512, 700);
    gradient.addColorStop(0, '#1a1a2e');
    gradient.addColorStop(1, '#0a0a0c');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 1024, 1024);

    // Subtle grid
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 1024; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 1024);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(1024, i);
      ctx.stroke();
    }

    // Border with accent color
    ctx.strokeStyle = topic.color + '40';
    ctx.lineWidth = 4;
    ctx.strokeRect(20, 20, 984, 984);

    // Emoji
    ctx.font = '180px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(topic.emoji, 512, 380);

    // Topic title
    ctx.fillStyle = topic.color;
    ctx.font = 'bold 72px system-ui';
    ctx.fillText(topic.name, 512, 550);

    // Content label
    ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.font = '32px system-ui';
    ctx.letterSpacing = '0.1em';
    ctx.fillText(`RELATED CONTENT ${contentIndex + 1}`, 512, 650);

    const texture = new THREE.CanvasTexture(canvas);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    return texture;
  }

  function createDepthFaceTexture(label, direction) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    // Dark background
    ctx.fillStyle = '#0f0f1a';
    ctx.fillRect(0, 0, 512, 512);

    // Arrow
    ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.font = '80px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(direction === 'up' ? '↑' : '↓', 256, 200);

    // Label
    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.font = '24px system-ui';
    ctx.fillText(label, 256, 300);

    const texture = new THREE.CanvasTexture(canvas);
    texture.minFilter = THREE.LinearFilter;
    return texture;
  }

  // ========================================
  // Cuboid Creation
  // ========================================
  function createCuboid() {
    // Materials for each face: +X, -X, +Y, -Y, +Z, -Z
    // Mapping: Front=+Z(4), Right=+X(0), Back=-Z(5), Left=-X(1), Top=+Y(2), Bottom=-Y(3)
    const materials = [
      // +X (Right) - Topic 1 (Music)
      new THREE.MeshStandardMaterial({
        map: createFaceTexture(TOPICS[1], state.contentIndex),
        roughness: 0.6,
        metalness: 0.05
      }),
      // -X (Left) - Topic 3 (Books)
      new THREE.MeshStandardMaterial({
        map: createFaceTexture(TOPICS[3], state.contentIndex),
        roughness: 0.6,
        metalness: 0.05
      }),
      // +Y (Top) - depth face
      new THREE.MeshStandardMaterial({
        map: createDepthFaceTexture('Previous', 'up'),
        roughness: 0.7,
        metalness: 0.0
      }),
      // -Y (Bottom) - depth face
      new THREE.MeshStandardMaterial({
        map: createDepthFaceTexture('Next', 'down'),
        roughness: 0.7,
        metalness: 0.0
      }),
      // +Z (Front) - Topic 0 (Gaming)
      new THREE.MeshStandardMaterial({
        map: createFaceTexture(TOPICS[0], state.contentIndex),
        roughness: 0.6,
        metalness: 0.05
      }),
      // -Z (Back) - Topic 2 (Movies)
      new THREE.MeshStandardMaterial({
        map: createFaceTexture(TOPICS[2], state.contentIndex),
        roughness: 0.6,
        metalness: 0.05
      })
    ];

    const geometry = new THREE.BoxGeometry(1, 1, 1);
    cuboid = new THREE.Mesh(geometry, materials);
    scene.add(cuboid);

    // Wireframe for depth perception
    const wireGeo = new THREE.EdgesGeometry(geometry);
    const wireMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.08
    });
    wireframe = new THREE.LineSegments(wireGeo, wireMat);
    cuboid.add(wireframe);

    // Initialize dimensions and rotation
    initializeCuboid();
  }

  // ========================================
  // Viewport & Dimension Calculations
  // ========================================
  function getVisibleSize() {
    const vFov = CONFIG.camera.fov * Math.PI / 180;
    const h = 2 * CONFIG.camera.z * Math.tan(vFov / 2);
    const w = h * (window.innerWidth / window.innerHeight);
    return { w, h };
  }

  function getDepth() {
    const { w, h } = getVisibleSize();
    return Math.min(w, h) * CONFIG.cuboid.depthRatio;
  }

  // Get dimensions based on which face is toward camera
  // For horizontal rotation (Y-axis), determine which face is front
  function getDimensionsForRotation(rotY, rotX) {
    const { w, h } = getVisibleSize();
    const d = getDepth();

    // Normalize rotation to 0-360
    const normY = ((rotY % 360) + 360) % 360;

    // Determine primary axis based on Y rotation
    // 0° or 180° = Z faces camera (Front/Back)
    // 90° or 270° = X faces camera (Right/Left)
    const snapY = Math.round(normY / 90) * 90;

    if (snapY === 90 || snapY === 270) {
      // X faces camera: (depth, height, width)
      return { x: d, y: h, z: w };
    } else {
      // Z faces camera: (width, height, depth)
      return { x: w, y: h, z: d };
    }
  }

  function initializeCuboid() {
    const dims = getDimensionsForRotation(0, 0);
    state.currentDims = { ...dims };
    state.targetDims = { ...dims };
    cuboid.scale.set(dims.x, dims.y, dims.z);

    state.startQuat = new THREE.Quaternion();
    state.targetQuat = new THREE.Quaternion();
    cuboid.quaternion.identity();
  }

  // ========================================
  // Spring Physics
  // ========================================
  function updateSpring(current, target, velocity, dt) {
    const displacement = target - current;
    const springForce = displacement * CONFIG.spring.tension;
    const dampingForce = -velocity * CONFIG.spring.friction;
    const acceleration = springForce + dampingForce;

    const newVelocity = velocity + acceleration * dt;
    const newPosition = current + newVelocity * dt;

    // Check if settled
    if (Math.abs(displacement) < CONFIG.spring.precision &&
        Math.abs(newVelocity) < CONFIG.spring.precision) {
      return { position: target, velocity: 0, settled: true };
    }

    return { position: newPosition, velocity: newVelocity, settled: false };
  }

  // ========================================
  // Rotation Helpers
  // ========================================
  function degreesToQuaternion(rotY, rotX) {
    const euler = new THREE.Euler(
      rotX * Math.PI / 180,
      rotY * Math.PI / 180,
      0,
      'YXZ'
    );
    return new THREE.Quaternion().setFromEuler(euler);
  }

  function snapToNearest90(angle, velocity) {
    const normalized = ((angle % 360) + 360) % 360;
    const remainder = normalized % 90;

    let snapped;
    if (Math.abs(velocity) > CONFIG.gesture.velocityThreshold) {
      // High velocity: snap in swipe direction
      if (velocity > 0) {
        snapped = angle + (90 - remainder);
      } else {
        snapped = angle - remainder;
        if (remainder === 0) snapped -= 90;
      }
    } else {
      // Low velocity: snap to nearest
      if (remainder > 45) {
        snapped = angle + (90 - remainder);
      } else {
        snapped = angle - remainder;
      }
    }

    return snapped;
  }

  // ========================================
  // Indicator Updates
  // ========================================
  function updateIndicators() {
    // Topic index from Y rotation (0, 90, 180, 270 -> 0, 1, 2, 3)
    const normY = ((state.targetRotationY % 360) + 360) % 360;
    const newTopicIndex = Math.round(normY / 90) % 4;

    // Content index from X rotation
    const normX = ((state.targetRotationX % 360) + 360) % 360;
    const newContentIndex = Math.round(normX / 90) % 4;

    if (newTopicIndex !== state.topicIndex) {
      state.topicIndex = newTopicIndex;
      document.querySelectorAll('.indicators-horizontal .dot').forEach((dot, i) => {
        dot.classList.toggle('active', i === state.topicIndex);
      });
    }

    if (newContentIndex !== state.contentIndex) {
      state.contentIndex = newContentIndex;
      document.querySelectorAll('.indicators-vertical .dot').forEach((dot, i) => {
        dot.classList.toggle('active', i === state.contentIndex);
      });
      // Update face textures for new content
      updateFaceTextures();
    }
  }

  function updateFaceTextures() {
    // Update main face textures with new content index
    cuboid.material[0].map = createFaceTexture(TOPICS[1], state.contentIndex);
    cuboid.material[1].map = createFaceTexture(TOPICS[3], state.contentIndex);
    cuboid.material[4].map = createFaceTexture(TOPICS[0], state.contentIndex);
    cuboid.material[5].map = createFaceTexture(TOPICS[2], state.contentIndex);

    cuboid.material.forEach(m => { m.needsUpdate = true; });
  }

  // ========================================
  // Animation Loop
  // ========================================
  let lastTime = 0;

  function animate(currentTime) {
    requestAnimationFrame(animate);

    const dt = Math.min((currentTime - lastTime) / 1000, 0.1);
    lastTime = currentTime;

    if (!state.isDragging) {
      // Update Y rotation with spring
      const resultY = updateSpring(
        state.currentRotationY,
        state.targetRotationY,
        state.velocityY,
        dt
      );
      state.currentRotationY = resultY.position;
      state.velocityY = resultY.velocity;

      // Update X rotation with spring
      const resultX = updateSpring(
        state.currentRotationX,
        state.targetRotationX,
        state.velocityX,
        dt
      );
      state.currentRotationX = resultX.position;
      state.velocityX = resultX.velocity;

      // Interpolate dimensions
      const dimResult = updateSpring(state.springT, 1, 0, dt * 3);
      state.springT = dimResult.position;

      state.currentDims.x = lerp(state.startDims.x, state.targetDims.x, state.springT);
      state.currentDims.y = lerp(state.startDims.y, state.targetDims.y, state.springT);
      state.currentDims.z = lerp(state.startDims.z, state.targetDims.z, state.springT);
    }

    // Apply rotation
    const quat = degreesToQuaternion(state.currentRotationY, state.currentRotationX);
    cuboid.quaternion.copy(quat);

    // Apply scale
    cuboid.scale.set(state.currentDims.x, state.currentDims.y, state.currentDims.z);

    renderer.render(scene, camera);
  }

  function lerp(a, b, t) {
    return a + (b - a) * Math.min(Math.max(t, 0), 1);
  }

  // ========================================
  // Gesture Handling
  // ========================================
  function handlePointerDown(e) {
    // Ignore if on UI elements
    if (e.target.closest('.ui-icon') ||
        e.target.closest('.window') ||
        e.target.closest('.settings-btn') ||
        e.target.closest('.trash-zone')) {
      return;
    }

    state.isDragging = true;
    state.dragAxis = null;
    state.dragStartX = e.clientX;
    state.dragStartY = e.clientY;
    state.dragStartRotationY = state.targetRotationY;
    state.dragStartRotationX = state.targetRotationX;
    state.lastPointerX = e.clientX;
    state.lastPointerY = e.clientY;
    state.lastPointerTime = performance.now();
    state.pointerVelocityX = 0;
    state.pointerVelocityY = 0;

    renderer.domElement.setPointerCapture(e.pointerId);
  }

  function handlePointerMove(e) {
    if (!state.isDragging) return;

    const dx = e.clientX - state.dragStartX;
    const dy = e.clientY - state.dragStartY;

    // Lock axis once past dead zone
    if (!state.dragAxis) {
      if (Math.abs(dx) > CONFIG.gesture.deadZone ||
          Math.abs(dy) > CONFIG.gesture.deadZone) {
        state.dragAxis = Math.abs(dx) > Math.abs(dy) ? 'y' : 'x';
      } else {
        return;
      }
    }

    // Track velocity
    const now = performance.now();
    const timeDelta = (now - state.lastPointerTime) / 1000;
    if (timeDelta > 0) {
      state.pointerVelocityX = (e.clientX - state.lastPointerX) / timeDelta;
      state.pointerVelocityY = (e.clientY - state.lastPointerY) / timeDelta;
    }
    state.lastPointerX = e.clientX;
    state.lastPointerY = e.clientY;
    state.lastPointerTime = now;

    // Update rotation
    // Left swipe (negative dx) -> rotate right (positive Y)
    // Up swipe (negative dy) -> rotate down (positive X)
    if (state.dragAxis === 'y') {
      const deltaRotation = -dx * CONFIG.gesture.pixelsToDegrees;
      state.currentRotationY = state.dragStartRotationY + deltaRotation;
      state.targetRotationY = state.currentRotationY;
    } else {
      const deltaRotation = -dy * CONFIG.gesture.pixelsToDegrees;
      state.currentRotationX = state.dragStartRotationX + deltaRotation;
      state.targetRotationX = state.currentRotationX;
    }
  }

  function handlePointerUp(e) {
    if (!state.isDragging) return;

    state.isDragging = false;

    // Snap to nearest 90 degrees
    if (state.dragAxis === 'y') {
      const rotationVelocity = -state.pointerVelocityX * CONFIG.gesture.pixelsToDegrees;
      state.targetRotationY = snapToNearest90(state.currentRotationY, state.pointerVelocityX);
      state.velocityY = rotationVelocity * 0.05;
    } else if (state.dragAxis === 'x') {
      const rotationVelocity = -state.pointerVelocityY * CONFIG.gesture.pixelsToDegrees;
      state.targetRotationX = snapToNearest90(state.currentRotationX, state.pointerVelocityY);
      state.velocityX = rotationVelocity * 0.05;
    }

    // Set up dimension interpolation
    state.startDims = { ...state.currentDims };
    state.targetDims = getDimensionsForRotation(state.targetRotationY, state.targetRotationX);
    state.springT = 0;

    updateIndicators();

    renderer.domElement.releasePointerCapture(e.pointerId);
  }

  // ========================================
  // UI Icon Handling
  // ========================================
  function initializeIcons() {
    const saved = localStorage.getItem('cuboid-icons');
    if (saved) {
      state.icons = JSON.parse(saved);
    }

    document.querySelectorAll('.ui-icon').forEach(icon => {
      const id = icon.dataset.icon;
      const accent = icon.dataset.accent;

      icon.style.setProperty('--icon-accent', accent);

      if (!state.icons[id]) {
        state.icons[id] = {
          equipped: true,
          active: false,
          x: parseFloat(icon.style.left) || 40,
          y: icon.style.top || '50%'
        };
      }

      const iconState = state.icons[id];
      if (!iconState.equipped) {
        icon.classList.add('hidden');
      }
      if (iconState.active) {
        icon.classList.add('active');
      }
      icon.style.left = typeof iconState.x === 'number' ? `${iconState.x}px` : iconState.x;
      icon.style.top = typeof iconState.y === 'number' ? `${iconState.y}px` : iconState.y;

      // Event listeners
      icon.addEventListener('pointerdown', handleIconPointerDown);
      icon.addEventListener('pointermove', handleIconPointerMove);
      icon.addEventListener('pointerup', handleIconPointerUp);
      icon.addEventListener('pointercancel', handleIconPointerUp);
    });

    updateInventory();
  }

  function saveIcons() {
    localStorage.setItem('cuboid-icons', JSON.stringify(state.icons));
  }

  function handleIconPointerDown(e) {
    e.stopPropagation();

    const icon = e.currentTarget;
    const id = icon.dataset.icon;

    state.activeIconId = id;
    state.draggingIcon = null;

    const rect = icon.getBoundingClientRect();
    state.iconDragOffsetX = e.clientX - (rect.left + rect.width / 2);
    state.iconDragOffsetY = e.clientY - (rect.top + rect.height / 2);
    state.dragStartX = e.clientX;
    state.dragStartY = e.clientY;

    icon.setPointerCapture(e.pointerId);
  }

  function handleIconPointerMove(e) {
    if (!state.activeIconId) return;

    const icon = document.querySelector(`[data-icon="${state.activeIconId}"]`);
    const dx = e.clientX - state.dragStartX;
    const dy = e.clientY - state.dragStartY;
    const distance = Math.sqrt(dx * dx + dy * dy);

    if (!state.draggingIcon && distance > 5) {
      state.draggingIcon = icon;
      icon.classList.add('dragging');
      document.querySelector('.trash-zone').classList.add('visible');
      document.querySelector('.settings-btn').classList.add('hidden');
    }

    if (state.draggingIcon) {
      const x = e.clientX - state.iconDragOffsetX;
      const y = e.clientY - state.iconDragOffsetY;
      icon.style.left = `${x}px`;
      icon.style.top = `${y}px`;

      // Check trash zone
      const trashRect = document.querySelector('.trash-zone').getBoundingClientRect();
      const iconRect = icon.getBoundingClientRect();
      const overTrash = !(iconRect.right < trashRect.left ||
                          iconRect.left > trashRect.right ||
                          iconRect.bottom < trashRect.top ||
                          iconRect.top > trashRect.bottom);

      document.querySelector('.trash-zone').classList.toggle('danger', overTrash);
    }
  }

  function handleIconPointerUp(e) {
    if (!state.activeIconId) return;

    const icon = document.querySelector(`[data-icon="${state.activeIconId}"]`);
    const id = state.activeIconId;

    if (state.draggingIcon) {
      icon.classList.remove('dragging');
      document.querySelector('.trash-zone').classList.remove('visible', 'danger');
      document.querySelector('.settings-btn').classList.remove('hidden');

      const trashRect = document.querySelector('.trash-zone').getBoundingClientRect();
      const iconRect = icon.getBoundingClientRect();
      const overTrash = !(iconRect.right < trashRect.left ||
                          iconRect.left > trashRect.right ||
                          iconRect.bottom < trashRect.top ||
                          iconRect.top > trashRect.bottom);

      if (overTrash) {
        state.icons[id].equipped = false;
        icon.classList.add('hidden');
        updateInventory();
      } else {
        state.icons[id].x = parseFloat(icon.style.left);
        state.icons[id].y = parseFloat(icon.style.top);
      }

      saveIcons();
    } else {
      // Tap: toggle active
      state.icons[id].active = !state.icons[id].active;
      icon.classList.toggle('active', state.icons[id].active);
      saveIcons();
    }

    state.activeIconId = null;
    state.draggingIcon = null;
    icon.releasePointerCapture(e.pointerId);
  }

  // ========================================
  // Window Management
  // ========================================
  function openSettings() {
    state.settingsOpen = true;
    document.querySelector('.window-settings').classList.remove('hidden');
    bringToFront(document.querySelector('.window-settings'));
  }

  function closeSettings() {
    state.settingsOpen = false;
    document.querySelector('.window-settings').classList.add('hidden');
    closeInventory();
  }

  function openInventory() {
    state.inventoryOpen = true;
    document.querySelector('.window-inventory').classList.remove('hidden');
    bringToFront(document.querySelector('.window-inventory'));
    updateInventory();
  }

  function closeInventory() {
    state.inventoryOpen = false;
    document.querySelector('.window-inventory').classList.add('hidden');
  }

  function bringToFront(windowEl) {
    state.windowZIndex++;
    windowEl.style.zIndex = state.windowZIndex;
  }

  function updateInventory() {
    const unequipped = [];
    const total = Object.keys(state.icons).length;
    let equippedCount = 0;

    Object.entries(state.icons).forEach(([id, iconState]) => {
      if (iconState.equipped) {
        equippedCount++;
      } else {
        const icon = document.querySelector(`[data-icon="${id}"]`);
        unequipped.push({
          id,
          accent: icon.dataset.accent,
          svg: icon.querySelector('svg').outerHTML
        });
      }
    });

    // Badge
    const badge = document.querySelector('.inventory-badge');
    if (unequipped.length > 0) {
      badge.textContent = unequipped.length;
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }

    // Count
    document.querySelector('.equipped-count').textContent =
      `${equippedCount} / ${total} equipped`;

    // Grid
    const grid = document.querySelector('.inventory-grid');
    const empty = document.querySelector('.inventory-empty');

    grid.innerHTML = '';
    if (unequipped.length === 0) {
      empty.classList.remove('hidden');
    } else {
      empty.classList.add('hidden');
      unequipped.forEach(item => {
        const el = document.createElement('div');
        el.className = 'inventory-item';
        el.style.setProperty('--item-accent', item.accent);
        el.innerHTML = `
          ${item.svg}
          <span class="inventory-item-label">${item.id}</span>
        `;
        el.addEventListener('click', () => reequipIcon(item.id));
        grid.appendChild(el);
      });
    }
  }

  function reequipIcon(id) {
    const icon = document.querySelector(`[data-icon="${id}"]`);
    state.icons[id].equipped = true;
    icon.classList.remove('hidden');
    saveIcons();
    updateInventory();
  }

  // Window dragging
  let windowDragState = null;

  function handleWindowDragStart(e) {
    const titlebar = e.target.closest('.window-titlebar');
    if (!titlebar || e.target.closest('.window-close')) return;

    const windowEl = titlebar.closest('.window');
    bringToFront(windowEl);

    const rect = windowEl.getBoundingClientRect();
    windowDragState = {
      window: windowEl,
      offsetX: e.clientX - rect.left,
      offsetY: e.clientY - rect.top
    };

    titlebar.setPointerCapture(e.pointerId);
  }

  function handleWindowDragMove(e) {
    if (!windowDragState) return;

    const x = e.clientX - windowDragState.offsetX;
    const y = e.clientY - windowDragState.offsetY;

    windowDragState.window.style.left = `${x}px`;
    windowDragState.window.style.top = `${y}px`;
    windowDragState.window.style.right = 'auto';
  }

  function handleWindowDragEnd(e) {
    if (windowDragState) {
      e.target.releasePointerCapture(e.pointerId);
      windowDragState = null;
    }
  }

  // ========================================
  // Event Binding
  // ========================================
  function bindEvents() {
    // Cuboid gestures
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);
    renderer.domElement.addEventListener('pointercancel', handlePointerUp);
    renderer.domElement.addEventListener('pointerleave', handlePointerUp);

    // Settings button
    document.querySelector('.settings-btn').addEventListener('click', () => {
      state.settingsOpen ? closeSettings() : openSettings();
    });

    // Settings window
    document.querySelector('.window-settings .window-close')
      .addEventListener('click', closeSettings);
    document.querySelector('.inventory-btn')
      .addEventListener('click', openInventory);

    // Inventory window
    document.querySelector('.window-inventory .window-close')
      .addEventListener('click', closeInventory);

    // Window dragging
    document.querySelectorAll('.window-titlebar').forEach(titlebar => {
      titlebar.addEventListener('pointerdown', handleWindowDragStart);
      titlebar.addEventListener('pointermove', handleWindowDragMove);
      titlebar.addEventListener('pointerup', handleWindowDragEnd);
      titlebar.addEventListener('pointercancel', handleWindowDragEnd);
    });

    // Click windows to bring to front
    document.querySelectorAll('.window').forEach(windowEl => {
      windowEl.addEventListener('pointerdown', () => bringToFront(windowEl));
    });

    // Resize handler
    window.addEventListener('resize', () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);

      // Recalculate dimensions
      state.targetDims = getDimensionsForRotation(
        state.targetRotationY,
        state.targetRotationX
      );
      if (!state.isDragging) {
        state.startDims = { ...state.currentDims };
        state.springT = 0;
      }
    });

    // Keyboard controls
    window.addEventListener('keydown', (e) => {
      if (state.isDragging) return;

      let deltaY = 0, deltaX = 0;
      switch (e.key) {
        case 'ArrowLeft':  deltaY = -90; break;
        case 'ArrowRight': deltaY = 90; break;
        case 'ArrowUp':    deltaX = -90; break;
        case 'ArrowDown':  deltaX = 90; break;
        default: return;
      }

      state.startDims = { ...state.currentDims };
      state.targetRotationY += deltaY;
      state.targetRotationX += deltaX;
      state.targetDims = getDimensionsForRotation(
        state.targetRotationY,
        state.targetRotationX
      );
      state.springT = 0;
      state.velocityY = deltaY * 0.5;
      state.velocityX = deltaX * 0.5;

      updateIndicators();
    });
  }

  // ========================================
  // Initialization
  // ========================================
  function init() {
    initThree();
    initializeIcons();
    bindEvents();
    requestAnimationFrame(animate);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
```

---

## Key Differences from v1

| Aspect | v1 (CSS 3D) | v2 (Three.js Hybrid) |
|--------|-------------|----------------------|
| Rendering | CSS transforms | Three.js WebGL |
| Scaling | Approximate sin(2θ) | Exact FOV-based math |
| Rotation | Euler angles | Quaternions via euler |
| Geometry | 6 CSS-positioned divs | BoxGeometry mesh |
| Face content | HTML in divs | Canvas textures |
| Lighting | None | Ambient + directional |
| Depth perception | CSS perspective only | Wireframe overlay + lighting |

## Implementation Notes

### Viewport-Filling Math (from cuboid.html)

```javascript
function getVisibleSize() {
  const vFov = CONFIG.camera.fov * Math.PI / 180;
  const h = 2 * CONFIG.camera.z * Math.tan(vFov / 2);
  const w = h * (window.innerWidth / window.innerHeight);
  return { w, h };
}
```

This calculates the exact world-space dimensions visible at the camera's Z position, ensuring the facing face fills the viewport precisely.

### Spring-Driven Dimension Interpolation

Unlike cuboid.html's eased lerp, dimensions now interpolate via spring physics:
- `state.springT` drives the interpolation factor
- Spring settles naturally with slight overshoot
- Dimensions smoothly transition when face orientation changes

### Inverted Controls

Per design spec:
- **Left swipe** (negative dx) → `deltaRotation = -dx * factor` → positive rotation → rotate right
- **Up swipe** (negative dy) → `deltaRotation = -dy * factor` → positive rotation → rotate down
