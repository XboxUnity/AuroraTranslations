//! A translation is brought to a newer version without losing or guessing anything.

use std::collections::BTreeSet;
use std::fs;
use std::path::{Path, PathBuf};

use aurora_lang::upgrade::{self, LeftOut, SuggestionKind, Upgraded};
use aurora_lang::{
    Details, Error, Severity, Source, Strings, VERSION_TEXT, check, completion, pack, xml,
};

const SAME: &str = "DynamicStrings.IDS_SAME";
const RENAMED: &str = "DynamicStrings.IDS_RENAMED";
const SPLIT: &str = "DynamicStrings.IDS_SPLIT";
const CHANGED: &str = "DynamicStrings.IDS_CHANGED";
const NEW: &str = "DynamicStrings.IDS_NEW";
const GONE: &str = "DynamicStrings.IDS_GONE";
const NUMBERED: &str = "DynamicStrings.IDS_NUMBERED";
const VALUES: &str = "DynamicStrings.IDS_VALUES";
const MARKED: &str = "DynamicStrings.IDS_MARKED";
const UNDONE: &str = "DynamicStrings.IDS_UNDONE";
const SIZE: &str = "Aurora_Skin.Label.PointSize";

fn strings(pairs: &[(&str, &str)]) -> Strings {
    pairs
        .iter()
        .map(|(name, value)| (name.to_string(), value.to_string()))
        .collect()
}

fn old_english() -> Strings {
    strings(&[
        (VERSION_TEXT, "0.4"),
        (SAME, "Open"),
        ("DynamicStrings.IDS_OLD_NAME", "Close"),
        ("DynamicStrings.IDS_FIRST", "Play"),
        ("DynamicStrings.IDS_SECOND", "Play"),
        (CHANGED, "Delete"),
        (GONE, "Gone"),
        (NUMBERED, "%d of %s"),
        (VALUES, "%d files"),
        (MARKED, "Aurora"),
        (UNDONE, "Help"),
        (SIZE, "14"),
    ])
}

fn new_english() -> Strings {
    strings(&[
        (VERSION_TEXT, "0.7"),
        (SAME, "Open"),
        (RENAMED, "Close"),
        (SPLIT, "Play"),
        (CHANGED, "Delete all"),
        (NEW, "Search"),
        (NUMBERED, "%1$d of %2$s"),
        (VALUES, "%1$s files"),
        (MARKED, "Aurora"),
        (UNDONE, "Help"),
        (SIZE, "14"),
    ])
}

fn source(version: &str, strings: Strings, marks: &[&str]) -> Source {
    Source {
        details: Details {
            language: "Swedish".to_string(),
            display_name: "svenska (Sverige)".to_string(),
            code: "sv-SE".to_string(),
            translator: "Sopor".to_string(),
            credit: None,
            version: version.to_string(),
            source: None,
            same_as_english: marks.iter().map(|name| name.to_string()).collect(),
        },
        strings,
        flag: b"flag".to_vec(),
    }
}

fn old() -> Source {
    source(
        "0.4",
        strings(&[
            (VERSION_TEXT, "0.4"),
            (SAME, "Oppna"),
            ("DynamicStrings.IDS_OLD_NAME", "Stang"),
            ("DynamicStrings.IDS_FIRST", "Spela"),
            ("DynamicStrings.IDS_SECOND", "Starta"),
            (CHANGED, "Radera"),
            (GONE, "Borta"),
            (NUMBERED, "%d av %s"),
            (VALUES, "%d filer"),
            (MARKED, "Aurora"),
            (UNDONE, "Help"),
            (SIZE, "12"),
        ]),
        &[MARKED],
    )
}

fn upgraded(existing: Option<&Source>) -> Upgraded {
    upgrade::run(&old(), &old_english(), &new_english(), "0.7", existing).unwrap()
}

fn suggestion(result: &Upgraded, name: &str) -> (SuggestionKind, Vec<String>) {
    let found = result
        .suggestions
        .iter()
        .find(|suggestion| suggestion.name == name)
        .unwrap_or_else(|| panic!("no suggestion for {name}"));
    (found.kind, found.texts.clone())
}

