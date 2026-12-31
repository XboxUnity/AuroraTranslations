//! A translation as text that is pasted into a GitHub issue, and back.

use std::fs;
use std::path::Path;

use aurora_lang::{Details, Error, Source, Strings, share, xml};
use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use miniz_oxide::deflate::compress_to_vec_zlib;
use serde_json::{Value, json};
use sha2::{Digest, Sha256};

const BEGIN: &str = "-----BEGIN AURORA TRANSLATION 1-----";
const END: &str = "-----END AURORA TRANSLATION-----";
const FOLDER: &str = "sv-SE_Sopor";
const LINE_LENGTH: usize = 76;
const CHECKSUM_LENGTH: usize = 32;
const COMPRESSION_LEVEL: u8 = 9;
const KIB: usize = 1024;
const VERSIONS: [&str; 2] = ["0.6", "0.7"];

fn english_of(version: &str) -> Strings {
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../translations")
        .join(version)
        .join("EN-US.xml");
    let data = fs::read(&path).unwrap_or_else(|error| panic!("{}: {error}", path.display()));
    xml::read("EN-US.xml", &data).unwrap_or_else(|error| panic!("{error}"))
}

fn small_english() -> Strings {
    [("A.One", "One"), ("A.Two", "Two"), ("A.Three", "")]
        .into_iter()
        .map(|(name, text)| (name.to_string(), text.to_string()))
        .collect()
}

fn source(version: &str, strings: Strings) -> Source {
    Source {
        details: Details {
            language: "Swedish".to_string(),
            display_name: "svenska (Sverige)".to_string(),
            code: "sv-SE".to_string(),
            translator: "Sopor".to_string(),
            credit: Some("S\u{f6}por \u{1f600}".to_string()),
            version: version.to_string(),
            source: None,
            same_as_english: Vec::new(),
        },
        strings,
        flag: vec![0x89, b'P', b'N', b'G', 0, 255],
    }
}

fn small_source() -> Source {
    let mut strings = small_english();
    strings["A.One"] = "Ett".to_string();
    source("0.7", strings)
}

fn small_shared() -> String {
    share::write(&small_source(), &small_english(), FOLDER).expect("writes")
}

/// The block around any bytes, as they are.
fn block(payload: &[u8]) -> String {
    format!("{BEGIN}\n{}\n{END}\n", STANDARD.encode(payload))
}

/// The block around compressed bytes, with a checksum that fits them.
fn sealed(compressed: &[u8]) -> String {
    let mut payload = Sha256::digest(compressed).to_vec();
    payload.extend_from_slice(compressed);
    block(&payload)
}

fn packed(data: &[u8]) -> String {
    sealed(&compress_to_vec_zlib(data, COMPRESSION_LEVEL))
}

fn payload_of(shared: &str) -> Vec<u8> {
    let encoded: String = shared
        .lines()
        .filter(|line| !line.starts_with("-----"))
        .collect();
    STANDARD.decode(encoded).expect("base64")
}

fn json_of(shared: &str) -> Value {
    let payload = payload_of(shared);
    let data = miniz_oxide::inflate::decompress_to_vec_zlib(&payload[CHECKSUM_LENGTH..])
        .expect("zlib data");
    serde_json::from_slice(&data).expect("JSON")
}

fn read_changed(change: impl FnOnce(&mut Value)) -> Result<Source, Error> {
    let mut value = json_of(&small_shared());
    change(&mut value);
    share::read(&packed(value.to_string().as_bytes()), &small_english())
}

fn failure(text: &str) -> Error {
    share::read(text, &small_english()).expect_err("should not be readable")
}

fn assert_same(found: &Source, expected: &Source, english: &Strings) {
    assert_eq!(found, expected);
    // Comparing the texts ignores their order, so that is checked on its own:
    // English order first, then the others as they were.
    let order: Vec<&String> = english
        .keys()
        .filter(|name| expected.strings.contains_key(*name))
        .chain(
            expected
                .strings
                .keys()
                .filter(|name| !english.contains_key(*name)),
        )
        .collect();
    assert_eq!(found.strings.keys().collect::<Vec<_>>(), order);
}

