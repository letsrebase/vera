//! What is used and what it costs, and the limit in money: through a server, the account service and the stand-ins.

use crate::{
    omp::{Computer, say, turned, until},
    world::{Person, World},
};
use serde_json::{Value, json};
use sqlx::ConnectOptions;
use std::{path::PathBuf, time::Duration};
use tokio::time;
use vera_protocol::{Fault, Notice, Paid, What};

/// A token of a device of theirs, and a model of each account as a request names it.
struct Ready {
    token: String,
    plan: String,
    paid: String,
}

async fn ready(world: &World, person: &Person) -> Ready {
    let claude = world.connect(person, "sara", "anthropic").await;
    let key = world.connect(person, "sarapaid", "deepseek").await;
    let plan = world.model(person, &claude, "haiku").await;
    let paid = world.model(person, &key, "").await;
    let token = world.token(person).await["token"]
        .as_str()
        .unwrap()
        .to_owned();
    Ready { token, plan, paid }
}

/// One request as a job's omp makes it.
async fn ask(world: &World, token: &str, model: &str, tools: &[&str]) -> reqwest::Response {
    let (provider, _) = model.split_once('/').unwrap();
    let url = format!(
        "http://{}/model/{provider}/v1/pi/stream",
        world.server.address
    );
    let tools: Vec<Value> = tools
        .iter()
        .map(
            |name| json!({ "name": name, "description": name, "parameters": { "type": "object" } }),
        )
        .collect();
    let body = json!({
        "modelId": model,
        "context": { "messages": [{ "role": "user", "content": "the-words", "timestamp": 1 }], "tools": tools },
        "options": { "maxTokens": 1000 },
    });
    reqwest::Client::new()
        .post(url)
        .bearer_auth(token)
        .json(&body)
        .send()
        .await
        .unwrap()
}

async fn answered(world: &World, token: &str, model: &str) -> u16 {
    let answer = ask(world, token, model, &[]).await;
    let status = answer.status().as_u16();
    let text = answer.text().await.unwrap();
    if status == 200 {
        assert!(text.contains("\"type\":\"done\""), "{text}");
    }
    status
}

async fn used(world: &World, person: &Person) -> Value {
    let (status, used) = world.api(&person.session, "GET", "/api/use", None).await;
    assert_eq!(status, 200, "{used}");
    used
}

fn rows(used: &Value, by_use: bool) -> Vec<&Value> {
    let rows = used["rows"].as_array().unwrap().iter();
    rows.filter(|row| row["by_use"] == by_use).collect()
}

async fn limit(world: &World, person: &Person, micros: Value) {
    let body = Some(json!({ "micros": micros }));
    let (status, said) = world
        .api(&person.session, "PUT", "/api/use/limit", body)
        .await;
    assert_eq!(status, 204, "{said}");
}

async fn sql(world: &World, query: &'static str) {
    let mut db = world.t.place.connect().await.unwrap();
    sqlx::raw_sql(query).execute(&mut db).await.unwrap();
}

#[tokio::test(flavor = "multi_thread")]
async fn what_is_paid_by_use_is_money_and_a_plan_never_is() {
    let world = World::new().await;
    let (sara, luca) = (world.person("Sara").await, world.person("Luca").await);
    let ready = ready(&world, &sara).await;
    world.set(json!({ "used": 100_000 })).await;
    assert_eq!(answered(&world, &ready.token, &ready.plan).await, 200);
    assert_eq!(answered(&world, &ready.token, &ready.paid).await, 200);
    // A helper of the agent is told apart by the tool it hands its result back with.
    let helper = ask(&world, &ready.token, &ready.paid, &["read", "yield"]).await;
    assert_eq!(helper.status(), 200);
    helper.text().await.unwrap();

    let used_now = used(&world, &sara).await;
    let plan = rows(&used_now, false);
    assert_eq!(plan.len(), 1, "{used_now}");
    assert_eq!(plan[0]["cost_micros"], 0, "a subscription is never money");
    assert_eq!(plan[0]["tokens"], 200_000, "{used_now}");
    let paid = rows(&used_now, true);
    let purposes: Vec<&Value> = paid.iter().map(|row| &row["purpose"]).collect();
    assert_eq!(paid.len(), 2, "{used_now}");
    assert!(
        purposes.contains(&&json!("job")) && purposes.contains(&&json!("helper")),
        "{used_now}"
    );
    assert!(
        paid.iter()
            .all(|row| row["cost_micros"].as_u64() > Some(0) && row["unpriced"] == 0),
        "{used_now}"
    );
    assert_eq!(used_now["limit"], Value::Null);
    // Nobody else sees a line of it.
    assert_eq!(used(&world, &luca).await["rows"], json!([]));
    world.end().await;
}

