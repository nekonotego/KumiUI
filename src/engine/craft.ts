/**
 * The design knowledge, in one place. Everything KumiUI has learnt about what makes a page good (the owner's own notes,
 * the three rules that held up in the blind test, published review lists, the reference pages, the anti-AI rules, what
 * the outside judges said) is written here once, and every agent reads it from here:
 *
 *   - KumiUI's own designer (`DESIGN_SYSTEM` in design.ts) gets DESIGNER_CORE
 *   - the DESIGN.md for other builders (brief.ts) opens with BRIEF_CORE and lists TELLS
 *   - MCP `design_guide` (server/mcp.ts, server/remote-mcp.ts) answers with craftGuide()
 *   - the installable skill (skills/make-website/) is generated from it: npx tsx scripts/craft-doc.ts
 *
 * Kept short on purpose. In the test of 2026-12-31 three short rules did most of what a 13 KB process did, so CORE is
 * what an agent always reads and a topic is read only when the work reaches it. To add a rule: does a page get visibly
 * worse without it? Then replace a weaker line; do not append.
 *
 * Where older rules disagreed, the answer is written in the rule itself: most clashes came from using a rule for work
 * screens (even type sizes, no large words, lists before pictures) on a public website.
 *
 * Pure: type.ts, vocab.ts and feels.ts import nothing.
 */
import { TYPE_PAIRS } from "../theme/type";
import { COMPLAINTS } from "./vocab";
import { FEELS } from "./feels";

// i18n-skip-start: read by models, in English

export const GOAL = "Anyone, with no designer and no code, ends up with the website they had in mind, made as well as a professional would make it.";

export interface Step { id: string; title: string; do: string[]; done: string }

/** What an agent always reads, in the order the work goes. Each step says when it is finished. */
export const CORE: Step[] = [
  { id: "understand", title: "Understand before drawing", do: [
    "Copy out the facts the person gave, in their words. What they did not give does not exist: no made-up prices, numbers, reviews, names, dates or photos. Ask for what matters, or leave a marked gap: a dashed box in the page's own style that says what goes there (\"To add: which bus\"), and list the gaps when you hand over.",
    "Be someone who has never heard of this. Write the 6 to 12 questions they ask, in the order they ask them.",
    "What it is, what it costs, when, where and how to get it are answered on the first screen. Each other question gets the form that is understood fastest: steps as pictures, choices side by side with the same rows, times on a calendar, the way there as a map, prices as a list.",
  ], done: "every fact answers a question or is left out on purpose" },
  { id: "idea", title: "Find one idea that belongs to this page only", do: [
    "Take it from something you can point at in the person's world: the tide for a canoe guide, the piano's own keys for a tuner, the label on the jar. Never from words like \"quality\", \"modern\" or \"warm\".",
    "Write three ideas in a line each that would give three different page structures, and take the one the material can carry. If the same page would suit a business two streets away, look again.",
  ], done: "you can say in one sentence what people will remember" },
  { id: "compose", title: "Compose the whole page, not a stack of blocks", do: [
    "One thing is largest and it is about what matters most. Everything near it is quiet.",
    "From section to section change who is large, where the words stand and where the picture comes in. Never the same arrangement twice in a row.",
    "Join neighbours: a shared ground colour, a picture that crosses the seam, a line or a shape that continues. A visitor should not see where one block was placed on another.",
    "Group with space and size first, a line second, a box last. A box is for something you pick, buy or compare.",
  ], done: "blurred to shapes, the page still shows an order and no two screens look alike" },
  { id: "dress", title: "Choose type, colour and pictures for this trade", do: [
    "One display face with a reason, one quiet face for reading. One ground, one structure colour, one accent, and the accent only on what should be pressed or seen first.",
    "A feel is a set of decisions, not a set of colours: the ground, where the accent may not go, what makes the layers, the corners, the headline, how the first screen stands. Pages that change only the colours look alike.",
    "Real pictures do the persuading. With none, draw one thing from the trade well, or let large words carry it. No stock photos, no grey boxes.",
  ], done: "with the name covered, you could still guess the trade" },
  { id: "words", title: "Keep the words that help someone decide", do: [
    "The large words, or the line beside them, say what this is. Being cute and unclear is worse than being long: \"Your first firewood is free\", not \"The first fire's on us\".",
    "Cut a sentence if a visitor would know nothing less without it. Keep conditions beside the step they belong to. Say nothing twice, except price and contact: short on the first screen, whole where people decide.",
  ], done: "someone who reads only the large words knows what it is, for whom, and what to do next" },
  { id: "look", title: "Look at it, then fix it", do: [
    "Open it at 390, 720, 960 and 1440 wide and read each from top to bottom. Nothing scrolls sideways, overlaps or is cut off; the phone is arranged for a phone, not shrunk.",
    "Press everything, with the mouse and with the keyboard only. Compare every sentence with the facts.",
    "Judge in this order: first what is seen first and what to press; then whether sizes, colours and spaces agree; then real life (a phone, a very long name, nothing there, an error, still loading). Until the first is right, leave the others.",
    "Name the three worst things and fix them. Do this twice. Then run the page check.",
  ], done: "you would put your own name under it" },
];

