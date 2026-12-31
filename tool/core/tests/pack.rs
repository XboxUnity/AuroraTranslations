//! Builds packs and takes them apart again.

use std::fs;
use std::path::{Path, PathBuf};

use aurora_lang::{
    DETAILS_FILE, Details, Error, FLAG_FILE, Files, MAIN_SECTION, MAIN_TABLE, Row, Source, Strings,
    Table, VERSION_TEXT, pack, package, shape, table, xml,
};

const PACK: &str = "test.xzp";
const FLAG: &[u8] = b"flag bytes";
const ID: &str = "DynamicStrings.IDS_LOCALE_ID";
const APPLE: &str = "DynamicStrings.APPLE";
const ZEBRA: &str = "DynamicStrings.ZEBRA";
const BUTTON: &str = "Aurora_Main.Aurora.Button.Text";
const TITLE: &str = "Aurora_Main.Aurora.Title";
/// The one text of the real packs that is not rebuilt as it was: a pack made by another tool
/// stores it in display order with unjoined letters, so shaping reorders it.
const DISPLAY_ORDER_PACK: &str = "ar_mansoor.xzp";
const DISPLAY_ORDER_ROW: &str = "IDS_SAVEDGAMEUPDATER_MSGBOX_CONFIRM_TITLE";

fn strings(pairs: &[(&str, &str)]) -> Strings {
    pairs
        .iter()
        .map(|(name, value)| (name.to_string(), value.to_string()))
        .collect()
}

/// English in file order, which is not name order.
fn english(version: &str) -> Strings {
    strings(&[
        (ZEBRA, "Zebra"),
        (TITLE, "Title"),
        (ID, "EN-US"),
        (VERSION_TEXT, version),
        (BUTTON, "Button"),
        (APPLE, "Apple"),
    ])
}

fn source(version: &str) -> Source {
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
        strings: strings(&[
            (ZEBRA, "sebra"),
            (TITLE, "titel"),
            (ID, "sv-SE"),
            (VERSION_TEXT, version),
            (BUTTON, "knapp"),
            (APPLE, "\u{e4}pple\r\nrad"),
        ]),
        flag: FLAG.to_vec(),
    }
}

fn built(source: &Source) -> Files {
    let data = pack::build(source).unwrap();
    package::read(PACK, &data).unwrap()
}

fn read_table(files: &Files, name: &str) -> Table {
    table::read(name, &files[name]).unwrap()
}

fn names(table: &Table) -> Vec<&str> {
    table
        .rows
        .iter()
        .map(|row| row.name.as_deref().unwrap())
        .collect()
}

fn values(table: &Table) -> Vec<&str> {
    table.rows.iter().map(|row| row.value.as_str()).collect()
}

fn write_pack(files: &Files) -> Vec<u8> {
    package::write(PACK, files).unwrap()
}

/// A pack with the given extra or replaced files.
fn pack_with(name: &str, content: Vec<u8>) -> Vec<u8> {
    let mut files = built(&source("0.7"));
    files.insert(name.to_string(), content);
    write_pack(&files)
}

fn one_row_table(name: &str) -> Vec<u8> {
    let row = Row {
        name: Some(name.to_string()),
        value: "x".to_string(),
    };
    table::write(
        "extra",
        &Table {
            has_names: true,
            rows: vec![row],
        },
    )
    .unwrap()
}

#[test]
fn texts_are_split_into_tables_and_sorted_by_name() {
    let files = built(&source("0.7"));

    let found: Vec<&str> = files.keys().map(String::as_str).collect();
    assert_eq!(
        found,
        ["Aurora_Main.xus", MAIN_TABLE, FLAG_FILE, DETAILS_FILE]
    );
    let main = read_table(&files, MAIN_TABLE);
    assert!(main.has_names);
    assert_eq!(
        names(&main),
        ["APPLE", "IDS_LOCALE_ID", "IDS_LOCALE_VERSION", "ZEBRA"]
    );
    let other = read_table(&files, "Aurora_Main.xus");
    assert_eq!(names(&other), ["Aurora.Button.Text", "Aurora.Title"]);
    assert_eq!(files[FLAG_FILE], FLAG);
}

