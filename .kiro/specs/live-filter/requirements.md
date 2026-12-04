Superseded by .kiro/specs/live-haunt (the owner's pivot on 4 Dec 2026).

# Introduction

Hauntblock live filter turns the phone or laptop camera into a spooky-cozy block view in real time. Players see their room and themselves restyled into soft stitched blocks in Hauntblock's palette. The filter replaces live room AR, which only worked on some Android phones. Every modern phone and laptop with a camera can now experience Hauntblock.

# Glossary

- **Block size**: the cell size in screen pixels, from 8 to 40 px. Larger means chunkier, fewer cells.
- **Capture**: save the current stylized frame as hauntblock-filter.png.
- **Cell**: a square region of the screen whose pixels average into one stitched block.
- **Cover fit**: the video fills the screen and is centred, like CSS object-fit: cover.
- **Depth**: an optional enhancement that uses a machine-learning model to find which parts of the camera image are near and which are far, so near blocks (people) pop out with stronger bevels and shadows.
- **Flip**: switch between the front and back camera.
- **Grade**: adjusting the camera colours toward Hauntblock's palette by a given strength.
- **Home screen**: the new starting screen with three buttons: Live filter, Build anywhere and Photo world (disabled).
- **Mirroring**: the front camera view is flipped left-right so it feels like a mirror.
- **Photo world**: a later feature where a photo becomes an explorable 3D block world. Not designed here, but the filter's Capture produces an image that Photo world will use.
- **Spook**: the palette grade strength, from 0 (real colours) to 1 (full palette).
- **Stitched block look**: each cell reads as a soft-edged fitted block with a dashed seam along its borders, never as flat pixel art.

# Requirements

## 1. Home screen

As a player, I want three clear options when the page loads, so that I know how to begin.

Acceptance criteria:

1. WHEN the page loads, THE SYSTEM SHALL show the home screen with three large buttons: "Live filter", "Build anywhere" and "Photo world, coming soon".
2. WHEN the player taps "Build anywhere", THE SYSTEM SHALL enter the existing Play Anywhere block sandbox.
3. WHEN the player taps "Photo world, coming soon", THE SYSTEM SHALL do nothing (disabled button).
4. THE SYSTEM SHALL NOT show the reminder "Stay aware of your surroundings while you build." on the home screen.

## 2. Camera access

As a player, I want the filter to use my camera, so that I can see my room restyled.

Acceptance criteria:

1. WHEN the player taps "Live filter", THE SYSTEM SHALL request camera permission with the back camera preferred, inside the click handler.
2. IF the browser denies camera permission, THEN THE SYSTEM SHALL show "Camera permission denied" and return to the home screen.
3. IF no camera is found, THEN THE SYSTEM SHALL show "No camera found" and return to the home screen.
4. IF the page is not served over HTTPS or localhost, THEN THE SYSTEM SHALL show "Camera needs HTTPS" and return to the home screen.
5. IF any other failure occurs, THEN THE SYSTEM SHALL show "Could not start the camera" and return to the home screen.
6. WHEN the player returns to the home screen, THE SYSTEM SHALL stop all camera tracks.

## 3. Flip camera

As a player, I want to switch between front and back cameras, so that I can film myself or my room.

Acceptance criteria:

1. WHILE the filter runs, THE SYSTEM SHALL show a Flip button.
2. WHEN the player taps Flip, THE SYSTEM SHALL stop all camera tracks, request the other camera and restart the filter.
3. WHILE the front camera is active, THE SYSTEM SHALL mirror the video horizontally so it feels like a mirror.
4. WHILE the back camera is active, THE SYSTEM SHALL NOT mirror the video.

## 4. Stitched block rendering

As a player, I want the camera view restyled into soft stitched blocks, so that it feels like Hauntblock.

Acceptance criteria:

1. THE SYSTEM SHALL divide the screen into square cells whose size in pixels is the block size setting.
2. FOR each cell, THE SYSTEM SHALL average 4 video samples at the cell's quarter points.
3. THE SYSTEM SHALL grade each cell's colour toward the nearest palette colour by the spook strength, then tint shadows toward deep violet.
4. THE SYSTEM SHALL add a block bevel: brighten a thin band along the top and left edges of each cell and darken the bottom and right edges, so every cell reads as a soft-edged fitted block.
5. THE SYSTEM SHALL draw a thin dashed seam in thread gold mixed with ectoplasm green along each cell border, whose brightness breathes slowly unless reduced motion is on.
6. THE SYSTEM SHALL keep real colours recognisable at all spook strengths.

## 5. Atmosphere

As a player, I want the filter to feel spooky-cozy, so that it matches Hauntblock's mood.

Acceptance criteria:

1. THE SYSTEM SHALL add low violet mist drifting along the bottom third of the screen unless reduced motion is on.
2. THE SYSTEM SHALL add a soft vignette.
3. THE SYSTEM SHALL add a few tiny drifting specks of light unless reduced motion is on.

## 6. Depth enhancement

As a player, I want people to pop out from the background, so that the filter feels more three-dimensional.

Acceptance criteria:

1. IF navigator.gpu exists, THEN THE SYSTEM SHALL load the Depth Anything V2 Small model in a Web Worker.
2. WHILE the model downloads, THE SYSTEM SHALL show "Depth model downloading (about 50 MB)".
3. WHEN the model is ready, THE SYSTEM SHALL show "Depth ready" and clear it after 3 seconds.
4. WHILE depth is active, THE SYSTEM SHALL send a downscaled frame (256 px wide) to the worker at most every 250 ms and never while a request is in flight.
5. WHEN depth data arrives, THE SYSTEM SHALL give near cells a stronger bevel and a small drop shadow, and fade far cells into violet fog.
6. IF any worker error occurs, THEN THE SYSTEM SHALL turn depth off for this session, show "Depth unavailable" and keep the filter running without depth.

## 7. Filter controls

As a player, I want to adjust the filter, so that it looks the way I want.

Acceptance criteria:

1. WHILE the filter runs, THE SYSTEM SHALL show two labelled sliders: "Block size" (8 to 40 px) and "Spook" (0 to 1).
2. WHEN the player changes the block size slider, THE SYSTEM SHALL update the cell size immediately.
3. WHEN the player changes the spook slider, THE SYSTEM SHALL update the palette grade strength immediately.
4. WHEN the player pinches on the canvas, THE SYSTEM SHALL change the block size by the pinch scale.

## 8. Capture

As a player, I want to save the current stylized frame, so that I can share it or use it in Photo world later.

Acceptance criteria:

1. WHILE the filter runs, THE SYSTEM SHALL show a Capture button.
2. WHEN the player taps Capture, THE SYSTEM SHALL render the current stylized frame and download it as hauntblock-filter.png.
3. WHEN the player taps Capture, THE SYSTEM SHALL also keep the last capture as a Blob in memory for Photo world to use later.

## 9. Navigation

As a player, I want to leave the filter, so that I can try the other parts of Hauntblock.

Acceptance criteria:

1. WHILE the filter runs, THE SYSTEM SHALL show a Home button.
2. WHEN the player taps Home, THE SYSTEM SHALL stop all camera tracks and return to the home screen.

## 10. Performance

As a player, I want the filter to run smoothly, so that it feels responsive.

Acceptance criteria:

1. THE SYSTEM SHALL target 30 frames per second or more on a Samsung Galaxy A32 without depth.

## 11. Accessibility

As a player, I want an accessible experience, so that everyone can use the filter.

Acceptance criteria:

1. THE SYSTEM SHALL make every button at least 48 by 48 CSS pixels with a visible text label.
2. WHEN a notice is shown, THE SYSTEM SHALL announce it to screen readers through an aria-live="polite" region.
3. WHILE the device asks for reduced motion, THE SYSTEM SHALL skip the breathing stitches, the drifting mist and the drifting specks.
