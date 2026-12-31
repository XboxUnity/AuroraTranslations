//! Runs the built program on translations made in a temporary folder.

use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Command, Output};
use std::sync::atomic::{AtomicUsize, Ordering};

use aurora_lang::source_zip::{self, SourceZip};
use aurora_lang::{Details, Source, Strings, VERSION_TEXT, pack, package, share, xml};

const OPEN: &str = "DynamicStrings.OPEN";
const TITLE: &str = "Aurora_Main.Aurora.Title";
const BASE: &str = "https://example.org/packs";

static NEXT: AtomicUsize = AtomicUsize::new(0);

/// A folder of its own for one test, removed afterwards.
struct Folder(PathBuf);

impl Folder {
    fn new() -> Self {
        let number = NEXT.fetch_add(1, Ordering::Relaxed);
        let path =
            std::env::temp_dir().join(format!("aurora-lang-test-{}-{number}", std::process::id()));
        fs::create_dir(&path).unwrap();
        Self(path)
    }

    fn join(&self, path: &str) -> PathBuf {
        self.0.join(path)
    }

    fn write(&self, path: &str, data: &[u8]) {
        let path = self.join(path);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, data).unwrap();
    }

    fn read(&self, path: &str) -> String {
        fs::read_to_string(self.join(path)).unwrap()
    }

    /// Runs the program in this folder, so the default translations folder is used.
    fn run(&self, arguments: &[&str]) -> Output {
        Command::new(env!("CARGO_BIN_EXE_aurora-lang"))
            .args(arguments)
            .current_dir(&self.0)
            .output()
            .unwrap()
    }
}

impl Drop for Folder {
    fn drop(&mut self) {
        if let Err(error) = fs::remove_dir_all(&self.0) {
            eprintln!("{}: not removed ({error})", self.0.display());
        }
    }
}

/// A whole PNG of 64 by 64 without picture data, which is never decoded.
fn png() -> Vec<u8> {
    let mut data = b"\x89PNG\r\n\x1a\n".to_vec();
    data.extend(b"\0\0\0\x0dIHDR\0\0\0\x40\0\0\0\x40\x08\x06\0\0\0\xaa\x69\x71\xde");
    data.extend(b"\0\0\0\0IEND\xae\x42\x60\x82");
    data
}

fn strings(pairs: &[(&str, &str)]) -> Strings {
    pairs
        .iter()
        .map(|(name, value)| (name.to_string(), value.to_string()))
        .collect()
}

fn texts(version: &str) -> Strings {
    strings(&[(TITLE, "Title"), (VERSION_TEXT, version), (OPEN, "Open")])
}

fn details(language: &str, translator: &str, version: &str) -> Details {
    Details {
        language: language.to_string(),
        display_name: "svenska (Sverige)".to_string(),
        code: "sv-SE".to_string(),
        translator: translator.to_string(),
        credit: None,
        version: version.to_string(),
        source: None,
        same_as_english: Vec::new(),
    }
}

fn english(folder: &Folder, version: &str) {
    folder.write(
        &format!("translations/{version}/EN-US.xml"),
        xml::write(&texts(version)).as_bytes(),
    );
}

fn translation(folder: &Folder, version: &str, name: &str, language: &str) {
    let path = format!("translations/{version}/{name}");
    let translator = name.rsplit('_').next().unwrap();
    folder.write(
        &format!("{path}/strings.xml"),
        xml::write(&texts(version)).as_bytes(),
    );
    let details = serde_json::to_vec(&details(language, translator, version)).unwrap();
    folder.write(&format!("{path}/details.json"), &details);
    folder.write(&format!("{path}/flag.png"), &png());
}

/// English for 0.7 and one good translation.
fn one_translation() -> Folder {
    let folder = Folder::new();
    english(&folder, "0.7");
    translation(&folder, "0.7", "sv-SE_Sopor", "Swedish");
    folder
}

fn said(data: &[u8]) -> String {
    String::from_utf8_lossy(data).into_owned()
}

fn succeeded(output: &Output) -> String {
    assert!(
        output.status.success(),
        "{}{}",
        said(&output.stdout),
        said(&output.stderr)
    );
    said(&output.stdout)
}

/// What a failed run said, on both streams.
fn failed(output: &Output) -> String {
    let errors = said(&output.stderr);
    assert_eq!(output.status.code(), Some(1), "{errors}");
    assert!(
        !errors.is_empty() && !errors.contains("panicked"),
        "{errors}"
    );
    said(&output.stdout) + &errors
}

const SOPOR: &str = "translations/0.7/sv-SE_Sopor";

#[test]
fn a_translation_is_built_and_taken_apart_again() {
    let folder = one_translation();

    succeeded(&folder.run(&["build", SOPOR, "-o", "out/sv.xzp"]));
    let output = succeeded(&folder.run(&["extract", "out/sv.xzp", "-o", "again/sv-SE_Sopor"]));

    assert!(output.contains("Step 2/2"), "{output}");
    assert_eq!(
        folder.read("again/sv-SE_Sopor/strings.xml"),
        folder.read(&format!("{SOPOR}/strings.xml"))
    );
    succeeded(&folder.run(&["check", "again/sv-SE_Sopor"]));
}

