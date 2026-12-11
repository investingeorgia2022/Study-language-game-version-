import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { fetchWeekly, type Weekly } from "./weekly.server";

export type { Aliyah, Weekly } from "./weekly.server";
/** This week's Torah portion split into its seven readings. `israel` picks the Israel or diaspora schedule. */
export const getWeekly = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ israel: z.boolean() }).parse(d))
  .handler(async ({ data }): Promise<Weekly> => fetchWeekly(!data.israel));
