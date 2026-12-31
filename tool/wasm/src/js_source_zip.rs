use aurora_lang::source_zip::SourceZip;
use serde::{Serialize, Serializer};

/// The files of a zip file as the page has them, the `SourceZipFiles` type in TypeScript.
#[derive(Serialize)]
pub struct JsSourceZip {
    #[serde(serialize_with = "as_bytes")]
    pub strings: Vec<u8>,
    #[serde(serialize_with = "as_optional_bytes")]
    pub details: Option<Vec<u8>>,
    #[serde(serialize_with = "as_optional_bytes")]
    pub flag: Option<Vec<u8>>,
}

fn as_bytes<S: Serializer>(bytes: &[u8], serializer: S) -> Result<S::Ok, S::Error> {
    serializer.serialize_bytes(bytes)
}

fn as_optional_bytes<S: Serializer>(
    bytes: &Option<Vec<u8>>,
    serializer: S,
) -> Result<S::Ok, S::Error> {
    match bytes {
        Some(bytes) => serializer.serialize_bytes(bytes),
        None => serializer.serialize_none(),
    }
}

impl From<SourceZip> for JsSourceZip {
    fn from(files: SourceZip) -> Self {
        Self {
            strings: files.strings,
            details: files.details,
            flag: files.flag,
        }
    }
}
