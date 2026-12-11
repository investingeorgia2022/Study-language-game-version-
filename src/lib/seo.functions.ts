import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { resolveSiteOrigin } from "./seo";

export const getSiteOrigin = createServerFn({ method: "GET" }).handler(async (): Promise<string> => {
  return resolveSiteOrigin(getRequest());
});
