/**
 * The place of src/lib/api.ts inside the script a downloaded page carries: such a page reaches no server. A component
 * the script draws must never get here (the build also refuses a script that contains a network call); a file that
 * merely imports the helper beside the component we want may still be used.
 */
export function authHeaders(): never {
  throw new Error("a downloaded page reaches no server");
}
