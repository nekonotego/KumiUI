/**
 * The style reference library: the named ways websites are built that designers and catalogues agree on, each with
 * what it looks like, how it is made in CSS, the words to brief it with, where it fails people, real sites that use
 * it, and where the description comes from. A style pack (styles.ts) is one of these made real; `pack` names it.
 *
 * Read by the model (designBrief), by the docs generator (scripts/style-refs-doc.ts → docs/风格参考.md) and by the
 * home page's style cards. Descriptions are ours, written from the sources listed; the sources are for a person who
 * wants to look further. Nothing here is shown as UI text except names and links.
 */

export type StyleFamily = "minimal" | "depth" | "retro-digital" | "hand-made" | "historical";

export interface StyleRef {
  id: string;
  /** names as people search for them */
  en: string; zh: string; // i18n-skip: reference data, not UI text
  family: StyleFamily;
  /** what you see */
  looks: string;
  /** how it is made in CSS */
  css: string;
  /** words that brief it (for a model or another tool) */
  prompt: string;
  /** where it fails people, and the guard a pack must carry */
  caveat?: string;
  /** live sites that use it, as the sources name them */
  seenOn?: string[];
  /** where the description comes from */
  sources: string[];
  /** the style pack that implements it, if any */
  pack?: string;
}

const CAT50 = "https://bestsaaswebdesigns.com/blog/design-styles";
const CAT35 = "https://github.com/Minapak/ui-ux-style-guide";
const CAT40 = "https://empire-ui.com/blog/ultimate-guide-css-ui-styles-2026";
const CAT30 = "https://wbcomdesigns.com/design-styles/";
const SUPER = "https://superdesign.dev/styles";
const HISTORY = "https://uxuiopen.com/ui-design-styles";