#[test]
fn a_0_6_pack_is_extracted_with_the_english_names() {
    let folder = Folder::new();
    english(&folder, "0.6");
    translation(&folder, "0.6", "sv-SE_Sopor", "Swedish");
    succeeded(&folder.run(&["build", "translations/0.6/sv-SE_Sopor", "-o", "sv.xzp"]));

    succeeded(&folder.run(&["extract", "sv.xzp", "-o", "again"]));
    assert!(folder.read("again/strings.xml").contains(OPEN));

    let error = failed(&folder.run(&[
        "extract",
        "sv.xzp",
        "-o",
        "other",
        "--translations",
        "nowhere",
    ]));
    assert!(error.contains("sv.xzp") && error.contains("0.6"), "{error}");
}

#[test]
fn extract_keeps_the_files_in_a_folder() {
    let folder = one_translation();
    succeeded(&folder.run(&["build", SOPOR, "-o", "sv.xzp"]));
    folder.write("full/strings.xml", b"my work");

    let error = failed(&folder.run(&["extract", "sv.xzp", "-o", "full"]));

    assert!(error.contains("not empty"), "{error}");
    assert_eq!(folder.read("full/strings.xml"), "my work");
}

#[test]
fn a_wrong_version_is_not_built() {
    let folder = one_translation();
    let details = serde_json::to_vec(&details("Swedish", "Sopor", "0.6")).unwrap();
    folder.write(&format!("{SOPOR}/details.json"), &details);

    let error = failed(&folder.run(&["build", SOPOR, "-o", "sv.xzp"]));

    assert!(error.contains("0.6") && error.contains("0.7"), "{error}");
    assert!(!folder.join("sv.xzp").exists());
}

#[test]
fn a_missing_text_is_reported_by_name() {
    let folder = one_translation();
    let mut short = texts("0.7");
    short.shift_remove(OPEN);
    folder.write(
        &format!("{SOPOR}/strings.xml"),
        xml::write(&short).as_bytes(),
    );

    for arguments in [["check", SOPOR], ["check", "--all"]] {
        let report = failed(&folder.run(&arguments));
        assert!(report.contains(OPEN), "{report}");
        assert!(report.contains("0.7/sv-SE_Sopor"), "{report}");
    }
}

#[test]
fn many_missing_texts_are_counted() {
    let folder = one_translation();
    let mut more = texts("0.7");
    for number in 10..22 {
        more.insert(format!("DynamicStrings.MORE{number}"), "x".to_string());
    }
    folder.write("translations/0.7/EN-US.xml", xml::write(&more).as_bytes());

    let report = failed(&folder.run(&["check", SOPOR]));

    assert!(report.contains("12 texts are missing"), "{report}");
    assert!(report.contains("MORE19"), "{report}");
    assert!(!report.contains("MORE20"), "{report}");
}

#[test]
fn a_missing_flag_stops_check_and_publish_but_not_a_build() {
    let folder = one_translation();
    fs::remove_file(folder.join(&format!("{SOPOR}/flag.png"))).unwrap();

    for arguments in [
        vec!["check", "--all"],
        vec!["publish", "--output", "site", "--base-url", BASE],
    ] {
        let report = failed(&folder.run(&arguments));
        assert!(report.contains("There is no flag"), "{report}");
    }
    assert!(!folder.join("site").exists());

    // Aurora shows a stand-in picture, so a pack for oneself is built.
    let report = succeeded(&folder.run(&["build", SOPOR, "-o", "sv.xzp"]));
    assert!(report.contains("Warning: There is no flag"), "{report}");
    assert!(folder.join("sv.xzp").is_file());
}

#[test]
fn check_all_reports_stray_files() {
    let folder = one_translation();
    folder.write("translations/notes.txt", b"x");
    folder.write("translations/0.7/old.xzp", b"x");
    folder.write(&format!("{SOPOR}/strings.bak"), b"x");

    let report = failed(&folder.run(&["check", "--all"]));

    for name in ["notes.txt", "old.xzp", "strings.bak"] {
        assert!(report.contains(name), "{name}: {report}");
    }
}

#[test]
fn warnings_do_not_fail() {
    let folder = one_translation();
    let mut extra = texts("0.7");
    extra.insert("DynamicStrings.EXTRA".to_string(), "x".to_string());
    folder.write(
        &format!("{SOPOR}/strings.xml"),
        xml::write(&extra).as_bytes(),
    );

    let report = succeeded(&folder.run(&["check", "--all"]));

    assert!(report.contains("Warning:"), "{report}");
}

