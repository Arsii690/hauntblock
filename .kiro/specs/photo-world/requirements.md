Superseded by .kiro/specs/live-haunt (the owner's pivot on 4 Dec 2026).

# Introduction

Hauntblock Photo world turns any photo into an explorable 3D block world. Players take or choose a photo, see it transform into perspective-fitted stitched blocks with the Hollow glowing through any gaps, walk through the world, build and unpick blocks, knock out pieces of the photo to reveal the Hollow, and meet shy candle ghosts. The experience runs in a web browser on every modern phone and laptop, iPhone included. Minimum: iOS 16.4 Safari, Chrome 121 on Android, current desktop Chrome, Safari and Firefox.

# Glossary

- **Build anywhere**: the existing block sandbox with mouse or touch controls.
- **Candle ghost**: a shy glowing creature that wanders the free space in Photo world and flees when the player approaches.
- **Capture**: the live filter's save function, which produces an image that Photo world can open.
- **Depth estimation**: a machine-learning model that predicts the distance from the camera to each part of a photo.
- **First person**: the player sees the world from eye level at the photo's viewpoint.
- **Hollow**: the deep violet glowing void behind and between all terrain blocks, visible through any gap or knocked-out block.
- **Joystick**: an on-screen circular touch control that moves the player forward, back, left and right.
- **Knock out**: unpick a terrain block to open a glowing hole into the Hollow.
- **Last capture**: the most recent image saved by the live filter's Capture button, kept in memory as a Blob for Photo world to use.
- **Palette grade**: adjusting photo colours toward Hauntblock's 24-colour palette by a fixed strength, keeping the photo recognisable.
- **Perspective blocks**: terrain blocks whose size and position make the photo look exactly like the original from the starting viewpoint.
- **Photo world**: the third part of Hauntblock, reached from the home screen.
- **Player blocks**: blocks the player places with the existing placement system, stored in the BlockWorld and counted toward the 3,000-block limit.
- **Reveal wave**: the opening animation where terrain blocks grow from scale 0 to 1 in distance order, with a thread-gold flash running through the seams like the Stitching.
- **Run**: a toggle that doubles the player's movement speed while held.
- **Stitched block look**: each block reads as a soft-edged fitted block with a dashed seam along its borders, the same look as stage 1's Build anywhere.
- **Terrain**: the blocks built from the photo, separate from the player's BlockWorld, using perspective sizing and palette-graded colours.
- **Thread Shelf**: the existing curved row of five round block-type samples for selection.
- **Tilt to look**: an optional toggle that uses the phone's orientation to control where the player looks, in addition to drag.
- **Unpick**: remove a player block with the existing thread animation, or knock out a terrain block.

# Requirements

## 1. Photo input

As a player, I want to choose a photo to explore, so that I can turn any image into a world.

Acceptance criteria:

1. WHEN the player taps "Photo world" on the home screen, THE SYSTEM SHALL show a panel with three buttons: "Take a photo", "Choose a photo" and "Use last capture".
2. WHEN the player taps "Take a photo", THE SYSTEM SHALL open the device's camera to take a new photo.
3. WHEN the player taps "Choose a photo", THE SYSTEM SHALL let the player pick a photo from their device.
4. WHEN the player taps "Use last capture", THE SYSTEM SHALL use the most recent image saved by the live filter's Capture button.
5. IF no last capture exists, THEN THE SYSTEM SHALL disable the "Use last capture" button.
6. WHEN the player closes the panel without choosing a photo, THE SYSTEM SHALL return to the home screen.
7. WHEN a photo is chosen, THE SYSTEM SHALL decode it and limit its long side to 1024 pixels.

## 2. Depth estimation for still photos

As a player, I want the photo to become a 3D world with realistic depth, so that it feels explorable.

Acceptance criteria:

1. WHEN a photo is chosen, THE SYSTEM SHALL send it to the depth worker for depth estimation.
2. IF a WebGPU adapter is available and it supports shader-f16, THEN THE SYSTEM SHALL first try WebGPU with fp16 precision.
3. IF no such adapter is available, OR IF the WebGPU attempt fails while loading or on its first depth run, THEN THE SYSTEM SHALL use WASM with q8 quantization, and SHALL treat it as an error (criterion 7) only if the WASM attempt also fails.
4. WHILE the model downloads, THE SYSTEM SHALL show "Downloading the depth model".
5. WHILE depth is being read, THE SYSTEM SHALL show "Reading depth".
6. WHILE the world is being built, THE SYSTEM SHALL show "Building the world".
7. IF any error occurs, THEN THE SYSTEM SHALL show a notice and return the player to the home screen.

## 3. Building the terrain

As a player, I want the photo to become stitched blocks that look like the original from the starting view, so that the transformation feels intentional.

Acceptance criteria:

1. THE SYSTEM SHALL divide the photo into a grid with the long side at 96 cells.
2. FOR each cell, THE SYSTEM SHALL average the photo colour and the depth of its region.
3. THE SYSTEM SHALL convert depth to distance in metres using a fixed formula, with 0.9 m nearest and 8 m farthest.
4. THE SYSTEM SHALL build one block per cell, centred at its unprojected 3D point, facing the origin, whose width and height equal the cell's footprint at that distance.
5. THE SYSTEM SHALL keep each block's front face on the photo surface and extend the extra depth away from the camera: depthZ = max(width, maxGap); position = unproject(col, row, dist + depthZ / 2, dims); width and height stay cellFootprint at dist.
6. THE SYSTEM SHALL grade each block's colour toward the palette at a fixed strength of 0.35, so the world matches the live filter but keeps the photo recognisable.

## 4. Rendering the world

As a player, I want the terrain to look like fitted stitched blocks, so that it matches Hauntblock's style.

Acceptance criteria:

1. THE SYSTEM SHALL render terrain blocks as one InstancedMesh with per-instance colour and size.
2. THE SYSTEM SHALL use a neutral stitched block texture with bevel and dashed thread seam, so every block reads as a fitted stitched block.
3. THE SYSTEM SHALL keep terrain separate from the player's BlockWorld and not count it toward the 3,000-block limit.
4. WHEN the world opens, THE SYSTEM SHALL grow blocks from scale 0 to 1 in distance order over about 3 seconds, with a thread-gold flash running through the seams like the Stitching.
5. IF the device asks for reduced motion, THEN THE SYSTEM SHALL skip the reveal wave and show all blocks at once.

## 5. The Hollow

As a player, I want to see the Hollow behind everything, so that the world feels spooky-cozy and infinite.

Acceptance criteria:

1. THE SYSTEM SHALL render a large inside-out sphere behind all terrain with a deep violet glowing gradient.
2. THE SYSTEM SHALL add drifting specks to the Hollow.
3. WHEN a gap exists in the terrain or a terrain block is knocked out, THE SYSTEM SHALL show the Hollow through the hole.

## 6. Atmosphere

As a player, I want the world to feel spooky-cozy, so that it matches Hauntblock's mood.

Acceptance criteria:

1. THE SYSTEM SHALL add violet fog to the scene.
2. THE SYSTEM SHALL add a hemisphere light and a warm lantern point light that follows the player.
3. THE SYSTEM SHALL make the lantern light flicker gently unless reduced motion is on.
4. THE SYSTEM SHALL add a few hundred drifting dust specks using Points.
5. THE SYSTEM SHALL target 30 frames per second on a Samsung Galaxy A32 with the full terrain.

## 7. Looking around

As a player, I want to control where I look, so that I can explore the world.

Acceptance criteria:

1. WHEN the player drags on empty screen, THE SYSTEM SHALL rotate yaw and pitch.
2. THE SYSTEM SHALL clamp pitch to plus or minus 80 degrees.
3. WHEN the player enables "Tilt to look", THE SYSTEM SHALL use the device's orientation to control the camera rotation.
4. ON iOS, WHEN the player taps "Tilt to look", THE SYSTEM SHALL request permission first.
5. THE SYSTEM SHALL combine tilt and drag, with drag adding a yaw offset.
6. THE SYSTEM SHALL keep the player's eye height fixed at the photo's viewpoint.
7. WHILE the player holds the joystick with one finger, WHEN the player drags on empty screen with another finger, THE SYSTEM SHALL rotate yaw and pitch.

## 8. Moving

As a player, I want to walk through the world, so that I can explore it from different angles.

Acceptance criteria:

1. WHILE Photo world runs, THE SYSTEM SHALL show an on-screen joystick in the bottom left.
2. WHEN the player moves the joystick, THE SYSTEM SHALL move the player forward, back and sideways relative to where they look.
3. WHILE the player holds the "Run" button, THE SYSTEM SHALL double the movement speed.
4. ON a laptop or desktop, THE SYSTEM SHALL also accept W, A, S, D for movement and Shift for run.
5. THE SYSTEM SHALL set walk speed to 1.4 metres per second and run speed to 3.2 metres per second.

## 9. Collision

As a player, I want to stay outside terrain blocks, so that movement feels constrained by the world.

Acceptance criteria:

1. THE SYSTEM SHALL prevent the player from moving closer than 0.3 metres to any terrain block, or if moving closer is not possible, SHALL allow moves that do not reduce the distance to the nearest block, so the player can never be stuck.
2. THE SYSTEM SHALL prevent the player from leaving a box from 4 metres beside the viewpoint to the far wall.
3. THE SYSTEM SHALL use a simple spatial hash of terrain block bounds for collision.

## 10. Building and unpicking

As a player, I want to build and unpick blocks in the photo world, so that I can shape the space.

Acceptance criteria:

1. WHILE Photo world runs, THE SYSTEM SHALL show the Thread Shelf, Build/Unpick toggle, Undo button, Clear button and Home button.
2. WHEN the player taps empty screen for under 300 milliseconds and moves less than 6 pixels, THE SYSTEM SHALL act with the current tool.
3. THE SYSTEM SHALL raycast both player blocks and terrain blocks.
4. WHILE the Build tool is active and the player taps a block or the terrain, THE SYSTEM SHALL place a player block on the hit surface using the existing cellOnSurface or cellOnFace logic.
5. WHILE the Unpick tool is active and the player taps a player block, THE SYSTEM SHALL remove it with the existing thread animation.
6. WHILE the Unpick tool is active and the player taps a terrain block, THE SYSTEM SHALL hide it with the unpick thread effect, so the Hollow glows through the hole.
7. WHEN the player knocks out a terrain block for the first time in this session, THE SYSTEM SHALL show "You opened the Hollow."

## 11. Undo

As a player, I want to undo changes, so that I can experiment freely.

Acceptance criteria:

1. WHEN the player taps Undo, THE SYSTEM SHALL restore the last knocked-out terrain block as well as the last player block change, in one shared history.
2. THE SYSTEM SHALL keep at most 500 undo steps in the shared history, dropping the oldest.

## 12. Navigation

As a player, I want to leave Photo world, so that I can try the other parts of Hauntblock.

Acceptance criteria:

1. WHILE Photo world runs, THE SYSTEM SHALL show a Home button.
2. WHEN the player taps Home, THE SYSTEM SHALL stop the render loop and return to the home screen.
3. WHILE Photo world runs, THE SYSTEM SHALL show a "Save picture" button.
4. WHEN the player taps "Save picture", THE SYSTEM SHALL download a screenshot as hauntblock-world.png.

## 13. Ghosts

As a player, I want to meet shy creatures in the world, so that it feels alive.

Acceptance criteria:

1. THE SYSTEM SHALL create four candle ghosts: each a translucent lilac body, two amber window eyes of different sizes, and a crooked wax candle on its head with a small additive flame sprite.
2. WHILE a ghost is farther than 1.2 metres from the player, THE SYSTEM SHALL make it bob gently and wander between random points in the free space in front of the terrain.
3. WHEN a ghost is within 1.2 metres of the player, THE SYSTEM SHALL make it flee.
4. WHEN the player taps a ghost, THE SYSTEM SHALL make it spin once and show "Boo! (it is shy)".
5. THE SYSTEM SHALL keep ghosts inside the free space using pure, tested functions for wander target choice and flee steering.

## 14. Accessibility and comfort

As a player, I want an accessible experience, so that everyone can explore Photo world.

Acceptance criteria:

1. THE SYSTEM SHALL make every button at least 48 by 48 CSS pixels with a visible text label.
2. WHEN a notice is shown, THE SYSTEM SHALL announce it to screen readers through an aria-live="polite" region.
3. WHILE the device asks for reduced motion, THE SYSTEM SHALL skip the reveal wave, the lantern flicker, the drifting specks and the gentle bobbing of ghosts.
4. THE SYSTEM SHALL NOT flash more than 3 times per second.
