/** Use and cost: what a subscription has left and what it was used for, what is paid by use in money, and the limit
 * the person puts on it. Money is shown for what is paid by use and for nothing else. */
import {
	type AgentId,
	type ConversationId,
	type Failure,
	type ModelAccount,
	type ModelUsage,
	modelAccounts,
	modelUsage,
	modelUse,
	type Purpose,
	setSpendLimit,
	type Use,
	type UseRow,
} from "@vera/client";
import { LOW_LIMIT } from "@vera/conversation";
import {
	Amount,
	announce,
	Button,
	Dialog,
	List,
	Notice,
	Progress,
	Row,
	Skeleton,
	useFormats,
	useWaiting,
	useWords,
	Waiting,
	words,
} from "@vera/ui";
import { useCallback, useEffect, useState } from "react";
import { failureOf, failures } from "./failures";
import { Limit } from "./Models";
import look from "./Use.module.css";

const all = words({
	it: {
		title: "Consumi e costi",
		loading: "Conto i consumi…",
		retry: "Riprova",
		byUse: "A consumo",
		plans: "Abbonamenti",
		thisMonth: "Questo mese",
		of: (spent: string, limit: string) => `${spent} di ${limit}`,
		spentOf: "Spesa del mese rispetto al limite",
		reached: "Il limite è raggiunto: ciò che si paga a consumo si ferma.",
		noLimit: "Senza un limite, nessun account a consumo subentra da solo.",
		never: "Il lavoro sui tuoi abbonamenti non si ferma per questo limite. I mesi seguono l'ora UTC.",
		limit: "Al massimo al mese, in dollari",
		set: "Metti il limite",
		change: "Cambia",
		removeLimit: "Togli il limite",
		saved: "Limite salvato.",
		removed: "Limite tolto.",
		unpriced: (n: number) =>
			n === 1
				? "Una richiesta ha un prezzo che non si conosce e non è nel totale."
				: `${n} richieste hanno un prezzo che non si conosce e non sono nel totale.`,
		what: "In cosa",
		chat: "Conversazione con l'agente",
		job: "Lavori",
		check: "Controllo dei permessi",
		helper: "Aiutanti dell'agente",
		cache: "Tenere pronta la conversazione per la richiesta dopo",
		accounts: "Per account",
		agents: "Per agente",
		costly: "I lavori più costosi",
		earlier: "Mesi precedenti",
		onPlan: "nell'abbonamento",
		share: (percent: string) => `${percent} delle richieste`,
		under: "meno di",
		untitled: "Senza titolo",
		unread: "Consumo non disponibile",
		checking: "Controllo quanto resta",
		here: "Questa conversazione",
		agent: "Questo agente, questo mese",
		nothing: "Ancora niente.",
	},
	en: {
		title: "Use and cost",
		loading: "Counting what was used…",
		retry: "Retry",
		byUse: "Paid by use",
		plans: "Subscriptions",
		thisMonth: "This month",
		of: (spent: string, limit: string) => `${spent} of ${limit}`,
		spentOf: "Spent this month against the limit",
		reached: "The limit is reached: what is paid by use stops.",
		noLimit: "Without a limit, no account paid by use takes over by itself.",
		never: "Work on your subscriptions is never stopped by this limit. Months follow UTC.",
		limit: "At most a month, in dollars",
		set: "Set the limit",
		change: "Change",
		removeLimit: "Remove the limit",
		saved: "Limit saved.",
		removed: "Limit removed.",
		unpriced: (n: number) =>
			n === 1
				? "One request has a price nobody knows and is not in the total."
				: `${n} requests have a price nobody knows and are not in the total.`,
		what: "What it went on",
		chat: "Chat with the agent",
		job: "Jobs",
		check: "Checking permissions",
		helper: "The agent's helpers",
		cache: "Keeping the conversation ready for the next request",
		accounts: "By account",
		agents: "By agent",
		costly: "The costliest work",
		earlier: "Earlier months",
		onPlan: "on your subscription",
		share: (percent: string) => `${percent} of the requests`,
		under: "under",
		untitled: "Untitled",
		unread: "Usage not available",
		checking: "Checking what is left",
		here: "This conversation",
		agent: "This agent, this month",
		nothing: "Nothing yet.",
	},
});

