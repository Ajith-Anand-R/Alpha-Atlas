//! Deterministic, explainable daily study plan generator.

use crate::models::{
    ApplicationStage, PlacementLayer, ProblemStatus, StudyMode, StudyTask, StudyTaskKind,
    WorkspaceState,
};

/// Generates an ordered, explainable daily study plan respecting active layers,
/// study mode, and available minutes.
#[allow(clippy::too_many_lines)]
pub fn generate_daily_plan(
    state: &WorkspaceState,
    mode: StudyMode,
    target_minutes: u32,
) -> Vec<StudyTask> {
    let active_layers: Vec<PlacementLayer> = if state.settings.active_layers.is_empty() {
        PlacementLayer::all().to_vec()
    } else {
        state.settings.active_layers.clone()
    };

    let budget = target_minutes.max(30);
    let mut spent = 0_u32;
    let mut tasks = Vec::new();
    let mut order = 0_u32;
    let mut scheduled_problems = std::collections::HashSet::<String>::new();

    let mut push_task = |id: String,
                         title: String,
                         kind: StudyTaskKind,
                         layer: PlacementLayer,
                         duration_min: u32,
                         reason: String,
                         target_view: &str| {
        if spent + duration_min <= budget || tasks.is_empty() {
            spent += duration_min;
            order += 1;
            tasks.push(StudyTask {
                id,
                title,
                kind,
                layer,
                duration_min,
                reason,
                target_view: target_view.to_string(),
                completed: false,
                order,
            });
        }
    };

    // 1. Prioritize overdue adaptive recall cards matching active layers.
    let mut overdue: Vec<_> = state
        .recall_cards
        .iter()
        .filter(|c| c.overdue_days >= 0 && c.layers.iter().any(|l| active_layers.contains(l)))
        .collect();
    overdue.sort_by_key(|a| std::cmp::Reverse(a.overdue_days));

    let max_recall = match mode {
        StudyMode::Revision => 4,
        StudyMode::Busy => 2,
        _ => 3,
    };

    for card in overdue.into_iter().take(max_recall) {
        let layer = card
            .layers
            .iter()
            .copied()
            .find(|l| active_layers.contains(l))
            .unwrap_or(PlacementLayer::CoreSde);
        let reason = if card.overdue_days > 0 {
            format!(
                "Overdue recall ({}d late · {}% retention)",
                card.overdue_days,
                (card.retrievability * 100.0).round()
            )
        } else {
            format!("Due today · pattern: {}", card.pattern)
        };
        scheduled_problems.insert(card.problem_id.clone());
        push_task(
            format!("task-recall-{}", card.id),
            format!("Recall: {}", card.title),
            StudyTaskKind::Recall,
            layer,
            18,
            reason,
            "recall",
        );
    }

    // 2. Upcoming interview / assessment prep when active.
    if let Some(app) = state.applications.iter().find(|a| {
        matches!(
            a.stage,
            ApplicationStage::Interview | ApplicationStage::Assessment
        ) && active_layers.contains(&a.layer)
    }) {
        let stage_label = if app.stage == ApplicationStage::Interview {
            "Upcoming interview"
        } else {
            "Active assessment"
        };
        push_task(
            format!("task-app-{}", app.id),
            format!("Prep checklist: {} ({})", app.company, app.role),
            StudyTaskKind::Placement,
            app.layer,
            30,
            format!("{stage_label} · {}", app.focus_topics.join(", ")),
            "board",
        );
    }

    // 3. New or weak problems NOT already scheduled for Recall today.
    let mut practice: Vec<_> = state
        .problems
        .iter()
        .filter(|p| {
            !scheduled_problems.contains(&p.id)
                && matches!(p.status, ProblemStatus::Todo | ProblemStatus::Review)
                && p.layers.iter().any(|l| active_layers.contains(l))
        })
        .collect();
    practice.sort_by_key(|p| (u8::from(p.status == ProblemStatus::Todo), p.confidence));

    let max_practice = match mode {
        StudyMode::Weekend => 4,
        StudyMode::Busy | StudyMode::Revision => 1,
        _ => 2,
    };

    for prob in practice.into_iter().take(max_practice) {
        let layer = prob
            .layers
            .iter()
            .copied()
            .find(|l| active_layers.contains(l))
            .unwrap_or(PlacementLayer::CoreSde);
        let reason = if prob.status == ProblemStatus::Review {
            format!(
                "Weak confidence ({}/5) · revisit edge cases",
                prob.confidence
            )
        } else {
            format!(
                "Pattern coverage: {}",
                prob.topics.first().map_or("Core DSA", String::as_str)
            )
        };
        let duration = match prob.difficulty {
            crate::models::Difficulty::Easy => 25,
            crate::models::Difficulty::Medium => 40,
            crate::models::Difficulty::Hard => 55,
        };
        push_task(
            format!("task-prob-{}", prob.id),
            format!("Solve #{}: {}", prob.leetcode_num, prob.title),
            StudyTaskKind::Practice,
            layer,
            duration,
            reason,
            "problems",
        );
    }

    // 4. Java / CS Fundamentals module with lowest mastery.
    if let Some(module) = state
        .cs_modules
        .iter()
        .filter(|m| m.layers.iter().any(|l| active_layers.contains(l)))
        .min_by_key(|m| m.mastery_pct)
    {
        let layer = module
            .layers
            .iter()
            .copied()
            .find(|l| active_layers.contains(l))
            .unwrap_or(PlacementLayer::ServiceMnc);
        push_task(
            format!("task-cs-{}", module.id),
            format!("Revise: {}", module.title),
            StudyTaskKind::Fundamentals,
            layer,
            25,
            format!("Lowest CS mastery ({}%)", module.mastery_pct),
            "java",
        );
    }

    tasks
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::seed::create_default_state;

    #[test]
    fn planner_produces_explainable_tasks() {
        let state = create_default_state();
        let plan = generate_daily_plan(&state, StudyMode::Normal, 180);
        assert!(!plan.is_empty());
        assert!(plan.iter().all(|t| !t.reason.is_empty()));
    }
}
