use aurora_lang::source_zip::{self, SourceZip};

const STRINGS: &[u8] =
    b"<root>\n<data name=\"A.one\"><value>ett ett ett ett ett ett ett ett</value></data>\n</root>\n";
const DETAILS: &[u8] = b"{\n  \"language\": \"Swedish\"\n}\n";
const FLAG: &[u8] = b"PNG flag bytes";
const NAME: &str = "sv-SE_Sopor.zip";
/// Where the central directory keeps a file's checksum, size and flags, from its signature.
const CENTRAL_FLAGS: usize = 8;
const CENTRAL_CHECKSUM: usize = 16;
const CENTRAL_SIZE: usize = 24;

fn source() -> SourceZip {
    SourceZip {
        strings: STRINGS.to_vec(),
        details: Some(DETAILS.to_vec()),
        flag: Some(FLAG.to_vec()),
    }
}

fn refusal(data: &[u8]) -> String {
    source_zip::read(NAME, data).unwrap_err().to_string()
}

/// Where the first entry of the central directory starts.
fn central(zip: &[u8]) -> usize {
    zip.windows(4)
        .position(|window| window == b"PK\x01\x02")
        .unwrap()
}

#[test]
fn what_is_written_is_read_back_and_is_the_same_every_time() {
    let zip = source_zip::write(&source()).unwrap();
    assert_eq!(source_zip::read(NAME, &zip).unwrap(), source());
    assert_eq!(source_zip::write(&source()).unwrap(), zip);

    let without_flag = SourceZip {
        flag: None,
        ..source()
    };
    let zip = source_zip::write(&without_flag).unwrap();
    assert_eq!(source_zip::read(NAME, &zip).unwrap(), without_flag);
}

#[test]
fn zips_made_by_other_tools_open() {
    for (tool, zip) in [
        ("Python", &include_bytes!("data/zip/python.zip")[..]),
        (
            "Compress-Archive",
            include_bytes!("data/zip/compress-archive.zip"),
        ),
        ("Windows Explorer", include_bytes!("data/zip/explorer.zip")),
    ] {
        assert_eq!(source_zip::read(NAME, zip).unwrap(), source(), "{tool}");
    }
}

#[test]
fn a_cut_off_or_damaged_file_is_refused_and_never_panics() {
    let zip = source_zip::write(&source()).unwrap();
    for length in 0..zip.len() {
        assert!(source_zip::read(NAME, &zip[..length]).is_err(), "{length}");
    }
    for index in 0..zip.len() {
        let mut damaged = zip.clone();
        damaged[index] ^= 0xff;
        // Some bytes, such as a time, say nothing about what comes out.
        if let Ok(read) = source_zip::read(NAME, &damaged) {
            assert_eq!(read, source(), "{index}");
        }
    }
    assert!(refusal(b"not a zip").starts_with("sv-SE_Sopor.zip: "));
}

#[test]
fn a_wrong_checksum_is_refused() {
    let mut zip = source_zip::write(&source()).unwrap();
    let at = central(&zip) + CENTRAL_CHECKSUM;
    zip[at] ^= 1;
    assert!(refusal(&zip).contains("checksum"), "{}", refusal(&zip));
}

#[test]
fn a_file_that_unpacks_to_too_much_is_refused_whatever_its_size_says() {
    let bomb = SourceZip {
        strings: vec![b' '; 8 * 1024 * 1024],
        details: None,
        flag: None,
    };
    let mut zip = source_zip::write(&bomb).unwrap();
    assert!(refusal(&zip).contains("too large"), "{}", refusal(&zip));
    let at = central(&zip) + CENTRAL_SIZE;
    zip[at..at + 4].copy_from_slice(&1u32.to_le_bytes());
    assert!(refusal(&zip).contains("too large"), "{}", refusal(&zip));
}

#[test]
fn encryption_and_zip64_are_named() {
    let mut zip = source_zip::write(&source()).unwrap();
    let at = central(&zip) + CENTRAL_FLAGS;
    zip[at] |= 1;
    assert!(refusal(&zip).contains("password"), "{}", refusal(&zip));

    let mut zip = source_zip::write(&source()).unwrap();
    let at = central(&zip) + CENTRAL_SIZE;
    zip[at..at + 4].copy_from_slice(&u32::MAX.to_le_bytes());
    assert!(refusal(&zip).contains("zip64"), "{}", refusal(&zip));
}

#[test]
fn there_has_to_be_exactly_one_strings_file() {
    let none = include_bytes!("data/zip/no-strings.zip");
    assert_eq!(
        refusal(none),
        "sv-SE_Sopor.zip: there is no strings.xml in it"
    );
    let two = include_bytes!("data/zip/two-strings.zip");
    assert_eq!(
        refusal(two),
        "sv-SE_Sopor.zip: there is more than one strings.xml in it (a/strings.xml and b/strings.xml), so keep only one"
    );
}