const PURPOSES: readonly Purpose[] = ["chat", "job", "check", "helper"];

const total = (rows: readonly UseRow[], of: (row: UseRow) => number) => rows.reduce((sum, row) => sum + of(row), 0);

/** Millionths of a dollar as money: what is spent is never shown as nothing. */
function useMoney() {
	const say = useWords(all);
	const format = useFormats();
	return (micros: number) =>
		micros > 0 && micros < 10_000
			? `${say.under} ${format.money(0.01, "USD")}`
			: format.money(micros / 1_000_000, "USD");
}

function usePercent() {
	const format = useFormats();
	return (part: number, whole: number) =>
		`${format.number(part > 0 ? Math.max(1, Math.round((part / whole) * 100)) : 0)}%`;
}

/** What it went on, in money where it is paid by use and as a share of the whole on a subscription. The parts add up:
 * what went on keeping the conversation ready is counted apart from what it was done for. */
function Parts({ rows, byUse }: { rows: readonly UseRow[]; byUse: boolean }) {
	const say = useWords(all);
	const money = useMoney();
	const percent = usePercent();
	const of = (row: UseRow) => (byUse ? row.cost_micros - row.cache_write_micros : row.tokens - row.cache_write_tokens);
	const parts = [
		...PURPOSES.map((purpose) => ({
			key: purpose,
			name: say[purpose],
			value: total(
				rows.filter((row) => row.purpose === purpose),
				of,
			),
		})),
		{
			key: "cache",
			name: say.cache,
			value: total(rows, (row) => (byUse ? row.cache_write_micros : row.cache_write_tokens)),
		},
	].filter((part) => part.value > 0);
	const whole = parts.reduce((sum, part) => sum + part.value, 0);
	if (parts.length === 0) return null;
	return (
		<dl className={look.parts} aria-label={say.what}>
			{parts.map((part) => (
				<div key={part.key}>
					<dt>{part.name}</dt>
					<dd>{byUse ? money(part.value) : percent(part.value, whole)}</dd>
				</div>
			))}
		</dl>
	);
}

/** What a subscription's windows have used and when they start again, as its provider says. */
function Windows({ account }: { account: string }) {
	const say = useWords(all);
	const [usage, setUsage] = useState<ModelUsage | "unread">();
	useEffect(() => {
		modelUsage(account).then(setUsage, () => setUsage("unread"));
	}, [account]);
	if (usage === undefined) return <Waiting>{say.checking}</Waiting>;
	if (usage === "unread") return <p className={look.quiet}>{say.unread}</p>;
	return (
		<>
			{usage.limits.map((limit) => (
				<Limit key={`${limit.label} ${limit.window}`} limit={limit} />
			))}
		</>
	);
}

/** What was read, and the way to read it again: also on coming back to the window, for what another device did. */
function useUse(conversation: ConversationId | null, agent: AgentId | null) {
	const [use, setUse] = useState<Use>();
	const [failed, setFailed] = useState<Failure>();
	const read = useCallback(() => {
		setFailed(undefined);
		modelUse(conversation, agent).then(setUse, (error) => setFailed(failureOf(error)));
	}, [conversation, agent]);
	useEffect(() => {
		read();
		addEventListener("focus", read);
		return () => removeEventListener("focus", read);
	}, [read]);
	return { use, failed, read };
}

function Reading({ failed, read, done }: { failed: Failure | undefined; read(): void; done: boolean }) {
	const say = useWords(all);
	const said = useWords(failures);
	const reading = useWaiting(!done && !failed);
	return (
		<>
			{failed && (
				<Notice tone="warning" action={{ label: say.retry, onAct: read }}>
					{said[failed]}
				</Notice>
			)}
			{reading && <Skeleton of="rows" label={say.loading} long={{ action: { label: say.retry, onAct: read } }} />}
		</>
	);
}

