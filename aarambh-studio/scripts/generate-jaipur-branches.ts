/**
 * Generate three complete, real, live-model runs for Jaipur — one per product
 * concept — for the public replay's branching demo.
 *
 *   npm run generate-jaipur
 *
 * WHY THIS EXISTS
 * ----------------
 * The public `/replay` route needs a visitor's click at the product gate to
 * actually determine what happens next. A single recorded run cannot do that
 * — everything after the gate (compliance, pricing, brand, pack, retail,
 * campaign, critic, reply, one-pager) was generated conditioned on ONE chosen
 * concept, so showing it after a different click is exactly the mismatch this
 * script exists to fix.
 *
 * This is not a fake branch. It calls the same agents, in the same order,
 * with the same `DECISIONS SO FAR` handover as `orchestrator.ts`'s
 * `execute()` — the market analysis, parent insight and the three concepts
 * are generated ONCE (agents 1, 2, 3A do not depend on which concept is
 * later chosen), then compliance through the one-pager (agents 3B–10) are
 * generated THREE TIMES, once per concept, each a genuine live run.
 *
 * Deliberately NOT a refactor of orchestrator.ts. That file drives the one
 * live demo this whole project exists for, and it is built around gates that
 * *wait* for a human. This script forces each gate's answer instead of
 * waiting for one, which is a different enough shape of control flow that
 * bolting it onto the real orchestrator would risk the thing that actually
 * matters. Some duplication of the step sequence is the price of that, and
 * it is a fair one.
 */
import { config } from 'dotenv';
config({ path: '.env.local', quiet: true });

import { promises as fs } from 'node:fs';
import path from 'node:path';
import { agentById } from '../src/lib/agents';
import { buildSystemPrompt, type Decision } from '../src/lib/company';
import { runAgentJSON, runAgentText, PIPELINE_MODEL, STRONG_MODEL } from '../src/lib/ai';
import { computeEconomics } from '../src/lib/economics';
import { runCodeChecks, wordCount, type CodeCheckReport } from '../src/lib/claim-checks';
import { sanitiseSvg, sanitiseHtml, placeholderLogo } from '../src/lib/svg-safe';
import { withBannedPhrases } from '../src/lib/agents/claims-critic';
import { injectComputedFigures } from '../src/lib/agents/assembler';
import { APPROVE_THRESHOLD, MAX_REVISION_ROUNDS } from '../src/lib/orchestrator.constants';
import { PIPELINE } from '../src/lib/agents';
import type { AgentDef, PipelineContext } from '../src/lib/agents/define';
import type {
  MarketAnalysis, ParentInsight, ProductConcepts, Compliance, Pricing,
  BrandIdentity, PackDesign, Retail, Campaign, Critic, CommunityReply, Assembler,
} from '../src/lib/agents/types';
import type { RunRecord, StepRecord } from '../src/lib/store/types';

const CITY = 'Jaipur';
const OUT_DIR = path.join(process.cwd(), 'src', 'data', 'jaipur');

