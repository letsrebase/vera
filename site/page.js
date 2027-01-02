// What the landing page draws and what a visitor can try on it. The prose is in index.html; the words here are the ones
// of the things to operate. The film is in film.js and is loaded after the first view.
import { face, paint } from "./face.js";

/* The day of the first release, the address of its downloads: the main button then names the visitor's system. */
const RELEASE = "";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const logo = (name) => `<svg class="lg" aria-hidden="true"><use href="#l-${name}"/></svg>`;
const LOCK =
	'<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 9h10v8H5zM7 9V6.500a3 3 0 0 1 6 0V9"/></svg>';
const FOLDER =
	'<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linejoin="round" aria-hidden="true"><path d="M2.500 5.500h5l1.500 2h8.500v8h-15z"/></svg>';

const HARDWARE = {
	pc: '<svg class="hw1" viewBox="0 0 120 90" aria-hidden="true"><rect class="ld" x="20" y="8" width="80" height="58" rx="7" fill="currentColor"/><rect x="6" y="68" width="108" height="8" rx="4" fill="#A3ACB3"/></svg>',
	cloud:
		'<svg class="hw1" viewBox="0 0 190 120" aria-hidden="true"><path fill="currentColor" d="M48 108a36 36 0 0 1-4-72 50 50 0 0 1 96-6 40 40 0 0 1 4 78z"/></svg>',
	srv: '<svg class="hw1" viewBox="0 0 120 90" aria-hidden="true"><g fill="currentColor"><rect x="18" y="4" width="84" height="25" rx="7"/><rect x="18" y="33" width="84" height="25" rx="7"/><rect x="18" y="62" width="84" height="25" rx="7"/></g><g fill="#A3ACB3"><circle cx="91" cy="16.500" r="3.500"/><circle cx="91" cy="45.500" r="3.500"/><circle cx="91" cy="74.500" r="3.500"/></g></svg>',
};

