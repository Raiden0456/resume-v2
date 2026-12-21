import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";

const repoRoot = new URL("../../", import.meta.url);
const html = await readFile(new URL("rally.html", repoRoot), "utf8");
const imports = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;

async function moduleFiles(directory) {
  const files = [];
  for (const entry of await readdir(new URL(directory, repoRoot), { withFileTypes: true })) {
    const path = `${directory}${entry.name}`;
    if (entry.isDirectory()) files.push(...(await moduleFiles(`${path}/`)));
    else if (path.endsWith(".js") && path !== "js/rally/boot.js") files.push(path);
  }
  return files;
}

test("the import map pins every rally module to one shared version", async () => {
  const modules = await moduleFiles("js/rally/");
  const versions = new Set();
  for (const module of modules) {
    const target = imports[`./${module}`];
    assert.ok(target, `${module} is missing from the import map in rally.html`);
    const [path, version] = target.split("?v=");
    assert.equal(path, `./${module}`);
    versions.add(version);
  }
  assert.equal(Object.keys(imports).length, modules.length, "the import map names a module that does not exist");
  for (const [, version] of html.matchAll(/(?:boot\.js|rally\.css)\?v=([\w-]+)/g)) versions.add(version);
  assert.equal(versions.size, 1, `mixed versions: ${[...versions].join(", ")}`);
});
