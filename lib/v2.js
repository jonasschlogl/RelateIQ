// Read it: POST /api/read-it reads a screenshot (or pasted text) of a conversation.
//
// Privacy: screenshots sent to /api/read-it are used for one model call and are
// never written to disk or the database. Only a tiny usage marker is stored
// (the pattern name and tension level, never the messages) so the daily limits can count.

const MAX_READ_IMAGES = 8;
const MAX_READ_TOTAL_BYTES = 15 * 1024 * 1024;
// A whole chat fits: roughly 30k characters on Free, 150k on a paid plan. Longer chats keep the very
// beginning and the most recent part (where the question usually is).
export const MAX_READ_TEXT_FREE = 30000;
export const MAX_READ_TEXT_PAID = 150000;

const READ_IT_PROMPT = `READ_IT. You read a real conversation between the person using a private AI relationship-coaching app ("you") and someone close to them ("them", usually a partner), given as screenshots or pasted text, and tell the user what is really going on.

Respond with ONLY a JSON object in exactly this shape:
{
 "headline": "<one sentence, the real picture, e.g. 'Alex sounds hurt, not angry.' Use the other person's first name only if it is visible in the conversation. No blame.>",
 "tension": "<low | rising | high>",
 "messages": [ {"who": "<you | them>", "text": "<the exact message, trimmed to 160 characters>", "tag": "<2 to 3 word label for the 1 to 3 key moments where it turned, e.g. 'Pulling away', 'Shutting down', 'Seeking reassurance', else empty string>"} ],
 "pattern": "<name of the loop between the two, 2 to 4 words, e.g. 'Chase and retreat'>",
 "patternWhy": "<1 to 2 plain sentences on how the loop works. Neither person is the problem.>",
 "theyNeed": "<what the other person likely needs, 2 to 4 words, e.g. 'To feel trusted'>",
 "theyNeedWhy": "<a short phrase, 2 to 6 words>",
 "yourPart": "<what the user could do differently, 2 to 4 words, e.g. 'A softer start'>",
 "yourPartWhy": "<a short phrase, 3 to 8 words>",
 "replies": [ {"label": "Soft", "text": "<a message the user can send, warm, names their own feeling first>"}, {"label": "Honest", "text": "<a clear, direct but kind message>"}, {"label": "Short", "text": "<one or two short sentences>"} ],
 "why": "<1 to 2 sentences on why the first reply works>",
 "arc": "<only when the conversation spans many days or many messages: 1 to 2 plain sentences on how it changed over time, e.g. who pulled away when, what repeats. Otherwise an empty string.>",
 "safety": <true only if the conversation shows threats, violence, stalking, coercion, abuse or self-harm; otherwise false>
}

Long chats: the conversation may be pasted or exported text covering days, weeks or months. Lines look like "21:14 You: ..." under day headings; "You" is the user. Look at the whole history for the loop that repeats, but answer for NOW: "headline", "theyNeed" and "replies" respond to the most recent messages. Pick the up to 8 "messages" from across the whole chat (the moments it turned), quoting them exactly.

Rules:
- Read the actual words, who said what, and the tone. Right-aligned bubbles are usually the user. Include at most 8 messages in "messages": the ones that matter most, in order.
- Honest, specific to THIS conversation, never generic advice. Do not diagnose. Do not take sides. Do not guess what is not in the conversation.
- Replies keep the user's own voice and language. Write EVERYTHING in the language of the conversation (English if unclear). Address the user informally and in the singular.
- If "safety" is true: keep "headline" gentle and short, say in "patternWhy" that this matters more than the message wording, leave "replies" with one plain, safe message at most, and do NOT invent phone numbers (the app shows its own verified help card).
- If the images do not show a conversation, return {"unreadable": true}.`;

const clip = (s, n) => String(s == null ? "" : s).replace(/\s+/g, " ").trim().slice(0, n);

