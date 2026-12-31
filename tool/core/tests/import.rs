//! Opens damaged and incomplete files: what can be read is kept, what cannot is named.

use aurora_lang::import::{self, ItemKind, Opened};
use aurora_lang::source_zip::{self, SourceZip};
use aurora_lang::{
    Details, Error, Files, Row, Source, Strings, Table, VERSION_TEXT, flags, pack, package, table,
    xml,
};

const PACK: &str = "test.xzp";
const APPLE: &str = "DynamicStrings.APPLE";
const ID: &str = "DynamicStrings.IDS_LOCALE_ID";
const LOCALE_TEXT: &str = "DynamicStrings.IDS_LOCALE_TEXT";
const TRANSLATION_BY: &str = "DynamicStrings.IDS_LOCALE_TRANSLATIONBY";
const TITLE: &str = "Aurora_Main.Aurora.Title";
const SKIN_TABLE: &str = "Aurora_Main.xus";

fn strings(pairs: &[(&str, &str)]) -> Strings {
    pairs
        .iter()
        .map(|(name, value)| (name.to_string(), value.to_string()))
        .collect()
}

fn english(version: &str) -> Strings {
    strings(&[
        (APPLE, "Apple %1$s"),
        (ID, "EN-US"),
        (LOCALE_TEXT, "English"),
        (TRANSLATION_BY, " "),
        (VERSION_TEXT, version),
        (TITLE, "Title"),
    ])
}

fn source(version: &str) -> Source {
    let mut texts = english(version);
    texts[APPLE] = "\u{e4}pple %1$s".to_string();
    texts[ID] = "sv-SE".to_string();
    texts[LOCALE_TEXT] = "Svenska".to_string();
    texts[TRANSLATION_BY] = "\u{d6}versatt av: Sopor".to_string();
    texts[TITLE] = "titel".to_string();
    Source {
        details: Details {
            language: "Swedish".to_string(),
            display_name: "Svenska".to_string(),
            code: "sv-SE".to_string(),
            translator: "Sopor".to_string(),
            credit: None,
            version: version.to_string(),
            source: None,
            same_as_english: Vec::new(),
        },
        strings: texts,
        flag: Vec::new(),
    }
}

fn files(version: &str) -> Files {
    package::read(PACK, &pack::build(&source(version)).unwrap()).unwrap()
}

fn packed(files: &Files) -> Vec<u8> {
    package::write(PACK, files).unwrap()
}

fn open(data: &[u8], version: &str) -> Opened {
    import::open(PACK, data, 0, None, Some(&english(version))).unwrap()
}

fn said(opened: &Opened) -> String {
    opened.notes.join("\n")
}

#[test]
fn a_whole_pack_opens_without_a_note() {
    for version in ["0.6", "0.7"] {
        let opened = open(&packed(&files(version)), version);

        assert_eq!(opened.source.strings, source(version).strings);
        assert_eq!(opened.source.details, source(version).details);
        assert!(opened.notes.is_empty(), "{:?}", opened.notes);
    }
}

#[test]
fn a_pack_without_language_dat_gets_its_details_from_the_texts() {
    for version in ["0.6", "0.7"] {
        let mut files = files(version);
        files.remove("language.dat");

        let chosen = (version == "0.6").then_some(version);
        let opened = import::open(PACK, &packed(&files), 0, chosen, Some(&english(version)));

        let opened = opened.unwrap();
        assert_eq!(opened.source.strings, source(version).strings);
        let details = opened.source.details.clone();
        assert_eq!(details.version, version);
        assert_eq!(details.code, "sv-SE");
        assert_eq!(details.display_name, "Svenska");
        assert_eq!(details.translator, "Sopor");
        assert!(said(&opened).contains("language.dat"), "{}", said(&opened));
    }
}

#[test]
fn a_damaged_language_dat_keeps_the_fields_that_can_be_read() {
    let mut files = files("0.7");
    let whole = files["language.dat"].clone();
    files.insert(
        "language.dat".to_string(),
        whole[..whole.len() - 12].to_vec(),
    );

    let opened = open(&packed(&files), "0.7");

    assert_eq!(opened.source.details.code, "sv-SE");
    assert_eq!(opened.source.details.version, "0.7");
    assert!(said(&opened).contains("damaged"), "{}", said(&opened));
}

