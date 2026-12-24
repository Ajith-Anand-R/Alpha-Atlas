//! Alpha Atlas synchronization protocol and client.

/// Returns the sync module version.
pub const fn version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}

/// Returns the core domain crate version.
pub const fn core_version() -> &'static str {
    alpha_atlas_core::version()
}

/// Returns the storage layer crate version.
pub const fn db_version() -> &'static str {
    alpha_atlas_db::version()
}
