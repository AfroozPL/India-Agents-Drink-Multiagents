/**
 * DETERMINISTIC MODULE 3 — SVG SAFETY
 * ===================================
 *
 * Agents 5A and 5B emit SVG that we inject into the DOM. That is a model
 * writing markup that a browser will execute, which is exactly the shape of
 * every XSS vulnerability ever written. The model is not hostile, but "not
 * hostile" is not a security model, and a compromised or confused model
 * upstream would be indistinguishable from a malicious one here.
 *
 * Two jobs, both in code, neither delegated to a model:
 *
 *   validate  — does it parse, is it actually an <svg>, does it have a viewBox
 *   sanitise  — remove anything executable or externally-referencing
 *
 * The validate-and-retry pattern: on failure the caller sends the parser error
 * back to the model and asks for one correction. Same shape as the Zod repair
 * loop in ai.ts, and worth pointing out — "tell the model precisely what was
 * wrong and ask once" generalises to almost every structured-output problem.
 *
 * Runs on the server, so no DOMParser. Everything here is string work.
 */

export interface SvgResult {
  ok: boolean;
  svg: string;
  errors: string[];
  removed: string[];
}

const FORBIDDEN_ELEMENTS = [
  'script',
  'foreignObject',
  'iframe',
  'embed',
  'object',
  'audio',
  'video',
  'link',
  'meta',
  'set',
  'animate',
  'handler',
];

