// The agents of the page are the app's own characters, drawn and moved by the app's own code (`faces/`).
import { DRAWINGS } from "./faces/drawings.js";
import { attach, eyeMarkup, lidMarkup, show, specs } from "./faces/eyes.js";

/* Who is who on the page. Ada is Vera's own pebble. */
const CAST = {
	ada: ["pebble", "yellow"],
	iris: ["drop", "coral"],
	teo: ["yarn", "blue"],
	nino: ["crystal", "green"],
	olmo: ["cloud", "pink"],
};
const SIZES = ["small", "medium", "hero"];
const here = new Map();
let made = 0;

/* An element of its own name, so that no rule or query for a `span` takes a face for one. */
/** The markup of one face. `paint` brings it to life. */
export function face(name, { lod = 2, state = "ready", lively = false } = {}) {
	const [character, colour] = CAST[name];
	const drawing = DRAWINGS[character];
	const id = `f${++made}`;
	const art = drawing.draw(id, lod);
	const eyes = specs(drawing, lod)
		.map((spec, i) => eyeMarkup(drawing, spec, lod, `${id}y${i}`))
		.join("");
	const lids =
		lod < 2 ? `<svg class="lids" data-lids viewBox="-4 -4 108 112">${lidMarkup(drawing, lod, id)}</svg>` : "";
	/* The headers allow no style attribute: `paint` sets what a drawing asks for. */
	const drawn = `${art.back ?? ""}${art.body ?? ""}${art.front ?? ""}`.replaceAll(' style="', ' data-style="');
	return `<vera-face class="face" data-name="${name}" data-character="${character}" data-colour="${colour}" data-state="${state}" data-size="${SIZES[lod]}" data-lod="${lod}"${lively ? " data-lively" : ""} aria-hidden="true"><svg viewBox="-4 -4 108 112">${art.defs ? `<defs>${art.defs}</defs>` : ""}<g class="body">${drawn}<g>${eyes}</g></g></svg>${lids}</vera-face>`;
}

/** What a face says and where it looks, from -1 to 1. Asked again with the same, nothing happens. */
export function look(element, state, gaze) {
	const held = gaze && [Math.round(gaze[0] * 10) / 10, Math.round(gaze[1] * 10) / 10];
	const said = `${state} ${held}`;
	const known = here.get(element);
	if (!known || known.said === said) return;
	known.said = said;
	element.dataset.state = state;
	show(element, state, undefined, held);
}

/** Draws markup into an element. The headers allow no style attribute, so `data-style` is set through the CSSOM. */
export function paint(element, markup) {
	for (const old of element.querySelectorAll(".face")) {
		here.get(old)?.drop();
		here.delete(old);
	}
	element.innerHTML = markup;
	for (const one of element.querySelectorAll("[data-style]")) one.style.cssText = one.dataset.style;
	for (const one of element.querySelectorAll(".face")) {
		const lod = Number(one.dataset.lod);
		here.set(one, { drop: attach(one, DRAWINGS[one.dataset.character], lod), said: "" });
		look(one, one.dataset.state);
	}
}
