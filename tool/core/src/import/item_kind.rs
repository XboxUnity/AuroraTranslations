use serde::Serialize;

/// The kind of a file that holds a translation.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum ItemKind {
    /// An `.xzp` language pack.
    Pack,
    /// A text table on its own, as Aurora 0.1 and 0.2 load it.
    Table,
    /// An XML file with texts.
    Xml,
    /// `strings.xml` with its `details.json`.
    Sources,
}
