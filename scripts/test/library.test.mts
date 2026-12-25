/**
 * The palette library (theme/library.ts) and type pairings (theme/type.ts): every palette that ships passes the
 * same contrast checks as the built-in ones, every trade has a choice, no AI-default face or colour is in it, and
 * the built-in eight stay what the composer picks from.
 */
import { LIBRARY, LIBRARY_DROPPED, TRADES, libraryFor, tradesOf } from "../../src/theme/library";
import { TYPE_PAIRS, typeById } from "../../src/theme/type";
import { checkPalette, choosePalette, contrast, paletteById, palettes } from "../../src/theme/palettes";

let fails = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? "✓" : "✗"} ${m}`); if (!c) fails++; };

ok(LIBRARY.length >= 45 && LIBRARY.length + LIBRARY_DROPPED.length === 74, `${LIBRARY.length} palettes kept, ${LIBRARY_DROPPED.length} left out, 74 in the two sources`);
{ // the film sets: their middle colour is a field that carries the dark ink, never the colour of a button (it is too pale to find on the page), and no page is pure white or black
  const film = LIBRARY.filter((p) => p.id.startsWith("lib-film-"));
  ok(film.length === 10 && film.every((p) => contrast(p.secondary.ink, p.secondary.bg) >= 4.5 && contrast(p.accent.bg, p.dominant.bg) >= 4 && p.dominant.bg !== "#ffffff" && p.dominant.ink !== "#000000"), `ten film palettes, each with a readable field and a button that stands out (${film.length})`); }
const bad = [...palettes, ...LIBRARY].flatMap((p) => checkPalette(p as never));
ok(bad.length === 0, `every built-in and library palette passes checkPalette, status text on the tint included${bad.length ? `: ${bad.slice(0, 3).join(" | ")}` : ""}`);
ok(LIBRARY_DROPPED.every((d) => d.why.length > 0), "every palette left out has a stated reason");
ok(new Set(LIBRARY.map((p) => p.id)).size === LIBRARY.length && LIBRARY.every((p) => p.id.startsWith("lib-") && !palettes.some((b) => b.id === p.id)), "ids are unique and never collide with a built-in palette");
for (const t of TRADES) { const n = libraryFor([t], "marketing", 8).length; if (n < 3) ok(false, `${t}: only ${n} palettes`); }
ok(TRADES.every((t) => libraryFor([t], "marketing", 8).length >= 3), "every trade has at least three palettes for a site");
ok(libraryFor(["saas"], "tool", 8).every((p) => !p.looks.includes("single-field") && !p.looks.includes("flat-loud")), "a tool page is never offered a saturated full-page background");
const BLOCKED = /\b(Inter|Geist|Space Grotesk|Instrument Serif)\b/;
ok(TYPE_PAIRS.every((t) => !BLOCKED.test(t.fonts.display + t.fonts.ui + t.fonts.num)), "no AI-default face in the type pairings");
ok(LIBRARY.every((p) => typeById(p.type).id === p.type && p.fonts.display === typeById(p.type).fonts.display), "every palette points at a pairing that exists");
ok(JSON.stringify(tradesOf("dental clinic site")) === '["clinic"]' && tradesOf("一家咖啡店的官网").includes("cafe") && tradesOf("カフェのサイト").includes("cafe") && tradesOf("a CLI for developers").includes("devtool") && tradesOf("xyz").length === 0, "trades are read from Chinese, English and Japanese (and “clinic” is not “cli”)");
ok(paletteById(LIBRARY[0].id) === LIBRARY[0] && paletteById("nope") === palettes[0], "a saved page finds its library palette by id");
ok(palettes.length === 8 && ["tool", "marketing", "content", "commerce"].every((k) => palettes.includes(choosePalette(k as never, "seed"))), "with no trade in the request the composer picks from the eight built-in palettes");
if (fails) { console.log(`\n✗ library: ${fails} failed`); process.exit(1); }
console.log("\n✓ library");
