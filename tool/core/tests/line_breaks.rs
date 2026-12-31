//! Aurora wraps a long text in a message box itself, and puts the lines of a turned text in
//! the wrong order, so they are broken before the text is turned.

use aurora_lang::shape::draw;
use aurora_lang::{
    Details, MAIN_TABLE, Severity, Source, Strings, VERSION_TEXT, check, pack, package, table, xml,
};

const PACK: &str = "test.xzp";
const PROMPT: &str = "DynamicStrings.IDS_SCANPATH_MSGBOX_DELETE_PROMPT";
const TITLE: &str = "DynamicStrings.IDS_SCANPATH_MSGBOX_DELETE_TITLE";
const ADDED_BREAK: &str = " \n";
/// "settings", six letters
const HEBREW: &str = "\u{5d4}\u{5d2}\u{5d3}\u{5e8}\u{5d5}\u{5ea}";
/// "the settings", with letters that join
const ARABIC: &str = "\u{627}\u{644}\u{627}\u{639}\u{62f}\u{627}\u{62f}";

fn source(name: &str, value: &str) -> Source {
    Source {
        details: Details {
            language: "Test".to_string(),
            display_name: "Test".to_string(),
            code: "ar-SA".to_string(),
            translator: "Sopor".to_string(),
            credit: None,
            version: "0.7".to_string(),
            source: None,
            same_as_english: Vec::new(),
        },
        strings: Strings::from_iter([
            (name.to_string(), value.to_string()),
            (VERSION_TEXT.to_string(), "0.7".to_string()),
        ]),
        flag: Vec::new(),
    }
}

/// The text as the console gets it, and as opening the pack gives it back.
fn built(name: &str, typed: &str) -> (String, String) {
    let data = pack::build(&source(name, typed)).unwrap();
    let files = package::read(PACK, &data).unwrap();
    let rows = table::read(MAIN_TABLE, &files[MAIN_TABLE]).unwrap().rows;
    // The nameless rows are sorted by name, and the version text comes first.
    let stored = rows[1].value.clone();

    let english = Strings::from_iter([
        (name.to_string(), String::new()),
        (VERSION_TEXT.to_string(), "0.7".to_string()),
    ]);
    let opened = pack::extract(PACK, &data, Some(&english)).unwrap();
    (stored, opened.strings[name].clone())
}

fn words(word: &str, count: usize) -> String {
    vec![word; count].join(" ")
}

#[test]
fn a_long_text_is_broken_before_it_is_turned() {
    // Five Hebrew words or four Arabic ones fit in a line, with their spaces.
    for (word, fitting, left_over) in [(HEBREW, 5, 2), (ARABIC, 4, 4)] {
        let typed = words(word, 12);

        let (stored, opened) = built(PROMPT, &typed);

        let lines: Vec<&str> = stored.split(ADDED_BREAK).collect();
        assert_eq!(lines.len(), 3, "{stored}");
        // The first line is the one that is read first.
        assert_eq!(lines[0], draw(&words(word, fitting)));
        assert_eq!(lines[2], draw(&words(word, left_over)));
        assert_eq!(opened, typed);
    }
}

#[test]
fn the_translators_own_breaks_stay() {
    let typed = format!("{}\r\n\r\n{HEBREW} \r\n{HEBREW}", words(HEBREW, 8));

    let (stored, opened) = built(PROMPT, &typed);

    assert_eq!(stored.matches(ADDED_BREAK).count(), 1, "{stored}");
    assert_eq!(opened, typed);
}

#[test]
fn a_filled_in_value_is_given_room_and_never_broken() {
    let typed = format!("{} %1$s {}", words(HEBREW, 3), words(HEBREW, 2));

    let (stored, opened) = built(PROMPT, &typed);

    let lines: Vec<&str> = stored.split(ADDED_BREAK).collect();
    assert_eq!(lines.len(), 2, "{stored}");
    assert!(lines[0].contains("%1$s"), "{stored}");
    assert_eq!(opened, typed);
}

#[test]
fn other_texts_and_other_languages_are_left_alone() {
    let long = words(HEBREW, 12);
    let german = words("Einstellungen", 12);

    for (name, typed) in [
        (TITLE, &long),
        ("DynamicStrings.IDS_PASTE_NOTICE", &long),
        (PROMPT, &german),
    ] {
        let (stored, opened) = built(name, typed);

        assert!(!stored.contains('\n'), "{stored}");
        assert_eq!(&opened, typed);
    }
}

#[test]
fn a_pack_without_added_breaks_opens_as_before() {
    let typed = format!("{HEBREW} \r\n{HEBREW}");
    let data = xml::write(&source(PROMPT, &typed).strings);
    assert_eq!(
        xml::read("strings.xml", data.as_bytes()).unwrap()[PROMPT],
        typed
    );

    assert_eq!(built(PROMPT, &typed).1, typed);
}

/// Aurora 0.4 fills values in as they are stored, which is after the lines were broken.
#[test]
fn values_are_checked_in_the_order_that_is_stored() {
    const OLD_VERSION: &str = "0.4";
    let long = words(ARABIC, 4);
    let passes = |first: &str, second: &str| {
        let mut translation = source(PROMPT, &format!("{long} {first} {long} {second} {long}"));
        translation.details.version = OLD_VERSION.to_string();
        let mut english = translation.strings.clone();
        english.insert(PROMPT.to_string(), "Copy %d files to %s?".to_string());
        !check::run(&translation, &english, "", OLD_VERSION)
            .iter()
            .any(|problem| {
                problem.severity == Severity::Error && problem.text.as_deref() == Some(PROMPT)
            })
    };

    assert_ne!(passes("%d", "%s"), passes("%s", "%d"));
}
