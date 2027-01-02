//! The limit in money, held for many requests at once.

use crate::Fresh;
use sqlx::types::Uuid;
use vera_database::{Asked, Took};

fn asked(held: i64) -> Asked<'static> {
    Asked {
        conversation: None,
        model_account: Uuid::nil(),
        provider: "deepseek",
        model: "deepseek-chat",
        by_use: true,
        priced: true,
        purpose: "job",
        held,
    }
}

#[tokio::test(flavor = "multi_thread")]
async fn requests_at_once_never_hold_more_than_the_limit_and_one_is_closed_once() {
    let t = Fresh::new().await;
    let (sara, _) = t.db.open_account("Sara", "sara@example.com").await.unwrap();
    t.db.set_spend_limit(sara, Some(1000)).await.unwrap();
    let many: Vec<_> = (0..20)
        .map(|_| {
            let db = t.db.clone();
            tokio::spawn(async move { db.hold_use(sara, &asked(300)).await.unwrap() })
        })
        .collect();
    let mut held = Vec::new();
    for one in many {
        held.extend(one.await.unwrap());
    }
    assert_eq!(held.len(), 3, "three of 300 fit in 1000");
    let limit = t.db.spend_limit(sara).await.unwrap().unwrap();
    assert_eq!((limit.spent, limit.over()), (900, true));

    // Closed at what it took, once: a second word changes nothing, and what is spent passes 80% once.
    let took = Took {
        cost: 250,
        ..Took::default()
    };
    t.db.set_spend_limit(sara, Some(1000)).await.unwrap();
    assert_eq!(t.db.settle_use(sara, held[0], took).await.unwrap(), None);
    t.db.settle_use(sara, held[0], Took::default())
        .await
        .unwrap();
    let close =
        t.db.settle_use(sara, held[1], Took { cost: 600, ..took })
            .await;
    assert_eq!(
        close.unwrap().map(|l| (l.micros, l.spent)),
        Some((1000, 850))
    );
    assert_eq!(
        t.db.settle_use(sara, held[2], Took { cost: 10, ..took })
            .await
            .unwrap(),
        None
    );
    assert_eq!(t.db.spend_limit(sara).await.unwrap().unwrap().spent, 860);

    // With no limit everything is let through and counted.
    t.db.set_spend_limit(sara, None).await.unwrap();
    assert!(t.db.hold_use(sara, &asked(5000)).await.unwrap().is_some());
    t.end().await;
}
