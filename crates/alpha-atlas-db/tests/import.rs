use alpha_atlas_db::{import, open, summary, Export};
use proptest::prelude::*;
use serde_json::{json, to_value, Value};

fn export(ids: &[i64]) -> Export {
    let submissions: Vec<_> = ids
        .iter()
        .map(|id| {
            json!({
                "id": id, "title": "Two Sum", "slug": "two-sum",
                "status": if id % 2 == 0 { "Accepted" } else { "Wrong Answer" },
                "timestamp": 1798046663, "runtime": "N/A"
            })
        })
        .collect();
    serde_json::from_value(json!({"submissions":submissions})).unwrap()
}

#[tokio::test]
async fn imported_history_survives_restart_and_is_idempotent() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("atlas.db");
    let pool = open(&path).await.unwrap();
    assert_eq!(
        import(&pool, export(&[1, 2, 2]).submissions).await.unwrap(),
        2
    );
    assert_eq!(import(&pool, export(&[1, 2]).submissions).await.unwrap(), 0);
    let runtime: Option<String> = sqlx::query_scalar("SELECT runtime FROM submissions WHERE id=2")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert!(runtime.is_none());
    pool.close().await;
    let pool = open(&path).await.unwrap();
    let totals = to_value(summary(&pool).await.unwrap()).unwrap();
    assert_eq!(totals["accepted"], 1);
    assert_eq!(totals["solved"], 1);
    assert_eq!(totals["non_accepted"], 1);
    assert_eq!(totals["activity"][0]["day"], "2026-12-23");
}

proptest! {
    #![proptest_config(ProptestConfig::with_cases(16))]
    #[test]
    fn unique_ids_determine_totals(ids in prop::collection::vec(1_i64..16, 1..32)) {
        let unique: std::collections::BTreeSet<_> = ids.iter().copied().collect();
        let accepted = unique.iter().filter(|id| *id % 2 == 0).count();
        let runtime = tokio::runtime::Builder::new_current_thread().enable_all().build().unwrap();
        let totals: Value = runtime.block_on(async {
            let dir = tempfile::tempdir().unwrap();
            let pool = open(&dir.path().join("atlas.db")).await.unwrap();
            import(&pool, export(&ids).submissions).await.unwrap();
            to_value(summary(&pool).await.unwrap()).unwrap()
        });
        prop_assert_eq!(&totals["submissions"], &json!(unique.len()));
        prop_assert_eq!(&totals["accepted"], &json!(accepted));
        prop_assert_eq!(&totals["attempted"], &json!(1));
        prop_assert_eq!(&totals["solved"], &json!(usize::from(accepted > 0)));
    }
}
