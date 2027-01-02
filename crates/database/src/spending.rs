//! What each request to a model took, and the limit in money a person sets for what is paid by use. The limit is held
//! here, for every server and every job at once: a request is written with the most it may cost before it leaves, one
//! caller at a time for a person, and closed with what it took.

use crate::{Database, Result};
use sqlx::types::Uuid;
use vera_protocol::{AccountId, AgentId, ConversationId};

/// A person is told once in a month, when what they spent passes this share of their limit.
const CLOSE: i64 = 80;

/// This month, as the database writes it.
const MONTH: &str = "date_trunc('month', now() at time zone 'utc')::date";

/// The limit and what stands against it this month.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Limit {
    pub micros: i64,
    /// Closed requests at what they took, the others at the most they may take.
    pub spent: i64,
    /// A request found no room under it this month.
    pub reached: bool,
    /// When the next month starts, in milliseconds since 1970.
    pub next_month: i64,
}

impl Limit {
    /// Whether what is paid by use waits for a higher one, or for the next month.
    #[must_use]
    pub fn over(&self) -> bool {
        self.reached || self.spent >= self.micros
    }
}

/// A request about to leave.
#[derive(Debug, Clone)]
pub struct Asked<'a> {
    pub conversation: Option<ConversationId>,
    pub model_account: Uuid,
    pub provider: &'a str,
    pub model: &'a str,
    pub by_use: bool,
    /// Its price is known.
    pub priced: bool,
    /// `chat`, `job`, `check` or `helper`.
    pub purpose: &'static str,
    /// The most it may cost: nothing where it is not paid by use.
    pub held: i64,
}

/// What a request took, as the provider's answer says.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Took {
    pub cost: i64,
    pub cache_write_cost: i64,
    pub input: i64,
    pub output: i64,
    pub cache_read: i64,
    pub cache_write: i64,
}

/// One line of what was used: a month, an account and what it went on.
#[derive(Debug, Clone, sqlx::FromRow)]
pub struct Used {
    /// `2027-01`.
    pub month: String,
    pub model_account: Uuid,
    pub provider: String,
    pub by_use: bool,
    pub purpose: String,
    pub cost: i64,
    pub cache_write_cost: i64,
    pub tokens: i64,
    pub cache_write: i64,
    pub requests: i64,
    /// Paid by use at a price nobody knows: not in the cost.
    pub unpriced: i64,
}

/// What one agent or one conversation used this month.
#[derive(Debug, Clone, sqlx::FromRow)]
pub struct UsedBy {
    pub id: Uuid,
    pub title: String,
    pub cost: i64,
    pub tokens: i64,
}

