// Draws every icon of Vera from the masters beside this file (the app's on each system, the site's and the server's),
// and copies to `site/` what it takes from the rest of the repository. `node brand/render.mjs` writes all of it again
// and needs Chrome. The masters are the pebble of `packages/ui/src/faces`, drawn once: a mark stays as it is when the
// character changes.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const here = import.meta.dirname;
const root = join(here, "..");
const puppeteer = createRequire(join(root, "apps/app/package.json"))("puppeteer-core");

const master = (name) => readFileSync(join(here, name), "utf8");
const inner = (svg) => svg.slice(svg.indexOf(">") + 1, svg.lastIndexOf("</svg>"));
/* The smaller a drawing is shown, the less it holds: as the app does. */
const pebbleFor = (px) => master(px <= 48 ? "pebble-small.svg" : px <= 128 ? "pebble-medium.svg" : "pebble.svg");

/* The pebble, `wide` units across and centred on x, y. Its drawing is 100 units square and it is 95.5 of them. */
const pebble = (px, x, y, wide) => {
	const side = Math.round((wide / 0.955) * 100) / 100;
	return `<svg x="${Math.round((x - side / 2) * 100) / 100}" y="${Math.round((y - side / 2) * 100) / 100}" width="${side}" height="${side}" viewBox="1.3 9.2 100 100">${inner(pebbleFor(px))}</svg>`;
};

/* Where the pebble rests, and its soft shadow. */
const shadow = (x, y, t, wide) =>
	`<ellipse cx="${x + t / 2}" cy="${y + t * (0.515 + wide * 0.33)}" rx="${t * wide * 0.4}" ry="${t * wide * 0.05}" fill="#000" opacity="0.2" filter="url(#soft)"/>`;
const DEFS =
	'<linearGradient id="ground" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#e4e8eb"/></linearGradient><filter id="soft" x="-50%" y="-200%" width="200%" height="500%"><feGaussianBlur stdDeviation="14"/></filter>';
const drawn = (px, x, y, t, wide) => `${shadow(x, y, t, wide)}${pebble(px, x + t / 2, y + t * 0.515, t * wide)}`;

/* A tile with rounded corners whose curve starts gently, as the systems' own do. */
function squircle(x, y, t, r) {
	const a = r * 1.28;
	const b = a * 0.42;
	const e = x + t;
	const f = y + t;
	return `M${x + a} ${y}H${e - a}C${e - b} ${y} ${e} ${y + b} ${e} ${y + a}V${f - a}C${e} ${f - b} ${e - b} ${f} ${e - a} ${f}H${x + a}C${x + b} ${f} ${x} ${f - b} ${x} ${f - a}V${y + a}C${x} ${y + b} ${x + b} ${y} ${x + a} ${y}Z`;
}

/* How wide the pebble is on its tile: a small icon gives it more of the room. */
const wideAt = (px) => (px <= 32 ? 0.86 : px <= 64 ? 0.8 : 0.72);

const document1024 = (px, body) =>
	`<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 1024 1024">${body}</svg>`;

/* A tile of the mark: `inset` from the edges and rounded by `radius`. A white tile is lost on a white window, so where
   nothing else sets it apart it has an edge, stronger when small. */
function tile(px, { inset = 0, radius = 0, lifted = false, round = false, edge = false } = {}) {
	const t = 1024 - inset * 2;
	const shape = round ? `<circle cx="512" cy="512" r="${t / 2}"/>` : `<path d="${squircle(inset, inset, t, radius)}"/>`;
	const open = shape.slice(0, -2);
	const lift =
		lifted && px > 32
			? `<filter id="lift" x="-20%" y="-20%" width="140%" height="145%"><feDropShadow dx="0" dy="12" stdDeviation="14" flood-opacity="0.3"/></filter>`
			: "";
	/* At least one picture point wide. */
	const line = Math.max(6, 1024 / px);
	return document1024(
		px,
		`<defs>${DEFS}${lift}<clipPath id="tile">${shape}</clipPath></defs>` +
			`${open} fill="url(#ground)"${lift ? ' filter="url(#lift)"' : ""}/>` +
			`<g clip-path="url(#tile)">${drawn(px, inset, inset, t, wideAt(px))}</g>` +
			(edge ? `${open} fill="none" stroke="${px <= 48 ? "#9aa4ad" : "#d0d6db"}" stroke-width="${line}"/>` : ""),
	);
}

