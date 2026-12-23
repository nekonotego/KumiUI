/**
 * What a downloaded page draws again with script: the component types listed here (src/live/entry.tsx holds the
 * component for each, and fails to compile when one is missing). A type belongs here when it takes plain settings
 * (no page state, no data source, no children) and has been tried in a downloaded file (scripts/test/export.test.mts).
 * Gallery stays out too: in a file its pictures are simply shown as pictures (exportHtml), which is whole as it is, and
 * nearly every shop's page has one, so making it live would put the script into nearly every download.
 * Left out on purpose, because in a file their effect would be made up or lead nowhere: Rating's stars (nobody
 * receives the rating), Pagination (there is no next page), ProgressBar's retry (nothing is running), CodeInput
 * (nothing checks the code), Ticker (the prices are simulated), Upload, ConfirmAction, Menu, Sheet, Toast,
 * MentionInput, SwipeDeck and SortableList (what is chosen goes nowhere). Tabs, TabBar, Stepper and CompareSlider
 * cannot work this way: what they switch is other parts of the page, which a file draws once.
 */
export const LIVE_TYPES = [
  "CouponCode", "SeatPrice", "Quantity", "ChoiceGroup", "RangeSlider", "SearchBox", "TagInput", "PasswordField",
  "Accordion", "CookieNotice", "SizePicker", "DeliveryCutoff", "FilterGallery", "ProductZoom", "ProductHotspots", "PlanPicker", "FeatureTabs", "CoverFlow", "ExpandGrid",
] as const;
export type LiveType = (typeof LIVE_TYPES)[number];
export const isLive = (type: string): type is LiveType => (LIVE_TYPES as readonly string[]).includes(type);

/** what the page brings for its script: its language, the strings its parts say in that language, each part's settings */
export type Payload = { lang: "zh" | "en" | "ja" | "es"; dict: Record<string, string>; islands: Record<string, { type: string; props: Record<string, unknown> }>; /** the page state its parts read and write among themselves (which plan is picked): the `ui` branch only, never the page's data */ state: Record<string, unknown> };
/** the key a string is stored under: its group, a separator, the Chinese source */
export const dictKey = (group: string, zh: string) => `${group}\u0001${zh}`;
