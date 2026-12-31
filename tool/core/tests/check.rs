use aurora_lang::{
    Details, MAX_FILE_NAME, Problem, Severity, Source, Strings, VERSION_TEXT, check, xml,
};

const FOLDER: &str = "sv-SE_Sopor";
const VERSION: &str = "0.7";
const OPEN: &str = "DynamicStrings.OPEN";
const COUNT: &str = "DynamicStrings.COUNT";
const LOCALE_ID: &str = "DynamicStrings.IDS_LOCALE_ID";

const PNG_SIGNATURE: &[u8] = b"\x89PNG\r\n\x1a\n";
const FLAG_SIDE: u32 = 64;

fn crc32(data: &[u8]) -> u32 {
    let mut crc = u32::MAX;
    for &byte in data {
        crc ^= u32::from(byte);
        for _ in 0..u8::BITS {
            crc = (crc >> 1) ^ (0xedb8_8320 * (crc & 1));
        }
    }
    !crc
}

fn chunk(name: &[u8], data: &[u8]) -> Vec<u8> {
    let checked = [name, data].concat();
    let mut out = (data.len() as u32).to_be_bytes().to_vec();
    out.extend(&checked);
    out.extend(crc32(&checked).to_be_bytes());
    out
}

fn header(width: u32, height: u32) -> Vec<u8> {
    let mut data = [width.to_be_bytes(), height.to_be_bytes()].concat();
    data.extend([8, 6, 0, 0, 0]);
    chunk(b"IHDR", &data)
}

fn png_of(chunks: &[Vec<u8>]) -> Vec<u8> {
    [PNG_SIGNATURE, &chunks.concat()].concat()
}

/// A whole PNG of the size of a flag. Its picture data is never decoded.
fn png() -> Vec<u8> {
    png_of(&[
        header(FLAG_SIDE, FLAG_SIDE),
        chunk(b"IDAT", b"picture"),
        chunk(b"IEND", b""),
    ])
}

fn strings(pairs: &[(&str, &str)]) -> Strings {
    pairs
        .iter()
        .map(|(name, value)| (name.to_string(), value.to_string()))
        .collect()
}

fn english() -> Strings {
    strings(&[
        (VERSION_TEXT, VERSION),
        (OPEN, "Open"),
        (COUNT, "%1$s has %2$d files, 100%% done"),
    ])
}

fn clean() -> Source {
    Source {
        details: Details {
            language: "Swedish".to_string(),
            display_name: "svenska (Sverige)".to_string(),
            code: "sv-SE".to_string(),
            translator: "Sopor".to_string(),
            credit: None,
            version: VERSION.to_string(),
            source: None,
            same_as_english: Vec::new(),
        },
        strings: strings(&[
            (VERSION_TEXT, VERSION),
            (OPEN, "\u{d6}ppna"),
            (COUNT, "%2$d filer i %1$s, 100%% klart"),
        ]),
        flag: png(),
    }
}

fn run(source: &Source) -> Vec<Problem> {
    check::run(source, &english(), FOLDER, VERSION)
}

/// The one problem there is, which must have this severity and text.
fn only(problems: Vec<Problem>, severity: Severity, text: Option<&str>) -> String {
    assert_eq!(problems.len(), 1, "{problems:#?}");
    let problem = &problems[0];
    assert_eq!(problem.severity, severity, "{}", problem.message);
    assert_eq!(problem.text.as_deref(), text, "{}", problem.message);
    problem.message.clone()
}

fn error_for_details(change: impl Fn(&mut Details)) -> String {
    let mut source = clean();
    change(&mut source.details);
    only(run(&source), Severity::Error, None)
}

#[test]
fn a_clean_translation_has_no_problems() {
    assert_eq!(run(&clean()), []);
}

#[test]
fn a_full_copy_of_the_english_file_has_no_problems() {
    let path = concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/../../translations/0.7/EN-US.xml"
    );
    let data = std::fs::read(path).expect("the English file is there");
    let english = xml::read(path, &data).expect("the English file is valid");
    let mut source = clean();
    source.strings = english.clone();
    source.strings[LOCALE_ID] = source.details.code.clone();
    assert_eq!(check::run(&source, &english, FOLDER, VERSION), []);
}

