//! The number that `language.dat` holds for each language: the place of its flag in the list
//! of flags (`web/public/flags/sprites.txt`), counted from 0. Aurora never reads it. The packs of
//! the old translation tool have it, so ours do too.

/// For a language whose number is not known.
const NO_INDEX: i32 = -1;

/// The flags that the released and shared packs have, and those of the languages offered on the page.
const INDEXES: [(&str, i32); 69] = [
    ("af-ZA", 209),
    ("ar", 173),
    ("az-AZ", 17),
    ("be-BY", 23),
    ("bg-BG", 36),
    ("bn-BD", 20),
    ("bs-BA", 30),
    ("ca-ES", 214),
    ("cs-CZ", 60),
    ("cy-GB", 247),
    ("da-DK", 62),
    ("de-DE", 85),
    ("el", 88),
    ("el-GR", 88),
    ("en-GB", 239),
    ("es-ES", 214),
    ("es-MX", 143),
    ("et-EE", 73),
    ("eu-ES", 22),
    ("fa-IR", 104),
    ("fi-FI", 78),
    ("fil-PH", 178),
    ("fr-CA", 41),
    ("fr-FR", 79),
    ("ga-IE", 106),
    ("gl-ES", 214),
    ("he-IL", 108),
    ("hi-IN", 102),
    ("hr-HR", 56),
    ("hu-HU", 100),
    ("hy-AM", 13),
    ("id-ID", 103),
    ("is-IS", 101),
    ("it", 109),
    ("it-IT", 109),
    ("ja-JP", 111),
    ("ka-GE", 84),
    ("kk-KZ", 114),
    ("ko-KR", 211),
    ("lt-LT", 127),
    ("lv-LV", 121),
    ("mk-MK", 130),
    ("mn-MN", 147),
    ("ms-MY", 133),
    ("mt-MT", 136),
    ("nb-NO", 169),
    ("nl-NL", 158),
    ("pl-PL", 180),
    ("pt-BR", 32),
    ("pt-PT", 181),
    ("ro-RO", 185),
    ("ru", 186),
    ("ru-RU", 186),
    ("sk-SK", 204),
    ("sl-SI", 205),
    ("sq-AL", 4),
    ("sr-RS", 200),
    ("sv-SE", 219),
    ("th-TH", 225),
    ("tr-TR", 231),
    ("uk-UA", 237),
    ("ur-PK", 171),
    ("uz-UZ", 242),
    ("vi-VN", 246),
    ("zh-CHS", 48),
    ("zh-CHT", 222),
    ("zh-CN", 48),
    ("zh-Hant", 48),
    ("zh-TW", 222),
];

/// The number for a language code, whatever its letter case.
pub(crate) fn language_index(code: &str) -> i32 {
    INDEXES
        .iter()
        .find(|(known, _)| known.eq_ignore_ascii_case(code))
        .map_or(NO_INDEX, |&(_, index)| index)
}