#[test]
fn every_kind_of_text_is_handled() {
    let result = upgraded(None);
    let texts = &result.source.strings;

    assert_eq!(texts[VERSION_TEXT], "0.7");
    assert_eq!(texts[SAME], "Oppna");
    assert_eq!(texts[RENAMED], "Stang");
    assert_eq!(texts[SPLIT], "Play");
    assert_eq!(
        suggestion(&result, SPLIT),
        (
            SuggestionKind::SeveralWays,
            vec!["Spela".to_string(), "Starta".to_string()]
        )
    );
    assert_eq!(texts[CHANGED], "Delete all");
    assert_eq!(
        suggestion(&result, CHANGED),
        (SuggestionKind::Changed, vec!["Radera".to_string()])
    );
    assert_eq!(texts[NEW], "Search");
    assert!(!texts.contains_key(GONE));
    assert_eq!(texts[NUMBERED], "%1$d av %2$s");
    // A number became a text, so the old translation would be wrong.
    assert_eq!(texts[VALUES], "%1$s files");
    assert_eq!(suggestion(&result, VALUES).0, SuggestionKind::Changed);
    assert_eq!(texts[MARKED], "Aurora");
    assert_eq!(texts[UNDONE], "Help");
    assert_eq!(texts[SIZE], "12");
    assert_eq!(result.source.details.same_as_english, [MARKED]);
    assert_eq!(result.source.details.version, "0.7");
    assert_eq!(result.source.details.translator, "Sopor");
    assert_eq!(result.source.flag, b"flag");

    // The page tells drafts by where a text came from.
    assert_eq!(result.taken_from[SAME], [SAME]);
    assert_eq!(result.taken_from[RENAMED], ["DynamicStrings.IDS_OLD_NAME"]);
    assert!(!result.taken_from.contains_key(CHANGED));

    let summary = result.summary;
    // IDS_SAME, IDS_RENAMED, IDS_NUMBERED and IDS_MARKED.
    assert_eq!(summary.carried, 4);
    assert_eq!(summary.changed, 2);
    assert_eq!(summary.new, 1);
    assert_eq!(summary.several_ways, 1);
    // Not the texts that only have another name now.
    assert_eq!(summary.dropped, 1);
    assert_eq!(
        result.left_out,
        [LeftOut {
            name: GONE.to_string(),
            english: old_english()[GONE].clone(),
            text: Some(old().strings[GONE].clone()),
        }]
    );
    assert_eq!(
        (summary.translated, summary.texts, summary.percent),
        (4, 9, 44)
    );
}

#[test]
fn filling_in_never_replaces_a_finished_text() {
    let mut strings = new_english();
    strings.insert(SAME.to_string(), "Oppna nu".to_string());
    let existing = source("0.7", strings, &[UNDONE]);

    let result = upgraded(Some(&existing));

    assert_eq!(result.source.strings[SAME], "Oppna nu");
    assert_eq!(result.source.strings[RENAMED], "Stang");
    assert_eq!(result.source.details.same_as_english, [MARKED, UNDONE]);
    assert_eq!(result.summary.carried, 3);
}

#[test]
fn versions_are_compared_as_numbers() {
    let mut english = new_english();
    english.insert(VERSION_TEXT.to_string(), "0.10".to_string());

    let result = upgrade::run(&old(), &old_english(), &english, "0.10", None).unwrap();

    assert_eq!(result.source.details.version, "0.10");
}

#[test]
fn only_a_newer_version_is_an_upgrade() {
    for version in ["0.4", "0.3", "new"] {
        let result = upgrade::run(&old(), &old_english(), &new_english(), version, None);

        assert!(matches!(result, Err(Error::NotNewer { .. })), "{version}");
    }
}

#[test]
fn a_text_that_would_be_an_error_is_left_to_do() {
    let mut old = old();
    old.strings
        .insert(NUMBERED.to_string(), "%1$ d av %s".to_string());

    let result = upgrade::run(&old, &old_english(), &new_english(), "0.7", None).unwrap();

    assert_eq!(result.source.strings[NUMBERED], "%1$d of %2$s");
    assert_eq!(suggestion(&result, NUMBERED).0, SuggestionKind::NotUsable);
    assert_eq!(result.summary.unusable, 1);
}

fn translations() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../../translations")
}

fn read_strings(path: &Path) -> Strings {
    let data = fs::read(path).unwrap_or_else(|error| panic!("{}: {error}", path.display()));
    xml::read("strings.xml", &data).unwrap_or_else(|error| panic!("{error}"))
}