#[test]
fn only_the_main_table_of_0_6_has_no_names() {
    let files = built(&source("0.6"));

    let main = read_table(&files, MAIN_TABLE);
    assert!(!main.has_names);
    assert_eq!(
        values(&main),
        ["\u{e4}pple\r\nrad", "sv-SE", "0.6", "sebra"]
    );
    assert!(read_table(&files, "Aurora_Main.xus").has_names);
}

#[test]
fn values_are_shaped() {
    let mut source = source("0.7");
    let arabic = "\u{628}\u{628}";
    source.strings.insert(APPLE.to_string(), arabic.to_string());

    let main = read_table(&built(&source), MAIN_TABLE);

    assert_eq!(main.rows[0].value, shape::shape(arabic));
    assert_ne!(main.rows[0].value, arabic);
}

#[test]
fn the_details_file_holds_what_aurora_shows() {
    let mut source = source("0.7");
    let files = built(&source);
    assert_eq!(
        String::from_utf8(files[DETAILS_FILE].clone()).unwrap(),
        r#"{"displayname":"svenska (Sverige)","languagecode":"sv-SE","translator":"Sopor","version":"0.7","index":219}"#
    );

    source.details.credit = Some("S\u{f6}por".to_string());
    let files = built(&source);
    let text = String::from_utf8(files[DETAILS_FILE].clone()).unwrap();
    assert!(text.contains("\"translator\":\"S\u{f6}por\""), "{text}");
}

/// The numbers are those of the flags in the released packs, and in the ones that were shared.
#[test]
fn the_details_file_has_the_number_of_the_language() {
    for (code, index) in [
        ("de-DE", 85),
        ("DE-de", 85),
        ("zh-CHS", 48),
        ("zh-TW", 222),
        ("ru", 186),
        ("AR", 173),
        ("es-MX", 143),
        ("he-IL", 108),
        // Not in the list.
        ("de-AT", -1),
    ] {
        let mut source = source("0.7");
        source.details.code = code.to_string();
        let text = String::from_utf8(built(&source)[DETAILS_FILE].clone()).unwrap();
        assert!(text.contains(&format!("\"index\":{index}}}")), "{text}");
    }
}

#[test]
fn a_credit_keeps_the_plain_translator_beside_it() {
    let mut source = source("0.7");
    source.details.translator = "Nils".to_string();
    source.details.credit = Some("Nils, Sopor".to_string());
    let data = pack::build(&source).unwrap();

    let files = package::read(PACK, &data).unwrap();
    assert_eq!(
        String::from_utf8(files[DETAILS_FILE].clone()).unwrap(),
        r#"{"displayname":"svenska (Sverige)","languagecode":"sv-SE","translator":"Nils, Sopor","version":"0.7","index":219,"plaintranslator":"Nils"}"#
    );
    let details = pack::details(PACK, &data).unwrap();
    assert_eq!(details.translator, "Nils");
    assert_eq!(details.credit.as_deref(), Some("Nils, Sopor"));
}

#[test]
fn texts_without_a_usable_table_name_are_refused() {
    for name in [
        "NoDot",
        ".Text",
        "a/b.Text",
        "a\\b.Text",
        "Aurora_Strings.Text",
        "dynamicstrings.Text",
    ] {
        let mut source = source("0.7");
        source.strings.insert(name.to_string(), "x".to_string());

        let error = pack::build(&source).unwrap_err().to_string();

        assert!(error.contains(name), "{name}: {error}");
    }
}

#[test]
fn a_pack_without_main_texts_is_not_built() {
    let mut source = source("0.7");
    source.strings = strings(&[(BUTTON, "knapp")]);

    assert!(matches!(
        pack::build(&source),
        Err(Error::MissingFile(MAIN_TABLE))
    ));
}

