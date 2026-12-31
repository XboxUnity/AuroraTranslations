/// One text in a table. 0.6 packs store their main texts without names.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Row {
    pub name: Option<String>,
    pub value: String,
}
