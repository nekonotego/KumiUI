/**
 * Run our probes and axe in a separate JavaScript world of the checked page (Chromium's isolated world, the same
 * thing browser extensions use). The page and the probes share the DOM, but not JavaScript: a page that replaced
 * getComputedStyle, Element.prototype.getBoundingClientRect, Array.prototype.push, JSON.stringify, Promise or
 * MutationObserver changed them in its own world only. Our code sees the browser's originals, so the page cannot
 * forge measurements or hide findings by patching the functions we call. What it can still do is change its own DOM
 * while it is being checked (that is the page as a visitor gets it).
 *
 * No node imports: the Worker runner can bundle this too.
 */

type Cdp = { send(method: string, params?: Record<string, unknown>): Promise<any> };
type Pg = {
  evaluate(expression: string): Promise<any>;
  addScriptTag(o: { content: string }): Promise<unknown>;
  context(): { newCDPSession(page: unknown): Promise<Cdp> };
};

const WORLD = "kumi-probe";

/**
 * Point the page's evaluate() and addScriptTag() at an isolated world. Returns false (and leaves the page as it was)
 * when the browser offers no such world, so the caller can say the result is less protected.
 */
export async function isolate(pg: Pg): Promise<boolean> {
  let cdp: Cdp;
  try { cdp = await pg.context().newCDPSession(pg); } catch { return false; }
  let ctx: number | null = null;
  const world = async (): Promise<number> => {
    const tree = await cdp.send("Page.getFrameTree");
    const r = await cdp.send("Page.createIsolatedWorld", { frameId: tree.frameTree.frame.id, worldName: WORLD, grantUniveralAccess: false });
    return r.executionContextId as number;
  };
  try { ctx = await world(); } catch { return false; }
  const run = async (expression: string): Promise<any> => {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const r = await cdp.send("Runtime.evaluate", { expression, contextId: ctx, awaitPromise: true, returnByValue: true, userGesture: true });
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description?.split("\n")[0] ?? r.exceptionDetails.text ?? "evaluation failed");
        return r.result?.value;
      } catch (e) {
        // the page navigated (a clicked link): its old world is gone, make a new one in the new document once
        if (attempt === 0 && /context|Execution context|not found|destroyed/i.test(String(e instanceof Error ? e.message : e))) { ctx = await world(); continue; }
        throw e;
      }
    }
  };
  Object.assign(pg, {
    evaluate: (expression: string) => run(expression),
    // a <script> tag would run in the page's world; ours is evaluated in the isolated one instead
    addScriptTag: async (o: { content: string }) => { await run(`${o.content}\n;void 0`); return null; },
    kumiIsolated: true,
  });
  return true;
}