export function sanitiseSvg(input: string): SvgResult {
  const errors: string[] = [];
  const removed: string[] = [];
  let svg = (input ?? '').trim();

  if (!svg) {
    return { ok: false, svg: '', errors: ['The agent returned no SVG at all.'], removed };
  }

  // Strip any prose or code fence the model wrapped it in.
  const fence = svg.match(/```(?:svg|xml|html)?\s*([\s\S]*?)```/);
  if (fence) svg = fence[1].trim();

  const open = svg.indexOf('<svg');
  const closeIdx = svg.lastIndexOf('</svg>');
  if (open === -1) {
    return { ok: false, svg: '', errors: ['No <svg> element found in the response.'], removed };
  }
  if (closeIdx === -1) {
    return { ok: false, svg: '', errors: ['The <svg> element is never closed.'], removed };
  }
  svg = svg.slice(open, closeIdx + 6);

  // --- Remove executable and external content -----------------------------

  for (const tag of FORBIDDEN_ELEMENTS) {
    const paired = new RegExp(`<${tag}\\b[\\s\\S]*?<\\/${tag}\\s*>`, 'gi');
    const selfClosing = new RegExp(`<${tag}\\b[^>]*\\/?>`, 'gi');
    if (paired.test(svg) || selfClosing.test(svg)) removed.push(`<${tag}>`);
    svg = svg.replace(paired, '').replace(selfClosing, '');
  }

  // Inline event handlers: onclick, onload, onmouseover, anything on*=
  const handlers = svg.match(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi);
  if (handlers) {
    removed.push(`${handlers.length} inline event handler(s)`);
    svg = svg.replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  }

  // javascript: and data: URLs in href/xlink:href/style
  if (/(?:href|src)\s*=\s*("|')?\s*(?:javascript|data):/i.test(svg)) {
    removed.push('javascript:/data: URL');
    svg = svg.replace(
      /((?:xlink:)?href|src)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi,
      (whole, attr, value) =>
        /^["']?\s*(?:javascript|data):/i.test(String(value).replace(/^["']/, ''))
          ? ''
          : whole,
    );
  }

  // Remote references — a logo must be self-contained; anything fetching from
  // the network is both a privacy leak and a thing that breaks when the venue
  // Wi-Fi does. Note the `=` in the pattern: an earlier version omitted it and
  // silently matched nothing, which is exactly how a sanitiser quietly stops
  // sanitising. This is why the module has tests.
  const remote = svg.match(
    /(?:(?:xlink:)?href|src)\s*=\s*["']?https?:\/\/|url\(\s*["']?https?:\/\//gi,
  );
  if (remote) {
    removed.push(`${remote.length} external reference(s)`);
    svg = svg.replace(
      /\s(?:(?:xlink:)?href|src)\s*=\s*("https?:\/\/[^"]*"|'https?:\/\/[^']*'|https?:\/\/[^\s>]+)/gi,
      '',
    );
    svg = svg.replace(/url\(\s*["']?https?:\/\/[^)]*\)/gi, 'none');
  }

  // --- Validate ------------------------------------------------------------

  if (!/^<svg[\s>]/i.test(svg)) {
    errors.push('The markup does not start with an <svg> element.');
  }
  if (!/viewBox\s*=\s*["'][^"']+["']/i.test(svg)) {
    // Without a viewBox the logo will not scale, and on a projector that means
    // a 20px logo in the corner of a 3-metre screen.
    errors.push('The <svg> has no viewBox, so it cannot scale to the screen.');
  }
  if (/<script/i.test(svg)) {
    errors.push('A <script> element survived sanitisation.');
  }

  const balanceError = checkTagBalance(svg);
  if (balanceError) errors.push(balanceError);

  // Width/height on the root fight with our CSS sizing. Strip them and let the
  // viewBox do its job.
  svg = svg.replace(
    /^(<svg\b[^>]*?)\s(?:width|height)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi,
    '$1',
  );

  return { ok: errors.length === 0, svg, errors, removed };
}

/**
 * A cheap well-formedness check. Not a full XML parser — we do not need one,
 * because we only care whether the browser will choke, and an unbalanced tag
 * is the only way a model realistically produces markup that it will.
 */
function checkTagBalance(svg: string): string | null {
  const VOID = new Set(['path', 'circle', 'rect', 'line', 'polygon', 'polyline', 'ellipse', 'use', 'stop', 'image', 'br']);
  const stack: string[] = [];
  const tagRe = /<(\/?)([a-zA-Z][a-zA-Z0-9:-]*)\b[^>]*?(\/?)>/g;
  let m: RegExpExecArray | null;

  while ((m = tagRe.exec(svg))) {
    const [, closing, name, selfClose] = m;
    const lower = name.toLowerCase();
    if (selfClose === '/') continue;
    if (closing === '/') {
      const expected = stack.pop();
      if (expected !== lower) {
        // Report the element that was left open, not the one that closed it —
        // that is the thing the model actually has to fix, and this string is
        // handed straight back to it on the retry.
        return expected
          ? `Malformed SVG: <${expected}> is never closed; found </${lower}> instead.`
          : `Malformed SVG: </${lower}> closes nothing.`;
      }
    } else if (!VOID.has(lower)) {
      stack.push(lower);
    }
  }
  if (stack.length) return `Malformed SVG: <${stack[stack.length - 1]}> is never closed.`;
  return null;
}

/**
 * Same treatment for Agent 10's one-page HTML. It goes into a sandboxed iframe,
 * which is the real containment, but stripping scripts before it gets there
 * costs nothing and means the artefact the founder takes away is inert.
 */
export function sanitiseHtml(input: string): { html: string; removed: string[] } {
  const removed: string[] = [];
  let html = (input ?? '').trim();

  const fence = html.match(/```(?:html)?\s*([\s\S]*?)```/);
  if (fence) html = fence[1].trim();

  if (/<script/i.test(html)) removed.push('<script> block(s)');
  html = html.replace(/<script\b[\s\S]*?<\/script\s*>/gi, '');
  html = html.replace(/<script\b[^>]*\/?>/gi, '');

  const handlers = html.match(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi);
  if (handlers) {
    removed.push(`${handlers.length} inline event handler(s)`);
    html = html.replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  }

  if (/<link\b[^>]*stylesheet/i.test(html)) {
    removed.push('external stylesheet link(s)');
    html = html.replace(/<link\b[^>]*>/gi, '');
  }

  return { html, removed };
}

/**
 * If both logo attempts fail, the gate must still happen. A placeholder that
 * shows the brand's initial in its own colours is honest — it is visibly not a
 * logo — and it keeps the vote on names, taglines and colour, which is still a
 * real decision. Far better than an empty box or a broken-image icon.
 */
export function placeholderLogo(name: string, colours: string[]): string {
  const bg = colours[0] ?? '#003057';
  const fg = colours[1] ?? '#C9A227';
  const initial = (name.trim()[0] ?? '?').toUpperCase();
  return `<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${escapeXml(name)} placeholder mark">
  <rect width="200" height="200" rx="28" fill="${escapeXml(bg)}"/>
  <text x="100" y="132" text-anchor="middle" font-family="Georgia, serif" font-size="104" fill="${escapeXml(fg)}">${escapeXml(initial)}</text>
</svg>`;
}

function escapeXml(s: string): string {
  return s.replace(/[<>&"']/g, (c) =>
    ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]!,
  );
}
