//! Alpha Atlas core domain logic.
//!
//! Pure-Rust models, layered preparation logic, deterministic daily planner,
//! coding-adapted FSRS-inspired recall scheduler, transparent analytics, and
//! realistic Indian placement seed data.

pub mod analytics;
pub mod fsrs;
pub mod models;
pub mod planner;
pub mod seed;

/// Returns the crate version.
pub const fn version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn version_is_non_empty() {
        assert_ne!(version(), "");
    }
}