const WORDS = {
	it: {
		euro: (n) => `${n}\u00a0€`,
		download: { mac: "Scarica per macOS", win: "Scarica per Windows", linux: "Scarica per Linux" },
		film: "Filmato: gli agenti riordinano la posta, trovano un volo, correggono un sito, si accordano con quelli di una collega, cambiano computer e seguono le regole del team. Il testo completo è sotto.",
		stop: [
			"Ferma tutto",
			"Riprendi",
			"Prova: vale per tutta la pagina.",
			"Tutto fermo. Nulla è andato perso.",
			"Il lavoro riprende da dove era.",
		],
		co: {
			you: "Tu",
			other: "Sara",
			topics: ["Trovare un orario", "Una consegna", "Uno sconto"],
			topicsLabel: "Di che cosa",
			shares: "Sara condivide",
			what: ["Orari liberi", "Stato dei lavori", "Condizioni per i clienti"],
			hint: "Prova a togliere un permesso a Sara.",
			mine: "I tuoi agenti: Ada e Teo.",
			private: "Nino e Olmo si consultano. Lo vede solo Sara.",
			ask: (q) => `Gli agenti di Luca chiedono: ${q} Rispondo?`,
			yes: "Rispondi",
			no: "Non ora",
			nope: "Sara preferisce non rispondere.",
			other_way: "Ada te lo dice e propone un’altra strada",
			both: "Confermato da te e da Sara",
			talks: [
				{
					q: "quando sei libera?",
					m: [
						["ada", "Luca e Sara devono rivedere il listino. Quando è libera?"],
						["nino", "Giovedì dalle 15 alle 17. Venerdì no."],
					],
					o: "Giovedì alle 15",
					s: "Nei due calendari",
				},
				{
					q: "a che punto è il catalogo?",
					m: [
						["ada", "Alveare aspetta il catalogo. Quando possiamo consegnarlo?"],
						["olmo", "Le copie arrivano giovedì alle 11. Serve il furgone."],
						["private"],
						["nino", "Il furgone è libero venerdì mattina."],
						["teo", "Allora venerdì. Aggiorno la pagina del catalogo per le 9."],
					],
					o: "Venerdì alle 10, con il furgone di Sara",
					s: "Consegna prenotata, pagina programmata",
				},
				{
					q: "quanto sconto possiamo fare?",
					m: [
						["ada", "Quanto sconto possiamo proporre ad Alveare?"],
						["private"],
						["nino", "Fino al 5%, con la consegna in due parti. Il motivo resta a Sara."],
					],
					o: "5%, consegna in due parti",
					s: "La proposta è pronta da inviare",
				},
			],
		},
		hy: {
			job: "Lavoro",
			mode: "Chi sceglie",
			jobs: ["Un video dalle tue foto", "Un prezzo ogni ora", "Le prove del sito"],
			places: ["Il tuo portatile", "Cloud", "Il tuo server"],
			modes: ["Automatico", "Scelgo io"],
			lid: ["Chiudi il portatile", "Riapri il portatile"],
			why: [
				"Le foto sono qui. Le copia nel cloud, per poter continuare.",
				"Deve lavorare anche di notte.",
				"Il server è libero e più veloce.",
			],
			closed: "Il portatile è chiuso: continua nel cloud.",
			chosen: "Hai scelto tu. Tocca un altro posto per spostarlo.",
			waits: "Il portatile è chiuso: il lavoro aspetta.",
		},
		tm: {
			rules: "Regole del team",
			what: "Cosa succede",
			names: ["Usare i computer personali", "Scrivere ai clienti", "Limite per persona, al mese"],
			values: [null, ["Libero", "Con conferma", "No"], [50, 100, 200]],
			stop: ["Ferma tutto il team", "Riprendi"],
			off: "Fermo. Nulla è andato perso.",
			computers: ["Teo passa al server del team.", "Teo lavora sul portatile di Paolo."],
			clients: [
				"Nino invia la proposta.",
				"Nino prepara la proposta. Sara la conferma.",
				"Nino prepara solo una bozza.",
			],
			limit: [
				"Ada si è fermata a 50\u00a0€ e chiede.",
				"Ada lavora: 62\u00a0€ su 100\u00a0€.",
				"Ada lavora: 62\u00a0€ su 200\u00a0€.",
			],
			who: ["Paolo", "Sara", "Luca"],
		},
		pr: {
			group: "Progetto",
			list: [
				{
					n: "Casa al lago",
					s: [
						[
							"Il preventivo è approvato.",
							"gmail",
							"Mail di Giulia, ieri",
							"Per noi va bene, procedete con la seconda versione.",
						],
						[
							"Il permesso arriva entro il 14 gennaio.",
							"drive",
							"Ricevuta.pdf",
							"Termine del procedimento: 14 gennaio.",
						],
						[
							"Le tegole arrivano una settimana dopo.",
							"wa",
							"WhatsApp del fornitore, oggi",
							"Ci serve una settimana in più, arrivano il 18.",
						],
					],
				},
				{
					n: "Fiera di marzo",
					s: [
						["Lo stand è prenotato.", "gmail", "Mail dell’organizzatore", "Confermiamo lo stand B12."],
						["Sara pensa ai pannelli.", "slack", "Canale fiera, ieri", "Ai pannelli penso io."],
						["Mancano due hotel.", "gcal", "Calendario, 17 marzo", "Arrivo a Bologna, alloggio da prenotare."],
					],
				},
				{
					n: "Sito Studio Nord",
					s: [
						["Il modulo funziona anche su iPhone.", "github", "Modifica unita, stamattina", "23 prove superate su 23."],
						["La nuova area clienti è in prova.", "linear", "Card, in corso", "Manca la pagina dei documenti."],
						["Sara vuole rivedere i testi.", "slack", "Canale sito, oggi", "Li rileggo prima di pubblicare."],
					],
				},
			],
		},
		have: {
			cards: [
				["I tuoi servizi", "Posta, calendario, file, messaggi e progetti restano dove sono."],
				["I tuoi computer", "Scegli le cartelle, e se possono leggerle o lavorarci."],
				["Le tue configurazioni", "Le regole e le abilità create in altri strumenti si importano in un passaggio."],
				["Il tuo modo di pagare", "Un account, una chiave, oppure l’utilizzo incluso con un limite."],
			],
			folders: [
				["Progetti", "ci lavora"],
				["Documenti", "legge"],
				["Privato", "chiusa"],
			],
			imports: [
				["Abilità", "12"],
				["Regole", "4"],
				["Connettori", "3"],
			],
			pay: ["Incluso", "Chiave", "Account"],
			how: ["al mese, poi si ferma e chiede", "Paghi il fornitore", "Vale il tuo piano"],
			yours: ["", "La tua chiave", "Il tuo account"],
		},
	},
	en: {
		euro: (n) => `€${n}`,
		download: { mac: "Download for macOS", win: "Download for Windows", linux: "Download for Linux" },
		film: "Film: agents sort the mail, find a flight, fix a website, settle things with the agents of a colleague, change computer and follow the rules of the team. The full text is below.",
		stop: [
			"Stop everything",
			"Resume",
			"Try it: it works on the whole page.",
			"Everything stopped. Nothing was lost.",
			"Work resumes from where it was.",
		],
		co: {
			you: "You",
			other: "Sara",
			topics: ["Find a time", "A delivery", "A discount"],
			topicsLabel: "About what",
			shares: "Sara shares",
			what: ["Free hours", "Work in progress", "Terms for clients"],
			hint: "Try taking a permission away from Sara.",
			mine: "Your agents: Ada and Teo.",
			private: "Nino and Olmo talk it over. Only Sara sees it.",
			ask: (q) => `Luca’s agents ask: ${q} Shall I answer?`,
			yes: "Answer",
			no: "Not now",
			nope: "Sara would rather not answer.",
			other_way: "Ada tells you and suggests another way",
			both: "Approved by you and Sara",
			talks: [
				{
					q: "when are you free?",
					m: [
						["ada", "Luca and Sara need to go over the price list. When is she free?"],
						["nino", "Thursday from 3 to 5. Not Friday."],
					],
					o: "Thursday at 3 pm",
					s: "In both calendars",
				},
				{
					q: "how is the catalogue going?",
					m: [
						["ada", "Alveare is waiting for the catalogue. When can we deliver?"],
						["olmo", "The copies arrive on Thursday at 11. We need the van."],
						["private"],
						["nino", "The van is free on Friday morning."],
						["teo", "Friday, then. I will update the catalogue page for 9."],
					],
					o: "Friday at 10, with Sara’s van",
					s: "Delivery booked, page scheduled",
				},
				{
					q: "what discount can we give?",
					m: [
						["ada", "What discount can we offer Alveare?"],
						["private"],
						["nino", "Up to 5%, delivered in two parts. The reason stays with Sara."],
					],
					o: "5%, delivered in two parts",
					s: "The proposal is ready to send",
				},
			],
		},
		hy: {
			job: "Job",
			mode: "Who chooses",
			jobs: ["A video from your photos", "A price every hour", "The website tests"],
			places: ["Your laptop", "Cloud", "Your server"],
			modes: ["Automatic", "I choose"],
			lid: ["Close the laptop", "Open the laptop"],
			why: [
				"The photos are here. It copies them to the cloud, to be able to go on.",
				"It has to work at night too.",
				"The server is free, and faster.",
			],
			closed: "The laptop is closed: it goes on in the cloud.",
			chosen: "You chose it. Tap another place to move it.",
			waits: "The laptop is closed: the job waits.",
		},
		tm: {
			rules: "Team rules",
			what: "What happens",
			names: ["Use personal computers", "Write to clients", "Limit for each person, a month"],
			values: [null, ["Free", "With approval", "No"], [50, 100, 200]],
			stop: ["Stop the whole team", "Resume"],
			off: "Stopped. Nothing was lost.",
			computers: ["Teo moves to the team server.", "Teo works on Paolo’s laptop."],
			clients: [
				"Nino sends the proposal.",
				"Nino prepares the proposal. Sara approves it.",
				"Nino only prepares a draft.",
			],
			limit: ["Ada stopped at €50 and asks.", "Ada is working: €62 of €100.", "Ada is working: €62 of €200."],
			who: ["Paolo", "Sara", "Luca"],
		},
		pr: {
			group: "Project",
			list: [
				{
					n: "Lake house",
					s: [
						[
							"The quote is approved.",
							"gmail",
							"Mail from Giulia, yesterday",
							"Fine with us, go ahead with the second version.",
						],
						["The permit is due by 14 January.", "drive", "Receipt.pdf", "Deadline of the procedure: 14 January."],
						[
							"The roof tiles are a week late.",
							"wa",
							"WhatsApp from the supplier, today",
							"We need one more week, they arrive on the 18th.",
						],
					],
				},
				{
					n: "March trade fair",
					s: [
						["The stand is booked.", "gmail", "Mail from the organiser", "We confirm stand B12."],
						["Sara takes care of the panels.", "slack", "Fair channel, yesterday", "I will do the panels."],
						["Two hotels are missing.", "gcal", "Calendar, 17 March", "Arrival in Bologna, rooms to book."],
					],
				},
				{
					n: "Studio Nord website",
					s: [
						["The form works on iPhone too.", "github", "Change merged, this morning", "23 tests passed out of 23."],
						["The new client area is being tested.", "linear", "Card, in progress", "The documents page is missing."],
						[
							"Sara wants to go over the texts.",
							"slack",
							"Website channel, today",
							"I will read them before we publish.",
						],
					],
				},
			],
		},
		have: {
			cards: [
				["Your services", "Mail, calendar, files, messages and projects stay where they are."],
				["Your computers", "You choose the folders, and whether agents may read them or work in them."],
				["Your setup", "Rules and skills made in other tools come over in one step."],
				["Your way to pay", "An account, a key, or the included usage with a limit."],
			],
			folders: [
				["Projects", "works here"],
				["Documents", "reads"],
				["Private", "closed"],
			],
			imports: [
				["Skills", "12"],
				["Rules", "4"],
				["Connectors", "3"],
			],
			pay: ["Included", "Key", "Account"],
			how: ["a month, then it stops and asks", "You pay the provider", "Your plan applies"],
			yours: ["", "Your key", "Your account"],
		},
	},
};

