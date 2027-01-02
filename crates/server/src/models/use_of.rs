//! Use and cost: every request is written as it leaves and closed with what it took, the limit in money is held
//! before anything paid by use is asked, and the person is shown both.

use super::{
    Models,
    api::{known, models_of},
    meter::{Answer, Request, most},
    route::{Teller, fault, refuse},
};
use crate::{App, accounts::Fail, accounts::Signed, accounts::Trusted};
use axum::{
    Json,
    extract::{Query, State},
    http::{StatusCode, header},
    response::Response,
};
use serde::Deserialize;
use std::{
    sync::Arc,
    time::{SystemTime, UNIX_EPOCH},
};
use uuid::Uuid;
use vera_database::{Asked, ProviderAccount, SecretId, SpendLimit, Took};
use vera_domain::{conversation::is_chat_id, models::Listed};
use vera_protocol::{
    AccountId, AgentId, ConversationId, Fault, LARGEST_LIMIT, ModelPick, Notice, Purpose, SetLimit,
    Use, UseRow, UsedBy,
};

/// Why what is paid by use cannot answer now, when the person's limit is used up.
pub fn spent(limit: Option<&SpendLimit>) -> Option<Fault> {
    let limit = limit.filter(|limit| limit.over())?;
    Some(Fault::Spent {
        back_at: limit.next_month,
        limit_micros: limit.micros.unsigned_abs(),
    })
}

/// A request under way, to be closed with what it took.
pub struct Counted {
    id: Option<Uuid>,
    account: SecretId,
    /// The price of what answers it, where it is paid by use.
    model: Option<Listed>,
}

/// Counts a request before it leaves. Refused when it is paid by use and the person's limit has no room for it, or
/// cannot hold it.
pub async fn count(
    app: &App,
    models: &Arc<Models>,
    teller: &Teller,
    account: &ProviderAccount,
    path: &str,
    purpose: Option<&str>,
    body: &[u8],
) -> Result<Counted, Response> {
    let mut counted = Counted {
        id: None,
        account: account.id,
        model: None,
    };
    // A list of models takes nothing.
    if path.ends_with("models") {
        return Ok(counted);
    }
    // Without them nothing is known to be paid by use, and the limit could not be held.
    models.providers().await.map_err(fault)?;
    let by_use = models.lists.by_use(&account.provider);
    let request = Request::read(body);
    let model = request
        .model
        .split_once('/')
        .map_or(request.model.as_str(), |(_, model)| model);
    if by_use {
        counted.model = models
            .catalog(&app.db, teller.person, account)
            .await
            .and_then(|list| list.iter().find(|m| m.id == model).cloned());
    }
    let held = counted
        .model
        .as_ref()
        .and_then(|listed| most(&request, body, listed));
    // A price nobody knows cannot be held against a limit: with one, such a model answers only where the person put
    // it by hand.
    if by_use
        && held.is_none()
        && app
            .db
            .spend_limit(teller.person)
            .await
            .map_err(fault)?
            .is_some()
    {
        let pick = ModelPick {
            account: account.id.0,
            model: model.to_owned(),
        };
        let choices = app.db.model_choices(teller.person).await.map_err(fault)?;
        let mut picks = choices
            .iter()
            .flat_map(|(_, c)| c.chains.values().flatten());
        if !picks.any(|p| *p == pick) {
            return Err(refuse(
                StatusCode::FORBIDDEN,
                "permission_error",
                "the price of this model is not known, so the limit you set cannot hold it: choose it by hand in \
                 Models and accounts to use it",
            ));
        }
    }
    let purpose = match (purpose, teller.conversation) {
        (Some("check"), _) => Purpose::Check,
        _ if request.of_a_helper() => Purpose::Helper,
        (_, Some(conversation)) if is_chat_id(conversation) => Purpose::Chat,
        _ => Purpose::Job,
    };
    let asked = Asked {
        conversation: teller.conversation,
        model_account: account.id.0,
        provider: &account.provider,
        model,
        by_use,
        priced: !by_use || held.is_some(),
        purpose: purpose.word(),
        held: held.unwrap_or(0),
    };
    counted.id = app
        .db
        .hold_use(teller.person, &asked)
        .await
        .map_err(fault)?;
    if counted.id.is_some() {
        return Ok(counted);
    }
    let limit = app.db.spend_limit(teller.person).await.map_err(fault)?;
    let why = spent(limit.as_ref()).ok_or_else(|| fault("the limit went while it was asked"))?;
    teller.say(account.id, why).await;
    let mut answer = refuse(
        StatusCode::TOO_MANY_REQUESTS,
        "rate_limit_error",
        "usage limit reached: the monthly limit you set for what is paid by use",
    );
    if let Fault::Spent { back_at, .. } = why {
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_or(0, |since| since.as_secs());
        let seconds = (back_at.unsigned_abs() / 1000).saturating_sub(now).max(1);
        answer
            .headers_mut()
            .insert(header::RETRY_AFTER, seconds.into());
    }
    Err(answer)
}

