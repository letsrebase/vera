// The film of the landing page, drawn by code: every picture is a function of the time, sharp at any size, wide and
// tall, in both languages from the same scenes. Its music and effects are fetched only when asked for.
import { face, look, paint } from "./face.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const FILM = {
	it: {
		ch: [
			"Ada",
			"La richiesta",
			"La posta",
			"La decisione",
			"Il volo",
			"Il pagamento",
			"Il codice",
			"I colleghi",
			"I computer",
			"Il team",
			"Fine",
		],
		t: [
			"Questa è Ada.",
			"Le affidi un lavoro.",
			"Legge 38 messaggi.",
			"Ti cerca solo per decidere.",
			"Iris confronta quattro siti.",
			"I pagamenti li confermi tu.",
			"Teo corregge il sito e lo prova.",
			"Si accordano con gli agenti di Sara.",
			"Il lavoro si sposta da solo.",
			"Le regole del team le decidi tu.",
			"",
		],
		hy: ["Portatile", "Cloud", "Server", "Le foto sono qui", "Portatile chiuso, continua", "Qui è più veloce"],
		ad: [
			"Cloud",
			"Computer personali",
			"Oltre 100 €",
			"Sì",
			"Doppia conferma",
			"Portatile di Paolo",
			"Server del team",
			"Vale per tutto il team",
		],
		cg: [
			"Consegniamo il catalogo giovedì?",
			"Giovedì il furgone è occupato.",
			"Venerdì alle 10. Lo porto io.",
			"Lo vede solo Sara",
			"Venerdì alle 10, con il furgone di Sara",
			"Tu",
			"Sara",
		],
		ask: "Riordina la posta e rispondi a chi aspetta",
		s: ["da rispondere", "da leggere", "archiviati"],
		q: [
			"Marta chiede la consegna prima di Pasqua. Confermo il 19 marzo?",
			"Conferma",
			"Proponi aprile",
			"Risposta inviata a Marta",
			"Consegna segnata nel calendario",
		],
		p: [
			"Lisbona, diretto",
			"94 €, dal 13 al 16 maggio",
			"Tieni premuto per pagare",
			"Volo acquistato",
			"Biglietto nella posta",
		],
		cu: " €",
		c: ["const giorno = new Date(testo)", "const giorno = leggiData(testo)", "if (!giorno) mostraErrore()"],
		k: ["prove superate", "Pronto"],
		n: ["Correzione pronta. La pubblico?", "Pubblica"],
		title: "Meno cose da fare. Più cose fatte.",
		soon: "In arrivo",
		play: "Riproduci il filmato",
		pause: "Metti in pausa il filmato",
		full: "Schermo intero",
		sound: ["Attiva il suono", "Disattiva il suono"],
	},
	en: {
		ch: [
			"Ada",
			"The request",
			"The mail",
			"The decision",
			"The flight",
			"The payment",
			"The code",
			"The colleagues",
			"The computers",
			"The team",
			"End",
		],
		t: [
			"This is Ada.",
			"You give her a job.",
			"She reads 38 messages.",
			"She asks only for decisions.",
			"Iris compares four sites.",
			"You approve every payment.",
			"Teo fixes the site and tests it.",
			"They settle it with Sara's agents.",
			"Work moves by itself.",
			"You set the team's rules.",
			"",
		],
		hy: ["Laptop", "Cloud", "Server", "The photos are here", "Laptop closed, it goes on", "Faster here"],
		ad: [
			"Cloud",
			"Personal computers",
			"Above €100",
			"Yes",
			"Two approvals",
			"Paolo's laptop",
			"Team server",
			"It applies to the whole team",
		],
		cg: [
			"Can we deliver the catalogue on Thursday?",
			"The van is taken on Thursday.",
			"Friday at 10. I will bring it.",
			"Only Sara sees this",
			"Friday at 10, with Sara's van",
			"You",
			"Sara",
		],
		ask: "Sort my mail and answer whoever is waiting",
		s: ["to answer", "to read", "archived"],
		q: [
			"Marta asks for delivery before Easter. Shall I confirm 19 March?",
			"Confirm",
			"Suggest April",
			"Reply sent to Marta",
			"Delivery added to the calendar",
		],
		p: ["Lisbon, direct", "€94, 13 to 16 May", "Hold to pay", "Flight bought", "Ticket in your mail"],
		cu: "",
		c: ["const day = new Date(text)", "const day = readDate(text)", "if (!day) showError()"],
		k: ["tests passed", "Ready"],
		n: ["The fix is ready. Publish it?", "Publish"],
		title: "Less to do. More gets done.",
		soon: "Coming",
		play: "Play the film",
		pause: "Pause the film",
		full: "Full screen",
		sound: ["Turn the sound on", "Turn the sound off"],
	},
};
const words = () => FILM[document.documentElement.lang === "it" ? "it" : "en"];
/* The scenes that show what is not in the product yet say so, each in its corner. */
const COMING = new Set([1, 2, 3, 4, 5, 7, 8, 9]);

