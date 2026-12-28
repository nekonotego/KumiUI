import { useEffect, useState, type RefObject } from "react";

/** The top bar wears the ground of the section `ref` is in while that section is under it; further down it goes back to paper. */
export function useBarGround(ref: RefObject<HTMLElement | null>, bg?: string, ink?: string) {
  const [top, setTop] = useState(true);
  useEffect(() => {
    const el = ref.current?.closest("section"); if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setTop(e.isIntersecting), { rootMargin: "0px 0px -80% 0px" }); io.observe(el); return () => io.disconnect();
  }, [ref]);
  useEffect(() => {
    if (!bg || !ink) return;
    const h = document.documentElement; h.style.setProperty("--top-bg", bg); h.style.setProperty("--top-ink", ink);
    return () => { h.style.removeProperty("--top-bg"); h.style.removeProperty("--top-ink"); };
  }, [bg, ink]);
  useEffect(() => {
    if (!top || !bg) return;
    const h = document.documentElement; h.dataset.topBar = ""; return () => { delete h.dataset.topBar; };
  }, [top, bg]);
}
