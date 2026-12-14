import { Children, type ReactNode } from "react";
import { useStateBinding } from "@json-render/react";
import { Frame } from "./shared";
import { Icon } from "./icons";

type Ctx<P> = { props: P; children?: ReactNode };

export function Shell({ props, children }: Ctx<{ product: string; nav: { label: string; value: string; icon?: string | null }[] }>) {
  const [page, setPage] = useStateBinding<string>("/ui/page");
  const current = page ?? props.nav[0]?.value;
  return (
    <div className="k-shell">
      <aside className="k-side">
        <div className="k-product">{props.product}</div>
        <nav className="k-nav">
          {props.nav.map((n, _i) => (
            <button key={`${n.value}-${_i}`} aria-current={n.value === current ? "page" : undefined} onClick={() => setPage(n.value)}>
              <Icon name={n.icon} />
              {n.label}
            </button>
          ))}
        </nav>
      </aside>
      <main>{children}</main>
    </div>
  );
}

export function Page({ props, children }: Ctx<{ title: string; subtitle?: string | null; actions?: { label: string; primary?: boolean | null; icon?: string | null }[] | null }>) {
  return (
    <div className="k-page">
      <div className="k-page-band">
        <header className="k-page-head">
          <div>
            <h1 className="k-page-title">{props.title}</h1>
            {props.subtitle ? <p className="k-page-sub">{props.subtitle}</p> : null}
          </div>
          {props.actions?.length ? (
            <div className="k-actions">
              {props.actions.map((a, _i) => (
                <button key={`${a.label}-${_i}`} className={a.primary ? "k-btn primary" : "k-btn"}>
                  {a.icon ? <Icon name={a.icon} size={15} /> : null}
                  {a.label}
                </button>
              ))}
            </div>
          ) : null}
        </header>
      </div>
      <div className="k-page-body">{children}</div>
    </div>
  );
}

export function Row({ props, children }: Ctx<{ spans: number[] }>) {
  const kids = Children.toArray(children);
  return (
    <div className="k-row">
      {kids.map((c, i) => (
        <div key={i} style={{ gridColumn: `span ${props.spans[i] ?? 12} / span ${props.spans[i] ?? 12}`, minWidth: 0, display: "flex", flexDirection: "column" }}>
          {c}
        </div>
      ))}
    </div>
  );
}

export function Panel({ props, children }: Ctx<{ title: string; note?: string | null }>) {
  return (
    <Frame title={props.title} meta={props.note}>
      <div className="k-panel-body">{children}</div>
    </Frame>
  );
}
