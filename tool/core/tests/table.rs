use aurora_lang::{Error, Row, Table, table};

const FILE: &str = "Aurora_Strings.xus";

const MAX_TEXT_UNITS: usize = u16::MAX as usize;
const MAX_ROWS: usize = u16::MAX as usize;

// Where the parts of a table start.
const VERSION_AT: usize = 4;
const FLAGS_AT: usize = 5;
const SIZE_AT: usize = 6;
const COUNT_AT: usize = 10;
const HEADER_SIZE: usize = 12;
// Where the parts of the first row of `NAMED` start.
const FIRST_TEXT_LENGTH_AT: usize = HEADER_SIZE;
const FIRST_TEXT_AT: usize = 14;
const FIRST_NAME_AT: usize = 20;
/// The length of `NAMED` up to the name of its second row.
const SECOND_NAME_LENGTH_AT: usize = 26;

#[rustfmt::skip]
const NAMED: &[u8] = &[
    b'X', b'U', b'I', b'S', 1, 0, 0, 0, 0, 32, 0, 2,
    0, 2, 0, b'H', 0, b'i', 0, 1, 0, b'A',
    0, 1, 0, b'o', 0, 2, 0, b'B', 0, b'b',
];

#[rustfmt::skip]
const NAMELESS: &[u8] = &[
    b'X', b'U', b'I', b'S', 1, 2, 0, 0, 0, 22, 0, 2,
    0, 2, 0, b'H', 0, b'i',
    0, 1, 0, b'o',
];

const EMPTY: &[u8] = &[b'X', b'U', b'I', b'S', 1, 0, 0, 0, 0, 12, 0, 0];

// "é" followed by U+1F600, which takes two UTF-16 units. The name is "ü".
#[rustfmt::skip]
const UNICODE: &[u8] = &[
    b'X', b'U', b'I', b'S', 1, 0, 0, 0, 0, 24, 0, 1,
    0, 3, 0x00, 0xE9, 0xD8, 0x3D, 0xDE, 0x00,
    0, 1, 0x00, 0xFC,
];

fn row(name: &str, value: &str) -> Row {
    Row {
        name: Some(name.to_owned()),
        value: value.to_owned(),
    }
}

fn nameless_row(value: &str) -> Row {
    Row {
        name: None,
        value: value.to_owned(),
    }
}

fn named_table() -> Table {
    Table {
        has_names: true,
        rows: vec![row("A", "Hi"), row("Bb", "o")],
    }
}

fn assert_both_ways(bytes: &[u8], expected: &Table) {
    assert_eq!(&table::read(FILE, bytes).unwrap(), expected);
    assert_eq!(table::write(FILE, expected).unwrap(), bytes);
}

/// Checks that the table is refused and returns the reason given.
fn assert_damaged(bytes: &[u8]) -> String {
    match table::read(FILE, bytes) {
        Err(Error::BadTable { file, reason }) if file == FILE => reason,
        result => panic!("{bytes:?} gave {result:?}"),
    }
}

fn assert_reason_starts(bytes: &[u8], start: &str) {
    let reason = assert_damaged(bytes);
    assert!(reason.starts_with(start), "\"{reason}\" for {bytes:?}");
}

/// `NAMED` with the bytes at `position` replaced.
fn patched(position: usize, replacement: &[u8]) -> Vec<u8> {
    let mut bytes = NAMED.to_vec();
    bytes[position..position + replacement.len()].copy_from_slice(replacement);
    bytes
}

/// The first `length` bytes of `valid`, with a size field that agrees.
fn cut(valid: &[u8], length: usize) -> Vec<u8> {
    let mut bytes = valid[..length].to_vec();
    bytes[SIZE_AT..COUNT_AT].copy_from_slice(&(length as u32).to_be_bytes());
    bytes
}

#[test]
fn table_with_names() {
    assert_both_ways(NAMED, &named_table());
}

#[test]
fn table_without_names() {
    let expected = Table {
        has_names: false,
        rows: vec![nameless_row("Hi"), nameless_row("o")],
    };
    assert_both_ways(NAMELESS, &expected);
}

#[test]
fn empty_table() {
    let expected = Table {
        has_names: true,
        rows: Vec::new(),
    };
    assert_both_ways(EMPTY, &expected);
}

#[test]
fn text_outside_ascii() {
    let expected = Table {
        has_names: true,
        rows: vec![row("ü", "é\u{1F600}")],
    };
    assert_both_ways(UNICODE, &expected);
}

#[test]
fn every_truncation_is_damage() {
    for valid in [NAMED, NAMELESS, EMPTY, UNICODE] {
        for length in 0..valid.len() {
            assert_damaged(&valid[..length]);
            if length >= HEADER_SIZE {
                assert_damaged(&cut(valid, length));
            }
        }
    }
}

