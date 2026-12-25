/**
 * A person's own file, read as they wrote it: files as Excel really saves them in Japan, China and Spain, codes with a
 * leading zero, dates near midnight. Run in time zones on both sides of Greenwich (a date must not move by a day).
 * Then the same in a browser: the file becomes a page whose totals are the file's own (added up here another way), it
 * survives a reload, and a table too large to keep is said to be gone, never replaced by the sample's figures.
 *   npm run test:import   (needs the built app on :4173)
 */
import { execFileSync } from "node:child_process";
import * as X from "xlsx";
import { chromium } from "playwright-core";
import { findChrome } from "../../src/check/page/node";
import { readTables, ReadError } from "../../src/lib/readTable";

let fails = 0;
const ok = (c: boolean, m: string, got?: unknown) => { console.log(`${c ? "✓" : "✗"} ${m}${c ? "" : `: ${JSON.stringify(got)}`}`); if (!c) fails++; };
const buf = (s: string | Uint8Array): ArrayBuffer => { const u = typeof s === "string" ? new TextEncoder().encode(s) : s; return u.slice().buffer as ArrayBuffer; };
const enc = (s: string, to: string) => buf(execFileSync("iconv", ["-f", "UTF-8", "-t", to], { input: s }));
const read = async (n: string, b: ArrayBuffer | string) => { const r = await readTables(n, typeof b === "string" ? buf(b) : b); return { ...r, rows: Object.values(r.tables)[0] as Record<string, unknown>[] }; };
const refuses = (n: string, b: ArrayBuffer | string) => read(n, b).then(() => "read", (e) => (e instanceof ReadError ? e.code : `raw: ${e}`));

