/// How many of the texts of a translation are done.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Completion {
    pub texts: usize,
    pub translated: usize,
}

const ALL_PERCENT: usize = 100;

impl Completion {
    /// Rounded down, so that 100 means every one.
    pub fn percent(self) -> usize {
        (self.translated * ALL_PERCENT)
            .checked_div(self.texts)
            .unwrap_or(ALL_PERCENT)
    }
}
