/**
 * The script a downloaded page carries when it has parts that only work with script (a copy button, plus and minus,
 * a seat counter). The page is still whole without it: every such part is already drawn in the file as it stood
 * when it was downloaded. With script, each marked part (`.k-island[data-island]`, written by the registry) is drawn
 * again by the very component the app uses, from the settings the file brings (`#kumi-live`), so it answers a press
 * the way it does in the app. Nothing is fetched and nothing leaves the page.
 * Built by vite.live.ts into one string the download inlines; add a component here to make it live in downloads.
 */
import { Component, type ComponentType, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";
import { Accordion, CoverFlow, MotionRoot, PlanPicker } from "../components/motion";
import { ExpandGrid } from "../components/motion2";
import { FeatureTabs } from "../components/motion3";
import { CookieNotice, CouponCode, FilterGallery, SeatPrice } from "../components/forge1";
import { DeliveryCutoff, ProductHotspots, ProductZoom, SizePicker } from "../components/forge2";
import { ChoiceGroup, Quantity, RangeSlider, SearchBox, TagInput } from "../components/controls";
import { PasswordField } from "../components/controls3";
import { LIVE } from "./ui";
import { isLive, type LiveType } from "./parts";

const LIVE_PARTS: Record<LiveType, ComponentType<any>> = {
  CouponCode, SeatPrice, Quantity, ChoiceGroup, RangeSlider, SearchBox, TagInput, PasswordField, Accordion, CookieNotice, SizePicker, DeliveryCutoff,
  FilterGallery, ProductZoom, ProductHotspots, PlanPicker, FeatureTabs, CoverFlow, ExpandGrid,
};

/** a part that throws goes back to how the file drew it, instead of leaving a hole */
class Keep extends Component<{ html: string; el: HTMLElement; children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  componentDidCatch() { this.props.el.dataset.live = "failed"; }
  render() { return this.state.broken ? <div style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: this.props.html }} /> : this.props.children; }
}

/** a setting that points at a picture the file already draws (`kumi-img:<n>`, written by exportHtml) gets that picture */
const pictures = new Map([...document.querySelectorAll<HTMLImageElement>("img[data-kumi-img]")].map((img) => [img.dataset.kumiImg!, img.getAttribute("src") ?? ""]));
const withPictures = (v: unknown): unknown =>
  typeof v === "string" ? (v.startsWith("kumi-img:") ? pictures.get(v.slice(9)) ?? "" : v)
  : Array.isArray(v) ? v.map(withPictures)
  : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, withPictures(x)])) : v;

const spots = [...document.querySelectorAll<HTMLElement>(".k-island[data-island]")]
  .map((el) => ({ el, part: LIVE.islands[el.dataset.island ?? ""], html: el.innerHTML }))
  .filter((s) => s.part && isLive(s.part.type));
const theme = spots[0]?.el.closest<HTMLElement>(".k-theme");
if (theme) {
  // the root sits inside the theme (hidden) so the motion level it reads is the page's own
  const host = document.createElement("div"); host.hidden = true; theme.append(host);
  for (const s of spots) { s.el.textContent = ""; s.el.dataset.live = ""; }
  createRoot(host).render(
    <MotionRoot>
      {spots.map((s, i) => { const C = LIVE_PARTS[s.part.type as LiveType]; return createPortal(<Keep html={s.html} el={s.el}><C props={withPictures(s.part.props)} /></Keep>, s.el, String(i)); })}
    </MotionRoot>,
  );
}
