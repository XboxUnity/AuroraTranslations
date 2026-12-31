//! Checks reading and writing against packs that Aurora itself loads.

use std::fs;
use std::path::{Path, PathBuf};

use aurora_lang::{package, table};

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
        } else if has_extension(&path, "xzp") {
            packs.push(path);
        }
    }
}

fn has_extension(path: &Path, expected: &str) -> bool {
    path.extension()
        .is_some_and(|extension| extension.eq_ignore_ascii_case(expected))
}

#[test]
#[ignore = "needs real packs, set AURORA_PACKS"]
fn real_packs_are_written_as_they_were_read() {
    let folder = std::env::var_os("AURORA_PACKS").expect("set AURORA_PACKS to a folder of packs");
    let mut packs = Vec::new();
    find_packs(Path::new(&folder), &mut packs);
    packs.sort();
    assert!(!packs.is_empty(), "no .xzp found in AURORA_PACKS");

    for path in packs {
        let file = path.display().to_string();
        let data = fs::read(&path).unwrap_or_else(|error| panic!("{file}: {error}"));
        let files = package::read(&file, &data).unwrap_or_else(|error| panic!("{error}"));

        let mut tables = 0;
        let mut rows = 0;
        for (name, content) in &files {
            if !has_extension(Path::new(name), "xus") {
                continue;
            }
            let label = format!("{file}: {name}");
            let read = table::read(&label, content).unwrap_or_else(|error| panic!("{error}"));
            let written = table::write(&label, &read).unwrap_or_else(|error| panic!("{error}"));
            assert!(written == *content, "{label}: written differently");
            tables += 1;
            rows += read.rows.len();
        }

        let written = package::write(&file, &files).unwrap_or_else(|error| panic!("{error}"));
        let read_back = package::read(&file, &written).unwrap_or_else(|error| panic!("{error}"));
        assert!(read_back == files, "{file}: rewritten package differs");

        let identical = if written == data {
            "identical"
        } else {
            "same files, different bytes"
        };
        println!(
            "{file}: {} files, {tables} tables, {rows} texts, package {identical}",
            files.len()
        );
    }
}
