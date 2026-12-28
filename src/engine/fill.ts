/**
 * One thing a website still lacks, given by the person on the page itself: it goes where the page made with it from the
 * start would have it, and everything already on the page (words changed by hand, style, order) stays as it is.
 * Pure: a page in, a page out; null when what was typed cannot be used (a phone without digits).
 */
import { compose } from "./compose";
import { parseOffers, placeholderTexts, tidyFacts, type FactKey, type Facts, type SitePlan } from "./intake";
import type { Spec, UIElement } from "./spec";

/** the parts that come after this one: in the style's own order when it has one (bento puts when-and-where first) */
const USUAL = ["photos", "team", "offers", "visit", "contact"];
const after = (id: string, plan?: SitePlan): string[] => { const own: string[] = plan?.order ?? [], order = [...own, ...USUAL.filter((x) => !own.includes(x))]; return order.slice(order.indexOf(id) + 1); };

export function fillGap(spec: Spec, asked: string, key: FactKey, typed: string, plan?: SitePlan): Spec | null {
  const given = tidyFacts({ [key]: key === "offers" ? parseOffers(typed) : typed.trim() } as Facts);
  if (given[key] == null) return null;
  const els: Record<string, UIElement> = { ...spec.elements };
  const find = (type: string) => Object.keys(els).find((k) => els[k].type === type);
  const set = (k: string | undefined, props: Record<string, unknown>) => { if (k) els[k] = { ...els[k], props: { ...els[k].props, ...props } }; };
  const site = find("Site"), hero = find("Hero"), foot = find("Footer"); if (!site) return null;
  const gap = new Set(placeholderTexts()), real = (v: unknown) => (typeof v === "string" && v && !gap.has(v) ? v : undefined);

  if (key === "name") {
    for (const [type, at] of [["Site", "product"], ["Hero", "title"], ["Band", "title"], ["Footer", "product"]] as const)
      for (const k of Object.keys(els)) if (els[k].type === type && !real(els[k].props[at])) set(k, { [at]: given.name });
    return { ...spec, elements: els };
  }
  if (key === "about") { if (!hero) return null; set(hero, { lead: given.about }); return { ...spec, elements: els }; }

  // the page as it would be with this one more fact: the new part, its place in the menu and the button come from there
  const loc = find("StoreLocation"), had = loc ? els[loc].props : {};
  const facts: Facts = { name: real(els[site].props.product), hours: real(had.hours), address: real(had.address), phone: real(had.phone), ...(key === "link" ? { goal: "get" as const } : {}), [key]: given[key] };
  const fresh = compose(asked, {}, { facts, plan }).spec.elements;
  const freshOf = (type: string) => Object.values(fresh).find((e) => e.type === type)?.props;
  const kids = [...els[site].children], idOf = (k: string) => (els[k].type === "Section" ? String(els[k].props.id ?? "") : els[k].type);
  const graft = (id: "features" | "offers" | "visit") => {
    const from = Object.keys(fresh).find((k) => fresh[k].type === "Section" && fresh[k].props.id === id); if (!from) return;
    let n = 1; while (Object.keys(els).some((k) => k.startsWith(`given${n}-`))) n++;
    const copy = (k: string): string => { const to = `given${n}-${k}`; els[to] = { ...fresh[k], children: (fresh[k].children ?? []).map(copy) }; return to; };
    const at = kids.findIndex((k) => [...after(id === "features" ? "offers" : id, plan), "Band", "Footer"].includes(idOf(k)));
    kids.splice(at < 0 ? kids.length : at, 0, copy(from));
  };
  if (key === "offers") {
    // cards asked for by number and still unwritten ("三个特性卡片") give way to what was given
    const cards = Object.keys(els).find((k) => els[k].type === "FeatureList" && [els[k].props.lead, ...((els[k].props.items ?? []) as unknown[])].some((x) => gap.has(String((x as { body?: string })?.body))));
    const list = freshOf("FeatureList"), written = list && !gap.has(String((list.lead as { body?: string })?.body)) ? { lead: list.lead, items: list.items } : null, prices = !!freshOf("PriceMenu");
    if (written && cards) set(cards, written); // in their own place: whatever stands beside them stays
    else if (written && prices) graft("features"); // told with both: what it does, then what it costs
    // a price list added by hand and still empty is filled, not doubled
    const empty = Object.keys(els).find((k) => els[k].type === "PriceMenu" && !((els[k].props.groups ?? []) as { items?: { name?: string }[] }[]).some((g) => (g.items ?? []).some((i) => real(i.name))));
    if (written && cards && !prices) { /* all of it is in the cards */ }
    else if (empty) { const list = written && prices ? given.offers!.filter((o) => o.price) : given.offers!, heads = [...new Set(list.map((o) => o.group ?? ""))]; set(empty, { groups: heads.map((g) => ({ name: g, items: list.filter((o) => (o.group ?? "") === g).map(({ name, price, note }) => ({ name, ...(price ? { price } : {}), ...(note ? { note } : {}) })) })) }); } else graft("offers");
  } else if (key === "hours" || key === "address" || key === "phone") {
    if (loc) set(loc, { [key]: given[key] }); else graft("visit");
    if (foot && key !== "hours" && !els[foot].props.note) set(foot, { note: freshOf("Footer")?.note });
  }
  els[site] = { ...els[site], children: kids };

  if (key === "link") {
    // the one thing this page is for: it takes the main button's place, here and in the bar
    const go = ((freshOf("Hero")?.actions ?? []) as { href?: string }[])[0], top = freshOf("Site"); if (!hero || !go || !top) return null;
    set(hero, { actions: [go, ...((els[hero].props.actions ?? []) as object[]).map((a) => ({ ...a, primary: false }))] }); set(site, { cta: top.cta, ctaHref: top.ctaHref });
    return { ...spec, elements: els };
  }

  // a button or a menu entry only when it leads somewhere on this page
  const ids = new Set(kids.map((k) => els[k].props.id).filter(Boolean)), leads = (h: unknown) => typeof h === "string" && (h.startsWith("#") ? ids.has(h.slice(1)) : true);
  type Act = { label: string; href?: string; primary?: boolean };
  const want = ((freshOf("Hero")?.actions ?? []) as Act[]).filter((a) => leads(a.href));
  if (hero) {
    const now = (els[hero].props.actions ?? []) as Act[], main = now.some((a) => a.primary), tel = now.some((a) => a.href?.startsWith("tel:"));
    set(hero, { actions: [...(main ? [] : want.filter((a) => a.primary)), ...now, ...(tel ? [] : want.filter((a) => a.href?.startsWith("tel:")))] });
  }
  const top = freshOf("Site") ?? {}, nav = ((els[site].props.nav ?? []) as { label: string; href?: string }[]).filter((n) => !n.href?.startsWith("#") || leads(n.href));
  set(site, {
    nav: [...nav, ...((top.nav ?? []) as { label: string; href?: string }[]).filter((n) => leads(n.href) && !nav.some((x) => x.href === n.href))].slice(0, 4),
    ...(!els[site].props.cta && leads(top.ctaHref) ? { cta: top.cta, ctaHref: top.ctaHref } : {}),
  });
  return { ...spec, elements: els };
}
