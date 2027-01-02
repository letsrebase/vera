// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { written } from "./site.mjs";

const root = join(import.meta.dirname, "..");
const read = (path) => readFileSync(join(root, path), "utf8");

describe("the site", () => {
	it("serves the faces of the app and each language as they are now", () => {
		for (const [path, text] of Object.entries(written())) expect(read(path) === text, path).toBe(true);
	});

	it("holds nothing its own headers would block", () => {
		for (const page of ["index.html", "privacy.html", "terms.html"]) {
			const html = read(`site/${page}`);
			expect(html, page).not.toMatch(/<[^>]*\sstyle=|<style|<script(?![^>]*\ssrc=)/);
		}
	});
});