#[tokio::test(flavor = "multi_thread")]
async fn the_limit_stops_what_is_paid_by_use_before_it_leaves_and_never_a_plan() {
    let world = World::new().await;
    let sara = world.person("Sara").await;
    let ready = ready(&world, &sara).await;
    limit(&world, &sara, json!(1)).await;
    let calls = world.bearers().await.len();
    let refused = ask(&world, &ready.token, &ready.paid, &[]).await;
    assert_eq!(refused.status(), 429);
    assert!(
        refused.headers().contains_key("retry-after"),
        "when the next month starts"
    );
    assert_eq!(
        world.bearers().await.len(),
        calls,
        "nothing reached the provider"
    );
    assert_eq!(answered(&world, &ready.token, &ready.plan).await, 200);
    let used_now = used(&world, &sara).await;
    assert_eq!(used_now["limit"]["reached"], true, "{used_now}");
    assert_eq!(used_now["limit"]["spent_micros"], 0, "{used_now}");
    assert_eq!(rows(&used_now, true), Vec::<&Value>::new());

    limit(&world, &sara, json!(10_000_000)).await;
    assert_eq!(answered(&world, &ready.token, &ready.paid).await, 200);

    // A month that ends frees it, and what was spent stays in its own.
    limit(&world, &sara, json!(1)).await;
    assert_eq!(answered(&world, &ready.token, &ready.paid).await, 429);
    sql(
        &world,
        "update model_use set month = month - interval '1 month';
         update spend_limit set reached = reached - interval '1 month', micros = 10000000",
    )
    .await;
    let used_now = used(&world, &sara).await;
    assert_eq!(used_now["limit"]["reached"], false, "{used_now}");
    assert_eq!(used_now["limit"]["spent_micros"], 0, "{used_now}");
    assert!(
        rows(&used_now, true)[0]["month"] != used_now["month"],
        "{used_now}"
    );
    assert_eq!(answered(&world, &ready.token, &ready.paid).await, 200);
    world.end().await;
}

#[tokio::test(flavor = "multi_thread")]
async fn a_request_cut_in_the_middle_still_counts() {
    let world = World::new().await;
    let sara = world.person("Sara").await;
    let ready = ready(&world, &sara).await;
    limit(&world, &sara, json!(10_000_000)).await;
    world.set(json!({ "slowMs": 8000, "used": 1000 })).await;
    let mut answer = ask(&world, &ready.token, &ready.paid, &[]).await;
    assert_eq!(answer.status(), 200);
    answer.chunk().await.unwrap();
    // Under way it stands against the limit at the most it may cost.
    let held = used(&world, &sara).await["limit"]["spent_micros"]
        .as_u64()
        .unwrap();
    assert!(held > 0);
    drop(answer);
    time::sleep(Duration::from_secs(1)).await;
    let after = used(&world, &sara).await["limit"]["spent_micros"]
        .as_u64()
        .unwrap();
    assert!(after > 0 && after <= held, "{after} of {held}");
    world.end().await;
}

#[tokio::test(flavor = "multi_thread")]
async fn a_yes_to_what_is_paid_by_use_sets_a_limit_and_taking_it_away_takes_the_yes() {
    let world = World::new().await;
    let sara = world.person("Sara").await;
    ready(&world, &sara).await;
    let path = "/api/models/choices/paid";
    let yes = Some(json!({ "on": true }));
    let (status, said) = world.api(&sara.session, "PUT", path, yes).await;
    assert_eq!((status, &said["error"]), (409, &json!("no_limit")));
    let yes = Some(json!({ "on": true, "limit_micros": 5_000_000 }));
    let (status, said) = world.api(&sara.session, "PUT", path, yes).await;
    assert_eq!(status, 200, "{said}");
    assert_eq!(
        (&said["paid_goes_on"], &said["limit_micros"]),
        (&json!(true), &json!(5_000_000))
    );
    limit(&world, &sara, Value::Null).await;
    assert!(!world.t.db.paid_goes_on(sara.account).await.unwrap());
    for amount in [json!(0), json!(u64::MAX)] {
        let body = Some(json!({ "micros": amount }));
        let (status, _) = world
            .api(&sara.session, "PUT", "/api/use/limit", body)
            .await;
        assert_eq!(status, 400);
    }
    world.end().await;
}