impl Database {
    pub async fn spend_limit(&self, me: AccountId) -> Result<Option<Limit>> {
        let mut tx = self.seen_by(me).await?;
        let row: Option<(i64, bool, i64, i64)> = sqlx::query_as(sqlx::AssertSqlSafe(format!("select micros, reached is not distinct from {MONTH},
                 (select coalesce(sum(coalesce(cost_micros, held_micros)), 0)::bigint from model_use
                  where account_id = me() and by_use and month = {MONTH}),
                 (extract(epoch from ({MONTH} + interval '1 month')::timestamp at time zone 'utc') * 1000)::bigint
             from spend_limit where account_id = me()")))
        .fetch_optional(&mut *tx)
        .await?;
        Ok(row.map(|(micros, reached, spent, next_month)| Limit {
            micros,
            spent,
            reached,
            next_month,
        }))
    }

    /// Sets the limit, or takes it away, and with it every yes to what is paid by use: without a limit nothing takes
    /// over by itself.
    pub async fn set_spend_limit(&self, me: AccountId, micros: Option<i64>) -> Result<()> {
        let mut tx = self.seen_by(me).await?;
        match micros {
            Some(micros) => {
                sqlx::query(
                    "insert into spend_limit (account_id, micros) values (me(), $1)
                     on conflict (account_id)
                     do update set micros = excluded.micros, reached = null, warned = null, made_at = now()",
                )
                .bind(micros)
                .execute(&mut *tx)
                .await?;
            }
            None => {
                sqlx::query("delete from spend_limit where account_id = me()")
                    .execute(&mut *tx)
                    .await?;
                sqlx::query(
                    "update model_choice set paid_goes_on = false where account_id = me() and agent_id is null",
                )
                .execute(&mut *tx)
                .await?;
                sqlx::query(
                    "update conversation set paid_until = null
                     where author_id = me() and paid_until is not null",
                )
                .execute(&mut *tx)
                .await?;
            }
        }
        tx.commit().await?;
        Ok(())
    }

    /// Writes a request before it leaves. Nothing when it is paid by use and there is no room for it under the
    /// person's limit: the limit is then reached for this month.
    pub async fn hold_use(&self, me: AccountId, asked: &Asked<'_>) -> Result<Option<Uuid>> {
        let mut tx = self.seen_by(me).await?;
        if asked.by_use {
            // The row is the lock: whoever holds next sees what was written before.
            let limit: Option<i64> = sqlx::query_scalar(
                "select micros from spend_limit where account_id = me() for update",
            )
            .fetch_optional(&mut *tx)
            .await?;
            if let Some(limit) = limit {
                let spent: i64 = sqlx::query_scalar(sqlx::AssertSqlSafe(format!("select coalesce(sum(coalesce(cost_micros, held_micros)), 0)::bigint from model_use
                     where account_id = me() and by_use and month = {MONTH}")))
                .fetch_one(&mut *tx)
                .await?;
                if spent >= limit || spent.saturating_add(asked.held) > limit {
                    sqlx::query(sqlx::AssertSqlSafe(format!(
                        "update spend_limit set reached = {MONTH}
                         where account_id = me() and reached is distinct from {MONTH}"
                    )))
                    .execute(&mut *tx)
                    .await?;
                    tx.commit().await?;
                    return Ok(None);
                }
            }
        }
        let id = Uuid::now_v7();
        sqlx::query(
            "insert into model_use (id, account_id, conversation_id, agent_id, model_account, provider, model,
                 by_use, priced, purpose, held_micros)
             values ($1, me(), $2, (select agent_id from conversation where id = $2), $3, $4, left($5, 200), $6, $7,
                 $8, $9)",
        )
        .bind(id)
        .bind(asked.conversation.map(|c| c.0))
        .bind(asked.model_account)
        .bind(asked.provider)
        .bind(asked.model)
        .bind(asked.by_use)
        .bind(asked.priced)
        .bind(asked.purpose)
        .bind(asked.held)
        .execute(&mut *tx)
        .await?;
        tx.commit().await?;
        Ok(Some(id))
    }

    /// Closes a request with what it took, once. The limit and what is spent when this is what brought the person
    /// close to it, the first time in the month.
    pub async fn settle_use(&self, me: AccountId, id: Uuid, took: Took) -> Result<Option<Limit>> {
        let mut tx = self.seen_by(me).await?;
        let closed = sqlx::query(
            "update model_use set cost_micros = $2, cache_write_micros = $3, input = $4, output = $5,
                 cache_read = $6, cache_write = $7
             where id = $1 and cost_micros is null",
        )
        .bind(id)
        .bind(took.cost)
        .bind(took.cache_write_cost)
        .bind(took.input)
        .bind(took.output)
        .bind(took.cache_read)
        .bind(took.cache_write)
        .execute(&mut *tx)
        .await?;
        let mut close = None;
        if closed.rows_affected() == 1 && took.cost > 0 {
            close = sqlx::query_as::<_, (i64, i64)>(sqlx::AssertSqlSafe(format!(
                "update spend_limit l set warned = {MONTH}
                 from (select coalesce(sum(cost_micros), 0)::bigint as spent from model_use
                       where account_id = me() and by_use and month = {MONTH}) s
                 where l.account_id = me() and l.warned is distinct from {MONTH}
                     and s.spent >= l.micros / 100 * $1 and s.spent < l.micros
                 returning l.micros, s.spent"
            )))
            .bind(CLOSE)
            .fetch_optional(&mut *tx)
            .await?
            .map(|(micros, spent)| Limit {
                micros,
                spent,
                reached: false,
                next_month: 0,
            });
        }
        tx.commit().await?;
        Ok(close)
    }

    /// What was used in this month and the five before, of one conversation, one agent or everything.
    pub async fn model_used(
        &self,
        me: AccountId,
        conversation: Option<ConversationId>,
        agent: Option<AgentId>,
    ) -> Result<Vec<Used>> {
        let mut tx = self.seen_by(me).await?;
        Ok(sqlx::query_as(sqlx::AssertSqlSafe(format!("select to_char(month, 'YYYY-MM') as month, model_account, provider, by_use, purpose,
                 sum(case when by_use then coalesce(cost_micros, held_micros) else 0 end)::bigint as cost,
                 sum(case when by_use then cache_write_micros else 0 end)::bigint as cache_write_cost,
                 sum(input + output + cache_read + cache_write)::bigint as tokens,
                 sum(cache_write)::bigint as cache_write,
                 count(*) as requests,
                 count(*) filter (where by_use and not priced) as unpriced
             from model_use
             where account_id = me() and month > {MONTH} - interval '6 months'
                 and ($1::uuid is null or conversation_id = $1) and ($2::uuid is null or agent_id = $2)
             group by 1, 2, 3, 4, 5
             order by 1 desc, cost desc, tokens desc")))
        .bind(conversation.map(|c| c.0))
        .bind(agent.map(|a| a.0))
        .fetch_all(&mut *tx)
        .await?)
    }

    /// This month by agent, and the pieces of work paid by use that cost most.
    pub async fn used_by(&self, me: AccountId) -> Result<(Vec<UsedBy>, Vec<UsedBy>)> {
        let mut tx = self.seen_by(me).await?;
        let cost = "sum(case when u.by_use then coalesce(u.cost_micros, u.held_micros) else 0 end)::bigint as cost,
             sum(u.input + u.output + u.cache_read + u.cache_write)::bigint as tokens";
        let agents = sqlx::query_as(sqlx::AssertSqlSafe(format!("select a.id, a.name as title, {cost} from model_use u join agent a on a.id = u.agent_id
             where u.account_id = me() and u.month = {MONTH}
             group by a.id, a.name order by cost desc, tokens desc")))
        .fetch_all(&mut *tx)
        .await?;
        let costly = sqlx::query_as(sqlx::AssertSqlSafe(format!("select c.id, c.title, {cost} from model_use u join conversation c on c.id = u.conversation_id
             where u.account_id = me() and u.by_use and u.month = {MONTH}
             group by c.id, c.title order by cost desc limit 5")))
        .fetch_all(&mut *tx)
        .await?;
        Ok((agents, costly))
    }
}

impl Database {
    /// This month, `2027-01`, by the database's clock and UTC.
    pub async fn this_month(&self, me: AccountId) -> Result<String> {
        let mut tx = self.seen_by(me).await?;
        Ok(sqlx::query_scalar(sqlx::AssertSqlSafe(format!(
            "select to_char({MONTH}, 'YYYY-MM')"
        )))
        .fetch_one(&mut *tx)
        .await?)
    }
}
