## Part A: Art direction (save as `.kiro/steering/art-direction.md`)

### Mood
Spooky-cozy. Halloween night in a student hostel room: mysterious and playful, never gory. Warm lantern and candle light against deep violet shadows and drifting fog.

### The world has two layers
- **Real layer:** every real surface the phone sees becomes 10 cm cubes. These use **grayscale "tintable" textures**, multiplied by the real colour the camera sees at that spot, so the room keeps its real colours in our pixel style.
- **Hollow layer:** what's behind a broken wall, plus every block the player can place. These use **full-colour haunted textures** from the palette.

### Palette (24 colours; haunted textures are snapped to these)
| Name | Hex | Name | Hex |
|---|---|---|---|
| void black | #0E0B16 | candle wax | #EBD3A8 |
| crypt shadow | #1C1528 | pumpkin orange | #F28C28 |
| deep violet | #2B2140 | lantern glow | #FFB547 |
| dusk violet | #3D3157 | flame core | #FFF1C1 |
| fog violet | #574A72 | grave moss dark | #2F4F4A |
| mist lilac | #7A6E93 | grave moss | #4F7A6A |
| pale ash | #A69FB8 | lichen | #7FB39B |
| bone white | #E6DFD0 | ectoplasm mid | #1FAF86 |
| rotten wood dark | #3A2418 | ectoplasm bright | #4DFFC3 |
| old wood | #5C3A26 | crimson stain | #8E2C48 |
| plank | #8A5A3B | rose glow | #C24B6A |
| light plank | #B98A5E | spirit blue | #6EC6FF |

### Pixel rules
- 16×16 pixels per block face. Hard pixel edges, no anti-aliasing, no dithering.
- In Three.js: `NearestFilter` for magnification and minification, `generateMipmaps = false`.
- Glowing (emissive) blocks: `h_ecto_crystal`, `h_pumpkin_face`, `h_lantern`, `h_void` (dim).
- Translucent blocks: `h_fog_glass` (about 60% opacity), `h_cobweb` (alpha comes from brightness).
- Tint formula for real-layer blocks: `final = cameraColour * (texel / 0.62)`.
- If camera colour isn't available, use these fallback tints: floor = plank, wall = pale ash, ceiling = fog violet, desk/table top = light plank, fabric = mist lilac, metal = dusk violet, clutter = pale ash, outdoor ground = grave moss.

### UI rules
- All UI is built in HTML/CSS over the AR view (WebXR DOM overlay). **No text is ever baked into images.**
- Font: Pixelify Sans (Google Fonts). Panels use carved dark wood with bone rivets; buttons are dark violet stone with an ectoplasm-green outline.
- Frames use CSS `border-image` with `image-rendering: pixelated`.
- Small icons (break, place, record, share, close, torch) are drawn in code as 16×16 pixel SVGs in palette colours.

### Originality
Every design is original. Prompts never name existing games, franchises, characters or brands.
