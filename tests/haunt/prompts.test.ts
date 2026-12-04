// Hauntblock: Property tests for haunting prompts

import { describe, test, expect } from 'vitest';
import { PROMPTS, nextPrompt } from '../../src/haunt/prompts';

describe('Prompts', () => {
  test('LH4.1: nextPrompt cycles through all five and back', () => {
    expect(nextPrompt(0)).toBe(1);
    expect(nextPrompt(1)).toBe(2);
    expect(nextPrompt(2)).toBe(3);
    expect(nextPrompt(3)).toBe(4);
    expect(nextPrompt(4)).toBe(0);
  });

  test('LH4.2: every text is under 600 characters', () => {
    for (const prompt of PROMPTS) {
      expect(prompt.text.length).toBeLessThan(600);
    }
  });

  test('LH4.3: no text has an em dash or en dash', () => {
    for (const prompt of PROMPTS) {
      expect(prompt.text).not.toContain('\u2014'); // em dash
      expect(prompt.text).not.toContain('\u2013'); // en dash
    }
  });
});
