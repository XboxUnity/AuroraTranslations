//! Reads the fields of `language.dat`, also of a damaged one.

use serde_json::{Map, Value};

const BYTE_ORDER_MARK: &[u8] = b"\xef\xbb\xbf";

/// The fields that can be read, and whether the whole file could.
pub(crate) fn fields(data: &[u8], wanted: &[&str]) -> (Map<String, Value>, bool) {
    let data = data.strip_prefix(BYTE_ORDER_MARK).unwrap_or(data);
    if let Ok(Value::Object(fields)) = serde_json::from_slice(data) {
        return (fields, true);
    }
    let text = String::from_utf8_lossy(data);
    let mut fields = Map::new();
    for &key in wanted {
        if let Some(value) = value_of(&text, key) {
            fields.insert(key.to_string(), value);
        }
    }
    (fields, false)
}

/// The value written after `"key":`, if it is whole.
fn value_of(text: &str, key: &str) -> Option<Value> {
    let quoted = format!("\"{key}\"");
    let after = &text[text.find(&quoted)? + quoted.len()..];
    let after = after.trim_start().strip_prefix(':')?.trim_start();
    serde_json::Deserializer::from_str(after)
        .into_iter::<Value>()
        .next()?
        .ok()
}
