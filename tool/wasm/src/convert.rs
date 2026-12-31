//! Between the page's shapes and the core's. No rules of its own.

use aurora_lang::{Error, Result, Strings};

/// The file named in errors about the texts of a translation.
const STRINGS_FILE: &str = "strings.xml";

/// Ordered `[name, text]` pairs as texts. A repeated name is refused, since one of its
/// texts would be lost.
pub fn strings_from_pairs(pairs: Vec<(String, String)>) -> Result<Strings> {
    let mut strings = Strings::new();
    for (name, text) in pairs {
        if strings.contains_key(&name) {
            return Err(Error::DuplicateText {
                file: STRINGS_FILE.to_string(),
                name,
            });
        }
        strings.insert(name, text);
    }
    Ok(strings)
}

pub fn pairs_from_strings(strings: Strings) -> Vec<(String, String)> {
    strings.into_iter().collect()
}
