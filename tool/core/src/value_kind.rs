//! What a placeholder takes from the values Aurora hands over.

/// The length forms that make a whole number twice as long.
const LONG_WHOLE_LENGTHS: [&str; 3] = ["I64", "ll", "j"];

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum ValueKind {
    Text,
    /// Text with one byte for each character, which `_vswprintf_p` takes for `%S` and `%hs`.
    NarrowText,
    Character,
    Whole,
    LongWhole,
    Decimal,
    Other,
}

impl ValueKind {
    /// The kind that a whole placeholder, such as `%1$.2f`, takes.
    pub(crate) fn of(placeholder: &str) -> Self {
        match placeholder.chars().next_back() {
            Some('d' | 'i' | 'o' | 'u' | 'x' | 'X')
                if LONG_WHOLE_LENGTHS
                    .iter()
                    .any(|length| placeholder.contains(length)) =>
            {
                Self::LongWhole
            }
            Some('d' | 'i' | 'o' | 'u' | 'x' | 'X') => Self::Whole,
            Some('e' | 'E' | 'f' | 'F' | 'g' | 'G' | 'a' | 'A') => Self::Decimal,
            Some('s' | 'S') if placeholder.ends_with('S') || placeholder.contains('h') => {
                Self::NarrowText
            }
            Some('s') => Self::Text,
            Some('c' | 'C') => Self::Character,
            _ => Self::Other,
        }
    }
}
