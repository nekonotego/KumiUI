/**
 * One way to answer a complaint about a website and to say what was done, for the page view and for the home page's
 * "say what is wrong": what a visitor tries there is what their own page will do. The rules are in engine/siteRestyle.ts.
 */
import type { CSSProperties } from "react";
import { answerSite, type SiteAnswer, type SiteNow } from "../engine/siteRestyle";
import type { Complaint } from "../engine/vocab";
import type { Spec } from "../engine/spec";
import type { Trade } from "../theme/trades";
import { siteLook, styleById, styleOf, stylePalette } from "../theme/styles";
import { paletteById, paletteVars, type Palette } from "../theme/palettes";
import { paletteName } from "../theme/paletteNames";
import { surfaceVars } from "../theme/surface";
import { facesFor, typeById } from "../theme/type";
import { coloursFor } from "./LookSwitch";
import { isLatin, trIn, UI_LANG } from "../i18n/ui";
const tr = trIn("app");
const SEP = isLatin(UI_LANG) ? "; " : "；";

export type Worn = SiteNow & { type?: string };
export const answerFor = (said: readonly Complaint[], spec: Spec, type: string | undefined, trade: Trade | undefined, worn: readonly Worn[]): SiteAnswer =>
  answerSite(said, { ...siteLook(spec), style: styleOf(spec), type }, worn, (id) => !!trade && !!styleById(id)?.fits.includes(trade),
    { colours: (id) => coloursFor(id).at(-1)?.list.map((x) => x.id) ?? [], faces: facesFor(trade).map((t) => t.id) });

/** what was done, in the person's words; `press`: the buttons were given an answer to a press as well */
export function tellAnswer(a: SiteAnswer, said: readonly Complaint[], press = false): string {
  const heard = said.map((c) => tr(c.zh)).join(SEP), changed = a.done.length > 0 || press;
  const DID = { pack: tr("整个换成了“{name}”风格", { name: styleById(a.pack)?.name ?? "" }), colours: tr("配色换成了“{name}”", { name: a.look.colours ? paletteName(paletteById(a.look.colours)) : "" }), face: tr("名字和标题换了字体（{name}）", { name: a.look.face ? typeById(a.look.face).name : "" }), roomy: tr("每一块之间留宽了"), larger: tr("字放大了一号，浅色的字加深了") };
  const YOURS = { messy: tr("哪些内容可以删，得由你来定：在“编辑”里删掉不需要的区块。"), wordy: tr("哪些字可以删，得由你来定：先删重复的和解释一眼就能看懂的话。") };
  const again = a.done.some((k) => k === "pack" || k === "colours" || k === "face"); // these have a next one; more room and larger words do not
  return (changed ? tr("按“{heard}”改了：{list}。", { heard, list: [...a.done.map((k) => DID[k]), ...(press ? [tr("按钮按下去有回应了")] : [])].join(SEP) }) : a.left.length ? "" : tr("这一页的字已经放大过了。"))
    + a.left.map((k) => YOURS[k]).join("") + (again ? tr("还不对就再说一次，会换另一种。") : "") + (changed ? tr("说“改回去”可以撤销。") : "");
}

/** the variables a page that wears a pack is drawn with, its owner's colours and face included */
export function siteStyle(spec: Spec): { style: CSSProperties; type?: string; density: string } {
  const pack = styleById(styleOf(spec))!, look = siteLook(spec), own = stylePalette(pack), type = look.face ?? pack.type;
  const pal: Palette = { ...(look.colours ? paletteById(look.colours) : own), type, fonts: typeById(type).fonts } as Palette;
  return { style: { ...paletteVars(pal), ...surfaceVars(pack.material, pack.motion, pack.surface) } as CSSProperties, type, density: pack.density };
}