#[test]
fn check_all_reports_a_folder_that_is_not_named_as_a_version() {
    let folder = one_translation();
    english(&folder, "0.7.1");

    let report = failed(&folder.run(&["check", "--all"]));

    assert!(
        report.contains("0.7.1: this does not belong here"),
        "{report}"
    );
}

#[test]
fn an_extra_main_text_is_an_error_for_0_6() {
    let folder = Folder::new();
    english(&folder, "0.6");
    translation(&folder, "0.6", "sv-SE_Sopor", "Swedish");
    let mut extra = texts("0.6");
    extra.insert("DynamicStrings.EXTRA".to_string(), "x".to_string());
    folder.write(
        "translations/0.6/sv-SE_Sopor/strings.xml",
        xml::write(&extra).as_bytes(),
    );

    let report = failed(&folder.run(&["check", "--all"]));

    assert!(report.contains("DynamicStrings.EXTRA"), "{report}");
    assert!(!report.contains("Warning:"), "{report}");
}

/// The sections of an INI list with their values, checking that each line ends as on Windows.
fn ini(text: &str) -> Vec<(String, BTreeMap<String, String>)> {
    assert_eq!(text.matches('\n').count(), text.matches("\r\n").count());
    let mut sections: Vec<(String, BTreeMap<String, String>)> = Vec::new();
    for line in text.lines() {
        if let Some(name) = line.strip_prefix('[') {
            sections.push((name.trim_end_matches(']').to_string(), BTreeMap::new()));
        } else {
            let (key, value) = line.split_once('=').unwrap();
            sections
                .last_mut()
                .unwrap()
                .1
                .insert(key.to_string(), value.to_string());
        }
    }
    sections
}

#[test]
fn publish_writes_the_packs_and_lists() {
    let folder = one_translation();
    english(&folder, "0.6");
    translation(&folder, "0.6", "it-IT_Babiz", "Italian");
    translation(&folder, "0.7", "it-IT_Babiz", "Italian");
    translation(&folder, "0.7", "it-IT_Andrew", "Italian");

    for (site, base) in [("site", BASE.to_string()), ("slash", format!("{BASE}/"))] {
        let output = succeeded(&folder.run(&["publish", "--output", site, "--base-url", &base]));
        assert!(output.contains("4 of 4 packs"), "{output}");

        assert_eq!(
            folder.read(&format!("{site}/list.ini")),
            format!(
                "[0.6]\r\nurl={BASE}/0.6.ini\r\npath=Game:\\Media\\Locales\\\r\n[0.7]\r\nurl={BASE}/0.7.ini\r\npath=Game:\\Media\\Locales\\\r\n"
            )
        );
        let list = ini(&folder.read(&format!("{site}/0.7.ini")));
        let names: Vec<&str> = list.iter().map(|(name, _)| name.as_str()).collect();
        assert_eq!(names, ["it-IT_Andrew", "it-IT_Babiz", "sv-SE_Sopor"]);
        let expected: BTreeMap<String, String> = [
            ("lang", "Swedish".to_string()),
            ("translator", "Sopor".to_string()),
            ("name", "sv-SE_Sopor.xzp".to_string()),
            ("url", format!("{BASE}/0.7/sv-SE_Sopor.xzp")),
            ("translated", "0".to_string()),
        ]
        .into_iter()
        .map(|(key, value)| (key.to_string(), value))
        .collect();
        assert_eq!(list[2].1, expected);

        assert_eq!(
            folder.read(&format!("{site}/0.6/EN-US.xml")),
            folder.read("translations/0.6/EN-US.xml")
        );
        let data = fs::read(folder.join(&format!("{site}/0.7/sv-SE_Sopor.xzp"))).unwrap();
        assert_eq!(pack::details("sv", &data).unwrap().translator, "Sopor");

        let web: serde_json::Value =
            serde_json::from_str(&folder.read(&format!("{site}/translations.json"))).unwrap();
        assert_eq!(web["usuallySame"]["0.7"], serde_json::json!([]));
        assert_eq!(web["versions"], serde_json::json!(["0.6", "0.7"]));
        let web = &web["translations"];
        assert_eq!(web.as_array().unwrap().len(), 4);
        assert_eq!(web[0]["version"], "0.6");
        assert_eq!(web[3]["folder"], "sv-SE_Sopor");
        assert_eq!(web[3]["details"]["displayName"], "svenska (Sverige)");
        assert_eq!(web[3]["texts"], 2);
        assert_eq!(web[3]["translated"], 0);
    }
}

#[test]
fn publish_keeps_the_files_in_a_folder() {
    let folder = one_translation();
    folder.write("site/keep.txt", b"keep");

    let error = failed(&folder.run(&["publish", "--output", "site", "--base-url", BASE]));

    assert!(error.contains("not empty"), "{error}");
    assert_eq!(fs::read_dir(folder.join("site")).unwrap().count(), 1);
}

