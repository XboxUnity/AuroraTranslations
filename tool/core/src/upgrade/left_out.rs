use serde::Serialize;

/// A text of the old version whose English the new version no longer has.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LeftOut {
    pub name: String,
    pub english: String,
    /// The old translation, or `None` when there was none.
    pub text: Option<String>,
}
