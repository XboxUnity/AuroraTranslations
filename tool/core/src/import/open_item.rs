use serde::Serialize;

use super::ItemKind;

/// One translation that a file holds.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenItem {
    /// The file it is in, with its folder inside a zip file.
    pub name: String,
    pub kind: ItemKind,
    /// The best guess of the Aurora version, or none.
    pub version: Option<String>,
    /// Whether the file says which version it is, so that nobody needs to be asked.
    pub is_version_certain: bool,
}