const language = () => (document.documentElement.lang === "it" ? "it" : "en");
const words = () => WORDS[language()];
/* "Stop everything": every agent of the page closes its eyes. */
let halted = false;
const stateOf = (state) => (halted ? "asleep" : state);
const agent = (name, state = "ready", lod = 1, lively = false) => face(name, { state: stateOf(state), lod, lively });

/* ---------- the button of the first release ---------- */
function download() {
	if (!RELEASE) return;
	const u = navigator.userAgent;
	const system = /Android|iPhone|iPad/.test(u)
		? ""
		: /Mac/.test(u)
			? "mac"
			: /Win/.test(u)
				? "win"
				: /Linux/.test(u)
					? "linux"
					: "";
	if (!system) return;
	for (const button of $$("a.main")) {
		button.href = RELEASE;
		$("use", button).setAttribute("href", `#l-${{ mac: "apple", win: "windows", linux: "linux" }[system]}`);
		$(".say", button).textContent = words().download[system];
		button.setAttribute("aria-label", words().download[system]);
	}
}

/* ---------- the colleagues' agents: what they say depends on what Sara shares ---------- */
let topic = 1;
let told = false;
let timer = 0;
const allowed = [true, true, true];
const COLOURS = { ada: "#FFC535", teo: "#6E9FFF", nino: "#5CCB8A", olmo: "#F08CC0" };