#[test]
fn details_accepts_a_byte_order_mark() {
    let json = "\u{feff}{\"displayname\":\"polski (Polska)\",\"languagecode\":\"PL-PL\",\"translator\":\"Zo\u{eb} \u{c9}mile\",\"version\":\"0.6\",\"index\":180}";

    let details = pack::details(PACK, &pack_with(DETAILS_FILE, json.into())).unwrap();

    assert_eq!(
        details,
        Details {
            language: "Polish".to_string(),
            display_name: "polski (Polska)".to_string(),
            code: "PL-PL".to_string(),
            translator: "Zoe Emile".to_string(),
            credit: Some("Zo\u{eb} \u{c9}mile".to_string()),
            version: "0.6".to_string(),
            source: None,
            same_as_english: Vec::new(),
        }
    );
}

fn details_for(code: &str, translator: &str) -> Details {
    let json = format!(
        r#"{{"displayname":"d","languagecode":"{code}","translator":"{translator}","version":"0.7"}}"#
    );
    pack::details(PACK, &pack_with(DETAILS_FILE, json.into_bytes())).unwrap()
}

#[test]
fn the_language_is_named_from_its_code() {
    for (code, language) in [
        ("AR", "Arabic"),
        ("es-MX", "Spanish (Mexico)"),
        ("es-ES", "Spanish (Spain)"),
        ("zh-Hant", "Chinese (Traditional)"),
        ("zh-CHS", "Chinese (Simplified)"),
        ("zh-CHT", "Chinese (Traditional)"),
        ("nl-NL", "Dutch"),
        ("el", "Greek"),
        ("he", "Hebrew"),
        ("xx-YY", "xx-YY"),
    ] {
        assert_eq!(details_for(code, "a").language, language, "{code}");
    }
}

#[test]
fn a_name_without_base_letters_is_kept() {
    let details = details_for("ko-KR", "-\u{c790}\u{b4dc}-");

    assert_eq!(details.translator, "-\u{c790}\u{b4dc}-");
    assert_eq!(details.credit, None);
}

#[test]
fn damaged_details_are_reported() {
    let number_as_name = r#"{"displayname":"d","languagecode":"sv","translator":"a","version":"0.7","plaintranslator":1}"#;
    for json in ["not json", r#"{"displayname":"d"}"#, number_as_name] {
        let error = pack::details(PACK, &pack_with(DETAILS_FILE, json.into())).unwrap_err();

        assert!(matches!(error, Error::BadDetails { .. }), "{json}: {error}");
    }
}

#[test]
fn build_extract_build_gives_the_same_bytes() {
    for version in ["0.6", "0.7"] {
        let mut original = source(version);
        original.details.translator = "Sopor".to_string();
        original.details.credit = Some("S\u{f6}por".to_string());
        let data = pack::build(&original).unwrap();

        let extracted = pack::extract(PACK, &data, Some(&english(version))).unwrap();

        assert_eq!(pack::build(&extracted).unwrap(), data, "{version}");
        assert_eq!(extracted.strings, original.strings, "{version}");
        assert_eq!(extracted.flag, FLAG);
    }
}

#[test]
fn a_0_6_pack_gives_each_name_its_own_text_back() {
    let original = source("0.6");
    let data = pack::build(&original).unwrap();

    let extracted = pack::extract(PACK, &data, Some(&english("0.6"))).unwrap();

    for (name, value) in &original.strings {
        assert_eq!(&extracted.strings[name], value, "{name}");
    }
}

#[test]
fn texts_come_out_in_english_order_with_extras_last() {
    let mut original = source("0.7");
    original
        .strings
        .insert("Aurora_Main.Aaa".to_string(), "extra".to_string());
    let data = pack::build(&original).unwrap();

    let extracted = pack::extract(PACK, &data, Some(&english("0.7"))).unwrap();

    let found: Vec<&String> = extracted.strings.keys().collect();
    let mut expected: Vec<String> = english("0.7").keys().cloned().collect();
    expected.push("Aurora_Main.Aaa".to_string());
    assert_eq!(found, expected.iter().collect::<Vec<_>>());
}

