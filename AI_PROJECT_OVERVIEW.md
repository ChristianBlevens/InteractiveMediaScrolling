# InteractiveMediaScrolling

A 3D media browsing interface built with Three.js featuring a "cube wall" navigation paradigm where users swipe through an infinite horizontal row of cubes, each containing vertically-scrollable content.

## Architecture

### Core Concept: Cube Wall
The interface presents media as faces of 3D cubes arranged in a horizontal row. Each cube represents a "topic" with multiple "versions" accessible by rotating the cube vertically. This creates a 2D navigation space:
- **Horizontal axis**: Navigate between different topics (different cubes)
- **Vertical axis**: Navigate between versions within a topic (rotate current cube)

### Why This Architecture?
The original design attempted a single cube with multi-axis rotation, but this led to gimbal lock issues where rotation axes became confused at 90-degree positions. The cube wall approach solves this by restricting each cube to single-axis rotation (X-axis only), while horizontal navigation moves between discrete cubes rather than rotating.

## Navigation Mechanics

### Gesture System
Both touch and mouse input use a unified pointer event system with axis locking - once a swipe direction is determined, it's locked for that gesture to prevent diagonal movement.

**Swipe Completion Triggers:**
- **Max displacement**: Dragging to ~35% of the full transition distance
- **Velocity-based**: Fast "flick" gestures complete even without reaching max displacement

This dual-trigger approach allows both deliberate drags and quick flicks to feel natural.

### Drag Behavior
Drag displacement uses logarithmic (tanh) clamping rather than linear clamping. This creates a "rubber band" feel where resistance increases as you approach the limit, matching iOS-style scroll physics.

### Animation System
Transitions use spring physics for natural momentum feel. The spring is tuned to be slightly overdamped to minimize overshoot while retaining organic motion. A subtle friction increase in the final 5% of horizontal transitions provides smooth deceleration into the resting position.

### Zoom Parallax
During horizontal transitions, the camera zooms out to reveal adjacent cubes, creating depth and context. The zoom follows a triangle curve - peaking at 50% of the transition, then returning to idle by completion. This prevents the jarring effect of staying zoomed out until the last moment.

## Visual Design

### Cube Geometry
- Front/back/top/bottom faces fill the viewport (match window dimensions)
- Left/right faces are squares (height = depth) for visual consistency when rotating
- Cube positioned so front face aligns exactly with window edges at rest

### Content Generation
Each cube face displays procedurally-generated content using seeded randomness:
- Topics are consistent per horizontal position (same cube always shows same topic)
- Versions vary per vertical position within each cube
- Canvas textures render directly onto cube faces (not HTML overlays)

### UI Layer
Draggable icon system with grid snapping and inventory management:
- **5 action icons**: like, search, comment, share, bookmark - stacked vertically on left by default
- **Grid snapping**: Icons snap to a 60px grid on release, based on icon center position (not pointer)
- **Snap preview**: During dragging, a ghost outline shows where the icon will land
- **Inventory system**: Drag to trash zone to unequip; re-equip from inventory window
- **Position persistence**: Icon positions saved to localStorage, restored when re-equipped

### Window System
Settings and inventory windows with smart positioning:
- **Draggable windows**: Title bar allows repositioning
- **Smart child positioning**: Child windows (inventory) open offset from parent (settings), automatically choosing direction based on available screen space - prefers right/below, falls back to left/above if insufficient room

## Source Files

| File | Purpose |
|------|---------|
| `cuboid.js` | Core 3D engine, gesture handling, spring physics, cube management |
| `styles.css` | Frosted glass UI styling, icon states, window components |
| `index.html` | DOM structure, UI elements, Three.js script loading |

## Technical Decisions

### Why Canvas Textures Over HTML Overlays?
HTML overlays positioned over 3D faces require complex CSS 3D transforms that don't perfectly match WebGL projection, especially during rotation. Canvas textures rendered directly onto geometry guarantee pixel-perfect alignment.

### Why Spring Physics Over CSS Animations?
Spring physics naturally handles interrupted gestures - if a user grabs during animation, the spring state carries over smoothly. CSS animations would require complex state management to achieve the same interruptibility.

### Why Infinite Scrolling?
Cubes are created/destroyed dynamically based on proximity to the current position. This allows infinite navigation in both horizontal directions without memory concerns, using seeded randomness to ensure consistent content regeneration.