#[test]
fn a_damaged_skin_table_does_not_take_the_others_with_it() {
    let mut files = files("0.7");
    files.get_mut(SKIN_TABLE).unwrap()[0] = b'?';

    let opened = open(&packed(&files), "0.7");

    assert!(opened.source.strings.contains_key(APPLE));
    assert!(!opened.source.strings.contains_key(TITLE));
    assert!(said(&opened).contains(SKIN_TABLE), "{}", said(&opened));
}

#[test]
fn a_nameless_skin_table_is_left_out() {
    let mut files = files("0.7");
    let rows = vec![Row {
        name: None,
        value: "x".to_string(),
    }];
    let has_names = false;
    let data = table::write(SKIN_TABLE, &Table { has_names, rows }).unwrap();
    files.insert(SKIN_TABLE.to_string(), data);

    let opened = open(&packed(&files), "0.7");

    assert!(said(&opened).contains("without names"), "{}", said(&opened));
}

#[test]
fn a_cut_off_pack_keeps_the_texts_before_the_cut() {
    for version in ["0.6", "0.7"] {
        let files = files(version);
        // The main table is the last file but for language.dat.
        let data = packed(&files);
        let cut = data.len() - files["language.dat"].len() - 20;

        let opened = import::open(
            PACK,
            &data[..cut],
            0,
            Some(version),
            Some(&english(version)),
        );

        let opened = opened.unwrap();
        assert_eq!(opened.source.strings[APPLE], "\u{e4}pple %1$s", "{version}");
        assert!(said(&opened).contains("cut off"), "{}", said(&opened));
    }
}

#[test]
fn flipped_bytes_in_one_table_never_crash() {
    let data = packed(&files("0.7"));
    for at in 0..data.len() {
        let mut damaged = data.clone();
        damaged[at] ^= 0xff;
        // Whatever the answer is, it comes without a crash.
        if let Ok(items) = import::list(PACK, &damaged) {
            for index in 0..items.len() {
                let _answer = import::open(PACK, &damaged, index, Some("0.7"), None);
            }
        }
    }
}

#[test]
fn broken_xml_keeps_the_texts_before_and_after_the_damage() {
    let text = "<root>\n<data name=\"A.a\"><value>one</value></data>\n<data name=\"A.b\"><value>two & <three</value></data>\n<data name=\"A.c\"><value>fo\n<data name=\"A.d\"><value>five</value></data>\n<data name=\"A.d\"><value>six</value></data>\n</root>\n";

    let opened = import::open("x.xml", text.as_bytes(), 0, Some("0.7"), None).unwrap();

    let texts: Vec<(&str, &str)> = opened
        .source
        .strings
        .iter()
        .map(|(name, value)| (name.as_str(), value.as_str()))
        .collect();
    assert_eq!(
        texts,
        [("A.a", "one"), ("A.b", "two & <three"), ("A.d", "five")]
    );
    let notes = said(&opened);
    for named in ["\"A.b\"", "\"A.c\"", "\"A.d\" is there twice"] {
        assert!(notes.contains(named), "{notes}");
    }
}

#[test]
fn plain_placeholders_of_an_xml_file_are_numbered() {
    let mut texts = source("0.7").strings;
    texts[APPLE] = "\u{e4}pple %s".to_string();

    let opened = import::open(
        "x.xml",
        xml::write(&texts).as_bytes(),
        0,
        None,
        Some(&english("0.7")),
    )
    .unwrap();

    assert_eq!(opened.source.strings[APPLE], "\u{e4}pple %1$s");
    assert_eq!(opened.source.details.version, "0.7");
    assert_eq!(opened.source.details.translator, "Sopor");
}

