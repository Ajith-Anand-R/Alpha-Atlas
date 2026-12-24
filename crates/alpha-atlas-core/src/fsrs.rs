//! Coding-adapted FSRS-inspired spaced-repetition scheduler.
//!
//! Tracks memory difficulty, stability, and retrievability separately from
//! actual problem-solving mastery.

use chrono::{Duration, Local};

use crate::models::{IntervalPreview, RecallCard, RecallRating};

/// Computes previewed next intervals (in days) for all four recall ratings.
pub fn preview_intervals(card: &RecallCard) -> IntervalPreview {
    IntervalPreview {
        again_days: 1,
        hard_days: compute_next_interval(card, RecallRating::Hard, 0),
        good_days: compute_next_interval(card, RecallRating::Good, 0),
        easy_days: compute_next_interval(card, RecallRating::Easy, 0),
    }
}

/// Applies a review rating to a recall card and returns the updated card state.
pub fn apply_review(card: &mut RecallCard, rating: RecallRating, hints_used: u32) {
    let next_interval = compute_next_interval(card, rating, hints_used);

    let (d_delta, mastery_delta, stability_factor) = match rating {
        RecallRating::Again => (0.9, -10_i16, 0.45),
        RecallRating::Hard => (0.35, 3_i16, 1.25),
        RecallRating::Good => (-0.15, 7_i16, 2.05),
        RecallRating::Easy => (-0.45, 11_i16, 2.75),
    };

    // Hint dependency dampens stability & mastery gains so assisted recall is honest.
    let hint_penalty = f64::from(hints_used.min(3)) * 0.16;
    let effective_factor = (stability_factor - hint_penalty).max(0.4);

    card.fsrs_difficulty = (card.fsrs_difficulty + d_delta).clamp(1.0, 10.0);
    card.stability_days = (card.stability_days * effective_factor).clamp(0.8, 365.0);
    card.retrievability = match rating {
        RecallRating::Again => 0.62,
        RecallRating::Hard => 0.88,
        RecallRating::Good => 0.96,
        RecallRating::Easy => 0.99,
    };

    card.elapsed_days = 0;
    card.interval_days = next_interval;
    card.overdue_days = -i32::try_from(next_interval).unwrap_or(1);
    card.reps = card.reps.saturating_add(1);
    if rating == RecallRating::Again {
        card.lapses = card.lapses.saturating_add(1);
    }

    let adjusted_mastery_delta = mastery_delta - i16::try_from(hints_used.min(3) * 2).unwrap_or(0);
    let updated_mastery = (i16::from(card.mastery_score) + adjusted_mastery_delta).clamp(0, 100);
    card.mastery_score = u8::try_from(updated_mastery).unwrap_or(0);

    let next_due = Local::now().date_naive() + Duration::days(i64::from(next_interval));
    card.due_date = next_due.format("%Y-%m-%d").to_string();
}

#[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss)]
fn compute_next_interval(card: &RecallCard, rating: RecallRating, hints_used: u32) -> u32 {
    let base = card.stability_days.max(1.0);
    let difficulty_scale = 1.15 - (card.fsrs_difficulty - 1.0) * 0.04;
    let hint_scale = (1.0 - f64::from(hints_used.min(3)) * 0.14).max(0.5);

    let raw = match rating {
        RecallRating::Again => 1.0,
        RecallRating::Hard => (base * 1.2 * difficulty_scale * hint_scale).max(1.0),
        RecallRating::Good => (base * 2.0 * difficulty_scale * hint_scale).max(2.0),
        RecallRating::Easy => (base * 2.8 * difficulty_scale * hint_scale).max(4.0),
    };

    raw.round().clamp(1.0, 180.0) as u32
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{Difficulty, PlacementLayer};

    fn sample_card() -> RecallCard {
        RecallCard {
            id: "c1".into(),
            problem_id: "p1".into(),
            title: "Two Sum".into(),
            pattern: "Hash Map".into(),
            difficulty: Difficulty::Easy,
            layers: vec![PlacementLayer::ServiceMnc],
            fsrs_difficulty: 4.0,
            stability_days: 5.0,
            retrievability: 0.78,
            elapsed_days: 6,
            interval_days: 5,
            due_date: "2026-12-23".into(),
            overdue_days: 1,
            reps: 3,
            lapses: 0,
            mastery_score: 70,
            hints: vec!["Use complement map".into()],
            variation_prompt: "Return all unique pairs".into(),
        }
    }

    #[test]
    fn good_review_increases_stability_and_clears_overdue() {
        let mut card = sample_card();
        let before = card.stability_days;
        apply_review(&mut card, RecallRating::Good, 0);
        assert!(card.stability_days > before);
        assert!(card.overdue_days < 0);
        assert_eq!(card.reps, 4);
    }

    #[test]
    fn again_review_resets_interval_and_increments_lapses() {
        let mut card = sample_card();
        apply_review(&mut card, RecallRating::Again, 0);
        assert_eq!(card.interval_days, 1);
        assert_eq!(card.lapses, 1);
    }
}