#[test]
fn a_written_translation_is_read_as_it_was() {
    for version in VERSIONS {
        let english = english_of(version);
        let mut strings = english.clone();
        let names: Vec<String> = english.keys().cloned().collect();
        strings[&names[0]] = "Changed".to_string();
        strings[&names[1]] = String::new();
        strings[&names[2]] = "one\r\ntwo\r\n".to_string();
        strings[&names[3]] = "\u{e5}\u{e4}\u{f6} \u{1f600}\u{10348} \"<>&\\".to_string();
        strings.shift_remove(&names[4]);
        strings.insert("Z.Extra".to_string(), "last".to_string());
        strings.insert("B.Extra".to_string(), String::new());
        let expected = source(version, strings);

        let shared = share::write(&expected, &english, FOLDER).expect("writes");

        assert!(shared.starts_with(&format!("{BEGIN}\n")), "{version}");
        assert!(shared.ends_with(&format!("\n{END}\n")), "{version}");
        assert!(shared.lines().all(|line| line.len() <= LINE_LENGTH));
        assert_same(
            &share::read(&shared, &english).expect("reads"),
            &expected,
            &english,
        );
        let header = share::header(&shared).expect("header");
        assert_eq!(header.folder, FOLDER);
        assert_eq!(header.version, version);
    }
}

#[test]
fn the_payload_has_the_described_layout() {
    let shared = small_shared();
    let payload = payload_of(&shared);
    let (checksum, rest) = payload.split_at(CHECKSUM_LENGTH);
    assert_eq!(checksum, Sha256::digest(rest).as_slice());

    let mut without_three = small_source();
    without_three.strings.shift_remove("A.Three");
    let shared = share::write(&without_three, &small_english(), FOLDER).expect("writes");
    assert_eq!(json_of(&shared)["texts"], json!(["Ett", null, false]));
}

#[test]
fn a_block_is_found_in_an_issue_however_it_was_pasted() {
    let shared = small_shared();
    let quoted: String = shared.lines().map(|line| format!("> {line}\r\n")).collect();
    let variants = [
        format!("### Translation\n\nHere it is:\n\n```text\n{shared}```\n\nThanks!"),
        shared.replace('\n', "\r\n"),
        shared.replace('\n', ""),
        shared.replace('\n', " "),
        shared
            .chars()
            .flat_map(|character| [character, '\n'])
            .collect(),
        shared
            .chars()
            .flat_map(|character| [character, ' '])
            .collect(),
        shared.replace(' ', ""),
        quoted.clone(),
        quoted.replace("\r\n", " "),
        format!("> > {}", shared.replace('\n', "\n> > ")),
    ];
    for variant in variants {
        let found = share::read(&variant, &small_english())
            .unwrap_or_else(|error| panic!("{error}: {variant:?}"));
        assert_eq!(found, small_source());
    }
}

#[test]
fn each_problem_has_its_own_message() {
    let shared = small_shared();
    let lines: Vec<&str> = shared.lines().collect();
    let mut payload = payload_of(&shared);
    *payload.last_mut().expect("bytes") ^= 1;
    let mut other_english = small_english();
    other_english["A.Two"] = "2".to_string();

    let no_block = failure("Here is my translation!");
    let cut_off = failure(&lines[..lines.len() - 1].join("\n"));
    let damaged = failure(&block(&payload));
    let two = failure(&format!("{shared}{shared}"));
    let newer = failure(&shared.replace("TRANSLATION 1", "TRANSLATION 2"));
    let other = share::read(&shared, &other_english).expect_err("other English");

    assert!(matches!(no_block, Error::NoSharedBlock), "{no_block}");
    assert!(matches!(cut_off, Error::SharedCutOff), "{cut_off}");
    assert!(cut_off.to_string().contains("copy it again"), "{cut_off}");
    assert!(matches!(damaged, Error::SharedDamaged), "{damaged}");
    assert!(matches!(two, Error::TwoSharedBlocks), "{two}");
    assert!(matches!(newer, Error::NewerSharedFormat), "{newer}");
    assert!(matches!(other, Error::OtherEnglish), "{other}");
    assert!(other.to_string().contains("share it again"), "{other}");
}

