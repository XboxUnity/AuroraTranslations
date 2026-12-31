use aurora_lang::{Error, Files, package};

const FILE: &str = "sv-SE.xzp";

/// Name, offset and length of a file in a package built by a test.
type Entry<'a> = (&'a str, u32, u32);

const MAX_NAME_UNITS: usize = u8::MAX as usize;
const MAX_FILES: u16 = u16::MAX;
/// How much of a long name an error message repeats.
const SHOWN_NAME_CHARS: usize = 80;

// Where the parts of a package start.
const VERSION_AT: usize = 4;
const SIZE_AT: usize = 8;
const FLAGS_AT: usize = 12;
const TABLE_SIZE_AT: usize = 16;
const COUNT_AT: usize = 20;
const HEADER_SIZE: usize = 22;
// Where the parts of the first entry of `TWO_FILES` start.
const FIRST_LENGTH_AT: usize = HEADER_SIZE;
const FIRST_OFFSET_AT: usize = 26;
const FIRST_NAME_LENGTH_AT: usize = 30;
const FIRST_NAME_AT: usize = 31;

/// The files "a.x" (bytes 1, 2) and "bé.y" (byte 3).
#[rustfmt::skip]
const TWO_FILES: &[u8] = &[
    b'X', b'U', b'I', b'Z', 0, 0, 0, 1, 0, 0, 0, 57, 0, 0, 0, 0, 0, 0, 0, 32, 0, 2,
    0, 0, 0, 2, 0, 0, 0, 0, 3, 0, b'a', 0, b'.', 0, b'x',
    0, 0, 0, 1, 0, 0, 0, 2, 4, 0, b'b', 0, 0xE9, 0, b'.', 0, b'y',
    1, 2, 3,
];

fn two_files() -> Files {
    Files::from([("a.x".to_owned(), vec![1, 2]), ("bé.y".to_owned(), vec![3])])
}

/// Checks that the package is refused and returns the reason given.
fn assert_damaged(bytes: &[u8]) -> String {
    match package::read(FILE, bytes) {
        Err(Error::BadPackage { file, reason }) if file == FILE => reason,
        result => panic!("{bytes:?} gave {result:?}"),
    }
}

