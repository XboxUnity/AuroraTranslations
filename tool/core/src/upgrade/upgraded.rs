use std::collections::BTreeMap;

use super::{LeftOut, Suggestion, UpgradeSummary};
use crate::Source;

/// An upgraded translation.
#[derive(Debug, Clone)]
pub struct Upgraded {
    pub source: Source,
    pub summary: UpgradeSummary,
    pub suggestions: Vec<Suggestion>,
    pub left_out: Vec<LeftOut>,
    /// For each text that was taken over, the names it had in the old translation.
    pub taken_from: BTreeMap<String, Vec<String>>,
}
