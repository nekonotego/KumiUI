/** things you press (press.ts, feel-frames.ts). Text fields answer with a caret, links with a new page: neither owes a press. */
export const PRESSABLE = 'button:not([disabled]), summary, [role=button], [role=tab], [role=switch], [role=checkbox], [role=radio], [role=option], [role=menuitem], label:has(> input[type=checkbox], > input[type=radio])';
