import { expect, it } from "vitest";
import { validate, describe, enumerateRuntimeAllowedClasses } from "../src/index.js";

it.each(["min-w-0", "min-h-0"])("accepts and describes %s in both modes with runtime CSS coverage", className => {
  const input = { root: { className } };
  expect(validate(input).ok).toBe(true);
  expect(validate(input, { mode: "build-time" }).ok).toBe(true);
  expect(enumerateRuntimeAllowedClasses()).toContain(className);
  expect(describe(input).description.toLowerCase()).toContain(className === "min-w-0" ? "minimum width 0" : "minimum height 0");
});