const AR =
	'<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M10 17V3M4 9l6-6 6 6"/></svg>';
const CK =
	'<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M3 10.5l4.5 4.5L17 5"/></svg>';
const LCK =
	'<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 9h10v8H5zM7 9V6.500a3 3 0 0 1 6 0V9"/></svg>';
const lg = (k) => `<svg class="lg" aria-hidden="true"><use href="#l-${k}"/></svg>`;
const K = (x, a, b) => Math.max(0, Math.min(1, (x - a) / (b - a))),
	O = (x) => 1 - (1 - x) ** 3,
	IO = (x) => x * x * (3 - 2 * x),
	BK2 = (x) => {
		const c = 1.6;
		return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2;
	},
	mix = (a, b, k) => a + (b - a) * k;
const eu = (n) => (document.documentElement.lang === "en" ? `€${n}` : `${n}\u00a0€`),
	hd = (s, c = "") =>
		`<p class="h ${c}">${s
			.split(" ")
			.map((w) => `<span><i>${w}</i></span>`)
			.join(" ")}</p>`;
const say = (q, x, a = 0.35) =>
	q(".h i").forEach((e, j) => {
		e.style.transform = `translateY(${(1 - O(K(x, a + j * 0.09, a + 0.55 + j * 0.09))) * 115}%)`;
	});
/* What a scene asks of a face: kept on it, and said once the scene has drawn itself. */
const STATE = { "": "ready", zz: "asleep", ok: "done", run: "working" };
const st = (e, s) => {
	e.state = STATE[s];
};
const lk = (e, x, y) => {
	e.gaze = [x / 3.8, y / 3.8];
};
const IMG = [
		["#BFE0EA", "#4E9BB0", "#2E7387"],
		["#F4D9B4", "#E08E54", "#B8623A"],
		["#CDE3C4", "#6FA368", "#477B48"],
		["#D9D2EE", "#8E7EC4", "#6554A0"],
	],
	IM = ([a, b, c]) =>
		`<svg class="im" viewBox="0 0 160 76" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path fill="${a}" d="M0 0h160v76H0z"/><circle cx="122" cy="22" r="10" fill="#fff" opacity=".8"/><path fill="${b}" d="M0 76V50l36-18 34 20 30-14 60 26v12z"/><path fill="${c}" d="M0 76V64l50-10 50 12 60-8v18z"/></svg>`,
	PT =
		'<svg class="cu" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 3l16 7-7 2.500L10.500 20z" fill="var(--c)" stroke="#fff" stroke-width="1.500"/></svg>';
