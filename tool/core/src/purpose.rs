use crate::Severity;

/// What a translation is checked for.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Purpose {
    /// Sharing it or publishing it in the download lists.
    Sharing,
    /// Making a pack for one's own console.
    Building,
}

impl Purpose {
    /// How serious something is that only the download lists mind.
    pub(crate) fn listed(self) -> Severity {
        match self {
            Self::Sharing => Severity::Error,
            Self::Building => Severity::Warning,
        }
    }
}
