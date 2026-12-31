use aurora_lang::{Details, Error, Source};
use serde::{Deserialize, Serialize, Serializer};

use crate::convert::{pairs_from_strings, strings_from_pairs};

/// A translation as the page has it, the `Source` type in TypeScript.
#[derive(Serialize, Deserialize)]
pub struct JsSource {
    pub details: Details,
    /// Ordered `[name, text]` pairs.
    pub strings: Vec<(String, String)>,
    /// A `Uint8Array` in the page.
    #[serde(serialize_with = "as_bytes")]
    pub flag: Vec<u8>,
}

fn as_bytes<S: Serializer>(bytes: &[u8], serializer: S) -> Result<S::Ok, S::Error> {
    serializer.serialize_bytes(bytes)
}

impl From<Source> for JsSource {
    fn from(source: Source) -> Self {
        Self {
            details: source.details,
            strings: pairs_from_strings(source.strings),
            flag: source.flag,
        }
    }
}

impl TryFrom<JsSource> for Source {
    type Error = Error;

    fn try_from(source: JsSource) -> Result<Self, Error> {
        Ok(Self {
            details: source.details,
            strings: strings_from_pairs(source.strings)?,
            flag: source.flag,
        })
    }
}
