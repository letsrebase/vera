import type { Traffic } from "@vera/client";
import { Icon, plural, useFormats, useWords, words } from "@vera/ui";
import { useState } from "react";
import look from "./Work.module.css";

const all = words({
	it: {
		to: "Si è collegato a",
		and: "e",
		others: plural({ one: "un altro", other: "altri {n}" }),
		refused: plural({ one: "{n} rifiutato", other: "{n} rifiutati" }),
		no: "rifiutato",
		tried: "nessun dato",
		sent: "inviati",
		received: "ricevuti",
		more: plural({ one: "Mostra un altro", other: "Mostra altri {n}" }),
		closed: "Collegamento rifiutato:",
	},
	en: {
		to: "It connected to",
		and: "and",
		others: plural({ one: "one more", other: "{n} more" }),
		refused: plural({ one: "{n} refused", other: "{n} refused" }),
		no: "refused",
		tried: "no data",
		sent: "sent",
		received: "received",
		more: plural({ one: "Show one more", other: "Show {n} more" }),
		closed: "Connection refused:",
	},
});

/** Addresses shown before the rest is folded. */
const SHOWN = 4;
/** Named in the line that is there before anything is opened. */
const NAMED = 2;

/** An address written as numbers says nothing to a person: names come before it. */
const numbered = (host: string) => host.includes(":") || /^[\d.]+$/.test(host);

/** One line for each place: refused first, then names before numbers, and what was sent most to first. */
function places(to: readonly Traffic[]) {
	const by = new Map<string, Traffic>();
	for (const one of to) {
		const key = `${one.host}:${one.port}`;
		const so = by.get(key);
		by.set(
			key,
			so
				? {
						...so,
						sent: so.sent + one.sent,
						received: so.received + one.received,
						refused: so.refused || one.refused,
					}
				: one,
		);
	}
	return [...by].sort(
		([, a], [, b]) =>
			Number(b.refused) - Number(a.refused) ||
			Number(numbered(a.host)) - Number(numbered(b.host)) ||
			b.sent - a.sent ||
			b.received - a.received,
	);
}

/** Where the work connected, in one line that opens to each address with what went each way. */
export function Reached({ to }: { to: readonly Traffic[] }) {
	const say = useWords(all);
	const format = useFormats();
	const [open, setOpen] = useState(false);
	const [whole, setWhole] = useState(false);
	const all_ = places(to);
	// The line names where the work got to, as a person knows it: a name said once, whatever the ports. One that was
	// only refused is not a place it connected to, unless there is no other.
	const got = all_.filter(([, one]) => !one.refused || one.sent + one.received > 0);
	const names = [...new Set((got.length ? got : all_).map(([, one]) => one.host))];
	const named = names.slice(0, NAMED).join(", ");
	const rest = names.length - NAMED;
	const refused = all_.filter(([, one]) => one.refused).length;
	const shown = whole ? all_ : all_.slice(0, SHOWN);
	return (
		<div className={look.reached} data-notice="connected">
			<button type="button" className={look.fold} aria-expanded={open} onClick={() => setOpen(!open)}>
				<Icon name="globe" />
				<span>
					{got.length ? say.to : say.closed} {named}
					{rest > 0 && ` ${say.and} ${say.others(rest)}`}
					{refused > 0 && <span className={look.bad}>{` · ${say.refused(refused)}`}</span>}
				</span>
				<Icon name="chevron" />
			</button>
			{open && (
				<>
					<ul>
						{shown.map(([key, one]) => (
							<li key={key} data-refused={one.refused || undefined}>
								<span>{one.port === 443 ? one.host : key}</span>
								<small className={one.refused ? look.bad : undefined}>
									{[
										one.refused && say.no,
										one.sent + one.received > 0
											? `${format.size(one.sent)} ${say.sent} · ${format.size(one.received)} ${say.received}`
											: !one.refused && say.tried,
									]
										.filter(Boolean)
										.join(" · ")}
								</small>
							</li>
						))}
					</ul>
					{!whole && all_.length > SHOWN && (
						<button type="button" className={look.fold} onClick={() => setWhole(true)}>
							<span>{say.more(all_.length - SHOWN)}</span>
						</button>
					)}
				</>
			)}
		</div>
	);
}
