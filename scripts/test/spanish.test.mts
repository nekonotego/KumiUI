/** Requests written in Spanish are read like the Chinese, English and Japanese ones: website or page to work in, trade, goal, recipe. */
process.env.KUMI_UI_LANG = "es";
const { understand } = await import("../../src/engine/intake");
const { compose } = await import("../../src/engine/compose");
const { samples } = await import("../../src/data/samples");
const { DICT } = await import("../../src/i18n/ui");
let failed = 0;
const ok = (c: boolean, label: string) => { console.log(`${c ? "✓" : "✗"} ${label}`); if (!c) failed++; };
const types = (q: string) => new Set(Object.values(compose(q, samples as never, {}).spec.elements).map((e) => e.type));
// [request, is a website, a component the page must have, a component it must not have]
const CASES: [string, boolean, string, string][] = [
  ["Un sitio web para una cafetería", true, "Site", "StatGroup"],
  ["Un sitio web de una clínica dental con reserva online", true, "Form", "StatGroup"],
  ["Un sitio web de portafolio para un estudio de fotografía", true, "Site", "StatGroup"],
  ["Una página web para mi panadería", true, "Site", "StatGroup"],
  ["Web de un restaurante con reservas", true, "Form", "StatGroup"],
  ["Panel de pedidos de una tienda online", false, "Heatmap", "Site"],
  ["Tickets de atención al cliente, con búsqueda y paginación", false, "Kanban", "Site"],
  ["Inventario y reposición", false, "ProgressList", "Site"],
  ["Embudo de ventas", false, "Kanban", "Site"],
  ["Métricas de suscripciones SaaS", false, "MonthGrid", "Site"],
];
for (const [q, site, must, mustNot] of CASES) { const t = types(q); ok(understand(q).site === site && t.has(must) && !t.has(mustNot), `${q} → ${site ? "sitio web" : "página de trabajo"} (${[...t].slice(0, 5).join(", ")})`); }
ok(understand("Un sitio web para una cafetería").heard.some((h) => /Cafetería/.test(h.value)), "the trade is heard and named in Spanish");
ok(understand("Web de un restaurante con reservas").heard.some((h) => /Reservar/.test(h.value)), "the goal is heard");
ok(!/[\u4e00-\u9fff]/.test(understand("Un sitio web para una cafetería").questions.map((x) => x.ask + x.why).join("")), "the questions are asked in Spanish");
ok(Object.keys(DICT.es).length > 2000, `Spanish dictionary has ${Object.keys(DICT.es).length} strings`);
if (failed) { console.log(`\n✗ ${failed} failed`); process.exit(1); }
console.log("\nSpanish requests: all passed");
