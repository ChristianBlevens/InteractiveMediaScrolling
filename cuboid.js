/**
 * Cuboid Media Browser - Cube Wall
 * Horizontal row of cubes with X-axis rotation for content
 */

(function() {
  'use strict';

  const CONFIG = {
    camera: { fov: 50, baseZ: 1000, zoomOutZ: 1400 },
    cube: { depthRatio: 0.15, spacing: 1.2 }, // spacing as multiplier of width
    spring: { tension: 200, friction: 18 },
    gesture: { deadZone: 10, sensitivityV: 0.4, sensitivityH: 2.4, maxDragDegrees: 35, maxDragH: 0.35, velocityThreshold: 0.4 }
  };

  // Word lists for topics and versions
  const TOPICS = ['nebula', 'cipher', 'aurora', 'vortex', 'prism', 'echo', 'flux', 'zenith', 'pulse', 'drift', 'nova', 'apex', 'void', 'bloom', 'spark', 'shade'];
  const COLORS = ['#ff6b6b', '#4dabf7', '#da77f2', '#69db7c', '#ffd43b', '#ff922b', '#20c997', '#748ffc', '#f06595', '#38d9a9'];

  // Seeded random
  function seededRandom(seed) {
    const x = Math.sin(seed * 9999) * 10000;
    return x - Math.floor(x);
  }

  // Get topic for a horizontal index (constant per cube)
  function getTopicForCube(hIndex) {
    const seed = hIndex * 7919; // Prime for better distribution
    const r = seededRandom(seed);
    return {
      name: TOPICS[Math.floor(seededRandom(seed) * TOPICS.length)],
      color: COLORS[Math.floor(seededRandom(seed + 1) * COLORS.length)]
    };
  }

  // Get version string for a vertical index
  function getVersionForIndex(hIndex, vIndex) {
    const seed = hIndex * 10000 + vIndex;
    const r1 = seededRandom(seed);
    const r2 = seededRandom(seed + 1);
    const num = Math.floor(r1 * 9000) + 1000;
    const letter = String.fromCharCode(65 + Math.floor(r2 * 26));
    return letter + num;
  }

  const state = {
    hIndex: 0,           // Current horizontal position (integer when snapped)
    hOffset: 0,          // Horizontal drag offset (0 to ±maxDragH)
    hReachedMax: false,  // Did we reach max drag?
    hMaxDirection: 0,    // Direction when max was reached

    vIndex: {},          // Per-cube vertical index: { hIndex: integer }
    vOffset: 0,          // Vertical drag offset in degrees (0 to ±maxDragDegrees)
    vReachedMax: false,  // Did we reach max drag?
    vMaxDirection: 0,    // Direction when max was reached

    isDragging: false,
    dragAxis: null,
    dragStartX: 0,
    dragStartY: 0,
    lastPointerX: 0,
    lastPointerY: 0,
    lastPointerTime: 0,
    dragVelocityX: 0,
    dragVelocityY: 0,

    // Spring animation
    isAnimating: false,
    animAxis: null,
    springValue: 0,
    springTarget: 0,
    springVelocity: 0,

    // UI
    icons: {},
    activeIconId: null,
    draggingIcon: null,
    iconDragOffsetX: 0,
    iconDragOffsetY: 0,
    settingsOpen: false,
    inventoryOpen: false,
    windowZIndex: 400
  };

  let scene, camera, renderer;
  let cubeDims = { w: 0, h: 0, d: 0 };
  const cubes = {}; // { hIndex: THREE.Mesh }

  function initThree() {
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(CONFIG.camera.fov, window.innerWidth / window.innerHeight, 1, 5000);
    camera.position.z = CONFIG.camera.baseZ;

    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setClearColor(0x0a0a0c);
    document.getElementById('canvas-container').appendChild(renderer.domElement);

    scene.add(new THREE.AmbientLight(0xffffff, 0.5));
    const light = new THREE.DirectionalLight(0xffffff, 0.6);
    light.position.set(1, 1, 2);
    scene.add(light);

    calculateDimensions();
    ensureCubesExist();
  }

  function calculateDimensions() {
    const vFov = CONFIG.camera.fov * Math.PI / 180;
    const h = 2 * CONFIG.camera.baseZ * Math.tan(vFov / 2);
    const w = h * (window.innerWidth / window.innerHeight);
    // Depth = height (so left/right faces are squares matching window height)
    cubeDims = { w, h, d: h };
  }

  // Create texture for a face showing topic:version
  function createFaceTexture(hIndex, vIndex) {
    const topic = getTopicForCube(hIndex);
    const version = getVersionForIndex(hIndex, vIndex);

    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d');

    // Background
    const gradient = ctx.createRadialGradient(512, 512, 0, 512, 512, 700);
    gradient.addColorStop(0, '#1a1a2e');
    gradient.addColorStop(1, '#0a0a0c');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 1024, 1024);

    // Grid
    ctx.strokeStyle = 'rgba(255,255,255,0.03)';
    for (let i = 0; i <= 1024; i += 64) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 1024); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(1024, i); ctx.stroke();
    }

    // Border
    ctx.strokeStyle = topic.color + '50';
    ctx.lineWidth = 4;
    ctx.strokeRect(20, 20, 984, 984);

    // Topic name
    ctx.fillStyle = topic.color;
    ctx.font = 'bold 80px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(topic.name.toUpperCase(), 512, 420);

    // Version
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '48px monospace';
    ctx.fillText(version, 512, 550);

    // Separator line
    ctx.strokeStyle = topic.color + '40';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(312, 480);
    ctx.lineTo(712, 480);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(canvas);
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    return tex;
  }

  function createCube(hIndex) {
    const vIdx = state.vIndex[hIndex] || 0;

    // Create geometry
    const geo = new THREE.BoxGeometry(1, 1, 1);

    // Materials: we'll update textures dynamically
    // Face order: +X, -X, +Y, -Y, +Z, -Z
    // For X-axis rotation: front(+Z) and back(-Z) are main content faces
    // +Y shows next content (vIdx + 1), -Y shows previous (vIdx - 1)
    const materials = [
      new THREE.MeshStandardMaterial({ color: 0x1a1a2e, roughness: 0.7 }), // +X (side)
      new THREE.MeshStandardMaterial({ color: 0x1a1a2e, roughness: 0.7 }), // -X (side)
      new THREE.MeshStandardMaterial({ roughness: 0.6 }), // +Y (top - next)
      new THREE.MeshStandardMaterial({ roughness: 0.6 }), // -Y (bottom - prev)
      new THREE.MeshStandardMaterial({ roughness: 0.6 }), // +Z (front - current)
      new THREE.MeshStandardMaterial({ roughness: 0.6 })  // -Z (back)
    ];

    const mesh = new THREE.Mesh(geo, materials);

    // Wireframe
    const wireGeo = new THREE.EdgesGeometry(geo);
    const wireMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.08 });
    mesh.add(new THREE.LineSegments(wireGeo, wireMat));

    // Store hIndex on mesh for reference
    mesh.userData.hIndex = hIndex;

    // Update textures
    updateCubeTextures(mesh, hIndex, vIdx);

    return mesh;
  }

  function updateCubeTextures(mesh, hIndex, vIdx) {
    // +Z (front) = current content
    mesh.material[4].map = createFaceTexture(hIndex, vIdx);
    mesh.material[4].needsUpdate = true;

    // -Z (back) = current + 2 (opposite face)
    mesh.material[5].map = createFaceTexture(hIndex, vIdx + 2);
    mesh.material[5].needsUpdate = true;

    // +Y (top) = previous content (down swipe reveals this)
    mesh.material[2].map = createFaceTexture(hIndex, vIdx - 1);
    mesh.material[2].needsUpdate = true;

    // -Y (bottom) = next content (up swipe reveals this)
    mesh.material[3].map = createFaceTexture(hIndex, vIdx + 1);
    mesh.material[3].needsUpdate = true;
  }

  function ensureCubesExist() {
    const center = state.hIndex;
    const range = 3;

    // Remove far cubes
    Object.keys(cubes).forEach(function(key) {
      const idx = parseInt(key);
      if (Math.abs(idx - center) > range) {
        scene.remove(cubes[idx]);
        delete cubes[idx];
      }
    });

    // Add nearby cubes
    for (let i = center - range; i <= center + range; i++) {
      if (!cubes[i]) {
        cubes[i] = createCube(i);
        scene.add(cubes[i]);
      }
    }
  }

  function updateScene() {
    // Calculate effective horizontal position
    let hPos = state.hIndex;
    if (state.isDragging && state.dragAxis === 'horizontal') {
      hPos += state.hOffset;
    } else if (state.isAnimating && state.animAxis === 'horizontal') {
      hPos += state.springValue;
    }

    // Calculate effective vertical rotation for current cube
    let vRotDeg = 0;
    const currentVIdx = state.vIndex[state.hIndex] || 0;
    if (state.isDragging && state.dragAxis === 'vertical') {
      vRotDeg = state.vOffset;
    } else if (state.isAnimating && state.animAxis === 'vertical') {
      vRotDeg = state.springValue;
    }

    // Zoom: peak at 50% horizontal movement, return to idle by 100%
    const hMovement = Math.abs(hPos - state.hIndex);
    const clampedMovement = Math.min(hMovement, 1);
    // Triangle function: 0 at 0%, 1 at 50%, 0 at 100%
    const zoomT = 1 - Math.abs(clampedMovement * 2 - 1);
    camera.position.z = CONFIG.camera.baseZ + (CONFIG.camera.zoomOutZ - CONFIG.camera.baseZ) * zoomT;

    // Update each cube
    Object.keys(cubes).forEach(function(key) {
      const idx = parseInt(key);
      const mesh = cubes[idx];

      // Horizontal position
      const relH = idx - hPos;
      mesh.position.x = relH * cubeDims.w * CONFIG.cube.spacing;

      // Push cube back so front face aligns with z=0
      mesh.position.z = -cubeDims.d / 2;

      // Scale to fill viewport
      mesh.scale.set(cubeDims.w, cubeDims.h, cubeDims.d);

      // Rotation: X-axis for vertical swipe (only on current cube)
      if (idx === state.hIndex) {
        mesh.rotation.x = vRotDeg * Math.PI / 180;
      } else {
        mesh.rotation.x = 0;
      }

      // Parallax rotation for side cubes during horizontal swipe
      const parallax = relH * 0.1 * zoomT;
      mesh.rotation.y = parallax;

      // Visibility (fade distant cubes)
      const dist = Math.abs(relH);
      mesh.visible = dist < 2.5;
    });
  }

  // Logarithmic clamping
  function clampLog(value, max) {
    return max * Math.tanh(value / (max * 1.2));
  }

  function updateSpring(dt) {
    if (!state.isAnimating) return;

    const disp = state.springTarget - state.springValue;

    // Easing: progressively increase friction as we approach target
    let friction = CONFIG.spring.friction;
    let tension = CONFIG.spring.tension;

    if (state.animAxis === 'horizontal' && state.springTarget !== 0) {
      const progress = Math.abs(state.springValue / state.springTarget);
      // Very subtle easing: only in final 5%, barely noticeable
      if (progress > 0.95) {
        const easeFactor = (progress - 0.95) / 0.05; // 0 to 1 in last 5%
        friction = CONFIG.spring.friction + easeFactor * 4; // Tiny friction bump
      }
    }

    const force = disp * tension - state.springVelocity * friction;
    state.springVelocity += force * dt;
    state.springValue += state.springVelocity * dt;

    // Use imperceptibly small thresholds for horizontal to avoid any visible snap
    const dispThreshold = state.animAxis === 'horizontal' ? 0.0001 : 0.5;
    const velThreshold = state.animAxis === 'horizontal' ? 0.001 : 1;

    if (Math.abs(disp) < dispThreshold && Math.abs(state.springVelocity) < velThreshold) {
      state.springValue = state.springTarget;
      state.isAnimating = false;

      if (state.animAxis === 'horizontal') {
        state.hIndex += Math.round(state.springTarget);
        ensureCubesExist();
      } else if (state.animAxis === 'vertical') {
        // Update vertical index (negative rotation = up swipe = next content = +1)
        const dir = state.springTarget > 0 ? -1 : (state.springTarget < 0 ? 1 : 0);
        if (dir !== 0) {
          const hIdx = state.hIndex;
          state.vIndex[hIdx] = (state.vIndex[hIdx] || 0) + dir;
          // Update textures for new position
          if (cubes[hIdx]) {
            updateCubeTextures(cubes[hIdx], hIdx, state.vIndex[hIdx]);
          }
        }
      }

      state.springValue = 0;
      state.springTarget = 0;
      state.springVelocity = 0;
      state.animAxis = null;
    }
  }

  let lastTime = 0;
  function animate(time) {
    requestAnimationFrame(animate);
    const dt = Math.min((time - lastTime) / 1000, 0.1);
    lastTime = time;

    updateSpring(dt);
    updateScene();
    renderer.render(scene, camera);
  }

  function handlePointerDown(e) {
    if (e.target.closest('.ui-icon, .window, .settings-btn, .trash-zone')) return;

    // Commit any ongoing animation
    if (state.isAnimating) {
      if (state.animAxis === 'horizontal') {
        state.hIndex += Math.round(state.springTarget);
        ensureCubesExist();
      } else if (state.animAxis === 'vertical') {
        const dir = state.springTarget > 0 ? -1 : (state.springTarget < 0 ? 1 : 0);
        if (dir !== 0) {
          const hIdx = state.hIndex;
          state.vIndex[hIdx] = (state.vIndex[hIdx] || 0) + dir;
          if (cubes[hIdx]) updateCubeTextures(cubes[hIdx], hIdx, state.vIndex[hIdx]);
        }
      }
      state.isAnimating = false;
      state.springValue = 0;
    }

    state.isDragging = true;
    state.dragAxis = null;
    state.dragStartX = e.clientX;
    state.dragStartY = e.clientY;
    state.lastPointerX = e.clientX;
    state.lastPointerY = e.clientY;
    state.lastPointerTime = performance.now();
    state.dragVelocityX = 0;
    state.dragVelocityY = 0;
    state.hOffset = 0;
    state.vOffset = 0;
    state.hReachedMax = false;
    state.vReachedMax = false;

    renderer.domElement.setPointerCapture(e.pointerId);
  }

  function handlePointerMove(e) {
    if (!state.isDragging) return;

    const dx = e.clientX - state.dragStartX;
    const dy = e.clientY - state.dragStartY;

    // Track velocity
    const now = performance.now();
    const dt = now - state.lastPointerTime;
    if (dt > 0) {
      state.dragVelocityX = (e.clientX - state.lastPointerX) / dt;
      state.dragVelocityY = (e.clientY - state.lastPointerY) / dt;
    }
    state.lastPointerX = e.clientX;
    state.lastPointerY = e.clientY;
    state.lastPointerTime = now;

    // Lock axis
    if (!state.dragAxis) {
      if (Math.abs(dx) > CONFIG.gesture.deadZone || Math.abs(dy) > CONFIG.gesture.deadZone) {
        state.dragAxis = Math.abs(dx) > Math.abs(dy) ? 'horizontal' : 'vertical';
      } else return;
    }

    if (state.dragAxis === 'horizontal') {
      // Left swipe = move to next (positive direction)
      const raw = -dx * CONFIG.gesture.sensitivityH / cubeDims.w;
      state.hOffset = clampLog(raw, CONFIG.gesture.maxDragH);

      // Check if max reached
      const maxThreshold = CONFIG.gesture.maxDragH * 0.95;
      if (Math.abs(state.hOffset) >= maxThreshold) {
        if (!state.hReachedMax) {
          state.hReachedMax = true;
          state.hMaxDirection = state.hOffset > 0 ? 1 : -1;
        }
      } else {
        // User pulled back, cancel max
        state.hReachedMax = false;
      }

    } else {
      // Up swipe = negative rotation (front goes up and away, bottom revealed)
      const raw = dy * CONFIG.gesture.sensitivityV;
      state.vOffset = clampLog(raw, CONFIG.gesture.maxDragDegrees);

      // Check if max reached
      const maxThreshold = CONFIG.gesture.maxDragDegrees * 0.95;
      if (Math.abs(state.vOffset) >= maxThreshold) {
        if (!state.vReachedMax) {
          state.vReachedMax = true;
          state.vMaxDirection = state.vOffset > 0 ? 1 : -1;
        }
      } else {
        state.vReachedMax = false;
      }
    }
  }

  function handlePointerUp(e) {
    if (!state.isDragging) return;
    state.isDragging = false;

    if (!state.dragAxis) return;

    state.isAnimating = true;
    state.animAxis = state.dragAxis;
    state.springVelocity = 0;

    if (state.dragAxis === 'horizontal') {
      state.springValue = state.hOffset;

      if (state.hReachedMax) {
        // Advance in the direction max was reached
        state.springTarget = state.hMaxDirection;
      } else if (Math.abs(state.dragVelocityX) > CONFIG.gesture.velocityThreshold) {
        // Velocity-based: advance in direction of velocity (left swipe = negative velocity = positive direction)
        state.springTarget = state.dragVelocityX < 0 ? 1 : -1;
      } else {
        // Snap back
        state.springTarget = 0;
      }
      state.hOffset = 0;

    } else {
      state.springValue = state.vOffset;

      if (state.vReachedMax) {
        // Advance to next face (90 degrees)
        state.springTarget = state.vMaxDirection * 90;
      } else if (Math.abs(state.dragVelocityY) > CONFIG.gesture.velocityThreshold) {
        // Velocity-based: advance in direction of velocity
        state.springTarget = state.dragVelocityY > 0 ? 90 : -90;
      } else {
        // Snap back
        state.springTarget = 0;
      }
      state.vOffset = 0;
    }

    state.dragAxis = null;
    renderer.domElement.releasePointerCapture(e.pointerId);
  }

  // ========== UI Icons ==========
  function initIcons() {
    const saved = localStorage.getItem('cuboid-icons');
    if (saved) state.icons = JSON.parse(saved);

    document.querySelectorAll('.ui-icon').forEach(function(icon) {
      const id = icon.dataset.icon;
      icon.style.setProperty('--icon-accent', icon.dataset.accent);

      if (!state.icons[id]) {
        state.icons[id] = { equipped: true, active: false, x: parseFloat(icon.style.left) || 40, y: icon.style.top || '50%' };
      }

      const s = state.icons[id];
      if (!s.equipped) icon.classList.add('hidden');
      if (s.active) icon.classList.add('active');
      icon.style.left = typeof s.x === 'number' ? s.x + 'px' : s.x;
      icon.style.top = typeof s.y === 'number' ? s.y + 'px' : s.y;

      icon.addEventListener('pointerdown', iconDown);
      icon.addEventListener('pointermove', iconMove);
      icon.addEventListener('pointerup', iconUp);
      icon.addEventListener('pointercancel', iconUp);
    });
    updateInventory();
  }

  function saveIcons() { localStorage.setItem('cuboid-icons', JSON.stringify(state.icons)); }

  // Grid snapping: snap icon center to nearest grid position
  var GRID_SIZE = 60; // Grid cell size in pixels
  var GRID_MARGIN = 40; // Margin from screen edges

  function snapToGrid(x, y) {
    // Snap to grid, respecting margins
    var snappedX = Math.round((x - GRID_MARGIN) / GRID_SIZE) * GRID_SIZE + GRID_MARGIN;
    var snappedY = Math.round((y - GRID_MARGIN) / GRID_SIZE) * GRID_SIZE + GRID_MARGIN;

    // Clamp to screen bounds
    snappedX = Math.max(GRID_MARGIN, Math.min(window.innerWidth - GRID_MARGIN, snappedX));
    snappedY = Math.max(GRID_MARGIN, Math.min(window.innerHeight - GRID_MARGIN, snappedY));

    return { x: snappedX, y: snappedY };
  }

  function iconDown(e) {
    e.stopPropagation();
    state.activeIconId = e.currentTarget.dataset.icon;
    state.draggingIcon = null;
    const rect = e.currentTarget.getBoundingClientRect();
    state.iconDragOffsetX = e.clientX - (rect.left + rect.width / 2);
    state.iconDragOffsetY = e.clientY - (rect.top + rect.height / 2);
    state.dragStartX = e.clientX;
    state.dragStartY = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function iconMove(e) {
    if (!state.activeIconId) return;
    const icon = document.querySelector('[data-icon="' + state.activeIconId + '"]');
    const dx = e.clientX - state.dragStartX, dy = e.clientY - state.dragStartY;

    if (!state.draggingIcon && Math.sqrt(dx*dx + dy*dy) > 5) {
      state.draggingIcon = icon;
      icon.classList.add('dragging');
      document.querySelector('.trash-zone').classList.add('visible');
      document.querySelector('.snap-preview').classList.add('visible');
      document.querySelector('.settings-btn').classList.add('hidden');
    }

    if (state.draggingIcon) {
      icon.style.left = (e.clientX - state.iconDragOffsetX) + 'px';
      icon.style.top = (e.clientY - state.iconDragOffsetY) + 'px';

      // Update snap preview position based on icon center
      const ir = icon.getBoundingClientRect();
      const iconCenterX = ir.left + ir.width / 2;
      const iconCenterY = ir.top + ir.height / 2;
      const snapped = snapToGrid(iconCenterX, iconCenterY);
      const preview = document.querySelector('.snap-preview');
      preview.style.left = snapped.x + 'px';
      preview.style.top = snapped.y + 'px';

      const tr = document.querySelector('.trash-zone').getBoundingClientRect();
      document.querySelector('.trash-zone').classList.toggle('danger',
        !(ir.right < tr.left || ir.left > tr.right || ir.bottom < tr.top || ir.top > tr.bottom));
    }
  }

  function iconUp(e) {
    if (!state.activeIconId) return;
    const icon = document.querySelector('[data-icon="' + state.activeIconId + '"]');
    const id = state.activeIconId;

    if (state.draggingIcon) {
      icon.classList.remove('dragging');
      document.querySelector('.trash-zone').classList.remove('visible', 'danger');
      document.querySelector('.snap-preview').classList.remove('visible');
      document.querySelector('.settings-btn').classList.remove('hidden');

      const tr = document.querySelector('.trash-zone').getBoundingClientRect();
      const ir = icon.getBoundingClientRect();
      if (!(ir.right < tr.left || ir.left > tr.right || ir.bottom < tr.top || ir.top > tr.bottom)) {
        // Dropped on trash - unequip but keep saved position
        state.icons[id].equipped = false;
        icon.classList.add('hidden');
        updateInventory();
      } else {
        // Snap to grid based on icon center position (not pointer)
        const iconCenterX = ir.left + ir.width / 2;
        const iconCenterY = ir.top + ir.height / 2;
        const snapped = snapToGrid(iconCenterX, iconCenterY);

        icon.style.left = snapped.x + 'px';
        icon.style.top = snapped.y + 'px';
        state.icons[id].x = snapped.x;
        state.icons[id].y = snapped.y;
      }
      saveIcons();
    } else {
      state.icons[id].active = !state.icons[id].active;
      icon.classList.toggle('active', state.icons[id].active);
      saveIcons();
    }

    state.activeIconId = null;
    state.draggingIcon = null;
    icon.releasePointerCapture(e.pointerId);
  }

  // ========== Windows ==========
  function openSettings() { state.settingsOpen = true; document.querySelector('.window-settings').classList.remove('hidden'); }
  function closeSettings() { state.settingsOpen = false; document.querySelector('.window-settings').classList.add('hidden'); closeInventory(); }

  function positionChildWindow(childWin, parentWin) {
    const parentRect = parentWin.getBoundingClientRect();
    const childWidth = childWin.offsetWidth || 320;
    const childHeight = childWin.offsetHeight || 300;
    const margin = 10;

    // Calculate available space in each direction
    const spaceAbove = parentRect.top;
    const spaceBelow = window.innerHeight - parentRect.bottom;
    const spaceLeft = parentRect.left;
    const spaceRight = window.innerWidth - parentRect.right;

    // Determine horizontal position
    var x;
    if (spaceRight >= childWidth + margin) {
      x = parentRect.right + margin;
    } else if (spaceLeft >= childWidth + margin) {
      x = parentRect.left - childWidth - margin;
    } else {
      x = Math.max(margin, Math.min(window.innerWidth - childWidth - margin, parentRect.left));
    }

    // Determine vertical position
    var y;
    if (spaceBelow >= childHeight + margin) {
      y = parentRect.top + margin;
    } else if (spaceAbove >= childHeight + margin) {
      y = parentRect.bottom - childHeight - margin;
    } else {
      y = Math.max(margin, Math.min(window.innerHeight - childHeight - margin, parentRect.top));
    }

    childWin.style.right = 'auto';
    childWin.style.left = x + 'px';
    childWin.style.top = y + 'px';
  }

  function openInventory() {
    state.inventoryOpen = true;
    const inventoryWin = document.querySelector('.window-inventory');
    const settingsWin = document.querySelector('.window-settings');

    inventoryWin.classList.remove('hidden');
    positionChildWindow(inventoryWin, settingsWin);
    updateInventory();
  }
  function closeInventory() { state.inventoryOpen = false; document.querySelector('.window-inventory').classList.add('hidden'); }

  function updateInventory() {
    const unequipped = [];
    let equipped = 0;
    Object.keys(state.icons).forEach(function(id) {
      if (state.icons[id].equipped) equipped++;
      else {
        const icon = document.querySelector('[data-icon="' + id + '"]');
        unequipped.push({ id: id, accent: icon.dataset.accent, svg: icon.querySelector('svg').outerHTML });
      }
    });

    document.querySelector('.inventory-badge').textContent = unequipped.length;
    document.querySelector('.inventory-badge').classList.toggle('hidden', unequipped.length === 0);
    document.querySelector('.equipped-count').textContent = equipped + ' / ' + Object.keys(state.icons).length + ' equipped';

    const grid = document.querySelector('.inventory-grid');
    grid.innerHTML = '';
    document.querySelector('.inventory-empty').classList.toggle('hidden', unequipped.length > 0);

    unequipped.forEach(function(item) {
      const el = document.createElement('div');
      el.className = 'inventory-item';
      el.style.setProperty('--item-accent', item.accent);
      el.innerHTML = item.svg + '<span class="inventory-item-label">' + item.id + '</span>';
      el.onclick = function() {
        state.icons[item.id].equipped = true;
        const icon = document.querySelector('[data-icon="' + item.id + '"]');
        icon.classList.remove('hidden');
        // Restore saved position
        const s = state.icons[item.id];
        icon.style.left = typeof s.x === 'number' ? s.x + 'px' : s.x;
        icon.style.top = typeof s.y === 'number' ? s.y + 'px' : s.y;
        saveIcons(); updateInventory();
      };
      grid.appendChild(el);
    });
  }

  let winDrag = null;
  function winDragStart(e) {
    const tb = e.target.closest('.window-titlebar');
    if (!tb || e.target.closest('.window-close')) return;
    const win = tb.closest('.window');
    const rect = win.getBoundingClientRect();
    winDrag = { win: win, ox: e.clientX - rect.left, oy: e.clientY - rect.top };
    tb.setPointerCapture(e.pointerId);
  }
  function winDragMove(e) { if (winDrag) { winDrag.win.style.left = (e.clientX - winDrag.ox) + 'px'; winDrag.win.style.top = (e.clientY - winDrag.oy) + 'px'; winDrag.win.style.right = 'auto'; } }
  function winDragEnd(e) { if (winDrag) { e.target.releasePointerCapture(e.pointerId); winDrag = null; } }

  function bindEvents() {
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);
    renderer.domElement.addEventListener('pointercancel', handlePointerUp);
    renderer.domElement.addEventListener('pointerleave', handlePointerUp);

    document.querySelector('.settings-btn').onclick = function() { state.settingsOpen ? closeSettings() : openSettings(); };
    document.querySelector('.window-settings .window-close').onclick = closeSettings;
    document.querySelector('.inventory-btn').onclick = openInventory;
    document.querySelector('.window-inventory .window-close').onclick = closeInventory;

    document.querySelectorAll('.window-titlebar').forEach(function(tb) {
      tb.addEventListener('pointerdown', winDragStart);
      tb.addEventListener('pointermove', winDragMove);
      tb.addEventListener('pointerup', winDragEnd);
      tb.addEventListener('pointercancel', winDragEnd);
    });

    window.addEventListener('resize', function() {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
      calculateDimensions();
    });

    // Keyboard
    window.addEventListener('keydown', function(e) {
      if (state.isDragging || state.isAnimating) return;
      let axis = null, dir = 0;
      if (e.key === 'ArrowLeft') { axis = 'horizontal'; dir = -1; }
      else if (e.key === 'ArrowRight') { axis = 'horizontal'; dir = 1; }
      else if (e.key === 'ArrowUp') { axis = 'vertical'; dir = -1; }
      else if (e.key === 'ArrowDown') { axis = 'vertical'; dir = 1; }
      else return;

      state.isAnimating = true;
      state.animAxis = axis;
      state.springValue = 0;
      state.springVelocity = dir * 3;
      state.springTarget = axis === 'horizontal' ? dir : dir * 90;
    });
  }

  function init() {
    initThree();
    initIcons();
    bindEvents();
    requestAnimationFrame(animate);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
