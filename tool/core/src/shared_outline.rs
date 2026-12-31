use serde::Deserialize;

use crate::Details;

/// The part of a shared translation that says what it is. The rest, the texts
/// among it, is skipped without being built.
#[derive(Debug, Deserialize)]
pub(crate) struct SharedOutline {
    pub folder: String,
    pub details: Details,
}