#[test]
fn each_needed_detail_must_be_filled_in() {
    assert!(error_for_details(|details| details.language.clear()).contains("language"));
    assert!(error_for_details(|details| details.display_name.clear()).contains("display name"));
    assert!(error_for_details(|details| details.code = " ".to_string()).contains("code"));
    assert!(error_for_details(|details| details.translator.clear()).contains("translator"));
}

#[test]
fn language_and_translator_must_fit_the_download_list() {
    for bad in ["Sv\u{e9}nska", "Sven\nska", "Svenska;"] {
        assert!(
            error_for_details(|details| details.language = bad.to_string()).contains("language")
        );
        assert!(
            error_for_details(|details| details.translator = bad.to_string())
                .contains("translator")
        );
    }
}

#[test]
fn the_version_must_match_the_folder() {
    let mut source = clean();
    source.details.version = "0.6".to_string();
    source.strings[VERSION_TEXT] = "0.6".to_string();
    let message = only(run(&source), Severity::Error, None);
    assert!(
        message.contains("0.6") && message.contains("0.7"),
        "{message}"
    );
}

#[test]
fn the_version_text_must_be_there_and_match() {
    let mut source = clean();
    source.strings[VERSION_TEXT] = "0.6".to_string();
    only(run(&source), Severity::Error, Some(VERSION_TEXT));
    source.strings.shift_remove(VERSION_TEXT);
    only(run(&source), Severity::Error, Some(VERSION_TEXT));
}

#[test]
fn the_file_name_must_fit_the_console() {
    let longest = "a".repeat(MAX_FILE_NAME - ".xzp".len());
    assert_eq!(check::run(&clean(), &english(), &longest, VERSION), []);
    let problems = check::run(&clean(), &english(), &format!("{longest}a"), VERSION);
    let message = only(problems, Severity::Error, None);
    assert!(
        message.contains(&(MAX_FILE_NAME + 1).to_string())
            && message.contains(&MAX_FILE_NAME.to_string()),
        "{message}"
    );
}

#[test]
fn the_folder_name_must_be_plain() {
    for folder in ["", "sv SE", "sv-SE_Bj\u{f6}rn", "sv;SE"] {
        let problems = check::run(&clean(), &english(), folder, VERSION);
        only(problems, Severity::Error, None);
    }
}

#[test]
fn the_flag_must_be_a_whole_png_of_64_by_64() {
    let ihdr = || header(FLAG_SIDE, FLAG_SIDE);
    let iend = || chunk(b"IEND", b"");
    let sized = |width, height| png_of(&[header(width, height), iend()]);
    let mut followed_by_garbage = sized(30_000, 30_000);
    followed_by_garbage.extend(b"garbage");
    let mut bad_checksum = png();
    let last = bad_checksum.len() - 1;
    bad_checksum[last] ^= 1;
    let mut trailing = png();
    trailing.push(0);
    let mut too_long_chunk = png();
    too_long_chunk[PNG_SIGNATURE.len()] = u8::MAX;
    for flag in [
        Vec::new(),
        b"GIF89a".to_vec(),
        PNG_SIGNATURE.to_vec(),
        sized(0, FLAG_SIDE),
        sized(FLAG_SIDE, FLAG_SIDE - 1),
        sized(FLAG_SIDE + 1, FLAG_SIDE),
        followed_by_garbage,
        png()[..png().len() - 1].to_vec(),
        png_of(&[ihdr()]),
        png_of(&[chunk(b"IDAT", b""), ihdr(), iend()]),
        png_of(&[ihdr(), ihdr(), iend()]),
        png_of(&[ihdr(), chunk(b"IEND", b"x")]),
        png_of(&[chunk(b"IHDR", b"short"), iend()]),
        bad_checksum,
        trailing,
        too_long_chunk,
    ] {
        let mut source = clean();
        source.flag = flag.clone();
        let message = only(run(&source), Severity::Error, None);
        assert!(
            message.contains("flag.png") && message.contains("64 by 64"),
            "{flag:?}: {message}"
        );
    }
    let mut source = clean();
    source.flag = png_of(&[ihdr(), iend()]);
    assert_eq!(run(&source), []);
}