const HWS = {
	pc: '<svg class="hw1" viewBox="0 0 120 90" aria-hidden="true"><rect class="ld" x="20" y="8" width="80" height="58" rx="7" fill="currentColor"/><rect x="6" y="68" width="108" height="8" rx="4" fill="#A3ACB3"/></svg>',
	cloud:
		'<svg class="hw1" viewBox="0 0 190 120" aria-hidden="true"><path fill="currentColor" d="M48 108a36 36 0 0 1-4-72 50 50 0 0 1 96-6 40 40 0 0 1 4 78z"/></svg>',
	srv: '<svg class="hw1" viewBox="0 0 120 90" aria-hidden="true"><g fill="currentColor"><rect x="18" y="4" width="84" height="25" rx="7"/><rect x="18" y="33" width="84" height="25" rx="7"/><rect x="18" y="62" width="84" height="25" rx="7"/></g><g fill="#A3ACB3"><circle cx="91" cy="16.500" r="3.500"/><circle cx="91" cy="45.500" r="3.500"/><circle cx="91" cy="74.500" r="3.500"/></g></svg>',
};
const scenes = () => {
	const F = words(),
		H = F.t;
	return [
		{
			d: 4,
			b: "#fff",
			h: `${hd(H[0])}<div class="big ada">${face("ada")}</div>`,
			f(q, x) {
				const e = q(".big .face")[0],
					k = K(x, 1, 1.5);
				st(e, x < 1 ? "zz" : "");
				say(q, x, 1.5);
				q(".big")[0].style.transform =
					`translateY(${(1 - BK2(K(x, 0, 0.8))) * 90}%) scale(${1 + 0.05 * Math.sin(k * Math.PI)})`;
				const g =
					x < 2
						? 0
						: x < 2.7
							? IO(K(x, 2, 2.25))
							: x < 3.4
								? mix(1, -1, IO(K(x, 2.7, 3)))
								: mix(-1, 0, IO(K(x, 3.4, 3.7)));
				lk(e, g * 3.8, 0);
			},
		},
		{
			d: 5,
			b: "#E8EBED",
			o: [50, 58],
			h: `${hd(H[1])}<div class="fd ada">${face("ada")}<p></p><span class="g">${AR}</span></div>`,
			f(q, x) {
				say(q, x);
				const n = Math.round(K(x, 1, 3.2) * F.ask.length),
					e = q(".fd .face")[0];
				q(".fd p")[0].textContent = F.ask.slice(0, n);
				lk(e, 3.8, mix(-1, 0.6, K(x, 1, 3.2)));
				const g = K(x, 3.6, 3.95);
				q(".g")[0].style.transform = `scale(${1 - 0.18 * Math.sin(g * Math.PI)})`;
				const u = IO(K(x, 4.1, 4.7));
				q(".fd")[0].style.transform =
					`translate(-50%,-50%) scale(${mix(0.9, 1, BK2(K(x, 0.2, 0.8))) * (1 - u * 0.15)})`;
				q(".fd")[0].style.opacity = K(x, 0.2, 0.5);
			},
		},
		{
			d: 5,
			b: "#FFC535",
			o: [50, 58],
			h: `${hd(H[2])}${Array.from({ length: 30 }, (_, j) => `<span class="en2">${lg(["gmail", "slack", "wa"][j % 3])}</span>`).join("")}${[3, 9, 26].map((_n, j) => `<p class="nb" data-style="left:${[20, 50, 80][j]}%"><b>0</b>${F.s[j]}</p>`).join("")}`,
			f(q, x, P) {
				say(q, x);
				q(".en2").forEach((e, j) => {
					const c = j < 4 ? 0 : j < 12 ? 1 : 2,
						n = c ? (c === 1 ? j - 4 : j - 12) : j,
						a = 0.5 + j * 0.075,
						k = IO(K(x, a, a + 0.75)),
						sx = ((j * 37) % 100) / 100,
						X = mix(sx * 100, [20, 50, 80][c] + Math.sin(j * 9) * 1.6, k),
						Y = mix(-12 - (j % 5) * 3, P ? 66 : 68, k) - n * (P ? 1.1 : 1.5) * k,
						r = mix((j % 2 ? 1 : -1) * (20 + ((j * 3) % 30)), Math.sin(j * 5) * 5, k);
					e.style.transform = `translate(${X}cqw,${Y}cqh) rotate(${r}deg)`;
				});
				q(".nb").forEach((e, j) => {
					const a = [0.9, 1.4, 2.2][j],
						k = O(K(x, a, a + 1.4));
					e.style.opacity = K(x, a - 0.1, a + 0.3);
					$("b", e).textContent = Math.round([3, 9, 26][j] * k);
				});
			},
		},
		{
			d: 5,
			b: "#E8EBED",
			o: [20, 64],
			h: `${hd(H[3])}<div class="cd ada"><div class="r">${face("ada")}<span></span></div><div class="bb"><b class="p"><span>${F.q[1]}</span></b><b>${F.q[2]}</b></div></div><i class="tp"></i>`,
			f(q, x, _P) {
				say(q, x);
				const c = q(".cd")[0],
					e = q(".cd .face")[0],
					ok = x > 3.15,
					s = q(".r span")[0],
					w = ok ? `${F.q[3]}<small>${F.q[4]}</small>` : F.q[0];
				if (s.dataset.w !== w) {
					s.dataset.w = w;
					s.innerHTML = w;
				}
				q(".bb")[0].style.display = ok ? "none" : "";
				st(e, ok ? "ok" : "");
				lk(e, 0, mix(0, 3.4, IO(K(x, 1.6, 2))));
				const j = K(x, 3.15, 3.8);
				e.style.translate = ok ? `0 ${-22 * Math.sin(j * Math.PI)}%` : "";
				c.style.transform = `translate(-50%,-50%) translateY(${(1 - BK2(K(x, 0.3, 1))) * 60}%)`;
				c.style.opacity = K(x, 0.3, 0.6);
				if (ok) q(".tp")[0].style.opacity = 1 - K(x, 3.15, 3.35);
				else tap(q, x, 2.1, 2.9, q(".p")[0]);
			},
		},
		{
			d: 5,
			b: "#FF8468",
			o: [50, 60],
			h: `${hd(H[4])}${[118, 132, 94, 109].map((_n, j) => `<div class="wn iris" data-style="left:${j % 2 ? 67 : 33}%;top:${j < 2 ? 42 : 79}%">${IM(IMG[j])}<p></p>${PT}</div>`).join("")}`,
			f(q, x, P) {
				say(q, x);
				const V = [118, 132, 94, 109];
				q(".wn").forEach((e, j) => {
					const k = BK2(K(x, 0.4 + j * 0.12, 1 + j * 0.12)),
						z = IO(K(x, 3.5, 4.2)),
						w = j === 2;
					if (P) {
						e.style.left = `${j % 2 ? 74 : 26}%`;
					}
					const dx = w ? mix(0, P ? 24 : 16, z) : 0,
						dy = w ? mix(0, -17, z) : 0;
					e.style.transform = `translate(${dx}cqw,${dy}cqh) scale(${k * (w ? 1 + z * 0.5 : 1 - z * 0.3)})`;
					e.style.opacity = w ? 1 : 1 - z;
					e.style.zIndex = w ? 2 : 1;
					const r = K(x, 1.1 + j * 0.2, 3);
					$("p", e).textContent = eu(
						r < 1 ? V[j] + Math.round((1 - r) * 60 + Math.abs(Math.sin(x * 9 + j)) * 18 * (1 - r)) : V[j],
					);
					const u = $(".cu", e);
					u.style.transform = `translate(${mix(4, 24, (Math.sin(x * 1.7 + j * 2) + 1) / 2)}cqmin,${mix(3, 15, (Math.cos(x * 1.3 + j) + 1) / 2)}cqmin)`;
					u.style.opacity = 1 - z;
				});
			},
		},
		{
			d: 5,
			b: "#E8EBED",
			o: [50, 60],
			h: `${hd(H[5])}<div class="cd iris"><div class="r">${face("iris")}<span></span></div><div class="bb"><b class="p"><i class="fl"></i><span>${F.p[2]}</span></b></div></div><i class="tp"></i>`,
			f(q, x) {
				say(q, x);
				const c = q(".cd")[0],
					e = q(".cd .face")[0],
					ok = x > 3.2,
					s = q(".r span")[0],
					w = ok ? `${F.p[3]}<small>${F.p[4]}</small>` : `${F.p[0]}<small>${F.p[1]}</small>`;
				if (s.dataset.w !== w) {
					s.dataset.w = w;
					s.innerHTML = w;
				}
				q(".fl")[0].style.transform = `scaleX(${K(x, 1.9, 3.1)})`;
				q(".bb")[0].style.display = ok ? "none" : "";
				st(e, ok ? "ok" : "");
				lk(e, 0, mix(0, 3.4, IO(K(x, 1.2, 1.6))));
				const j = K(x, 3.2, 3.85);
				e.style.translate = ok ? `0 ${-22 * Math.sin(j * Math.PI)}%` : "";
				c.style.transform = `translate(-50%,-50%) translateY(${(1 - BK2(K(x, 0.3, 1))) * 60}%)`;
				c.style.opacity = K(x, 0.3, 0.6);
				if (ok) q(".tp")[0].style.opacity = 1 - K(x, 3.2, 3.4);
				else tap(q, x, 1.5, 3.1, q(".p")[0], 1);
			},
		},
		{
			d: 5,
			b: "#6E9FFF",
			o: [30, 56],
			h: `${hd(H[6])}<div class="ed"><p class="x">− ${F.c[0]}</p><p class="y">+ ${F.c[1]}</p><p class="y">+ ${F.c[2]}</p></div><div class="ck"><b></b><b>${F.k[1]}</b></div>`,
			f(q, x) {
				say(q, x);
				const d = q(".ed")[0];
				d.style.opacity = K(x, 0.3, 0.6);
				d.style.transform = `translate(-50%,-50%) translateY(${(1 - BK2(K(x, 0.3, 1))) * 40}%)`;
				q(".ed p").forEach((p, j) => {
					const a = 0.9 + j * 0.5;
					p.style.clipPath = `inset(0 ${100 - K(x, a, a + 0.55) * 100}% 0 0)`;
				});
				const n = Math.round(O(K(x, 2.6, 3.9)) * 23),
					b = q(".ck b");
				b[0].textContent = `${n}/23 ${F.k[0]}`;
				b[0].style.opacity = K(x, 2.4, 2.7);
				b[0].style.transform = `scale(${1 + 0.08 * Math.sin(K(x, 3.9, 4.2) * Math.PI)})`;
				b[1].style.opacity = K(x, 4.2, 4.4);
				b[1].style.transform = `scale(${BK2(K(x, 4.2, 4.6))})`;
			},
		},
		{
			d: 11,
			b: "#fff",
			o: (_P) => [50, 60],
			h: `<div class="hf l"></div><div class="hf r"></div>${hd(H[7])}<p class="nm" data-style="left:var(--nx,13%)">${F.cg[5]}</p><p class="nm" data-style="left:calc(100% - var(--nx,13%))">${F.cg[6]}</p><div class="ag a1">${face("ada")}</div><div class="ag a2">${face("teo")}</div><div class="ag a3">${face("nino")}</div><div class="ag a4">${face("olmo")}</div><p class="bb2 b1" data-style="--k:#FFC535">${F.cg[0]}</p><p class="bb2 b2" data-style="--k:#5CCB8A">${F.cg[1]}</p><p class="bb2 b3 p">${F.cg[1]}</p><p class="pv">${LCK}${F.cg[3]}</p><p class="bb2 b4" data-style="--k:#F08CC0">${F.cg[2]}</p><div class="ok2"><b>${F.cg[4]}</b><div><span class="c1">${CK}${F.cg[5]}</span><span class="c2">${CK}${F.cg[6]}</span></div></div>`,
			f(q, x, P) {
				say(q, x);
				const pos = {
						a1: P ? [14, 38] : [13, 44],
						a2: P ? [14, 57] : [13, 70],
						a3: P ? [86, 38] : [87, 44],
						a4: P ? [86, 57] : [87, 70],
					},
					pv = x > 4 && x < 6.1,
					fin = x > 8;
				Object.entries(pos).forEach(([k, [a, b]], j) => {
					const e = q(`.${k}`)[0],
						f = $(".face", e),
						z = BK2(K(x, 0.4 + j * 0.12, 1 + j * 0.12));
					e.style.left = `${a}%`;
					e.style.top = `${b}%`;
					e.style.transform = `scale(${z})`;
					const L2 = j < 2;
					let lx = L2 ? 3.4 : -3.4,
						ly = 0;
					if (pv && !L2) {
						lx = 0;
						ly = j === 2 ? 3.4 : -3.4;
					}
					if (fin) {
						lx = L2 ? 2.4 : -2.4;
						ly = 2.8;
					}
					lk(f, lx, ly);
					st(f, x > 9.7 ? "ok" : "");
				});
				const bub = (k, a, z, l, t) => {
					const e = q(`.${k}`)[0],
						i = K(x, a, a + 0.35),
						o = K(x, z, z + 0.3);
					e.style.opacity = i * (1 - o);
					e.style[l] = `${P ? 25 : 22}%`;
					e.style.top = `${t}%`;
					e.style.transform = `translateY(calc(-50% + ${(1 - BK2(i)) * 30}%)) scale(${0.9 + 0.1 * BK2(i)})`;
				};
				bub("b1", 1.3, 3.9, "left", P ? 36 : 39);
				bub("b2", 2.7, 3.9, "right", P ? 54 : 60);
				bub("b3", 4.1, 6, "right", P ? 51 : 57);
				bub("b4", 6.3, 7.8, "right", P ? 51 : 57);
				const v = q(".pv")[0];
				v.style.left = P ? "62%" : "60%";
				v.style.top = P ? "63%" : "72%";
				v.style.opacity = K(x, 4.3, 4.6) * (1 - K(x, 6, 6.2));
				const c = q(".ok2")[0],
					g = BK2(K(x, 8, 8.6));
				c.style.opacity = K(x, 8, 8.2);
				c.style.transform = `translate(-50%,-50%) scale(${0.8 + 0.2 * g})`;
				c.style.top = P ? "80%" : "84%";
				q(".c1")[0].style.opacity = K(x, 8.9, 9.05);
				q(".c2")[0].style.opacity = K(x, 9.5, 9.65);
			},
		},
		{
			d: 9,
			b: "#14171A",
			k: "#F1F3F4",
			o: [50, 60],
			h: `${hd(H[8])}${["pc", "cloud", "srv"].map((k, j) => `<div class="hw">${HWS[k]}<p>${F.hy[j]}</p></div>`).join("")}<div class="mv iris">${face("iris", { state: "working" })}</div>${[3, 4, 5].map((j) => `<p class="cap">${F.hy[j]}</p>`).join("")}`,
			f(q, x, P) {
				say(q, x);
				const A = P
					? [
							[27, 70],
							[50, 42],
							[73, 70],
						]
					: [
							[19, 58],
							[50, 50],
							[81, 58],
						];
				q(".hw").forEach((e, j) => {
					const k = BK2(K(x, 0.4 + j * 0.15, 1 + j * 0.15));
					e.style.left = `${A[j][0]}%`;
					e.style.top = `${A[j][1]}%`;
					e.style.transform = `scale(${k})`;
					e.style.opacity = j === (x < 3.4 ? 0 : x < 5.8 ? 1 : 2) || x < 1.2 ? 1 : 0.55;
				});
				q(".ld")[0].style.transform = `scaleY(${1 - IO(K(x, 2.9, 3.4)) * 0.93})`;
				const m = q(".mv")[0],
					e = $(".face", m),
					h1 = IO(K(x, 3.3, 4.2)),
					h2 = IO(K(x, 5.7, 6.6)),
					p = [A[0][0], A[0][1] - (P ? 2 : 3)],
					c = [A[1][0], A[1][1] + (P ? 1 : 2)],
					s2 = [A[2][0], A[2][1]];
				const X = mix(mix(p[0], c[0], h1), s2[0], h2),
					Y = mix(mix(p[1], c[1], h1), s2[1], h2) - (Math.sin(h1 * Math.PI) + Math.sin(h2 * Math.PI)) * 13,
					z = BK2(K(x, 1.1, 1.7));
				m.style.transform = `translate(${X}cqw,${Y}cqh) scale(${z})`;
				const mvg = (h1 > 0 && h1 < 1) || (h2 > 0 && h2 < 1);
				st(e, x > 8 ? "ok" : "");
				lk(e, mvg ? 3.4 : 0, x > 2.4 && x < 3.2 ? 3 : 0);
				const j = K(x, 8, 8.6);
				e.style.translate = x > 8 ? `0 ${-22 * Math.sin(j * Math.PI)}%` : "";
				q(".cap").forEach((e, j) => {
					const a = [1.6, 4, 6.4][j],
						b = [3.1, 5.6, 9.9][j],
						i = K(x, a, a + 0.3);
					e.style.opacity = i * (1 - K(x, b, b + 0.2));
					e.style.transform = `translate(-50%,calc(-50% + ${(1 - BK2(i)) * 30}%))`;
				});
			},
		},
		{
			d: 8,
			b: "#E8EBED",
			o: (P) => (P ? [73, 77] : [84, 60]),
			h: `${hd(H[9])}<div class="rul"><div>${F.ad[0]}<b>${F.ad[3]}</b></div><div>${F.ad[1]}<i><u></u></i></div><div>${F.ad[2]}<b>${F.ad[4]}</b></div></div><div class="lgt">${["pc", "srv"].map((k, j) => `<div class="hw">${HWS[k]}<p>${F.ad[5 + j]}</p></div>`).join("")}</div><div class="mv teo">${face("teo", { state: "working" })}</div><p class="cap dk2">${F.ad[7]}</p><i class="tp"></i>`,
			f(q, x, P) {
				say(q, x);
				const c = q(".rul")[0],
					k = BK2(K(x, 0.3, 1));
				c.style.opacity = K(x, 0.3, 0.6);
				c.style.transform = `translate(-50%,-50%) translateY(${(1 - k) * 40}%)`;
				const A = P
					? [
							[27, 74],
							[73, 74],
						]
					: [
							[64, 58],
							[87, 58],
						];
				q(".hw").forEach((e, j) => {
					const z = BK2(K(x, 0.7 + j * 0.15, 1.3 + j * 0.15));
					e.style.left = `${A[j][0]}%`;
					e.style.top = `${A[j][1]}%`;
					e.style.transform = `scale(${z})`;
					e.style.opacity = j === 0 && x > 4 ? 0.5 : 1;
				});
				const o = IO(K(x, 3.1, 3.35)),
					i = q(".rul i")[0];
				i.style.background = x < 3.2 ? "#14171A" : "#A3ACB3";
				$("u", i).style.transform = `translateX(${(1 - o) * 6}cqmin)`;
				if (x < 3.7) tap(q, x, 2.1, 3.1, i);
				else q(".tp")[0].style.opacity = 0;
				const m = q(".mv")[0],
					e = $(".face", m),
					h = IO(K(x, 3.7, 4.7));
				m.style.transform = `translate(${mix(A[0][0], A[1][0], h)}cqw,${mix(A[0][1] - 2, A[1][1], h) - Math.sin(h * Math.PI) * 13}cqh) scale(${BK2(K(x, 1.2, 1.8)) * 0.86})`;
				st(e, x > 6 ? "ok" : "");
				lk(e, h > 0 && h < 1 ? 3.4 : x > 2.2 && x < 3.7 ? -3.4 : 0, 0);
				const g = K(x, 5.1, 5.5);
				const l = q(".cap")[0];
				l.style.opacity = g;
				l.style.transform = `translate(-50%,calc(-50% + ${(1 - BK2(g)) * 30}%))`;
			},
		},
		{
			d: 6,
			b: "#E8EBED",
			o: (P) => (P ? [74, 72] : [76, 58]),
			h: `${hd(F.title, "xl").replace(/([.])<\/i><\/span> /, "$1</i></span><em></em>")}<div class="tri">${face("ada")}${face("iris")}${face("teo")}</div>`,
			f(q, x) {
				say(q, x, 0.5);
				q(".tri .face").forEach((e, j) => {
					const a = 1 + j * 0.16,
						k = BK2(K(x, a, a + 0.7));
					e.style.transform = `translateY(${(1 - k) * 160}%)`;
					lk(e, [2.6, 0, -2.6][j] * (1 - K(x, 2.6, 2.9)), -3.4 * K(x, 2.6, 2.9));
					const o = x > 5;
					st(e, o ? "ok" : "");
					e.style.translate = o ? `0 ${-17 * Math.sin(K(x, 5 + j * 0.1, 5.5 + j * 0.1) * Math.PI)}%` : "";
				});
			},
		},
	];
};
function tap(q, x, a, b, el, keep) {
	const e = q(".tp")[0],
		R = $("#fi").getBoundingClientRect(),
		r = el.getBoundingClientRect(),
		X = r.left - R.left + r.width * (keep ? 0.88 : 0.5),
		Y = r.top - R.top + r.height * 0.62,
		k = IO(K(x, a, a + 0.45)),
		dn = keep ? K(x, a + 0.4, a + 0.5) - K(x, b, b + 0.15) : Math.sin(K(x, b - 0.25, b + 0.15) * Math.PI);
	e.style.left = `${mix(R.width * 0.82, X, k)}px`;
	e.style.top = `${mix(R.height * 1.1, Y, k)}px`;
	e.style.transform = `scale(${1 - 0.25 * dn})`;
	e.style.opacity = k * (1 - K(x, b + 0.15, b + 0.4));
}

