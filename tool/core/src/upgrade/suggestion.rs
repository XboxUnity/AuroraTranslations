use serde::Serialize;

use super::SuggestionKind;

/// What is offered for a text that the upgrade left to do.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Suggestion {
    pub name: String,
    pub kind: SuggestionKind,
    /// The English that the old translation was made from, when it changed.
    pub old_english: Option<String>,
    /// The old translations, none when the text was not translated.
    pub texts: Vec<String>,
}
