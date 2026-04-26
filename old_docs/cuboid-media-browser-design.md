# Cuboid Media Browser — Design Document

## Overview

A full-screen interactive media browsing interface built around a central 3D cuboid. The cuboid acts as the primary content surface, with swipe/drag gestures rotating it to reveal different content. Overlaid on top of the cuboid is a fully customizable UI layer where icons can be dragged, repositioned, equipped, and unequipped by the user. The entire experience should feel physical and responsive — closer to a game UI than a traditional web interface.

---

## The Cuboid

### Shape and Sizing

The cuboid is a 3D rectangular box centered in the viewport. It has four large faces (front, back, left, right) and two narrow faces (top, bottom). The large faces match the viewport dimensions. The narrow faces have a fixed shallow depth (the "thickness" of the cuboid).

**Critical requirement:** The face currently facing the user must ALWAYS fill the entire viewport, regardless of the cuboid's current rotation angle. During mid-rotation, the cuboid's projected silhouette becomes wider or taller than a single face (because the depth/side faces become partially visible). The cuboid must dynamically scale up during rotation so that the front-facing surface still spans edge-to-edge of the screen, then scale back to 1:1 when the rotation completes and a face is flush with the camera. This is a continuous, per-frame calculation — not a transition between two sizes.

### Rotation Axes

- **Horizontal swipe/drag** rotates the cuboid around the Y axis (left-right). This navigates between **topics**.
- **Vertical swipe/drag** rotates the cuboid around the X axis (up-down). This navigates between **related content** within a topic.

Only one axis of rotation is active per gesture. The axis is locked once the initial drag direction is determined (whichever axis has greater displacement past a small dead zone).

### Face Content

There are 4 topics and 4 related-content slots per topic, for 16 total content combinations. Each of the four horizontal faces is permanently assigned a topic index (0, 1, 2, 3). The content index is shared across horizontal faces. The vertical faces (top, bottom) show related content previews for the current topic.

**Critical requirement:** Face content assignments are absolute and fixed. Face 0 is always Topic 0, Face 1 is always Topic 1, etc. The cuboid's physical rotation determines which face is visible — content must never be re-indexed or re-assigned when the rotation changes. This prevents the bug where swiping causes faces to show the wrong content.

For now, all content is placeholder (topic name, emoji, related-content label).

### Gesture Physics

The cuboid's rotation is driven by spring physics, not CSS transitions. There should be a continuous animation loop updating the rotation every frame using a damped spring simulation (a force pulling toward the target angle, with velocity damping to prevent oscillation). This gives the rotation a physical, weighted feel with natural overshoot and settle.

**During a drag:** The cuboid's rotation tracks the pointer position directly (mapped from pixel displacement to degrees). The rotation is relative to the snap-target from before the gesture started.

**On release:** The cuboid snaps to the nearest 90° increment from its current angle. If the pointer velocity at release exceeds a threshold, it biases the snap in the swipe direction (so a fast flick always advances to the next face). If velocity is low, it simply snaps to whichever 90° is closest — meaning a small drag that doesn't cross the halfway point snaps back, and a drag past halfway snaps forward. The cuboid must NEVER snap back to the previous face when the user has dragged more than halfway. It holds wherever it is closest to.

**On pointer leaving the screen or losing capture:** The swipe must resolve exactly as if the user released — snap to nearest 90° with the same logic. The cuboid must never get stuck mid-rotation.

### Rotation Indicator Dots

- A horizontal row of 4 dots at the top center of the screen indicates the current topic. The active dot is wider/highlighted with the topic's accent color. The others are small and dim.
- A vertical column of 4 dots at the right center indicates the current related-content index, using the same active/inactive style.

Both update when the cuboid finishes snapping to a new face.

---

## Draggable UI Icons

### Concept

Floating icon buttons are overlaid on top of the cuboid. They represent UI actions (like, comment, share, bookmark, search, profile, home, trending). Each icon is a small rounded-square with a frosted-glass appearance (semi-transparent with backdrop blur).

### Interaction: Tap vs Drag

Icons must support both tap and drag, distinguished by movement distance.