#[test]
fn the_translations_folder_can_be_given() {
    let folder = one_translation();
    fs::rename(folder.join("translations"), folder.join("elsewhere")).unwrap();

    succeeded(&folder.run(&["--translations", "elsewhere", "check", "--all"]));
    let error = failed(&folder.run(&["check", "--all"]));
    assert!(error.contains("translations"), "{error}");
}

#[test]
fn check_needs_a_folder_or_all() {
    let folder = one_translation();

    assert!(!folder.run(&["check"]).status.success());
    assert!(!folder.run(&["check", SOPOR, "--all"]).status.success());
    let error = failed(&folder.run(&["check", "nowhere"]));
    assert!(error.contains("nowhere"), "{error}");
}

#[test]
fn extract_names_the_files_it_leaves_behind() {
    let folder = one_translation();
    succeeded(&folder.run(&["build", SOPOR, "-o", "sv.xzp"]));
    let data = fs::read(folder.join("sv.xzp")).unwrap();
    let mut files = package::read("sv.xzp", &data).unwrap();
    files.insert("notes.txt".to_string(), b"x".to_vec());
    folder.write("sv.xzp", &package::write("sv.xzp", &files).unwrap());

    let output = succeeded(&folder.run(&["extract", "sv.xzp", "-o", "again"]));

    assert!(
        output.contains("notes.txt") && output.contains("sv.xzp:"),
        "{output}"
    );
}

#[test]
fn publish_needs_at_least_one_translation() {
    let folder = Folder::new();
    english(&folder, "0.7");

    let error = failed(&folder.run(&["publish", "--output", "site", "--base-url", BASE]));

    assert!(error.contains("no translations"), "{error}");
    assert!(!folder.join("site").exists());
}

#[test]
fn publish_needs_a_web_address() {
    let folder = one_translation();

    for address in [
        "example.org/packs",
        "ftp://example.org",
        "https://",
        "http:///",
    ] {
        let error = failed(&folder.run(&["publish", "--output", "site", "--base-url", address]));
        assert!(error.contains("https://"), "{address}: {error}");
        assert!(!folder.join("site").exists(), "{address}");
    }
    succeeded(&folder.run(&[
        "publish",
        "--output",
        "site",
        "--base-url",
        "http://192.168.1.2:8000",
    ]));
}

#[test]
fn publish_leaves_only_the_finished_folder() {
    let folder = one_translation();
    fs::create_dir_all(folder.join("out/site")).unwrap();

    succeeded(&folder.run(&["publish", "--output", "out/site", "--base-url", BASE]));

    let beside: Vec<_> = fs::read_dir(folder.join("out"))
        .unwrap()
        .map(|entry| entry.unwrap().file_name())
        .collect();
    assert_eq!(beside, ["site"]);
    assert!(folder.join("out/site/list.ini").exists());
}

/// Publishes the translations of the repository itself and reads every pack back.
#[test]
fn the_translations_of_the_repository_are_published_as_written() {
    let translations = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../translations");
    let folder = Folder::new();

    succeeded(&folder.run(&[
        "--translations",
        translations.to_str().unwrap(),
        "publish",
        "--output",
        "site",
        "--base-url",
        BASE,
    ]));

    let read = |path: PathBuf| fs::read(&path).unwrap_or_else(|error| panic!("{path:?}: {error}"));
    let mut count = 0;
    for version in fs::read_dir(&translations).unwrap() {
        let version = version.unwrap().path();
        let english = xml::read("EN-US.xml", &read(version.join("EN-US.xml"))).unwrap();
        for entry in fs::read_dir(&version).unwrap() {
            let source = entry.unwrap().path();
            if !source.is_dir() {
                continue;
            }
            let label = format!(
                "{}/{}",
                version.file_name().unwrap().to_string_lossy(),
                source.file_name().unwrap().to_string_lossy()
            );
            let strings = xml::read(&label, &read(source.join("strings.xml"))).unwrap();
            let extension = pack::file_extension(&version.file_name().unwrap().to_string_lossy());
            let data = read(folder.join(&format!("site/{label}{extension}")));
            let found = pack::extract(&label, &data, Some(&english)).unwrap();

            assert_eq!(found.strings.len(), strings.len(), "{label}");
            for (name, value) in &strings {
                assert_eq!(&found.strings[name], value, "{label}: {name}");
            }
            count += 1;
        }
    }
    assert!(count > 0, "no translations in {translations:?}");
}

/// A translation of the three texts, with `Open` translated.
fn shared_source(translator: &str) -> Source {
    let mut strings = texts("0.7");
    strings[OPEN] = "\u{d6}ppna".to_string();
    Source {
        details: details("Swedish", translator, "0.7"),
        strings,
        flag: png(),
    }
}

fn shared(source: &Source, name: &str) -> String {
    share::write(source, &texts("0.7"), name).unwrap()
}

