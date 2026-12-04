---
inclusion: always
---

# Product: HauntBlock (Hollow Lens build)

HauntBlock shows the hidden layer of your room. Point a phone or laptop camera at your room and the
haunted version appears live: night violet light, lamps glowing warm, fog rolling over the floor, a
rift opening in the wall, a Lanternmoth flying to your lamp and Gloomlings floating out of the rift.
A gold slash splits the real room from the haunted one, and you can drag it. Press freeze and a depth
model in the browser turns the frame into a 3D diorama you can look around in.

## Scope of this build

- **In:** live haunted lens, gold slash, rift you can move, Lanternmoth and Gloomlings (tap or throw
  them home), creatures that notice you (a candle under a still finger, spells drawn in gold ink:
  circle, zigzag, figure eight), hands mode with on-device hand tracking, freeze to a 3D diorama, save a still, record a 5 second clip, photo upload, a sample
  room for people with no camera, sound made live in the browser.
- **Dropped on Dec 4:** the block filter, WebXR AR and building. Our test phone (Samsung A32) has no
  depth API, and iPhone Safari, Mac and Windows laptops cannot run web AR at all.
- **Later:** share a frozen room as a link with no server (`src/core/codec.js` is ready for it).

## Devices we must support

Samsung A32 (Chrome, Android), iPhone (Safari), MacBook (Chrome/Safari), Windows laptop (Chrome/Edge).
Judges will mostly open it on a laptop, so photo upload and the sample room must work with no camera.

## Promises to the user

- **Privacy:** the camera image never leaves the device. There is no server.
- **No install:** it is a web page.

## Voice

Short, playful, a bit spooky. Talk like a friend telling a ghost story, never like a manual.
UI copy is plain English, B1 level. No dashes as punctuation in UI copy.

## Credits label

The author tag for this codebase is `arsii`. Keep it in package.json, LICENSE and file headers.
