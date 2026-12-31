use serde::Serialize;

/// Why a text was left to do.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum SuggestionKind {
    /// The English of this name changed.
    Changed,
    /// The same English was translated in several ways.
    SeveralWays,
    /// The old translation would be an error in the new version.
    NotUsable,
}