#[test]
fn a_missing_text_is_an_error() {
    let mut source = clean();
    source.strings.shift_remove(OPEN);
    only(run(&source), Severity::Error, Some(OPEN));
}

#[test]
fn a_text_english_does_not_have_is_a_warning() {
    let mut source = clean();
    source
        .strings
        .insert("Old.Text".to_string(), "x".to_string());
    only(run(&source), Severity::Warning, Some("Old.Text"));
}

#[test]
fn an_empty_translation_is_a_warning() {
    let mut source = clean();
    source.strings[COUNT] = String::new();
    only(run(&source), Severity::Warning, Some(COUNT));
}

/// What the check says about `translation` of a text whose English wording is `original`.
fn problems_for(original: &str, translation: &str) -> Vec<Problem> {
    let mut source = clean();
    source.strings[OPEN] = translation.to_string();
    let mut english = english();
    english[OPEN] = original.to_string();
    check::run(&source, &english, FOLDER, VERSION)
}

/// That there is exactly one problem, of this severity, which says all of `parts`.
fn assert_one(original: &str, translation: &str, severity: Severity, parts: &[&str]) {
    let message = only(problems_for(original, translation), severity, Some(OPEN));
    for part in parts {
        assert!(message.contains(part), "{translation}: {message}");
    }
}

#[test]
fn a_placeholder_without_a_number_is_an_error_that_shows_what_to_write() {
    for (original, translation, parts) in [
        ("%1$s", "%s", &["write %1$s instead of %s"][..]),
        (
            "%1$s of %2$d",
            "%d / %s",
            &["write %2$d instead of %d", "write %1$s instead of %s"],
        ),
        (
            "%1$4.2f MB",
            "%4.2f MB",
            &["write %1$4.2f instead of %4.2f"],
        ),
        ("Deleting %1$s", "%1s", &["write %1$s instead of %1s"]),
    ] {
        assert_one(original, translation, Severity::Error, parts);
    }
}

#[test]
fn a_value_of_another_kind_is_an_error() {
    for (original, translation, parts) in [
        ("%1$s", "%1$d", &["%1$d", "write %1$s"][..]),
        ("%1$d files", "%1$.2f filer", &["%1$.2f", "write %1$d"]),
        ("%1$d bytes", "%1$I64d", &["%1$I64d", "write %1$d"]),
        ("%1$s", "%1$S", &["%1$S", "write %1$s"]),
        // The space is a flag of the placeholder, so the letter after it ends it.
        (
            "Converting %1$s...",
            "%1$ d\u{f6}n\u{fc}\u{15f}...",
            &["\"%1$ d\"", "space", "write %1$s"],
        ),
        (" - %s", " - %d", &["%d", "write %s"]),
    ] {
        let errors: Vec<Problem> = problems_for(original, translation)
            .into_iter()
            .filter(|problem| problem.severity == Severity::Error)
            .collect();
        let message = only(errors, Severity::Error, Some(OPEN));
        for part in parts {
            assert!(message.contains(part), "{translation}: {message}");
        }
    }
}

#[test]
fn a_number_that_english_does_not_have_is_an_error() {
    for (original, translation, part) in [
        ("%1$d files", "%1$d %2$d filer", "%2$d"),
        ("%1$d files", "%1$d %0$d filer", "%0$d"),
        (" - %s", " - %s %s", "%s"),
    ] {
        assert_one(original, translation, Severity::Error, &["number", part]);
    }
}

#[test]
fn a_width_taken_from_a_value_is_an_error() {
    let errors: Vec<Problem> = problems_for("%1$d files", "%*d filer")
        .into_iter()
        .filter(|problem| problem.severity == Severity::Error)
        .collect();
    assert!(only(errors, Severity::Error, Some(OPEN)).contains("%*d"));
}

