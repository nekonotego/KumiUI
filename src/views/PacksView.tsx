/** 模组：what is loaded, from where, under which license. */
import { listPacks } from "../kit";

export function PacksView() {
  const packs = listPacks();
  return (
    <div className="pk">
      <p className="pg-note">
        所有东西都是模组（pack）：组件、页面模式、检查规则、配色。内置模组随仓库开源；外部模组用 <code>registerPack()</code> 接入，在 <code>src/packs.ts</code> 里加一行 import 就生效。付费模组也是同一个接口，只是从私有源安装。
      </p>
      <div className="pk-grid">
        {packs.map((p) => (
          <div key={p.id} className="pk-card">
            <div className="pk-h">
              <b>{p.name}</b>
              <span className="num">{p.version}</span>
            </div>
            <div className="pk-tags">
              <span className="pg-chip">{p.builtin ? "内置" : "外部"}</span>
              <span className="pg-chip">{p.license}</span>
            </div>
            {p.description ? <p className="pg-note">{p.description}</p> : null}
            <dl className="k-kv">
              <dt>组件</dt>
              <dd className="num">{p.components.length}</dd>
              <dt>页面模式</dt>
              <dd className="num">{p.recipes.length}</dd>
              <dt>检查规则</dt>
              <dd className="num">{p.rules.length}</dd>
              <dt>配色</dt>
              <dd className="num">{p.palettes.length}</dd>
            </dl>
            <p className="pk-list">{[...p.components, ...p.recipes.map((r) => `模式:${r}`), ...p.rules, ...p.palettes.map((x) => `配色:${x}`)].join(" · ")}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
