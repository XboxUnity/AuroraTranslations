use serde::Serialize;

/// Where one English text stands in a translation.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct TextState {
    pub name: String,
    /// There is something to translate in it.
    pub counted: bool,
    pub translated: bool,
    /// The translation has it as the English.
    pub same: bool,
}
