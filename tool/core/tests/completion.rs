use aurora_lang::completion::{self, Completion, MIN_PUBLISHED_FOR_USUAL};
use aurora_lang::{Strings, VERSION_TEXT};

const OPEN: &str = "DynamicStrings.OPEN";
const OK: &str = "DynamicStrings.OK";
const CLOSE: &str = "DynamicStrings.CLOSE";

fn strings(pairs: &[(&str, &str)]) -> Strings {
    pairs
        .iter()
        .map(|(name, value)| (name.to_string(), value.to_string()))
        .collect()
}

fn english() -> Strings {
    strings(&[
        (VERSION_TEXT, "0.7"),
        (OPEN, "Open"),
        (OK, "OK"),
        (CLOSE, "Close\r\nnow"),
    ])
}

fn measure(translation: &[(&str, &str)], marked: &[&str], usual: &[&str]) -> (usize, usize) {
    let marked = marked.iter().map(|name| name.to_string()).collect();
    let usual = usual.iter().map(|name| name.to_string()).collect();
    let Completion { texts, translated } =
        completion::measure(&english(), &strings(translation), &marked, &usual);
    (translated, texts)
}

#[test]
fn only_texts_with_words_count() {
    for text in [
        "???",
        "0px",
        "%1$dpx",
        "%1$s [%2$s]",
        "$VERSION ($SIZE)",
        "100%%",
        "",
        "12",
    ] {
        assert!(!completion::is_counted(OPEN, text), "{text}");
    }
    for text in ["OK", "Min Size 250px", "%1$s by %2$s", "$MAJOR r$REV", "Ja"] {
        assert!(completion::is_counted(OPEN, text), "{text}");
    }
    assert!(!completion::is_counted(VERSION_TEXT, "Beta"));
}

#[test]
fn a_text_is_translated_when_it_differs_or_is_marked_or_is_usually_the_same() {
    let same = [(OPEN, "Open"), (OK, "OK"), (CLOSE, "Close\nnow")];
    assert_eq!(measure(&same, &[], &[]), (0, 3));
    assert_eq!(measure(&same, &[OK], &[CLOSE]), (2, 3));
    assert_eq!(measure(&[(OPEN, "\u{d6}ppna")], &[], &[]), (1, 3));
    // A text that is not there is not translated, however it is marked.
    assert_eq!(measure(&[], &[OK], &[OPEN]), (0, 3));
}

#[test]
fn the_percent_is_rounded_down() {
    let percent = |translated, texts| Completion { texts, translated }.percent();
    assert_eq!(percent(1124, 1125), 99);
    assert_eq!(percent(1125, 1125), 100);
    assert_eq!(percent(2, 3), 66);
    assert_eq!(percent(0, 0), 100);
}

#[test]
fn usually_the_same_takes_half_of_at_least_five_translations() {
    let kept = strings(&[(OK, "OK"), (OPEN, "Open")]);
    let changed = strings(&[(OK, "Okej"), (OPEN, "\u{d6}ppna")]);
    let english = english();
    let names = |translations: &[&Strings]| {
        completion::usually_same(&english, translations)
            .into_iter()
            .collect::<Vec<_>>()
    };
    assert_eq!(MIN_PUBLISHED_FOR_USUAL, 5);
    assert_eq!(names(&[&kept, &kept, &kept, &kept]), [] as [&str; 0]);
    assert_eq!(
        names(&[&kept, &kept, &kept, &changed, &changed]),
        [OK, OPEN]
    );
    assert_eq!(
        names(&[&kept, &kept, &changed, &changed, &changed]),
        [] as [&str; 0]
    );
    // Half is enough.
    assert_eq!(
        names(&[&kept, &kept, &kept, &changed, &changed, &changed]),
        [OK, OPEN]
    );
}

#[test]
fn an_empty_translation_of_words_is_left_to_do() {
    for empty in ["", " ", "\r\n"] {
        assert_eq!(measure(&[(OPEN, empty)], &[], &[]), (0, 3), "{empty:?}");
        assert_eq!(
            measure(&[(OPEN, empty)], &[OPEN], &[OPEN]),
            (0, 3),
            "{empty:?}"
        );
    }
}
