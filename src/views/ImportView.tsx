/**
 * 数据: bring your own table. CSV / TSV / Excel (every sheet) / JSON, parsed in the browser — nothing is uploaded.
 * Each column is classified (date, money, status, person, category…), then every page pattern that fits
 * the data is offered; picking one builds the page and opens 定制.
 */
import { useEffect, useMemo, useState } from "react";
import { api, isDemo } from "../lib/api";
import { profileAll, type DatasetProfile, type Row } from "../engine/infer";
import { recipes } from "../engine/recipes";
import { readTables, ReadError, type Encoding, type Note, type TableError } from "../lib/readTable";
import { Icon } from "../components/icons";
import { trIn } from "../i18n/ui";
const tr = trIn("views");

const KIND: Record<string, string> = { date: tr("日期"), currency: tr("金额"), number: tr("数字"), percent: tr("百分比"), status: tr("状态"), category: tr("分类"), person: tr("人"), text: tr("文字"), id: tr("编号") };

const REFUSED: Record<TableError, string> = {
  type: tr("只能读 .csv、.tsv、.txt、.xlsx、.xls 和 .json。"),
  json: tr("这个 JSON 文件的格式不对，读不了。"),
  excel: tr("这不是能读的 Excel 文件：可能坏了，或者只是改了后缀名。用 Excel 打开再另存一次试试。"),
  locked: tr("这个 Excel 文件有密码。去掉密码再导入。"),
  empty: tr("文件里没有读到表格。第一行需要是表头。"),
};
const LETTERS: Partial<Record<Encoding, string>> = { shift_jis: tr("日文（Shift_JIS）"), gb18030: tr("中文（GBK）"), "windows-1252": tr("西欧文字（Windows-1252）") };
const noteText = (n: Note) => n.kind === "encoding"
  ? tr("这个文件没写明编码，按{letters}读的。如果字不对，在 Excel 里另存为“CSV UTF-8”再导入。", { letters: LETTERS[n.as] ?? n.as })
  : n.kind === "mixed-number"
  ? tr("“{table}”的“{column}”里小数点和逗号的写法互相矛盾，按原样留着，不当数字用。", { table: n.table, column: n.column })
  : n.kind === "ambiguous-date"
  ? tr("“{table}”的“{column}”分不清哪个是日、哪个是月，按原样留着，不当日期用。改成 2026-12-31 这种写法再导入就能用。", { table: n.table, column: n.column })
  : tr("“{table}”的“{column}”有 {n} 格读不出数字（例如“{sample}”），当作空的。", { table: n.table, column: n.column, n: n.count, sample: n.sample });

export function ImportView(p: { current: string | null; datasets: Record<string, Row[]>; onLoad: (ds: Record<string, Row[]>, name: string) => void; onReset: () => void; onBuild: (recipeId: string, label: string, ds: Record<string, Row[]>) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [notes, setNotes] = useState<Note[]>([]);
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
        .filter((r) => r.id !== "any-table" && r.select([]) === null) // a page that can be made from no data at all (a sign-in, a 404) does not "fit" this data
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
      const r = await readTables(f.name, await f.arrayBuffer());
      setNotes(r.notes);
      p.onLoad(r.tables, f.name);
    } catch (e) {
      setErr(e instanceof ReadError ? REFUSED[e.code] : (e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="im">
      <div className="im-top">
        <section>
          <h2>{tr("用你自己的表格")}</h2>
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
          <b>{busy ? tr("正在读取…") : tr("把文件拖到这里，或选择文件")}</b>
          <span>{tr(".csv .tsv .xlsx .xls .json · 第一行是表头 · 只在浏览器里解析")}</span>
          <input type="file" hidden accept=".csv,.tsv,.txt,.xlsx,.xls,.json" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void load(f); /* the same file, corrected, can be chosen again */ }} />
        </label>
      {err ? <p className="im-err" role="alert">{err}</p> : null}
      {p.current && notes.length ? <ul className="im-notes" role="status">{notes.slice(0, 8).map((n, i) => <li key={i}>{noteText(n)}</li>)}</ul> : null}
        </section>
      <section className="im-fits">
        <h2>{tr("这些页面适合你的数据")}</h2>
        {fits.length ? (
          <div className="im-fit-list">
            {[...fits].sort((a, b) => Number(!!a.needsIntent) - Number(!!b.needsIntent)).map((r) => (/* the closest fits first: the order says it, not a label on each */
              <button key={r.id} className="im-fit" onClick={() => p.onBuild(r.id, r.label, p.datasets)}>
                <Icon name={r.icon} size={16} />
                <b>{r.label}</b>
              </button>
            ))}
          </div>
        ) : (
          <p className="pg-note">{tr("没有现成的场景正好配这份数据。下面每张表都可以直接做成一页。")}</p>
        )}
      </section>
      </div>
      {p.current ? (
        <div className="im-cur">
          <span>{tr("现在用的数据：")}<b>{p.current}</b></span>
          <button className="k-btn ed-mini" onClick={p.onReset}>{tr("换回示例数据")}</button>
        </div>
      ) : null}

      {/* the example tables are not what anyone came for: they open when asked */}
      <details className="im-own" key={p.current ?? ""} open={!!p.current || undefined}>
      <summary hidden={!!p.current}>{tr("现在用的是示例数据：看里面有什么")}</summary>
      <div className="im-tables">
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
            {p.current ? <button type="button" className="k-btn" onClick={() => p.onBuild("any-table", d.name, { [d.name]: p.datasets[d.name] })}>{tr("看这张表")}</button> : null}
          </article>
        ))}
      </div>
      </details>
      <details className="im-dev" open={conns.some((c) => c.configured) || undefined}>
        <summary>{tr("连接你在用的系统")}</summary>
        <p>{tr("数据留在原来的系统里，组UI 在你自己的服务器上读取（密钥只放在 .env，不经过浏览器）。字段会按行业口径对齐，比如 Shopify 的退款和未付款订单不会算进销售额。")}</p>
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
      </details>
    </div>
  );
}