/// Runs `receive` on the text and returns the exit code and the report.
fn receive(folder: &Folder, text: &str) -> (i32, serde_json::Value) {
    folder.write("input.txt", text.as_bytes());
    let output = folder.run(&[
        "receive",
        "--input",
        "input.txt",
        "--translations",
        "translations",
        "--report",
        "report.json",
    ]);
    let code = output.status.code().unwrap();
    assert!(
        !said(&output.stderr).contains("panicked"),
        "{}",
        said(&output.stderr)
    );
    (
        code,
        serde_json::from_str(&folder.read("report.json")).unwrap(),
    )
}

fn messages(report: &serde_json::Value) -> String {
    report["messages"]
        .as_array()
        .unwrap()
        .iter()
        .map(|message| message["message"].as_str().unwrap())
        .collect::<Vec<_>>()
        .join("\n")
}

fn with_english() -> Folder {
    let folder = Folder::new();
    english(&folder, "0.7");
    folder
}

#[test]
fn receive_writes_a_new_translation() {
    let folder = with_english();
    let issue = format!(
        "### Translation\n\n```text\n{}```\n",
        shared(&shared_source("Sopor"), "sv-SE_Sopor")
    );

    let (code, report) = receive(&folder, &issue);

    assert_eq!(code, 0, "{report}");
    assert_eq!(report["ok"], true);
    assert_eq!(report["folder"], "sv-SE_Sopor");
    assert_eq!(report["version"], "0.7");
    assert_eq!(report["language"], "Swedish");
    assert_eq!(report["translator"], "Sopor");
    assert_eq!(report["status"], "new");
    assert_eq!(report["changedDetails"], serde_json::json!([]));
    assert_eq!(report["counts"]["texts"], 2);
    assert_eq!(report["counts"]["translated"], 1);
    assert_eq!(report["counts"]["percent"], 50);
    assert_eq!(report["counts"]["changed"], serde_json::Value::Null);
    assert_eq!(report["counts"]["errors"], 0);
    let strings = folder.read(&format!("{SOPOR}/strings.xml"));
    assert!(
        strings.contains("\u{d6}ppna") && !strings.contains('\r'),
        "{strings:?}"
    );
    succeeded(&folder.run(&["check", SOPOR]));
}

#[test]
fn receive_leaves_the_file_of_an_unchanged_translation_as_it_is() {
    let folder = with_english();
    let text = shared(&shared_source("Sopor"), "sv-SE_Sopor");
    let file = format!("{SOPOR}/strings.xml");
    receive(&folder, &text);
    let published = folder.read(&file);

    let (code, report) = receive(&folder, &text);

    assert_eq!(code, 0, "{report}");
    assert_eq!(report["counts"]["changed"], 0);
    assert_eq!(folder.read(&file), published);
}

#[test]
fn receive_tells_a_changed_translation_from_another_persons() {
    let folder = one_translation();
    let mut source = shared_source("Sopor");

    let (code, report) = receive(&folder, &shared(&source, "sv-SE_Sopor"));
    assert_eq!(code, 0, "{report}");
    assert_eq!(report["status"], "changed");
    assert_eq!(report["counts"]["changed"], 1);

    source.details.translator = "Nils".to_string();
    let (code, report) = receive(&folder, &shared(&source, "sv-SE_Sopor"));
    assert_eq!(code, 0, "{report}");
    assert_eq!(report["status"], "someoneElse");
    assert_eq!(report["publishedTranslator"], "Sopor");
}

#[test]
fn receive_names_the_details_that_differ_from_the_published_ones() {
    let folder = one_translation();
    let mut source = shared_source("Sopor");

    let (_, report) = receive(&folder, &shared(&source, "sv-SE_Sopor"));
    assert_eq!(report["changedDetails"], serde_json::json!([]), "{report}");

    fs::remove_dir_all(folder.join(SOPOR)).unwrap();
    translation(&folder, "0.7", "sv-SE_Sopor", "Swedish");
    // Another whole picture: an empty text chunk before the end chunk.
    let end = source.flag.split_off(source.flag.len() - 12);
    source.flag.extend(b"\0\0\0\0tEXt\x96\x42\xc5\x85");
    source.flag.extend(end);
    source.details.language = "Svenska".to_string();
    source.details.display_name = "Svenska".to_string();
    source.details.code = "sv-FI".to_string();
    source.details.credit = Some("S\u{f6}por".to_string());
    source.details.source = Some("https://example.org".to_string());
    let (code, report) = receive(&folder, &shared(&source, "sv-SE_Sopor"));

    assert_eq!(code, 0, "{report}");
    assert_eq!(
        report["changedDetails"],
        serde_json::json!([
            "flag",
            "language",
            "displayName",
            "code",
            "credit",
            "source"
        ])
    );
}

#[test]
fn receive_keeps_letters_and_spaces_of_other_languages_in_messages() {
    let folder = with_english();
    let mut source = shared_source("Sopor");
    source.details.language = "a\u{a0}b\u{3000}c\u{200c}d\u{200d}e\u{202e}f\u{2066}g".to_string();

    let (_, report) = receive(&folder, &shared(&source, "sv-SE_Sopor"));

    assert_eq!(
        report["language"],
        "a\u{a0}b\u{3000}c\u{200c}d\u{200d}e?f?g"
    );
}

