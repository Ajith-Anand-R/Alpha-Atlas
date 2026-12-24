//! Transparent, evidence-based analytics and layer readiness calculations.
//!
//! Scores are derived strictly from recorded study history and are never
//! represented as hiring guarantees.

use crate::models::{
    AnalyticsSummary, ApplicationStage, LayerReadiness, PlacementLayer, ProblemStatus,
    WorkspaceState,
};

/// Computes the complete analytics summary for the current workspace state.
#[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss)]
pub fn compute_analytics(state: &WorkspaceState) -> AnalyticsSummary {
    let layer_readiness = PlacementLayer::all()
        .into_iter()
        .map(|layer| compute_layer_readiness(state, layer))
        .collect();

    let unique_solved = state
        .problems
        .iter()
        .filter(|p| matches!(p.status, ProblemStatus::Solved | ProblemStatus::Review))
        .count();

    let independent_solves: u32 = state.problems.iter().map(|p| p.independent_solves).sum();
    let assisted_solves: u32 = state.problems.iter().map(|p| p.assisted_solves).sum();

    let avg_retention_pct = if state.recall_cards.is_empty() {
        0
    } else {
        let sum: f64 = state.recall_cards.iter().map(|c| c.retrievability).sum();
        ((sum / state.recall_cards.len() as f64) * 100.0)
            .round()
            .clamp(0.0, 100.0) as u8
    };

    let overdue_cards = state
        .recall_cards
        .iter()
        .filter(|c| c.overdue_days >= 0)
        .count();

    let active_applications = state
        .applications
        .iter()
        .filter(|a| !matches!(a.stage, ApplicationStage::Rejected))
        .count();

    AnalyticsSummary {
        layer_readiness,
        unique_solved,
        total_problems: state.problems.len(),
        independent_solves,
        assisted_solves,
        avg_retention_pct,
        overdue_cards,
        weekly_activity: state.weekly_activity.clone(),
        active_applications,
    }
}

#[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss)]
fn compute_layer_readiness(state: &WorkspaceState, layer: PlacementLayer) -> LayerReadiness {
    let layer_probs: Vec<_> = state
        .problems
        .iter()
        .filter(|p| p.layers.contains(&layer))
        .collect();
    let total_count = layer_probs.len();
    let solved_count = layer_probs
        .iter()
        .filter(|p| matches!(p.status, ProblemStatus::Solved | ProblemStatus::Review))
        .count();

    let problem_coverage = if total_count == 0 {
        0.0
    } else {
        (solved_count as f64 / total_count as f64) * 100.0
    };

    let ind: u32 = layer_probs.iter().map(|p| p.independent_solves).sum();
    let ast: u32 = layer_probs.iter().map(|p| p.assisted_solves).sum();
    let independence_score = if ind + ast == 0 {
        0.0
    } else {
        (f64::from(ind) / f64::from(ind + ast)) * 100.0
    };

    let layer_cards: Vec<_> = state
        .recall_cards
        .iter()
        .filter(|c| c.layers.contains(&layer))
        .collect();
    let retention_score = if layer_cards.is_empty() {
        0.0
    } else {
        let sum: f64 = layer_cards.iter().map(|c| c.retrievability).sum();
        (sum / layer_cards.len() as f64) * 100.0
    };

    let layer_cs: Vec<_> = state
        .cs_modules
        .iter()
        .filter(|m| m.layers.contains(&layer))
        .collect();
    let fundamentals_score = if layer_cs.is_empty() {
        0.0
    } else {
        let sum: f64 = layer_cs.iter().map(|m| f64::from(m.mastery_pct)).sum();
        sum / layer_cs.len() as f64
    };

    let overall = (problem_coverage * 0.35
        + independence_score * 0.25
        + retention_score * 0.20
        + fundamentals_score * 0.20)
        .round()
        .clamp(0.0, 100.0) as u8;

    LayerReadiness {
        layer,
        overall_score: overall,
        problem_coverage: problem_coverage.round().clamp(0.0, 100.0) as u8,
        independence_score: independence_score.round().clamp(0.0, 100.0) as u8,
        retention_score: retention_score.round().clamp(0.0, 100.0) as u8,
        fundamentals_score: fundamentals_score.round().clamp(0.0, 100.0) as u8,
        solved_count,
        total_count,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::seed::create_default_state;

    #[test]
    fn analytics_computes_all_three_layers() {
        let state = create_default_state();
        let summary = compute_analytics(&state);
        assert_eq!(summary.layer_readiness.len(), 3);
        assert!(summary.unique_solved > 0);
        assert!(summary.total_problems >= summary.unique_solved);
    }
}
