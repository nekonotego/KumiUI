/**
 * Acme Design System — an EXAMPLE of a customer's own component library (not part of KumiUI).
 * It has its own look (acme.css), its own prop names and its own docs. KumiUI never edits this code:
 * `npm run index-components -- examples/acme-ds` reads the exported components and their prop types,
 * and the agent, the editor, the checks and A2UI export can then use them like built-in components.
 */
import "./acme.css";

export type Tone = "neutral" | "positive" | "negative";

/**
 * A single KPI tile in Acme style.
 * @kumi group=data useWhen="one headline number with its change" avoidWhen="more than 4 numbers in a row"
 * @kumiExample {"label":"本周销售额","value":"¥182,400","delta":"+6.8%","tone":"positive"}
 */
export function AcmeMetric(props: {
  /** what the number is */
  label: string;
  /** already formatted, e.g. "¥12,400" */
  value: string;
  /** change vs. previous period, e.g. "+8.2%" */
  delta?: string;
  tone?: Tone;
}) {
  return (
    <div className="acme-metric" data-tone={props.tone ?? "neutral"}>
      <span className="acme-metric-label">{props.label}</span>
      <strong className="acme-metric-value">{props.value}</strong>
      {props.delta ? <span className="acme-metric-delta">{props.delta}</span> : null}
    </div>
  );
}

/**
 * Page-level notice bar.
 * @kumi group=feedback useWhen="something the reader must know before using the page" avoidWhen="marketing messages"
 * @kumiExample {"title":"新宿店周三盘点","body":"当天 14:00 后暂停收货","kind":"warning","action":"查看安排"}
 */
export function AcmeNotice(props: { title: string; body?: string; kind?: "info" | "warning" | "success"; action?: string }) {
  return (
    <div className="acme-notice" data-kind={props.kind ?? "info"} role={props.kind === "warning" ? "alert" : "status"}>
      <div>
        <b>{props.title}</b>
        {props.body ? <p>{props.body}</p> : null}
      </div>
      {props.action ? <button className="acme-btn">{props.action}</button> : null}
    </div>
  );
}

/**
 * A short list of people with role and status.
 * @kumi group=data useWhen="who is on a team, shift or deal" avoidWhen="more than 8 people (use a table)"
 * @kumiExample {"title":"今天在班","people":[{"name":"王敏","role":"店长","online":true},{"name":"陈杰","role":"收银"},{"name":"林夏","role":"仓库","online":true}]}
 */
export function AcmePeople(props: { title: string; people: { name: string; role: string; online?: boolean }[] }) {
  return (
    <section className="acme-card" aria-label={props.title}>
      <h3 className="acme-card-title">{props.title}</h3>
      <ul className="acme-people">
        {props.people.slice(0, 8).map((p) => (
          <li key={p.name}>
            <span className="acme-avatar" aria-hidden>{p.name.slice(0, 1)}</span>
            <span>
              <b>{p.name}</b>
              <small>{p.role}</small>
            </span>
            {/* deliberate a11y bug kept for the demo: aria-label on a role-less span. KumiUI's 无障碍检查 flags it in YOUR component too. */}
            <span className="acme-dot" data-on={p.online || undefined} aria-label={p.online ? "在线" : "离线"} />
          </li>
        ))}
      </ul>
    </section>
  );
}