/** What gives a generated page away. One list, used by the brief, the guide and the skill. */
export const TELLS = [
  "Purple or indigo gradients, gradient text, coloured glows, aurora backgrounds",
  "Cream ground with a high-contrast serif and a terracotta accent; near-black with one neon accent",
  "Inter, Geist, Space Grotesk, Instrument Serif, Playfair or Fraunces because they came to mind first",
  "Centred headline, two buttons, then three identical icon cards; icons in tinted squares",
  "The same rounded, softly shadowed card for everything; a card inside a card; a thick coloured bar down one side",
  "Small spaced capitals, a pill or 01 / 02 / 03 above every heading; one word of the headline in another colour or italic",
  "An arrow on every button, emoji as icons, rows of dots and middle dots",
  "\"10,000+ happy customers\", star ratings and quotes nobody gave",
  "\"Seamless\", \"elevate\", \"one-click\", \"not just X but Y\", a headline that could stand on any site",
  "Every block fading up on scroll, pictures that zoom on hover, bouncing",
  "A strip of colour, then a strip of white, then a strip of colour",
];

export type TopicId = "feels" | "first-screen" | "layout" | "type" | "colour" | "photos" | "controls" | "motion" | "words" | "work-screens" | "references" | "tells" | "complaints";
export interface Topic { id: TopicId; title: string; when: string; body: string[] }

