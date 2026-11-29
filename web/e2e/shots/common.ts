import { join } from "node:path";
import type { Page } from "@playwright/test";

export type Lang = "uk" | "en";

/** Where the site keeps its `lang` screenshot called `name`. */
export const shotPath = (lang: Lang, name: string) =>
  join(import.meta.dirname, "../../site/src/assets/shots", lang, `${name}.png`);

/**
 * The teacher API as `teacher`'s own session calls it: its session cookie
 * authorizes the calls.
 */
export function teacherApi(teacher: Page) {
  const origin = new URL(teacher.url()).origin;
  return async <T>(method: string, path: string, data?: unknown) => {
    const res = await teacher.request.fetch(origin + path, { method, data });
    if (!res.ok()) {
      throw new Error(`${method} ${path}: ${res.status()} ${await res.text()}`);
    }
    return (res.status() === 204 ? undefined : await res.json()) as T;
  };
}

/** Sets Klats' language, for the teacher app and for students who join after. */
export async function setLanguage(
  api: ReturnType<typeof teacherApi>,
  language: Lang,
) {
  // Every save sends the whole settings, and a data folder started with
  // -port has no saved port yet.
  const settings = await api<{ port: number }>("GET", "/api/settings");
  const network = await api<{ port: number }>("GET", "/api/network");
  await api("PUT", "/api/settings", {
    ...settings,
    port: settings.port || network.port,
    language,
  });
}