#[test]
fn wrong_header_is_damage() {
    assert_damaged(&patched(0, b"XUIZ"));
    assert_damaged(&patched(VERSION_AT, &[2]));
    assert_damaged(&patched(SIZE_AT, &33u32.to_be_bytes()));
    assert_damaged(&patched(SIZE_AT, &31u32.to_be_bytes()));
    assert_damaged(&patched(SIZE_AT, &u32::MAX.to_be_bytes()));
}

#[test]
fn unknown_flags_are_damage() {
    for flags in [1, 3, 4, 0x80, u8::MAX] {
        assert_damaged(&patched(FLAGS_AT, &[flags]));
    }
}

#[test]
fn rows_that_do_not_fit_are_damage() {
    // More rows than there are, fewer rows than there are (bytes left over).
    assert_damaged(&patched(COUNT_AT, &3u16.to_be_bytes()));
    assert_damaged(&patched(COUNT_AT, &u16::MAX.to_be_bytes()));
    assert_damaged(&patched(COUNT_AT, &1u16.to_be_bytes()));
    // A text that points past the end.
    assert_damaged(&patched(FIRST_TEXT_LENGTH_AT, &u16::MAX.to_be_bytes()));
}

#[test]
fn a_table_that_ends_too_early_says_in_which_text() {
    assert_reason_starts(
        &patched(COUNT_AT, &3u16.to_be_bytes()),
        "text number 3: it ends too early",
    );
    assert_reason_starts(
        &patched(FIRST_TEXT_LENGTH_AT, &u16::MAX.to_be_bytes()),
        "text number 1: it ends too early",
    );
    assert_reason_starts(
        &cut(NAMED, SECOND_NAME_LENGTH_AT),
        "text number 2: its name: it ends too early",
    );
}

#[test]
fn broken_utf16_says_in_which_text() {
    // A lone surrogate in a text, whose name can still be read.
    assert_reason_starts(
        &patched(FIRST_TEXT_AT, &[0xD8, 0x00]),
        "text number 1 \"A\": it holds text that is not valid Unicode",
    );
    // And one in a name.
    assert_reason_starts(
        &patched(FIRST_NAME_AT, &[0xDC, 0x00]),
        "text number 1: its name: it holds text that is not valid Unicode",
    );
    let mut nameless = NAMELESS.to_vec();
    nameless[FIRST_TEXT_AT..FIRST_TEXT_AT + 2].copy_from_slice(&[0xD8, 0x00]);
    assert_reason_starts(
        &nameless,
        "text number 1: it holds text that is not valid Unicode",
    );
}

fn assert_too_long(table: &Table, mention: &str) {
    let result = table::write(FILE, table);
    assert!(
        matches!(&result, Err(Error::TooLong { name, .. }) if name.contains(FILE) && name.contains(mention)),
        "expected TooLong mentioning {mention}, got {:?}",
        result.map(|bytes| bytes.len())
    );
}

#[test]
fn longest_text_is_written() {
    let table = Table {
        has_names: true,
        rows: vec![row("A", &"x".repeat(MAX_TEXT_UNITS))],
    };
    let bytes = table::write(FILE, &table).unwrap();
    assert_eq!(table::read(FILE, &bytes).unwrap(), table);
}

#[test]
fn too_long_to_store() {
    let mut table = named_table();
    // Characters of two units each, one unit more than fits.
    table.rows[1].value = "\u{1F600}".repeat(MAX_TEXT_UNITS / 2 + 1);
    assert_too_long(&table, "Bb");

    let mut table = named_table();
    table.rows[0].name = Some("n".repeat(MAX_TEXT_UNITS + 1));
    assert_too_long(&table, "nnn");

    let nameless = Table {
        has_names: false,
        rows: vec![
            nameless_row("a"),
            nameless_row(&"x".repeat(MAX_TEXT_UNITS + 1)),
        ],
    };
    assert_too_long(&nameless, "text number 2");

    let crowded = Table {
        has_names: false,
        rows: vec![nameless_row(""); MAX_ROWS + 1],
    };
    assert_too_long(&crowded, FILE);
}

#[test]
fn names_must_agree_with_has_names() {
    let mut missing = named_table();
    missing.rows[1] = nameless_row("o");
    let mut extra = named_table();
    extra.has_names = false;
    for table in [missing, extra] {
        let result = table::write(FILE, &table);
        assert!(
            matches!(&result, Err(Error::BadTable { file, .. }) if file == FILE),
            "{result:?}"
        );
    }
}