#[test]
fn a_file_that_does_not_say_its_version_is_asked_about() {
    let text = "<root><data name=\"DynamicStrings.A\"><value>x</value></data></root>";

    let items = import::list("x.xml", text.as_bytes()).unwrap();

    assert!(!items[0].is_version_certain);
    assert_eq!(items[0].version.as_deref(), Some("0.1"));
}

#[test]
fn a_zip_with_two_translations_lists_both() {
    let files = SourceZip {
        strings: xml::write(&source("0.7").strings).into_bytes(),
        details: Some(serde_json::to_vec(&source("0.7").details).unwrap()),
        flag: Some(b"flag".to_vec()),
    };
    let data = source_zip::write(&files).unwrap();

    let items = import::list("x.zip", &data).unwrap();

    assert_eq!(items.len(), 1);
    assert_eq!(items[0].kind, ItemKind::Sources);
    let opened = import::open("x.zip", &data, 0, None, Some(&english("0.7"))).unwrap();
    assert_eq!(opened.source.details, source("0.7").details);
    assert_eq!(opened.source.flag, b"flag");
}

#[test]
fn a_rar_file_is_refused_with_what_to_do() {
    let error = import::list("old.rar", b"Rar!\x1a\x07\x00").unwrap_err();

    assert!(matches!(error, Error::Rar { .. }), "{error}");
    assert!(error.to_string().contains("unpack"), "{error}");
}

#[test]
fn a_code_that_aurora_0_2_does_not_know_is_set_to_the_one_that_means_the_same() {
    let mut texts = source("0.2").strings;
    texts[ID] = "ZH-CN".to_string();
    texts.shift_remove(TITLE);

    let opened = import::open("x.xml", xml::write(&texts).as_bytes(), 0, None, None).unwrap();

    assert_eq!(opened.source.details.version, "0.2");
    assert_eq!(opened.source.details.code, "zh-CHS");
    assert!(said(&opened).contains("ZH-CN"), "{}", said(&opened));
}

fn candidates(of: &[(&str, &str)]) -> Vec<flags::FlagCandidate> {
    of.iter()
        .map(|&(code, version)| flags::FlagCandidate {
            code: code.to_string(),
            version: version.to_string(),
        })
        .collect()
}

#[test]
fn a_flag_comes_from_the_same_language() {
    let found = candidates(&[
        ("es-ES", "0.6"),
        ("SV-se", "0.5"),
        ("sv-SE", "0.6"),
        ("zh-CHS", "0.5"),
        ("ru-RU", "0.5"),
    ]);
    for (code, version, expected) in [
        ("sv-SE", "0.5", Some(1)),
        ("sv-SE", "0.2", Some(2)),
        ("zh-CN", "0.6", Some(3)),
        ("zh-Hans", "0.6", Some(3)),
        ("zh-TW", "0.6", None),
        ("ru", "0.6", Some(4)),
        ("es-MX", "0.6", None),
        ("es", "0.6", Some(0)),
    ] {
        assert_eq!(flags::pick(code, version, &found), expected, "{code}");
    }
}

fn repository_english(version: &str) -> Strings {
    let path = format!(
        "{}/../../translations/{version}/EN-US.xml",
        env!("CARGO_MANIFEST_DIR")
    );
    xml::read("EN-US.xml", &std::fs::read(path).unwrap()).unwrap()
}

#[test]
fn files_as_people_shared_them_open() {
    let shared: [(&str, &[u8], &str, &str); 2] = [
        (
            "shared-0.4-ar.zip",
            include_bytes!("data/shared-0.4-ar.zip"),
            "0.4",
            "AR",
        ),
        (
            "AuroraLang[ZH-CHS].xus",
            include_bytes!("data/AuroraLang[ZH-CHS].xus"),
            "0.2",
            "zh-CHS",
        ),
    ];
    for (file, data, version, code) in shared {
        let items = import::list(file, data).unwrap();
        assert_eq!(items[0].version.as_deref(), Some(version), "{file}");

        let english = repository_english(version);
        let opened = import::open(file, data, 0, None, Some(&english)).unwrap();

        assert_eq!(opened.source.details.code, code, "{file}");
        assert_eq!(opened.source.strings.len(), english.len(), "{file}");
    }
}
