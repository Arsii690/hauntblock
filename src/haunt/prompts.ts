// Hauntblock: Haunting prompts for the Decart AI transform

export interface Prompt {
  id: string;
  name: string;
  text: string;
}

export const PROMPTS: Prompt[] = [
  {
    id: 'undead',
    name: 'The Rot',
    text: 'Transform every person into a photorealistic rotting undead version of themselves: grey cracked skin, sunken black eyes, dark veins, torn dirty clothes. Turn every object into an old decayed, dusty, cobwebbed version of itself. Dim candlelight, deep shadows, cinematic horror film, ultra realistic.',
  },
  {
    id: 'bones',
    name: 'Bone Court',
    text: 'Transform every person into a photorealistic living skeleton with yellowed cracked bones, keeping their clothes as tattered rotten rags and any crown or hat as a rusted relic. Turn objects into ancient bone and rusted iron versions. Cold blue moonlight, fog, cinematic horror, ultra realistic.',
  },
  {
    id: 'possessed',
    name: 'The Taken',
    text: 'Transform every person into a photorealistic possessed version of themselves: pure white eyes, pale bloodless skin, black cracks spreading from the mouth, wet tangled hair. The room becomes a decaying haunted house with peeling walls and flickering light. Cinematic horror film, ultra realistic.',
  },
  {
    id: 'pumpkin',
    name: 'Hallows',
    text: 'Turn every lamp, lantern and light into a glowing carved Halloween jack o lantern, every plant into dead black thorns, and every person into a photorealistic scarecrow figure with burlap skin and stitched mouth. Orange candle glow and black shadows, cinematic horror, ultra realistic.',
  },
  {
    id: 'drowned',
    name: 'The Drowned',
    text: 'Transform every person into a photorealistic drowned ghost: soaked pale blue skin, dripping black hair over the face, clouded eyes, rotting wet clothes. Everything looks waterlogged, mouldy and dripping. Murky green light, cinematic horror film, ultra realistic.',
  },
];

export function nextPrompt(index: number): number {
  return (index + 1) % PROMPTS.length;
}