// Keeps line breaks (a pasted chat is one message per line).
export const clipText = (s) => String(s == null ? "" : s).replace(/\r/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();

// Too long: keep the first 8% (how it began) and the rest from the end (what just happened).
export function condenseChat(text, max) {
  if (text.length <= max) return { text, trimmed: false, droppedLines: 0 };
  const lines = text.split("\n");
  if (lines.length < 3) return { text: text.slice(0, max), trimmed: true, droppedLines: 0 };
  const headBudget = Math.floor(max * 0.08);
  const tailBudget = max - headBudget - 80;
  const head = [];
  let used = 0;
  let i = 0;
  for (; i < lines.length && used + lines[i].length + 1 <= headBudget; i++) { head.push(lines[i]); used += lines[i].length + 1; }
  const tail = [];
  used = 0;
  let j = lines.length - 1;
  for (; j > i && used + lines[j].length + 1 <= tailBudget; j--) { tail.unshift(lines[j]); used += lines[j].length + 1; }
  const dropped = Math.max(0, j - i + 1);
  return { text: head.join("\n") + "\n[... " + dropped + " lines in the middle left out because the chat is very long ...]\n" + tail.join("\n"), trimmed: true, droppedLines: dropped };
}
export function registerV2Routes(app, d) {
  const {
    authMiddleware,
    openai,
    saveDoc,
    generateId,
    track,
    messageCheckUsage,
    isOverDailyLimit,
    bumpUsage,
    standardModel,
    strongModelFor,
  } = d;

  app.post("/api/read-it", authMiddleware, async (req, res) => {
    try {
      const b = req.body || {};
      const user = req.user;
      const premium = user.plan === "premium";
      const maxText = user.plan === "free" ? MAX_READ_TEXT_FREE : MAX_READ_TEXT_PAID;
      const cond = condenseChat(clipText(b.text), maxText);
      const text = cond.text;
      const rawImages = Array.isArray(b.images) ? b.images : [];
      if (!text && !rawImages.length) {
        return res.status(400).json({ error: "Add a screenshot or paste the conversation." });
      }
      if (rawImages.length > MAX_READ_IMAGES) {
        return res.status(400).json({ error: `Up to ${MAX_READ_IMAGES} screenshots at a time.` });
      }
      let total = 0;
      const images = [];
      for (const im of rawImages) {
        const url = im && typeof im.dataUrl === "string" ? im.dataUrl : "";
        const m = /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=]+)$/.exec(url);
        if (!m) return res.status(400).json({ error: "One of the files is not a picture we can read. Use PNG, JPG or WebP." });
        total += Math.floor((m[2].length * 3) / 4);
        if (total > MAX_READ_TOTAL_BYTES) return res.status(400).json({ error: "Those screenshots are too large. Try fewer or smaller ones." });
        images.push(url);
      }

      const usage = messageCheckUsage(user);
      if (usage.used >= usage.limit) {
        return res.status(403).json({
          error:
            user.plan === "free"
              ? `You've used today's ${usage.limit} free messages. They reset tomorrow, and Pro gives you more.`
              : `You've used today's ${usage.limit} reads. They reset tomorrow.`,
          readLimit: true,
          upgradeRequired: user.plan === "free",
          usage,
        });
      }
      if (isOverDailyLimit(user, res)) return;

      const ask = ["saying", "reply", "toofar"].includes(b.ask) ? b.ask : "saying";
      const askLine = {
        saying: "The user mostly wants to know what the other person is really saying.",
        reply: "The user mostly wants help with how to reply.",
        toofar: "The user mostly wants to know whether they went too far, and what to do about it.",
      }[ask];

      const content = [
        { type: "text", text: [askLine, text ? `Pasted or exported conversation:\n"""\n${text}\n"""` : "", images.length ? "The screenshots are attached." : ""].filter(Boolean).join("\n\n") },
        ...images.map((url) => ({ type: "image_url", image_url: { url, detail: "high" } })),
      ];
      const completion = await openai.chat.completions.create({
        model: premium ? strongModelFor(user) : standardModel,
        temperature: 0.4,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: READ_IT_PROMPT },
          { role: "user", content },
        ],
      });
      let raw = {};
      try {
        raw = JSON.parse(completion.choices[0]?.message?.content || "{}");
      } catch {
        raw = {};
      }
      if (raw.unreadable) {
        return res.status(422).json({ error: "I couldn't find a conversation in that. Try a clearer screenshot, or paste the text." });
      }
      const replies = (Array.isArray(raw.replies) ? raw.replies : [])
        .map((r) => ({ label: clip(r && r.label, 20), text: clip(r && r.text, 600) }))
        .filter((r) => r.text)
        .slice(0, 3);
      const headline = clip(raw.headline, 200);
      if (!headline) return res.status(500).json({ error: "Couldn't read that right now. Please try again." });
      const tension = ["low", "rising", "high"].includes(String(raw.tension).toLowerCase()) ? String(raw.tension).toLowerCase() : "rising";
      const result = {
        headline,
        tension,
        messages: (Array.isArray(raw.messages) ? raw.messages : [])
          .map((m) => ({ who: m && m.who === "you" ? "you" : "them", text: clip(m && m.text, 200), tag: clip(m && m.tag, 30) }))
          .filter((m) => m.text)
          .slice(0, 8),
        pattern: clip(raw.pattern, 50),
        patternWhy: clip(raw.patternWhy, 300),
        theyNeed: clip(raw.theyNeed, 50),
        theyNeedWhy: clip(raw.theyNeedWhy, 80),
        yourPart: clip(raw.yourPart, 50),
        yourPartWhy: clip(raw.yourPartWhy, 80),
        replies,
        why: clip(raw.why, 300),
        arc: clip(raw.arc, 300),
        trimmed: cond.trimmed,
        safety: raw.safety === true,
      };

      // Only a marker is stored: never the messages, never the screenshots.
      saveDoc({ id: generateId("mchk"), userId: user.id, kind: "mcheck", key: generateId("mk"), title: "", data: { readit: true, pattern: result.pattern, tension } });
      track("read_it", user.id);
      bumpUsage(user, premium ? strongModelFor(user) : standardModel);
      res.json({ ...result, usage: messageCheckUsage(user) });
    } catch (err) {
      console.error("Read it error:", err.message);
      res.status(500).json({ error: "Couldn't read that right now. Please try again." });
    }
  });
}