for (const tz of ["Asia/Tokyo", "America/Los_Angeles", "Pacific/Kiritimati"]) {
  process.env.TZ = tz;
  const wb = X.utils.book_new(), ws = X.utils.aoa_to_sheet([["日期", "时刻", "金额", "编码"], [46357, 46357.99, 1200, 123], [46387, 46387.5, 800, 45]]);
  for (const r of [2, 3]) { ws[`A${r}`].z = "yyyy/m/d"; ws[`B${r}`].z = "yyyy-mm-dd hh:mm"; ws[`D${r}`].z = "00000"; }
  X.utils.book_append_sheet(wb, ws, "销售 明细"); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([["a"], [1]]), "销售_明细");
  const r = await read("本.xlsx", X.write(wb, { type: "array", bookType: "xlsx" }));
  ok(r.rows[0]["日期"] === "2026-12-01" && r.rows[1]["日期"] === "2026-12-31" && r.rows[0]["时刻"] === "2026-12-01T23:45:36", `${tz}: an Excel date stays on its day`, r.rows);
  ok(r.rows[0]["编码"] === "00123" && r.rows[0]["金额"] === 1200, `${tz}: a code shown as 00123 keeps its zeros`, r.rows[0]);
  ok(Object.keys(r.tables).join() === "销售_明细,销售_明细_2", `${tz}: two sheets whose names read the same are both kept`, Object.keys(r.tables));
  const c = await read("a.csv", "日付,時刻\n2026/12/1,2026-12-31 23:30\n2026年12月31日,2026-01-01 00:10\n");
  ok(c.rows.map((x) => `${x["日付"]} ${x["時刻"]}`).join() === "2026-12-01 2026-12-31T23:30,2026-12-31 2026-01-01T00:10", `${tz}: a date in a CSV stays on its day`, c.rows);
}
const ja = "注文番号,顧客,金額,状態\n1,山田,1200,発送済\n2,佐藤,800,未発送\n3,ｽｽﾞｷ,300,発送済\n", zh = "订单号,客户,金额,状态\n1,张伟,1200,已发货\n2,李娜,800,待发货\n", es = "cliente;país;importe\nMuñoz;España;1.234,50\nNúñez;Perú;99,00\n";
for (const [what, b, k, v] of [["Shift_JIS (Japanese Excel)", enc(ja, "CP932"), "顧客", "山田"], ["GBK (Chinese Excel)", enc(zh, "GBK"), "客户", "张伟"], ["Windows-1252 (Spanish Excel)", enc(es, "WINDOWS-1252"), "cliente", "Muñoz"], ["Shift_JIS, katakana only", enc("メニュー,サイズ\nコーヒー,トール\nケーキ,ショート\n", "CP932"), "メニュー", "コーヒー"], ["Shift_JIS, much half-width katakana", enc("名前,商品\nｽｽﾞｷ,ｺｰﾋｰ\nﾀﾅｶ,ｹｰｷ\n", "CP932"), "名前", "ｽｽﾞｷ"], ["Shift_JIS, half-width only", enc("ｼｮｳﾋﾝ,ｶｽﾞ\nｽｽﾞｷ,ｺｰﾋｰ\nﾀﾅｶ,ｹｰｷ\n", "CP932"), "ｼｮｳﾋﾝ", "ｽｽﾞｷ"], ["Windows-1252 with euro signs and quotes", enc("cliente;país;importe;nota\nMuñoz;España;€1.234,50;“hoy” – sí\nNúñez;Perú;€99,00;l’hora…\n", "WINDOWS-1252"), "importe", 1234.5], ["Windows-1252, only signs", enc("item,price\nTea – hot,€5\nCafé,€6\n", "WINDOWS-1252"), "price", 5], ["Shift_JIS, kanji names", enc("氏名,住所\n田中太郎,東京都\n表参道,十日町\n", "CP932"), "氏名", "田中太郎"], ["GBK, short", enc("名称\n咖啡\n", "GBK"), "名称", "咖啡"], ["GBK, a name with a rare character", enc("姓名,城市\n朱镕,上海\n陶喆,北京\n", "GBK"), "姓名", "朱镕"], ["UTF-8", buf(ja), "顧客", "山田"], ["UTF-8 with a mark", buf("\ufeff" + ja), "注文番号", 1], ["UTF-16", buf(new Uint8Array([0xff, 0xfe, ...new Uint8Array(enc(ja, "UTF-16LE"))])), "顧客", "山田"]] as const) {
  const r = await read("t.csv", b); const guessed = r.notes.some((n) => n.kind === "encoding"); ok(r.rows[0][k] === v && guessed === !what.startsWith("UTF"), `${what} is read${guessed ? ", and the guess is said" : ""}`, [r.rows[0], r.notes]);
}
{ const r = await read("t.csv", enc(es, "WINDOWS-1252")); ok(r.rows[0].importe === 1234.5 && r.rows[1].importe === 99, "1.234,50 and 99,00 are 1234.5 and 99, not 9900", r.rows); }
{ const r = await read("t.csv", "电话,邮编,金额,折扣,差额,运单\n0312345678,0600001,\"¥1,200\",10%,\"(1,200)\",1234567890123456789\n0901234567,1500001,¥800,5%,-300,1234567890123456780\n");
  ok(r.rows[0]["电话"] === "0312345678" && r.rows[1]["邮编"] === "1500001" && r.rows[0]["运单"] === "1234567890123456789", "phone, postcode and parcel numbers stay as written", r.rows[0]);
  ok(r.rows[0]["金额"] === 1200 && r.rows[0]["折扣"] === 0.1 && r.rows[0]["差额"] === -1200 && r.rows[1]["差额"] === -300, "money, percent and both ways of writing a minus are numbers", r.rows); }
{ const r = await read("t.csv", "d\n03/04/2026\n05/06/2026\n"), s = await read("t.csv", "d\n03/04/2026\n25/06/2026\n"), u = await read("t.csv", "d\n03/04/2026\n06/25/2026\n");
  ok(r.rows[0].d === "03/04/2026" && r.notes[0]?.kind === "ambiguous-date", "a day and month that read two ways are left alone, and it is said", r); ok(s.rows[0].d === "2026-04-03" && u.rows[0].d === "2026-03-04", "one date that settles it settles the column", [s.rows, u.rows]); }
{ const r = await read("t.csv", "n\n" + Array.from({ length: 39 }, (_, i) => i).join("\n") + "\nabout 5\n"), s = await read("t.csv", "n,m\n1,x\n-,y\nN/A,z\n");
  ok(r.rows[39].n === null && r.notes[0]?.kind === "unread-number" && s.rows[1].n === null && !s.notes.length, "a cell that is no number is empty and counted, a dash is simply empty", [r.rows[39], r.notes, s]); }
{ const r = await read("t.csv", "名称,金额,金额,,__proto__\na,1,2,3,4\n"); ok(Object.keys(r.rows[0]).join() === "名称,金额,金额 2,#4,proto", "repeated, missing and dangerous headings get names of their own", r.rows[0]); }
{ const r = await read("t.json", JSON.stringify([{ a: 1 }, { a: 2, b: "x", who: { name: "y" }, tags: ["p", "q"] }])); ok(r.rows[1].b === "x" && r.rows[1]["who.name"] === "y" && r.rows[1].tags === "p, q" && r.rows[0].b === null, "JSON: a field only later rows have, nesting and lists", r.rows); }
{ const r = await read("t.json", JSON.stringify([{ t: "2026-12-31T23:59:01.125Z" }, { t: "2026-12-31T23:59:59.875Z" }])), m = await read("t.json", JSON.stringify([{ t: "2026-12-31T23:59:01Z" }, { t: "2026-12-31T23:59:01+09:00" }]));
  ok(r.rows[0].t === "2026-12-31T23:59:01.125" && r.rows[1].t === "2026-12-31T23:59:59.875" && m.rows[1].t === "2026-12-31T23:59:01+09:00", "seconds are kept, and times from different zones are left as written", [r.rows, m.rows]); }
{ const r = await read("t.json", '[{"a.b":1,"a":{"b":2}},{"a":{"b":3}}]'); ok(JSON.stringify(r.rows) === '[{"a.b":1,"a.b 2":2},{"a.b":null,"a.b 2":3}]', "JSON: a field named like a nested one does not replace it", r.rows); }
{ const r = await read("t.json", '[{"v":[1,2],"w":["1","234"]},{"v":[3,4],"w":["5","678"]}]'); ok(r.rows[0].v === "1, 2" && r.rows[1].w === "5, 678", "JSON: a list of numbers stays a list", r.rows); }
{ const r = await read("t.csv", "a;b;c\n1 234;090 123 456;,5\n12 345 678;080 123 456;1,5\n"); ok(r.rows[1].a === 12345678 && r.rows[0].b === "090 123 456" && r.rows[0].c === 0.5, "spaces between thousands are read, spaced phone numbers are left", r.rows); }
{ const r = await read("t.csv", "name\n" + "x\n".repeat(60) + "late,must keep\n\n"), j = await read("t.json", '[{"a":1},{"a":null},{"a":2}]'); ok(r.rows.length === 61 && r.rows[60]["#2"] === "must keep" && j.rows.length === 3, "a column that starts late and an empty JSON record are kept", [r.rows.at(-1), j.rows]); }
{ const r = await read("t.json", JSON.stringify([{ n: "9'007'199'254'740'993", d: "0.12345678901234567" }, { n: "9'007'199'254'740'992", d: "2.5" }])); ok(r.rows[0].n !== r.rows[1].n && r.rows[1].d === 2.5, "two long numbers written with separators do not become one", r.rows); }
for (const [vs, want] of [[["1.234,567", "2.345,678"], [1234.567, 2345.678]], [["1.234.567", "89"], [1234567, 89]], [["0,125", "3,5"], [0.125, 3.5]], [["1,234,567.891", "2"], [1234567.891, 2]], [["1,234", "5,678"], [1234, 5678]], [["1.234,50", "1,234.50"], ["1.234,50", "1,234.50"]]] as const) {
  const r = await read("t.json", JSON.stringify(vs.map((n) => ({ n })))); ok(r.rows.map((x) => x.n).join("|") === want.join("|"), `${vs.join(" and ")} → ${want.join(", ")}`, r); }
{ const got = [await refuses("a.json", "{oops"), await refuses("a.xlsx", "not a zip"), await refuses("a.xlsx", buf(new Uint8Array([0x50, 0x4b, 3, 4, 9, 9]))), await refuses("a.csv", ""), await refuses("a.csv", "a,b\n"), await refuses("a.json", "[1,2]"), await refuses("a.pdf", "x")];
  ok(got.join() === "json,excel,excel,empty,empty,empty,type", "what cannot be read is refused for a reason the page can put in words", got); }
{ const t = Date.now(), r = await read("t.csv", "日期,金额,客户\n" + Array.from({ length: 100_000 }, (_, i) => `2026-12-${String(i % 28 + 1).padStart(2, "0")},${i},c${i}`).join("\n")); ok(r.rows.length === 100_000 && Date.now() - t < 6000, `100,000 rows in ${Date.now() - t} ms`); }
// only what adds up is added up
{
  await import("../../src/packs"); const { compose } = await import("../../src/engine/compose");
  const how = (name: string) => { const sp = compose("t", { t: [{ [name]: 100 }, { [name]: 200 }] }, { only: "any-table" }).spec; const it = (Object.values(sp.elements).find((e) => e.type === "StatGroup")!.props.items as { field?: string; agg: string }[]).find((x) => x.field === name); return it?.agg ?? "left out"; };
  const want: Record<string, string> = { storage_cost: "sum", brokerage_fee: "sum", 金额: "sum", total_amount: "sum", quantity: "sum", 数量: "sum", unitPrice: "avg", unit_price: "avg", unit_cost: "avg", costPerUnit: "avg", cost_per_unit: "avg", 平均金额: "avg", operating_cost: "sum", 每日金额: "avg", 单价: "avg", Age: "avg", 年龄: "avg", discount: "avg", account_level: "avg", score: "avg" };
  const got = Object.fromEntries(Object.keys(want).map((k) => [k, how(k)])); ok(JSON.stringify(got) === JSON.stringify(want), "costs and quantities are added up, prices, ages and scores averaged", got);
}
// in a browser
{
  const b = await chromium.launch({ executablePath: findChrome(), args: ["--no-sandbox"] });
  const file = (name: string, text: string) => ({ name, mimeType: "text/csv", buffer: Buffer.from(text) });
  const kinds = ["官网", "天猫", "门店"]; let total = 0; const by: Record<string, number> = {};
  const sales = "下单日期,客户,渠道,数量,单价,金额,状态,电话\n" + Array.from({ length: 120 }, (_, i) => { const q = i % 5 + 1, u = [120, 80, 300][i % 3], k = kinds[i % 7 % 3]; total += q * u; by[k] = (by[k] ?? 0) + q * u; return `2026/${i % 2 ? 11 : 12}/${i % 28 + 1},客户${i % 37},${k},${q},${u},"$${(q * u).toLocaleString("en-US")}",${["完成", "取消"][i % 2]},090${12345678 + i}`; }).join("\n");
  for (const [who, width, phone] of [["computer", 1280, false], ["phone", 390, true]] as const) {
    const c = await b.newContext({ viewport: { width, height: 844 }, isMobile: phone, hasTouch: phone, timezoneId: "Asia/Tokyo" }), p = await c.newPage(), errors: string[] = []; p.on("pageerror", (e) => errors.push(e.message));
    const said = async () => (await p.locator("#main").innerText()).replace(/\s+/g, " ");
    await p.goto("http://127.0.0.1:4173/?lang=zh&view=import");
    await p.locator(".im-drop input").setInputFiles(file("orders.csv", sales)); await p.locator(".im-table .k-btn").first().waitFor();
    const fits = (await p.locator(".im-fit").allInnerTexts()).join(); ok(!/登录|找不到|博客|购物车/.test(fits), `${who}: only pages that use the data are said to fit it`, fits);
    await p.locator(".im-table .k-btn").first().click(); await p.locator(".k-stat").first().waitFor(); await p.waitForTimeout(1200);
    const good = (t: string) => t.includes(`金额合计 ${total.toLocaleString("en-US")}`) && kinds.every((k) => t.includes(by[k].toLocaleString("en-US"))) && t.includes("09012345704") && !/[¥$]/.test(t) && t.includes("orders.csv");
    const first = await said(); ok(good(first), `${who}: the page's totals are the file's, with no currency sign it did not say`, first.slice(0, 500));
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${who}: nothing scrolls sideways`);
    await p.reload(); await p.locator(".k-stat").first().waitFor(); await p.waitForTimeout(1200); const again = await said(); ok(good(again), `${who}: a reload keeps the page and its figures`, again.slice(0, 500));
    if (!phone) {
      await p.goto("http://127.0.0.1:4173/?lang=zh&view=import");
      const say = async (n: string, t: string) => { await p.locator(".im-drop input").setInputFiles(file(n, t)); await p.waitForTimeout(500); return (await p.locator(".im-err").allInnerTexts()).join(); };
      const words = [await say("a.json", "{oops"), await say("a.xlsx", "no"), await say("a.csv", "a,b\n")]; ok(words.every((w) => /[一-龥]/.test(w) && !/JSON at|token|property/.test(w)), "a file that cannot be read is refused in plain words", words);
      await p.locator(".im-drop input").setInputFiles(file("d.csv", "日期,金额\n03/04/2026,1\n05/06/2026,2\n")); await p.locator(".im-notes").waitFor(); ok((await p.locator(".im-notes").innerText()).includes("分不清"), "a date that reads two ways is mentioned on the page");
      // tables named by year: the one asked for is the one shown (an object lists 2025 before 2026 whatever the order)
      await p.locator(".im-drop input").setInputFiles(file("y.json", JSON.stringify({ 2026: [{ 金额: 41 }, { 金额: 42 }], 2025: [{ 金额: 7 }, { 金额: 8 }] }))); await p.locator(".im-table", { hasText: "2026" }).locator(".k-btn").click(); await p.locator(".k-stat").first().waitFor(); await p.waitForTimeout(1000);
      const y = await said(); ok(y.includes("金额合计 83") && !y.includes("金额合计 15"), "the table pressed is the table shown, also when tables are named by year", y.slice(0, 300)); await p.goto("http://127.0.0.1:4173/?lang=zh&view=import");
      // named like the sample's own table: after the reload the sample's figures must not stand in for it
      await p.locator(".im-drop input").setInputFiles(file("orders.csv", "日期,金额,备注\n" + Array.from({ length: 60_000 }, (_, i) => `2026-12-${String(i % 28 + 1).padStart(2, "0")},${i},${"长".repeat(60)}${i}`).join("\n")));
      await p.locator(".im-cur b", { hasText: "orders.csv" }).waitFor(); await p.waitForTimeout(500); const t = Date.now(); await p.locator(".im-table .k-btn").first().click(); await p.locator(".k-stat").first().waitFor({ timeout: 60_000 }); console.log(`  (60,000 rows on a page after ${Date.now() - t} ms)`);
      await p.waitForTimeout(1500); await p.reload(); await p.waitForTimeout(1800); const lost = (await p.locator("body").innerText()).replace(/\s+/g, " ");
      ok(lost.includes("刷新后没有留下") && !/1,799,970,000|示例数据，连上/.test(lost) && !/天猫|SO-/.test(lost), "a table too large to keep is said to be gone, and no sample figures stand in for it", lost.slice(0, 700));
    }
    ok(errors.length === 0, `${who}: no error on the way`, errors); await c.close();
  }
  await b.close();
}
console.log(fails ? `✗ import: ${fails} failed` : "✓ import: all passed"); process.exit(fails ? 1 : 0);
