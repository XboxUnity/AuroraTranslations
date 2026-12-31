use crate::{Details, Strings};

/// A translation as kept in the repository.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Source {
    pub details: Details,
    pub strings: Strings,
    /// `flag.png`
    pub flag: Vec<u8>,
}
