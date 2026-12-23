/**
 * What a downloaded page draws again with script: the component types listed here (src/live/entry.tsx holds the
 * component for each, and fails to compile when one is missing). A type belongs here when it takes plain settings
 * (no page state, no data source, no children) and has been tried in a downloaded file (scripts/test/export.test.mts).
 */
export const LIVE_TYPES = ["CouponCode", "SeatPrice", "Quantity"] as const;
export type LiveType = (typeof LIVE_TYPES)[number];
export const isLive = (type: string): type is LiveType => (LIVE_TYPES as readonly string[]).includes(type);

/** what the page brings for its script: its language, the strings its parts say in that language, each part's settings */
export type Payload = { lang: "zh" | "en" | "ja" | "es"; dict: Record<string, string>; islands: Record<string, { type: string; props: Record<string, unknown> }> };
/** the key a string is stored under: its group, a separator, the Chinese source */
export const dictKey = (group: string, zh: string) => `${group}\u0001${zh}`;
