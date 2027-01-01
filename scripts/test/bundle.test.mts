// The shop-page skill's packer: one file keeps only the largest picture of a srcset, and leaves alone what it cannot tell.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

let failed = 0;
const ok = (c: boolean, name: string) => { console.log(`${c ? "✓" : "✗"} ${name}`); if (!c) failed++; };
const dir = mkdtempSync(join(tmpdir(), "bundle-"));
const pack = (html: string) => {
  writeFileSync(join(dir, "page.html"), html);
  const r = spawnSync("node", ["skills/shop-page/scripts/bundle.mjs", dir, join(dir, "out.html")], { encoding: "utf8" });
  return { status: r.status, said: r.stderr, out: readFileSync(join(dir, "out.html"), "utf8") };
};
for (const n of ["s", "m", "l"]) writeFileSync(join(dir, `${n}.png`), n);
const data = (n: string) => `data:image/png;base64,${Buffer.from(n).toString("base64")}`;

const w = pack(`<img alt="a > b" src="s.png" srcset="m.png 960w, l.png 1600w,s.png 480w" sizes="100vw">`);
ok(w.status === 0 && w.out === `<img alt="a > b" src="${data("s")}" srcset="${data("l")} 1600w" sizes="100vw">`, "widths: only the largest stays, with its width, sizes and src");
const x = pack(`<picture><source media="(max-width: 600px)" srcset='s.png, m.png 2x'><img src="l.png" srcset="m.png 1x,l.png 2x"></picture>`);
ok(x.status === 0 && x.out === `<picture><source media="(max-width: 600px)" srcset='${data("m")} 2x'><img src="${data("l")}" srcset="${data("l")} 2x"></picture>`, "densities: each source and img keeps its own largest");
const far = pack(`<img srcset="s.png 480w, https://example.com/l.png 960w"><div data-srcset="s.png 1x, l.png 2x"></div>`);
ok(far.out === `<img srcset="${data("s")} 480w, https://example.com/l.png 960w"><div data-srcset="${data("s")} 1x, ${data("l")} 2x"></div>`, "a list with an address elsewhere, and other attributes, are left as written");
const alt = pack(`<img alt="write srcset='x 1x, y 2x' here" srcset="s.png 480w, l.png 960w">`);
ok(alt.out === `<img alt="write srcset='x 1x, y 2x' here" srcset="${data("l")} 960w">`, "the word srcset inside alt is text, and the real srcset after it is still cut down");
for (const bad of ["960.5w", "0w", "1.2.3x"]) {
  const first = bad.endsWith("w") ? "480w" : "1x";
  const o = pack(`<img srcset="s.png ${first}, l.png ${bad}">`).out;
  ok(o === `<img srcset="${data("s")} ${first}, ${data("l")} ${bad}">`, `a list with the invalid ${bad} is left whole`);
}
// HTML splits on ASCII spaces only: a no-break or other Unicode space is part of the descriptor, which makes it invalid
for (const sp of ["\u00a0", "\u3000", "\u2003", "\v"]) {
  const o = pack(`<img srcset="s.png 480w, l.png 960w${sp}">`).out;
  ok(o === `<img srcset="${data("s")} 480w, ${data("l")} 960w${sp}">`, `a width followed by U+${sp.charCodeAt(0).toString(16).padStart(4, "0")} is left whole`);
}
const tabs = pack(`<img\tsrcset\n=\f"\r\ns.png\t480w,\nl.png\f960w\r">`).out;
ok(tabs === `<img\tsrcset\n=\f"${data("l")} 960w">`, "every ASCII space still separates");
const gone = pack(`<img srcset="s.png 480w, gone.png 960w">`);
ok(gone.status === 1 && gone.said.includes("gone.png"), "the largest one missing is still said");

// the smaller ones go only when the largest can go in: otherwise they are all that still shows
writeFileSync(join(dir, "big"), "big");
writeFileSync(join(dir, "big(1).png"), "big");
for (const top of ["big", "big(1).png", "gone.png"]) {
  const o = pack(`<img src="s.png" srcset="s.png 480w, ${top} 960w">`).out;
  ok(o === `<img src="${data("s")}" srcset="${data("s")} 480w, ${top} 960w">`, `a list whose largest is ${top}, which cannot go in, is left whole`);
}
writeFileSync(join(dir, "l 2.PNG"), "l2");
const named = pack(`<img srcset="s.png 1x, l%202.PNG?v=3#a 2x">`).out;
ok(named === `<img srcset="${data("l2")}#a 2x">`, "an escaped name with ?v= still goes in, so it is still cut down");

rmSync(dir, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
