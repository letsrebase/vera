// @vitest-environment node
// biome-ignore-all lint/performance/useDomNodeTextContent: what is on the screen is what is asked for
/// <reference types="node" />
/* Use and cost, and the limit in money: what the person reads and does, in both languages and themes, on a phone and
   a desktop, and with the keyboard alone. */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import axe from "axe-core";
import type { Page } from "puppeteer-core";
import { describe, expect, test } from "vitest";
import {
	atWork,
	calls,
	did,
	has,
	misfits,
	NOW,
	open,
	openTalk,
	press,
	type Seeded,
	type Shown,
	scheme,
	serveApp,
	settle,
	text,
	tooSmall,
	violations,
} from "../test/harness";
import { ACCOUNTS, models, OFFERED, PROFILES, PROVIDERS, USAGE } from "../test/models";

serveApp();

type Lang = "it" | "en";
const say = (lang: Lang, it: string, en: string) => (lang === "it" ? it : en);

const row = (more: object) => ({
	month: "2027-01",
	account: "a4",
	provider: "deepseek",
	name: "DeepSeek",
	by_use: true,
	purpose: "job",
	cost_micros: 0,
	cache_write_micros: 0,
	tokens: 0,
	cache_write_tokens: 0,
	requests: 1,
	unpriced: 0,
	...more,
});
const onPlan = { account: "a1", provider: "anthropic", name: "Anthropic (Claude Pro/Max)", by_use: false };
const ROWS = [
	row({ purpose: "chat", cost_micros: 3_100_000, cache_write_micros: 1_400_000, tokens: 90_000 }),
	row({ cost_micros: 4_200_000, cache_write_micros: 600_000, tokens: 210_000, unpriced: 2 }),
	row({ purpose: "check", cost_micros: 4_000, tokens: 900 }),
	row({ purpose: "helper", cost_micros: 900_000, tokens: 40_000 }),
	row({ ...onPlan, purpose: "chat", tokens: 300_000, cache_write_tokens: 60_000 }),
	row({ ...onPlan, tokens: 500_000, cache_write_tokens: 40_000 }),
	row({ month: "2026-12", cost_micros: 12_500_000, tokens: 600_000 }),
	row({ ...onPlan, month: "2026-11", tokens: 100_000 }),
];
const USE = {
	rows: ROWS,
	agents: [
		{ id: "a1", title: "Elia", cost_micros: 5_000_000, tokens: 400_000 },
		{ id: "a2", title: "Ada", cost_micros: 0, tokens: 200_000 },
	],
	costly: [{ id: "c1", title: "Catalogo di primavera", cost_micros: 4_200_000, tokens: 210_000 }],
};
const LIMIT = { micros: 10_000_000, spent_micros: 8_204_000, reached: false };
const filled = (more: object = {}) => ({ state: models({ use: USE, limit: LIMIT, ...more }) });

async function onUse(seed: Seeded = filled(), shown: Shown = {}) {
	const lang = shown.lang ?? "it";
	const page = await open(seed, shown);
	await press(page, say(lang, "Il tuo menu", "Your menu"));
	await page.click("[role=menu] button:last-child");
	await page.waitForSelector("[data-settings-pages]");
	await press(page, say(lang, "Consumi e costi", "Use and cost"), "[data-settings-pages] button");
	await page.waitForSelector("main h3");
	return page;
}

/** A conversation whose last turn was on a plan. */
const TURNED = (() => {
	const usage = {
		input: 1,
		output: 1,
		cache_read: 0,
		cache_write: 0,
		helpers: 0,
		cost_micros: 0,
		premium_hundredths: 0,
	};
	const state = atWork([
		did("m2", {
			did: "turn",
			ending: "done",
			error: null,
			model: "anthropic/claude-sonnet-5-6",
			usage,
			paid: "account",
		}),
	]);
	return { state: { ...state, providers: PROVIDERS, accounts: ACCOUNTS, usage: USAGE, use: USE } };
})();