/* The shape each system wants, from the same mark. */
export const shapes = {
	/* Apple's grid: a tile of 824 in 1024, with its own shadow. */
	mac: (px) => tile(px, { inset: px <= 32 ? 64 : 100, radius: px <= 32 ? 200 : 185, lifted: true, edge: px <= 32 }),
	/* Windows and Linux draw nothing around an icon, so the tile takes nearly all of it. */
	desktop: (px) => tile(px, { inset: 32, radius: 170, edge: true }),
	/* iOS and the home screen of a browser cut their own corners from a full square. */
	full: (px) => tile(px),
	rounded: (px) => tile(px, { inset: 32, radius: 170, edge: true }),
	round: (px) => tile(px, { inset: 32, round: true, edge: true }),
};

/* Android's adaptive layers are 108 units of which a circle of 66 is always seen. */
const foreground = (px) => document1024(px, `<defs>${DEFS}</defs>${drawn(px, 0, 0, 1024, 0.56)}`);
/* The shape alone, for the themed icons of Android: the system gives it one colour. The eyes are holes. */
const monochrome = (px) => {
	const k = (1024 * 0.56) / 95.5;
	/* Only the transparency of this layer is read: what is cut is cut by a mask. */
	const cut =
		'<rect width="100" height="100" fill="#fff"/><g fill="#000"><ellipse cx="34.5" cy="54" rx="12" ry="12.5"/><ellipse cx="64" cy="51" rx="10.8" ry="11.25"/></g><g fill="#fff"><circle cx="34.5" cy="54" r="5.6"/><circle cx="64" cy="51" r="5"/></g>';
	return document1024(
		px,
		`<mask id="cut" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">${cut}</mask><g transform="translate(${512 - 51.3 * k} ${512 - 59.2 * k}) scale(${k})" fill="#fff" mask="url(#cut)"><path d="M5 66C3 48 17 31 39 27C58 23 78 29 89 43C99 56 98 74 85 83C74 91 57 92 42 91C19 90 6 82 5 66Z"/></g>`,
	);
};
/* In a browser's tab the pebble stands alone: a tile would only make it smaller. */
const tab = (px) => document1024(px, pebble(Math.min(px, 32), 512, 512, 1004));

/* What a link to the site shows: the mark and the name, on the ground of the app. */
const social = () => {
	const word = inner(master("wordmark.svg"));
	return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630"><rect width="1200" height="630" fill="#e8ebed"/><svg x="235" y="165" width="300" height="300" viewBox="0 0 1024 1024">${inner(shapes.mac(1024))}</svg><svg x="575" y="215" width="410" height="200" viewBox="28 -732 2090 744" fill="#14171a">${word}</svg></svg>`;
};

/* ---------- drawing ---------- */
export async function studio() {
	const browser = await puppeteer.launch({
		executablePath: process.env.VERA_CHROME,
		channel: process.env.VERA_CHROME ? undefined : "chrome",
		args: ["--no-sandbox", "--force-color-profile=srgb"],
	});
	const page = await browser.newPage();
	return {
		async png(svg, px, { opaque = false, height = px } = {}) {
			await page.setViewport({ width: px, height });
			await page.setContent(`<!doctype html><style>html,body{margin:0}svg{display:block}</style>${svg}`);
			return Buffer.from(await page.screenshot({ omitBackground: !opaque }));
		},
		close: () => browser.close(),
	};
}

/* An .ico is a list of pictures, each a whole PNG. */
function ico(pictures) {
	const head = Buffer.alloc(6 + 16 * pictures.length);
	head.writeUInt16LE(1, 2);
	head.writeUInt16LE(pictures.length, 4);
	let at = head.length;
	for (const [i, [px, png]] of pictures.entries()) {
		const entry = 6 + 16 * i;
		head.writeUInt8(px % 256, entry);
		head.writeUInt8(px % 256, entry + 1);
		head.writeUInt16LE(1, entry + 4);
		head.writeUInt16LE(32, entry + 6);
		head.writeUInt32LE(png.length, entry + 8);
		head.writeUInt32LE(at, entry + 12);
		at += png.length;
	}
	return Buffer.concat([head, ...pictures.map(([, png]) => png)]);
}
/* An .icns is a list of named blocks, each a whole PNG. */
const ICNS = [
	["icp4", 16],
	["icp5", 32],
	["ic11", 32],
	["ic12", 64],
	["ic07", 128],
	["ic13", 256],
	["ic08", 256],
	["ic14", 512],
	["ic09", 512],
	["ic10", 1024],
];
function icns(pictures) {
	const block = (name, data) => {
		const head = Buffer.alloc(8);
		head.write(name, 0, "ascii");
		head.writeUInt32BE(data.length + 8, 4);
		return Buffer.concat([head, data]);
	};
	return block("icns", Buffer.concat(pictures.map(([name, png]) => block(name, png))));
}

