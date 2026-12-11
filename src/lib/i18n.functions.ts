import { createServerFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";
import { LANG_COOKIE, isUiLang, type UiLang } from "./i18n";

/** Interface language chosen earlier, read from the cookie so the first render is already in it. */
export const getUiLang = createServerFn({ method: "GET" }).handler(async (): Promise<UiLang> => {
  const v = getCookie(LANG_COOKIE);
  return isUiLang(v) ? v : "ka";
});
