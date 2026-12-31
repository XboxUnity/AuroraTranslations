use serde::{Deserialize, Serialize};

use crate::Details;
use crate::limited_list::LimitedList;
use crate::share::{MAX_EXTRA_TEXTS, MAX_TEXTS};
use crate::shared_text::SharedText;

/// What a shared translation holds before it is compressed.
#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct SharedPayload {
    pub folder: String,
    pub details: Details,
    /// `flag.png` as base64.
    pub flag: String,
    /// The fingerprint of the English file, as base64.
    pub english: String,
    /// One for every English text, in its order.
    pub texts: LimitedList<SharedText, MAX_TEXTS>,
    /// The names and texts that are not in the English file.
    pub extra: LimitedList<(SharedText, SharedText), MAX_EXTRA_TEXTS>,
}
