# Requirements: Hollow Lens

## Introduction

Hollow Lens is the first HauntBlock build: a haunted camera filter that runs in the browser.
Your room stays your room (no blocks): the light turns to night violet, lamps stay warm, fog rolls
across the floor, a rift opens in the wall and creatures come through. Freeze turns the frame into a
3D diorama you can look around in.

**Changed on Dec 4:** the team dropped the block filter, AR and building. The look now follows the
reference pictures (`steering/look.md`): smooth and cinematic, never blocky.

## Requirement 1: Live haunted lens

**User story:** As a player, I want my camera view to show the hidden haunted layer of my room live.

1. WHEN the player opens the lens THE SYSTEM SHALL ask for camera access and show the camera through the haunted filter.
2. THE SYSTEM SHALL grade the image to night: shadows pulled toward deep violet, bright lamps kept warm (lantern glow), with a vignette.
3. THE SYSTEM SHALL draw violet fog that rolls across the lower part of the frame and pours down from the rift.
4. THE SYSTEM SHALL draw a rift in the room: an organic oval of deep violet void with swirling fog, twinkling stars and a bright lilac rim that lights the wall around it.
5. WHEN the player taps an empty part of the view THE SYSTEM SHALL move the rift there and play a whoosh.
6. THE SYSTEM SHALL show a thin gold slash that splits the real room (left) from the haunted room (right). WHEN the lens opens it SHALL sweep in; the player SHALL be able to drag it, and drag it off the edge to haunt the whole view.
7. WHERE the device has more than one camera THE SYSTEM SHALL let the player switch cameras.
8. IF camera access is refused or missing THEN THE SYSTEM SHALL offer photo upload and the sample room instead.

## Requirement 2: Creatures

**User story:** As a player, I want small creatures to come through the rift, so that my room comes alive.

1. THE SYSTEM SHALL fly a Lanternmoth in a figure eight around the brightest spot in the view (a real lamp pulls it), and near the rift when nothing is bright.
2. WHILE the rift is open THE SYSTEM SHALL let Gloomlings float out of it, up to 3 at a time, bobbing with their candles lit.
3. WHEN the player taps a Gloomling THE SYSTEM SHALL send it home with a poof and a sound, and count it.
4. THE SYSTEM SHALL hide creatures on the real side of the gold slash.
5. Creatures are built in code from rounded boxes and painted textures (Gloomling: lilac ghost cube, hollow eyes, wax candle; Lanternmoth: violet body, iron lantern head, pale wings with rose eye-spots).

## Requirement 3: Freeze into a 3D diorama

**User story:** As a player, I want to freeze my haunted room and look around inside it.

1. WHEN the player presses freeze THE SYSTEM SHALL capture the frame and estimate its depth in the browser.
2. IF the depth model fails to load or takes longer than 25 seconds THEN THE SYSTEM SHALL use a rough depth guess and say so.
3. WHEN depth is ready THE SYSTEM SHALL show the frame as a 3D relief that first matches the photo exactly, then opens up in depth while the camera glides in (one continuous camera move, no cut).
4. THE SYSTEM SHALL push the rift back into a real tunnel in the diorama, and fill the room with 3D fog wisps and sparkles at different depths.
5. THE SYSTEM SHALL let the player look around by dragging (and by tilting the phone where allowed), within limits that keep the room in view.
6. The creatures SHALL keep flying in the diorama, in 3D.

## Requirement 4: Save and share

1. THE SYSTEM SHALL save a still image of the current view.
2. THE SYSTEM SHALL record a 5 second clip of the view with its sound.
3. WHERE the browser can share files THE SYSTEM SHALL open the share sheet; otherwise it SHALL download the file.
4. The camera image SHALL never leave the device. There is no server.

## Requirement 5: No camera needed

1. THE SYSTEM SHALL let the player upload a photo and use the same lens, freeze and diorama on it.
2. THE SYSTEM SHALL offer a built-in sample room.

## Requirement 6: Look and sound

1. THE SYSTEM SHALL use only palette colours in hex colours, enforced by `npm run palette:check`.
2. THE SYSTEM SHALL synthesise all sounds live with Web Audio and SHALL offer a mute button.
3. THE SYSTEM SHALL open with a short 3D cold open: a lantern glowing in the dark, the camera pulling back, the rift opening, then the title.

## Later builds (out of scope now)

- Share a frozen room as a link with no server (`src/core/codec.js` is built and tested for this).
- Blocks you break and place. AR.

## Requirement 7: The creatures notice you (added after play-testing)

Play-testers said tapping alone gets boring, and the creatures ignore the player. This build makes the
player part of the haunted layer.

1. WHEN the player draws a sigil on the lens with one finger or the mouse THE SYSTEM SHALL recognise it
   and cast its spell: a circle summons a Gloomling where it was drawn, a zigzag sends every Gloomling
   home with a bolt of gold lightning, a figure eight calls the Lanternmoth to the stroke.
2. WHEN a stroke is not a known sigil THE SYSTEM SHALL let it fade without a spell and SHALL hint at the sigils.
3. WHEN the player holds a finger or the mouse still for a moment THE SYSTEM SHALL light a candle there.
   The Lanternmoth SHALL fly to it, and nearby Gloomlings SHALL turn to it and drift closer, but keep a shy distance.