const WIPE = 0.7;
const ICON = (paths) =>
	`<svg width="22" height="22" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${paths}</svg>`;
const SPEAKER = '<path d="M3 7.500h3L10.500 4v12L6 12.500H3z"/>';
const PLAY =
	'<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path fill="currentColor" d="M5 2.500l12 7.500-12 7.500z"/></svg>';
const PAUSE =
	'<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path fill="currentColor" d="M5 3h3.500v14H5zM11.500 3H15v14h-3.500z"/></svg>';

let Sc = [];
let total = 0;
let now = 0;
let run = false;
let want = !matchMedia("(prefers-reduced-motion: reduce)").matches;
let visible = false;
let halted = false;
let last = 0;
const sound = { on: false, context: null, buffer: null, source: null, from: 0, at: 0 };

function build() {
	Sc = scenes();
	total = 0;
	const fi = $("#fi");
	const x = words();
	paint(
		fi,
		Sc.map(
			(s, j) =>
				`<div class="sn"${j === 8 ? " data-dark" : ""}>${s.h}${COMING.has(j) ? `<span class="tag">${x.soon}</span>` : ""}</div>`,
		).join(""),
	);
	$$(":scope > .sn", fi).forEach((e, j) => {
		const s = Sc[j];
		s.a = total;
		total += s.d;
		s.e = e;
		e.style.background = s.b;
		if (s.k) e.style.color = s.k;
		const found = {};
		s.q = (k) => (found[k] ??= $$(k, e));
	});
	paint(
		$("#sg"),
		Sc.map(
			(s, j) =>
				`<button type="button" data-style="--d:${s.d}" aria-label="${j + 1}. ${x.ch[j]}${COMING.has(j) ? `, ${x.soon}` : ""}"><i></i></button>`,
		).join(""),
	);
	$$("#sg button").forEach((b, j) => {
		b.onclick = () => {
			now = Sc[j].a + 0.01;
			draw();
			play();
		};
	});
	/* The film in words: its titles, with what the pictures alone say, and what is not there yet. */
	const more = {
		7: ` ${x.cg.slice(0, 3).join(" ")} ${x.cg[4]}.`,
		8: ` ${x.hy.slice(3).join(". ")}.`,
		9: ` ${x.ad[7]}.`,
	};
	$("#trl").innerHTML = [...x.t.slice(0, -1), x.title]
		.map((line, j) => `<li>${line}${more[j] ?? ""}${COMING.has(j) ? ` (${x.soon})` : ""}</li>`)
		.join("");
	$("#fs").setAttribute("aria-label", x.full);
	draw();
}