/// The real omp: a job on a key stops at the limit, and goes on by itself once the limit is raised.
#[tokio::test(flavor = "multi_thread")]
async fn a_job_stopped_at_the_limit_goes_on_once_it_is_raised() {
    let Some(omp) = std::env::var_os("VERA_OMP").map(PathBuf::from) else {
        assert!(
            std::env::var_os("CI").is_none(),
            "VERA_OMP is not set: ci has to try omp through the server"
        );
        eprintln!("skipped: VERA_OMP does not name the pinned omp");
        return;
    };
    let world = World::new().await;
    let sara = world.person("Sara").await;
    world.connect(&sara, "sarapaid", "deepseek").await;
    limit(&world, &sara, json!(1)).await;
    let computer = Computer::new(&world, &sara, &omp).await;
    let conversation = say(&world, &sara, "Say hello", None).await;
    let spent = |e: &What| {
        matches!(
            e,
            What::Notice {
                notice: Notice::Account {
                    fault: Fault::Spent { .. },
                    ..
                }
            }
        )
    };
    let stopped = |events: &[What]| turned(events) && events.iter().any(spent);
    until(&world, &sara, conversation, stopped).await;
    let asked = async || {
        let bearers = world.bearers().await;
        bearers.iter().filter(|b| b.contains("sarapaid")).count()
    };
    assert_eq!(asked().await, 0);

    limit(&world, &sara, json!(50_000_000)).await;
    let went_on = |events: &[What]| {
        events.iter().any(
            |e| matches!(e, What::Ended { text, .. } if text.starts_with("hello from sarapaid")),
        )
    };
    until(&world, &sara, conversation, went_on).await;
    assert!(asked().await > 0);
    let used_now = used(&world, &sara).await;
    assert!(
        rows(&used_now, true)
            .iter()
            .any(|row| row["purpose"] == "job"),
        "{used_now}"
    );

    drop(computer);
    world.end().await;
}

/// The real omp: a chain with the key first and a plan after it goes on with the plan at the limit, and says why.
#[tokio::test(flavor = "multi_thread")]
async fn at_the_limit_the_work_goes_on_with_a_plan_of_the_chain() {
    let Some(omp) = std::env::var_os("VERA_OMP").map(PathBuf::from) else {
        assert!(
            std::env::var_os("CI").is_none(),
            "VERA_OMP is not set: ci has to try omp through the server"
        );
        eprintln!("skipped: VERA_OMP does not name the pinned omp");
        return;
    };
    let world = World::new().await;
    let sara = world.person("Sara").await;
    world.connect(&sara, "sara", "anthropic").await;
    world.connect(&sara, "sarapaid", "deepseek").await;
    limit(&world, &sara, json!(1)).await;
    let (status, shown) = world
        .api(&sara.session, "GET", "/api/models/choices", None)
        .await;
    assert_eq!(status, 200, "{shown}");
    let pick = |provider: &str| {
        let offered = shown["offered"].as_array().unwrap().iter();
        offered
            .filter(|one| one["provider"] == provider)
            .map(|one| one["pick"].clone())
            .next()
            .unwrap()
    };
    let chain = [pick("deepseek"), pick("anthropic")];
    let choice = json!({ "profile": "balanced", "chains": { "complex": chain } });
    let (status, said) = world
        .api(&sara.session, "PUT", "/api/models/choices", Some(choice))
        .await;
    assert_eq!(status, 200, "{said}");

    let computer = Computer::new(&world, &sara, &omp).await;
    let conversation = say(&world, &sara, "Say hello", None).await;
    let went_on = |events: &[What]| {
        turned(events)
            && events.iter().any(
                |e| matches!(e, What::Ended { text, .. } if text.starts_with("hello from sara")),
            )
    };
    let events = until(&world, &sara, conversation, went_on).await;
    assert!(
        events.iter().any(|e| matches!(
            e,
            What::Notice {
                notice: Notice::FellBack {
                    why: Some(Fault::Spent { .. }),
                    paid: false,
                    ..
                }
            }
        )),
        "{events:#?}"
    );
    // A subscription's turn is said as one, with no money.
    assert!(
        events.iter().any(|e| matches!(
            e,
            What::Turn { paid: Some(Paid::Account), usage, .. } if usage.cost_micros == 0
        )),
        "{events:#?}"
    );
    assert!(
        !world.bearers().await.iter().any(|b| b.contains("sarapaid")),
        "the key was asked over the limit"
    );

    drop(computer);
    world.end().await;
}
