//! The expected texts were recorded from the original C# converter (RTeeL).

use aurora_lang::shape::{shape, unshape};
use aurora_lang::xml;

/// Each case is its name, the text and what the original converter returned.
const ORIGINAL: &[(&str, &str, &str)] = &[
    (
        "one word",
        "\u{0645}\u{0631}\u{062D}\u{0628}\u{0627}",
        "\u{FE8E}\u{FE92}\u{FEA3}\u{FEAE}\u{FEE3}",
    ),
    (
        "two words",
        "\u{0645}\u{0644}\u{0641} \u{062C}\u{062F}\u{064A}\u{062F}",
        "\u{FEAA}\u{FEF3}\u{FEAA}\u{FE9F} \u{FED2}\u{FEE0}\u{FEE3}",
    ),
    (
        "lam-alef in the middle",
        "\u{0633}\u{0644}\u{0627}\u{0645}",
        "\u{FEE1}\u{FEFC}\u{FEB3}",
    ),
    (
        "lam-alef at the start",
        "\u{0644}\u{0627} \u{0634}\u{064A}\u{0621}",
        "\u{FE80}\u{FEF2}\u{FEB7} \u{FEFB}",
    ),
    (
        "lam-alef with marks",
        "\u{0633}\u{0644}\u{064E}\u{0651}\u{0627}\u{0645}",
        "\u{FEE1}\u{0651}\u{064E}\u{FEFC}\u{FEB3}",
    ),
    (
        "tashkeel",
        "\u{0645}\u{064F}\u{062D}\u{064E}\u{0645}\u{064E}\u{0651}\u{062F}\u{064C}",
        "\u{064C}\u{FEAA}\u{0651}\u{064E}\u{FEE4}\u{064E}\u{FEA4}\u{064F}\u{FEE3}",
    ),
    (
        "brackets",
        "(\u{062D}\u{0630}\u{0641}) [\u{0646}\u{0639}\u{0645}] \u{00AB}\u{0644}\u{0627}\u{00BB}",
        "\u{00AB}\u{FEFB}\u{00BB} [\u{FEE2}\u{FECC}\u{FEE7}] (\u{FED1}\u{FEAC}\u{FEA3})",
    ),
    (
        "mixed with placeholders",
        "\u{062D}\u{0630}\u{0641} %1$s \u{0645}\u{0646} Aurora\u{061F}",
        "\u{061F}Aurora \u{FEE6}\u{FEE3} %1$s \u{FED1}\u{FEAC}\u{FEA3}",
    ),
    (
        "two lines",
        "\u{0627}\u{0644}\u{0633}\u{0637}\u{0631} \u{0627}\u{0644}\u{0623}\u{0648}\u{0644}\r\n\u{0627}\u{0644}\u{0633}\u{0637}\u{0631} \u{0627}\u{0644}\u{062B}\u{0627}\u{0646}\u{064A}",
        "\u{FEDD}\u{FEED}\u{FEF7}\u{FE8D} \u{FEAE}\u{FEC4}\u{FEB4}\u{FEDF}\u{FE8D}\r\n\u{FEF2}\u{FEE7}\u{FE8E}\u{FE9C}\u{FEDF}\u{FE8D} \u{FEAE}\u{FEC4}\u{FEB4}\u{FEDF}\u{FE8D}",
    ),
    (
        "farsi",
        "\u{067E}\u{0686}\u{0698}\u{06A9}\u{06AF}\u{06CC} \u{06AF}\u{067E} \u{0645}\u{06CC}\u{200C}\u{062E}\u{0648}\u{0627}\u{0647}\u{0645}",
        "\u{FEE2}\u{FEEB}\u{FE8D}\u{FEEE}\u{FEA7}\u{200C}\u{FBFD}\u{FEE3} \u{FB57}\u{FB94} \u{FBFD}\u{FB95}\u{FB90}\u{FB8B}\u{FB7D}\u{FB58}",
    ),
    ("one letter", "\u{0628}", "\u{FE8F}"),
    (
        "alef maksura after a letter that does not join",
        "\u{0623}\u{062E}\u{0631}\u{0649}",
        // The original writes U+FEFF here, an invisible mark that loses the
        // letter. U+FEEF is the isolated alef maksura.
        "\u{FEEF}\u{FEAE}\u{FEA7}\u{FE83}",
    ),
    (
        "alef maksura joined",
        "\u{0639}\u{0644}\u{0649}",
        "\u{FEF0}\u{FEE0}\u{FECB}",
    ),
    (
        "all letters",
        "\u{0621} \u{0622}\u{0623}\u{0624}\u{0625}\u{0626}\u{0627}\u{0628}\u{0629}\u{062A}\u{062B}\u{062C}\u{062D}\u{062E}\u{062F}\u{0630}\u{0631}\u{0632}\u{0633}\u{0634}\u{0635}\u{0636}\u{0637}\u{0638}\u{0639}\u{063A}\u{0640}\u{0641}\u{0642}\u{0643}\u{0644}\u{0645}\u{0646}\u{0647}\u{0648}\u{064A}",
        "\u{FEF1}\u{FEEE}\u{FEEC}\u{FEE8}\u{FEE4}\u{FEE0}\u{FEDC}\u{FED8}\u{FED4}\u{0640}\u{FED0}\u{FECC}\u{FEC8}\u{FEC4}\u{FEC0}\u{FEBC}\u{FEB8}\u{FEB3}\u{FEAF}\u{FEAD}\u{FEAB}\u{FEAA}\u{FEA8}\u{FEA4}\u{FEA0}\u{FE9C}\u{FE97}\u{FE94}\u{FE91}\u{FE8E}\u{FE8B}\u{FE87}\u{FE85}\u{FE83}\u{FE81} \u{FE80}",
    ),
    (
        "tashkeel around the ends",
        "\u{064E}\u{0628}\u{064E}\u{064E}\u{0628}\u{064E}\u{064E} \u{0644}\u{064E}\u{0627} \u{0628}\u{0644}\u{0623}",
        "\u{FEF8}\u{FE91} \u{064E}\u{FEFB} \u{064E}\u{064E}\u{FE90}\u{064E}\u{064E}\u{FE91}\u{064E}",
    ),
];