/* The names `tauri android init` and `tauri ios init` copy from. */
const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const IOS = {
	"20x20@1x": 20,
	"20x20@2x": 40,
	"20x20@2x-1": 40,
	"20x20@3x": 60,
	"29x29@1x": 29,
	"29x29@2x": 58,
	"29x29@2x-1": 58,
	"29x29@3x": 87,
	"40x40@1x": 40,
	"40x40@2x": 80,
	"40x40@2x-1": 80,
	"40x40@3x": 120,
	"60x60@2x": 120,
	"60x60@3x": 180,
	"76x76@1x": 76,
	"76x76@2x": 152,
	"83.5x83.5@2x": 167,
	"512@2x": 1024,
};

const put = (path, data) => {
	mkdirSync(dirname(path), { recursive: true });
	writeFileSync(path, data);
};

/** Every icon of the mark, written where each is read from. */
async function everything() {
	const draw = await studio();
	const shape = shapes;
	const icons = join(root, "apps/app/src-tauri/icons");
	const site = join(root, "site");
	const write = async (path, svg, px, options) => put(path, await draw.png(svg, px, options));
	const many = async (sizes, of) => {
		const made = [];
		for (const px of sizes) made.push([px, await draw.png(of(px), px)]);
		return made;
	};

	const mac = [];
	for (const [type, px] of ICNS) mac.push([type, await draw.png(shape.mac(px), px)]);
	put(join(icons, "icon.icns"), icns(mac));
	put(join(icons, "icon.ico"), ico(await many([16, 24, 32, 48, 64, 256], shape.desktop)));
	for (const [file, px] of [
		["32x32.png", 32],
		["128x128.png", 128],
		["128x128@2x.png", 256],
		["icon.png", 512],
	])
		await write(join(icons, file), shape.desktop(px), px);
	for (const [file, px] of Object.entries(IOS))
		await write(join(icons, "ios", `AppIcon-${file}.png`), shape.full(px), px, { opaque: true });

	const android = join(icons, "android");
	for (const [density, scale] of Object.entries(DENSITIES)) {
		const at = join(android, `mipmap-${density}`);
		await write(join(at, "ic_launcher.png"), shape.rounded(48 * scale), 48 * scale);
		await write(join(at, "ic_launcher_round.png"), shape.round(48 * scale), 48 * scale);
		await write(join(at, "ic_launcher_foreground.png"), foreground(108 * scale), 108 * scale);
		await write(join(at, "ic_launcher_monochrome.png"), monochrome(108 * scale), 108 * scale);
	}
	put(
		join(android, "mipmap-anydpi-v26/ic_launcher.xml"),
		`<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
  <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
  <background android:drawable="@color/ic_launcher_background"/>
  <monochrome android:drawable="@mipmap/ic_launcher_monochrome"/>
</adaptive-icon>
`,
	);
	put(
		join(android, "values/ic_launcher_background.xml"),
		`<?xml version="1.0" encoding="utf-8"?>
<resources>
  <color name="ic_launcher_background">#FFFFFF</color>
</resources>
`,
	);

	/* The site, and the tab of the server's pages. */
	put(join(site, "favicon.ico"), ico(await many([16, 32, 48], tab)));
	const favicon = tab(64).replace(/ width="64" height="64"/, "");
	put(join(site, "favicon.svg"), `${favicon}\n`);
	put(join(root, "crates/server/assets/icon.svg"), `${favicon}\n`);
	await write(join(site, "apple-touch-icon.png"), shape.full(180), 180, { opaque: true });
	/* What Google's consent screen takes: a square of 120, plain background, no words. */
	await write(join(here, "consent-120.png"), shape.full(120), 120, { opaque: true });
	await write(join(site, "social.png"), social(), 1200, { height: 630, opaque: true });
	await draw.close();

	copyFileSync(
		join(root, "third_party/instrument-sans/instrument-sans-latin-wght-normal.woff2"),
		join(site, "fonts/instrument-sans-latin.woff2"),
	);
	copyFileSync(join(root, "third_party/instrument-sans/LICENSE"), join(site, "fonts/LICENSE"));
}

mkdirSync(join(root, "site/fonts"), { recursive: true });
await everything();