#[test]
fn english_files_that_join_to_the_same_letters_differ() {
    let first: Strings = [("ab".to_string(), "c".to_string())].into_iter().collect();
    let second: Strings = [("a".to_string(), "bc".to_string())].into_iter().collect();
    let shared = share::write(&source("0.7", first.clone()), &first, FOLDER).expect("writes");

    let error = share::read(&shared, &second).expect_err("other English");

    assert!(matches!(error, Error::OtherEnglish), "{error}");
}

#[test]
fn unsafe_folders_and_versions_are_refused() {
    let long = "a".repeat(39);
    let huge = "a".repeat(100 * KIB);
    let folders = [
        "", ".", "..", ".hidden", "../x", "a/b", "a\\b", "sv SE", &long, &huge,
    ];
    for folder in folders {
        let error = read_changed(|value| value["folder"] = json!(folder)).expect_err("folder");
        assert!(matches!(error, Error::UnsafeFolder { .. }), "{error}");
        assert!(error.to_string().len() < KIB, "the message is too long");
        let error = share::write(&small_source(), &small_english(), folder).expect_err("folder");
        assert!(matches!(error, Error::UnsafeFolder { .. }), "{error}");
    }
    let versions = [
        "", "7", "0.", ".7", "0.7.1", "0/7", "..", "0.x", " 0.7", &huge,
    ];
    for version in versions {
        let error = read_changed(|value| value["details"]["version"] = json!(version))
            .expect_err("version");
        assert!(matches!(error, Error::UnsafeVersion), "{error}");
        let mut unsafe_source = small_source();
        unsafe_source.details.version = version.to_string();
        let error = share::write(&unsafe_source, &small_english(), FOLDER).expect_err("version");
        assert!(matches!(error, Error::UnsafeVersion), "{error}");
    }
}

#[test]
fn limits_are_enforced() {
    fn assert_too_big<T: std::fmt::Debug>(result: Result<T, Error>) {
        let error = result.expect_err("over a limit");
        assert!(matches!(error, Error::SharedTooBig { .. }), "{error}");
    }
    let english = small_english();
    let long_input = format!("{}{}", small_shared(), " ".repeat(256 * KIB));
    assert_too_big(share::read(&long_input, &english));

    // Valid JSON apart from its size, so only the unpacked limit can stop it.
    let bomb = packed(" ".repeat(4 * KIB * KIB + 1).as_bytes());
    assert_too_big(share::read(&bomb, &english));
    assert_too_big(share::header(&bomb));

    let flag = vec![0_u8; 64 * KIB + 1];
    assert_too_big(read_changed(|value| {
        value["flag"] = json!(STANDARD.encode(&flag))
    }));
    let extra: Vec<Value> = (0..=1000).map(|n| json!([format!("X.{n}"), ""])).collect();
    assert_too_big(read_changed(|value| value["extra"] = json!(extra)));
    let many_texts = vec![Value::Null; 10_001];
    assert_too_big(read_changed(|value| value["texts"] = json!(many_texts)));
    let text = "a".repeat(64 * KIB + 1);
    assert_too_big(read_changed(|value| value["texts"][0] = json!(text)));
    assert_too_big(read_changed(|value| {
        value["extra"] = json!([["X.Y", text]])
    }));
    assert_too_big(read_changed(|value| value["extra"] = json!([[text, ""]])));
    assert_too_big(read_changed(|value| {
        value["details"]["language"] = json!(text)
    }));

    let mut big_flag = small_source();
    big_flag.flag = flag;
    assert_too_big(share::write(&big_flag, &english, FOLDER));
    let mut many = small_source();
    many.strings
        .extend((0..=1000).map(|n| (format!("X.{n}"), String::new())));
    assert_too_big(share::write(&many, &english, FOLDER));
    let mut long = small_source();
    long.strings["A.One"] = text;
    assert_too_big(share::write(&long, &english, FOLDER));
    // Every text is allowed, but they do not compress enough to be read back.
    let mut bulky = small_source();
    let mut random = Random(1);
    bulky
        .strings
        .extend((0..8).map(|n| (format!("X.{n}"), random.letters(60 * KIB))));
    assert_too_big(share::write(&bulky, &english, FOLDER));
}