#[test]
fn a_value_that_is_left_out_is_a_warning_that_names_it() {
    for (original, translation, parts) in [
        ("%1$s of %2$s", "%1$s of %1$s", &["leaves out %2$s"][..]),
        ("%1$s and %2$d", "och", &["leaves out %1$s %2$d"]),
        ("%I64d bytes", "byte", &["leaves out %I64d"]),
        (" - %s", " - ", &["leaves out %s"]),
        // A percent sign mistyped as a dollar sign.
        (
            "Moving %1$s...",
            "Przenoszenie $1$s...",
            &["leaves out %1$s", "\"$1$s\""],
        ),
    ] {
        assert_one(original, translation, Severity::Warning, parts);
    }
}

#[test]
fn a_numbered_placeholder_where_the_english_has_no_number_is_an_error() {
    for (original, translation, parts) in [
        (" - %s", " - %1$s", &["%1$s", "no number", "write %s"][..]),
        ("%s: %d", "%2$d: %1$s", &["%2$d %1$s", "write %s %d"]),
    ] {
        assert_one(original, translation, Severity::Error, parts);
    }
}

#[test]
fn placeholders_in_a_text_that_is_not_formatted_are_a_warning() {
    assert_one("files", "%d files", Severity::Warning, &["%d"]);
}

#[test]
fn numbered_placeholders_may_change_order_width_and_precision() {
    for (original, translation) in [
        ("%1$s of %2$d", "%2$d / %1$s"),
        ("%1$s of %2$d", "%2$04d / %1$-10s %2$d"),
        ("%1$4.2f MB", "%1$.1f MB"),
        ("%s: %-5ld%%", "%s - %-5ld %%"),
        ("50%", "50 % av 100%"),
        ("%I64d of %I32u, %wc%ws", "%I64d / %I32u, %wc%ws"),
        ("full", "100%-ig, 100%-os"),
        (" - %s", " - %s"),
    ] {
        assert_eq!(problems_for(original, translation), [], "{translation}");
    }
}

/// Aurora's own English has one text whose value has no number, and so have the released
/// packs. Any other one is a mistake in the English file.
#[test]
fn one_english_text_may_have_a_value_without_a_number() {
    const ALLOWED: &str = "DynamicStrings.IDS_GAMEBROWSER_TEMPLATE_SEARCHTERM";
    const VERSIONS: [&str; 7] = ["0.1", "0.2", "0.3", "0.4", "0.5", "0.6", "0.7"];
    const VERSIONS_WITH_IT: [&str; 3] = ["0.5", "0.6", "0.7"];
    for version in VERSIONS {
        let path = format!(
            "{}/../../translations/{version}/EN-US.xml",
            env!("CARGO_MANIFEST_DIR")
        );
        let file = std::fs::read(&path).expect("the English file is there");
        let english = xml::read(&path, &file).expect("the English file is valid");
        let without_number: Vec<&str> = english
            .iter()
            .filter(|(_, text)| {
                ["%s", "%d", "%u", "%.", "%4"]
                    .iter()
                    .any(|one| text.contains(one))
            })
            .map(|(name, _)| name.as_str())
            .collect();
        let mut expected = Vec::new();
        if VERSIONS_WITH_IT.contains(&version) {
            expected.push(ALLOWED);
        }
        assert_eq!(without_number, expected, "{version}");
    }
}

/// Texts of the repository as they were before their placeholders were repaired.
#[test]
fn the_placeholders_that_were_repaired_are_all_caught() {
    let data = include_str!("data/repaired_placeholders.json");
    let rows: Vec<std::collections::HashMap<String, String>> =
        serde_json::from_str(data).expect("the examples are JSON");
    assert_eq!(rows.len(), 29);
    for row in rows {
        let path = format!(
            "{}/../../translations/{}/EN-US.xml",
            env!("CARGO_MANIFEST_DIR"),
            row["version"]
        );
        let file = std::fs::read(&path).expect("the English file is there");
        let original = &xml::read(&path, &file).expect("the English file is valid")[&row["name"]];
        let label = format!("{}/{} {}", row["version"], row["folder"], row["name"]);
        assert_ne!(problems_for(original, &row["before"]), [], "{label}");
        assert_eq!(problems_for(original, &row["after"]), [], "{label}");
    }
}