/** The page of the settings: everything of this month, and the months before. */
export function UsePage() {
	const say = useWords(all);
	const said = useWords(failures);
	const money = useMoney();
	const percent = usePercent();
	const format = useFormats();
	const { use, failed, read } = useUse(null, null);
	const [accounts, setAccounts] = useState<ModelAccount[]>();
	useEffect(() => {
		modelAccounts().then(setAccounts, () => setAccounts([]));
	}, []);
	const [saving, setSaving] = useState(false);
	const [notSaved, setNotSaved] = useState<Failure>();
	const save = (micros: number | null) => {
		setSaving(true);
		setNotSaved(undefined);
		setSpendLimit(micros).then(
			() => {
				setSaving(false);
				announce(micros === null ? say.removed : say.saved);
				read();
			},
			(error) => {
				setSaving(false);
				setNotSaved(failureOf(error));
			},
		);
	};
	if (!use || !accounts) return <Reading failed={failed} read={read} done={false} />;

	const now = use.rows.filter((row) => row.month === use.month);
	const paid = now.filter((row) => row.by_use);
	// One that cannot answer now is listed where accounts are seen to: here only if it was used.
	const plans = accounts.filter(
		(account) =>
			account.plan &&
			(account.state === "ok" || account.state === "limited" || now.some((row) => row.account === account.id)),
	);
	const spent = use.limit?.spent_micros ?? total(paid, (row) => row.cost_micros);
	const tokens = total(now, (row) => row.tokens);
	const paidAccounts = [...new Map(paid.map((row) => [row.account, row.name]))];
	const earlier = [...new Set(use.rows.map((row) => row.month))].filter((month) => month !== use.month);
	const unpriced = total(paid, (row) => row.unpriced);
	const costly = use.costly.filter((one) => one.cost_micros > 0);

	return (
		<div className={look.use}>
			<Reading failed={failed} read={read} done />
			{(use.limit || paid.length > 0 || accounts.some((account) => !account.plan)) && (
				<section aria-labelledby="use-paid" data-setting="limit">
					<h3 id="use-paid">{say.byUse}</h3>
					<p className={look.total}>
						<b>{use.limit ? say.of(money(spent), money(use.limit.micros)) : money(spent)}</b>
						<span> {say.thisMonth}</span>
					</p>
					{use.limit && (
						<Progress label={say.spentOf} value={Math.min(spent, use.limit.micros)} max={use.limit.micros} />
					)}
					{use.limit?.reached && <p className={look.reached}>{say.reached}</p>}
					{notSaved && <Notice tone="warning">{said[notSaved]}</Notice>}
					<Amount
						key={use.limit?.micros ?? 0}
						label={say.limit}
						start={use.limit?.micros ?? LOW_LIMIT}
						action={use.limit ? say.change : say.set}
						busy={saving}
						onSet={save}
					/>
					<p className={look.quiet}>{use.limit ? say.never : say.noLimit}</p>
					{use.limit && (
						<Button kind="quiet" className={look.remove} onClick={() => save(null)}>
							{say.removeLimit}
						</Button>
					)}
					<Parts rows={paid} byUse />
					{unpriced > 0 && <p className={look.quiet}>{say.unpriced(unpriced)}</p>}
					{paidAccounts.length > 0 && (
						<List label={say.accounts}>
							{paidAccounts.map(([id, name]) => (
								<Row
									key={id}
									title={name}
									meta={money(
										total(
											paid.filter((row) => row.account === id),
											(row) => row.cost_micros,
										),
									)}
								/>
							))}
						</List>
					)}
				</section>
			)}
			{plans.length > 0 && (
				<section aria-labelledby="use-plans">
					<h3 id="use-plans">{say.plans}</h3>
					{plans.map((account) => (
						<article key={account.id} aria-label={account.label ?? account.name} className={look.card}>
							<h4>{account.label ? `${account.name}, ${account.label}` : account.name}</h4>
							{(account.state === "ok" || account.state === "limited") && <Windows account={account.id} />}
							<Parts rows={now.filter((row) => row.account === account.id)} byUse={false} />
						</article>
					))}
				</section>
			)}
			{use.agents.length > 0 && (
				<section aria-labelledby="use-agents">
					<h3 id="use-agents">{say.agents}</h3>
					<List label={say.agents}>
						{use.agents.map((agent) => (
							<Row
								key={agent.id}
								title={agent.title}
								meta={agent.cost_micros > 0 ? money(agent.cost_micros) : say.share(percent(agent.tokens, tokens))}
							/>
						))}
					</List>
				</section>
			)}
			{costly.length > 0 && (
				<section aria-labelledby="use-costly">
					<h3 id="use-costly">{say.costly}</h3>
					<List label={say.costly}>
						{costly.map((one) => (
							<Row key={one.id} title={one.title || say.untitled} meta={money(one.cost_micros)} />
						))}
					</List>
				</section>
			)}
			{earlier.length > 0 && (
				<section aria-labelledby="use-earlier">
					<h3 id="use-earlier">{say.earlier}</h3>
					<List label={say.earlier}>
						{earlier.map((month) => {
							const rows = use.rows.filter((row) => row.month === month);
							const byUse = rows.filter((row) => row.by_use);
							return (
								<Row
									key={month}
									title={format.month(Date.parse(`${month}-01T00:00:00Z`))}
									meta={byUse.length > 0 ? money(total(byUse, (row) => row.cost_micros)) : say.onPlan}
								/>
							);
						})}
					</List>
				</section>
			)}
			{use.rows.length === 0 && plans.length === 0 && !use.limit && <p className={look.quiet}>{say.nothing}</p>}
		</div>
	);
}