#[test]
fn tampered_contents_are_refused() {
    let wrong_types = [
        json!(null),
        json!(true),
        json!(5),
        json!("a b!"),
        json!([]),
        json!([5]),
        json!({}),
        json!({"a": 5}),
    ];
    for key in ["folder", "details", "flag", "english", "texts", "extra"] {
        for wrong in &wrong_types {
            // An empty list of extra texts is what a translation normally has.
            if key == "extra" && *wrong == json!([]) {
                continue;
            }
            let result = read_changed(|value| value[key] = wrong.clone());
            assert!(result.is_err(), "{key} = {wrong}");
        }
        let result = read_changed(|value| {
            value.as_object_mut().expect("object").remove(key);
        });
        assert!(result.is_err(), "no {key}");
    }
    for wrong in &wrong_types {
        // Null and words are what a text normally is.
        if !wrong.is_null() && !wrong.is_string() {
            let result = read_changed(|value| value["texts"][0] = wrong.clone());
            assert!(result.is_err(), "texts[0] = {wrong}");
        }
        let whole = packed(wrong.to_string().as_bytes());
        assert!(share::read(&whole, &small_english()).is_err(), "{wrong}");
        assert!(share::header(&whole).is_err(), "{wrong}");
    }
    let changes: [fn(&mut Value); 5] = [
        |value| value["texts"] = json!(["Ett"]),
        |value| value["extra"] = json!([["A.One", "again"]]),
        |value| value["extra"] = json!([["X.Y", "1"], ["X.Y", "2"]]),
        |value| value["flag"] = json!("***"),
        |value| value["more"] = json!(1),
    ];
    for change in changes {
        let error = read_changed(change).expect_err("tampered");
        assert!(
            matches!(
                error,
                Error::SharedUnreadable { .. } | Error::BadSharedText { .. }
            ),
            "{error}"
        );
    }
}

#[test]
fn no_input_panics() {
    let english = small_english();
    let shared = small_shared();
    let complete = shared.trim_end().len();
    for length in 0..shared.len() {
        let result = share::read(&shared[..length], &english);
        assert_eq!(result.is_ok(), length >= complete, "{length}");
    }

    let payload = payload_of(&shared);
    for length in 0..payload.len() {
        assert!(share::read(&block(&payload[..length]), &english).is_err());
    }
    let compressed = &payload[CHECKSUM_LENGTH..];
    for length in 0..compressed.len() {
        assert!(share::read(&sealed(&compressed[..length]), &english).is_err());
    }
    for index in 0..compressed.len() {
        for flipped in [0x01, 0x80, 0xff] {
            let mut changed = compressed.to_vec();
            changed[index] ^= flipped;
            // Some changes make no difference, so only a panic would be wrong.
            let _ = share::read(&sealed(&changed), &english);
            let _ = share::header(&sealed(&changed));
        }
    }
    let json = json_of(&shared).to_string().into_bytes();
    for index in 0..json.len() {
        for replacement in [b'0', b'"', b'[', b'}', 0xff] {
            let mut changed = json.clone();
            changed[index] = replacement;
            let _ = share::read(&packed(&changed), &english);
        }
    }
    let nested = "[".repeat(100 * KIB);
    assert!(share::read(&packed(nested.as_bytes()), &english).is_err());
    for odd in [
        "-----BEGINAURORATRANSLATION",
        "-----BEGIN AURORA TRANSLATION 99999999999999999999-----",
        "-----BEGIN AURORA TRANSLATION 0-----\n-----END AURORA TRANSLATION-----",
        "-----BEGIN AURORA TRANSLATION 1-----\n\u{1f600}\n-----END AURORA TRANSLATION-----",
        "\u{e5}-----BEGIN AURORA TRANSLATION \u{e5}",
    ] {
        assert!(share::read(odd, &english).is_err(), "{odd}");
    }
}

/// A small repeatable random generator, so that the test needs no crate for it.
struct Random(u64);

impl Random {
    fn below(&mut self, limit: u64) -> u64 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        self.0 % limit
    }

    fn letters(&mut self, count: usize) -> String {
        const LETTERS: &[u8] = b"abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
        (0..count)
            .map(|_| char::from(LETTERS[self.below(LETTERS.len() as u64) as usize]))
            .collect()
    }
}

