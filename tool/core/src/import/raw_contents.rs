use serde_json::{Map, Value};

/// What a file holds, before its version is known.
#[derive(Default)]
pub(super) struct RawContents {
    /// Texts by full name, in file order.
    pub(super) named: Vec<(String, String)>,
    /// The main texts of a table without names, in their order.
    pub(super) nameless: Vec<String>,
    /// How many main texts a table without names says it has.
    pub(super) declared: usize,
    /// The fields of `language.dat` or `details.json`, under the names of `language.dat`.
    pub(super) fields: Map<String, Value>,
    pub(super) flag: Vec<u8>,
    /// Whether the texts are as the console stores them, and not as they are typed.
    pub(super) is_drawn: bool,
    pub(super) notes: Vec<String>,
}