function colleagues() {
	const x = words().co;
	const box = $("#csc");
	box.setAttribute("aria-label", x.topicsLabel);
	box.innerHTML = x.topics.map((n, j) => `<button type="button" aria-pressed="${j === topic}">${n}</button>`).join("");
	$$("button", box).forEach((b, j) => {
		b.onclick = () => {
			told = true;
			topic = j;
			colleagues();
			$$("button", box)[j].focus({ preventScroll: true });
		};
	});
	paint(
		$("#cl"),
		`<header><span>${x.you}</span><div class="fcs">${agent("ada")}${agent("teo")}</div></header><p class="hn">${x.mine}</p><p class="hn">${x.hint}</p>`,
	);
	paint(
		$("#cr"),
		`<header><span>${x.other}</span><div class="fcs">${agent("nino")}${agent("olmo")}</div></header><div class="shr" role="group" aria-label="${x.shares}">${x.what.map((n, j) => `<label><span>${n}</span><input type="checkbox" role="switch" ${allowed[j] ? "checked" : ""}></label>`).join("")}</div>`,
	);
	$$("#cr input").forEach((input, j) => {
		input.onchange = () => {
			told = true;
			allowed[j] = input.checked;
			topic = j;
			colleagues();
			$$("#cr input")[j].focus({ preventScroll: true });
		};
	});
	talk();
}