#[test]
fn a_named_pack_needs_no_english() {
    let data = pack::build(&source("0.7")).unwrap();

    let extracted = pack::extract(PACK, &data, None).unwrap();

    assert_eq!(extracted.strings.len(), source("0.7").strings.len());
}

fn nameless_reason(data: &[u8], english: Option<&Strings>) -> String {
    match pack::extract(PACK, data, english) {
        Err(Error::NamelessTexts { version, reason }) => {
            assert_eq!(version, "0.6");
            reason
        }
        other => panic!("{other:?}"),
    }
}

#[test]
fn texts_without_names_need_english_texts_that_fit() {
    let data = pack::build(&source("0.6")).unwrap();
    nameless_reason(&data, None);

    let mut longer = english("0.6");
    longer.insert("DynamicStrings.MORE".to_string(), "More".to_string());
    let reason = nameless_reason(&data, Some(&longer));
    assert!(reason.contains('4') && reason.contains('5'), "{reason}");
}

#[test]
fn only_the_main_table_may_lack_names() {
    let nameless = Table {
        has_names: false,
        rows: vec![Row {
            name: None,
            value: "x".to_string(),
        }],
    };
    let mut files = built(&source("0.6"));
    files.insert(
        "Other.xus".to_string(),
        table::write("Other.xus", &nameless).unwrap(),
    );

    let error = pack::extract(PACK, &write_pack(&files), Some(&english("0.6"))).unwrap_err();

    assert!(matches!(error, Error::NamelessTable { .. }), "{error}");
    let message = error.to_string();
    assert!(
        message.contains(PACK) && message.contains("Other.xus") && !message.contains("English"),
        "{message}"
    );
}

#[test]
fn files_that_are_not_carried_over_are_listed() {
    let pack = pack_with("notes.txt", b"x".to_vec());

    assert_eq!(pack::left_out(PACK, &pack).unwrap(), ["notes.txt"]);
    let plain = pack::build(&source("0.7")).unwrap();
    assert!(pack::left_out(PACK, &plain).unwrap().is_empty());
}

#[test]
fn unsafe_table_names_are_refused() {
    for name in [
        ".xus",
        "a/b.xus",
        "a\\b.xus",
        "...xus",
        "a.b.xus",
        "a\u{1}.xus",
        "DynamicStrings.xus",
    ] {
        let error = pack::extract(PACK, &pack_with(name, one_row_table("IDS_LOCALE_ID")), None)
            .unwrap_err();

        assert!(matches!(error, Error::BadPackage { .. }), "{name}: {error}");
    }
}

#[test]
fn a_text_that_a_table_holds_twice_is_refused() {
    let row = Row {
        name: Some("A".to_string()),
        value: "x".to_string(),
    };
    let twice = Table {
        has_names: true,
        rows: vec![row.clone(), row],
    };
    let data = pack_with("Other.xus", table::write("Other.xus", &twice).unwrap());

    let error = pack::extract(PACK, &data, None).unwrap_err();

    assert!(matches!(error, Error::DuplicateText { .. }), "{error}");
}

/// Aurora shows its own picture for such a pack.
#[test]
fn a_pack_without_a_flag_opens_with_an_empty_one() {
    for version in ["0.3", "0.6", "0.7"] {
        let source = source(version);
        let mut files = built(&source);
        files.remove(FLAG_FILE);

        let opened = pack::extract(PACK, &write_pack(&files), Some(&source.strings)).unwrap();

        assert_eq!(opened.flag, Vec::<u8>::new(), "{version}");
        assert_eq!(opened.details, source.details, "{version}");
    }
}

#[test]
fn a_pack_needs_its_details_and_main_table() {
    for missing in [DETAILS_FILE, MAIN_TABLE] {
        let mut files = built(&source("0.7"));
        files.remove(missing);

        let error = pack::extract(PACK, &write_pack(&files), None).unwrap_err();

        assert!(
            matches!(error, Error::MissingFile(name) if name == missing),
            "{missing}: {error}"
        );
    }
}