#[test]
fn matches_the_original_converter() {
    for (name, input, expected) in ORIGINAL {
        assert_eq!(shape(input), *expected, "{name}");
    }
}

#[test]
fn shaping_twice_is_the_same_as_shaping_once() {
    for (name, input, _) in ORIGINAL {
        let once = shape(input);
        assert_eq!(shape(&once), once, "{name}");
    }
}

#[test]
fn leaves_a_text_with_presentation_forms_alone() {
    for text in [
        "\u{fee1}\u{fefc}\u{feb3} \u{644}\u{627}",
        "\u{fb56} (\u{628})",
    ] {
        assert_eq!(shape(text), text);
    }
}

#[test]
fn leaves_a_text_without_arabic_letters_alone() {
    for text in [
        "",
        "Open (%1$s) <now>\r\nplease",
        // Hebrew is turned by `draw`.
        "\u{5e9}\u{5dc}\u{5d5}\u{5dd} (\u{5d0})",
        // Digits, punctuation and tatweel have no joined shapes, so nothing
        // would show that such a text was already turned around.
        "GB \u{6f1}\u{6f2} (\u{61f})",
        "\u{640} a",
    ] {
        assert_eq!(shape(text), text);
    }
}

#[test]
fn numbers_keep_their_own_order() {
    for (text, expected) in [
        // Persian and Arabic-Indic digits next to a word.
        (
            "\u{628} \u{6f2}\u{6f0}\u{6f1}\u{6f5}",
            "\u{6f2}\u{6f0}\u{6f1}\u{6f5} \u{fe8f}",
        ),
        ("\u{628}\u{661}\u{662}", "\u{661}\u{662}\u{fe8f}"),
        // Decimal and thousands separators belong to the number.
        (
            "\u{628} \u{661}\u{66c}\u{662}\u{663}\u{66b}\u{664}",
            "\u{661}\u{66c}\u{662}\u{663}\u{66b}\u{664} \u{fe8f}",
        ),
        // A separator that is not between digits moves like any other sign.
        (
            "\u{628}\u{661}\u{662}\u{66b}",
            "\u{66b}\u{661}\u{662}\u{fe8f}",
        ),
        (
            "\u{66c}\u{661}\u{662}\u{628}",
            "\u{fe8f}\u{661}\u{662}\u{66c}",
        ),
    ] {
        assert_eq!(shape(text), expected, "{text}");
        assert_eq!(shape(expected), expected, "{text}");
    }
}

