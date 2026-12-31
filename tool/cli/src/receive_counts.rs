use serde::Serialize;

#[derive(Debug, Serialize)]
pub struct ReceiveCounts {
    /// The English texts there is something to translate in.
    pub texts: usize,
    /// Of those, the ones that are done, counted as in the lists.
    pub translated: usize,
    pub percent: usize,
    /// The texts that differ from the published translation, when there is one.
    pub changed: Option<usize>,
    pub errors: usize,
    pub warnings: usize,
}
