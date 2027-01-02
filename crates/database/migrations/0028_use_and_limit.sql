set local role vera_keeper;

-- The most a person lets what is paid by use cost in a month, in millionths of a dollar. Without a row nothing paid
-- by use takes over by itself.
create table spend_limit (
	account_id uuid primary key references account on delete cascade,
	micros bigint not null check (micros between 1 and 100000000000),
	-- The month a request found no room under it, and the month its person was told it is close. Months are those of
	-- UTC, and the database's clock is the only one read.
	reached date,
	warned date,
	made_at timestamptz not null default now()
);
alter table spend_limit enable row level security;
create policy mine on spend_limit to vera_app
	using (account_id = me() and acting() is null) with check (account_id = me() and acting() is null);
grant select, insert, update, delete on spend_limit to vera_app;

-- One request to a model. It is written before the request leaves, with what it may cost at most, and closed with what
-- the provider said it took: one that is never closed counts as the most.
create table model_use (
	id uuid primary key,
	account_id uuid not null references account on delete cascade,
	conversation_id uuid references conversation on delete set null,
	agent_id uuid references agent on delete set null,
	model_account uuid not null,
	provider text not null,
	model text not null check (octet_length(model) <= 200),
	by_use boolean not null,
	priced boolean not null,
	purpose text not null check (purpose in ('chat', 'job', 'check', 'helper')),
	month date not null default date_trunc('month', now() at time zone 'utc'),
	at timestamptz not null default now(),
	held_micros bigint not null check (held_micros >= 0),
	-- Nothing until it is closed.
	cost_micros bigint check (cost_micros >= 0),
	cache_write_micros bigint not null default 0,
	input bigint not null default 0,
	output bigint not null default 0,
	cache_read bigint not null default 0,
	cache_write bigint not null default 0
);
create index model_use_month on model_use (account_id, month);
create index model_use_conversation on model_use (conversation_id) where conversation_id is not null;
alter table model_use enable row level security;
create policy mine on model_use to vera_app using (account_id = me()) with check (account_id = me());
grant select, insert, update on model_use to vera_app;

-- A limit set, raised, taken away or reached holds for every job of its person.
create function tell_limit() returns trigger language plpgsql as $$
begin
	if tg_op = 'DELETE' then
		perform pg_notify('vera', format('models %s', old.account_id));
	else
		perform pg_notify('vera', format('models %s', new.account_id));
	end if;
	return null;
end $$;
revoke execute on function tell_limit() from public;
create trigger tell after insert or delete or update of micros, reached on spend_limit
	for each row execute function tell_limit();

create or replace function account_kinds() returns table (kind text, by_column text, goes boolean)
language sql immutable as $$
	values
		('session', 'account_id', true),
		('computer', 'account_id', true),
		('runner_token', 'account_id', true),
		('provider_sign_in', 'account_id', true),
		('passkey', 'account_id', true),
		('identity', 'account_id', true),
		('known_device', 'account_id', true),
		('recovery_code', 'account_id', false),
		('invite', 'made_by', false),
		('plan_yes', 'account_id', false),
		('provider_consent', 'account_id', false),
		('secret', 'account_id', false),
		('secret', 'added_by', false),
		('agent', 'account_id', false),
		('permission_default', 'account_id', false),
		('provider_account', 'account_id', false),
		('membership', 'account_id', false),
		('seen', 'account_id', false),
		('conversation', 'author_id', false),
		('secret_use', 'account_id', false),
		('account_kept', 'account_id', false),
		('data_key', 'account_id', false),
		('job_folder', 'account_id', false),
		('model_choice', 'account_id', false),
		-- Goes with its computer.
		('permission_rule', 'account_id', false),
		('spend_limit', 'account_id', false),
		-- What was spent stays spent.
		('model_use', 'account_id', false)
$$;
reset role;
