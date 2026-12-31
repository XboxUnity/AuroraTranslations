//! Language codes that mean the same.

/// Each group is one language, written in different ways.
const SAME: [&[&str]; 2] = [
    &["zh-CN", "zh-CHS", "zh-Hans"],
    &["zh-TW", "zh-CHT", "zh-Hant"],
];

/// Whether two codes are of one language: the same but for letter case, or written another
/// way. A code without a region is not taken for one with.
pub(crate) fn same_language(one: &str, other: &str) -> bool {
    one.eq_ignore_ascii_case(other)
        || SAME.iter().any(|group| {
            let has = |code: &str| group.iter().any(|known| known.eq_ignore_ascii_case(code));
            has(one) && has(other)
        })
}