function draw() {
	const fi = $("#fi");
	const tall = fi.clientWidth < fi.clientHeight;
	const c = Sc.findIndex((s, j) => now >= s.a && (now < s.a + s.d || j === Sc.length - 1));
	Sc.forEach((s, j) => {
		const x = now - s.a;
		const on = j === c || (j === c - 1 && now - Sc[c].a < WIPE);
		s.e.style.visibility = on ? "visible" : "hidden";
		if (!on) return;
		s.f(s.q, Math.min(x, s.d + WIPE), tall);
		for (const one of s.q(".face")) look(one, halted ? "asleep" : (one.state ?? one.dataset.state), one.gaze);
		const w = j === c && j ? IO(K(x, 0, WIPE)) : 1;
		const o = typeof s.o === "function" ? s.o(tall) : (s.o ?? [50, 50]);
		s.e.style.clipPath = w < 1 ? `circle(${w * 150}% at ${o[0]}% ${o[1]}%)` : "none";
	});
	for (const [j, e] of $$("#sg i").entries())
		e.style.setProperty("--p", `${K(now, Sc[j].a, Sc[j].a + Sc[j].d) * 100}%`);
	const clock = (v) => `${Math.floor(v / 60)}:${String(Math.floor(v % 60)).padStart(2, "0")}`;
	$("#tm").textContent = `${clock(now)} / ${clock(total)}`;
}

