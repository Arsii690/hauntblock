# Hauntblock

A spooky-cozy block-building game for the web. Players build with stitched 10 cm blocks (Wax, Moss, Plank, Bone, Lantern), stack them, unpick them with a thread animation, undo, clear, and save or open builds. Play Anywhere works in any modern browser on phones and laptops. Coming next: a live camera filter that restyles the world into stitched blocks, and photo-to-world, where a photo becomes an explorable 3D block world.

## How it was built with Kiro

Spec-driven development. The specs are in .kiro/specs (requirements, design and tasks), the steering rules in .kiro/steering, and the custom least-privilege agents in .kiro/agents (spec-writer, builder, publisher). Kiro CLI wrote all of the code, tests, specs, steering, agents and this repository's commits.

## Disclosure

Claude Code (by Anthropic) acted as the director. It researched, wrote the prompts, sent them to the Kiro CLI in headless mode, reviewed Kiro's work against the specs, and tested the app in a browser. It did not write files in this repository.

## Run it

```bash
npm install
npm run dev
```

Then open the printed localhost address.

`npm test` runs the property-based tests (Vitest and fast-check).

`npm run build` builds the static site.

## License

MIT