4. WHEN the candle moves fast at a Gloomling THE SYSTEM SHALL startle it away.
5. WHERE the player turns on hand tracking and a camera is live THE SYSTEM SHALL let a pointing index finger
   act as the candle, an open palm push Gloomlings away, and a pinch pick a Gloomling up and throw it.
   Hand tracking SHALL run on the device; no image leaves it.

## Requirement 8: The haunted side breathes (ectoplasm)

The haunted half should feel alive even when nothing is touched, and react to every move the player
makes. We use a real fluid simulation, rewritten for this app from PavelDoGreat/WebGL-Fluid-Simulation (MIT).

1. WHILE the lens shows a room THE SYSTEM SHALL run a GPU fluid ("ectoplasm") and draw it only on the haunted
   side of the gold line and only inside the displayed image, behind the creatures, with soft edges.
2. WHILE the rift is open THE SYSTEM SHALL keep it exhaling slow violet ectoplasm that curls up into the room.
3. WHEN the player drags, draws, holds a candle, or moves the mouse over the haunted side THE SYSTEM SHALL
   stir the ectoplasm along the motion: gold for spell ink, warm for the candle, violet for everything else.
4. WHERE hand tracking is on THE SYSTEM SHALL let the tracked fingertips stir the ectoplasm in the air.
5. WHEN a Gloomling floats it SHALL leave a faint wake; WHEN one is thrown it SHALL leave a streak; WHEN one is
   summoned THE SYSTEM SHALL puff lilac ectoplasm; WHEN Gloomlings are banished each SHALL send out a shockwave.
6. THE SYSTEM SHALL include the ectoplasm in saved stills and clips.
7. IF the device cannot render to float or half-float textures THEN THE SYSTEM SHALL skip the ectoplasm and keep
   working. On phones it SHALL run at a lower resolution to keep the frame rate.

## Requirement 9: Possession (faces on the haunted side)

1. WHILE a live camera is on THE SYSTEM SHALL track up to two faces on the device with MediaPipe Face Landmarker,
   loaded only then. No image leaves the device. IF the model fails to load THEN the lens SHALL keep working silently.
2. WHILE a face's eyes are on the haunted side THE SYSTEM SHALL make them glow.
3. WHEN a face on the haunted side opens its mouth THE SYSTEM SHALL breathe ectoplasm out of the mouth, more the
   wider it opens.
4. WHILE there is no candle THE SYSTEM SHALL make the Gloomlings turn to look at the nearest haunted face.

## Requirement 10: Spectral echo

1. WHILE a live camera is on THE SYSTEM SHALL make anything that moves on the haunted side leave a fading violet
   afterimage, while still parts of the room look as before.
2. WHILE the lens shows a photo or the sample room THE SYSTEM SHALL skip the echo and its extra pass.

## Requirement 11: The 3D room breathes too

1. WHILE the frozen room (diorama) is shown THE SYSTEM SHALL keep the ectoplasm flowing over it. The whole diorama
   counts as haunted (no gold line), and the rift tunnel SHALL exhale it.
2. WHEN the player drags to look around, holds a candle or flicks a Gloomling in the diorama THE SYSTEM SHALL stir it.

## Requirement 12: Tilt to pour

1. WHILE the device reports its orientation THE SYSTEM SHALL make the ectoplasm rise toward the real sky, so tilting
   the phone makes the smoke flow like smoke in a tilted glass. Without orientation it SHALL rise toward the top of the screen.

## Requirement 13: Blow to gust, and the sound of the smoke

1. WHERE the player turns on the breath button THE SYSTEM SHALL listen to the microphone on the device to detect
   blowing. No audio is stored, played back or sent anywhere.
2. WHILE the player blows THE SYSTEM SHALL gust the ectoplasm up from the bottom edge, more the harder they blow.
   A strong blow SHALL snuff a lit candle and make the Gloomlings tumble away.
3. THE SYSTEM SHALL play a soft breathy wind sound whose loudness follows how hard the ectoplasm is being stirred.

## Requirement 14: A guided tour of every feature

1. WHEN the player first opens the lens THE SYSTEM SHALL show a deck of flashcards, one feature per card, with
   Back, Next and Skip, step dots, and a small animated demo of the gesture.
2. WHEN the player does the card's action THE SYSTEM SHALL tick the card and move on by itself.
3. THE SYSTEM SHALL let the player reopen the tour at any time from a button in the top bar.

## Requirement 15: No gold line

1. THE SYSTEM SHALL haunt the whole picture. The haunting rolls in over the picture as soft mist when the lens
   opens, without a visible line.

## Requirement 16: The whole person becomes the clown

1. WHILE the live camera sees a person THE SYSTEM SHALL turn the whole person into our clown, a fan homage to Art the
   Clown from Terrifier (by Damien Leone), changed a little: skin and face chalk white with their real shading,
   the hair under a white hood, the clothes a white suit with black trim, and on the face black lips that stretch into
   a wide grin, black diamond eye marks, thin black arched brows, a black nose tip and a tiny tilted black hat.
2. THE SYSTEM SHALL follow every move and expression: the face paint rides a face mesh, the body uses a body-part
   segmentation of every frame. It runs on the device; nothing is sent anywhere.
3. THE SYSTEM SHALL drop the old glowing eyes and eye breath.