#[test]
fn details_come_first_then_the_flag_then_texts_in_english_order() {
    let mut source = clean();
    source.details.translator.clear();
    source.flag.clear();
    source.strings = strings(&[("Old.Text", "x"), (COUNT, ""), (VERSION_TEXT, VERSION)]);
    let problems = run(&source);
    let texts: Vec<Option<&str>> = problems
        .iter()
        .map(|problem| problem.text.as_deref())
        .collect();
    assert_eq!(
        texts,
        [None, None, Some(OPEN), Some(COUNT), Some("Old.Text")]
    );
    assert!(problems[0].message.contains("translator"));
    assert!(problems[1].message.contains("flag.png"));
}

#[test]
fn a_locale_id_left_in_english_is_a_warning() {
    let mut english = english();
    english.insert(LOCALE_ID.to_string(), "EN-US".to_string());
    for left in ["EN-US", "en-us"] {
        let mut source = clean();
        source
            .strings
            .insert(LOCALE_ID.to_string(), left.to_string());
        let problems = check::run(&source, &english, FOLDER, VERSION);
        let message = only(problems, Severity::Warning, Some(LOCALE_ID));
        assert!(
            message.contains("sv-SE") && message.contains("strings.xml"),
            "{message}"
        );
    }
    let mut source = clean();
    source
        .strings
        .insert(LOCALE_ID.to_string(), "EN-US".to_string());
    source.details.code = "en-us".to_string();
    assert_eq!(check::run(&source, &english, FOLDER, VERSION), []);
}

#[test]
fn a_lost_character_is_a_warning() {
    for name in [OPEN, "Old.Text"] {
        let mut source = clean();
        source
            .strings
            .insert(name.to_string(), "a\u{fffd}b".to_string());
        let lost: Vec<Problem> = run(&source)
            .into_iter()
            .filter(|problem| problem.message.contains("U+FFFD"))
            .collect();
        only(lost, Severity::Warning, Some(name));
    }
}

#[test]
fn every_message_about_a_text_names_the_file() {
    let mut source = clean();
    source.strings = strings(&[("Old.Text", "\u{fffd}"), (COUNT, ""), (VERSION_TEXT, "0.6")]);
    for problem in run(&source) {
        assert!(
            problem.message.contains("strings.xml"),
            "{}",
            problem.message
        );
    }
    source.strings[COUNT] = "no placeholders".to_string();
    for problem in run(&source) {
        assert!(
            problem.message.contains("strings.xml"),
            "{}",
            problem.message
        );
    }
}

#[test]
fn an_extra_main_text_is_an_error_for_0_6() {
    let mut source = clean();
    source.details.version = "0.6".to_string();
    source.strings[VERSION_TEXT] = "0.6".to_string();
    source
        .strings
        .insert("DynamicStrings.EXTRA".to_string(), "x".to_string());
    let mut english = english();
    english[VERSION_TEXT] = "0.6".to_string();

    let problems = check::run(&source, &english, FOLDER, "0.6");

    let message = only(problems, Severity::Error, Some("DynamicStrings.EXTRA"));
    assert!(
        message.contains("position") && message.contains("shift"),
        "{message}"
    );
}

#[test]
fn an_extra_text_outside_the_main_table_of_0_6_is_a_warning() {
    let mut source = clean();
    source.details.version = "0.6".to_string();
    source.strings[VERSION_TEXT] = "0.6".to_string();
    source
        .strings
        .insert("Aurora_Main.Extra".to_string(), "x".to_string());
    let mut english = english();
    english[VERSION_TEXT] = "0.6".to_string();

    let problems = check::run(&source, &english, FOLDER, "0.6");

    only(problems, Severity::Warning, Some("Aurora_Main.Extra"));
}

