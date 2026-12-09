/** Browser side: the vite plugin turns KUMI_COMPONENTS into this virtual module (empty when not set). */
// @ts-expect-error virtual module provided by vite.config.ts
import { manifest, impls, label } from "virtual:kumi-custom";
import { registerCustom } from "./register";

export const customComponents: string[] = registerCustom(manifest, impls, label);