#[test]
fn a_pasted_special_character_does_not_stop_the_joining() {
    for special in ['\u{feff}', '\u{fdf2}', '\u{fdfc}', '\u{fd3e}', '\u{fd3f}'] {
        let text = format!("\u{633}\u{644}\u{627}\u{645} {special}");
        let once = shape(&text);
        assert_eq!(once, format!("{special} \u{fee1}\u{fefc}\u{feb3}"));
        assert_eq!(shape(&once), once);
    }
}

#[test]
fn the_original_results_turn_back_into_the_texts() {
    for (name, input, expected) in ORIGINAL {
        let back = unshape(expected);
        assert_eq!(shape(&back), shape(input), "{name}");
        // The original loses the letter in one case, which cannot come back.
        if !expected.contains('\u{feef}') {
            assert_eq!(back, *input, "{name}");
        }
    }
}

#[test]
fn unshape_gives_back_what_was_shaped() {
    for text in [
        // Arabic with Latin words, Latin digits, a placeholder and brackets.
        "\u{62d}\u{630}\u{641} %1$s (Aurora 0.7) \u{645}\u{646} [USB]?",
        // Persian and Arabic-Indic numbers with their separators.
        "\u{628} \u{6f2}\u{6f0}\u{6f1}\u{6f5} \u{661}\u{66c}\u{662}\u{66b}\u{663}",
        // Marks, also between a lam and its alef and after the alef.
        "\u{645}\u{64f}\u{62d}\u{64e}\u{645}\u{64e}\u{651}\u{62f}\u{64c} \u{633}\u{644}\u{64e}\u{651}\u{627}\u{645} \u{644}\u{64e}\u{627}",
        "\u{627}\u{644}\u{633}\u{637}\u{631} \u{627}\u{644}\u{623}\u{648}\u{644}\r\n\r\nUSB \u{62c}\u{62f}\u{64a}\u{62f}  ",
        "\u{ab}\u{644}\u{627}\u{bb} <\u{646}\u{639}\u{645}> {\u{640}}",
        "\u{67e}\u{686}\u{698}\u{6a9}\u{6af}\u{6cc} \u{645}\u{6cc}\u{200c}\u{62e}\u{648}\u{627}\u{647}\u{645}",
    ] {
        let shaped = shape(text);
        assert_ne!(shaped, text);
        assert_eq!(unshape(&shaped), text, "{shaped}");
    }
}

#[test]
fn unshape_leaves_what_it_cannot_give_back() {
    for text in [
        // Nothing drawn: letters as typed, other scripts, ligature signs.
        "\u{633}\u{644}\u{627}\u{645} (%s)",
        "Open (%1$s) <now>",
        "\u{fdf2} \u{feff}",
        // A joined shape in a place where shaping writes another one.
        "\u{fe92}",
        // Partly drawn and partly typed.
        "\u{fe8f} \u{628}",
        // A shape that shaping never writes.
        "\u{fbd3}",
    ] {
        assert_eq!(unshape(text), text);
    }
}

/// A repeatable stream of numbers for making up texts.
fn next_random(state: &mut u64) -> usize {
    const MULTIPLIER: u64 = 6_364_136_223_846_793_005;
    *state = state.wrapping_mul(MULTIPLIER).wrapping_add(1);
    (*state >> 33) as usize
}