export const TOPICS: Topic[] = [
  { id: "feels", title: "24 feels to start from", when: "when deciding how the page should feel", body: [
    "Look by what the page is for, take the two or three that fit, and say in a sentence what you want from each. Use one: or the arrangement of one and the colours of another. Then move it towards this subject, with its own colour and its own shapes; a feel taken whole is somebody else's page.",
    "When the person should choose, show the same content in three or four of them. With different pictures they choose the picture.",
    "When they bring a page they like, ask whether it is the colour, the mood or the arrangement. Learn how colour is shared out, how large leads small, how much corner and shadow. Leave its name, pictures, words and arrangement.",
    "Good photos want a quiet page. Without photos, letters and blocks of colour carry it. A loud page has one large gesture: one light, or one colour filling the screen, or one giant headline.",
    "Most of these use no shadow on cards: layers come from the ground, hairlines and space. Try those first.",
    "Colours for wrong, late and done stay recognisable in every feel, and never stand without words.",
    "FEELS",
  ] },
  { id: "first-screen", title: "The first screen", when: "before drawing the opening", body: [
    "It answers what this is, and lets the visitor do the main thing, without scrolling. On a phone the price and the way to get in touch are at most one short scroll away.",
    "Choose by what there is. One great photo: let it fill the screen, words where the photo is calm. Several ordinary photos: one large, two small, or a wall where each opens something. A strong name and no photo: the name at full width with the facts set plainly beside it. A product: the product itself, large, with price and button always in reach. Proof such as qualifications: lay the proof out as the picture.",
    "The name may be the largest thing only when the line beside it says what is sold.",
    "One filled button. Anything else is a link or an outline.",
    "What decides the visit (price, hours, place, phone) is set at 28px or more on a computer and 22px or more on a phone, not hidden in the footer.",
    "Words on a photo need a calm part of the photo or a darker edge, checked at the worst spot, not on average.",
  ] },
  { id: "layout", title: "Layout and space", when: "when placing sections", body: [
    "Width and size show importance. Equal columns only for things that are truly equal.",
    "Align to few lines. Break the grid once, on purpose, for the main thing.",
    "Space comes in steps (4, 8, 16, 24, 48, 96). Inside a group small, between groups clearly larger, before a new subject largest. A heading stands closer to its own text than to what is above it.",
    "Alternate full and quiet: after a dense part (prices, a timetable) a part with one picture or one sentence.",
    "Empty space must have a job. A hole beside a short text reads as unfinished: set the text larger, move the picture, or close the gap.",
    "At most about six screens on a computer. If a section answers no question, it goes.",
    "Narrow screens get their own order: the decision first, comparison stacked with the same rows, no zigzag, pictures cropped for tall. Half a screen (720 to 960) is where pages break; look at it.",
    "Reading lines stay under 75 letters, or 40 Chinese or Japanese characters.",
  ] },
  { id: "type", title: "Type", when: "when choosing faces and sizes", body: [
    "Find the reason in the trade: signs, labels, tickets, manuals, menus it already uses. A clinic and a skate shop do not share a voice.",
    "Two faces at most. Hierarchy comes from a clear jump in size and weight, not from more faces: on a public site the display line is at least three times the body, which is 16 to 18px. Six sizes or so for the whole page; a seventh needs a reason.",
    "Large type is set tight (line height 0.95 to 1.1, tracking to -0.03em, never under -0.04em); body is set open (1.5 to 1.65).",
    "A display face with a strong character is for the large words only. Under about 28px, and for anything that must be read exactly (numbers, places, conditions), use the reading face.",
    "Chinese and Japanese: choose a display face for those letters too (open ones to start from: ZCOOL QingKe HuangYou, ZCOOL KuaiLe, Noto Serif SC in heavy weights; Dela Gothic One, Zen Maru Gothic, Shippori Mincho), embed only the characters used, set it smaller than Latin, break lines between phrases, no italics and no letter-spaced capitals.",
    "Numbers people compare use tabular figures and line up on the right.",
    "Open-licence faces only, shipped with the page.",
    "FACES",
  ] },
  { id: "colour", title: "Colour", when: "when choosing the palette", body: [
    "Take the colours from the material: the photo's own ground, the packaging, the place at the hour it opens. Then check them, not the other way round.",
    "About 60 parts ground, 30 parts structure, 10 parts accent at most. Three unrelated flat colours side by side look assembled; shades mixed from the ground and the ink look made.",
    "Greys carry a little of the ground colour.",
    "Neighbouring sections share a colour or pass it on through a picture. The top bar belongs to the first screen; it is not a strip of another colour.",
    "Bright unless there is a reason. Dark when the subject is night, film, light itself, or when the photos are dark.",
    "Text at least 4.5:1, large text and control edges 3:1. Red, green and amber mean states and nothing else.",
    "A gradient, grain or glow is allowed as the ground or as the one idea, never as decoration on cards, text or buttons.",
  ] },
  { id: "photos", title: "Photos and drawings", when: "as soon as there are pictures", body: [
    "Open every photo. Note what it shows and whether it contradicts the facts (season, country, dish). Ask about doubtful ones, recognisable children and other firms' names.",
    "Photos from different days must become one world: bring brightness and warmth together, but keep the true colour of what is for sale.",
    "Ways to join a photo to the page, never the same one twice in a row: take the ground colour from its edge and fade the edge out; cut the subject out so it stands before large words or crosses into the next section; let a shape continue (a round plate in a round table); put something before the seam; show the same photo again, closer.",
    "Crop to what matters. A photo under 1400px on its long side never fills a screen. The subject stays visible on a phone.",
    "Never change a real person's face or body, add what was not there, or show a stock or generated photo as the real place.",
    "No photos: one drawing style for the whole page, of things from the trade, drawn simply. Do not draw what you cannot draw well; large type and real information are better than a poor picture.",
    "Every picture that says something has words for those who cannot see it.",
  ] },
  { id: "controls", title: "Controls and parts", when: "when something can be pressed or filled in", body: [
    "Start from what the visitor must decide, and give them one good tool for it: a picker that shows the total, a calendar with the free days, a before and after. One useful thing beats five decorative ones.",
    "Choices under five are laid out; many are searched. Rough amounts slide, exact ones are typed. Dates that belong together know about each other; a stay is counted in nights, shows the leaving day, and cannot run across a booked night.",
    "The choice, the total and the next step are on one screen, and nothing jumps when the choice changes.",
    "A button says what happens (\"Book a table\", not \"Submit\" or \"Learn more\") and answers within a tenth of a second, also without hover.",
    "Every control has a visible label, can be reached with Tab, shows where the focus is, and is at least 44px to touch.",
    "Forms ask only for what is needed, judge a field when it is left, keep what was typed, and say how to fix what is wrong. A form on a page with nowhere to send to says so to its owner.",
    "A phone number is always written out: a call or text link does nothing on many computers.",
    "States are part of the design: empty, loading, wrong, done, sold out, closed today. Pictures keep their place while they load, and what loads has the shape of what comes, so nothing jumps.",
    "Equal padding looks unequal, because a line of text carries empty space above and below. Cut it (text-box: trim-both cap alphabetic), then pad all sides alike; Chinese and Japanese get 0.1em more above and below; a round icon stands as far from the top, the bottom and the end.",
    "Use a tested part when there is one (a browser's own select, date field, details and dialog; the project's own library). Style it to the page so it does not look borrowed.",
  ] },
  { id: "motion", title: "Motion", when: "after the page works without it", body: [
    "One question: after it moves, does the person know what just happened? If not, remove it.",
    "Pressing, opening, choosing and adding may move. One moment of the main idea may move too (the tide rises, the key sounds). Nothing else.",
    "120 to 320 ms; quick start and soft landing when arriving, faster when leaving; travel under 24px; only transform and opacity.",
    "The page is complete with motion turned off, and no content exists only on hover or only after an animation.",
  ] },
  { id: "words", title: "Words", when: "when writing or cutting text", body: [
    "Write the way the person talks. Short sentences, plain verbs, their own expressions.",
    "Say the concrete thing: what, how much, how long, for whom. If the sentence would fit a competitor, it says nothing.",
    "Headings say the content (\"Open until the bread is gone\"), not the category (\"Our story\"), unless people look for the category by name (Prices, Opening hours).",
    "Do not explain what the eye already sees, and never describe the page. One short line of help is right only where a step cannot be guessed (\"first night, then last night\").",
    "Requirements stand beside the field from the start (\"at least 8 characters\"); a line that repeats the label goes.",
    "Limits that embarrass people (weight, age) are easy to find but never the largest thing.",
    "What you worked out yourself, rather than were told, goes on a list for the person to confirm.",
  ] },
  { id: "work-screens", title: "Work screens (dashboards, admin, tools)", when: "only for pages people work in, never for a public website", body: [
    "Here sameness is a virtue: six text sizes, 14px body, one place for each thing, few surprises.",
    "Order: filters, two to four numbers that answer a question, the main view with one supporting view, the details.",
    "One strong table beats many small cards. Only states that need somebody are coloured.",
    "Every number says what it counts and over what time, and comes from the data. No invented trends.",
    "One main action per screen. Secondary options open on demand, and a dialog never opens a dialog.",
  ] },
  { id: "references", title: "How good pages solved it", when: "when looking for the idea; learn the arrangement, never copy words, pictures or code", body: [
    "Barber, three shops, many people: two tall photos side by side (an empty chair in black and white, a cut in colour), then each barber with their own booking link and a parking map. Decides: who, and where to park.",
    "Doctor, no photos: one huge \"&\" down the middle, science on the left and care on the right, every line with its source. The sign returns between chapters.",
    "Cladding firm: finished buildings fill the screen; the rest is five project names set very large. The work is the argument.",
    "Sushi: ink mountains in gold on dark; a golden river runs from the opening into the story and joins the two.",
    "Caterer: whole-screen photos and whole-screen sentences take turns; pressing a venue's name changes the picture.",
    "Coffee with one good photo: half the screen is a close-up, half is one block of clay colour with thin tall letters.",
    "Film festival: no slogan, a wall of photos of different sizes, each one a way in (programme, tickets, news).",
    "Young drinks brand: very loud hand drawing beside very quiet small text for the addresses.",
    "Old restaurant: a photo of the empty room, the name small, sentences that sound like the owner.",
    "Hotel with many uses: one naming rule for every place instead of decoration; each can be booked where it is shown.",
    "Product: the thing itself fills the screen, price and button always in reach; press a part to see that part.",
    "Piano tuner: the page is an open piano, the prices stand on the keys and the keys sound.",
  ] },
  { id: "tells", title: "What gives a generated page away", when: "before handing over", body: [
    ...TELLS,
    "Each can be right when the person asked for it or the idea needs it. None is right because nothing else came to mind. Removing them makes a page inoffensive, not good: the idea and the composition do that.",
  ] },
  { id: "complaints", title: "What people mean when they say it looks bad", when: "when the person is not happy and cannot say why", body: [
    "First name the worst problems and where they are, in plain words. Change only what was pointed at and keep the rest. When the whole look is wrong, offer directions that are far apart.",
    "COMPLAINTS",
  ] },
];

