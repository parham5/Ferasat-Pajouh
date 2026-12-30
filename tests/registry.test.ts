import { expect, test } from "vitest";
import "@/lib/api/register";
import { getRoutes, matchRoute } from "@/lib/api/core";

test("each API method and path resolves to exactly one registered handler", () => {
  const keys = new Set<string>();
  for (const def of getRoutes()) {
    const key = def.method + " " + def.path.replace(/:[^/]+/g, ":param");
    expect(keys.has(key), key).toBe(false);
    keys.add(key);
    expect(matchRoute(def.method, def.path.split("/"))?.def, key).toBe(def);
  }
  for (const name of ["consultation", "contact", "placement-appointment"]) {
    expect(matchRoute("POST", ["public", name])?.def.auth).toBe("public");
  }
});