#[test]
fn texts_that_differ_only_in_letter_case_are_an_error() {
    for (first, second) in [
        ("Aurora_Main.Title", "Aurora_Main.TITLE"),
        ("Aurora_Main.Title", "aurora_main.Other"),
        (OPEN, "dynamicstrings.Other"),
    ] {
        let mut source = clean();
        source.strings.insert(first.to_string(), "x".to_string());
        source.strings.insert(second.to_string(), "x".to_string());

        let errors: Vec<Problem> = run(&source)
            .into_iter()
            .filter(|problem| problem.severity == Severity::Error)
            .collect();

        let message = only(errors, Severity::Error, Some(second));
        assert!(
            message.contains(second) && message.contains("strings.xml"),
            "{message}"
        );
    }
}

#[test]
fn a_lost_character_in_the_details_is_an_error_that_names_the_field() {
    type Change = fn(&mut Details, String);
    let fields: [(&str, Change); 6] = [
        ("language", |details, value| details.language = value),
        ("displayName", |details, value| details.display_name = value),
        ("code", |details, value| details.code = value),
        ("translator", |details, value| details.translator = value),
        ("credit", |details, value| details.credit = Some(value)),
        ("source", |details, value| details.source = Some(value)),
    ];
    for (field, change) in fields {
        let mut source = clean();
        change(&mut source.details, "a\u{fffd}".to_string());
        let lost: Vec<Problem> = run(&source)
            .into_iter()
            .filter(|problem| problem.message.contains("U+FFFD"))
            .collect();
        let message = only(lost, Severity::Error, None);
        assert!(
            message.contains(&format!("\"{field}\" in details.json")),
            "{message}"
        );
    }
}

#[test]
fn a_text_stored_in_console_order_that_cannot_be_turned_back_is_a_warning() {
    let mut source = clean();
    // A joined shape where shaping would write another one.
    source.strings[OPEN] = "\u{fe92}".to_string();
    let message = only(run(&source), Severity::Warning, Some(OPEN));
    assert!(
        message.contains("console order") && message.contains("strings.xml"),
        "{message}"
    );
}

#[test]
fn a_text_that_can_be_turned_back_is_not_a_warning() {
    let mut source = clean();
    source.strings[OPEN] = aurora_lang::shape::shape("\u{633}\u{644}\u{627}\u{645}");
    assert_eq!(run(&source), []);
}

#[test]
fn placeholders_without_numbers_are_compared_as_the_console_draws_them() {
    let mut english = english();
    english[OPEN] = "%s of %d".to_string();
    for (translation, fine) in [
        ("\u{628} %d %s", true),
        ("\u{628} %s %d", false),
        ("%s \u{628} %d", false),
        ("%1$s \u{628} %2$d", false),
    ] {
        let mut source = clean();
        source.strings[OPEN] = translation.to_string();
        let problems = check::run(&source, &english, FOLDER, VERSION);
        if fine {
            assert_eq!(problems, [], "{translation}");
            continue;
        }
        assert!(
            !problems.is_empty()
                && problems
                    .iter()
                    .all(|problem| problem.severity == Severity::Error),
            "{translation}: {problems:#?}"
        );
    }
}

#[test]
fn a_display_name_stored_in_console_order_is_a_warning() {
    let mut source = clean();
    source.details.display_name = "\u{fe92}".to_string();
    let message = only(run(&source), Severity::Warning, None);
    assert!(
        message.contains("displayName") && message.contains("console order"),
        "{message}"
    );
    source.details.display_name = aurora_lang::shape::shape("\u{628}");
    assert_eq!(run(&source), []);
}

/// The errors for `translation` of a text whose English wording is `original`.
fn errors_for(original: &str, translation: &str) -> Vec<Problem> {
    let mut source = clean();
    source.strings[OPEN] = translation.to_string();
    let mut english = english();
    english[OPEN] = original.to_string();
    check::run(&source, &english, FOLDER, VERSION)
        .into_iter()
        .filter(|problem| problem.severity == Severity::Error)
        .collect()
}

