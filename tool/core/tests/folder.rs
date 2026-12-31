//! Folder names that would not work as a file or folder somewhere.

use aurora_lang::{Details, Source, Strings, check};

/// What `check::run` says about the folder name.
fn folder_complaints(folder: &str) -> Vec<String> {
    let source = Source {
        details: Details {
            language: "Swedish".to_string(),
            display_name: "svenska".to_string(),
            code: "sv-SE".to_string(),
            translator: "Sopor".to_string(),
            credit: None,
            version: "0.7".to_string(),
            source: None,
            same_as_english: Vec::new(),
        },
        strings: Strings::new(),
        flag: Vec::new(),
    };
    check::run(&source, &Strings::new(), folder, "0.7")
        .into_iter()
        .map(|problem| problem.message)
        .filter(|message| message.contains("folder name"))
        .collect()
}

#[test]
fn names_that_windows_or_the_repository_cannot_use_are_refused() {
    let refused = [
        ".sv-SE",
        "sv-SE.",
        "CON",
        "con",
        "Prn",
        "aux.txt",
        "NUL.tar.gz",
        "COM1",
        "com9.x",
        "LPT1",
        "lpt9",
        "sv-SE.xml",
        "sv-SE.XML",
    ];
    for folder in refused {
        assert!(!folder_complaints(folder).is_empty(), "{folder}");
    }
}

#[test]
fn names_that_only_look_like_those_are_allowed() {
    let allowed = [
        "sv-SE_Sopor",
        "CONNY",
        "sv-CON",
        "COM0",
        "COM10",
        "LPT",
        "xml",
        "a.xmlb",
    ];
    for folder in allowed {
        assert!(folder_complaints(folder).is_empty(), "{folder}");
    }
}
