/**
 * 数据: bring your own table. CSV / TSV / Excel (every sheet) / JSON, parsed in the browser — nothing is uploaded.
 * Each column is classified (date, money, status, person, category…), then every page pattern that fits
 * the data is offered; picking one builds the page and opens 定制.
 */
import { useEffect, useMemo, useState } from "react";
import { api, isDemo } from "../lib/api";
import { profileAll, type DatasetProfile, type Row } from "../engine/infer";
import { recipes } from "../engine/recipes";
import { Icon } from "../components/icons";
import { trIn } from "../i18n/ui";
const tr = trIn("views");

const KIND: Record<string, string> = { date: tr("日期"), currency: tr("金额"), number: tr("数字"), percent: tr("百分比"), status: tr("状态"), category: tr("分类"), person: tr("人"), text: tr("文字"), id: tr("编号") };

/** "¥1,234.5" / "12%" / "1 234" → number when the whole column reads as numbers */
function normalize(rows: Row[]): Row[] {
  if (!rows.length) return rows;
  const cols = Object.keys(rows[0]);
  const numeric = (v: unknown) => typeof v === "number" || (typeof v === "string" && /^\s*[-+]?[¥$€£]?\s*[\d,\s]+(\.\d+)?\s*%?\s*$/.test(v) && /\d/.test(v));
  const toNum = (v: unknown) => {
    if (typeof v === "number") return v;
    const s = String(v);
    const n = Number(s.replace(/[¥$€£,\s%]/g, ""));
    return s.includes("%") ? n / 100 : n;
  };
  const conv = new Set(cols.filter((c) => {
    const vs = rows.map((r) => r[c]).filter((v) => v !== null && v !== "" && v !== undefined);
    return vs.length > 0 && vs.filter(numeric).length / vs.length > 0.95;
  }));
  return rows.map((r) => {
    const o: Row = {};
    cols.forEach((c) => {
      const v = r[c];
      o[c] = v instanceof Date ? (v.getUTCHours() || v.getUTCMinutes() ? v.toISOString().slice(0, 16) : v.toISOString().slice(0, 10)) : conv.has(c) && v !== null && v !== "" ? toNum(v) : (v as Row[string]);
    });
    return o;
  });
}

const safeName = (s: string, i: number) => s.replace(/[^\p{L}\p{N}_-]+/gu, "_").replace(/^_+|_+$/g, "") || `sheet${i + 1}`;

async function parse(file: File): Promise<Record<string, Row[]>> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".json")) {
    const j = JSON.parse(await file.text());
    if (Array.isArray(j)) return { [safeName(file.name.replace(/\.json$/i, ""), 0)]: normalize(j) };
    return Object.fromEntries(Object.entries(j).filter(([, v]) => Array.isArray(v)).map(([k, v], i) => [safeName(k, i), normalize(v as Row[])]));
  }
  const XLSX = await import("xlsx");
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array", cellDates: true, codepage: 65001 });
  const out: Record<string, Row[]> = {};
  wb.SheetNames.forEach((sn, i) => {
    const rows = XLSX.utils.sheet_to_json<Row>(wb.Sheets[sn], { defval: null, raw: true });
    if (rows.length) out[safeName(wb.SheetNames.length === 1 ? file.name.replace(/\.[^.]+$/, "") : sn, i)] = normalize(rows);
  });
  return out;
}