#[test]
fn receive_keeps_the_order_of_a_published_translation() {
    let folder = one_translation();
    let reversed: Strings = texts("0.7").into_iter().rev().collect();
    folder.write(
        &format!("{SOPOR}/strings.xml"),
        xml::write(&reversed).as_bytes(),
    );

    let (code, report) = receive(&folder, &shared(&shared_source("Sopor"), "sv-SE_Sopor"));

    assert_eq!(code, 0, "{report}");
    let written = folder.read(&format!("{SOPOR}/strings.xml"));
    let names: Vec<String> = xml::read("strings.xml", written.as_bytes())
        .unwrap()
        .into_keys()
        .collect();
    assert_eq!(names, reversed.into_keys().collect::<Vec<_>>());
}

#[test]
fn receive_writes_nothing_when_there_is_an_error() {
    let folder = with_english();
    let mut source = shared_source("Sopor");
    source.strings.shift_remove(OPEN);

    let (code, report) = receive(&folder, &shared(&source, "sv-SE_Sopor"));

    assert_eq!(code, 1, "{report}");
    assert_eq!(report["ok"], false);
    assert_eq!(report["counts"]["errors"], 1);
    assert!(messages(&report).contains(OPEN), "{report}");
    assert!(!folder.join(SOPOR).exists());

    for text in [
        "",
        "no translation here",
        "-----BEGIN AURORA TRANSLATION 1-----",
    ] {
        let (code, report) = receive(&folder, text);
        assert_eq!(code, 1, "{report}");
        assert!(!messages(&report).is_empty(), "{report}");
    }
    let (code, report) = receive(&folder, &"x".repeat(2 * 1024 * 1024));
    assert_eq!(code, 1, "{report}");
}

#[test]
fn receive_refuses_a_version_without_english_texts() {
    let folder = Folder::new();
    english(&folder, "0.6");

    let (code, report) = receive(&folder, &shared(&shared_source("Sopor"), "sv-SE_Sopor"));

    assert_eq!(code, 1, "{report}");
    assert!(messages(&report).contains("0.7"), "{report}");
}

#[test]
fn receive_refuses_a_folder_that_differs_only_in_letter_case() {
    let folder = one_translation();
    let before = folder.read(&format!("{SOPOR}/strings.xml"));

    let (code, report) = receive(&folder, &shared(&shared_source("Sopor"), "sv-se_sopor"));

    assert_eq!(code, 1, "{report}");
    assert!(messages(&report).contains("sv-SE_Sopor"), "{report}");
    assert_eq!(folder.read(&format!("{SOPOR}/strings.xml")), before);
}

#[test]
fn receive_cleans_and_limits_its_messages() {
    let folder = with_english();
    let mut source = shared_source("Sopor");
    source.details.language = "`@name`\r\n".repeat(100);
    source.details.translator = "\u{e5}`\n".to_string();
    source
        .strings
        .extend((0..200).map(|number| (format!("X.{number}`"), "x".to_string())));

    let (code, report) = receive(&folder, &shared(&source, "sv-SE_Sopor"));

    assert_eq!(code, 1, "{report}");
    let listed = report["messages"].as_array().unwrap();
    assert!(listed.len() <= 30, "{}", listed.len());
    assert!(report["moreMessages"].as_u64().unwrap() > 100, "{report}");
    let mut strings = vec![&report["language"], &report["translator"]];
    strings.extend(listed.iter().map(|message| &message["message"]));
    for value in strings {
        let value = value.as_str().unwrap();
        assert!(value.chars().count() <= 400, "{value}");
        assert!(
            !value.contains(|character: char| character.is_control() || character == '`'),
            "{value:?}"
        );
    }
}

#[test]
fn receive_fails_without_a_report_when_the_input_cannot_be_read() {
    let folder = with_english();

    let output = folder.run(&[
        "receive",
        "--input",
        "missing.txt",
        "--report",
        "report.json",
    ]);

    assert_eq!(output.status.code(), Some(2), "{}", said(&output.stderr));
    assert!(!folder.join("report.json").exists());
}

/// A folder link, which on Windows is a junction since that needs no rights.
fn link_folder(target: &Path, link: &Path) {
    #[cfg(unix)]
    std::os::unix::fs::symlink(target, link).unwrap();
    #[cfg(windows)]
    {
        // mklink takes a forward slash for the start of a switch.
        let native = |path: &Path| path.components().collect::<PathBuf>();
        let made = Command::new("cmd")
            .args(["/C", "mklink", "/J"])
            .args([native(link), native(target)])
            .output()
            .unwrap();
        assert!(made.status.success(), "{}", said(&made.stderr));
    }
}

