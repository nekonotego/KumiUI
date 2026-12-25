/**
 * Components borrowed from Astryx (Meta, MIT) — https://github.com/facebook/astryx
 *
 * How the bridge works:
 *  - astryx.css + a theme.css are imported once (src/main.tsx)
 *  - the page root carries data-astryx-theme="stone" so Astryx's scoped styles apply
 *  - the active KumiUI palette writes Astryx's own tokens (--color-accent, --color-background-*, …)
 *    as INLINE variables on that same element, so they beat the theme file:
 *    Astryx components follow the same 60/30/10 roles as ours.
 *
 * Only a few are wrapped as catalog entries; the full Astryx index (174 components)
 * is dumped to vendor/astryx by scripts/astryx-sync.ts for when you want more.
 */
import { useStateBinding } from "@json-render/react";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { MetadataList, MetadataListItem } from "@astryxdesign/core/MetadataList";
import { DateRangeInput } from "@astryxdesign/core/DateRangeInput";
import { Frame } from "./shared";
import { trIn } from "../i18n/ui";
const tr = trIn("kit");

type Ctx<P> = { props: P };

export function AxEmptyState({ props }: Ctx<{ title: string; description?: string | null }>) {
  return (
    <section className="k-frame" style={{ padding: "var(--sp-6)" }}>
      <EmptyState title={props.title} description={props.description ?? undefined} />
    </section>
  );
}

export function AxSegmented({ props }: Ctx<{ label: string; items: { label: string; value: string }[]; statePath?: string | null }>) {
  const [v, setV] = useStateBinding<string>(props.statePath ?? "/ui/view");
  return (
    <div className="k-ax-seg">
    <SegmentedControl label={props.label} value={v ?? props.items[0]?.value ?? ""} onChange={setV}>
      {props.items.map((i, _i) => (
        <SegmentedControlItem key={`${i.value}-${_i}`} value={i.value} label={i.label} />
      ))}
    </SegmentedControl>
    </div>
  );
}

export function AxMetadata({ props }: Ctx<{ title: string; items: { label: string; value: string }[] }>) {
  return (
    <Frame title={props.title}>
      <MetadataList>
        {props.items.map((i, _i) => (
          <MetadataListItem key={`${i.label}-${_i}`} label={i.label}>
            {i.value}
          </MetadataListItem>
        ))}
      </MetadataList>
    </Frame>
  );
}

/** writes /ui/range = {start, end}; every data component filters by it (see useRows) */
export function AxDateRange({ props }: Ctx<{ label: string }>) {
  const [range, setRange] = useStateBinding<{ start: string; end: string } | null>("/ui/range");
  return (
    <DateRangeInput
      label={props.label}
      value={(range as any) ?? null}
      onChange={(v) => setRange(v ? { start: v.start, end: v.end } : null)}
      presets={[
        { label: tr("最近 7 天"), getRange: () => rel(7) },
        { label: tr("最近 30 天"), getRange: () => rel(30) },
      ] as any}
    />
  );
}
const rel = (days: number) => {
  const e = new Date();
  const s = new Date(Date.now() - (days - 1) * 864e5);
  return { start: s.toISOString().slice(0, 10), end: e.toISOString().slice(0, 10) };
};