export function ImportView(p: { current: string | null; datasets: Record<string, Row[]>; onLoad: (ds: Record<string, Row[]>, name: string) => void; onReset: () => void; onBuild: (recipeId: string, label: string, ds: Record<string, Row[]>) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [over, setOver] = useState(false);
  const profiles = useMemo(() => profileAll(p.datasets), [p.datasets]);
  const [conns, setConns] = useState<{ id: string; name: string; for: string; env: string[]; configured: boolean; planned: boolean }[]>([]);
  const [pulling, setPulling] = useState<string | null>(null);
  useEffect(() => {
    api<typeof conns>("/api/connectors", undefined, "GET").then(setConns).catch(() => setConns([]));
  }, []);
  const pull = async (id: string) => {
    setPulling(id);
    setErr("");
    try {
      const r = await api<{ name: string; datasets: Record<string, Row[]> }>(`/api/connectors/${id}/pull`, {});
      p.onLoad(r.datasets, r.name);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setPulling(null);
    }
  };
  const fits = useMemo(
    () =>
      recipes
        .filter((r) => !["landing", "onboarding", "studio", "global-site"].includes(r.id))
        .map((r) => {
          try {
            return r.select(profiles) ? r : null;
          } catch {
            return null;
          }
        })
        .filter((r): r is NonNullable<typeof r> => !!r),
    [profiles],
  );
  const load = async (f?: File | null) => {
    if (!f) return;
    setBusy(true);
    setErr("");
    try {
      const ds = await parse(f);
      if (!Object.keys(ds).length) throw new Error(tr("文件里没有读到表格。第一行需要是表头。"));
      p.onLoad(ds, f.name);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="im">
      <header className="st-h">
        <h2>{tr("连接你在用的系统")}</h2>
        <p>{tr("数据留在原来的系统里，组UI 在你自己的服务器上读取（密钥只放在 .env，不经过浏览器）。字段会按行业口径对齐，比如 Shopify 的退款和未付款订单不会算进销售额。")}</p>
      </header>
      <div className="im-conns">
        {conns.map((c) => (
          <article key={c.id} className="im-conn" data-on={c.configured || undefined} data-planned={c.planned || undefined}>
            <div className="im-conn-h">
              <b>{c.name}</b>
              <span className="im-conn-st">{c.planned ? tr("计划中") : c.configured ? tr("已配置") : tr("未配置")}</span>
            </div>
            <p>{c.for}</p>
            {c.configured ? (
              <button className="k-btn primary" disabled={pulling === c.id} onClick={() => pull(c.id)}>
                {pulling === c.id ? tr("正在读取…") : tr("读取数据")}
              </button>
            ) : c.planned ? null : (
              (c as any).generic ? (
                <p className="im-conn-env">
                  {isDemo() ? tr("在线演示没有后端。本地运行后，") : ""}{tr("把")}{" "}<code>kumi.sources.example.json</code>{" "}{tr("复制成")}{" "}<code>kumi.sources.json</code>{tr("，写上地址；密钥写成")}{" "}<code>{"${env:" + tr("名字") + "}"}</code>{tr("，值放")}{" "}<code>.env</code>{tr("。每个数据源会单独出现在这里。")}
                </p>
              ) : (
                <p className="im-conn-env">
                  {isDemo() ? tr("在线演示没有后端。本地运行 start-windows.bat 后，") : ""}{tr("在")}{" "}<code>.env</code>{" "}{tr("里填")}{" "}{c.env.map((e) => <code key={e}>{e}</code>)}{tr("，重启后这里会变成“已配置”。")}
                </p>
              )
            )}
          </article>
        ))}
      </div>
      {err ? <p className="im-err">{err}</p> : null}
      <div className="im-cur">
        <span>
          {tr("现在用的数据：")}<b>{p.current ?? tr("示例数据（11 张表）")}</b>
        </span>
        {p.current ? (
          <button className="k-btn ed-mini" onClick={p.onReset}>
            {tr("换回示例数据")}
          </button>
        ) : null}
      </div>

      <section className="im-fits">
        <h2>{tr("这些页面适合你的数据")}</h2>
        {fits.length ? (
          <div className="im-fit-list">
            {fits.map((r) => (
              <button key={r.id} className="im-fit" onClick={() => p.onBuild(r.id, r.label, p.datasets)}>
                <Icon name={r.icon} size={16} />
                <b>{r.label}</b>
                <small>{r.needsIntent ? tr("按需") : tr("推荐")}</small>
              </button>
            ))}
          </div>
        ) : (
          <p className="st-fx-empty">{tr("没有找到能直接套用的页面。通常是缺日期、金额或状态列；可以补一列，或者在编辑器里手动搭。")}</p>
        )}
      </section>

      <section className="im-tables">
        {profiles.slice(0, 12).map((d: DatasetProfile) => (
          <article key={d.name} className="im-table">
            <header>
              <b>{d.name}</b>
              <span className="num">{tr("{n} 行", { n: d.rows })}</span>
            </header>
            <ul>
              {d.fields.map((f) => (
                <li key={f.name}>
                  <span>{f.name}</span>
                  <i data-k={f.kind}>{KIND[f.kind] ?? f.kind}</i>
                </li>
              ))}
            </ul>
          </article>
        ))}
      </section>
      <details className="im-dev">
        <summary>{tr("开发试用：从文件导入（CSV / Excel / JSON）")}</summary>
        <p className="st-why">{tr("只用于试用和开发。真实使用请连接上面的系统，否则数据一过期页面就不对了。")}</p>
        <label
          className="im-drop"
          data-over={over || undefined}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            load(e.dataTransfer.files[0]);
          }}
        >
          <Icon name="cloud-upload" size={22} />
          <b>{busy ? tr("正在读取…") : tr("把文件拖到这里，或点击选择")}</b>
          <span>{tr(".csv .tsv .xlsx .xls .json · 第一行是表头 · 只在浏览器里解析")}</span>
          <input type="file" hidden accept=".csv,.tsv,.txt,.xlsx,.xls,.json" onChange={(e) => load(e.target.files?.[0])} />
        </label>
      </details>
    </div>
  );
}