export const STYLE_REFS: StyleRef[] = [
  // ── minimal and structural ──
  { id: "minimal", en: "Minimalism", zh: "极简", family: "minimal", looks: "near-empty canvas, one focal element, black and white plus one accent", css: "large spacing scale, one accent variable, no shadows", prompt: "airy whitespace, single focal point, restrained palette", seenOn: ["Vercel"], sources: [CAT50, CAT35], pack: "barely" }, // i18n-skip: reference data
  { id: "monochrome", en: "Monochrome", zh: "单色", family: "minimal", looks: "one hue in several tints; hierarchy from value; the darkest tone for the main action", css: "color-mix() tints of one hue", prompt: "tonal hierarchy, one hue, one dark call to action", seenOn: ["Beside"], sources: [CAT50, CAT40] }, // i18n-skip: reference data
  { id: "swiss", en: "Swiss / International Typographic", zh: "瑞士网格", family: "minimal", looks: "visible grid, flush-left grotesque, oversized type, flat colour fields, red, black and white", css: "12-column grid lines as a background, tight letter-spacing, no radius", prompt: "modular grid, asymmetric layout, flat colour", seenOn: ["Rig"], sources: [CAT50, CAT35, SUPER], pack: "swiss" }, // i18n-skip: reference data
  { id: "bento", en: "Bento grid", zh: "便当格", family: "minimal", looks: "rounded tiles of mixed sizes, one wide hero tile, big numbers", css: "CSS grid with spans, one radius, one gutter", prompt: "modular tiles, one hero tile, consistent gutters", seenOn: ["Graphite"], sources: [CAT50, CAT35, CAT40], pack: "bento" }, // i18n-skip: reference data
  { id: "document", en: "Utilitarian / document", zh: "文档式", family: "minimal", looks: "body-size text, inline links, ruled tables, no hero picture", css: "system of rules and tables, mono or text faces", prompt: "documentation style, plain text, ruled tables", seenOn: ["PlanetScale"], sources: [CAT50] }, // i18n-skip: reference data
  { id: "editorial", en: "Editorial serif", zh: "杂志编排", family: "minimal", looks: "large serif headline, calm spacing, art-directed pictures, rules between parts", css: "serif display face, italic lead, dotted leaders, hairlines", prompt: "magazine spacing, warm off-white, serif display", seenOn: ["Granola", "Tana"], sources: [CAT50, CAT35], pack: "editorial" }, // i18n-skip: reference data
  { id: "dark", en: "Dark mode", zh: "深色", family: "minimal", looks: "near-black ground, off-white text, one accent, glowing product shots", css: "layered elevation by lighter surfaces, not shadows", prompt: "dark UI, off-white text, subtle glow", seenOn: ["Linear"], sources: [CAT50, CAT35], pack: "aurora" }, // i18n-skip: reference data
  { id: "blueprint", en: "Technical grid", zh: "技术蓝图", family: "minimal", looks: "hairline or dashed rules, corner marks, bracketed numbering, mono labels", css: "dashed borders, corner ticks with pseudo-elements, a fine grid background", prompt: "visible layout lines, blueprint feel", seenOn: ["AgentMail"], sources: [CAT50], pack: "blueprint" }, // i18n-skip: reference data
  { id: "flat", en: "Flat design", zh: "扁平", family: "minimal", looks: "no shadows or gradients, solid fills, simple 2D shapes", css: "solid backgrounds, 1px borders at most", prompt: "solid fills, high contrast", caveat: "the easiest style to keep accessible: colours are explicit", sources: [CAT50, CAT35, CAT40] }, // i18n-skip: reference data
  { id: "material", en: "Material Design 3", zh: "Material 3", family: "minimal", looks: "tonal surfaces at set elevations, rounded shapes, filled and tonal buttons", css: "surfaces as color-mix() steps of the primary; elevation by tone, a soft shadow only on raised parts", prompt: "tonal surfaces, rounded shapes, strict spacing", sources: [CAT50, CAT35, CAT40], pack: "material" }, // i18n-skip: reference data
  // ── depth and surface ──
  { id: "glass", en: "Glassmorphism / Liquid Glass", zh: "玻璃拟态", family: "depth", looks: "frosted translucent panels, background blur, thin light edge, colour glow behind", css: "backdrop-filter: blur(), white at low alpha, 1px light border, inner top highlight", prompt: "frosted glass, backdrop blur, glow behind", caveat: "text contrast shifts with what is behind: test the darkest and lightest states; opaque fallback without backdrop-filter and under reduced transparency", seenOn: ["Typeform"], sources: [CAT50, CAT35, CAT40], pack: "glass" }, // i18n-skip: reference data
  { id: "neumorphism", en: "Neumorphism (soft UI)", zh: "新拟态", family: "depth", looks: "one background colour; controls look extruded or pressed by a light and a dark shadow", css: "two mirrored box-shadows from the page colour (light up-left, dark down-right); inset for pressed", prompt: "soft UI, dual soft shadows, monochrome", caveat: "near 1:1 contrast by design: every control needs an edge or label of at least 3:1, a visible focus ring, and filled colour for the main action", sources: [CAT50, CAT40, "https://en.wikipedia.org/wiki/Neumorphism", "https://theplusaddons.com/blog/neumorphism/", "https://medium.com/@xurxe/accessible-neumorphism-soft-ui-992286900bfa"], pack: "neu" }, // i18n-skip: reference data
  { id: "clay", en: "Claymorphism", zh: "黏土拟态", family: "depth", looks: "puffy rounded forms, pastel colours, inner and outer shadows", css: "large radius, coloured outer shadow, inset highlight top-left and shade bottom-right", prompt: "clay render, soft studio lighting, pastel", seenOn: ["Clay"], sources: [CAT50, CAT35, "https://smashingmagazine.com/2022/03/claymorphism-css-ui-design-trend/"], pack: "clay" }, // i18n-skip: reference data
  { id: "skeuomorphism", en: "Skeuomorphism", zh: "拟物", family: "depth", looks: "imitates real materials: light from the top, bevels, stitched or paper textures, buttons that press in", css: "top-lit gradient body, stacked shadows (contact, ambient, top bevel, inner shade); on press the gradient flips and the outer shadow turns inset", prompt: "leather or paper texture, bevelled buttons, top light", caveat: "texture lowers contrast: keep it under text faint and the labels solid", sources: [CAT50, CAT35, "https://superdesign.dev/styles/skeuomorphism", "https://chrislemke.github.io/website_designs/examples/Skeuomorphism.html"], pack: "skeuo" }, // i18n-skip: reference data
  { id: "inflated", en: "Inflated 3D", zh: "充气 3D", family: "depth", looks: "glossy puffed volumes, one bright colour, often cropped at the edge", css: "radial highlights over a solid fill, large radius", prompt: "balloon shapes, soft reflections", seenOn: ["Ploy"], sources: [CAT50] }, // i18n-skip: reference data
  { id: "isometric", en: "Isometric", zh: "等轴", family: "depth", looks: "30-degree axes, no perspective, stacked blocks", css: "illustration, or transforms on simple boxes", prompt: "isometric illustration, cutaway view", seenOn: ["Raycast", "Gong"], sources: [CAT50, CAT35] }, // i18n-skip: reference data
  { id: "aurora", en: "Aurora / mesh gradient", zh: "极光渐变", family: "depth", looks: "blurred colour bands of 2–4 hues behind clean type", css: "layered radial-gradients, slow keyframes", prompt: "northern-lights background, soft glow", seenOn: ["Lovable"], sources: [CAT50, CAT35, CAT40], pack: "aurora" }, // i18n-skip: reference data
  { id: "grain", en: "Grain and noise", zh: "颗粒", family: "depth", looks: "film speckle on gradients or dark fields", css: "SVG feTurbulence noise as a background layer", prompt: "film grain, noise texture", seenOn: ["Better Auth", "Inngest"], sources: [CAT50, CAT40], pack: "luxe" }, // i18n-skip: reference data
  { id: "chiaroscuro", en: "Chiaroscuro", zh: "明暗对照", family: "depth", looks: "black frame, one intense light source, deep shadow", css: "radial light on black, glowing edges", prompt: "dramatic light on black", seenOn: ["Raycast"], sources: [CAT50] }, // i18n-skip: reference data
  // ── retro-digital ──
  { id: "pixel", en: "Pixel art", zh: "像素", family: "retro-digital", looks: "visible square pixels, limited palette, no smoothing", css: "image-rendering: pixelated, bitmap faces, stepped borders", prompt: "16-bit, retro game", seenOn: ["Cofounder", "Browserbase"], sources: [CAT50, CAT35] }, // i18n-skip: reference data
  { id: "dither", en: "Dithering", zh: "抖动网点", family: "retro-digital", looks: "dot patterns stand in for shades, one or two colours", css: "ordered dither images or repeating dot gradients", prompt: "ordered dither, 1-bit shading", seenOn: ["Sanity"], sources: [CAT50] }, // i18n-skip: reference data
  { id: "terminal", en: "Terminal / monospace", zh: "终端", family: "retro-digital", looks: "mono type, dark ground, bright accent, prompts and cursors", css: "monospace stack, scanline overlay, blinking caret keyframes", prompt: "terminal aesthetic, code hero", seenOn: ["Inngest", "Cline"], sources: [CAT50, CAT35, CAT40], pack: "terminal" }, // i18n-skip: reference data
  { id: "synthwave", en: "Synthwave / perspective grid", zh: "合成波", family: "retro-digital", looks: "grid receding to a horizon, neon purple and cyan on dark", css: "rotateX perspective grid, neon text-shadow", prompt: "retro-futurist perspective grid", seenOn: ["Temporal"], sources: [CAT50, CAT40] }, // i18n-skip: reference data
  { id: "neon", en: "Neon", zh: "霓虹", family: "retro-digital", looks: "glowing tube outlines with a halo on black", css: "box-shadow and text-shadow glows", prompt: "neon glow, light tubes", seenOn: ["Trigger.dev"], sources: [CAT50, CAT40] }, // i18n-skip: reference data
  { id: "halftone", en: "Halftone / Pop Art", zh: "波普网点", family: "retro-digital", looks: "Ben-Day dots, bold black outlines, flat bright colour", css: "radial-gradient dot patterns, thick outlines, solid offset shadows", prompt: "Ben-Day dots, print texture, comic outlines", seenOn: ["Greptile"], sources: [CAT50], pack: "pop" }, // i18n-skip: reference data
  { id: "riso", en: "Risograph", zh: "Riso 印刷", family: "retro-digital", looks: "two spot inks, grain, misregistration, halftone", css: "multiply blending, offset copies of headings, noise layer", prompt: "two-colour riso print, misregistration", sources: ["https://chrislemke.github.io/website_designs/"], pack: "riso" }, // i18n-skip: reference data
  { id: "y2k", en: "Y2K", zh: "Y2K", family: "retro-digital", looks: "chrome, gloss, iridescence, bubble type", css: "metallic gradients clipped to text with a solid fallback", prompt: "chrome text, holographic gloss", sources: [CAT50, CAT35], pack: "y2k" }, // i18n-skip: reference data
  { id: "aero", en: "Frutiger Aero", zh: "Frutiger Aero", family: "retro-digital", looks: "glossy aqua, sky and grass, bubbles, translucent glass, humanist sans", css: "sky-to-grass gradient ground, glossy buttons (gradient body plus a white top sheen), frosted panels", prompt: "glossy aqua UI, water bubbles, blue sky", sources: [CAT50, "https://en.wikipedia.org/wiki/Frutiger_Aero", "https://chrislemke.github.io/website_designs/examples/Frutiger_Aero.html"], pack: "aero" }, // i18n-skip: reference data
  { id: "vaporwave", en: "Vaporwave", zh: "蒸汽波", family: "retro-digital", looks: "pastel pink and teal, old OS windows, glitches", css: "window chrome borders, hue-rotate glitches", prompt: "pastel pink and teal, VHS glitch", sources: [CAT50, CAT35] }, // i18n-skip: reference data
  // ── hand-made and expressive ──
  { id: "sketch", en: "Hand-drawn line", zh: "手绘", family: "hand-made", looks: "loose uneven ink lines, little fill, doodled arrows", css: "uneven border-radius, SVG strokes", prompt: "sketchy strokes beside the UI", seenOn: ["Notion"], sources: [CAT50, CAT40], pack: "sketch" }, // i18n-skip: reference data
  { id: "collage", en: "Collage / scrapbook", zh: "拼贴", family: "hand-made", looks: "cut-outs, tilted labels, tape, overlapping cards", css: "rotations, tape pseudo-elements, layered cards", prompt: "photo cut-outs, washi tape, stickers", seenOn: ["Intercom", "Cntrl"], sources: [CAT50] }, // i18n-skip: reference data
  { id: "type", en: "Expressive typography", zh: "字即画面", family: "hand-made", looks: "type as the image; huge words; mixed serif and sans", css: "display sizes, tight leading", prompt: "typographic hero, editorial type play", seenOn: ["Cntrl"], sources: [CAT50] }, // i18n-skip: reference data
  { id: "neobrutal", en: "Neo-brutalism", zh: "新粗野", family: "hand-made", looks: "thick black outlines, hard offset shadows, flat bright fills, chunky sans", css: "2–4px black borders, solid offset box-shadow, press removes the shadow", prompt: "offset shadows, no gradients", caveat: "high contrast by design", seenOn: ["Gumroad", "Tranch"], sources: [CAT50, CAT35, CAT40], pack: "brutal" }, // i18n-skip: reference data
  { id: "brutalism", en: "Web brutalism", zh: "原生粗野", family: "hand-made", looks: "deliberately unstyled: default blue underlined links, system faces", css: "almost no CSS", prompt: "raw HTML look", seenOn: ["Basecamp"], sources: [CAT50, CAT35] }, // i18n-skip: reference data
  { id: "memphis", en: "Memphis", zh: "孟菲斯", family: "hand-made", looks: "squiggles, confetti shapes, clashing primaries and pastels, bold geometric pattern, blocky sans", css: "SVG squiggle and dot patterns on a ground layer, thick outlines, colour blocks", prompt: "squiggles, clashing bright colours, 1980s geometric", sources: [CAT50, CAT35, "https://www.masterclass.com/articles/memphis-design-guide", "https://chrislemke.github.io/website_designs/examples/Memphis_Design.html"], pack: "memphis" }, // i18n-skip: reference data
  { id: "pastel-dream", en: "Dreamy pastel", zh: "梦幻糖色", family: "hand-made", looks: "low-saturation pastel cards (cloud pink, air blue, butter, mint, lilac) over a very dark natural ground, a serif title, a lot of space, a little unreality", css: "dark ground with a soft sunset glow at the top, cards in rotating pastel fills with only dark grey text, slight tilts", prompt: "soft, healing, dreamy; low-saturation pastels on a dark garden; serif display, sans body", caveat: "the cards carry the colour; text stays dark grey, black or white", sources: ["https://www.rednote.com/discovery/item/6a0d408b000000003601cfff (concept images; no real site named)"], pack: "dream" }, // i18n-skip: reference data
  { id: "organic", en: "Organic / blob", zh: "有机自然", family: "hand-made", looks: "soft irregular shapes, flowing curves, earthy colour", css: "irregular border-radius, SVG blobs", prompt: "organic shapes, natural palette", sources: [CAT35, CAT40], pack: "nature" }, // i18n-skip: reference data
  // ── historical ──
  { id: "deco", en: "Art Deco", zh: "装饰艺术", family: "historical", looks: "sunbursts, stepped forms, condensed capitals, gold on black, symmetry", css: "repeating-conic-gradient sunburst on the ground, double gold rules, stepped corners with clip-path", prompt: "geometric ornament, sunburst, gold on black", sources: [CAT50, CAT30], pack: "deco" }, // i18n-skip: reference data
  { id: "bauhaus", en: "Bauhaus", zh: "包豪斯", family: "historical", looks: "circles, squares and triangles; red, yellow, blue with black; sans; asymmetry", css: "geometric shapes on a ground layer, colour blocks, no radius except true circles", prompt: "primary colours, functional layout, geometric shapes", sources: [CAT50, CAT35], pack: "bauhaus" }, // i18n-skip: reference data
  { id: "destijl", en: "De Stijl", zh: "风格派", family: "historical", looks: "thick black right-angle lines, primary colour blocks, lots of white", css: "grid with thick gaps on black", prompt: "Mondrian grid", sources: [CAT50] }, // i18n-skip: reference data
  { id: "constructivism", en: "Constructivism", zh: "构成主义", family: "historical", looks: "diagonals, red and black, bold sans", css: "rotated blocks, red and black only", prompt: "diagonal composition", sources: [CAT50] }, // i18n-skip: reference data
  { id: "midcentury", en: "Mid-century modern", zh: "中世纪现代", family: "historical", looks: "boomerang and atomic shapes, mustard, teal and orange", css: "flat illustration shapes, warm palette", prompt: "1950s optimism, atomic shapes", sources: [CAT50] }, // i18n-skip: reference data
  { id: "washi", en: "Japanese minimal", zh: "和纸极简", family: "historical", looks: "paper ground, vertical names, a red seal, wide letter-spacing, quiet lines", css: "writing-mode: vertical-rl, paper noise layer, hairline buttons", prompt: "washi paper, vertical type, hanko seal", sources: ["the person's notes: nine web styles (rednote video)"], pack: "washi" }, // i18n-skip: reference data
];