/** A job stopped by the limit, and one that a yes with no limit yet would let go on. */
const stopped = (notice: object, limit: object | null = null) => {
	const resumes = NOW + 86_400_000 * 20;
	const state = atWork([
		did("m2", {
			did: "notice",
			notice: { notice: "account", name: "DeepSeek", account: null, needs_limit: false, ...notice },
		}),
	]) as { conversations: { id: string }[] };
	return {
		state: {
			...state,
			conversations: state.conversations.map((talk) =>
				talk.id === "c1" ? { ...talk, stands: "waits", resumes_at: resumes } : { ...talk, resumes_at: null },
			),
			providers: PROVIDERS,
			accounts: ACCOUNTS,
			offered: OFFERED,
			profiles: PROFILES,
			paidGoesOn: false,
			limit,
		},
	};
};
const SPENT = stopped(
	{
		provider: "deepseek",
		by_use: true,
		paid_off: false,
		fault: { is: "spent", back_at: Date.UTC(2027, 1, 1), limit_micros: 10_000_000 },
	},
	{ micros: 10_000_000, spent_micros: 9_900_000, reached: true },
);
const UNLIMITED = stopped({
	provider: "anthropic",
	by_use: false,
	paid_off: true,
	needs_limit: true,
	fault: { is: "limited", back_at: NOW + 7_200_000 },
});

const amount = "form input[inputmode=decimal]";
/** The quiet line that says how a turn was paid. */
const line = "button:has(> .unseen):not([data-settings-pages] *)";
async function write(page: Page, value: string) {
	await page.click(amount, { count: 3 });
	await page.keyboard.type(value);
}

describe("use and cost", () => {
	test("shows money where it is paid by use, and of a subscription its windows and never money", async () => {
		const page = await onUse();
		await has(page, "8,20\u00a0$ di 10,00\u00a0$");
		await has(page, "Tenere pronta la conversazione");
		await has(page, "Catalogo di primavera");
		await has(page, "2 richieste hanno un prezzo che non si conosce");
		await has(page, "42%");
		const plans = await page.$eval("section[aria-labelledby=use-plans]", (s) => (s as HTMLElement).innerText);
		expect(plans).not.toMatch(/[$€]/);
		await page.done();
	}, 60_000);

	test("sets the limit with a comma, refuses what is no amount, and takes it away", async () => {
		const page = await onUse(filled({ limit: null }));
		expect(await text(page)).toContain("Senza un limite, nessun account a consumo subentra da solo.");
		await write(page, "venti");
		await page.keyboard.press("Enter");
		await has(page, "Scrivi una cifra sopra lo zero");
		expect(await calls(page, "set_spend_limit")).toEqual([]);
		await write(page, "12,50");
		await page.keyboard.press("Enter");
		await page.waitForFunction(() => window.core.calls.some(([name]) => name === "set_spend_limit"));
		expect(await calls(page, "set_spend_limit")).toEqual([{ micros: 12_500_000 }]);
		await press(page, "Togli il limite");
		await has(page, "Senza un limite");
		expect((await calls(page, "set_spend_limit")).at(-1)).toEqual({ micros: null });
		await page.done();
	}, 60_000);

	test("is one tap away from a conversation, on the line that says how a turn was paid", async () => {
		const page = await open(TURNED, {});
		await openTalk(page, "Catalogo di primavera");
		expect(await page.$("dialog[open]")).toBeNull();
		expect(await calls(page, "model_use")).toEqual([]);
		// By the keyboard: the line is a button.
		await page.waitForSelector(line);
		await page.focus(line);
		await page.keyboard.press("Enter");
		await has(page, "Questa conversazione");
		await has(page, "Questo agente, questo mese");
		await page.keyboard.press("Escape");
		await page.waitForFunction(() => !document.querySelector("dialog[open]"));
		await page.done();
	}, 60_000);

	test("raises the limit from the card of the work it stopped", async () => {
		const page = await open(SPENT, {});
		await openTalk(page, "Catalogo di primavera");
		await has(page, "Hai raggiunto il limite di 10,00\u00a0$ di questo mese");
		await has(page, "Lascialo fermo");
		await press(page, "Alza il limite");
		// Filled in with twice what it was.
		expect(await page.$eval(amount, (input) => (input as HTMLInputElement).value)).toBe("20");
		await page.focus(amount);
		await page.keyboard.press("Enter");
		await page.waitForFunction(() => window.core.calls.some(([name]) => name === "set_spend_limit"));
		expect(await calls(page, "set_spend_limit")).toEqual([{ micros: 20_000_000 }]);
		await page.done();
	}, 60_000);

	test("asks for a limit with the yes of a card, and of the switch, where there is none", async () => {
		const page = await open(UNLIMITED, {});
		await openTalk(page, "Catalogo di primavera");
		await press(page, "Continua a consumo");
		expect(await calls(page, "go_on_job")).toEqual([]);
		expect(await page.$eval(amount, (input) => (input as HTMLInputElement).value)).toBe("10");
		// One button says it, beside the amount.
		expect((await text(page)).split("Continua a consumo").length).toBe(2);
		await press(page, "Continua a consumo", "form button");
		await page.waitForFunction(() => window.core.calls.some(([name]) => name === "go_on_job"));
		expect(await calls(page, "go_on_job")).toEqual([{ conversation: "c1", always: false, limitMicros: 10_000_000 }]);
		await page.done();

		const settings = await open({ state: models({ paidGoesOn: false }) }, {});
		await press(settings, "Il tuo menu");
		await settings.click("[role=menu] button:last-child");
		await settings.waitForSelector("#choices");
		await settings.evaluate(() => {
			const folds = [...document.querySelectorAll<HTMLButtonElement>("main button[aria-expanded]")];
			folds.find((b) => b.textContent?.includes("Altro A consumo"))?.click();
		});
		await settings.click("[data-setting=paid] input[role=switch]");
		await settings.waitForSelector(amount);
		expect(await calls(settings, "set_paid_goes_on")).toEqual([]);
		await press(settings, "Accendi");
		await settings.waitForFunction(() => window.core.calls.some(([name]) => name === "set_paid_goes_on"));
		expect(await calls(settings, "set_paid_goes_on")).toEqual([{ on: true, limitMicros: 10_000_000 }]);
		await has(settings, "Fino a 10,00\u00a0$ al mese");
		await settings.done();
	}, 90_000);
});