- **Tap** (pointer down + pointer up with minimal movement): Toggles the icon's active state. Active icons show a colored glow, filled icon, and accent-colored border. Tapping again deactivates them (returns to default dim appearance). This is a toggle, not a momentary press.
- **Drag** (pointer down + movement beyond threshold + pointer up): Repositions the icon. While dragging, the icon scales up slightly and gains a stronger shadow to indicate it's "lifted." The icon follows the pointer with the offset preserved from where the grab started (no jump to center).

### Trash / Unequip

When any icon drag begins, a trash-can indicator animates into view at the **top-left** corner of the screen (scale + fade in with a springy overshoot easing). If the dragged icon is moved over the trash zone, the trash icon scales up further and changes to a danger/red highlight. Releasing the icon over the trash removes it from the screen (unequips it). The trash indicator disappears when the drag ends.

### Persistence

Icon positions and equipped/unequipped state are saved per user and persist across sessions. When an icon is re-equipped, it returns to its last known position, or a default position if it was never placed before. Default positions are defined per-icon (e.g., like/comment/share along the left edge, search near top-right, etc.).

---

## Settings and Inventory Windows

### Triple-Dot Button

A faded triple-dot (horizontal ellipsis) icon is always present in the **top-right** corner of the screen. It is deliberately low-opacity by default (around 30%) so it doesn't distract from content, but becomes more visible on hover. It does NOT appear while an icon is being dragged (since the trash occupies the top-left and the button area should stay clear).

Pressing the triple-dot **opens the Settings window**. Pressing it again (or pressing the X on the Settings window) closes Settings. The triple-dot does NOT directly open the inventory.

### Settings Window

A small, draggable floating panel with a frosted-glass dark appearance. It has:

- A title bar labeled "SETTINGS" with a drag handle (the entire title bar is draggable) and an X close button.
- A single button labeled "UI Inventory" with a package icon. If there are unequipped items, a small badge shows the count.
- A brief help text line ("Drag icons to reposition. Drop on trash to unequip.").

Pressing the "UI Inventory" button opens the Inventory window.

**Critical requirement:** Closing the Settings window must also close the Inventory window (and any other child windows that were opened from Settings). This is a cascading close — parent closes children. Closing the Inventory window alone does NOT close Settings.

### Inventory Window

A separate draggable floating panel, slightly larger than Settings. It has:

- A title bar labeled "INVENTORY" with drag handle and X close button.
- A grid of all currently unequipped UI items. Each item shows its icon (in its accent color) and label. Hovering highlights the item with its accent color.
- Pressing any unequipped item re-equips it (adds it back to the screen at its last known position or default).
- A footer showing "N / Total equipped" count.
- If all items are equipped, a message says so and suggests dragging items to trash to unequip.

### Window Layering

Both Settings and Inventory are independent floating windows that can overlap. Clicking/tapping on either window brings it to the front (highest z-index). The most recently interacted-with window is always on top. Both windows are draggable by their title bars. Both can coexist on screen simultaneously.

---

## Visual Style

### Overall Aesthetic

Dark, minimal, and atmospheric. The background is near-black. All UI chrome uses frosted glass (semi-transparent dark backgrounds with backdrop blur and subtle borders). Text is light with varying opacity for hierarchy. The feel should be sleek and spatial — not flat material design, not skeuomorphic, but something that feels like it has depth and physicality.

### Color

Each topic has its own accent color. UI icons each have an assigned accent color. The palette is neon-on-dark: bright accent colors against very dark surfaces. Gradients are subtle and radial. Borders are extremely low-opacity white.

### Typography

Two font families: a bold geometric display font for titles/headings, and a clean sans-serif for body/labels. All-caps with letter-spacing for labels and window titles.

### Motion

All transitions should feel physical. Spring physics for the cuboid. Springy overshoot for the trash appearing. Scale and opacity transitions for icon states. Subtle fade-in animations for windows appearing. No motion should feel linear or mechanical.

---

## Technical Constraints

None specified. This document is implementation-agnostic. The design can be built with any frontend technology — vanilla JS with CSS 3D transforms, React, a canvas-based renderer, or anything else. The only requirements are:

- CSS 3D transforms (or equivalent) for the cuboid rendering and perspective.
- A per-frame animation loop (requestAnimationFrame or equivalent) for the spring physics — CSS transitions cannot achieve the required spring behavior.
- Pointer events for unified mouse + touch input handling.
- Some form of persistent key-value storage for saving icon state across sessions.