/// Adds every `.xzp` below `folder` to `packs`.
fn find_packs(folder: &Path, packs: &mut Vec<PathBuf>) {
    let entries =
        fs::read_dir(folder).unwrap_or_else(|error| panic!("{}: {error}", folder.display()));
    for entry in entries {
        let path = entry
            .unwrap_or_else(|error| panic!("{}: {error}", folder.display()))
            .path();
        if path.is_dir() {
            find_packs(&path, packs);
        } else if path
            .extension()
            .is_some_and(|extension| extension.eq_ignore_ascii_case("xzp"))
        {
            packs.push(path);
        }
    }
}

/// Every text of every table, by table and name. Texts without names go by position.
fn all_texts(files: &Files) -> Vec<(String, Table)> {
    files
        .iter()
        .filter(|(name, _)| name.ends_with(".xus"))
        .map(|(name, content)| {
            let mut read = table::read(name, content).unwrap_or_else(|error| panic!("{error}"));
            read.rows.sort_by(|left, right| left.name.cmp(&right.name));
            (name.clone(), read)
        })
        .collect()
}

#[test]
#[ignore = "needs real packs, set AURORA_PACKS"]
fn real_packs_keep_every_text_when_rebuilt() {
    let folder = std::env::var_os("AURORA_PACKS").expect("set AURORA_PACKS to a folder of packs");
    let translations = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../translations");
    let mut packs = Vec::new();
    find_packs(Path::new(&folder), &mut packs);
    packs.sort();
    assert!(!packs.is_empty(), "no .xzp found in AURORA_PACKS");

    let mut nameless = 0;
    for path in &packs {
        let file = path.display().to_string();
        let data = fs::read(path).unwrap_or_else(|error| panic!("{file}: {error}"));
        let details = pack::details(&file, &data).unwrap_or_else(|error| panic!("{error}"));
        let english_path = translations.join(&details.version).join("EN-US.xml");
        let english = fs::read(&english_path)
            .unwrap_or_else(|error| panic!("{}: {error}", english_path.display()));
        let english = xml::read("EN-US.xml", &english).unwrap_or_else(|error| panic!("{error}"));

        let source = pack::extract(&file, &data, Some(&english))
            .unwrap_or_else(|error| panic!("{file}: {error}"));
        let rebuilt = pack::build(&source).unwrap_or_else(|error| panic!("{file}: {error}"));
        let again = pack::extract(&file, &rebuilt, Some(&english))
            .unwrap_or_else(|error| panic!("{file}: {error}"));
        let has_exception = path
            .file_name()
            .is_some_and(|name| name == DISPLAY_ORDER_PACK);
        let mut expected = source.strings.clone();
        if has_exception {
            let text = &mut expected[&format!("{MAIN_SECTION}.{DISPLAY_ORDER_ROW}")];
            *text = shape::shape(text);
        }
        assert!(again.strings == expected, "{file}: texts differ");
        assert!(again.details == source.details, "{file}: details differ");
        assert!(again.flag == source.flag, "{file}: flag differs");

        let before = package::read(&file, &data).unwrap_or_else(|error| panic!("{error}"));
        let after = package::read(&file, &rebuilt).unwrap_or_else(|error| panic!("{error}"));
        let main_before = table::read(&file, &before[MAIN_TABLE]).unwrap();
        if !main_before.has_names {
            assert!(
                before[MAIN_TABLE] == after[MAIN_TABLE],
                "{file}: {MAIN_TABLE} differs"
            );
            nameless += 1;
        }
        // Rows compare by name, except where 0.6 drops the names of a pack that had them.
        for ((name, old), (new_name, new)) in all_texts(&before).iter().zip(all_texts(&after)) {
            assert_eq!(name, &new_name, "{file}");
            if old.has_names == new.has_names {
                let mut expected = old.clone();
                if has_exception && name == MAIN_TABLE {
                    for row in &mut expected.rows {
                        if row.name.as_deref() == Some(DISPLAY_ORDER_ROW) {
                            row.value = shape::shape(&row.value);
                        }
                    }
                }
                assert!(expected == new, "{file}: {name} differs");
            }
        }
        assert_eq!(all_texts(&before).len(), all_texts(&after).len(), "{file}");
    }
    println!(
        "{} packs rebuilt, {nameless} with an identical main table without names",
        packs.len()
    );
}