impl Counted {
    pub fn nothing() -> Self {
        Self {
            id: None,
            account: SecretId(Uuid::nil()),
            model: None,
        }
    }

    async fn close(&self, teller: &Teller, took: Took) {
        let Some(id) = self.id else {
            return;
        };
        let told = async {
            let close = teller.db.settle_use(teller.person, id, took).await?;
            if let (Some(limit), Some(conversation)) = (close, teller.conversation) {
                let notice = Notice::SpendNear {
                    limit_micros: limit.micros.unsigned_abs(),
                    spent_micros: limit.spent.unsigned_abs(),
                };
                teller
                    .db
                    .notice_once(teller.person, conversation, notice)
                    .await?;
            }
            Ok::<_, vera_database::Error>(())
        };
        // Left open, it counts as the most it may cost: never less than it took.
        if let Err(error) = told.await {
            tracing::warn!(
                "a request of account {} was not closed: {error}",
                self.account.0
            );
        }
    }

    /// It took nothing: refused, or never sent.
    pub async fn refused(&self, teller: &Teller) {
        self.close(teller, Took::default()).await;
    }

    /// Closes it with what its answer says it took. One that says nothing stays at the most it may cost.
    pub async fn answered(&self, teller: &Teller, answer: &Answer) {
        if let Some(took) = answer.took(self.model.as_ref()) {
            self.close(teller, took).await;
        }
    }
}

#[derive(Deserialize)]
pub struct Of {
    conversation: Option<Uuid>,
    agent: Option<Uuid>,
}

fn count_of(n: i64) -> u64 {
    u64::try_from(n).unwrap_or_default()
}

/// The account's name as the person knows it: its provider's, with their own name for it where they gave one.
fn named(models: &Models, accounts: &[ProviderAccount], id: Uuid, provider: &str) -> String {
    let name = models.lists.name(provider);
    let label = accounts
        .iter()
        .find(|a| a.id.0 == id)
        .and_then(|a| a.label.clone());
    label.map_or_else(|| name.clone(), |label| format!("{name}, {label}"))
}

async fn shown(app: &App, models: &Models, me: AccountId, of: Of) -> Result<Use, Fail> {
    if let Err(error) = models.providers().await {
        tracing::warn!("the providers cannot be asked: {error:#}");
    }
    let accounts = app.db.provider_accounts(me).await?;
    let conversation = of.conversation.map(ConversationId);
    let agent = of.agent.map(AgentId);
    let rows = app.db.model_used(me, conversation, agent).await?;
    let everything = conversation.is_none() && agent.is_none();
    let (agents, costly) = if everything {
        app.db.used_by(me).await?
    } else {
        Default::default()
    };
    let by = |all: Vec<vera_database::UsedBy>| {
        all.into_iter()
            .map(|one| UsedBy {
                id: one.id,
                title: one.title,
                cost_micros: count_of(one.cost),
                tokens: count_of(one.tokens),
            })
            .collect()
    };
    let limit = app.db.spend_limit(me).await?;
    Ok(Use {
        month: app.db.this_month(me).await?,
        limit: limit.map(|limit| vera_protocol::SpendLimit {
            micros: limit.micros.unsigned_abs(),
            spent_micros: limit.spent.unsigned_abs(),
            reached: limit.over(),
        }),
        rows: rows
            .into_iter()
            .map(|row| UseRow {
                name: named(models, &accounts, row.model_account, &row.provider),
                month: row.month,
                account: row.model_account,
                provider: row.provider,
                by_use: row.by_use,
                purpose: match row.purpose.as_str() {
                    "chat" => Purpose::Chat,
                    "check" => Purpose::Check,
                    "helper" => Purpose::Helper,
                    _ => Purpose::Job,
                },
                cost_micros: count_of(row.cost),
                cache_write_micros: count_of(row.cache_write_cost),
                tokens: count_of(row.tokens),
                cache_write_tokens: count_of(row.cache_write),
                requests: count_of(row.requests),
                unpriced: count_of(row.unpriced),
            })
            .collect(),
        agents: by(agents),
        costly: by(costly),
    })
}

pub async fn show(
    State(app): State<App>,
    Signed(me): Signed,
    Query(of): Query<Of>,
) -> Result<Json<Use>, Fail> {
    let models = models_of(&app)?;
    shown(&app, &models, me.account, of).await.map(Json)
}

/// An amount that can be a limit.
pub fn amount(micros: u64) -> Result<i64, Fail> {
    i64::try_from(micros)
        .ok()
        .filter(|_| (1..=LARGEST_LIMIT).contains(&micros))
        .ok_or(Fail::new(StatusCode::BAD_REQUEST, "not_an_amount"))
}

/// Sets the limit or takes it away: from a device that is not held, as every thing that spends.
pub async fn set_limit(
    State(app): State<App>,
    Trusted(me): Trusted,
    Json(said): Json<SetLimit>,
) -> Result<StatusCode, Fail> {
    models_of(&app)?;
    let micros = said.micros.map(amount).transpose()?;
    app.db
        .set_spend_limit(me.account, micros)
        .await
        .map_err(known)?;
    Ok(StatusCode::NO_CONTENT)
}