function talk() {
	clearTimeout(timer);
	const x = words().co;
	const about = x.talks[topic];
	const log = $("#cln");
	paint(log, "");
	const add = (markup) => {
		const holder = document.createElement("div");
		log.append(holder);
		holder.className = "said";
		paint(holder, markup);
		return holder.firstElementChild;
	};
	const line = ([who, text]) => {
		const theirs = who === "nino" || who === "olmo";
		const bubble = `<p data-style="--k:${COLOURS[who]}">${text}</p>`;
		add(
			`<div class="ln2${theirs ? " r" : ""}">${theirs ? bubble + agent(who, "ready", 0) : agent(who, "ready", 0) + bubble}</div>`,
		);
	};
	let next = 0;
	const go = (answered) => {
		if (halted) return;
		const m = about.m[next];
		if (!m) return void add(`<div class="ag2">${about.o}<small>${x.both}. ${about.s}.</small></div>`);
		if (next === 1 && !answered && !allowed[topic]) {
			const card = add(
				`<div class="ask2"><span>${x.ask(about.q)}</span><div><button type="button" class="pri">${x.yes}</button><button type="button" class="sec">${x.no}</button></div></div>`,
			);
			const [yes, no] = $$("button", card);
			yes.onclick = () => {
				card.parentElement.remove();
				go(true);
			};
			no.onclick = () => {
				card.parentElement.remove();
				line(["nino", x.nope]);
				add(`<div class="ag2">${x.other_way}</div>`);
			};
			return;
		}
		next++;
		if (m[0] === "private") add(`<div class="pr">${LOCK}<span>${x.private}</span></div>`);
		else line(m);
		timer = setTimeout(() => go(answered), still ? 0 : m[0] === "private" ? 1500 : 1250);
	};
	go(false);
}

/* ---------- where they work: three jobs, three places ---------- */
const PLACES = ["pc", "cloud", "srv"];
let job = 0;
let open = true;
let byHand = false;
let chosen = "pc";
let was = "";

function places(focus) {
	const x = words().hy;
	const who = ["iris", "ada", "teo"][job];
	const at = byHand ? chosen : job === 0 ? (open ? "pc" : "cloud") : job === 1 ? "cloud" : "srv";
	const waits = byHand && at === "pc" && !open;
	const why = waits ? x.waits : byHand ? x.chosen : job === 0 && !open ? x.closed : x.why[job];
	const tag = byHand ? "button" : "div";
	const box = $("#hy");
	paint(
		box,
		`<div class="csc" role="group" aria-label="${x.job}">${x.jobs.map((n, j) => `<button type="button" data-job="${j}" aria-pressed="${j === job}">${n}</button>`).join("")}</div><div class="hst"><div class="htl">${PLACES.map((k, j) => `<${tag} class="hti ${k === at ? "on" : ""} ${k === "pc" && !open ? "shut" : ""}" data-place="${k}"${byHand ? ` type="button" aria-pressed="${k === at}"` : ""}>${HARDWARE[k]}<b>${x.places[j]}</b></${tag}>`).join("")}<div class="hag" data-style="--at:${PLACES.indexOf(at)}">${agent(who, waits ? "asleep" : "working", 2)}</div></div><div class="hct"><p aria-live="polite">${why}</p><div><div class="sg3" role="group" aria-label="${x.mode}">${x.modes.map((n, j) => `<button type="button" data-mode="${j}" aria-pressed="${j === Number(byHand)}">${n}</button>`).join("")}</div><button type="button" class="sec" data-lid>${x.lid[open ? 0 : 1]}</button></div></div></div>`,
	);
	/* The agent jumps to its new place. */
	if (was && was !== at && !still) {
		const d = PLACES.indexOf(was) - PLACES.indexOf(at);
		$(".hag", box).animate(
			[{ translate: `${d * 100}% 0` }, { translate: `${d * 50}% -26%`, offset: 0.5 }, { translate: "0 0" }],
			{ duration: 650, easing: "cubic-bezier(.4,0,.2,1)" },
		);
	}
	was = at;
	for (const b of $$("[data-job]", box))
		b.onclick = () => {
			job = Number(b.dataset.job);
			places(`[data-job="${job}"]`);
		};
	for (const b of $$("[data-mode]", box))
		b.onclick = () => {
			byHand = b.dataset.mode === "1";
			chosen = at;
			places(`[data-mode="${b.dataset.mode}"]`);
		};
	$("[data-lid]", box).onclick = () => {
		open = !open;
		places("[data-lid]");
	};
	if (byHand)
		for (const b of $$("[data-place]", box))
			b.onclick = () => {
				chosen = b.dataset.place;
				places(`[data-place="${chosen}"]`);
			};
	if (focus) $(focus, box).focus({ preventScroll: true });
}

