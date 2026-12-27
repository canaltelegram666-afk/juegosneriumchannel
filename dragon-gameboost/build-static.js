import {cp, mkdir, rm, copyFile} from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const publicDir = path.join(root, "public");
const distDir = path.join(root, "dist");

await rm(distDir, {recursive: true, force: true});
await mkdir(distDir, {recursive: true});
await cp(publicDir, distDir, {recursive: true, force: true});
await copyFile(path.join(root, "index.html"), path.join(distDir, "index.html"));
console.log("Standalone Dragon game copied to dist.");
