//! A text may be long and comes from strangers, so no step may be much slower than linear.

use std::time::{Duration, Instant};

use aurora_lang::shape::{shape, unshape};
use aurora_lang::{Details, Source, Strings, check};

/// The longest text a table can hold, in bytes.
const LONGEST_TEXT: usize = 64 * 1024;
const LIMIT: Duration = Duration::from_secs(1);

/// `start`, then `repeated` up to half the longest text, then `rest` up to all of it.
fn fill(start: &str, repeated: &str, rest: &str) -> String {
    let mut text = start.to_string();
    while text.len() < LONGEST_TEXT / 2 {
        text.push_str(repeated);
    }
    while text.len() < LONGEST_TEXT {
        text.push_str(rest);
    }
    text
}

fn check_one(text: &str) {
    let name = "DynamicStrings.TEXT".to_string();
    let source = Source {
        details: Details {
            language: "Arabic".to_string(),
            display_name: "Arabic".to_string(),
            code: "ar".to_string(),
            translator: "x".to_string(),
            credit: None,
            version: "0.7".to_string(),
            source: None,
            same_as_english: Vec::new(),
        },
        strings: Strings::from_iter([(name.clone(), text.to_string())]),
        flag: Vec::new(),
    };
    let english = Strings::from_iter([(name, "%s %d".to_string())]);
    check::run(&source, &english, "ar_x", "0.7");
}

fn timed<T>(name: &str, step: &str, work: impl FnOnce() -> T) -> T {
    let started = Instant::now();
    let result = work();
    let took = started.elapsed();
    assert!(took < LIMIT, "{step} of {name} took {took:?}");
    result
}

#[test]
fn long_texts_are_turned_in_close_to_linear_time() {
    for (name, repeated, rest) in [
        ("bracket pairs", "()", "()"),
        ("bracket pairs around words", "(a)", "[b] "),
        ("bracket pairs around letters", "(\u{628})", "{\u{628}}"),
        ("nested brackets", "(", ")"),
        ("unmatched brackets", "(", "]"),
        ("placeholders", "%d", "%1$s "),
        ("percent signs", "%", "%%d"),
        ("numbers", "1 ", "1.2%"),
        ("digits", "1", "\u{661}"),
        ("Persian numbers", "\u{6f1}\u{66b}", "\u{6f1} "),
        ("words", "a ", "b."),
        ("marks", "\u{64e}", "\u{628}\u{651}"),
        ("lam-alef pairs", "\u{644}\u{627}", "\u{644}\u{64e}\u{627} "),
    ] {
        let text = fill("\u{628} a ", repeated, rest);
        let drawn = timed(name, "shape", || shape(&text));
        timed(name, "unshape", || unshape(&drawn));
        timed(name, "check", || check_one(&text));
        timed(name, "check of the drawn text", || check_one(&drawn));
    }
}