/** the reference behind a pack, if there is one */
export const refForPack = (pack: string): StyleRef | undefined => STYLE_REFS.find((r) => r.pack === pack);
export const FAMILY_NAMES: Record<StyleFamily, string> = { minimal: "Minimal and structural", depth: "Depth and surface", "retro-digital": "Retro-digital", "hand-made": "Hand-made and expressive", historical: "Historical" };
export const REF_SOURCES = [
  { name: "50 design styles shown on real websites", url: CAT50 },
  { name: "UI/UX style guide, 35 styles (MIT)", url: CAT35 },
  { name: "CSS UI styles guide, 40 styles", url: CAT40 },
  { name: "30 design styles explained", url: CAT30 },
  { name: "superdesign styles", url: SUPER },
  { name: "UI design styles on the same card (history)", url: HISTORY },
];

/** libraries that show motion and components rather than whole styles: what we take from each (ideas, never code) */
export const MOTION_LIBRARIES = [
  { name: "MotionSites", url: "https://motionsites.ai", what: "hero sections as prompts, by trade (food, hotels, stores, SaaS); motion from video backgrounds, scroll-driven scenes and sliders", take: "a first screen chosen by trade, and a prompt that names the screen, its parts and its limits" },
  { name: "21st.dev", url: "https://21st.dev", what: "about 12,000 React and Tailwind components in the shadcn registry format, installed as source", take: "our example sites already ship in the same registry format (public/r)" },
  { name: "React Bits", url: "https://reactbits.dev", what: "animated text, backgrounds (particles, grids, shaders) and micro interactions; MIT with the Commons Clause", take: "ideas only: the Commons Clause does not fit a product with a paid pack, so no code is copied" },
  { name: "Codrops: morphing page transition", url: "https://tympanus.net/codrops/2017/08/08/morphing-page-transition", what: "one shape morphing into another while the page changes", take: "switching a page's style morphs it with View Transitions, and not at all under reduced motion" },
  { name: "Design Prompts", url: "https://designprompts.dev", what: "the same data drawn in about fifty named looks, each with a prompt", take: "the home page's one shop in every style follows the same idea" },
];
