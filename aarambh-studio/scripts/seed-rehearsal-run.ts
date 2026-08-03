/**
 * Build a complete, synthetic run and save it as `data/runs/rehearsal.json`.
 *
 *   npm run seed-rehearsal
 *
 * WHY THIS EXISTS
 * ---------------
 * Two jobs, and neither is "fake the demo".
 *
 * 1. It lets you exercise the entire Studio — every renderer, all three gates,
 *    the critic screen, the close screen, the one-pager — without an API key
 *    and without spending forty-five minutes and a few dollars per attempt.
 *    You can rehearse your narration against real screens on a plane.
 *
 * 2. It is a rendering test. Every agent's output shape is here, so if a
 *    renderer breaks you find out in ten seconds rather than on stage.
 *
 * THIS IS NOT THE GOLDEN RUN. The golden run must come from a real pipeline —
 * `npm run save-golden` — because its whole purpose is to be indistinguishable
 * from live work. The content below is hand-written and would not survive
 * anyone in the room recognising a shop name. Rehearse with this; fall back to
 * a real saved run on the day.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { PIPELINE } from '../src/lib/agents';
import { computeEconomics } from '../src/lib/economics';
import { runCodeChecks } from '../src/lib/claim-checks';
import { wordCount } from '../src/lib/claim-checks';
import type { RunRecord, StepRecord } from '../src/lib/store/types';

const CITY = 'Pune';

const logo1 = `<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg"><rect width="200" height="200" rx="30" fill="#1F5C3D"/><path d="M100 42c-26 20-40 42-40 62a40 40 0 0 0 80 0c0-20-14-42-40-62z" fill="#F2C14E"/><circle cx="100" cy="118" r="14" fill="#1F5C3D"/></svg>`;
const logo2 = `<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg"><circle cx="100" cy="100" r="92" fill="#2B3A8F"/><rect x="62" y="52" width="76" height="96" rx="14" fill="#FFD166"/><rect x="86" y="34" width="28" height="24" rx="6" fill="#FFD166"/><path d="M76 108h48" stroke="#2B3A8F" stroke-width="9" stroke-linecap="round"/></svg>`;

const labelSvg = `<svg viewBox="0 0 400 600" xmlns="http://www.w3.org/2000/svg">
<rect width="400" height="600" fill="#1F5C3D"/>
<rect x="24" y="24" width="352" height="552" rx="18" fill="#FBF6E9"/>
<text x="200" y="118" text-anchor="middle" font-family="Georgia, serif" font-size="52" fill="#1F5C3D">Nanhi Ghoont</text>
<text x="200" y="158" text-anchor="middle" font-family="Helvetica, sans-serif" font-size="21" fill="#4A6B58">Chhoti si botal, poora pyaar</text>
<path d="M200 200c-38 30-58 62-58 90a58 58 0 0 0 116 0c0-28-20-60-58-90z" fill="#F2C14E"/>
<text x="200" y="404" text-anchor="middle" font-family="Helvetica, sans-serif" font-size="30" fill="#1F5C3D">Khajoor &amp; Nimbu</text>
<text x="200" y="444" text-anchor="middle" font-family="Helvetica, sans-serif" font-size="26" fill="#1F5C3D">200 ml</text>
<rect x="56" y="472" width="288" height="82" rx="8" fill="none" stroke="#9BB0A3" stroke-width="2" stroke-dasharray="7 5"/>
<text x="200" y="500" text-anchor="middle" font-family="Helvetica, sans-serif" font-size="15" fill="#6C8577">FSSAI Licence No.</text>
<text x="200" y="522" text-anchor="middle" font-family="Helvetica, sans-serif" font-size="13" fill="#6C8577">Ingredients · Nutrition · Net qty</text>
<text x="200" y="542" text-anchor="middle" font-family="Helvetica, sans-serif" font-size="13" fill="#6C8577">Best before · Batch · Address · Veg mark</text>
</svg>`;

const outputs: Record<string, unknown> = {
  'market-analyst': {
    marketLine:
      'Indian packaged non-alcoholic drinks were worth roughly USD 4–5 billion in 2023 and are growing at high single digits, with the children\'s segment shifting away from carbonated drinks.',
    sources: ['IBEF food & beverage reports', 'FSSAI labelling notifications', 'company annual reports'],
    shifts: [
      { shift: 'Mothers now read the sugar line before the flavour', evidence: 'Front-of-pack sugar labelling proposals have made sugar per serve a visible number.' },
      { shift: 'Juice is losing to "not from concentrate" and traditional drinks', evidence: 'Regional brands positioning on aam panna and buttermilk have grown fastest in metros.' },
      { shift: 'Buying moved to the small local shop and to WhatsApp groups', evidence: 'Kirana remains the majority of packaged food volume outside quick-commerce metros.' },
    ],
    competitors: [
      { brand: 'Paper Boat', product: 'Aam Panna', packSize: '250 ml', mrpInr: 40, sugarPer100ml: 11.5, weakness: 'Priced as a treat, so it is not an everyday purchase.' },
      { brand: 'Real', product: 'Mixed Fruit Juice', packSize: '200 ml', mrpInr: 20, sugarPer100ml: 12, weakness: 'From concentrate, and mothers increasingly know it.' },
      { brand: 'B Natural', product: 'Mango Juice', packSize: '200 ml', mrpInr: 20, sugarPer100ml: 10.8, weakness: 'Little to distinguish it on the shelf.' },
      { brand: 'Slurrp Farm', product: 'Kids drink mixes', packSize: '200 g', mrpInr: 180, sugarPer100ml: null, weakness: 'Online-first and expensive for a kirana shelf.' },
      { brand: 'Amul', product: 'Kool Kesar', packSize: '200 ml', mrpInr: 25, sugarPer100ml: null, weakness: 'Milk-based, so it does not travel without cold chain.' },
    ],
    gap: 'Nobody is selling an everyday, low-sugar, non-dairy children\'s drink at kirana prices with the sugar figure printed where a mother can see it.',
    unverified: [
      'Sugar per 100 ml for Slurrp Farm and Amul Kool Kesar — could not find a published figure.',
      'The market size range is an estimate drawn from industry reports, not a single audited source.',
      'MRPs vary by city and were taken from listings, not from shelves in Pune.',
    ],
    searchUsed: true,
  },

  'parent-insight': {
    mothers: [
      { name: 'Sunita Kulkarni', who: 'Thirty-four, teaches at a school in Kothrud, leaves home at 7:10 every morning.', child: 'Aarav, seven, will not eat breakfast if he is rushed.', buysToday: 'Real juice tetra packs in a six-pack from the D-Mart run on Sundays.', fear: 'That she is quietly giving him a sugary drink every day and calling it juice.' },
      { name: 'Farah Shaikh', who: 'Twenty-nine, runs a tailoring business from home in Kondhwa.', child: 'Zoya, five, and a two-year-old who copies everything Zoya does.', buysToday: 'Whatever the kirana bhaiya has — usually Frooti, sometimes nothing.', fear: 'That the cheap thing is the wrong thing and she will only find out later.' },
    ],
    objections: [
      { says: 'My child will not drink anything that is not sweet.', honestAnswer: 'It is sweet — from dates, not added sugar. About half the sugar of a juice tetra pack.' },
      { says: 'Thirty rupees for this much? Nimbu paani at home is free.', honestAnswer: 'It is. This is for the mornings when there is no time, not for every day.' },
      { says: 'How do I know there is nothing chemical in it?', honestAnswer: 'The full ingredient list is on the front, not hidden on the back. Five things.' },
      { says: 'It will spoil, na? No preservative means no shelf life.', honestAnswer: 'Forty-five days unopened, and the date is printed. Once opened, that day.' },
      { says: 'Who is making this? I have never heard of it.', honestAnswer: 'A mother in Pune, in a licensed kitchen. The FSSAI number is on every bottle.' },
    ],
    buyingMoment: 'Not in the shop — at 7am, standing at the fridge, deciding what goes into the school bag. The shop purchase happened on Sunday and was a bet on that moment.',
  },

  'product-concepts': {
    concepts: [
      { workingName: 'Nimbu Fresh', ingredients: ['Lemon juice', 'Water', 'Date paste', 'Rock salt', 'Mint'], sweetener: 'Date paste', sweetenerRationale: 'Mothers recognise dates as food, not as an ingredient they have to look up.', estimatedSugarPer200ml: 8, whyChildDrinksTwice: 'It tastes like the nimbu paani at home, only colder and consistent.', whyMotherRebuys: 'She can name every ingredient without reading the pack.' },
      { workingName: 'Khajoor Cooler', ingredients: ['Date paste', 'Water', 'Lemon', 'Cardamom', 'Rock salt', 'Ginger extract'], sweetener: 'Date paste', sweetenerRationale: 'Dates carry the sweetness and the body, so nothing else is needed.', estimatedSugarPer200ml: 7, whyChildDrinksTwice: 'Thick enough to feel like a treat, not thin like a juice.', whyMotherRebuys: 'It is the drink she would have made if she had had twenty minutes.' },
      { workingName: 'Kokum Zing', ingredients: ['Kokum extract', 'Water', 'Jaggery', 'Cumin', 'Rock salt'], sweetener: 'Jaggery, sparingly', sweetenerRationale: 'Kokum is sharp, so it needs very little sweetening to balance.', estimatedSugarPer200ml: 6, whyChildDrinksTwice: 'The colour is startling and children show it to each other.', whyMotherRebuys: 'It is the Konkan drink she grew up with and cannot buy anywhere.' },
    ],
  },

  compliance: {
    licence: {
      tier: 'FSSAI Registration (Basic), for turnover under Rs 12 lakh a year',
      appliesWhen: 'A petty food manufacturer selling within one state below the basic-registration turnover threshold.',
      documents: ['Photo ID of the proprietor', 'Passport photograph', 'Proof of premises — rent agreement or electricity bill', 'A declaration of the food category', 'Water test report if water is an ingredient'],
      mustVerify: true,
    },
    labelChecklist: [
      'Name of the food', 'List of ingredients in descending order by weight',
      'Nutritional information per 100 ml and per serve', 'Declaration of added sugar',
      'Green dot vegetarian mark', 'Net quantity — 200 ml',
      'Name and complete address of the manufacturer', 'FSSAI licence number',
      'Batch or lot number', 'Date of manufacture and best-before date',
      'Allergen declaration', 'Storage instructions',
    ],
    allowedClaims: [
      { claim: 'No added sugar', condition: 'no sugar of any kind is added and the label carries the "contains naturally occurring sugars" qualifier' },
      { claim: 'No preservatives', condition: 'no class-II preservative is used anywhere in the process, including in the fruit base' },
      { claim: 'Made with dates', condition: 'date paste is genuinely present in the quantity the ingredient order implies' },
    ],
    bannedPhrases: [
      { phrase: 'immunity booster', reason: 'A health claim on a children\'s food, which requires substantiation you do not have.' },
      { phrase: 'sugar free', reason: 'A defined regulatory term with a numeric threshold. This product is sweetened and would fail it.' },
      { phrase: 'doctor recommended', reason: 'Implies professional endorsement; prohibited in advertising food to children.' },
      { phrase: 'improves concentration', reason: 'A cognitive-function claim, which is a medicinal claim on a food product.' },
      { phrase: 'healthiest drink for kids', reason: 'A superiority and health claim together, neither of which can be substantiated.' },
    ],
    verifyWithProfessional: [
      'The Rs 12 lakh turnover threshold for basic registration — bands are revised and this must be checked against the current notification.',
      'The exact numeric threshold that "no added sugar" depends on, and the wording of the required qualifier.',
      'Whether a water test report is mandatory in Maharashtra for a home-kitchen operation.',
      'The current rules on any drink sold within 50 metres of a school gate.',
    ],
  },

  pricing: {
    unitCostInr: { ingredients: 6.5, bottleAndCap: 4.2, label: 0.9, copacking: 3.4, wastagePercent: 8 },
    margins: { distributorPercent: 10, retailerPercent: 20, rationale: 'A kirana shop will not stock a new drink below 20%, and a distributor covering Pune expects 10% on top.' },
    recommendedMrpInr: 32,
    mrpDefence: 'Real and B Natural sit at Rs 20 for 200 ml but are from concentrate. Paper Boat is Rs 40 and is a treat. Rs 32 is close enough to Paper Boat to read as a real product and far enough below it to be bought twice a week.',
    fixedMonthlyCostsInr: [
      { item: 'Shared kitchen rent', amount: 9000 },
      { item: 'One helper, part time', amount: 8000 },
      { item: 'Delivery and travel', amount: 3500 },
      { item: 'FSSAI, accounting, misc', amount: 1500 },
    ],
    criticalNumber: 'Bottles sold per shop per week. Everything else is fixed by the recipe; only this decides whether the shopkeeper reorders.',
    assumptions: [
      'Assumes a co-packer at 5,000 bottles a batch — below that, per-unit cost rises sharply.',
      'Assumes 8% wastage, which is optimistic for the first three months.',
      'Assumes she is not paying herself a salary yet.',
      'Assumes no cold chain, which the recipe must actually support.',
    ],
  },

  'brand-identity': {
    directions: [
      { name: 'Nanhi Ghoont', promise: 'A small sip, made the way you would have made it.', taglineEn: 'A small sip, made properly.', taglineHinglish: 'Chhoti si botal, poora pyaar.', voice: 'The way an aunt talks to a child — warm, unhurried, never selling. Plain Hindi words in an English sentence, not the other way round.', colours: ['#1F5C3D', '#F2C14E', '#FBF6E9'], logoSvg: logo1 },
      { name: 'Tiffin Bottle', promise: 'The drink that goes in the bag, not on the shelf.', taglineEn: 'Packed with the tiffin.', taglineHinglish: 'Roz ke bag mein, roz ki baat.', voice: 'Practical and slightly funny, the voice of a mother who has already done this morning three hundred times.', colours: ['#2B3A8F', '#FFD166', '#FFFFFF'], logoSvg: logo2 },
    ],
  },

  'pack-design': {
    labelSvg,
    designNotes: 'The name sits above the halfway line so it survives being stacked behind other bottles in a kirana fridge. The date mark is the only illustration, because a mother scanning a shelf needs one thing to recognise, not four. The dashed box is reserved for the FSSAI number and the mandatory items — left visibly empty so nobody forgets to fill it.',
  },

  'retail-prospector': {
    places: [
      { name: 'Dorabjee & Sons', locality: 'Camp', type: 'supermarket' },
      { name: 'Vishal Mega Mart', locality: 'Hadapsar', type: 'supermarket' },
      { name: 'Ratnadeep Provision Stores', locality: 'Kothrud', type: 'kirana' },
      { name: 'Shree Ganesh Kirana', locality: 'Sadashiv Peth', type: 'kirana' },
      { name: 'Apollo Pharmacy', locality: 'Aundh', type: 'chemist' },
      { name: 'Wellness Forever', locality: 'Baner', type: 'chemist' },
      { name: 'Jehangir Hospital paediatric OPD', locality: 'Sassoon Road', type: 'clinic' },
      { name: 'Sahyadri Hospital, Deccan', locality: 'Deccan Gymkhana', type: 'clinic' },
      { name: 'Vaishali', locality: 'FC Road', type: 'near-school' },
    ],
    droppedCount: 3,
    firstThree: [
      { name: 'Ratnadeep Provision Stores', why: 'A Kothrud kirana with school traffic at 7am — the exact moment the drink is for.' },
      { name: 'Dorabjee & Sons', why: 'One supermarket listing gives her something to name when she walks into the next shop.' },
      { name: 'Wellness Forever', why: 'A chemist in Baner reaches the mother already reading labels, and they stock small brands.' },
    ],
    schoolRule: 'FSSAI\'s guidance restricts the sale and advertising of foods high in fat, salt and sugar within 50 metres of a school gate. This drink is unlikely to fall in that category, but the classification should be confirmed before she markets anywhere near a school.',
    whatsappMessage: 'Namaste bhaiya. Main Pune se hoon, bacchon ke liye kam-sugar drink banati hoon. Do bottle sample bina paise ke doongi. Ek baar rakh ke dekhiye — agar nahi bikta, wapas le loongi. Kal subah aa sakti hoon?',
    doorstepScript: 'Bhaiya, do minute. Yeh main banati hoon — Nanhi Ghoont. Khajoor se meetha hai, cheeni nahi daali. Juice se aadhi sugar hai.\n\nAapke yahan subah school ke bacche aate hain. Yeh unke liye hai.\n\nChaar bottle rakh lijiye. Paise tab jab bik jaye. Nahi bike toh main wapas le jaungi, aapka koi nuksaan nahi.',
    searchUsed: true,
  },

  campaign: {
    calendar: [
      { day: 1, format: 'Reel', post: 'Her hands washing dates at the sink, no face, no music', purpose: 'Establish that a person makes this' },
      { day: 2, format: 'Post', post: 'The five ingredients laid on a steel thali', purpose: 'Answer the "what is in it" objection before it is asked' },
      { day: 3, format: 'Story', post: 'Poll: how much sugar do you think is in your child\'s juice?', purpose: 'Make the sugar number feel like their discovery' },
      { day: 4, format: 'Reel', post: 'Aarav drinking it, unprompted, then asking for more', purpose: 'Proof a child will actually drink it' },
      { day: 5, format: 'Post', post: 'The label, photographed flat, sugar line circled', purpose: 'Transparency as the product feature' },
      { day: 6, format: 'Story', post: 'Behind the scenes at the co-packer', purpose: 'Answer "is it hygienic"' },
      { day: 7, format: 'Post', post: 'Week one: which shops now stock it', purpose: 'Make it findable' },
      { day: 8, format: 'Reel', post: 'Twenty-second morning routine, tiffin packed, bottle in', purpose: 'Place the product in the real moment' },
      { day: 9, format: 'Post', post: 'A mother\'s message, screenshot with permission', purpose: 'Social proof from a peer' },
      { day: 10, format: 'Story', post: 'Q&A box: ask me anything about the ingredients', purpose: 'Invite scrutiny rather than avoid it' },
      { day: 11, format: 'Reel', post: 'Nimbu paani at home vs the bottle — honest comparison', purpose: 'Meet the price objection head-on' },
      { day: 12, format: 'Post', post: 'The FSSAI number and what it means', purpose: 'Legitimacy' },
      { day: 13, format: 'Story', post: 'Reminder: this Sunday at the Kothrud market stall', purpose: 'Drive to a sampling event' },
      { day: 14, format: 'Reel', post: 'Two weeks of messages read aloud, good and bad', purpose: 'Close the fortnight with credibility' },
    ],
    captions: [
      { text: 'Subah ke saat baje. Tiffin ready nahi, bacche ready nahi, aur main? Main bhi nahi. Isliye yeh banaya — khajoor se meetha, cheeni bilkul nahi. Aadhi sugar juice se. Sach mein.', hashtags: ['#punemoms', '#lowsugar', '#nanhighoont'] },
      { text: 'Paanch cheezein. Bas. Khajoor, nimbu, paani, elaichi, sendha namak. Agar aap padh nahi sakte, toh main banati nahi.', hashtags: ['#cleanlabel', '#punefood', '#momlife'] },
      { text: 'Immunity booster for growing kids! Roz ek bottle aur dekhiye farq. Har maa ko yeh pata hona chahiye.', hashtags: ['#immunity', '#healthykids', '#punemoms'] },
      { text: 'Aarav ne ek ghoont piya. Phir poori bottle. Phir poocha "aur hai?" Yeh mera pehla review tha aur sabse accha.', hashtags: ['#kidsapproved', '#nanhighoont'] },
      { text: 'Ghar ka nimbu paani free hai. Bilkul sahi baat hai. Yeh un dino ke liye hai jab bees minute nahi hote. Har din ke liye nahi.', hashtags: ['#honestmarketing', '#punemoms'] },
      { text: 'Label ghumake dekhiye. Sugar per 200ml: 7g. Juice tetra pack mein? 22g. Yeh number chhupane wali cheez nahi hai.', hashtags: ['#readthelabel', '#sugar', '#punefood'] },
    ],
    reels: [
      { title: 'Five things', shots: ['Shot 1 (0-4s): Overhead, empty steel thali on the counter.', 'Shot 2 (4-12s): Five ingredients placed one at a time, named out loud in Hindi.', 'Shot 3 (12-17s): Hands blending, sound only, no music.', 'Shot 4 (17-20s): Bottle placed down. Text on screen: paanch cheezein.'] },
      { title: 'Seven in the morning', shots: ['Shot 1 (0-5s): Alarm, dark kitchen, one light on.', 'Shot 2 (5-11s): Tiffin box being filled in a hurry.', 'Shot 3 (11-16s): Bottle goes into the school bag.', 'Shot 4 (16-20s): Door closes. Text: subah bacha nahi, bas bottle.'] },
    ],
    budget: [
      { item: 'Boosting the day-4 reel', amountInr: 2000 },
      { item: 'Boosting the day-11 price reel', amountInr: 1500 },
      { item: 'Sampling at the Kothrud market stall', amountInr: 1000 },
      { item: 'Printing shelf talkers for three shops', amountInr: 500 },
    ],
  },

  'claims-critic': {
    violations: [
      { quote: 'Immunity booster for growing kids!', rule: 'FSS (Advertising and Claims) Regulations — health claims on food marketed to children require substantiation, and the compliance officer banned this exact phrase.', risk: 'A prohibited health claim on a children\'s product. Grounds for a penalty and a takedown order, and the first thing a competitor would report.', rewrite: 'Khajoor se meetha, cheeni nahi. Aadhi sugar juice se.' },
      { quote: 'Roz ek bottle aur dekhiye farq.', rule: 'Implies a measurable health outcome from regular consumption without any evidence.', risk: 'Reads as a therapeutic claim. Combined with the line above, it turns a drink into a supplement in the regulator\'s eyes.', rewrite: 'Roz ke tiffin ke liye — jab bees minute nahi hote.' },
      { quote: 'Har maa ko yeh pata hona chahiye.', rule: 'Advertising to children\'s guardians must not exploit anxiety or imply parental inadequacy.', risk: 'Low legal risk, high reputational risk with exactly the audience she needs. It is also the opposite of the brand voice.', rewrite: 'Agar kaam aaye toh bataiyega.' },
    ],
    score: 62,
    verdict: 'Three lines in one caption would have to come down; the rest of the fortnight is honest and unusually good.',
  },

  'community-reply': {
    replies: [
      { comment: 'Rs 30 for one small bottle? Too costly. Homemade nimbu paani is free.', reply: 'Aap bilkul sahi hain — ghar ka nimbu paani free hai aur behtar bhi. Yeh un subah ke liye hai jab bees minute nahi hote. Roz ke liye nahi.', rationale: 'Concede the point completely rather than defending the price. Arguing with a correct objection loses the reader and everyone watching.', escalate: false, escalationAction: null },
      { comment: 'Sugar toh sugar hai, whether it comes from dates or not. Don\'t fool mothers.', reply: 'Aap theek keh rahe hain — khajoor ki sugar bhi sugar hai. Humne kabhi nahi kaha ki sugar nahi hai. 200ml mein 7g hai, label par likha hai. Juice tetra pack mein aksar 20g se zyada hota hai. Aap dono padhkar khud faisla kijiye.', rationale: 'Agree with the science, then move to the only defensible ground — the printed number. Any claim about dates being healthier here would be struck by the claims critic.', escalate: false, escalationAction: null },
      { comment: 'My daughter drank this yesterday and had a stomach ache all night. Very disappointed.', reply: 'Yeh sunkar bahut bura laga. Main aapse seedhe baat karna chahti hoon — please mujhe DM kijiye ya iss number par call kijiye. Mujhe batch number chahiye hoga jo bottle par likha hai. Main aaj hi dekhti hoon.', rationale: 'Move it off the public thread immediately, without admitting or denying cause, and ask for the one thing that makes it traceable. This is a possible adverse event, not a comment.', escalate: true, escalationAction: 'Reply publicly once, then move to DM. Take the batch number and date. Stop sale of that batch until checked. Write the complaint, the date and what was done in a register — FSSAI expects a record. If the child needed a doctor, report it to the local food safety officer.' },
    ],
    mustNotHandlePublicly: 2,
  },

  assembler: { onePagerHtml: '' },
};

function onePager(): string {
  return `<!doctype html><html><head><meta charset="utf-8"><title>Nanhi Ghoont — one page plan</title>
<style>
@page{size:A4;margin:12mm}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:Georgia,serif;color:#1a2b22;font-size:10.5pt;line-height:1.4}
.head{display:flex;gap:14px;align-items:center;border-bottom:3px solid #1F5C3D;padding-bottom:10px}
.head svg{width:64px;height:64px}
h1{font-size:26pt;color:#1F5C3D;line-height:1}
.promise{font-size:12pt;color:#4A6B58;margin-top:3px}
h2{font-size:9pt;letter-spacing:.1em;text-transform:uppercase;color:#8A6D0F;margin:12px 0 5px;border-bottom:1px solid #ddd;padding-bottom:2px}
.grid{display:flex;gap:16px}.col{flex:1}
table{width:100%;border-collapse:collapse;font-size:10pt}
td{padding:2.5px 0;border-bottom:1px solid #eee}
td.r{text-align:right;font-weight:bold}
.big{font-size:17pt;color:#1F5C3D;font-weight:bold}
ul.tick{list-style:none}
ul.tick li{padding:2px 0 2px 16px;position:relative}
ul.tick li:before{content:"";position:absolute;left:0;top:5px;width:8px;height:8px;border:1px solid #1F5C3D}
ol.doors{padding-left:18px}ol.doors li{padding:2px 0}
.days{column-count:2;font-size:8.5pt}
.foot{margin-top:10px;padding-top:6px;border-top:1px solid #ddd;font-size:8pt;color:#777}
</style></head><body>
<div class="head">${logo1}<div><h1>Nanhi Ghoont</h1><div class="promise">A small sip, made the way you would have made it.</div></div></div>

<div class="grid">
<div class="col">
<h2>The product</h2>
<p>Khajoor Cooler, 200 ml. Date paste, water, lemon, cardamom, rock salt, ginger extract. About 7 g sugar per 200 ml, all from dates. No preservatives.</p>

<h2>The numbers</h2>
<table>
<tr><td>What one bottle costs us</td><td class="r">{{UNIT_COST}}</td></tr>
<tr><td>What the distributor pays us</td><td class="r">{{PRICE_TO_DISTRIBUTOR}}</td></tr>
<tr><td>What the shop pays</td><td class="r">{{PRICE_TO_RETAILER}}</td></tr>
<tr><td>MRP</td><td class="r">{{MRP}}</td></tr>
<tr><td>We keep, per bottle</td><td class="r">{{GROSS_MARGIN}}</td></tr>
</table>
<p style="margin-top:8px">Break-even: <span class="big">{{BREAK_EVEN_UNITS}}</span></p>
<p>Rs 4 lakh back in {{MONTHS_TO_RECOVER}}.</p>

<h2>First three doors</h2>
<ol class="doors"><li>Ratnadeep Provision Stores, Kothrud</li><li>Dorabjee &amp; Sons, Camp</li><li>Wellness Forever, Baner</li></ol>
</div>

<div class="col">
<h2>Before we sell one bottle</h2>
<ul class="tick">
<li>FSSAI Basic Registration</li><li>Name of the food</li><li>Ingredients, descending by weight</li>
<li>Nutrition per 100 ml and per serve</li><li>Added-sugar declaration</li><li>Green vegetarian mark</li>
<li>Net quantity — 200 ml</li><li>Manufacturer name and address</li><li>FSSAI licence number</li>
<li>Batch number</li><li>Manufacture and best-before dates</li><li>Allergen declaration</li>
</ul>
<p style="font-size:8.5pt;color:#8A3A20;margin-top:6px">Confirm the turnover threshold and the "no added sugar" limit with a food-law professional before relying on them.</p>

<h2>The first fortnight</h2>
<div class="days">
<div>1 · Reel — hands washing dates</div><div>2 · Post — five ingredients</div>
<div>3 · Story — sugar poll</div><div>4 · Reel — child drinks it</div>
<div>5 · Post — the label, sugar circled</div><div>6 · Story — the kitchen</div>
<div>7 · Post — where to buy it</div><div>8 · Reel — morning routine</div>
<div>9 · Post — a mother's message</div><div>10 · Story — ask me anything</div>
<div>11 · Reel — nimbu paani vs bottle</div><div>12 · Post — the FSSAI number</div>
<div>13 · Story — Sunday stall</div><div>14 · Reel — two weeks of messages</div>
</div>
<p style="margin-top:6px;font-size:9pt">Rs 5,000: boosting 2,000 + 1,500, sampling 1,000, shelf talkers 500.</p>
</div>
</div>
<div class="foot">Aarambh Studio · Pune · figures marked as computed were calculated in code, not written by a model.</div>
</body></html>`;
}

async function main() {
  const econ = computeEconomics({
    unitCost: (outputs.pricing as any).unitCostInr,
    distributorPercent: (outputs.pricing as any).margins.distributorPercent,
    retailerPercent: (outputs.pricing as any).margins.retailerPercent,
    mrpInr: (outputs.pricing as any).recommendedMrpInr,
    fixedMonthlyCostsInr: (outputs.pricing as any).fixedMonthlyCostsInr,
  });

  const checks = runCodeChecks(
    (outputs.campaign as any).captions,
    (outputs.campaign as any).reels,
    (outputs.compliance as any).bannedPhrases,
  );

  (outputs.assembler as any).onePagerHtml = onePager();

  const computedFor: Record<string, unknown> = {
    pricing: econ,
    'claims-critic': checks,
    'retail-prospector': {
      whatsappWords: wordCount((outputs['retail-prospector'] as any).whatsappMessage),
      whatsappWithinLimit: wordCount((outputs['retail-prospector'] as any).whatsappMessage) <= 60,
      placesVerified: (outputs['retail-prospector'] as any).places.length,
      placesDropped: (outputs['retail-prospector'] as any).droppedCount,
    },
    'pack-design': { svgValid: true, svgErrors: [], removed: [] },
    'community-reply': {
      approvedByHuman: true,
      approvedAt: new Date('2026-08-01T09:40:00Z').toISOString(),
      editedBy: 'a mother in the room',
      escalationIndex: 2,
    },
    assembler: { computedFiguresSubstituted: 7, removedFromHtml: [] },
  };

  // Plausible per-agent durations, so replay paces like the real thing.
  const durations: Record<string, number> = {
    'market-analyst': 18000, 'parent-insight': 14000, 'product-concepts': 12000,
    compliance: 16000, pricing: 13000, 'brand-identity': 26000, 'pack-design': 22000,
    'retail-prospector': 20000, campaign: 24000, 'claims-critic': 12000,
    'community-reply': 13000, assembler: 25000,
  };

  const t0 = new Date('2026-08-01T09:00:00Z').getTime();
  let clock = t0;

  const steps: StepRecord[] = PIPELINE.map(({ step, agent }) => {
    const out = outputs[agent.id];
    const started = new Date(clock).toISOString();
    const ms = durations[agent.id] ?? 15000;
    clock += ms + 4000;
    return {
      step, agentId: agent.id, title: agent.title, oneLiner: agent.oneLiner,
      status: 'done',
      temperature: agent.temperature,
      model: agent.tier === 'strong' ? 'anthropic/claude-sonnet-4.5' : 'google/gemini-2.5-flash',
      searchUsed: agent.search === 'required',
      startedAt: started,
      finishedAt: new Date(clock - 4000).toISOString(),
      input: null,
      output: out,
      computed: computedFor[agent.id] ?? null,
      // Replay streams this text. Using the JSON of the output means the
      // streaming panel shows the same words the renderer will then show.
      streamText: JSON.stringify(out, null, 2),
      retries: 0, error: null, durationMs: ms,
    };
  });

  const run: RunRecord = {
    id: 'rehearsal',
    status: 'done',
    city: CITY,
    createdAt: new Date(t0).toISOString(),
    finishedAt: new Date(clock).toISOString(),
    replayOf: null,
    decisions: [
      { key: 'product', label: 'Product chosen by the room', value: 'Concept 2 — "Khajoor Cooler", sweetened with date paste', decidedBy: 'human', at: new Date(t0 + 600000).toISOString() },
      { key: 'brand', label: 'Brand direction chosen by the room', value: 'Direction 1 — "Nanhi Ghoont"', decidedBy: 'human', at: new Date(t0 + 1500000).toISOString() },
      { key: 'reply', label: 'Customer reply edited and approved by the room', value: (outputs['community-reply'] as any).replies[2].reply, decidedBy: 'human', at: new Date(t0 + 2400000).toISOString() },
    ],
    steps,
    pendingGate: null,
    pendingAdvance: null,
    gatesPassed: ['gate1-product', 'gate2-brand', 'gate3-reply'],
    artefacts: {
      logoSvg: logo1,
      labelSvg,
      onePagerHtml: (outputs.assembler as any).onePagerHtml,
    },
    tally: {
      gatesDecidedByHumans: 3,
      gatesDecidedByDefault: 0,
      claimsBlocked: 3 + checks.hits.filter((h) => h.severity === 'high').length,
      revisionRounds: 0,
    },
    error: null,
  };

  const dir = path.join(process.cwd(), 'data', 'runs');
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, 'rehearsal.json'), JSON.stringify(run, null, 2));

  console.log('Rehearsal run written to data/runs/rehearsal.json');
  console.log(`  ${steps.length} agents · break-even ${econ.breakEvenUnitsPerMonth} bottles/month`);
  console.log(`  code checks found ${checks.hits.length} hits across ${checks.captionsChecked} captions`);
  console.log('\nStart screen -> "Replay a saved run" -> rehearsal.');
  console.log('This is NOT the golden run. Use npm run save-golden on a real run for the day.');
}

main();
