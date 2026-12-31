//! Hebrew is stored in the order the console draws it, from left to right. Unlike
//! Arabic it has no joined shapes, so `language.dat` says that a pack was turned.

use aurora_lang::shape::draw;
use aurora_lang::{
    DETAILS_FILE, Details, MAIN_TABLE, Severity, Source, Strings, VERSION_TEXT, check, pack,
    package, table, xml,
};

const PACK: &str = "test.xzp";
const APPLE: &str = "DynamicStrings.APPLE";
const KEY: &str = "hebrewindisplayorder";
/// "settings"
const SETTINGS: &str = "\u{5d4}\u{5d2}\u{5d3}\u{5e8}\u{5d5}\u{5ea}";
const SETTINGS_DRAWN: &str = "\u{5ea}\u{5d5}\u{5e8}\u{5d3}\u{5d2}\u{5d4}";
/// "Hebrew (Israel)"
const NAME: &str = "\u{5e2}\u{5d1}\u{5e8}\u{5d9}\u{5ea} (\u{5d9}\u{5e9}\u{5e8}\u{5d0}\u{5dc})";
const NAME_DRAWN: &str =
    "(\u{5dc}\u{5d0}\u{5e8}\u{5e9}\u{5d9}) \u{5ea}\u{5d9}\u{5e8}\u{5d1}\u{5e2}";
const ALEF: &str = "\u{5d0}";
const BET_GIMEL: &str = "\u{5d1}\u{5d2}";
const GIMEL_BET: &str = "\u{5d2}\u{5d1}";

fn source(value: &str, display_name: &str) -> Source {
    Source {
        details: Details {
            language: "Hebrew".to_string(),
            display_name: display_name.to_string(),
            code: "he-IL".to_string(),
            translator: "JustMoon".to_string(),
            credit: None,
            version: "0.7".to_string(),
            source: None,
            same_as_english: Vec::new(),
        },
        strings: Strings::from_iter([
            (APPLE.to_string(), value.to_string()),
            (VERSION_TEXT.to_string(), "0.7".to_string()),
        ]),
        flag: b"flag".to_vec(),
    }
}

fn stored_value(data: &[u8]) -> String {
    let files = package::read(PACK, data).unwrap();
    table::read(MAIN_TABLE, &files[MAIN_TABLE]).unwrap().rows[0]
        .value
        .clone()
}

fn language_data(data: &[u8]) -> String {
    let files = package::read(PACK, data).unwrap();
    String::from_utf8(files[DETAILS_FILE].clone()).unwrap()
}

#[test]
fn hebrew_is_drawn_from_left_to_right() {
    for (typed, drawn) in [
        (SETTINGS.to_string(), SETTINGS_DRAWN.to_string()),
        (NAME.to_string(), NAME_DRAWN.to_string()),
        // Latin phrases, numbers, placeholders and versions keep their own order.
        (
            format!("{ALEF} Aurora 0.7b.2 {BET_GIMEL}: %1$s [%2$d]"),
            format!("[%2$d] %1$s :{GIMEL_BET} Aurora 0.7b.2 {ALEF}"),
        ),
        (format!("{ALEF} 50% 12:30"), format!("12:30 50% {ALEF}")),
        // Vowel points move with their letter, as marks do in Arabic.
        (
            "\u{5dc}\u{5b4}\u{5e4}".to_string(),
            "\u{5e4}\u{5b4}\u{5dc}".to_string(),
        ),
        // Lines are turned one by one, and only those with Hebrew letters.
        (
            format!("{BET_GIMEL}\r\nUSB (%1$s).\n{ALEF} USB"),
            format!("{GIMEL_BET}\r\nUSB (%1$s).\nUSB {ALEF}"),
        ),
    ] {
        assert_eq!(draw(&typed), drawn, "{typed}");
        assert_eq!(draw(&drawn), typed, "{typed}");
    }
}

#[test]
fn texts_without_right_to_left_letters_are_not_turned() {
    for text in ["", "Open (%1$s) <now>\r\nplease", "\u{5b4} 12"] {
        assert_eq!(draw(text), text);
    }
}

#[test]
fn a_pack_with_turned_hebrew_says_so_and_comes_back_as_typed() {
    let original = source(&format!("{SETTINGS} (%1$s)"), NAME);
    let data = pack::build(&original).unwrap();

    assert_eq!(stored_value(&data), format!("(%1$s) {SETTINGS_DRAWN}"));
    let details = language_data(&data);
    assert!(details.contains(NAME_DRAWN), "{details}");
    assert!(
        details.ends_with(&format!(",\"{KEY}\":true}}")),
        "{details}"
    );
    let extracted = pack::extract(PACK, &data, None).unwrap();
    assert_eq!(extracted.strings, original.strings);
    assert_eq!(extracted.details.display_name, NAME);
    assert_eq!(pack::build(&extracted).unwrap(), data);
}

#[test]
fn a_hebrew_display_name_alone_is_also_marked() {
    let data = pack::build(&source("Open", NAME)).unwrap();

    assert!(language_data(&data).contains(KEY));
    let extracted = pack::extract(PACK, &data, None).unwrap();
    assert_eq!(extracted.details.display_name, NAME);
}