/** What some rows come to: money for what is paid by use, and for each subscription its windows. */
function Summary({ rows }: { rows: readonly UseRow[] }) {
	const say = useWords(all);
	const money = useMoney();
	const paid = rows.filter((row) => row.by_use);
	const plans = [...new Map(rows.filter((row) => !row.by_use).map((row) => [row.account, row.name]))];
	const unpriced = total(paid, (row) => row.unpriced);
	if (rows.length === 0) return <p className={look.quiet}>{say.nothing}</p>;
	return (
		<>
			{paid.length > 0 && (
				<>
					<p className={look.total}>
						<b>{money(total(paid, (row) => row.cost_micros))}</b>
						<span> {say.byUse.toLowerCase()}</span>
					</p>
					<Parts rows={paid} byUse />
					{unpriced > 0 && <p className={look.quiet}>{say.unpriced(unpriced)}</p>}
				</>
			)}
			{plans.map(([id, name]) => (
				<div key={id} className={look.card}>
					<h4>
						{name} <span className={look.quiet}>{say.onPlan}</span>
					</h4>
					<Windows account={id} />
					<Parts rows={rows.filter((row) => row.account === id)} byUse={false} />
				</div>
			))}
		</>
	);
}

function Of({ conversation, agent }: { conversation: ConversationId; agent: AgentId | null }) {
	const say = useWords(all);
	const here = useUse(conversation, null);
	const theirs = useUse(null, agent);
	return (
		<div className={look.use}>
			<section aria-labelledby="use-here">
				<h3 id="use-here">{say.here}</h3>
				<Reading failed={here.failed} read={here.read} done={!!here.use} />
				{here.use && <Summary rows={here.use.rows} />}
			</section>
			{agent && (
				<section aria-labelledby="use-agent">
					<h3 id="use-agent">{say.agent}</h3>
					<Reading failed={theirs.failed} read={theirs.read} done={!!theirs.use} />
					{theirs.use && <Summary rows={theirs.use.rows.filter((row) => row.month === theirs.use?.month)} />}
				</section>
			)}
		</div>
	);
}

/** What one conversation used, and its agent this month: a tap away from the conversation. */
export function UseOf({
	open,
	onClose,
	conversation,
	agent,
}: {
	open: boolean;
	onClose(): void;
	conversation: ConversationId;
	agent: AgentId | null;
}) {
	const say = useWords(all);
	return (
		<Dialog open={open} onClose={onClose} title={say.title}>
			{/* Read when opened, so that a conversation nobody asks about costs nothing. */}
			{open && <Of conversation={conversation} agent={agent} />}
		</Dialog>
	);
}
