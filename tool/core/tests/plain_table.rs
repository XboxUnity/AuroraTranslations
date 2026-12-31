//! The `.xus` file that Aurora 0.1 and 0.2 load, compared with the released ones.

use std::fs;
use std::path::{Path, PathBuf};

use aurora_lang::{Details, Error, Source, Strings, pack, xml};

/// The released files that had a mistake, which the translation in the repository has not.
const CORRECTED: [(&str, &str); 2] = [("0.1", "FR-FR"), ("0.1", "IT-IT")];

fn translations(version: &str) -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../translations")
        .join(version)
}

fn read_strings(path: &Path) -> Strings {
    let data = fs::read(path).unwrap_or_else(|error| panic!("{}: {error}", path.display()));
    xml::read("strings.xml", &data).unwrap_or_else(|error| panic!("{error}"))
}

fn source(folder: &Path) -> Source {
    let details = fs::read(folder.join("details.json")).unwrap();
    let details: Details = serde_json::from_slice(&details).unwrap();
    Source {
        details,
        strings: read_strings(&folder.join("strings.xml")),
        flag: Vec::new(),
    }
}

#[test]
fn the_plain_file_is_the_released_one() {
    let source = source(&translations("0.2").join("sv-SE_Swizzy"));

    let table = pack::build_table(&source).unwrap();

    assert!(table == include_bytes!("data/released-0.2-sv-SE.xus"));
    assert_eq!(
        pack::table_file_name(&source.details.code, "0.2").unwrap(),
        "AuroraLang[SV-SE].xus"
    );
}

#[test]
fn there_is_no_plain_file_from_0_3_on() {
    let source = source(&translations("0.3").join("sv-SE_Swizzy"));

    let error = pack::build_table(&source).unwrap_err();

    assert!(matches!(error, Error::NoPlainTable { .. }), "{error}");
    assert!(error.to_string().contains(".xzp"), "{error}");
}

#[test]
#[ignore = "needs the released files, set AURORA_0_1 and AURORA_0_2 to their Media/Locales"]
fn every_released_file_is_built_byte_for_byte() {
    let mut compared = 0;
    for (version, variable) in [("0.1", "AURORA_0_1"), ("0.2", "AURORA_0_2")] {
        let released = std::env::var(variable).expect(variable);
        let built: Vec<Vec<u8>> = fs::read_dir(translations(version))
            .unwrap()
            .map(|entry| entry.unwrap().path())
            .filter(|path| path.is_dir())
            .map(|folder| pack::build_table(&source(&folder)).unwrap())
            .collect();
        for entry in fs::read_dir(&released).unwrap() {
            let code = entry.unwrap().file_name().to_string_lossy().into_owned();
            if code == "EN-US" || CORRECTED.contains(&(version, code.as_str())) {
                continue;
            }
            let file = format!("{released}/{code}/AuroraLang[{code}].xus");
            let data = fs::read(&file).unwrap_or_else(|error| panic!("{file}: {error}"));
            assert!(built.contains(&data), "{version} {code}: built differently");
            compared += 1;
        }
    }
    println!("{compared} released files are built byte for byte");
    assert_eq!(compared, 14);
}