const expand = (line: string): string[] =>
  line === "FEELS" ? FEELS.map((f) => `**${f.name}** (\`${f.id}\`). ${f.how} For: ${f.fits}. Not for: ${f.notFor}. Ground ${f.colours.ground}, card ${f.colours.card}, text ${f.colours.text}, muted ${f.colours.muted}, line ${f.colours.line}, accent ${f.colours.accent}, button ${f.colours.button} with ${f.colours.onButton}, block ${f.colours.block}; corners ${f.radius[0]} button, ${f.radius[1]} card; heading ${f.heading[0]} ${f.heading[1]} at ${f.heading[2]}px; card edge ${f.border}px${f.shadow === "none" ? "" : ", shadow " + f.shadow}.`)
  :   line === "FACES" ? ["Faces that ship under open licences and are not the usual defaults, with their mood (a start, not a limit): " + TYPE_PAIRS.map((t) => `${t.name} (${t.moods.join(", ")})`).join("; ") + "."]
  : line === "COMPLAINTS" ? COMPLAINTS.map((c) => `"${c.en}": ${c.changes.join(". ")}.`)
  : [line];

export const TOPIC_IDS = TOPICS.map((t) => t.id) as [TopicId, ...TopicId[]];
export const topicText = (t: Topic): string => [`# ${t.title}`, "", `Read this ${t.when}.`, "", ...t.body.flatMap(expand).map((x) => `- ${x}`), ""].join("\n");
export const coreText = (h = "##"): string => CORE.map((s, i) => [`${h} ${i + 1}. ${s.title}`, "", ...s.do.map((x) => `- ${x}`), "", `Done when ${s.done}.`, ""].join("\n")).join("\n");

