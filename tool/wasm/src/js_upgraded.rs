use aurora_lang::upgrade::{LeftOut, Suggestion, UpgradeSummary, Upgraded};
use serde::Serialize;

use crate::js_source::JsSource;

/// An upgraded translation as the page has it.
#[derive(Serialize)]
pub struct JsUpgraded {
    pub source: JsSource,
    pub summary: UpgradeSummary,
    pub suggestions: Vec<Suggestion>,
    #[serde(rename = "leftOut")]
    pub left_out: Vec<LeftOut>,
    /// Pairs, as every list of texts is.
    #[serde(rename = "takenFrom")]
    pub taken_from: Vec<(String, Vec<String>)>,
}

impl From<Upgraded> for JsUpgraded {
    fn from(upgraded: Upgraded) -> Self {
        Self {
            source: JsSource::from(upgraded.source),
            summary: upgraded.summary,
            suggestions: upgraded.suggestions,
            left_out: upgraded.left_out,
            taken_from: upgraded.taken_from.into_iter().collect(),
        }
    }
}
