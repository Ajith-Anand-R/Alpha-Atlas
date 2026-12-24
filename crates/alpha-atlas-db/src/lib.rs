//! Alpha Atlas local-first storage layer.

/// Returns the storage module version.
pub const fn version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}

/// Returns the core domain crate version.
pub const fn core_version() -> &'static str {
    alpha_atlas_core::version()
}