#[test]
fn unshaping_made_up_texts_keeps_what_the_console_draws() {
    const TEXTS: usize = 20_000;
    const LONGEST: usize = 14;
    let pieces: Vec<String> = ('\u{621}'..='\u{64a}')
        .chain("\u{67e}\u{686}\u{698}\u{6a9}\u{6af}\u{6cc}".chars())
        .chain("\u{644}\u{627}\u{644}\u{627}\u{644}\u{623}\u{64e}\u{651}\u{64b}".chars())
        .chain("      ()<\u{bb}a1%$.\u{200c}\u{61f}\u{661}\u{6f2}\u{66b}".chars())
        .map(String::from)
        .chain(["\r\n".to_string()])
        .collect();
    let mut state = 1;
    let mut kept = Vec::new();
    for _ in 0..TEXTS {
        let length = 1 + next_random(&mut state) % LONGEST;
        let text: String = (0..length)
            .map(|_| pieces[next_random(&mut state) % pieces.len()].as_str())
            .collect();
        let shaped = shape(&text);
        let back = unshape(&shaped);
        assert_eq!(shape(&back), shaped, "{text:?}");
        if back == shaped && shaped != text {
            kept.push(text);
        }
    }
    assert_eq!(kept, Vec::<String>::new());
}

#[test]
fn the_arabic_translation_is_typed_text_that_draws_back_exactly() {
    let path = concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/../../translations/0.7/ar_mansoor/strings.xml"
    );
    let data = std::fs::read(path).expect("the translation is there");
    let texts = xml::read(path, &data).expect("the translation is valid");
    for (name, value) in &texts {
        let drawn = shape(value);
        assert_eq!(shape(&unshape(&drawn)), drawn, "{name}");
        // Unshaping changes nothing in a text that is already typed.
        assert_eq!(unshape(value), *value, "{name}");
    }
}

/// The expected texts are worked out by hand from Unicode's bidirectional rules:
/// the line goes from right to left, and left-to-right words keep their order
/// together with what stands between them.
#[test]
fn left_to_right_phrases_keep_their_own_order() {
    const FIRST: &str = "\u{628}";
    const SECOND: &str = "\u{62c}";
    let first = shape(FIRST);
    let second = shape(SECOND);
    for (text, expected) in [
        (
            format!("{FIRST} RSS feeds {SECOND}"),
            format!("{second} RSS feeds {first}"),
        ),
        // Signs at the edge of a phrase follow the line, not the phrase.
        (
            format!("{FIRST} Unexpected filter '%1$s' at line %2$d."),
            format!(".Unexpected filter '%1$s' at line %2$d {first}"),
        ),
        (
            format!("{FIRST} Aurora 0.7b.2 (Xbox 360)..."),
            format!("...Aurora 0.7b.2 (Xbox 360) {first}"),
        ),
        (
            format!("{FIRST} (Aurora) {SECOND}"),
            format!("{second} (Aurora) {first}"),
        ),
        (
            format!("{FIRST} (RSS feeds, file(s))"),
            format!("(RSS feeds, file(s)) {first}"),
        ),
        (
            format!("{FIRST} Hdd1:\\Games\\default.xex {SECOND}"),
            format!("{second} Hdd1:\\Games\\default.xex {first}"),
        ),
        // Numbers and placeholders with no words are placed one by one.
        (
            format!("{FIRST} 12:30 4:3 1.2.3 50% %d%%"),
            format!("%d%% 50% 1.2.3 4:3 12:30 {first}"),
        ),
        (
            format!("{FIRST} %1$s [%2$s] %3$s"),
            format!("%3$s [%2$s] %1$s {first}"),
        ),
        (
            format!("{FIRST} \u{6f1}\u{6f2}:\u{6f3}\u{6f0} \u{6f0}.\u{6f7}/\u{6f2}"),
            format!("\u{6f0}.\u{6f7}/\u{6f2} \u{6f1}\u{6f2}:\u{6f3}\u{6f0} {first}"),
        ),
    ] {
        assert_eq!(shape(&text), expected, "{text}");
        assert_eq!(unshape(&expected), text, "{expected}");
    }
}

/// "MB 10" on the console is both "10 MB" and "MB 10" as typed. Reading takes
/// the number to belong to the word before it, as in "Windows 10".
#[test]
fn a_number_before_a_word_belongs_to_the_line() {
    let letter = shape("\u{628}");
    let drawn = format!("MB 10 {letter}");
    assert_eq!(shape("\u{628} 10 MB"), drawn);
    assert_eq!(shape("\u{628} MB 10"), drawn);
    assert_eq!(unshape(&drawn), "\u{628} MB 10");
    assert_eq!(
        unshape(&format!("Windows 10 {letter}")),
        "\u{628} Windows 10"
    );
}