#[test]
fn receive_follows_no_links() {
    let folder = with_english();
    fs::create_dir(folder.join("elsewhere")).unwrap();
    link_folder(&folder.join("elsewhere"), &folder.join(SOPOR));
    folder.write(
        "input.txt",
        shared(&shared_source("Sopor"), "sv-SE_Sopor").as_bytes(),
    );

    let output = folder.run(&["receive", "--input", "input.txt", "--report", "report.json"]);

    assert_eq!(output.status.code(), Some(2), "{}", said(&output.stderr));
    assert_eq!(fs::read_dir(folder.join("elsewhere")).unwrap().count(), 0);
}

#[test]
fn receive_ignores_spaces_around_a_translators_name() {
    let folder = one_translation();
    let source = shared_source(" Sopor ");

    let (code, report) = receive(&folder, &shared(&source, "sv-SE_Sopor"));

    assert_eq!(code, 0, "{report}");
    assert_eq!(report["status"], "changed", "{report}");
}

/// Five translations of 0.7: all keep the title in English, and one translates `Open`.
fn five_translations() -> Folder {
    let folder = one_translation();
    for name in ["sv-SE_Ada", "sv-SE_Bo", "sv-SE_Cy", "sv-SE_Di"] {
        translation(&folder, "0.7", name, "Swedish");
    }
    let mut changed = texts("0.7");
    changed[OPEN] = "\u{d6}ppna".to_string();
    folder.write(
        &format!("{SOPOR}/strings.xml"),
        xml::write(&changed).as_bytes(),
    );
    folder
}

#[test]
fn check_says_how_much_of_each_translation_is_done() {
    let folder = one_translation();
    let output = succeeded(&folder.run(&["check", SOPOR]));
    assert!(
        output.contains("0.7/sv-SE_Sopor: 0 of 2 translated (0%)"),
        "{output}"
    );

    // With five translations, what most of them keep in English counts.
    let folder = five_translations();
    for arguments in [["check", SOPOR], ["check", "--all"]] {
        let output = succeeded(&folder.run(&arguments));
        assert!(
            output.contains("0.7/sv-SE_Sopor: 2 of 2 translated (100%)"),
            "{output}"
        );
    }
}

#[test]
fn publish_writes_what_is_usually_the_same_and_how_much_is_done() {
    let folder = five_translations();

    succeeded(&folder.run(&["publish", "--output", "site", "--base-url", BASE]));

    let web: serde_json::Value =
        serde_json::from_str(&folder.read("site/translations.json")).unwrap();
    // Four of the five keep "Open" too.
    assert_eq!(web["usuallySame"]["0.7"], serde_json::json!([TITLE, OPEN]));
    let list = ini(&folder.read("site/0.7.ini"));
    assert!(list.iter().all(|(_, values)| values["translated"] == "100"));
}

#[test]
fn receive_counts_and_writes_the_marks() {
    let folder = one_translation();
    let mut source = shared_source("Sopor");
    source.details.same_as_english = [TITLE, "DynamicStrings.GONE", OPEN]
        .map(str::to_string)
        .to_vec();

    let (code, report) = receive(&folder, &shared(&source, "sv-SE_Sopor"));

    assert_eq!(code, 0, "{report}");
    assert_eq!(report["counts"]["translated"], 2);
    assert_eq!(report["counts"]["percent"], 100);
    assert_eq!(
        report["changedDetails"],
        serde_json::json!(["sameAsEnglish"])
    );
    assert!(
        messages(&report).contains("DynamicStrings.GONE"),
        "{report}"
    );
    // Only the marks that say something are written.
    let written: serde_json::Value =
        serde_json::from_str(&folder.read(&format!("{SOPOR}/details.json"))).unwrap();
    assert_eq!(written["sameAsEnglish"], serde_json::json!([TITLE]));
    let output = succeeded(&folder.run(&["check", SOPOR]));
    assert!(output.contains("2 of 2 translated (100%)"), "{output}");
}

/// English and one translation for 0.2, which needs the texts that hold its details.
fn loose_translation(folder: &Folder) {
    let texts = |id: &str, name: &str| {
        strings(&[
            ("DynamicStrings.IDS_LOCALE_ID", id),
            ("DynamicStrings.IDS_LOCALE_TEXT", name),
            ("DynamicStrings.IDS_LOCALE_TRANSLATIONBY", " "),
            (VERSION_TEXT, "0.2"),
        ])
    };
    folder.write(
        "translations/0.2/EN-US.xml",
        xml::write(&texts("EN-US", "English")).as_bytes(),
    );
    let path = "translations/0.2/sv-SE_Sopor";
    folder.write(
        &format!("{path}/strings.xml"),
        xml::write(&texts("sv-SE", "svenska (Sverige)")).as_bytes(),
    );
    let details = serde_json::to_vec(&details("Swedish", "Sopor", "0.2")).unwrap();
    folder.write(&format!("{path}/details.json"), &details);
    folder.write(&format!("{path}/flag.png"), &png());
}

