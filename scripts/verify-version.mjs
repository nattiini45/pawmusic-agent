import { readFile } from "node:fs/promises";

const readJson = async (path) => JSON.parse(await readFile(path, "utf8"));
const [packageJson, lockfile, plugin] = await Promise.all([
  readJson("package.json"),
  readJson("package-lock.json"),
  readJson("plugins/pawmusic-agent/step.plugin.json"),
]);

const versions = [
  ["package.json", packageJson.version],
  ["package-lock.json", lockfile.version],
  ["package-lock.json packages['']", lockfile.packages?.[""]?.version],
  ["plugin manifest", plugin.version],
];
const unique = new Set(versions.map(([, version]) => version));
if (unique.size !== 1 || !/^[0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?$/u.test(packageJson.version)) {
  throw new Error(`Release versions are not aligned: ${versions.map(([name, version]) => `${name}=${version}`).join(", ")}`);
}

console.log(`Verified release version ${packageJson.version}.`);