#[test]
fn percent_signs_between_values_belong_to_one_of_them() {
    let letter = shape("\u{628}");
    for (text, expected) in [
        ("%d%d", "%d%d"),
        ("%s%s", "%s%s"),
        ("%1$s%2$s", "%2$s%1$s"),
        ("%d%%%s", "%s%d%%"),
        // A percent sign inside digits keeps them one number.
        ("1%2", "1%2"),
        ("5%%5", "5%%5"),
        ("%50 %%5%", "%%5% %50"),
    ] {
        let typed = format!("\u{628} {text}");
        let drawn = format!("{expected} {letter}");
        assert_eq!(shape(&typed), drawn, "{text}");
        assert_eq!(shape(&unshape(&drawn)), drawn, "{text}");
    }
}

#[test]
fn persian_digits_stay_with_the_word_before_them() {
    let first = shape("\u{628}");
    let second = shape("\u{62c}");
    for (text, expected) in [
        (
            "\u{628} Xbox \u{6f3}\u{6f6}\u{6f0}",
            format!("Xbox \u{6f3}\u{6f6}\u{6f0} {first}"),
        ),
        (
            "\u{628} Windows \u{6f1}\u{66b}\u{6f5} \u{62c}",
            format!("{second} Windows \u{6f1}\u{66b}\u{6f5} {first}"),
        ),
        (
            "\u{628} \u{6f1}\u{66c}\u{6f0}\u{6f0}\u{6f0}\u{66b}\u{6f5}",
            format!("\u{6f1}\u{66c}\u{6f0}\u{6f0}\u{6f0}\u{66b}\u{6f5} {first}"),
        ),
    ] {
        assert_eq!(shape(text), expected, "{text}");
        assert_eq!(unshape(&expected), text, "{text}");
    }
}

#[test]
fn every_kind_of_line_break_separates_lines() {
    let first = shape("\u{628} \u{62c}");
    let second = shape("\u{62c}");
    for line_break in ["\r\n", "\n", "\r", "\n\n"] {
        let typed = format!("\u{628} \u{62c}{line_break}\u{62c}");
        let drawn = format!("{first}{line_break}{second}");
        assert_eq!(shape(&typed), drawn, "{line_break:?}");
        assert_eq!(unshape(&drawn), typed, "{line_break:?}");
    }
}

#[test]
fn texts_built_from_any_pieces_keep_the_promises() {
    const TEXTS: usize = 20_000;
    const LONGEST: usize = 12;
    let typed = [
        "%d",
        "%s",
        "%1$s",
        "%2$d",
        "%%",
        "%",
        "1",
        "25",
        "\u{663}",
        "\u{6f4}",
        "\u{66b}",
        "\u{66c}",
        ".",
        ":",
        "-",
        "$",
        "(",
        ")",
        "[",
        "]",
        "{",
        "}",
        "<",
        ">",
        " ",
        " ",
        " ",
        "\r\n",
        "\n",
        "\r",
        "\u{64e}",
        "\u{651}",
        "\u{301}",
        "a",
        "Xbox",
        "\u{5e9}\u{5dc}",
        "\u{628}",
        "\u{633}\u{644}\u{627}\u{645}",
        "\u{644}\u{627}",
        "\u{60c}",
        "\u{200c}",
    ];
    // The same pieces with drawn words, to make texts that are partly drawn.
    let drawn: Vec<String> = typed
        .iter()
        .map(|piece| piece.to_string())
        .chain(["\u{628}", "\u{633}\u{644}\u{627}\u{645}", "\u{644}\u{627}"].map(shape))
        .collect();
    let mut state = 7;
    for _ in 0..TEXTS {
        let length = 1 + next_random(&mut state) % LONGEST;
        let picks: Vec<usize> = (0..length).map(|_| next_random(&mut state)).collect();
        let text: String = picks.iter().map(|pick| typed[pick % typed.len()]).collect();
        let any: String = picks
            .iter()
            .map(|pick| drawn[pick % drawn.len()].as_str())
            .collect();

        let shaped = shape(&text);
        assert_eq!(shape(&shaped), shaped, "{text:?}");
        for stored in [&shaped, &any] {
            let back = unshape(stored);
            assert!(back == *stored || shape(&back) == *stored, "{stored:?}");
        }
    }
}
