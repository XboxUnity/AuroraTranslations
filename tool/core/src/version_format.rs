//! What a version of Aurora looks like, such as `0.7`.

use crate::MAX_FILE_NAME;

/// Digits, one dot and digits, short enough to be a folder name.
/// `.github/scripts/intake_publish.py` has its own copy of this rule.
pub fn is_version(text: &str) -> bool {
    let is_number = |part: &str| !part.is_empty() && part.bytes().all(|byte| byte.is_ascii_digit());
    text.len() <= MAX_FILE_NAME
        && text
            .split_once('.')
            .is_some_and(|(major, minor)| is_number(major) && is_number(minor))
}