/// Every translatable text of 0.7 replaced by made-up words of the same length,
/// shared and read back. Returns the length of the shared text.
fn shared_length_of_full_translation(alphabet: &[char]) -> usize {
    const TRANSLATABLE: usize = 1129;
    const WORD_LENGTH: usize = 6;
    const FLAG_LENGTH: usize = 4 * KIB;
    let english = english_of("0.7");
    let mut random = Random(0x5eed);
    let mut strings = english.clone();
    let mut translated = 0;
    for text in strings.values_mut() {
        let is_number = |character: char| character.is_ascii_digit() || "-.,".contains(character);
        if text.trim().is_empty() || text.chars().all(is_number) {
            continue;
        }
        let length = text.chars().count();
        *text = (1..=length)
            .map(|position| {
                if position % (WORD_LENGTH + 1) == 0 {
                    ' '
                } else {
                    alphabet[random.below(alphabet.len() as u64) as usize]
                }
            })
            .collect();
        translated += 1;
    }
    assert_eq!(translated, TRANSLATABLE);
    let mut full = source("0.7", strings);
    full.flag = random.letters(FLAG_LENGTH).into_bytes();

    let shared = share::write(&full, &english, FOLDER).expect("writes");

    assert_same(
        &share::read(&shared, &english).expect("reads"),
        &full,
        &english,
    );
    shared.chars().count()
}

#[test]
fn a_full_translation_fits_in_a_github_issue() {
    const ROOM_FOR_SHARED_TEXT: usize = 60_000;
    let latin: Vec<char> = ('a'..='z').chain('A'..='Z').collect();
    let cyrillic: Vec<char> = ('\u{430}'..='\u{44f}').collect();
    // Hiragana, and as many of the common ideographs as a translation might use.
    let japanese: Vec<char> = ('\u{3041}'..='\u{3093}')
        .chain('\u{4e00}'..'\u{55d0}')
        .collect();

    let length = shared_length_of_full_translation(&latin);
    println!("shared text, Latin: {length} characters");
    assert!(length < ROOM_FOR_SHARED_TEXT, "{length} characters");
    // Other scripts may need more than an issue holds, which the page deals with.
    for (script, alphabet) in [("Cyrillic", cyrillic), ("Japanese", japanese)] {
        let length = shared_length_of_full_translation(&alphabet);
        println!("shared text, {script}: {length} characters");
    }
}

#[test]
fn texts_that_strings_xml_cannot_keep_are_refused() {
    let english = small_english();
    let cases = [
        ("", "x"),
        ("a.one", "x"),
        ("X.Bell", "\u{7}"),
        ("X.\u{0}", "x"),
        ("X.Y", "\u{fffe}"),
    ];
    for (name, text) in cases {
        let mut bad = small_source();
        bad.strings.insert(name.to_string(), text.to_string());
        let error = share::write(&bad, &english, FOLDER).expect_err("refused on writing");
        assert!(matches!(error, Error::BadSharedText { .. }), "{error}");
        let error = read_changed(|value| value["extra"] = json!([[name, text]]))
            .expect_err("refused on reading");
        assert!(matches!(error, Error::BadSharedText { .. }), "{error}");
    }
    let error = read_changed(|value| value["extra"] = json!([["X.Y", "1"], ["x.y", "2"]]))
        .expect_err("same name in other letters");
    assert!(matches!(error, Error::BadSharedText { .. }), "{error}");
    let error = read_changed(|value| value["texts"][0] = json!("\u{1}")).expect_err("control");
    assert!(matches!(error, Error::BadSharedText { .. }), "{error}");
    assert!(error.to_string().contains("A.One"), "{error}");

    let mut empty = small_source();
    empty.strings.clear();
    let error = share::write(&empty, &english, FOLDER).expect_err("no texts");
    assert!(matches!(error, Error::NoSharedTexts), "{error}");
    let error =
        read_changed(|value| value["texts"] = json!([false, false, false])).expect_err("no texts");
    assert!(matches!(error, Error::NoSharedTexts), "{error}");
}

