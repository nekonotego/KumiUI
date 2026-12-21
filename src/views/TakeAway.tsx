import { useEffect, useState } from "react";
import { trIn } from "../i18n/ui";
const tr = trIn("views");

/** For developers: the example sites as React code, one command each (public/r/, written by scripts/registry-build.mts). */
const REGISTRY = "https://raw.githubusercontent.com/nekonotego/KumiUI/main/public/r/";
export function TakeAway() {
  const [items, setItems] = useState<{ name: string; title: string }[]>([]);
  const [pick, setPick] = useState(""); const [copied, setCopied] = useState(false);
  useEffect(() => { fetch("./r/registry.json").then((r) => (r.ok ? r.json() : null)).then((j) => { const list = (j?.items ?? []).filter((x: { name?: string }) => typeof x.name === "string"); setItems(list); setPick(list[0]?.name ?? ""); }).catch(() => {}); }, []);
  if (!items.length) return null; // the list did not come with this copy of the app
  const cmd = `npx shadcn@latest add ${REGISTRY}${pick}.json`;
  return (
    <section className="start-take" aria-labelledby="start-take-h">
      <div>
        <h2 id="start-take-h">{tr("会写代码？把示例装进你自己的 React 项目")}</h2>
      </div>
      <div className="start-take-box">
        <label htmlFor="start-take-pick">{tr("哪个示例")}</label>
        <select id="start-take-pick" value={pick} onChange={(e) => { setPick(e.target.value); setCopied(false); }}>{items.map((i) => <option key={i.name} value={i.name}>{i.title}</option>)}</select>
        <pre tabIndex={0} role="region" aria-label={tr("安装命令")}><code>{cmd}</code></pre>
        <button type="button" className="k-btn" onClick={() => { void navigator.clipboard?.writeText(cmd).then(() => setCopied(true)).catch(() => {}); }}>{copied ? tr("已复制") : tr("复制命令")}</button>
      </div>
    </section>
  );
}
