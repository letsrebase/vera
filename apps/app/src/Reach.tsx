import { type Agent, type AgentId, changeReach, reachAddress, type Space } from "@vera/client";
import { announce, Face, Field, IconButton, Segmented, useWords, words } from "@vera/ui";
import { type FormEvent, useState } from "react";
import look from "./Permissions.module.css";

const all = words({
	it: {
		title: "Dove si collegano",
		anywhere: "Ovunque",
		listed: "Solo questi",
		of: (agent: string) => `Dove si collega ${agent}`,
		address: "Indirizzo, come example.com",
		add: "Aggiungi",
		remove: (address: string) => `Togli ${address}`,
		none: "Nessun indirizzo: non si collega a niente.",
		only: "Il resto è rifiutato senza chiedertelo.",
		wrong: "Non è un indirizzo. Scrivi un nome, come example.com.",
		failed: "Non salvato: serve la connessione.",
		saved: "Salvato.",
	},
	en: {
		title: "Where they connect",
		anywhere: "Anywhere",
		listed: "Only these",
		of: (agent: string) => `Where ${agent} connects`,
		address: "Address, such as example.com",
		add: "Add",
		remove: (address: string) => `Remove ${address}`,
		none: "No address: it connects to nothing.",
		only: "Everything else is refused without asking you.",
		wrong: "That is not an address. Write a name, such as example.com.",
		failed: "Not saved: a connection is needed.",
		saved: "Saved.",
	},
});

/** The agents whose jobs the person says where to connect: their own, and those of a team they run. */
export function Reach({ agents, spaces }: { agents: readonly Agent[]; spaces: readonly Space[] }) {
	const say = useWords(all);
	const theirs = agents.filter(
		(agent) =>
			agent.space === null ||
			spaces.some((space) => space.id === agent.space && (space.role === "owner" || space.role === "admin")),
	);
	if (theirs.length === 0) return null;
	return (
		<section className={look.rules} aria-labelledby="reach" data-setting="reach">
			<h3 id="reach">{say.title}</h3>
			<ul>
				{theirs.map((agent) => (
					<One key={agent.id} agent={agent} />
				))}
			</ul>
		</section>
	);
}

function One({ agent }: { agent: Agent }) {
	const say = useWords(all);
	// "Only these" with nothing yet is not saved: it would close every address before one is written.
	const [choosing, setChoosing] = useState(false);
	const [written, setWritten] = useState("");
	const [problem, setProblem] = useState<"wrong" | "failed">();
	const [busy, setBusy] = useState<string>();
	const list = agent.reach ?? null;
	const listed = choosing || list !== null;

	const save = async (id: AgentId, reach: string[] | null, what: string) => {
		setBusy(what);
		setProblem(undefined);
		try {
			await changeReach(id, reach);
			announce(say.saved);
			return true;
		} catch {
			setProblem("failed");
			return false;
		} finally {
			setBusy(undefined);
		}
	};

	const add = async (event: FormEvent) => {
		event.preventDefault();
		if (!written.trim() || busy) return;
		const address = await reachAddress(written);
		if (!address) return setProblem("wrong");
		if (await save(agent.id, [...new Set([...(list ?? []), address])], "add")) setWritten("");
	};

	return (
		<li className={look.reach}>
			<div className={look.who}>
				<Face look={agent.look} size="small" />
				<span>{agent.name}</span>
				<Segmented
					label={say.of(agent.name)}
					options={[
						{ value: "anywhere", label: say.anywhere },
						{ value: "listed", label: say.listed },
					]}
					value={listed ? "listed" : "anywhere"}
					onChange={(value) => {
						setProblem(undefined);
						setChoosing(value === "listed");
						if (value === "anywhere" && list !== null) void save(agent.id, null, "anywhere");
					}}
				/>
			</div>
			{listed && (
				<div className={look.addresses}>
					{list && list.length > 0 && (
						<ul>
							{list.map((address) => (
								<li key={address}>
									<code>{address}</code>
									<IconButton
										icon="close"
										label={say.remove(address)}
										busy={busy === address}
										onClick={() =>
											void save(
												agent.id,
												list.filter((one) => one !== address),
												address,
											)
										}
									/>
								</li>
							))}
						</ul>
					)}
					<form onSubmit={add}>
						<Field
							label={say.address}
							value={written}
							onChange={(value) => {
								setWritten(value);
								setProblem(undefined);
							}}
							error={problem === "wrong" ? say.wrong : undefined}
							autoCapitalize="none"
							spellCheck={false}
							inputMode="url"
							end={<IconButton icon="plus" label={say.add} type="submit" busy={busy === "add"} />}
						/>
					</form>
					<p className={look.quiet}>{list?.length === 0 ? say.none : say.only}</p>
				</div>
			)}
			<p role="status">{problem === "failed" ? say.failed : ""}</p>
		</li>
	);
}