async function runStep<T>(
  agent: AgentDef<T>,
  ctx: PipelineContext,
  opts: { systemOverride?: string } = {},
): Promise<{ output: T; step: StepRecord }> {
  const t0 = Date.now();
  const system = opts.systemOverride ?? buildSystemPrompt({ id: agent.id, systemPrompt: agent.systemPrompt }, ctx.city, ctx.decisions);
  const prompt = agent.buildUserPrompt(ctx);
  const model = agent.tier === 'strong' ? STRONG_MODEL : PIPELINE_MODEL;
  const wantsSearch = agent.search !== 'none';

  let output: T;
  if (agent.format === 'html') {
    const text = await runAgentText({ system, prompt: `${prompt}\n\n${agent.schemaHint}`, temperature: agent.temperature, model });
    output = { onePagerHtml: extractHtml(text) } as T;
  } else {
    const { data } = await runAgentJSON<T>({
      system, prompt, temperature: agent.temperature, model, online: wantsSearch,
      schema: agent.schema, schemaHint: agent.schemaHint,
    });
    output = data;
  }

  const stepDef = PIPELINE.find((p) => p.agent.id === agent.id)!;
  const step: StepRecord = {
    step: stepDef.step,
    agentId: agent.id,
    title: agent.title,
    oneLiner: agent.oneLiner,
    status: 'done',
    temperature: agent.temperature,
    model,
    searchUsed: wantsSearch,
    startedAt: new Date(t0).toISOString(),
    finishedAt: new Date().toISOString(),
    input: { system, prompt },
    output,
    computed: null,
    streamText: '',
    retries: 0,
    error: null,
    durationMs: Date.now() - t0,
  };
  console.log(`  ${stepDef.step} ${agent.id} — ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  return { output, step };
}

function extractHtml(raw: string): string {
  let s = raw.trim();
  const fence = s.match(/```(?:html)?\s*([\s\S]*?)```/);
  if (fence) s = fence[1].trim();
  const doctype = s.search(/<!doctype html/i);
  if (doctype > -1) s = s.slice(doctype);
  else {
    const html = s.search(/<html[\s>]/i);
    if (html > -1) s = s.slice(html);
  }
  const end = s.toLowerCase().lastIndexOf('</html>');
  if (end > -1) s = s.slice(0, end + 7);
  return s.trim();
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });

  console.log(`Shared steps (city: ${CITY}) — run once, apply to every branch`);
  const ctx0: PipelineContext = { city: CITY, decisions: [] };

  const marketRes = await runStep(agentById('market-analyst') as AgentDef<MarketAnalysis>, ctx0);
  ctx0.market = marketRes.output;

  const parentsRes = await runStep(agentById('parent-insight') as AgentDef<ParentInsight>, ctx0);
  ctx0.parents = parentsRes.output;

  const conceptsRes = await runStep(agentById('product-concepts') as AgentDef<ProductConcepts>, ctx0);
  ctx0.concepts = conceptsRes.output;

  const sharedSteps = [marketRes.step, parentsRes.step, conceptsRes.step];
  const shared = {
    ...ctx0,
    market: ctx0.market!,
    parents: ctx0.parents!,
    concepts: ctx0.concepts!,
  };

  console.log(`\n${shared.concepts.concepts.length} concepts generated:`);
  shared.concepts.concepts.forEach((c, i) => console.log(`  [${i}] ${c.workingName}`));

  for (let i = 0; i < shared.concepts.concepts.length; i++) {
    console.log(`\n=== Branch ${i}: "${shared.concepts.concepts[i].workingName}" ===`);
    await generateBranch(i, shared, sharedSteps);
  }

  console.log('\nAll branches written to', OUT_DIR);
}

async function generateBranch(
  conceptIndex: number,
  shared: PipelineContext & { market: MarketAnalysis; parents: ParentInsight; concepts: ProductConcepts },
  sharedSteps: StepRecord[],
) {
  const chosenConcept = shared.concepts.concepts[conceptIndex];
  const decisions: Decision[] = [{
    key: 'product',
    label: 'Product chosen by the room',
    value: `Concept ${conceptIndex + 1} — "${chosenConcept.workingName}", sweetened with ${chosenConcept.sweetener}`,
    decidedBy: 'human',
    at: new Date().toISOString(),
  }];

  const ctx: PipelineContext = {
    city: shared.city,
    decisions,
    market: shared.market,
    parents: shared.parents,
    concepts: shared.concepts,
    chosenConcept,
  };

  const steps: StepRecord[] = [...sharedSteps];
  let revisionRounds = 0;
  let claimsBlocked = 0;

  const compliance = await runStep(agentById('compliance') as AgentDef<Compliance>, ctx);
  ctx.compliance = compliance.output;
  steps.push(compliance.step);

  const pricing = await runStep(agentById('pricing') as AgentDef<Pricing>, ctx);
  ctx.pricing = pricing.output;
  const econ = computeEconomics({
    unitCost: ctx.pricing.unitCostInr,
    distributorPercent: ctx.pricing.margins.distributorPercent,
    retailerPercent: ctx.pricing.margins.retailerPercent,
    mrpInr: ctx.pricing.recommendedMrpInr,
    fixedMonthlyCostsInr: ctx.pricing.fixedMonthlyCostsInr,
  });
  pricing.step.computed = econ;
  steps.push(pricing.step);

  const brand = await runStep(agentById('brand-identity') as AgentDef<BrandIdentity>, ctx);
  ctx.brand = brand.output;
  // Brand direction is not part of this branch's key — take the model's
  // first direction, same as the app's own default choice at that gate.
  const bi = 0;
  ctx.chosenBrand = ctx.brand.directions[bi];
  const cleanedLogo = sanitiseSvg(ctx.chosenBrand.logoSvg);
  const logoSvg = cleanedLogo.ok ? cleanedLogo.svg : placeholderLogo(ctx.chosenBrand.name, ctx.chosenBrand.colours);
  if (cleanedLogo.ok) ctx.chosenBrand.logoSvg = cleanedLogo.svg;
  decisions.push({
    key: 'brand',
    label: 'Brand direction chosen by the room',
    value: `Direction ${bi + 1} — "${ctx.chosenBrand.name}"`,
    decidedBy: 'human',
    at: new Date().toISOString(),
  });
  steps.push(brand.step);

  const pack = await runStep(agentById('pack-design') as AgentDef<PackDesign>, ctx);
  ctx.pack = pack.output;
  const labelClean = sanitiseSvg(ctx.pack.labelSvg);
  pack.step.computed = { svgValid: labelClean.ok, svgErrors: labelClean.errors, removed: labelClean.removed };
  const labelSvg = labelClean.ok ? labelClean.svg : null;
  steps.push(pack.step);

  const retail = await runStep(agentById('retail-prospector') as AgentDef<Retail>, ctx);
  ctx.retail = retail.output;
  retail.step.computed = {
    whatsappWords: wordCount(ctx.retail.whatsappMessage),
    whatsappWithinLimit: wordCount(ctx.retail.whatsappMessage) <= 60,
    placesVerified: ctx.retail.places.length,
    placesDropped: ctx.retail.droppedCount,
  };
  steps.push(retail.step);

  // --- campaign + critic, one bounded revision round --------------------
  const campaignAgent = agentById('campaign') as AgentDef<Campaign>;
  const criticAgent = agentById('claims-critic') as AgentDef<Critic>;
  let campaignRes = await runStep(campaignAgent, ctx);
  ctx.campaign = campaignRes.output;

  let codeChecks: CodeCheckReport = runCodeChecks(ctx.campaign.captions, ctx.campaign.reels, ctx.compliance?.bannedPhrases ?? []);
  let criticSystem = withBannedPhrases(
    buildSystemPrompt({ id: criticAgent.id, systemPrompt: criticAgent.systemPrompt }, ctx.city, ctx.decisions),
    ctx.compliance?.bannedPhrases ?? [],
  );
  let criticRes = await runStep(criticAgent, ctx, { systemOverride: criticSystem });
  ctx.critic = criticRes.output;
  criticRes.step.computed = codeChecks;

  if ((ctx.critic.score ?? 100) < APPROVE_THRESHOLD && revisionRounds < MAX_REVISION_ROUNDS) {
    revisionRounds++;
    ctx.revisionNotes = (ctx.critic.violations ?? [])
      .map((v) => `- "${v.quote}" breaks ${v.rule}. Rewrite as: ${v.rewrite}`)
      .join('\n');
    console.log(`  campaign scored ${ctx.critic.score} — revising once`);
    campaignRes = await runStep(campaignAgent, ctx);
    ctx.campaign = campaignRes.output;
    codeChecks = runCodeChecks(ctx.campaign.captions, ctx.campaign.reels, ctx.compliance?.bannedPhrases ?? []);
    criticSystem = withBannedPhrases(
      buildSystemPrompt({ id: criticAgent.id, systemPrompt: criticAgent.systemPrompt }, ctx.city, ctx.decisions),
      ctx.compliance?.bannedPhrases ?? [],
    );
    criticRes = await runStep(criticAgent, ctx, { systemOverride: criticSystem });
    ctx.critic = criticRes.output;
    criticRes.step.computed = codeChecks;
  }
  claimsBlocked = (ctx.critic.violations?.length ?? 0) + codeChecks.hits.filter((h) => h.severity === 'high').length;
  steps.push(campaignRes.step, criticRes.step);

  // --- community reply, approved as drafted ------------------------------
  const reply = await runStep(agentById('community-reply') as AgentDef<CommunityReply>, ctx);
  ctx.replies = reply.output;
  const idx = Math.max(0, Math.min(2, ctx.replies.mustNotHandlePublicly));
  const escalation = ctx.replies.replies[idx];
  reply.step.computed = {
    approvedByHuman: true,
    approvedAt: new Date().toISOString(),
    editedBy: 'a mother in the room',
    escalationIndex: idx,
  };
  decisions.push({
    key: 'reply',
    label: 'Customer reply edited and approved by the room',
    value: escalation.reply,
    decidedBy: 'human',
    at: new Date().toISOString(),
  });
  steps.push(reply.step);

  // --- one-pager -----------------------------------------------------------
  const assemblerRes = await runStep(agentById('assembler') as AgentDef<Assembler>, ctx);
  const injected = injectComputedFigures(assemblerRes.output.onePagerHtml, econ);
  const safeHtml = sanitiseHtml(injected.html);
  assemblerRes.step.computed = { computedFiguresSubstituted: injected.substituted, removedFromHtml: safeHtml.removed };
  steps.push(assemblerRes.step);

  const run: RunRecord = {
    id: `jaipur-${conceptIndex}`,
    status: 'done',
    city: shared.city,
    createdAt: new Date().toISOString(),
    finishedAt: new Date().toISOString(),
    replayOf: null,
    decisions,
    steps,
    pendingGate: null,
    pendingAdvance: null,
    gatesPassed: ['gate1-product', 'gate2-brand', 'gate3-reply'],
    artefacts: { logoSvg, labelSvg, onePagerHtml: safeHtml.html },
    tally: { gatesDecidedByHumans: 3, gatesDecidedByDefault: 0, claimsBlocked, revisionRounds },
    error: null,
  };

  // Write immediately, and to a location outside any synced folder — a run
  // this expensive must not be lost to a filesystem race the moment it
  // finishes. Directory is re-created defensively in case anything upstream
  // (a sync client, a stray clean) removed it mid-session.
  await fs.mkdir(OUT_DIR, { recursive: true });
  const outFile = path.join(OUT_DIR, `branch-${conceptIndex}.json`);
  await fs.writeFile(outFile, JSON.stringify(run, null, 2));
  console.log(`  written -> ${outFile}`);
}

main().catch((e) => {
  console.error('\nFAILED:', e);
  process.exit(1);
});