#[test]
fn what_is_read_stays_the_same_through_strings_xml() {
    const PIECES: [&str; 16] = [
        "a",
        " ",
        "\t",
        "\n",
        "\r",
        "\r\n",
        "<",
        ">",
        "&",
        "\"",
        "'",
        "]]>",
        "\u{feff}",
        "\u{85}",
        "\u{fffd}",
        "\u{1f600}",
    ];
    const ROUNDS: usize = 200;
    const LONGEST: u64 = 12;
    let english = small_english();
    let mut random = Random(7);
    let made_up = |random: &mut Random| -> String {
        (0..random.below(LONGEST))
            .map(|_| PIECES[random.below(PIECES.len() as u64) as usize])
            .collect()
    };
    for round in 0..ROUNDS {
        let first = made_up(&mut random);
        let extra_name = format!("X.{}", made_up(&mut random));
        let extra_text = made_up(&mut random);
        let mut expected = small_source();
        expected.strings["A.One"] = first.clone();
        expected
            .strings
            .insert(extra_name.clone(), extra_text.clone());
        let written = share::write(&expected, &english, FOLDER).expect("writes");
        // The same texts put into the block without the tidying that writing does.
        let tampered = read_changed(|value| {
            value["texts"][0] = json!(first);
            value["extra"] = json!([[extra_name, extra_text]]);
        });
        for found in [share::read(&written, &english), tampered] {
            let found = found.unwrap_or_else(|error| panic!("round {round}: {error}"));
            let stored = xml::write(&found.strings);
            let again = xml::read("strings.xml", stored.as_bytes())
                .unwrap_or_else(|error| panic!("round {round}: {error}"));
            assert_eq!(
                again.iter().collect::<Vec<_>>(),
                found.strings.iter().collect::<Vec<_>>(),
                "round {round}"
            );
        }
    }
}

#[test]
fn messages_repeat_pasted_words_safely() {
    let nasty = "a\r\n`b`\u{2028}\u{1b}";
    let errors = [
        read_changed(|value| value["folder"] = json!(nasty)).expect_err("folder"),
        read_changed(|value| value["details"]["version"] = json!(nasty)).expect_err("version"),
        read_changed(|value| value["extra"] = json!([[format!("{nasty}\u{1}"), "x"]]))
            .expect_err("name"),
        read_changed(|value| value[nasty] = json!(1)).expect_err("unknown field"),
        read_changed(|value| value["texts"] = json!(nasty)).expect_err("wrong type"),
    ];
    for error in errors {
        let message = error.to_string();
        let is_unsafe = |character: char| character.is_control() || "`\u{2028}".contains(character);
        assert!(!message.contains(is_unsafe), "{message:?}");
    }
    let long = format!("X.{}\u{1}", "n".repeat(10 * KIB));
    let error = read_changed(|value| value["extra"] = json!([[long, "x"]])).expect_err("long");
    assert!(error.to_string().len() < KIB, "{error}");

    let unreadable = read_changed(|value| value["texts"] = json!(5)).expect_err("wrong type");
    let message = unreadable.to_string();
    for wording in ["invalid type", "expected", "line 1", "column"] {
        assert!(!message.contains(wording), "{message}");
    }
}

#[test]
fn the_marks_travel_with_the_details() {
    let english: Strings = [("DynamicStrings.OK".to_string(), "OK".to_string())].into();
    let mut source = Source {
        details: Details {
            language: "Swedish".to_string(),
            display_name: "svenska".to_string(),
            code: "sv-SE".to_string(),
            translator: "Sopor".to_string(),
            credit: None,
            version: "0.7".to_string(),
            source: None,
            same_as_english: vec!["DynamicStrings.OK".to_string()],
        },
        strings: english.clone(),
        flag: Vec::new(),
    };
    let text = share::write(&source, &english, "sv-SE_Sopor").unwrap();
    assert_eq!(share::read(&text, &english).unwrap(), source);
    source.details.same_as_english = vec!["x".repeat(65 * 1024)];
    let error = share::write(&source, &english, "sv-SE_Sopor").unwrap_err();
    assert!(error.to_string().contains("sameAsEnglish"), "{error}");
}