#[test]
fn a_pack_without_hebrew_is_not_marked() {
    for text in ["Open", "\u{628} \u{5d0}"] {
        let data = pack::build(&source(text, "English")).unwrap();
        assert!(!language_data(&data).contains(KEY), "{text}");
    }
}

#[test]
fn hebrew_of_packs_made_elsewhere_stays_as_stored() {
    let built = pack::build(&source(SETTINGS, NAME)).unwrap();
    let mut files = package::read(PACK, &built).unwrap();
    let unmarked = language_data(&built).replace(&format!(",\"{KEY}\":true"), "");
    files.insert(DETAILS_FILE.to_string(), unmarked.into_bytes());
    let data = package::write(PACK, &files).unwrap();

    let extracted = pack::extract(PACK, &data, None).unwrap();

    assert_eq!(extracted.strings[APPLE], SETTINGS_DRAWN);
    assert_eq!(extracted.details.display_name, NAME_DRAWN);
}

#[test]
fn check_takes_hebrew_in_the_order_the_console_draws_it() {
    let english = Strings::from_iter([(APPLE.to_string(), "%1$s".to_string())]);
    let source = source(&format!("{ALEF} $1$s"), NAME);
    let problems = check::run(&source, &english, "he-IL_JustMoon", "0.7");
    assert!(
        problems
            .iter()
            .any(|problem| problem.severity == Severity::Warning
                && problem.message.contains("\"$1$s\"")),
        "{problems:#?}"
    );
}

#[test]
fn the_hebrew_translation_comes_back_from_its_pack() {
    let folder = concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/../../translations/0.7/he-IL_JustMoon"
    );
    let read = |name: &str| std::fs::read(format!("{folder}/{name}")).expect("the file is there");
    let original = Source {
        details: serde_json::from_slice(&read("details.json")).expect("the details are valid"),
        strings: xml::read("strings.xml", &read("strings.xml")).expect("the texts are valid"),
        flag: read("flag.png"),
    };
    assert_eq!(original.details.display_name, NAME);
    let data = pack::build(&original).unwrap();

    let extracted = pack::extract(PACK, &data, None).unwrap();

    let different: Vec<(&String, &String, &String)> = original
        .strings
        .iter()
        .filter_map(|(name, text)| {
            let back = &extracted.strings[name];
            (back != text).then_some((name, text, back))
        })
        .collect();
    assert_eq!(different, []);
    assert_eq!(extracted.details.display_name, NAME);
    assert_eq!(pack::build(&extracted).unwrap(), data);
}

/// A repeatable stream of numbers for making up texts.
fn next_random(state: &mut u64) -> usize {
    const MULTIPLIER: u64 = 6_364_136_223_846_793_005;
    *state = state.wrapping_mul(MULTIPLIER).wrapping_add(1);
    (*state >> 33) as usize
}

/// Whole pieces that need no Latin word, so what is turned comes back exactly.
const PIECES: [&str; 20] = [
    "\u{5d0}",
    "\u{5e9}\u{5dc}\u{5d5}\u{5dd}",
    "\u{5dc}\u{5b4}\u{5e4}\u{5b0}",
    "%1$s",
    "%2$d",
    "25",
    "0.7",
    "12:30",
    "50%",
    ".",
    ":",
    "-",
    "?",
    "!",
    "\"",
    "(%1$s)",
    "[\u{5d1}]",
    "(\u{5d1} 1)",
    "{\u{5d2}}",
    "<2>",
];
const LATIN_WORDS: [&str; 4] = ["a", "Xbox", "USB", "(USB)"];

/// Lines of pieces with spaces between them.
fn made_up_text(state: &mut u64, pieces: &[&str]) -> String {
    const LONGEST_LINE: usize = 7;
    const MOST_LINES: usize = 3;
    let lines: Vec<String> = (0..1 + next_random(state) % MOST_LINES)
        .map(|_| {
            let words: Vec<&str> = (0..1 + next_random(state) % LONGEST_LINE)
                .map(|_| pieces[next_random(state) % pieces.len()])
                .collect();
            words.join(" ")
        })
        .collect();
    lines.join("\r\n")
}

const MADE_UP_TEXTS: usize = 100_000;

#[test]
fn made_up_texts_without_latin_words_come_back_exactly() {
    let mut state = 3;
    for _ in 0..MADE_UP_TEXTS {
        let text = made_up_text(&mut state, &PIECES);
        assert_eq!(draw(&draw(&text)), text, "{text:?}");
    }
}

#[test]
fn made_up_texts_with_latin_words_build_the_same_after_being_extracted() {
    let pieces: Vec<&str> = PIECES.iter().chain(&LATIN_WORDS).copied().collect();
    let mut state = 5;
    for _ in 0..MADE_UP_TEXTS {
        let text = made_up_text(&mut state, &pieces);
        let drawn = draw(&text);
        // What comes back may be typed in another way, but it is drawn the same.
        assert_eq!(draw(&draw(&drawn)), drawn, "{text:?}");
    }
}

/// The console draws both of these the same, so only one of them can come back.
#[test]
fn a_number_before_a_latin_word_comes_back_after_it() {
    let drawn = format!("MB 10 {ALEF}");
    assert_eq!(draw(&format!("{ALEF} 10 MB")), drawn);
    assert_eq!(draw(&format!("{ALEF} MB 10")), drawn);
    assert_eq!(draw(&drawn), format!("{ALEF} MB 10"));
}
