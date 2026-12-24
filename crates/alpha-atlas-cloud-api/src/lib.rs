//! Alpha Atlas versioned API module for Alpha Cloud.

/// Returns the API module version.
pub const fn version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}

/// Returns the core domain crate version.
pub const fn core_version() -> &'static str {
    alpha_atlas_core::version()
}