/* ---------- the rules of a team ---------- */
const rules = [1, 1, 1];
let teamStopped = false;
const TEAM = [
	["teo", "PG", "#C9BDF0"],
	["nino", "SR", "#A9D8C6"],
	["ada", "LF", "#F6D58A"],
];

function team(focus) {
	const x = words().tm;
	const outcome = [x.computers[rules[0] ? 1 : 0], x.clients[rules[1]], x.limit[rules[2]]];
	const working = [true, rules[1] !== 1, rules[2] !== 0];
	const box = $("#tm2");
	paint(
		box,
		`<div class="tru"><h3>${x.rules}</h3><div class="trr"><span>${x.names[0]}</span><input type="checkbox" role="switch" aria-label="${x.names[0]}" ${rules[0] ? "checked" : ""}></div>${[1, 2].map((k) => `<div class="trr"><span>${x.names[k]}</span><div class="sg3" role="group" aria-label="${x.names[k]}">${x.values[k].map((v, j) => `<button type="button" data-rule="${k}" data-value="${j}" aria-pressed="${j === rules[k]}">${typeof v === "number" ? words().euro(v) : v}</button>`).join("")}</div></div>`).join("")}<button type="button" class="${teamStopped ? "pri blk" : "sec"}" data-stop>${x.stop[Number(teamStopped)]}</button></div><div class="tpp" aria-live="polite"><h3>${x.what}</h3>${TEAM.map(([name, initials, tint], k) => `<div class="tpr">${agent(name, teamStopped ? "asleep" : working[k] ? "working" : "ready")}<div><b>${teamStopped ? x.off : outcome[k]}</b><small><i data-style="--u:${tint}">${initials}</i>${x.who[k]}</small></div></div>`).join("")}</div>`,
	);
	$(".trr input", box).onchange = (e) => {
		rules[0] = e.target.checked ? 1 : 0;
		team(".trr input");
	};
	for (const b of $$("[data-rule]", box))
		b.onclick = () => {
			rules[Number(b.dataset.rule)] = Number(b.dataset.value);
			team(`[data-rule="${b.dataset.rule}"][data-value="${b.dataset.value}"]`);
		};
	$("[data-stop]", box).onclick = () => {
		teamStopped = !teamStopped;
		team("[data-stop]");
	};
	if (focus) $(focus, box).focus({ preventScroll: true });
}

/* ---------- projects ---------- */
let project = 0;
let source = 2;

