/**
 * Page state for the script a downloaded page carries. The build puts this file in the place of @json-render/react:
 * that package, and even its store alone, brings the renderer's schema library along (80 to 100 KB) for what is two
 * hooks over one object here. State starts from the `ui` branch the file brings and is shared by every part the
 * script draws. Paths are JSON Pointers ("/ui/plan"), as in the app. Only the hooks components use are here; a
 * component that needs another one fails the build instead of running half-wired.
 */
import { useSyncExternalStore } from "react";
import { LIVE } from "./ui";

type Model = Record<string, unknown>;
let model: Model = LIVE.state;
const listeners = new Set<() => void>();
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
const keys = (path: string) => path.split("/").slice(1).map((k) => k.replace(/~1/g, "/").replace(/~0/g, "~"));
const read = (path: string): unknown => keys(path).reduce<unknown>((at, k) => (at && typeof at === "object" ? (at as Model)[k] : undefined), model);
/** a new object along the path, so whoever reads a branch sees that it changed */
const written = (at: unknown, ks: string[], value: unknown): unknown =>
  ks.length ? { ...(at && typeof at === "object" ? (at as Model) : {}), [ks[0]]: written(at && typeof at === "object" ? (at as Model)[ks[0]] : undefined, ks.slice(1), value) } : value;
const write = (path: string, value: unknown) => { if (read(path) === value) return; model = written(model, keys(path), value) as Model; listeners.forEach((f) => f()); };

export function useStateValue<T>(path: string): T | undefined {
  return useSyncExternalStore(subscribe, () => read(path) as T | undefined);
}
export function useStateBinding<T>(path: string): [T | undefined, (value: T) => void] {
  return [useStateValue<T>(path), (value) => write(path, value)];
}
