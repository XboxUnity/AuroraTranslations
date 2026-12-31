use aurora_lang::flags::FlagCandidate;
use serde::Deserialize;

/// A translation that has a flag, as the page names it.
#[derive(Deserialize)]
pub struct JsFlagCandidate {
    pub code: String,
    pub version: String,
}

impl From<JsFlagCandidate> for FlagCandidate {
    fn from(candidate: JsFlagCandidate) -> Self {
        Self {
            code: candidate.code,
            version: candidate.version,
        }
    }
}