/** MCP `design_guide`: the core and the list of topics, or one topic */
export function craftGuide(topic?: string): string {
  const t = TOPICS.find((x) => x.id === topic);
  if (t) return topicText(t);
  return [`# Making a website as a professional would`, "", `The goal: ${GOAL}`, "", "Work through the steps in order. Ask for a topic only when you reach it.", "", coreText(),
    "## Topics", "", ...TOPICS.map((x) => `- \`${x.id}\`: ${x.title}. Read ${x.when}.`), ""].join("\n");
}

/** what both MCP servers say about the tool */
export const GUIDE_SAYS = "How to make a whole website as a professional designer would: six steps from the person's own words to a finished page (understand, one idea, compose, dress, words, look and fix), each with when it is done. Call it without a topic BEFORE designing or writing any page, then ask for a topic when you reach it: feels (24 ready sets of decisions with exact values), first-screen, layout, type, colour, photos, controls, motion, words, work-screens, references, tells, complaints. Use design_brief afterwards when you want exact colours and sizes.";

/** For KumiUI's own designer, which arranges given content with given parts: the steps it can act on. */
export const DESIGNER_CORE = `- Before choosing anything, ask what a first-time visitor wants to know here and in what order; the order of the
  sections follows those questions, not a habit.
- Find the one thing in this trade or in the owner's words that people will remember, and let style, first screen and
  the largest section all serve it. Name it in "why".
- One section is the largest in effect, and it is the one where people decide. Keep its neighbours quiet.
- Two sections next to each other never get the same arrangement. Neighbours belong together in colour: change the tone
  where the subject changes or a pause is needed, never stripe by stripe.
- If the same plan would suit a business two streets away, choose again.`;

/** For the DESIGN.md of a public site: what to settle before the values below are used. */
export const BRIEF_CORE = CORE.filter((s) => ["understand", "idea", "compose", "words"].includes(s.id)).map((s) => ({ title: s.title, line: s.do[s.id === "understand" ? 1 : 0] }));
// i18n-skip-end
