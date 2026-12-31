use crate::Source;

/// A translation that was opened.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Opened {
    /// What could not be found is empty.
    pub source: Source,
    /// What was skipped, repaired or filled in, in plain words.
    pub notes: Vec<String>,
}
