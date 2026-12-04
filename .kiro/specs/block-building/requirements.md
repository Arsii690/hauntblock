Superseded by .kiro/specs/live-haunt (the owner's pivot on 4 Dec 2026).

# Introduction

**Note: This spec describes stage 1, which included live room AR (WebXR immersive-ar). Live room AR was removed by the owner's pivot. It only worked on some Android phones. The product now has a home screen with three parts: Live filter (camera restyled into blocks), Photo world (coming later) and Build anywhere (the Play Anywhere mode described here).**

Hauntblock stage 1 lets players place blocks in their real room using AR, or explore and build in a normal 3D view. Players add blocks on surfaces or on existing blocks, remove blocks, save their build, and switch between live mode (AR) and Play Anywhere.

# Glossary

**Note: Glossary entries related to live room AR (Anchor, Aiming loop, Grid, Live mode, Surface) describe features that were removed by the owner's pivot.**

- **Anchor**: a fixed point in the real world that keeps the grid stable when the player moves their phone.
- **Aiming loop**: a small glowing loop at the centre of the screen used for aiming in live mode.
- **Block**: a 0.1 m cube placed in one grid cell.
- **Build**: the collection of all blocks placed by the player.
- **Cell**: a discrete position in the grid identified by integer X, Y, Z coordinates.
- **Grid**: the 3D integer coordinate system where each cell holds at most one block.
- **Live mode**: AR on a phone where the camera feed appears behind the 3D view.
- **Play Anywhere**: a normal 3D view that works on any device without AR.
- **Surface**: a real floor, wall or tabletop detected by the hit-test system.
- **Thread Shelf**: a curved row of five round block-type samples for selection.
- **Unpick mode**: a state where tapping a block removes it instead of placing one.

# Requirements

## 1. Start

**Note: This requirement described live room AR, which was removed by the owner's pivot.**

As a player, I want to see clear options when the page loads, so that I know how to begin.

Acceptance criteria:

1. WHEN the page loads and immersive-ar is supported, THE SYSTEM SHALL offer "Build in your room" and "Explore without AR".
2. WHEN the page loads and immersive-ar is not supported, THE SYSTEM SHALL open Play Anywhere, SHALL NOT offer "Build in your room", and SHALL show a notice that says why AR is not available.
3. WHEN the player selects "Explore without AR", THE SYSTEM SHALL enter Play Anywhere.
4. WHILE the start options are shown, THE SYSTEM SHALL show "Stay aware of your surroundings while you build."

## 2. Aim

**Note: This requirement described live room AR, which was removed by the owner's pivot.**

As a player, I want to see where blocks will go, so that I can place them accurately.

Acceptance criteria:

1. WHILE live mode runs, THE SYSTEM SHALL show the aiming loop at the centre of the screen.
2. WHILE live mode runs and no surface has been found yet, THE SYSTEM SHALL show "Move your phone slowly to find a surface".
3. WHILE live mode runs, Unpick mode is off and a cell is targeted, THE SYSTEM SHALL show a ghost block in the cell that a tap would fill.
4. WHILE live mode runs and nothing is targeted or Unpick mode is on, THE SYSTEM SHALL hide the ghost block.

## 3. Place on a surface

**Note: This requirement described live room AR, which was removed by the owner's pivot.**

As a player, I want to add the first block on a surface, so that my build begins.

Acceptance criteria:

1. WHEN the player taps while aiming at a surface and no block is closer than the surface, THE SYSTEM SHALL add one block of the selected type in the empty cell resting on that surface.
2. WHEN the player taps on a surface in live mode and no grid exists yet, THE SYSTEM SHALL create the grid at that surface point before adding the block.
3. WHEN the grid is created and anchors are supported, THE SYSTEM SHALL create an anchor at that surface point.

## 4. Stack

As a player, I want to build up, so that I can create structures.

Acceptance criteria:

1. WHEN the player taps while aiming at a block face and the neighbouring cell on that face is empty, THE SYSTEM SHALL add one block of the selected type in that cell.

## 5. Unpick

As a player, I want to remove blocks I no longer want, so that I can correct mistakes.

Acceptance criteria:

1. WHILE Unpick mode is on, THE SYSTEM SHALL show a visible indicator that Unpick mode is active.
2. WHEN the player taps a block while Unpick mode is on, THE SYSTEM SHALL remove only that block and play the unpicking animation.

## 6. Stay in place

**Note: This requirement described live room AR, which was removed by the owner's pivot.**

As a player, I want my build to stay where I placed it, so that it feels real.

Acceptance criteria:

1. WHILE live mode runs, THE SYSTEM SHALL draw all blocks relative to the grid.
2. WHILE an anchor exists and is tracked, THE SYSTEM SHALL keep the grid attached to that anchor, so that blocks keep their place when the player looks away and back.
3. IF tracking is lost, THEN THE SYSTEM SHALL keep the last grid pose and show "Move your phone slowly to find the room again".
4. WHEN tracking returns, THE SYSTEM SHALL hide that notice and keep drawing the blocks relative to the grid.

## 7. Choose blocks

As a player, I want to choose from several block types, so that my build looks the way I want.

Acceptance criteria:

1. THE SYSTEM SHALL offer five block types: Wax, Moss, Plank, Bone and Lantern.
2. THE SYSTEM SHALL show the Thread Shelf with five round samples, one for each block type.
3. WHEN the player selects a sample, THE SYSTEM SHALL mark it clearly as selected.
4. WHEN the player presses a key from 1 to 5 outside live mode, THE SYSTEM SHALL select the matching block type.

## 8. Undo and clear

As a player, I want to fix mistakes or start over, so that my build remains flexible.

Acceptance criteria:

1. WHEN the player triggers Undo and the history is not empty, THE SYSTEM SHALL revert the most recent change.
2. THE SYSTEM SHALL keep at most the 500 most recent changes in the Undo history and drop the oldest.
3. WHEN the player triggers Clear, THE SYSTEM SHALL ask for confirmation.
4. WHEN the player confirms Clear, THE SYSTEM SHALL remove all blocks and record the removal as one Undo step, so that Undo restores them.

## 9. Limits

As a player, I want to know when I cannot add more, so that I understand the build limits.

Acceptance criteria:

1. IF the build holds 3,000 blocks and the player taps to place, THEN THE SYSTEM SHALL show "The build is full (3,000 blocks)" and change nothing.
2. THE SYSTEM SHALL keep every cell within -512 to 511 on each axis.

## 10. Save and open

As a player, I want my progress saved, so that I can return later.

Acceptance criteria:

1. WHEN the build changes (place, unpick, undo, clear or open file), THE SYSTEM SHALL save the build automatically on the device.
2. WHEN the player chooses Save file, THE SYSTEM SHALL download the build as a file.
3. WHEN the player chooses Open file and picks a valid save file, THE SYSTEM SHALL replace the build with it.
4. IF the opened file is not a valid save file, THEN THE SYSTEM SHALL show a clear reason and keep the current build.

## 11. Play Anywhere

As a player, I want to explore my build on any device, so that friends and judges can see it.

Acceptance criteria:

1. WHILE Play Anywhere is active, THE SYSTEM SHALL show the build in a normal 3D view with orbit controls.
2. WHEN the player clicks or taps the ground or a block while Unpick mode is off, THE SYSTEM SHALL add a block as in requirements 3 and 4.
3. WHEN the player clicks or taps a block while Unpick mode is on, THE SYSTEM SHALL remove it as in requirement 5.
4. WHEN no saved build exists, THE SYSTEM SHALL show a small sample build.

## 12. Comfort, access and privacy

As a player, I want a safe and accessible experience, so that everyone can enjoy the game.

Acceptance criteria:

1. THE SYSTEM SHALL make every button at least 48 by 48 CSS pixels with a visible text label.
2. WHEN a notice is shown, THE SYSTEM SHALL announce it to screen readers through an aria-live="polite" region.
3. WHILE the device asks for reduced motion, THE SYSTEM SHALL skip the unpicking animation and any interface animation.
4. THE SYSTEM SHALL NOT flash more than 3 times per second.
5. THE SYSTEM SHALL NOT make network requests after the page loads.
6. THE SYSTEM SHALL NOT store camera images.