#[test]
fn a_percent_sign_that_is_not_a_placeholder_is_an_error_in_a_formatted_text() {
    for (original, translation, broken) in [
        ("Browsing %1$s", "Durchsuche %1$...", "\"%1$...\""),
        ("%1$d %%", "%1$d %", "\"%\""),
        ("%1$d %% done", "%1$d % klart %%", "\"%\""),
        ("%1$d files", "%1$d filer, 100%-ig", "\"%-ig\""),
    ] {
        let message = only(
            errors_for(original, translation),
            Severity::Error,
            Some(OPEN),
        );
        for part in [OPEN, broken, "%%", "%1$"] {
            assert!(message.contains(part), "{translation}: {message}");
        }
    }
}

#[test]
fn numbered_and_unnumbered_placeholders_cannot_be_mixed() {
    let message = only(
        errors_for("%1$s [%2$s]", "%1$s [%s]"),
        Severity::Error,
        Some(OPEN),
    );
    for part in [OPEN, "cannot be mixed", "write %2$s instead of %s"] {
        assert!(message.contains(part), "{message}");
    }
}

#[test]
fn a_percent_sign_is_fine_in_a_text_that_is_not_formatted() {
    for (original, translation) in [("100% done", "100 % klar"), ("done", "%1$s [%s] %")] {
        assert_eq!(errors_for(original, translation), [], "{translation}");
    }
}

#[test]
fn a_mistake_in_a_right_to_left_text_is_shown_as_it_was_typed() {
    let problems = problems_for("Moving %1$s...", "\u{628} $1$s");
    let message = only(problems, Severity::Warning, Some(OPEN));
    assert!(message.contains("\"$1$s\""), "{message}");

    let errors: Vec<Problem> = problems_for("Moving %1$s...", "\u{628} %1$\u{2026}")
        .into_iter()
        .filter(|problem| problem.severity == Severity::Error)
        .collect();
    let message = only(errors, Severity::Error, Some(OPEN));
    assert!(message.contains("\"%1$\""), "{message}");
}

const CHOICES: &str = "Aurora_Main.Menu.Sort.ItemsText";

/// What the check says about `translation` of a list whose English is `original`.
fn problems_for_list(original: &str, translation: &str) -> Vec<Problem> {
    let mut source = clean();
    source
        .strings
        .insert(CHOICES.to_string(), translation.to_string());
    let mut english = english();
    english.insert(CHOICES.to_string(), original.to_string());
    check::run(&source, &english, FOLDER, VERSION)
}

#[test]
fn a_list_with_another_number_of_lines_is_a_warning_that_names_both() {
    for (translation, lines) in [
        ("Ett, tv\u{e5}, tre", "1 line"),
        ("Ett\nTv\u{e5}", "2 lines"),
    ] {
        let problems = problems_for_list("One\nTwo\nThree", translation);
        let message = only(problems, Severity::Warning, Some(CHOICES));
        for part in [CHOICES, lines, "3 lines", "one line for each choice"] {
            assert!(message.contains(part), "{part}: {message}");
        }
    }
}

#[test]
fn line_ends_of_both_kinds_and_at_the_end_do_not_count() {
    for translation in ["Ett\r\nTv\u{e5}", "Ett\nTv\u{e5}\r\n\r\n"] {
        assert_eq!(problems_for_list("One\nTwo\n", translation), []);
    }
    // An empty English list has no choices to keep.
    assert_eq!(problems_for_list("", "Ett\nTv\u{e5}"), []);
}

#[test]
fn a_mark_that_says_nothing_is_a_warning() {
    let mut source = clean();
    source.strings[OPEN] = "Open".to_string();
    source.details.same_as_english = vec![OPEN.to_string()];
    assert_eq!(run(&source), []);
    for (name, part) in [
        (COUNT, "is not the English"),
        ("DynamicStrings.NO", "not an English text"),
    ] {
        source.details.same_as_english = vec![name.to_string()];
        let message = only(run(&source), Severity::Warning, Some(name));
        assert!(
            message.contains(part) && message.contains(name),
            "{message}"
        );
        assert!(message.contains("details.json"), "{message}");
    }
}

/// The translation of the text with values that every version allows.
const IN_ORDER: &str = "%1$s har %2$d filer, 100%% klart";