fn repository(folder: &Path) -> Source {
    let details = fs::read(folder.join("details.json")).unwrap();
    Source {
        details: serde_json::from_slice(&details).unwrap(),
        strings: read_strings(&folder.join("strings.xml")),
        flag: fs::read(folder.join("flag.png")).unwrap_or_default(),
    }
}

fn english(version: &str) -> Strings {
    read_strings(&translations().join(version).join("EN-US.xml"))
}

/// The names of the texts that the check has an error about.
fn errors(source: &Source, english: &Strings) -> BTreeSet<String> {
    check::run_for_pack(source, english, "", &source.details.version)
        .into_iter()
        .filter(|problem| problem.severity == Severity::Error)
        .filter_map(|problem| problem.text)
        .collect()
}

/// Whether a text has a `%s` or `%d` without a number.
fn has_plain_placeholder(text: &str) -> bool {
    let text = text.replace("%%", "");
    text.contains("%s") || text.contains("%d")
}

fn proves_sound(label: &str, source: &Source) {
    let old_english = english(&source.details.version);
    let new_english = english("0.7");

    let result = upgrade::run(source, &old_english, &new_english, "0.7", None).unwrap();

    for (name, value) in &result.source.strings {
        assert!(
            has_plain_placeholder(&new_english[name]) || !has_plain_placeholder(value),
            "{label}: {name} has a placeholder without a number: {value}"
        );
    }
    assert!(errors(&result.source, &new_english).is_empty(), "{label}");
    for suggestion in &result.suggestions {
        if let Some(before) = &suggestion.old_english {
            let without_numbers = |text: &str| {
                text.replace("\r\n", "\n")
                    .replace("1$", "")
                    .replace("2$", "")
                    .replace("3$", "")
            };
            assert_ne!(
                without_numbers(before),
                without_numbers(&new_english[&suggestion.name]),
                "{label}: {} is flagged only because of numbers",
                suggestion.name
            );
        }
    }
}

#[test]
fn every_older_translation_upgrades_to_0_7() {
    let mut count = 0;
    for version in ["0.1", "0.2", "0.3", "0.4", "0.5", "0.6"] {
        for entry in fs::read_dir(translations().join(version)).unwrap() {
            let folder = entry.unwrap().path();
            if folder.is_dir() {
                proves_sound(&folder.display().to_string(), &repository(&folder));
                count += 1;
            }
        }
    }
    println!("{count} translations upgraded");
}

#[test]
fn built_files_of_old_versions_upgrade_too() {
    for (version, folder) in [("0.2", "sv-SE_Swizzy"), ("0.4", "sv-SE_Swizzy")] {
        let source = repository(&translations().join(version).join(folder));
        let english = english(version);
        let built = pack::build(&source).unwrap();
        let data = if version == "0.2" {
            pack::plain_table(&built).unwrap()
        } else {
            built
        };
        let opened = aurora_lang::import::open(
            "AuroraLang[SV-SE].xus",
            &data,
            0,
            Some(version),
            Some(&english),
        )
        .unwrap();

        proves_sound(version, &opened.source);
    }
}

#[test]
fn sopor_0_6_upgrades_and_builds() {
    let source = repository(&translations().join("0.6/sv-SE_Sopor"));
    let new_english = english("0.7");
    let real = repository(&translations().join("0.7/sv-SE_Sopor"));

    let result = upgrade::run(&source, &english("0.6"), &new_english, "0.7", None).unwrap();

    assert!(errors(&result.source, &new_english).is_empty());
    pack::build(&result.source).unwrap();

    let mut equal = 0;
    let mut different = Vec::new();
    for (name, text) in &result.source.strings {
        if !completion::is_counted(name, &new_english[name])
            || completion::is_same(text, &new_english[name])
        {
            continue;
        }
        match real.strings.get(name) {
            Some(other) if completion::is_same(text, other) => equal += 1,
            other => different.push(format!(
                "{name}\n  upgraded: {text:?}\n  Sopor:    {other:?}"
            )),
        }
    }
    println!("{:?}", result.summary);
    println!(
        "{equal} carried texts are equal, {} differ",
        different.len()
    );
    for line in different.iter().take(20) {
        println!("{line}");
    }
}