#[test]
fn a_0_2_translation_is_built_as_a_zip_and_taken_apart_again() {
    let folder = Folder::new();
    loose_translation(&folder);
    let source = "translations/0.2/sv-SE_Sopor";
    succeeded(&folder.run(&["build", source, "-o", "sv.zip"]));

    let output = succeeded(&folder.run(&["extract", "sv.zip", "-o", "again"]));

    assert!(output.contains("translator"), "{output}");
    // These versions show no flags, so none is asked for.
    assert!(!output.contains("flag.png"), "{output}");
    assert!(!folder.join("again/flag.png").exists());
    assert_eq!(
        folder.read("again/strings.xml"),
        folder.read(&format!("{source}/strings.xml"))
    );
}

#[test]
fn publish_lists_only_packs_for_the_console() {
    let folder = one_translation();
    loose_translation(&folder);

    succeeded(&folder.run(&["publish", "--output", "site", "--base-url", BASE]));

    assert!(folder.join("site/0.2/sv-SE_Sopor.zip").is_file());
    assert!(folder.join("site/0.2/EN-US.xml").is_file());
    assert!(!folder.join("site/0.2.ini").exists());
    assert!(!folder.read("site/list.ini").contains("0.2"));
    let web: serde_json::Value =
        serde_json::from_str(&folder.read("site/translations.json")).unwrap();
    let files: Vec<&str> = web["translations"]
        .as_array()
        .unwrap()
        .iter()
        .map(|entry| entry["file"].as_str().unwrap())
        .collect();
    assert_eq!(files, ["sv-SE_Sopor.zip", "sv-SE_Sopor.xzp"]);
}

#[test]
fn extract_opens_an_xml_file_and_takes_the_flag_from_another_translation() {
    let folder = one_translation();
    folder.write("old/SV.xml", xml::write(&texts("0.7")).as_bytes());

    let output = succeeded(&folder.run(&["extract", "old/SV.xml", "-o", "again"]));

    // The XML names no language, so there is no flag to choose.
    assert!(output.contains("no usable flag"), "{output}");
    folder.write(
        "old/language.dat",
        br#"{"displayname":"Svenska","languagecode":"sv-SE","translator":"Sopor","version":"0.7"}"#,
    );
    let files = SourceZip {
        strings: xml::write(&texts("0.7")).into_bytes(),
        details: Some(serde_json::to_vec(&details("Swedish", "Sopor", "0.7")).unwrap()),
        flag: None,
    };
    folder.write("old/sources.zip", &source_zip::write(&files).unwrap());

    let output = succeeded(&folder.run(&["extract", "old/sources.zip", "-o", "zipped"]));

    assert!(output.contains("0.7/sv-SE_Sopor"), "{output}");
    assert!(folder.join("zipped/flag.png").is_file());
}

#[test]
fn extract_says_to_unpack_a_rar_file_first() {
    let folder = one_translation();
    folder.write("old.rar", b"Rar!\x1a\x07\x00");

    let error = failed(&folder.run(&["extract", "old.rar", "-o", "again"]));

    assert!(error.contains("unpack"), "{error}");
}

#[test]
fn the_ending_of_the_output_says_what_is_built() {
    let folder = one_translation();
    loose_translation(&folder);
    let loose = "translations/0.2/sv-SE_Sopor";

    succeeded(&folder.run(&["build", loose, "-o", "AuroraLang[SV-SE].xus"]));
    let table = fs::read(folder.join("AuroraLang[SV-SE].xus")).unwrap();
    assert!(table.starts_with(b"XUIS"));

    for (source, output, wanted) in [
        (loose, "sv.xzp", ".xus"),
        (SOPOR, "sv.zip", ".xzp"),
        (SOPOR, "sv.xus", ".xzp"),
    ] {
        let error = failed(&folder.run(&["build", source, "-o", output]));
        assert!(error.contains(wanted), "{error}");
        assert!(!folder.join(output).exists());
    }
}

#[test]
fn upgrade_copies_a_translation_to_a_newer_version() {
    let folder = one_translation();
    english(&folder, "0.6");
    translation(&folder, "0.6", "sv-SE_Sopor", "Swedish");
    let old = "translations/0.6/sv-SE_Sopor";
    let before = fs::read(folder.join(old).join("strings.xml")).unwrap();

    let output = succeeded(&folder.run(&["upgrade", old, "--to", "0.7", "-o", "filled"]));

    assert!(output.contains("already a translation"), "{output}");
    assert!(output.contains("Carried over: "), "{output}");
    assert!(folder.join("filled/strings.xml").is_file());
    assert_eq!(
        fs::read(folder.join(old).join("strings.xml")).unwrap(),
        before
    );

    let output =
        succeeded(&folder.run(&["upgrade", old, "--to", "0.7", "-o", "copy", "--separate"]));
    assert!(output.contains("separate copy"), "{output}");

    let error = failed(&folder.run(&["upgrade", SOPOR, "--to", "0.6", "-o", "back"]));
    assert!(error.contains("newer"), "{error}");
}