#[test]
fn lone_line_breaks_are_stored_as_crlf() {
    let mut source = source("0.7");
    source
        .strings
        .insert(APPLE.to_string(), "a\nb\rc\r\nd".to_string());
    let main = read_table(&built(&source), MAIN_TABLE);
    assert_eq!(values(&main)[0], "a\r\nb\r\nc\r\nd");
}

#[test]
fn errors_about_a_missing_part_name_the_pack() {
    assert_eq!(
        Error::MissingFile("language.dat").for_pack(PACK),
        "test.xzp: the pack has no language.dat"
    );
    let damaged = Error::BadPackage {
        file: PACK.to_string(),
        reason: "it ends early".to_string(),
    };
    assert_eq!(damaged.for_pack(PACK), damaged.to_string());
}

#[test]
fn drawn_arabic_is_extracted_as_typed_text_and_builds_the_same_pack() {
    let typed = "\u{633}\u{644}\u{627}\u{645} (%1$s)\r\n\u{645}\u{644}\u{641} USB";
    for version in ["0.6", "0.7"] {
        let mut source = source(version);
        source.strings[APPLE] = typed.to_string();
        source.details.display_name =
            "\u{627}\u{644}\u{639}\u{631}\u{628}\u{64a}\u{629}".to_string();
        let built = pack::build(&source).expect("the pack can be built");

        let extracted = pack::extract(PACK, &built, Some(&english(version)))
            .expect("the pack can be taken apart");

        assert_eq!(extracted.strings[APPLE], typed);
        // The pack holds the name drawn, and it comes back as it was typed.
        let files = package::read(PACK, &built).expect("the pack can be read");
        let details = String::from_utf8_lossy(&files[DETAILS_FILE]);
        assert!(details.contains(&shape::shape(&source.details.display_name)));
        assert_eq!(extracted.details.display_name, source.details.display_name);
        assert_eq!(pack::build(&extracted).expect("it builds again"), built);
    }
}

#[test]
fn only_versions_before_0_7_store_main_texts_without_names() {
    for version in ["0.1", "0.5", "0.6"] {
        assert!(aurora_lang::pack::has_nameless_main(version), "{version}");
    }
    for version in ["0.7", "0.10", "1.0", "", "0", "0.x"] {
        assert!(!aurora_lang::pack::has_nameless_main(version), "{version}");
    }
}

#[test]
fn packs_before_0_5_are_built_without_placeholder_numbers_and_get_them_back() {
    let formatted = "%1$s has %2$d files, 100%% done";
    let english = strings(&[(APPLE, formatted), (ID, "EN-US"), (VERSION_TEXT, "0.4")]);
    let mut source = source("0.4");
    source.strings = strings(&[
        (APPLE, "%1$s har %2$d filer, 100%% klart"),
        (ID, "sv-SE"),
        (VERSION_TEXT, "0.4"),
    ]);
    let data = pack::build(&source).unwrap();
    let files = package::read(PACK, &data).unwrap();
    let main = read_table(&files, MAIN_TABLE);
    assert_eq!(values(&main)[0], "%s har %d filer, 100%% klart");

    let extracted = pack::extract(PACK, &data, Some(&english)).unwrap();
    assert_eq!(extracted.strings, source.strings);
}

#[test]
fn packs_from_0_5_keep_placeholder_numbers() {
    let mut source = source("0.5");
    source.strings.insert(APPLE.to_string(), "%1$s".to_string());
    let files = built(&source);
    assert_eq!(values(&read_table(&files, MAIN_TABLE))[0], "%1$s");
}

