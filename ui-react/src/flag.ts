/** Same preference family as hr_pal and hr_dens. Missing, or any value other than "1", leaves React unmounted. */
export const REACT_FLAG = "hr_react";

export function reactEnabledFrom(storage: Pick<Storage, "getItem"> | null): boolean {
  try {
    return storage?.getItem(REACT_FLAG) === "1";
  } catch {
    return false;
  }
}

export function reactEnabled(): boolean {
  try {
    const storage = "localStorage" in globalThis ? globalThis.localStorage : null;
    return reactEnabledFrom(storage);
  } catch {
    return false;
  }
}
