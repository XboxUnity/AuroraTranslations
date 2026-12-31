//! Placeholders are written as the English of the version has them, when a pack is built and
//! when one is opened.

use aurora_lang::{
    Details, Error, Severity, Source, Strings, VERSION_TEXT, check, pack, package, table,
};

const PACK: &str = "test.xzp";
const COPY: &str = "DynamicStrings.APPLE";
const PLAIN: &str = "DynamicStrings.PEAR";

fn strings(pairs: &[(&str, &str)]) -> Strings {
    pairs
        .iter()
        .map(|(name, value)| (name.to_string(), value.to_string()))
        .collect()
}

fn english(version: &str, copy: &str, plain: &str) -> Strings {
    strings(&[(VERSION_TEXT, version), (COPY, copy), (PLAIN, plain)])
}

fn source(version: &str, copy: &str, plain: &str) -> Source {
    Source {
        details: Details {
            language: "Swedish".to_string(),
            display_name: "svenska (Sverige)".to_string(),
            code: "sv-SE".to_string(),
            translator: "Sopor".to_string(),
            credit: None,
            version: version.to_string(),
            source: None,
            same_as_english: Vec::new(),
        },
        strings: english(version, copy, plain),
        flag: Vec::new(),
    }
}

fn main_values(data: &[u8]) -> Vec<String> {
    let files = package::read(PACK, data).unwrap();
    table::read("main", &files["Aurora_Strings.xus"])
        .unwrap()
        .rows
        .into_iter()
        .map(|row| row.value)
        .collect()
}

#[test]
fn a_pack_before_0_5_is_not_built_with_placeholders_in_another_order() {
    let source = source("0.4", "%2$s av %1$s", "Päron");

    let error = pack::build(&source).unwrap_err();

    assert!(matches!(error, Error::PlaceholderOrder { .. }), "{error}");
    let message = error.to_string();
    assert!(message.contains(COPY), "{message}");
    assert!(message.contains("0.4"), "{message}");
}

#[test]
fn a_built_pack_always_states_its_version() {
    let mut source = source("0.4", "%1$s", "Päron");
    source
        .strings
        .insert(VERSION_TEXT.to_string(), "0.3".to_string());
    assert!(main_values(&pack::build(&source).unwrap()).contains(&"0.4".to_string()));

    source.strings.shift_remove(VERSION_TEXT);
    assert!(main_values(&pack::build(&source).unwrap()).contains(&"0.4".to_string()));
}

#[test]
fn a_pack_without_a_flag_holds_no_empty_picture() {
    let data = pack::build(&source("0.7", "%1$s", "Päron")).unwrap();

    let files = package::read(PACK, &data).unwrap();

    assert!(!files.contains_key("icon.png"));
}

#[test]
fn plain_placeholders_are_numbered_when_a_pack_of_any_version_is_opened() {
    let english = english("0.7", "%1$s of %2$d", "Pear");
    // Built from a source that already has them plain, as some released packs do.
    let data = pack::build(&source("0.7", "%s av %d", "Päron")).unwrap();

    let opened = pack::extract(PACK, &data, Some(&english)).unwrap();

    assert_eq!(opened.strings[COPY], "%1$s av %2$d");
}

#[test]
fn placeholders_that_do_not_match_the_english_are_left_for_the_check() {
    let english = english("0.7", "%1$s of %2$d", "Pear");
    let data = pack::build(&source("0.7", "%d av %s", "Päron")).unwrap();

    let opened = pack::extract(PACK, &data, Some(&english)).unwrap();

    assert_eq!(opened.strings[COPY], "%d av %s");
}

#[test]
fn numbers_are_taken_away_where_the_english_has_none() {
    let english = english("0.7", " - %s", "Pear");
    let data = pack::build(&source("0.7", " - %1$s", "Päron")).unwrap();

    let opened = pack::extract(PACK, &data, Some(&english)).unwrap();

    assert_eq!(opened.strings[COPY], " - %s");
}

#[test]
fn right_to_left_plain_placeholders_are_numbered_in_the_stored_order() {
    let english = english("0.7", "%1$s %2$s", "Pear");
    let typed = "\u{627}\u{644}\u{641} %s \u{628}\u{627} %s \u{62a}";
    let data = pack::build(&source("0.7", typed, "Päron")).unwrap();

    let opened = pack::extract(PACK, &data, Some(&english)).unwrap();

    assert_eq!(
        opened.strings[COPY],
        "\u{627}\u{644}\u{641} %2$s \u{628}\u{627} %1$s \u{62a}"
    );
}

fn errors(problems: &[aurora_lang::Problem]) -> Vec<&str> {
    problems
        .iter()
        .filter(|problem| problem.severity == Severity::Error)
        .map(|problem| problem.message.as_str())
        .collect()
}

#[test]
fn what_only_the_download_list_needs_does_not_stop_building_a_pack() {
    let mut source = source("0.7", "%1$s", "Päron");
    source.details.translator = "Kołodziej".to_string();
    source.details.language = String::new();
    source
        .strings
        .insert(VERSION_TEXT.to_string(), "0.6".to_string());
    let english = english("0.7", "%1$s", "Pear");

    let for_sharing = check::run(&source, &english, "my folder", "0.7");
    let for_building = check::run_for_pack(&source, &english, "my folder", "0.7");

    assert!(errors(&for_sharing).len() >= 4, "{for_sharing:?}");
    assert!(errors(&for_building).is_empty(), "{for_building:?}");
    assert_eq!(for_sharing.len(), for_building.len());
}

#[test]
fn what_aurora_skips_a_pack_for_stops_building_it() {
    let mut source = source("0.7", "%1$s", "Päron");
    source.details.translator = String::new();
    let english = english("0.7", "%1$s", "Pear");

    let problems = check::run_for_pack(&source, &english, "sv-SE_Sopor", "0.7");

    assert_eq!(errors(&problems).len(), 1, "{problems:?}");
}

#[test]
fn aurora_0_2_needs_no_flag() {
    let source = source("0.2", "%1$s", "Päron");
    let english = english("0.2", "%1$s", "Pear");

    let problems = check::run(&source, &english, "sv-SE_Sopor", "0.2");

    assert!(
        problems
            .iter()
            .all(|problem| !problem.message.contains("flag")),
        "{problems:?}"
    );
}

#[test]
fn a_typed_text_in_the_other_form_can_be_corrected() {
    let typed = pack::typed_form(COPY, "%s filer", "%1$s files");
    assert_eq!(typed, "%1$s filer");
    // What does not match in kind stays, and nothing is guessed.
    assert_eq!(pack::typed_form(COPY, "%d filer", "%1$s files"), "%d filer");
}
