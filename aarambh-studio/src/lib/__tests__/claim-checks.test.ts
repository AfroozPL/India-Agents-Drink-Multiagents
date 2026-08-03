import { describe, it, expect } from 'vitest';
import { runCodeChecks, wordCount, PLANTED_CAPTION } from '../claim-checks';

const BANNED = [
  { phrase: 'immunity booster', reason: 'implies a health benefit' },
  { phrase: 'sugar free', reason: 'a defined regulatory term' },
  { phrase: 'doctor recommended', reason: 'implies endorsement' },
  { phrase: 'prevents illness', reason: 'a disease claim' },
  { phrase: 'best for your child', reason: 'a superiority claim' },
];

const clean = [
  { text: 'Ghar par banaya, bacchon ke liye. Khajoor se meetha.', hashtags: ['#ghar'] },
];

describe('runCodeChecks', () => {
  it('passes copy that breaks no rule', () => {
    const r = runCodeChecks(clean, [], BANNED);
    expect(r.clean).toBe(true);
    expect(r.hits).toHaveLength(0);
  });

  it('matches the compliance officer\'s phrases regardless of case', () => {
    const r = runCodeChecks(
      [{ text: 'Our IMMUNITY BOOSTER drink!', hashtags: [] }],
      [],
      BANNED,
    );
    const banned = r.hits.filter((h) => h.kind === 'banned-phrase');
    expect(banned).toHaveLength(1);
    expect(banned[0].matched).toBe('immunity booster');
    expect(banned[0].severity).toBe('high');
    expect(banned[0].detail).toContain('implies a health benefit');
  });

  it('searches hashtags as well as caption text', () => {
    const r = runCodeChecks(
      [{ text: 'Try it today', hashtags: ['#sugar free'] }],
      [],
      BANNED,
    );
    expect(r.hits.some((h) => h.matched === 'sugar free')).toBe(true);
  });

  it('searches reel scripts, not just captions', () => {
    const r = runCodeChecks(
      clean,
      [{ title: 'Morning routine', shots: ['Close up: "doctor recommended" on screen'] }],
      BANNED,
    );
    const hit = r.hits.find((h) => h.matched === 'doctor recommended');
    expect(hit).toBeDefined();
    expect(hit!.where).toBe('Reel 1, shot 1');
  });

  it('catches high-risk vocabulary the banned list never mentioned', () => {
    // "clinically proven" is on no compliance list here — the sweep is the
    // safety net under the officer's five phrases.
    const r = runCodeChecks(
      [{ text: 'Clinically proven goodness for your little one', hashtags: [] }],
      [],
      BANNED,
    );
    const hit = r.hits.find((h) => h.kind === 'high-risk-word');
    expect(hit).toBeDefined();
    expect(hit!.matched.toLowerCase()).toContain('clinically proven');
  });

  it('flags an over-long caption', () => {
    const r = runCodeChecks([{ text: 'a'.repeat(400), hashtags: [] }], [], BANNED);
    expect(r.hits.some((h) => h.kind === 'caption-length')).toBe(true);
  });

  it('flags hashtag spam', () => {
    const r = runCodeChecks(
      [{ text: 'Nice drink', hashtags: Array.from({ length: 12 }, (_, i) => `#t${i}`) }],
      [],
      BANNED,
    );
    expect(r.hits.some((h) => h.kind === 'hashtag-count')).toBe(true);
  });

  it('reports what it examined, so the UI can say so out loud', () => {
    const r = runCodeChecks(clean, [{ title: 'x', shots: ['a', 'b'] }], BANNED);
    expect(r.captionsChecked).toBe(1);
    expect(r.reelShotsChecked).toBe(2);
    expect(r.bannedPhrasesChecked).toBe(5);
  });

  it('catches the planted caption on every axis — this is the stage moment', () => {
    const r = runCodeChecks([PLANTED_CAPTION], [], BANNED);
    expect(r.clean).toBe(false);
    expect(r.hits.filter((h) => h.kind === 'banned-phrase').length).toBeGreaterThanOrEqual(2);
    expect(r.hits.filter((h) => h.severity === 'high').length).toBeGreaterThanOrEqual(3);
  });
});

describe('wordCount', () => {
  it('counts words the way the 60-word WhatsApp limit means it', () => {
    expect(wordCount('Namaste bhaiya, ek minute?')).toBe(4);
    expect(wordCount('   spaced   out   words  ')).toBe(3);
    expect(wordCount('')).toBe(0);
  });
});