/// A package with these entries over `contents`.
fn package_of(entries: &[Entry<'_>], contents: &[u8]) -> Vec<u8> {
    let mut table = Vec::new();
    for (name, offset, length) in entries {
        table.extend_from_slice(&length.to_be_bytes());
        table.extend_from_slice(&offset.to_be_bytes());
        table.push(name.encode_utf16().count() as u8);
        table.extend(name.encode_utf16().flat_map(u16::to_be_bytes));
    }
    let size = (HEADER_SIZE + table.len() + contents.len()) as u32;

    let mut bytes = b"XUIZ".to_vec();
    for field in [1, size, 0, table.len() as u32] {
        bytes.extend_from_slice(&field.to_be_bytes());
    }
    bytes.extend_from_slice(&(entries.len() as u16).to_be_bytes());
    bytes.extend_from_slice(&table);
    bytes.extend_from_slice(contents);
    bytes
}

/// `TWO_FILES` with the bytes at `position` replaced.
fn patched(position: usize, replacement: &[u8]) -> Vec<u8> {
    let mut bytes = TWO_FILES.to_vec();
    bytes[position..position + replacement.len()].copy_from_slice(replacement);
    bytes
}

#[test]
fn package_with_two_files() {
    assert_eq!(package::read(FILE, TWO_FILES).unwrap(), two_files());
    assert_eq!(package::write(FILE, &two_files()).unwrap(), TWO_FILES);
}

#[test]
fn case_and_characters_of_names_are_kept() {
    let files = Files::from([
        ("Aurora_Strings.xus".to_owned(), vec![0]),
        ("\u{1F600}.png".to_owned(), Vec::new()),
    ]);
    let bytes = package::write(FILE, &files).unwrap();
    assert_eq!(package::read(FILE, &bytes).unwrap(), files);
}

#[test]
fn flags_are_ignored() {
    let bytes = patched(FLAGS_AT, &[0xFF, 0xFF, 0xFF, 0xFF]);
    assert_eq!(package::read(FILE, &bytes).unwrap(), two_files());
}

#[test]
fn every_truncation_is_damage() {
    for length in 0..TWO_FILES.len() {
        assert_damaged(&TWO_FILES[..length]);
        // Also with a size field that agrees with the shorter file.
        if length >= HEADER_SIZE {
            let mut bytes = TWO_FILES[..length].to_vec();
            bytes[SIZE_AT..FLAGS_AT].copy_from_slice(&(length as u32).to_be_bytes());
            assert_damaged(&bytes);
        }
    }
}

#[test]
fn wrong_header_is_damage() {
    assert_damaged(&patched(0, b"XUIS"));
    assert_damaged(&patched(VERSION_AT, &2u32.to_be_bytes()));
    assert_damaged(&patched(SIZE_AT, &58u32.to_be_bytes()));
    assert_damaged(&patched(SIZE_AT, &56u32.to_be_bytes()));
    assert_damaged(&patched(SIZE_AT, &u32::MAX.to_be_bytes()));
}

#[test]
fn entries_that_do_not_fit_are_damage() {
    // An entry table that is larger than the file, too large and too small.
    for size in [u32::MAX, 36, 33, 31, 0] {
        assert_damaged(&patched(TABLE_SIZE_AT, &size.to_be_bytes()));
    }
    // More and fewer entries than the table holds.
    for count in [u16::MAX, 3, 1] {
        assert_damaged(&patched(COUNT_AT, &count.to_be_bytes()));
    }
    // Data that is longer than the file or starts past its end.
    assert_damaged(&patched(FIRST_LENGTH_AT, &4u32.to_be_bytes()));
    assert_damaged(&patched(FIRST_LENGTH_AT, &u32::MAX.to_be_bytes()));
    assert_damaged(&patched(FIRST_OFFSET_AT, &4u32.to_be_bytes()));
    assert_damaged(&patched(FIRST_OFFSET_AT, &u32::MAX.to_be_bytes()));
    // A name that is longer than the entry table.
    assert_damaged(&patched(FIRST_NAME_LENGTH_AT, &[u8::MAX]));
}

#[test]
fn files_must_share_out_the_data_exactly() {
    let cases: [(&str, &[Entry<'_>], usize); 6] = [
        ("overlapping", &[("a", 0, 2), ("b", 1, 2)], 3),
        ("the same range", &[("a", 0, 2), ("b", 0, 2)], 2),
        ("a gap", &[("a", 0, 1), ("b", 2, 1)], 3),
        ("data before the first file", &[("a", 1, 1)], 2),
        ("data after the last file", &[("a", 0, 1)], 2),
        (
            "an empty file inside another",
            &[("a", 0, 2), ("b", 1, 0)],
            2,
        ),
    ];
    for (case, entries, size) in cases {
        let bytes = package_of(entries, &vec![0; size]);
        let result = package::read(FILE, &bytes);
        assert!(
            matches!(&result, Err(Error::BadPackage { .. })),
            "{case}: {result:?}"
        );
    }
    assert_damaged(&package_of(&[], &[0]));
}

#[test]
fn files_in_another_order_than_their_data_are_read() {
    let bytes = package_of(&[("a", 1, 1), ("b", 0, 1)], &[2, 1]);
    let files = Files::from([("a".to_owned(), vec![1]), ("b".to_owned(), vec![2])]);
    assert_eq!(package::read(FILE, &bytes).unwrap(), files);
}

#[test]
fn empty_files_are_allowed() {
    let files = Files::from([
        ("a".to_owned(), Vec::new()),
        ("b".to_owned(), vec![1, 2]),
        ("c".to_owned(), Vec::new()),
    ]);
    let bytes = package_of(&[("a", 0, 0), ("b", 0, 2), ("c", 2, 0)], &[1, 2]);
    assert_eq!(package::read(FILE, &bytes).unwrap(), files);
    let written = package::write(FILE, &files).unwrap();
    assert_eq!(package::read(FILE, &written).unwrap(), files);
}

#[test]
fn two_entries_with_the_same_name_are_damage() {
    for names in [["a.png", "a.png"], ["icon.png", "Icon.PNG"], ["é", "É"]] {
        let bytes = package_of(&[(names[0], 0, 0), (names[1], 0, 0)], &[]);
        let reason = assert_damaged(&bytes);
        assert!(reason.contains(names[1]), "{reason}");
    }
}

#[test]
fn names_differing_only_in_case_are_not_written() {
    let files = Files::from([
        ("icon.png".to_owned(), Vec::new()),
        ("Icon.png".to_owned(), Vec::new()),
    ]);
    let result = package::write(FILE, &files);
    assert!(
        matches!(&result, Err(Error::BadPackage { file, .. }) if file == FILE),
        "{result:?}"
    );
}

#[test]
fn long_names_are_shortened_in_errors() {
    let name = "n".repeat(MAX_NAME_UNITS);
    let shown = format!("\"{}...\"", "n".repeat(SHOWN_NAME_CHARS));
    for entries in [
        // Twice the same name, and data that is not there.
        &[(name.as_str(), 0, 0), (name.as_str(), 0, 0)][..],
        &[(name.as_str(), 0, 1)][..],
    ] {
        let reason = assert_damaged(&package_of(entries, &[]));
        assert!(reason.contains(&shown), "{reason}");
    }
}

#[test]
fn broken_utf16_says_in_which_entry() {
    // A lone surrogate in the name of the first entry.
    let reason = assert_damaged(&patched(FIRST_NAME_AT, &[0xD8, 0x00]));
    assert!(
        reason.starts_with("the name of file number 1: "),
        "{reason}"
    );
}

fn assert_too_long(files: &Files, mention: &str) {
    let result = package::write(FILE, files);
    assert!(
        matches!(&result, Err(Error::TooLong { name, .. }) if name.contains(FILE) && name.contains(mention)),
        "expected TooLong mentioning {mention}, got {:?}",
        result.map(|bytes| bytes.len())
    );
}

#[test]
fn longest_file_name_is_written() {
    let files = Files::from([("n".repeat(MAX_NAME_UNITS), vec![1])]);
    let bytes = package::write(FILE, &files).unwrap();
    assert_eq!(package::read(FILE, &bytes).unwrap(), files);
}

#[test]
fn too_long_to_store() {
    assert_too_long(
        &Files::from([("n".repeat(MAX_NAME_UNITS + 1), Vec::new())]),
        "nnn",
    );
    // Characters of two units each, one unit more than fits.
    assert_too_long(
        &Files::from([("\u{1F600}".repeat(MAX_NAME_UNITS / 2 + 1), Vec::new())]),
        "\u{1F600}",
    );
    let crowded: Files = (0..=MAX_FILES)
        .map(|number| (number.to_string(), Vec::new()))
        .collect();
    assert_too_long(&crowded, FILE);
}
