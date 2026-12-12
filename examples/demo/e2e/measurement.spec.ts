import { test, expect, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { validate } from "tw-layout-lint";
import type { LayoutMeasurement } from "tw-layout-lint/browser";

const root = resolve(import.meta.dirname, "../../..");
const moduleUrl = `data:text/javascript;base64,${readFileSync(resolve(root, "dist/browser.js")).toString("base64")}`;
let directory: string;
let css: string;

test.beforeAll(() => {
  directory = mkdtempSync(resolve(root, ".measure-"));
  writeFileSync(resolve(directory, "input.css"), '@import "tailwindcss" source(none);\n@import "../dist/source.css";');
  execFileSync(process.execPath, [
    resolve(root, "node_modules/@tailwindcss/cli/dist/index.mjs"),
    "-i", resolve(directory, "input.css"), "-o", resolve(directory, "output.css"),
  ]);
  css = readFileSync(resolve(directory, "output.css"), "utf8");
});

test.afterAll(() => {
  if (directory) rmSync(directory, { recursive: true, force: true });
});

async function measure(page: Page, ids: string[]): Promise<LayoutMeasurement[]> {
  return page.evaluate(async ({ url, ids }) => {
    const { measureLayout } = await import(url);
    return measureLayout(Object.fromEntries(ids.map(id => [id, document.getElementById(id)])));
  }, { url: moduleUrl, ids });
}

test("valid README grid overflows before its collapse breakpoint; a wider collapse fixes it", async ({ page }) => {
  const input = {
    container: { className: "@container/layout" },
    root: {
      className: "grid grid-cols-(--ll-cols) gap-(--ll-gap) @max-md/layout:grid-cols-1",
      style: { "--ll-cols": "minmax(320px, 1fr) 240px", "--ll-gap": "1rem" },
    },
  };
  expect(validate(input).ok).toBe(true);
  await page.setContent(`<style>${css}</style><div id="container" class="${input.container.className}">
    <div id="root" class="${input.root.className}" style="--ll-cols:minmax(320px, 1fr) 240px;--ll-gap:1rem">
      <div>Main</div><div>Aside</div>
    </div></div>`);
  await page.setViewportSize({ width: 450, height: 600 });
  expect(await measure(page, ["root"])).toMatchObject([{
    measured: true, x: { client: 450, scroll: 576, excess: 126, behavior: "spills" },
  }]);
  input.root.className = input.root.className.replace("@max-md", "@max-xl");
  expect(validate(input).ok).toBe(true);
  await page.locator("#root").evaluate((element, className) => element.setAttribute("class", className), input.root.className);
  for (const width of [320, 450, 575, 576, 800]) {
    await page.setViewportSize({ width, height: 600 });
    expect(await measure(page, ["root"])).toMatchObject([{
      measured: true, x: { excess: 0, behavior: "fits" },
    }]);
  }
});

test("min-w-0 lets a flex region shrink with long content", async ({ page }) => {
  expect(validate({ root: { className: "flex" }, regions: { main: { className: "flex-1 min-w-0" } } }).ok).toBe(true);
  await page.setContent(`<style>${css}</style><div id="root" class="flex" style="width:240px">
    <div style="width:80px;flex:none">Label</div>
    <div id="main" class="flex-1" style="overflow-wrap:break-word">${"LongName".repeat(20)}</div>
  </div>`);
  const before = await measure(page, ["root"]);
  expect(before).toMatchObject([{ measured: true, x: { behavior: "spills" } }]);
  await page.locator("#main").evaluate(element => element.classList.add("min-w-0"));
  expect(await measure(page, ["root", "main"])).toMatchObject([
    { measured: true, x: { excess: 0, behavior: "fits" } },
    { measured: true, x: { excess: 0, behavior: "fits" } },
  ]);
});

test("reports both axes and distinguishes clipping from intentional scrolling", async ({ page }) => {
  await page.setContent(`<style>${css}</style>${["visible", "hidden", "clip", "auto", "scroll"].map(overflow =>
    `<div id="${overflow}" style="width:100px;height:60px;overflow:${overflow}"><div style="width:180px;height:120px"></div></div>`
  ).join("")}`);
  for (const [id, behavior] of [["visible", "spills"], ["hidden", "clips"], ["clip", "clips"], ["auto", "scrolls"], ["scroll", "scrolls"]]) {
    expect(await measure(page, [id!])).toMatchObject([{
      measured: true, x: { behavior }, y: { behavior },
    }]);
  }
});

test("min-h-0 allows a constrained flex child to contain its scrolling area", async ({ page }) => {
  await page.setContent(`<style>${css}</style><div id="root" class="flex flex-col" style="height:160px">
    <div id="main" class="flex-1"><div id="scroller" style="height:100%;overflow:auto"><div style="height:400px">Content</div></div></div>
  </div>`);
  expect(await measure(page, ["root"])).toMatchObject([{
    measured: true, y: { behavior: "spills" },
  }]);
  await page.locator("#main").evaluate(element => element.classList.add("min-h-0"));
  expect(await measure(page, ["root", "scroller"])).toMatchObject([
    { measured: true, y: { client: 160, excess: 0, behavior: "fits" } },
    { measured: true, y: { client: 160, scroll: 400, excess: 240, behavior: "scrolls" } },
  ]);
});

test("missing, detached and boxless targets remain unmeasured", async ({ page }) => {
  await page.setContent('<div id="hidden" style="display:none"></div><div style="display:none"><div id="child"></div></div><div id="contents" style="display:contents"><span>Text</span></div>');
  expect(await measure(page, ["missing", "hidden", "child", "contents"])).toEqual([
    { target: "missing", measured: false, reason: "missing" },
    { target: "hidden", measured: false, reason: "no-box" },
    { target: "child", measured: false, reason: "no-box" },
    { target: "contents", measured: false, reason: "no-box" },
  ]);
  expect(await page.evaluate(async url => {
    const { measureLayout } = await import(url);
    return measureLayout({ detached: document.createElement("div") });
  }, moduleUrl)).toEqual([{ target: "detached", measured: false, reason: "detached" }]);
});
