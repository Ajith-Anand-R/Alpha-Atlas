use super::{lc_catalog, study, vault, workspace};
use axum::Json;
use utoipa::{
    openapi::security::{Http, HttpAuthScheme, SecurityScheme},
    Modify, OpenApi,
};

struct Security;
impl Modify for Security {
    fn modify(&self, document: &mut utoipa::openapi::OpenApi) {
        if let Some(components) = document.components.as_mut() {
            components.add_security_scheme(
                "device",
                SecurityScheme::Http(Http::new(HttpAuthScheme::Bearer)),
            );
        }
    }
}

#[derive(OpenApi)]
#[openapi(info(title = "Alpha Atlas API"),
    paths(workspace::read, workspace::write, vault::read, vault::write,
          study::read, study::plan, study::preview, study::review, study::history,
          lc_catalog::stats, lc_catalog::list, lc_catalog::tags, lc_catalog::problem, lc_catalog::neighbor,
          crate::summary, crate::profile, crate::career_resources),
    components(schemas(study::PlanRequest, study::ReviewRequest)),
    modifiers(&Security),
    security(("device" = [])))]
struct Atlas;

pub async fn document() -> Json<utoipa::openapi::OpenApi> {
    Json(Atlas::openapi())
}