/// Checks a text whose English has two values, in a translation for `version`.
fn check_values(version: &str, translation: &str) -> Vec<Problem> {
    let mut source = clean();
    source.details.version = version.to_string();
    source
        .strings
        .insert(VERSION_TEXT.to_string(), version.to_string());
    source
        .strings
        .insert(COUNT.to_string(), translation.to_string());
    let mut english = english();
    english.insert(VERSION_TEXT.to_string(), version.to_string());
    check::run(&source, &english, FOLDER, version)
}

#[test]
fn before_0_5_the_values_must_stay_in_the_english_order() {
    assert_eq!(check_values("0.4", "%1$s har %2$d, 100%%"), []);
    for translation in ["%2$d i %1$s, 100%%", "%2$d, 100%%", "%1$s %1$s %2$d 100%%"] {
        let problems = check_values("0.4", translation);
        assert!(
            problems
                .iter()
                .any(|problem| problem.severity == Severity::Error
                    && problem.message.contains("cannot change that order")
                    && problem.message.contains("%1$s %2$d")),
            "{translation}: {problems:?}"
        );
        // The same is fine from 0.5 on, apart from what is left out.
        let later = check_values("0.5", translation);
        assert!(
            later
                .iter()
                .all(|problem| problem.severity == Severity::Warning),
            "{translation}: {later:?}"
        );
    }
    let problems = check_values("0.4", "%1$s, 100%%");
    assert_eq!(problems.len(), 1, "{problems:?}");
    assert_eq!(problems[0].severity, Severity::Warning);
}

#[test]
fn version_0_1_writes_its_version_text_as_0_01() {
    let mut source = clean();
    source
        .strings
        .insert(COUNT.to_string(), IN_ORDER.to_string());
    source.details.version = "0.1".to_string();
    source
        .strings
        .insert(VERSION_TEXT.to_string(), "0.01".to_string());
    let mut english = english();
    english.insert(VERSION_TEXT.to_string(), "0.01".to_string());
    assert_eq!(check::run(&source, &english, FOLDER, "0.1"), []);

    source
        .strings
        .insert(VERSION_TEXT.to_string(), "0.1".to_string());
    let problems = check::run(&source, &english, FOLDER, "0.1");
    assert!(problems[0].message.contains("\"0.01\""), "{problems:?}");
}

#[test]
fn before_0_3_only_the_console_languages_can_be_loaded() {
    let mut source = clean();
    source
        .strings
        .insert(COUNT.to_string(), IN_ORDER.to_string());
    source.details.version = "0.2".to_string();
    source.details.code = "cs-CZ".to_string();
    source
        .strings
        .insert(VERSION_TEXT.to_string(), "0.2".to_string());
    let mut english = english();
    english.insert(VERSION_TEXT.to_string(), "0.2".to_string());
    let problems = check::run(&source, &english, FOLDER, "0.2");
    assert_eq!(problems.len(), 1, "{problems:?}");
    assert_eq!(problems[0].severity, Severity::Error);
    assert!(problems[0].message.contains("cs-CZ"), "{problems:?}");
}

#[test]
fn a_table_on_its_own_needs_no_details_but_the_language_code() {
    let mut source = clean();
    source
        .strings
        .insert(COUNT.to_string(), IN_ORDER.to_string());
    source.details.version = "0.2".to_string();
    source.details.language.clear();
    source.details.display_name.clear();
    source.details.translator.clear();
    source.details.credit = None;
    source.flag.clear();
    source
        .strings
        .insert(VERSION_TEXT.to_string(), "0.2".to_string());
    let mut english = english();
    english.insert(VERSION_TEXT.to_string(), "0.2".to_string());
    let no_folder = "";
    assert_eq!(check::run_for_pack(&source, &english, no_folder, "0.2"), []);
    // The download list still needs them.
    let shared = check::run(&source, &english, no_folder, "0.2");
    assert_eq!(shared.len(), 4, "{shared:?}");

    source.details.code.clear();
    let problems = check::run_for_pack(&source, &english, no_folder, "0.2");
    assert_eq!(problems.len(), 1, "{problems:?}");
    assert_eq!(problems[0].severity, Severity::Error);
    assert!(
        problems[0].message.contains("no language code"),
        "{problems:?}"
    );
}
