import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { chromium } from "/tmp/ekh-playwright/node_modules/playwright/index.mjs";

const ROOT = resolve(process.cwd());
const PREFIX = "/engineering-knowledge-hub/";
const BASE_URL = "http://127.0.0.1:4173" + PREFIX;
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
};

const catalog = JSON.parse(await readFile(resolve(ROOT, "catalog/files.json"), "utf8"));
const files = catalog.files;
const requiredModules = [
  ["widget_a63e13ba-70f2-4ea4-ac39-c0a265777e1e.html", "nutrients"],
  ["widget_ddf92369-f8a3-43c7-8e5b-8f9096c6ecb3.html", "lighting"],
  ["widget_f6456780-e6ab-4678-af2f-4ae0afdb8312.html", "climate"],
];

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", "http://127.0.0.1:4173");
    if (!url.pathname.startsWith(PREFIX)) {
      res.writeHead(404).end("Not found");
      return;
    }
    const relative = decodeURIComponent(url.pathname.slice(PREFIX.length)) || "index.html";
    const filePath = resolve(ROOT, relative);
    if (filePath !== ROOT && !filePath.startsWith(ROOT + sep)) {
      res.writeHead(403).end("Forbidden");
      return;
    }
    const body = await readFile(filePath);
    res.writeHead(200, {
      "Content-Type": MIME[extname(filePath).toLowerCase()] || "application/octet-stream",
      "Cache-Control": "no-store",
    });
    res.end(body);
  } catch (error) {
    res.writeHead(404).end(String(error));
  }
});

await new Promise((resolveListen, reject) => {
  server.once("error", reject);
  server.listen(4173, "127.0.0.1", resolveListen);
});

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const pageErrors = [];
page.on("pageerror", error => pageErrors.push(error.message));

function recordIndex(path) {
  const index = files.findIndex(item =>
    item.owner === "vitoldsvisvaldis-bit" &&
    item.repo === "formulas" &&
    item.path === path
  );
  assert.notEqual(index, -1, "Catalog is missing " + path);
  return index;
}

async function openRecord(path) {
  const index = recordIndex(path);
  await page.locator('[data-view="files"]').click();
  const button = page.locator('#document-content .repo-row[data-open-file-index="' + index + '"]');
  await button.waitFor({ timeout: 15000 });
  await button.click();
  await page.waitForFunction(
    () => document.querySelector("#html-preview-state")?.textContent.includes("Preview ready"),
    null,
    { timeout: 45000 }
  );
  await page.frameLocator("#html-preview-frame").locator(".module-tab.active").waitFor({ timeout: 30000 });
}

try {
  await page.goto(BASE_URL, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(
    () => document.documentElement.dataset.ekhAppLoaded === "true",
    null,
    { timeout: 20000 }
  );
  await page.waitForFunction(
    () => document.querySelectorAll("#repository-tree .repo-tree-group").length > 0,
    null,
    { timeout: 20000 }
  );

  for (const [path, expectedModule] of requiredModules) {
    await openRecord(path);
    await page.frameLocator("#html-preview-frame")
      .locator('.module-tab.active[data-open-module="' + expectedModule + '"]')
      .waitFor({ timeout: 30000 });
    await page.waitForFunction(() => {
      const frame = document.querySelector("#html-preview-frame");
      return frame && parseFloat(getComputedStyle(frame).height) > 520 && frame.style.maxHeight === "none";
    }, null, { timeout: 30000 });
    const dimensions = await page.locator("#document-content").evaluate(element => ({
      scrollHeight: element.scrollHeight,
      clientHeight: element.clientHeight,
    }));
    assert.ok(dimensions.scrollHeight > dimensions.clientHeight, path + " did not expand the Notebook document scroll area");
    const iframeHeight = await page.locator("#html-preview-frame").evaluate(element =>
      Number.parseFloat(getComputedStyle(element).height)
    );
    assert.ok(iframeHeight > 520, path + " iframe height was not expanded from its document content");
  }

  const firstPath = requiredModules[0][0];
  await page.locator("#document-content").evaluate(element => {
    element.scrollTop = element.scrollHeight;
  });
  const storedScroll = await page.locator("#document-content").evaluate(element => element.scrollTop);
  assert.ok(storedScroll > 0, "Notebook did not scroll to the document bottom");

  await openRecord(requiredModules[1][0]);
  await page.locator('[data-activate-tab][title="' + firstPath + '"]').click();
  await page.waitForFunction(
    () => document.querySelector("#html-preview-state")?.textContent.includes("Preview ready"),
    null,
    { timeout: 45000 }
  );
  await page.waitForTimeout(300);
  const restoredScroll = await page.locator("#document-content").evaluate(element => element.scrollTop);
  assert.ok(restoredScroll > 0, "Notebook did not restore the previous tab scroll position");

  const fallback = files.find(item =>
    item.owner === "vitoldsvisvaldis-bit" &&
    item.repo === "formulas" &&
    item.content_available === false &&
    ["md", "txt", "json", "yaml", "yml"].includes(item.extension) &&
    Number(item.size_bytes || 0) <= 2_000_000
  );
  assert.ok(fallback, "No metadata-only text file available for the source fallback test");
  await page.locator('[data-view="files"]').click();
  const fallbackIndex = files.indexOf(fallback);
  await page.locator('#document-content .repo-row[data-open-file-index="' + fallbackIndex + '"]').click();
  await page.waitForFunction(
    () => document.querySelector("#document-status")?.textContent.includes("Upstream source loaded"),
    null,
    { timeout: 45000 }
  );

  const repoCounts = new Map();
  for (const item of files) {
    const key = item.owner + "/" + item.repo;
    repoCounts.set(key, (repoCounts.get(key) || 0) + 1);
  }
  const [largeRepo, largeRepoCount] = [...repoCounts.entries()].sort((a, b) => b[1] - a[1])[0] || [];
  assert.ok(largeRepo && largeRepoCount > 160, "Fixture must include a repository with more than 160 indexed files");
  await page.locator('[data-view="repositories"]').click();
  await page.locator('[data-toggle-repo="' + largeRepo + '"]').click();
  const treeFileCount = await page.locator('[data-repo-children="' + largeRepo + '"] [data-open-file-index]').count();
  assert.equal(treeFileCount, largeRepoCount, "Explorer must expose every indexed file, not just the first 80");
  await page.locator('[data-repo-children="' + largeRepo + '"] [data-open-repo]').click();
  const overviewFileCount = await page.locator("#document-content .repo-list .repo-row[data-open-file-index]").count();
  assert.equal(overviewFileCount, largeRepoCount, "Repository Overview must expose every indexed file, not just the first 160");
  assert.deepEqual(pageErrors, [], "Browser runtime errors: " + pageErrors.join(" | "));
  process.stdout.write("PASS: three CEA modules, nested redirects, iframe/document scrolling, tab scroll restoration, metadata-only source fallback, and complete repository file visibility.\n");
} finally {
  await browser.close();
  await new Promise(resolveClose => server.close(resolveClose));
}
