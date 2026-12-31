use serde::{Deserialize, Serialize};

/// `details.json` in a translation folder.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Details {
    /// English name in plain characters, for the download list: `Swedish`.
    pub language: String,
    /// The language's own name, shown by Aurora: `svenska (Sverige)`.
    pub display_name: String,
    /// `sv-SE`
    pub code: String,
    /// Who made it, in plain characters, for the download list.
    pub translator: String,
    /// The name Aurora shows, when it needs other characters than `translator`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub credit: Option<String>,
    /// The Aurora version it is for: `0.7`.
    pub version: String,
    /// Where it was posted.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source: Option<String>,
    /// The names of the texts that the translator marked as the same as the English in their
    /// language, sorted. They count as translated, and are not put in the pack.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub same_as_english: Vec<String>,
}
