---
inclusion: always
---

# Original look

Follow art-direction.md for the mood, the 24-colour palette and the creatures' story. Where it conflicts with this file, this file wins.

- Do not use 16 by 16 pixel textures or NearestFilter. Blocks in Build anywhere use smooth 256 by 256 textures drawn in code: a soft base colour, gentle grain, darker edges and a dashed stitched thread line just inside each edge. Use mipmaps.
- No row of square inventory slots. Use a curved Thread Shelf of five round samples.
- No crosshair in Build anywhere. The live filter has no aiming mark.
- No crack stages when removing a block. Unpicking: thread runs around the edge, then the block shrinks and fades in at most 300 ms.
- Use the system's rounded sans-serif font stack, not a pixel font.
- Never use names, characters, textures, sounds or interface designs from existing games or franchises.
- In the live filter, each cell reads as a soft-edged fitted block with a dashed seam, never as flat pixel art. The palette grade keeps real colours recognisable. No Minecraft-style hotbar or crosshair.
- In stage 1, ignore these parts of art-direction.md: the real layer and its tint formula, the h_ block names, border-image frames, image-rendering: pixelated and 16 by 16 pixel icons.
- Load no web fonts. Font stack: ui-rounded, system-ui, sans-serif.