import { describe, it, expect } from 'vitest';
import { sanitiseSvg, sanitiseHtml, placeholderLogo } from '../svg-safe';

const good = `<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg"><circle cx="100" cy="100" r="80" fill="#C9A227"/></svg>`;

describe('sanitiseSvg', () => {
  it('accepts a well-formed flat logo', () => {
    const r = sanitiseSvg(good);
    expect(r.ok).toBe(true);
    expect(r.errors).toHaveLength(0);
    expect(r.svg).toContain('<circle');
  });

  it('unwraps a code fence the model added anyway', () => {
    const r = sanitiseSvg('Here is your logo:\n```svg\n' + good + '\n```\nHope you like it!');
    expect(r.ok).toBe(true);
    expect(r.svg.startsWith('<svg')).toBe(true);
    expect(r.svg).not.toContain('Hope you like it');
  });

  it('removes a script element', () => {
    const r = sanitiseSvg(
      `<svg viewBox="0 0 10 10"><script>alert(1)</script><rect width="10" height="10"/></svg>`,
    );
    expect(r.svg).not.toMatch(/<script/i);
    expect(r.removed).toContain('<script>');
    expect(r.ok).toBe(true);
  });

  it('removes inline event handlers', () => {
    const r = sanitiseSvg(
      `<svg viewBox="0 0 10 10"><rect width="10" height="10" onclick="steal()" onmouseover="x()"/></svg>`,
    );
    expect(r.svg).not.toMatch(/onclick|onmouseover/i);
    expect(r.removed.join(' ')).toMatch(/event handler/);
  });

  it('removes javascript: urls', () => {
    const r = sanitiseSvg(
      `<svg viewBox="0 0 10 10"><a href="javascript:alert(1)"><rect width="5" height="5"/></a></svg>`,
    );
    expect(r.svg).not.toMatch(/javascript:/i);
  });

  it('removes remote references — a logo must be self-contained', () => {
    const r = sanitiseSvg(
      `<svg viewBox="0 0 10 10"><image href="https://tracker.example.com/p.png"/></svg>`,
    );
    expect(r.svg).not.toMatch(/https?:\/\/tracker/);
    expect(r.removed.join(' ')).toMatch(/external reference/);
  });

  it('rejects markup with no viewBox, because it will not scale on a projector', () => {
    const r = sanitiseSvg(`<svg width="200" height="200"><rect width="10" height="10"/></svg>`);
    expect(r.ok).toBe(false);
    expect(r.errors.join(' ')).toMatch(/viewBox/);
  });

  it('rejects an unclosed element', () => {
    const r = sanitiseSvg(`<svg viewBox="0 0 10 10"><g><rect width="5" height="5"/></svg>`);
    expect(r.ok).toBe(false);
    // The error names the element left open, because this string is handed
    // straight back to the model as the retry instruction.
    expect(r.errors.join(' ')).toMatch(/<g> is never closed/);
  });

  it('rejects a mismatched closing tag', () => {
    const r = sanitiseSvg(`<svg viewBox="0 0 10 10"><g><rect width="5" height="5"/></defs></g></svg>`);
    expect(r.ok).toBe(false);
    expect(r.errors.join(' ')).toMatch(/never closed|closes nothing/);
  });

  it('rejects a response with no svg at all', () => {
    const r = sanitiseSvg('I am unable to draw logos.');
    expect(r.ok).toBe(false);
    expect(r.errors.join(' ')).toMatch(/No <svg>/);
  });

  it('strips root width/height so our CSS controls the size', () => {
    const r = sanitiseSvg(`<svg width="200" height="200" viewBox="0 0 200 200"><rect width="5" height="5"/></svg>`);
    expect(r.ok).toBe(true);
    expect(r.svg.slice(0, r.svg.indexOf('>'))).not.toMatch(/\swidth=/);
    // Child elements keep their width — only the root is stripped.
    expect(r.svg).toContain('<rect width="5"');
  });

  it('treats self-closing void elements as balanced', () => {
    const r = sanitiseSvg(
      `<svg viewBox="0 0 10 10"><path d="M0 0"/><circle cx="1" cy="1" r="1"/><line x1="0" y1="0" x2="1" y2="1"/></svg>`,
    );
    expect(r.ok).toBe(true);
  });
});

describe('sanitiseHtml', () => {
  it('strips scripts from the one-pager', () => {
    const r = sanitiseHtml('<html><body><h1>Plan</h1><script>x()</script></body></html>');
    expect(r.html).not.toMatch(/<script/i);
    expect(r.removed.join(' ')).toMatch(/script/);
  });

  it('strips external stylesheets so the artefact prints offline', () => {
    const r = sanitiseHtml('<link rel="stylesheet" href="https://cdn.example.com/a.css"><h1>Plan</h1>');
    expect(r.html).not.toMatch(/<link/i);
  });
});

describe('placeholderLogo', () => {
  it('produces valid SVG so the gate still happens when both logos fail', () => {
    const r = sanitiseSvg(placeholderLogo('Nanhi Ghoont', ['#003057', '#C9A227', '#fff']));
    expect(r.ok).toBe(true);
    expect(r.svg).toContain('N');
  });

  it('escapes a name that would break the markup', () => {
    const r = sanitiseSvg(placeholderLogo('<script>', ['#000', '#fff', '#111']));
    expect(r.ok).toBe(true);
    expect(r.svg).not.toMatch(/<script/i);
  });
});