function silence() {
	if (!sound.source) return;
	sound.source.stop();
	sound.source.disconnect();
	sound.source = null;
}
function play() {
	silence();
	if (!sound.on || !sound.buffer || !run) return;
	const source = sound.context.createBufferSource();
	source.buffer = sound.buffer;
	source.connect(sound.context.destination);
	source.start(0, Math.min(now, total - 0.01));
	sound.source = source;
	sound.from = sound.context.currentTime;
	sound.at = now;
}
function speaker() {
	const b = $("#au");
	b.setAttribute("aria-pressed", String(sound.on));
	b.setAttribute("aria-label", words().sound[Number(sound.on)]);
	b.innerHTML =
		sound.on && !sound.buffer
			? '<span class="wait"><i></i><i></i><i></i></span>'
			: ICON(
					SPEAKER +
						(sound.on
							? '<path d="M13 7.500c1.300 1.400 1.300 3.600 0 5M15.500 5.200c2.600 2.700 2.600 6.900 0 9.600"/>'
							: '<path d="M13.500 8l4 4M17.500 8l-4 4"/>'),
				);
}
/* Music and effects are one track, in step with the film. It is fetched when first asked for. */
async function turn(on) {
	sound.on = on;
	speaker();
	if (!on) return silence();
	sound.context ??= new AudioContext();
	await sound.context.resume();
	if (!sound.buffer) {
		const track = await fetch("/film.mp3");
		sound.buffer = await sound.context.decodeAudioData(await track.arrayBuffer());
		speaker();
	}
	play();
}

