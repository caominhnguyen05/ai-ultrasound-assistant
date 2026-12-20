const INTERACTIVE =
  "input,textarea,select,button,a,audio,[contenteditable=''],[contenteditable='true']," +
  "[role='checkbox'],[role='combobox'],[role='button'],[role='textbox']";

export type KeyLike = {
  code: string;
  repeat: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  target: EventTarget | null;
};

/** True only for a plain, non-repeated Space press that is not aimed at a control. */
export function shouldToggleOnKey(e: KeyLike): boolean {
  if (e.code !== "Space" || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return false;
  const target = e.target;
  if (target instanceof Element && target.closest(INTERACTIVE)) return false;
  return true;
}