function projects(focus) {
	const x = words().pr;
	const p = x.list[project];
	const box = $("#pj");
	const s = p.s[source];
	box.innerHTML = `<div class="csc" role="group" aria-label="${x.group}">${x.list.map((d, j) => `<button type="button" data-project="${j}" aria-pressed="${j === project}">${d.n}</button>`).join("")}</div><div class="pjb"><p>${p.s.map((one, j) => `<button type="button" data-source="${j}" aria-expanded="${j === source}">${one[0]}</button>`).join(" ")}</p><blockquote>${logo(s[1])}<div><small>${s[2]}</small>${s[3]}</div></blockquote></div>`;
	for (const b of $$("[data-project]", box))
		b.onclick = () => {
			project = Number(b.dataset.project);
			source = 2;
			projects(`[data-project="${project}"]`);
		};
	for (const b of $$("[data-source]", box))
		b.onclick = () => {
			source = Number(b.dataset.source);
			projects(`[data-source="${source}"]`);
		};
	if (focus) $(focus, box).focus({ preventScroll: true });
}

/* ---------- start from what you have ---------- */
let pay = 0;
let cap = 20;

function have() {
	const x = words().have;
	const e = words().euro;
	const box = $("#hv");
	const visuals = [
		`<div class="lgg" aria-hidden="true">${["gmail", "gcal", "drive", "slack", "wa", "notion", "linear", "github"].map((k) => `<span>${logo(k)}</span>`).join("")}</div>`,
		`<div class="fdr">${x.folders.map((f, j) => `<div>${j === 2 ? LOCK : FOLDER}<span>${f[0]}</span><small>${f[1]}</small></div>`).join("")}</div>`,
		`<div class="imp"><ul>${x.imports.map((f) => `<li>${f[0]}<b>${f[1]}</b></li>`).join("")}</ul><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.200" aria-hidden="true"><path d="M3 10h13M11 5l5 5-5 5"/></svg>${agent("teo", "ready", 1)}</div>`,
		`<div class="lmt"><div class="sg3" role="group" aria-label="${x.cards[3][0]}">${x.pay.map((p, j) => `<button type="button" aria-pressed="${j === pay}">${p}</button>`).join("")}</div><div>${pay ? `<p class="o1">${x.yours[pay]}<small>${x.how[pay]}</small></p>` : `<output for="cap">${e(cap)}<small>${x.how[0]}</small></output><input id="cap" type="range" min="5" max="100" step="5" value="${cap}" aria-label="${x.how[0]}">`}</div></div>`,
	];
	paint(
		box,
		visuals
			.map((v, j) => `<div><div class="vz">${v}</div><div><h3>${x.cards[j][0]}</h3><p>${x.cards[j][1]}</p></div></div>`)
			.join(""),
	);
	$$(".sg3 button", box).forEach((b, j) => {
		b.onclick = () => {
			pay = j;
			have();
			$$(".sg3 button", box)[j].focus({ preventScroll: true });
		};
	});
	const range = $("#cap");
	if (range)
		range.oninput = () => {
			cap = Number(range.value);
			$(".lmt output").firstChild.textContent = e(cap);
		};
}

/* ---------- the page ---------- */
function stopButton() {
	const x = words().stop;
	$("#stp").textContent = x[Number(halted)];
	$("#stt").textContent = x[halted ? 3 : 2];
}
function heads() {
	paint($("#pk"), ["ada", "iris", "teo"].map((a) => `<span>${agent(a, "ready", 2, true)}</span>`).join(""));
	paint($("#swf"), ["ada", "teo", "iris"].map((a) => agent(a, "working", 2)).join(""));
}
function draw() {
	heads();
	download();
	stopButton();
	$("#fi").setAttribute("aria-label", words().film);
	colleagues();
	have();
	places();
	team();
	projects();
}

let film;
$("#stp").onclick = () => {
	halted = !halted;
	draw();
	if (!halted) $("#stt").textContent = words().stop[4];
	film?.halt(halted);
};
draw();
/* The talk begins when it is first seen. */
new IntersectionObserver(
	(entries, observer) => {
		if (!entries[0].isIntersecting) return;
		observer.disconnect();
		if (!told) talk();
		told = true;
	},
	{ threshold: 0.3 },
).observe($("#cln"));
new MutationObserver(() => {
	draw();
	film?.remake();
}).observe(document.documentElement, { attributeFilter: ["lang"] });

/* The film is drawn after the first view. */
const later = () =>
	import("./film.js").then((module) => {
		film = module.film();
		if (halted) film.halt(true);
	});
if (document.readyState === "complete") later();
else addEventListener("load", later);
