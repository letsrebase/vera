// What `site/` takes from the app and from itself: the faces of the agents, as the app draws and moves them, and the
// page at each language's own address. `node scripts/site.mjs` writes all of it again; `site.test.mjs` fails when what
// is there is not what it would write. The site has no build, so what it serves is committed.
import { readFileSync, writeFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const read = (path) => readFileSync(join(root, path), "utf8");
const NOTE = (from) => `/* Written by scripts/site.mjs from ${from}: change it there. */\n`;

const script = (path) =>
	NOTE(path) + stripTypeScriptTypes(read(path)).replace(/from "\.\/drawings"/g, 'from "./drawings.js"');

/* The faces' own styles, without what only React's modules read, and the values they name. */
function faceStyles() {
	const tokens = read("packages/ui/src/tokens.css");
	const named = [...tokens.matchAll(/^\t(--(?:agent|eye|face|move)-[\w-]+): ([^;]+);/gm)];
	const first = new Map();
	for (const [, name, value] of named) if (!first.has(name)) first.set(name, value);
	const values = [...first].map(([name, value]) => `\t${name}: ${value};`).join("\n");
	const styles = read("packages/ui/src/Face.module.css").replace(/:global\(((?:[^()]|\([^()]*\))*)\)/g, "$1");
	return `${NOTE("packages/ui (Face.module.css, tokens.css)")}:root {\n${values}\n\t--ease: cubic-bezier(0.2, 0.9, 0.25, 1);\n}\n${styles}`;
}

/* The same page, told at its address which language it is in. */
const inLanguage = (page, language) =>
	page
		.replace('<html lang="en">', `<html lang="${language}" data-fixed>`)
		.replaceAll('href="https://vera.letsrebase.com/"', `href="https://vera.letsrebase.com/${language}"`)
		.replace(
			'hreflang="x-default" href="https://vera.letsrebase.com/it"',
			'hreflang="x-default" href="https://vera.letsrebase.com/"',
		);

export function written() {
	const page = read("site/index.html");
	return {
		"site/faces/drawings.js": script("packages/ui/src/faces/drawings.ts"),
		"site/faces/eyes.js": script("packages/ui/src/faces/eyes.ts"),
		"site/faces.css": faceStyles(),
		"site/it.html": inLanguage(page, "it"),
		"site/en.html": inLanguage(page, "en"),
	};
}

if (process.argv[1] === import.meta.filename) {
	for (const [path, text] of Object.entries(written())) writeFileSync(join(root, path), text);
}
