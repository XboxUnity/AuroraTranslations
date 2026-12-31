use serde::Serialize;

/// What an upgrade did, counted in texts that have something to translate.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpgradeSummary {
    /// Finished texts taken from the old translation.
    pub carried: usize,
    /// Left to do because their English changed.
    pub changed: usize,
    /// Left to do because they are new.
    pub new: usize,
    /// Left to do because their English was translated in several ways.
    pub several_ways: usize,
    /// Left to do because the old translation would be an error.
    pub unusable: usize,
    /// Texts whose English the new version no longer has, under any name.
    pub dropped: usize,
    pub translated: usize,
    pub texts: usize,
    /// How complete the result is, rounded down.
    pub percent: usize,
}
