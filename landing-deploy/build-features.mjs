// Builds the three feature pages (Coach Chat, Partner Practice, Together) in the current landing design.
// Imported by build-pages.mjs. Can also be run alone:  node landing-deploy/build-features.mjs
// All copy lives in FEATURES below; the markup is shared so the three pages always match.
import fs from "node:fs";
import path from "node:path";
import { page, LANDING, esc } from "./shell.mjs";

const write = (rel, html) => { const f = path.join(LANDING, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, html); };
const REGISTER = "https://app.relationshipaiadvice.com/register.html";

// ---------------------------------------------------------------- icons (24px, stroke)
const I = {
  ask: '<path d="M9.1 9a3 3 0 1 1 4.4 2.7c-.9.5-1.5 1.1-1.5 2.1M12 17.5v.01"/><circle cx="12" cy="12" r="9.5"/>',
  loop: '<path d="M20 11a8 8 0 0 0-14.3-4.5L4 8.5M4 4v4.5h4.5M4 13a8 8 0 0 0 14.3 4.5l1.7-2M20 20v-4.5h-4.5"/>',
  heart: '<path d="M12 20s-7.2-4.4-9.2-9.1C1.4 7.5 3.2 4.5 6.3 4.5c2 0 3.5 1.1 4.4 2.6.5.7 1.4.7 1.9 0 .9-1.5 2.4-2.6 4.4-2.6 3.1 0 4.9 3 3.5 6.4C19.200 15.600 12 20 12 20z"/>',
  scale: '<path d="M12 4v16M6 20h12M5 7h14M5 7l-3 7a3 3 0 0 0 6 0L5 7zM19 7l-3 7a3 3 0 0 0 6 0l-3-7z"/>',
  book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.500 3H20v15H6.500A2.500 2.500 0 0 0 4 20.500v-15zM4 20.500A2.500 2.500 0 0 0 6.500 23H20"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21"/>',
  file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5zM14 3v5h5M9 13h6M9 17h6"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.200"/>',
  sliders: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  trend: '<path d="M3 17l6-6 4 4 8-8M15 7h6v6"/>',
  users: '<circle cx="9" cy="8" r="3.500"/><path d="M2.500 20a6.500 6.500 0 0 1 13 0M16 4.500a3.500 3.500 0 0 1 0 7M18 14.200A6.500 6.500 0 0 1 21.500 20"/>',
  shield: '<path d="M12 3l8 3v6c0 4.500-3.300 7.800-8 9-4.700-1.200-8-4.500-8-9V6l8-3z"/><path d="M9 12l2 2 4-4"/>',
  pause: '<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16v4zM13.500 6.500l4 4"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2.500"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  chat: '<path d="M4 5h16v11H9l-5 4V5z"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.500 2.700 3.500 5.700 3.500 9S14.500 18.300 12 21c-2.500-2.700-3.500-5.700-3.500-9S9.500 5.700 12 3z"/>',
  gauge: '<path d="M4 17a8 8 0 1 1 16 0M12 17l4-5"/>',
  flame: '<path d="M12 21c4 0 6.500-2.700 6.500-6 0-3-2-4.500-3-7-1.500 1-2.500 2.500-3 4-1-1-1.500-2.500-1-4.500C9 8.500 5.500 11.500 5.500 15c0 3.300 2.500 6 6.500 6z"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1"/>',
  check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  tone: '<path d="M4 12c2-6 4-6 6 0s4 6 6 0 3-4 4-2"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
};
const ic = (n, cls = "") => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n]}</svg>`;
const arrow = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I.arrow}</svg>`;
const tick = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I.check}</svg>`;

// ---------------------------------------------------------------- mock UI pieces
const chat = (rows) => `<div class="fx-chat">${rows.map(([k, t, who, extra]) => `<div class="b ${k}">${who ? `<small>${who}</small>` : ""}${t}${extra || ""}</div>`).join("")}</div>`;
const chip = (t) => `<span class="fx-tag">${t}</span>`;
const panel = (label, inner, pill = "") => `<div class="fx-mock"><div class="fx-mock-h"><span>${label}</span>${pill}</div>${inner}</div>`;
const kv = (k, v) => `<div class="kv"><i>${k}</i><b>${v}</b></div>`;

// ---------------------------------------------------------------- the three pages
const FEATURES = [
  // ============================================================ COACH CHAT
  {
    slug: "coach-chat", tint: "pink", short: "Coach Chat", tagline: "When it hurts",
    title: "Coach Chat: a relationship coach that remembers your story | RelationshipAI",
    desc: "Talk it through at 2am. Coach Chat remembers your partner and your past chats, asks before it advises and ends with one small thing to do next.",
    h1: "A couples coach that <em>gets the whole picture.</em>",
    sub: "Talk it through at any hour with a coach that asks the right questions, remembers your story, tells you the honest part, and ends with a plan you can follow.",
    note: "Free: 8 messages a day, no card needed",
    hero: chat([
      ["me", "I keep doing the dishes alone and I am getting resentful. Every time I bring it up we end up fighting."],
      ["ai", "That sounds exhausting. How does it usually start when you bring it up?", "Coach"],
      ["me", "With &ldquo;you never help&rdquo;. Then Alex gets defensive."],
      ["ai", "That opening lands like blame. It goes better when you start with how you feel.", "Coach"],
    ]),
    stepsTitle: "How Coach Chat helps you <em>see clearly</em>",
    stepsSub: "It asks, remembers, names what keeps repeating, and ends with one small thing to do next.",
    steps: [
      ["book", "Remembers your story", "Your partner and your past chats stay in context, so the advice fits your situation."],
      ["loop", "Spots patterns", "Notices what keeps repeating, using well-known couples methods like Gottman and attachment theory."],
      ["target", "Ends with a next step", "Not only comfort. One thing to say or do tomorrow."],
    ],
    show: [
      { tint: "yellow", label: "Asks first", title: "Asks before it <em>advises</em>",
        text: "One to three specific questions first, so the advice fits your situation and not a generic couple.",
        points: ["Honest, not a yes-machine: it considers what your partner would say, and kindly names your share", "Names the pattern, like pursue and withdraw, and reuses the name so you can spot it next time"],
        mock: chat([
          ["me", "He went quiet again after I asked about the trip."],
          ["ai", "That sounds frustrating. Two quick questions first.<br>1. What usually happens in the minutes after?<br>2. What do you do next?", "Coach"],
        ]) + `<div class="fx-pill-row">${chip("Question 1 of 2")}${chip("So the advice fits you")}</div>` },
      { tint: "pink", label: "Memory", title: "Remembers you <em>and your partner</em>",
        text: "Keeps context across chats and builds a picture of your partner, so you never start from zero. You choose what it keeps.",
        points: ["Spots cycles across several chats, not just the last one", "Blends real couples methods to fit you"],
        mock: panel("What I remember", `<div class="fx-tags">${chip("Works late on Tuesdays")}${chip("Withdraws when stressed")}${chip("Likes a clear plan")}${chip("Last fight: the trip")}</div>
          <div class="fx-note"><span>${ic("loop")}</span><div><b>Pattern spotted</b><p>The chase and retreat cycle, seen in 4 of your chats.</p></div></div>`) },
      { tint: "peach", label: "Whole chat", title: "Reads the <em>whole conversation</em>",
        text: "Upload an exported WhatsApp, Telegram or Instagram chat, or add screenshots, and ask what they meant. It reads the whole thing, not one message.",
        points: ["Add photos or screenshots of the real conversation, or dictate it", "Replies in the language you write in"],
        mock: chat([
          ["me", "What did she mean by &ldquo;fine&rdquo;?"],
          ["ai", "Across the whole chat, &ldquo;fine&rdquo; shows up right after plans change. It reads as hurt, not as agreement.", "Coach"],
        ]) + `<div class="fx-file">${ic("file")}<div><b>chat with Alex.txt</b><small>Uploaded from WhatsApp</small></div></div>` },
    ],
    gridTitle: "Everything Coach Chat <em>does</em>",
    grid: [
      ["scale", "Honest, not harsh", "It does not just agree with you. It considers what your partner would say and kindly names your share."],
      ["book", "Draws on real couples methods", "Gottman, Emotionally Focused Therapy, CBT, nonviolent communication, Imago and more, blended to fit you."],
      ["tone", "Tone insight", "Paste a message before you send it. See if it sounds warm, neutral or cold, and get a softer way to say the same thing."],
      ["edit", "Apology review", "Write your sorry and get honest feedback. Does it name what you did, how it landed and what will change?"],
      ["chat", "Rehearse the hard talk", "Practice what you want to say. The AI plays your partner, then tells you what worked.", "/partner-practice/"],
      ["file", "A summary for your therapist", "Turn a chat into a one-page summary to print or bring to your own therapist."],
      ["mic", "Hears your voice", "Dictate instead of typing, or add a screenshot of the real conversation."],
      ["globe", "Speaks your language", "It replies in the language you write in."],
    ],
    chipsTitle: "Draws on", chips: ["Gottman Method", "Emotionally Focused Therapy", "CBT for couples", "Nonviolent Communication", "Imago dialogue", "Solution-focused work", "Narrative work", "Acceptance and commitment", "Attachment theory"],
    good: ["After a fight", "When you cannot sleep", "When they went quiet", "Overthinking a message", "A long chat you cannot read clearly", "Making sense of a pattern"],
    free: ["8 messages a day, with memory of your chats", "Upload a chat, tone insight and apology review count toward the 8", "3 photos or files, 1 therapist summary"],
    pro: ["1,000 AI messages a month across Coach and Together, no daily limit", "40 chat uploads a day, and much longer chats", "Advanced AI for up to 200 messages a month, you choose per chat", "Unlimited photos, files and therapist summaries"],
    closing: "Someone to think it through with, <em>any hour.</em>",
    next: ["partner-practice", "together"],
  },
  // ============================================================ PARTNER PRACTICE
  {
    slug: "partner-practice", tint: "yellow", short: "Partner Practice", tagline: "Before the talk",
    title: "Partner Practice: rehearse a hard conversation with AI | RelationshipAI",
    desc: "Say it out loud before it is real. An AI plays your partner, in character, so you can rehearse the hard talk and get a debrief and a readiness score.",
    h1: "Say it out loud <em>before it&rsquo;s real.</em>",
    sub: "An AI plays your partner, in character, so you can rehearse the hard conversation, get a debrief and a readiness score, and walk in knowing how it can go.",
    note: "Free: 1 practice talk a month, no card needed",
    hero: chat([
      ["me", "I felt hurt when you cancelled again."],
      ["pt", "Here we go. I have been swamped, okay?", "Alex (AI)"],
      ["me", "I am not blaming you. I just miss us."],
      ["pt", "...I know. I am sorry. Thursday?", "Alex (AI)"],
    ]),
    stepsTitle: "How Partner Practice <em>helps you walk in ready</em>",
    stepsSub: "Hard conversations rarely get a second try. Here you get the first one for free, so the real one goes better.",
    steps: [
      ["chat", "Try it as many ways as you like", "Say it one way, then another. The AI answers the way a real person might, so you feel how each version lands."],
      ["check", "A short debrief afterwards", "A few lines on what worked, what made things tense, and one thing to try next."],
      ["heart", "Softer starts, same message", "Lead with how you feel and what you need, not with what they did wrong."],
    ],
    show: [
      { tint: "pink", label: "In character", title: "Plays your partner, <em>in character</em>",
        text: "Create a profile with their name, personality and the context. The AI answers as they would, so the pushback feels real.",
        points: ["Add a few traits, like gets defensive when criticised or needs time", "Save more than one profile with Pro: partner, ex, parent or boss"],
        mock: panel("Rehearsal with Alex", `<div class="fx-tags">${chip("Gets defensive when criticised")}${chip("Needs time")}${chip("Avoids conflict")}</div>` + chat([["me", "I felt hurt when you cancelled again."], ["pt", "Here we go. I have been swamped, okay?", "Alex (AI)"]]), '<span class="fx-live">Live</span>') },
      { tint: "peach", label: "Learns who they are", title: "Learns who they are <em>from your chats</em>",
        text: "It builds a picture of your partner from your past Coach Chat conversations: traits, communication patterns, how they tend to react.",
        points: ["Paste messages they have actually sent, and it picks up how they phrase things", "Rehearses in that voice, so the pushback sounds like them"],
        mock: panel("Alex, as learned", kv("Under stress", "Goes quiet, withdraws") + kv("Needs", "A calm, soft start") + kv("Reacts badly to", "Being rushed or listed at") + `<div class="fx-quote"><small>Alex&rsquo;s real words</small>ok. whatever works for u.<br>fine. dont wait up</div>`, '<span class="fx-live soft">From 6 of your chats</span>') },
      { tint: "yellow", label: "Debrief", title: "A debrief and a <em>readiness score</em>",
        text: "What went well, what to watch for, and one concrete tip for the real conversation. Then one honest number for how ready you seem, from 1 to 10.",
        points: ["Know when to keep practising and when you are set", "Pro adds progress across rehearsals with the same person"],
        mock: panel("Your debrief", `<div class="fx-score"><b>8</b><span>/10<br><small>Readiness</small></span></div>` + kv("Went well", "You started with a feeling, not blame.") + kv("Watch for", "You slipped into &ldquo;always&rdquo; once.") + kv("Try next", "Add what you can offer too.")) },
    ],
    gridTitle: "Go further <em>with Pro</em>",
    gridSub: "Free gives you a full rehearsal with a debrief. Pro unlocks the rest.",
    grid: [
      ["edit", "A talk plan before you start", "An opening line, what to avoid and how to respond if it heats up, linked to your rehearsal.", null, true],
      ["flame", "Hard mode", "Turn up the pushback: defensive, cold or angry reactions, so the real talk feels easier.", null, true],
      ["trend", "See your progress", "How your readiness changes across rehearsals with the same person.", null, true],
      ["users", "Practise with anyone", "Partner, ex, parent or boss. Save more than one profile. Any language.", null, true],
    ],
    good: ["Raising something you have avoided", "Asking for more time together", "Saying sorry properly", "Setting a boundary", "Talking to a parent, ex or boss (Pro)"],
    free: ["1 practice talk a month, two tries of 8 messages", "An AI plays your partner, in character", "A debrief and a readiness score"],
    pro: ["Unlimited practice talks on our strongest AI, with feedback", "Talk plan, hard mode and progress tracking", "Rehearse with a partner, ex, parent or boss"],
    closing: "Have the talk twice. <em>Once here, once for real.</em>",
    next: ["coach-chat", "together"],
  },
  // ============================================================ TOGETHER
  {
    slug: "together", tint: "peach", short: "Together", tagline: "Live with your partner",
    title: "Together: a guided live talk with your partner | RelationshipAI",
    desc: "A live talk with your partner and a calm AI mediator. One of you speaks at a time, the mediator says back what it heard, and you end with one small step.",
    h1: "Talk it through, <em>together.</em>",
    sub: "A live talk with your partner and a calm AI mediator. One of you speaks at a time, the mediator says back what it heard, and you end with one small step. It is not therapy, and nobody has to win.",
    note: "Free: 1 live talk a month, no card needed",
    hero: chat([
      ["me", "I feel alone with the housework. I am worn out."],
      ["ai", "I hear: you feel alone with it, and tired. Alex, what comes up for you?", "Mediator (AI)"],
      ["pt", "I did not know. I work late and thought we were fine.", "Alex"],
      ["ai", "I hear: long days for Alex, and a lot on you. You both want it fair.", "Mediator (AI)"],
    ]),
    stepsTitle: "How a <em>talk works</em>",
    stepsSub: "Three simple parts, with a calm mediator keeping the pace.",
    steps: [
      ["link", "Invite your partner", "Write what you want to talk about in one sentence, then send your partner a link. They join from their own device."],
      ["users", "Take turns", "One of you speaks while the other listens. Then you say it back, in your own words, before you reply."],
      ["target", "Leave with one small step", "You agree on one small, fair step. You decide when the talk is over, and you get a short summary."],
    ],
    show: [
      { tint: "yellow", label: "Invite", title: "Start with <em>one link</em>",
        text: "Say what you want to talk about, as neutrally as you can. Your partner reads it before they join, so nobody walks in blind.",
        points: ["Send the link by WhatsApp, message or email, or copy it", "Only one person can join, and the link stops working once they are in", "Your partner needs a free account to join"],
        mock: panel("Invitation", `<div class="fx-topic"><small>The topic</small>Who does what at home</div><div class="fx-share"><span>WhatsApp</span><span>Message</span><span>Email</span><span>Copy link</span></div><div class="fx-wait"><i></i>Waiting for your partner&hellip;</div>`) },
      { tint: "pink", label: "Seven steps", title: "One person speaks, <em>the other says it back</em>",
        text: "The talk follows a fixed order, and the app decides whose turn it is, so nobody talks over the other. The mediator reflects after every step and never takes a side.",
        points: ["After the seven steps the talk stays open until one of you ends it", "If a message suggests fear, threats or control, the mediator pauses and points you to help"],
        mock: panel("Whose turn", `<ol class="fx-steps7"><li><b>You</b> share</li><li><b>Alex</b> says it back</li><li><b>Alex</b> shares</li><li><b>You</b> say it back</li><li><b>You</b> ask for one thing</li><li><b>Alex</b> answers</li><li><b>You</b> respond</li></ol>`) },
      { tint: "peach", label: "Summary", title: "Leave with a summary <em>and one small step</em>",
        text: "When you both feel finished, end the talk and get a short summary you can copy or share. A few days later it checks in on how it went.",
        points: ["What you both heard, what you agreed, and one small step", "A check-in after a few days: worked, partly or not yet"],
        mock: panel("Our talk, in short", kv("What we heard", "Long days for Alex, and a lot on you.") + kv("What we agreed", "Alex takes the weekday dishes.") + kv("One small step", "Check in on Sunday.")) },
    ],
    gridTitle: "Built for <em>hard moments</em>",
    gridSub: "A few details that keep the talk calm and fair for both of you.",
    grid: [
      ["scale", "A mediator that never takes a side", "It says back what it heard in your own words. It never diagnoses and never declares anyone right or wrong."],
      ["edit", "Make it softer", "Before you send a message in the talk, ask for a calmer version that keeps your meaning and drops the blame."],
      ["lock", "A private note", "Write down what you want to say and need. Only you see it. The mediator uses it to understand you but never repeats it to your partner."],
      ["pause", "Pause, resume or end", "Take a break whenever you need one, and come back when you are both ready."],
      ["shield", "Safety first", "If something suggests fear, threats or control, the mediator stops and points you to the app&rsquo;s help card."],
      ["globe", "Speaks your language", "The mediator writes in the language the two of you write in."],
    ],
    good: ["Feeling unheard", "Who does what at home", "A plan you keep postponing", "Something that keeps coming back", "A fight that ended without an answer"],
    free: ["1 live talk a month with your partner", "A calm AI mediator and a summary", "A private note and the softer-wording tool"],
    pro: ["Unlimited live talks", "Answered by our stronger AI model for both of you", "Part of 1,000 AI messages a month across Coach and Together"],
    closing: "Not a verdict. <em>One small step you both chose.</em>",
    next: ["coach-chat", "partner-practice"],
  },
];

const BY_SLUG = Object.fromEntries(FEATURES.map((f) => [f.slug, f]));
const BLURB = {
  "coach-chat": "Talk it through, any hour. It asks first, remembers your story and ends with a next step.",
  "partner-practice": "Rehearse the hard talk with an AI that plays your partner, then get a debrief.",
  together: "A guided live talk with your partner and a calm AI mediator.",
};
const TINT = { yellow: "#f9d98a", pink: "#f58fab", peach: "#f8c7a3" };

function render(f) {
  const head = (kick, h, sub) => `<div class="fx-head"><span class="fx-kick">${kick}</span><h2>${h}</h2>${sub ? `<p>${sub}</p>` : ""}</div>`;
  const hero = `<section class="fx-hero">
    <div class="fx-hero-t">
      <span class="fx-kick"><i></i>${f.short}<b>${f.tagline}</b></span>
      <h1>${f.h1}</h1>
      <p class="fx-sub">${f.sub}</p>
      <div class="fx-cta"><a class="fx-btn" href="${REGISTER}" data-umami-event="feature-${f.slug}-try">Try it free ${arrow}</a><a class="fx-link" href="/pricing/">See pricing</a></div>
      <p class="fx-small">${f.note}</p>
    </div>
    <div class="fx-stage t-${f.tint}"><div class="fx-stage-in">${f.hero}</div></div>
  </section>`;
  const steps = `<section class="fx-sec">${head("How it works", f.stepsTitle, f.stepsSub)}
    <div class="fx-3">${f.steps.map(([i, t, d], n) => `<article class="fx-step s${n}"><span class="fx-ico">${ic(i)}</span><h3>${t}</h3><p>${d}</p></article>`).join("")}</div></section>`;
  const show = f.show.map((s, n) => `<section class="fx-show${n % 2 ? " rev" : ""}">
    <div class="fx-show-t"><span class="fx-lab">${s.label}</span><h2>${s.title}</h2><p>${s.text}</p>
      <ul>${s.points.map((p) => `<li><span>${tick}</span>${p}</li>`).join("")}</ul></div>
    <div class="fx-card t-${s.tint}"><div class="fx-card-in">${s.mock}</div></div></section>`).join("\n");
  const grid = `<section class="fx-sec">${head("Features", f.gridTitle, f.gridSub)}
    <div class="fx-grid n${f.grid.length}">${f.grid.map(([i, t, d, href, pro]) => { const inner = `<span class="fx-ico sm">${ic(i)}</span><h3>${t}${pro ? '<span class="fx-pro">Pro</span>' : ""}</h3><p>${d}</p>${href ? `<span class="fx-more">Learn more ${arrow}</span>` : ""}`; return href ? `<a class="fx-gc" href="${href}">${inner}</a>` : `<article class="fx-gc">${inner}</article>`; }).join("")}</div>
    ${f.chips ? `<p class="fx-chips-t">${f.chipsTitle}</p><div class="fx-chips">${f.chips.map((c) => `<span>${c}</span>`).join("")}</div>` : ""}</section>`;
  const good = `<section class="fx-sec fx-goodsec">${head("Good for", "Reach for it <em>when&hellip;</em>")}
    <div class="fx-good">${f.good.map((g) => `<span>${g}</span>`).join("")}</div></section>`;
  const plans = `<section class="fx-sec">${head("What you get", "Free to start, <em>Pro when it helps</em>")}
    <div class="fx-plans"><article class="fx-plan free"><span>Free</span><h3>&euro;0</h3><ul>${f.free.map((x) => `<li><span>${tick}</span>${x}</li>`).join("")}</ul></article>
    <article class="fx-plan pro"><span>Pro &middot; 7 days free</span><h3>From &euro;5.83 <small>/ month</small></h3><ul>${f.pro.map((x) => `<li><span>${tick}</span>${x}</li>`).join("")}</ul></article></div>
    <p class="fx-small c"><a href="/pricing/">Compare every feature</a></p></section>`;
  const end = `<section class="fx-end"><h2>${f.closing}</h2><p>Create a free account and try it in about a minute. No card needed.</p><a class="fx-btn pink" href="${REGISTER}" data-umami-event="feature-${f.slug}-end">Try it free ${arrow}</a></section>`;
  const more = `<section class="fx-sec">${head("Keep going", "More from <em>RelationshipAI</em>")}<div class="fx-next">${f.next.map((s) => { const n = BY_SLUG[s]; return `<a class="fx-nc t-${n.tint}" href="/${s}/"><span>${n.short}</span><p>${BLURB[s]}</p><b>Explore ${arrow}</b></a>`; }).join("")}</div></section>`;
  const disc = `<p class="fx-disc">Not a replacement for therapy. If you are in a crisis, please contact a professional or a helpline in your country.</p>`;
  return `<div class="fx">${hero}\n${steps}\n${show}\n${grid}\n${good}\n${plans}\n${end}\n${more}\n${disc}</div>`;
}

for (const f of FEATURES) {
  write(`${f.slug}/index.html`, page({
    title: f.title, description: f.desc, path: `/${f.slug}/`, cls: "fxp",
    head: `  <link rel="stylesheet" href="/css/feature.css?v=1" />`,
    body: render(f),
  }));
}
console.log(`features: ${FEATURES.length} pages written`);