// ---- Every state, in both languages and themes, on a phone and a desktop.

type Opened = Awaited<ReturnType<typeof open>>;
type State = { show(shown: Shown): Promise<Opened> };
const card = (seed: Seeded, press_?: [string, string]) => async (shown: Shown) => {
	const page = await open(seed, shown);
	await openTalk(page, "Catalogo di primavera");
	await page.waitForSelector("[data-notice=account]");
	if (press_) {
		await press(page, say(shown.lang ?? "it", ...press_));
		await page.waitForSelector(amount);
	}
	return page;
};

const STATES: Record<string, State> = {
	use: { show: (shown) => onUse(filled(), shown) },
	"use-reached": {
		show: (shown) => onUse(filled({ limit: { micros: 10_000_000, spent_micros: 9_900_000, reached: true } }), shown),
	},
	"use-no-limit": { show: (shown) => onUse(filled({ limit: null }), shown) },
	"use-of-conversation": {
		async show(shown) {
			const page = await open(TURNED, shown);
			await openTalk(page, "Catalogo di primavera");
			await (await page.waitForSelector(line))?.click();
			await has(page, say(shown.lang ?? "it", "Questo agente", "This agent"));
			await has(page, "42%");
			return page;
		},
	},
	"limit-stopped": { show: card(SPENT) },
	"limit-raise": { show: card(SPENT, ["Alza il limite", "Raise the limit"]) },
	"limit-with-the-yes": { show: card(UNLIMITED, ["Continua a consumo", "Go on, paid by use"]) },
};

test.each([390, 1280])(
	"every state is accessible in both themes, and nothing spills at %i px",
	async (width) => {
		for (const lang of ["it", "en"] as const)
			for (const name of Object.keys(STATES)) {
				const page = (await STATES[name]?.show({ lang, width })) as Opened;
				await page.evaluate(axe.source);
				expect(await violations(page), `${name}, ${lang}, light`).toEqual([]);
				await scheme(page, "dark");
				expect(await violations(page), `${name}, ${lang}, dark`).toEqual([]);
				if (width < 600) expect(await tooSmall(page), name).toEqual([]);
				await page.addStyleTag({ content: ":root { font-size: 150%; }" });
				await settle(page);
				expect(await misfits(page), `${name}, ${lang}, larger text`).toEqual([]);
				await page.done();
			}
	},
	600_000,
);

test.runIf(process.env.VERA_PICTURES)(
	"takes a picture of every state",
	async () => {
		const folder = process.env.VERA_PICTURES as string;
		mkdirSync(folder, { recursive: true });
		for (const lang of ["it", "en"] as const)
			for (const theme of ["light", "dark"] as const)
				for (const width of [390, 1280])
					for (const name of Object.keys(STATES)) {
						const page = (await STATES[name]?.show({ lang, theme, width, height: 800 })) as Opened;
						// The settings scroll on their own: the window is made as tall as the page, to see all of it.
						const tall = await page.evaluate(() => {
							const section = document.querySelector("main section[aria-labelledby=settings-page]");
							return section ? section.scrollHeight + 120 : 800;
						});
						await page.setViewport({
							width,
							height: Math.max(800, tall),
							hasTouch: width < 600,
							isMobile: width < 600,
						});
						await settle(page);
						await page.screenshot({
							path: join(folder, `${name}-${lang}-${width}-${theme}.png`) as `${string}.png`,
						});
						await page.done();
					}
	},
	900_000,
);