function tick(time) {
	if (!run) return;
	if (sound.source) now = sound.at + sound.context.currentTime - sound.from;
	else now += Math.min(0.1, (time - last) / 1000);
	last = time;
	if (now >= total) {
		now = 0;
		play();
	}
	draw();
	requestAnimationFrame(tick);
}

function sync() {
	const going = want && visible && !halted;
	$("#fi").classList.toggle("off", !going);
	if (going && !run) {
		run = true;
		last = performance.now();
		requestAnimationFrame(tick);
	} else if (!going) run = false;
	play();
	const b = $("#pp");
	b.setAttribute("aria-label", want ? words().pause : words().play);
	b.innerHTML = want ? PAUSE : PLAY;
}

/** Brings the film onto the page. */
export function film() {
	build();
	/* Where less motion is asked it waits on its first scene, already drawn, until it is played. */
	if (!want) {
		now = 2;
		draw();
	}
	for (const b of $$(".fc button")) b.disabled = false;
	$("#pp").onclick = $("#fi").onclick = () => {
		want = !want;
		sync();
	};
	$("#au").onclick = () => turn(!sound.on);
	$("#fs").onclick = () => (document.fullscreenElement ? document.exitFullscreen() : $(".fw").requestFullscreen?.());
	new IntersectionObserver(
		(entries) => {
			visible = entries[0].isIntersecting;
			sync();
		},
		{ threshold: 0.35 },
	).observe($("#fi"));
	new ResizeObserver(draw).observe($("#fi"));
	document.addEventListener("visibilitychange", () => {
		last = performance.now();
	});
	speaker();
	sync();
	return {
		halt(value) {
			halted = value;
			draw();
			sync();
		},
		/* Another language: the same scenes with its words, and a sound made again. */
		remake() {
			build();
			sync();
			speaker();
		},
	};
}
