import {cp, mkdir, rm, copyFile, readFile, writeFile} from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const publicDir = path.join(root, "public");
const distDir = path.join(root, "dist");

await rm(distDir, {recursive: true, force: true});
await mkdir(distDir, {recursive: true});
await cp(publicDir, distDir, {recursive: true, force: true});
await copyFile(path.join(root, "index.html"), path.join(distDir, "index.html"));

// GitHub Pages hosts the static game. Keep game data and authentication on
// the existing Vercel API proxy so browsers do not contact the Worker directly.
const indexPath = path.join(distDir, "index.html");
let html = await readFile(indexPath, "utf8");
const bundleMatch = html.match(/src="\/([^"?]+\\.js)(?:\\?[^"]*)?"/);
if (!bundleMatch) throw new Error("No se encontró el bundle JavaScript del juego.");

const apiBaseScript = '<script>window.NERIUM_API_BASE="https://juegosneriumchannel.vercel.app";</script>\\n    ';
const moduleTag = '<script type="module" crossorigin';
if (!html.includes(moduleTag)) throw new Error("No se encontró la etiqueta del bundle.");
html = html.replace(moduleTag, apiBaseScript + moduleTag);

const bundlePath = path.join(distDir, bundleMatch[1]);
let bundle = await readFile(bundlePath, "utf8");
const apiFetch = 'fetch(`${e}`,{method:`POST`';
const proxiedFetch = 'fetch(`${window.NERIUM_API_BASE||""}${e}`,{method:`POST`';
if (!bundle.includes(apiFetch)) throw new Error("No se encontró el cliente API esperado; se cancela la publicación.");
bundle = bundle.replace(apiFetch, proxiedFetch);

await writeFile(bundlePath, bundle);
await writeFile(indexPath, html);
console.log("Dragon estático preparado para GitHub Pages; API conectada al proxy de Vercel.");