/// What Aurora 0.1 and 0.2 read: the main texts alone, at this place in Aurora's folder.
const LOOSE_TABLE: &str = "Media/Locales/SV-SE/AuroraLang[SV-SE].xus";
/// The length of the record at the end of a zip file, and where it counts the files.
const ZIP_END: usize = 22;
const ZIP_COUNT: usize = 10;
const TRANSLATION_BY: &str = "DynamicStrings.IDS_LOCALE_TRANSLATIONBY";
const LOCALE_TEXT: &str = "DynamicStrings.IDS_LOCALE_TEXT";

fn loose_source(version: &str, version_text: &str) -> (Source, Strings) {
    let english = strings(&[
        (ID, "EN-US"),
        (LOCALE_TEXT, "English"),
        (VERSION_TEXT, version_text),
        (TRANSLATION_BY, " "),
        (APPLE, "%1$s apples"),
    ]);
    let mut source = source(version);
    source.details.display_name = "Svenska".to_string();
    source.details.translator = String::new();
    source.flag = Vec::new();
    source.strings = strings(&[
        (ID, "sv-SE"),
        (LOCALE_TEXT, "Svenska"),
        (VERSION_TEXT, version_text),
        (TRANSLATION_BY, "Av Sopor"),
        (APPLE, "%1$s \u{e4}pplen"),
    ]);
    (source, english)
}

#[test]
fn versions_before_0_3_are_built_as_a_zip_with_the_one_file_aurora_reads() {
    for (version, version_text) in [("0.1", "0.01"), ("0.2", "0.2")] {
        let (source, english) = loose_source(version, version_text);
        let data = pack::build(&source).unwrap();
        // One file in the zip, with its place in Aurora's folder as its name.
        assert_eq!(
            data[data.len() - ZIP_END..][ZIP_COUNT..ZIP_COUNT + 2],
            [1, 0]
        );
        assert!(
            data.windows(LOOSE_TABLE.len())
                .any(|part| part == LOOSE_TABLE.as_bytes())
        );
        assert_eq!(pack::file_extension(version), ".zip");

        let details = pack::details("test.zip", &data).unwrap();
        assert_eq!(details.version, version);
        assert_eq!(details.code, "sv-SE");

        let extracted = pack::extract("test.zip", &data, Some(&english)).unwrap();
        assert_eq!(extracted, source);
        assert!(pack::left_out("test.zip", &data).unwrap().is_empty());
    }
}

#[test]
fn a_loose_table_is_opened_on_its_own_too() {
    let (source, english) = loose_source("0.2", "0.2");
    // Without names, in the order of the English names, as released.
    let rows = [ID, LOCALE_TEXT, TRANSLATION_BY, VERSION_TEXT]
        .iter()
        .fold(vec![APPLE], |mut names, name| {
            names.push(name);
            names
        })
        .iter()
        .map(|&name| Row {
            name: None,
            value: source.strings[name].replace("%1$s", "%s"),
        })
        .collect();
    let has_names = false;
    let data = table::write("loose.xus", &Table { has_names, rows }).unwrap();
    let extracted = pack::extract("AuroraLang[SV-SE].xus", &data, Some(&english)).unwrap();
    assert_eq!(extracted, source);
}

#[test]
fn only_0_1_has_another_version_text() {
    let (mut source, english) = loose_source("0.2", "0.02");
    source.details.version = "0.2".to_string();
    let data = pack::build(&source).unwrap();
    let extracted = pack::extract("test.zip", &data, Some(&english)).unwrap();
    // Whatever the source says, the build writes the version's own text.
    assert_eq!(extracted.details.version, "0.2");
}

#[test]
fn a_language_the_console_never_asks_for_is_not_built_before_0_3() {
    for code in ["cs-CZ", "../x"] {
        let (mut source, _) = loose_source("0.2", "0.2");
        source.details.code = code.to_string();
        let error = pack::build(&source).unwrap_err();
        assert!(
            matches!(error, Error::UnknownConsoleLanguage { .. }),
            "{error}"
        );
    }
}
