use super::ItemKind;

/// A file that holds a translation, with the files that lie beside it.
pub(super) struct FoundFile {
    pub(super) name: String,
    pub(super) kind: ItemKind,
    pub(super) data: Vec<u8>,
    /// `language.dat` beside a pack, or `details.json` beside `strings.xml`.
    pub(super) details: Option<Vec<u8>>,
    /// `icon.png` or `flag.png` beside it.
    pub(super) flag: Option<Vec<u8>>,
}
