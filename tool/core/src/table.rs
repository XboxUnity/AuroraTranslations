//! The `.xus` text tables inside a pack.

use crate::salvaged_table::SalvagedTable;
use crate::{Error, Result, Row};

const MAGIC: [u8; 4] = *b"XUIS";
const VERSION: u8 = 1;
const HEADER_SIZE: usize = 12;
/// The flag bit of a table whose rows have no names.
const NO_NAMES_FLAG: u8 = 0x02;
/// How much of a long name an error message repeats.
const SHOWN_NAME_CHARS: usize = 80;
/// The reason given for anything that is cut off.
pub(crate) const ENDS_EARLY: &str = "it ends too early";

/// A text table. `has_names` is false for the main texts of 0.6 packs.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Table {
    pub has_names: bool,
    pub rows: Vec<Row>,
}

/// Reads a table. `file` is only used in error messages.
pub fn read(file: &str, data: &[u8]) -> Result<Table> {
    parse(data).map_err(|reason| Error::BadTable {
        file: file.to_owned(),
        reason,
    })
}

/// Writes a table with its rows in the order given.
pub fn write(file: &str, table: &Table) -> Result<Vec<u8>> {
    let count = u16::try_from(table.rows.len()).map_err(|_| Error::TooLong {
        name: file.to_owned(),
        reason: format!(
            "it has {} texts and a table holds at most {}",
            table.rows.len(),
            u16::MAX
        ),
    })?;

    let mut body = Vec::new();
    for (index, row) in table.rows.iter().enumerate() {
        let number = index + 1;
        let label = match &row.name {
            Some(name) => format!("{file}: the text \"{}\"", shortened(name)),
            None => format!("{file}: text number {number}"),
        };
        match (&row.name, table.has_names) {
            (Some(name), true) => {
                push_text(&mut body, &label, &row.value)?;
                push_text(&mut body, &label, name)?;
            }
            (None, false) => push_text(&mut body, &label, &row.value)?,
            (None, true) => {
                return Err(Error::BadTable {
                    file: file.to_owned(),
                    reason: format!("text number {number} has no name"),
                });
            }
            (Some(name), false) => {
                return Err(Error::BadTable {
                    file: file.to_owned(),
                    reason: format!(
                        "the text \"{}\" has a name in a table without names",
                        shortened(name)
                    ),
                });
            }
        }
    }

    let size = u32::try_from(HEADER_SIZE + body.len()).map_err(|_| Error::TooLong {
        name: file.to_owned(),
        reason: format!("a table holds at most {} bytes", u32::MAX),
    })?;
    let flags = if table.has_names { 0 } else { NO_NAMES_FLAG };

    let mut data = Vec::new();
    data.extend_from_slice(&MAGIC);
    data.push(VERSION);
    data.push(flags);
    data.extend_from_slice(&size.to_be_bytes());
    data.extend_from_slice(&count.to_be_bytes());
    data.append(&mut body);
    Ok(data)
}

/// Reads what can be read of a table, damaged or not: the rows up to the first one that
/// cannot be told apart. Only something that is not a text table is refused.
pub(crate) fn salvage(file: &str, data: &[u8]) -> Result<SalvagedTable> {
    let refused = |reason: String| Error::BadTable {
        file: file.to_owned(),
        reason,
    };
    let ends_early = || refused(ENDS_EARLY.to_owned());
    if let Ok(table) = parse(data) {
        let declared = table.rows.len();
        return Ok(SalvagedTable {
            table,
            declared,
            notes: Vec::new(),
        });
    }

    let mut rest = data;
    if take(&mut rest).ok_or_else(ends_early)? != MAGIC {
        return Err(refused("it does not start like a text table".to_owned()));
    }
    let [_version, flags] = take(&mut rest).ok_or_else(ends_early)?;
    let _size: [u8; 4] = take(&mut rest).ok_or_else(ends_early)?;
    let count = u16::from_be_bytes(take(&mut rest).ok_or_else(ends_early)?);
    let has_names = flags & NO_NAMES_FLAG == 0;

    let mut rows = Vec::new();
    let mut lost_characters = 0;
    for _ in 0..count {
        let Some(value) = next_units(&mut rest) else {
            break;
        };
        let name = if has_names {
            let Some(name) = next_units(&mut rest) else {
                break;
            };
            let name = String::from_utf16_lossy(&units_of(name));
            let is_plausible = !name.is_empty()
                && !name.contains(|character: char| {
                    character.is_control() || character == char::REPLACEMENT_CHARACTER
                });
            if !is_plausible {
                continue;
            }
            Some(name)
        } else {
            None
        };
        let value = String::from_utf16_lossy(&units_of(value));
        lost_characters += usize::from(value.contains(char::REPLACEMENT_CHARACTER));
        rows.push(Row { name, value });
    }

    let declared = usize::from(count);
    let mut notes = vec![format!(
        "{file}: this table is damaged. {} of its {declared} texts could be read, check the last ones of them.",
        rows.len()
    )];
    if lost_characters > 0 {
        notes.push(format!(
            "{file}: {lost_characters} texts have characters that could not be read, shown as \u{fffd}."
        ));
    }
    Ok(SalvagedTable {
        table: Table { has_names, rows },
        declared,
        notes,
    })
}

/// The UTF-16 units of a text in a table.
fn units_of(bytes: &[u8]) -> Vec<u16> {
    let (pairs, _) = bytes.as_chunks::<2>();
    pairs.iter().map(|pair| u16::from_be_bytes(*pair)).collect()
}

/// Removes and returns the next `N` bytes, or `None` if there are fewer.
pub(crate) fn take<const N: usize>(rest: &mut &[u8]) -> Option<[u8; N]> {
    let (taken, left) = rest.split_first_chunk::<N>()?;
    *rest = left;
    Some(*taken)
}

/// Removes and returns the bytes of a string of `units` UTF-16 units.
pub(crate) fn take_units<'a>(rest: &mut &'a [u8], units: usize) -> Option<&'a [u8]> {
    let (bytes, left) = rest.split_at_checked(units * 2)?;
    *rest = left;
    Some(bytes)
}

/// Decodes UTF-16BE.
pub(crate) fn decode_utf16(bytes: &[u8]) -> std::result::Result<String, String> {
    let (pairs, _) = bytes.as_chunks::<2>();
    let units = pairs.iter().map(|pair| u16::from_be_bytes(*pair));
    char::decode_utf16(units)
        .collect::<std::result::Result<String, _>>()
        .map_err(|_| "it holds text that is not valid Unicode".to_owned())
}

/// The start of a name, short enough for an error message.
pub(crate) fn shortened(name: &str) -> String {
    match name.char_indices().nth(SHOWN_NAME_CHARS) {
        Some((end, _)) => format!("{}...", &name[..end]),
        None => name.to_owned(),
    }
}

fn parse(data: &[u8]) -> std::result::Result<Table, String> {
    let ends_early = || ENDS_EARLY.to_owned();
    let mut rest = data;
    if take(&mut rest).ok_or_else(ends_early)? != MAGIC {
        return Err("it does not start like a text table".to_owned());
    }
    let [version, flags] = take(&mut rest).ok_or_else(ends_early)?;
    if version != VERSION {
        return Err(format!("it has the unknown format version {version}"));
    }
    let size = u32::from_be_bytes(take(&mut rest).ok_or_else(ends_early)?);
    if usize::try_from(size) != Ok(data.len()) {
        return Err(format!(
            "it says it is {size} bytes long but it is {}",
            data.len()
        ));
    }
    let count = u16::from_be_bytes(take(&mut rest).ok_or_else(ends_early)?);
    if flags != 0 && flags != NO_NAMES_FLAG {
        return Err(format!("it has the unknown flags {flags}"));
    }
    let has_names = flags != NO_NAMES_FLAG;

    let mut rows = Vec::new();
    for number in 1..=count {
        rows.push(next_row(&mut rest, number, has_names)?);
    }
    if !rest.is_empty() {
        return Err(format!("{} bytes are left over at the end", rest.len()));
    }
    Ok(Table { has_names, rows })
}

/// Reads one row. An error says which one, with its name if that could be read.
fn next_row(rest: &mut &[u8], number: u16, has_names: bool) -> std::result::Result<Row, String> {
    let place = format!("text number {number}");
    // The name follows the value, so the value is decoded after the name is known.
    let value = next_units(rest).ok_or_else(|| format!("{place}: {ENDS_EARLY}"))?;
    let name = if has_names {
        let name = next_units(rest)
            .ok_or_else(|| ENDS_EARLY.to_owned())
            .and_then(decode_utf16)
            .map_err(|reason| format!("{place}: its name: {reason}"))?;
        Some(name)
    } else {
        None
    };
    let value = decode_utf16(value).map_err(|reason| match &name {
        Some(name) => format!("{place} \"{}\": {reason}", shortened(name)),
        None => format!("{place}: {reason}"),
    })?;
    Ok(Row { name, value })
}

/// Reads the bytes of a text that starts with its length.
fn next_units<'a>(rest: &mut &'a [u8]) -> Option<&'a [u8]> {
    let units = take(rest)?;
    take_units(rest, usize::from(u16::from_be_bytes(units)))
}

/// Appends a text preceded by its length. `label` says which text it is in an error.
fn push_text(body: &mut Vec<u8>, label: &str, text: &str) -> Result<()> {
    let units = text.encode_utf16().count();
    let length = u16::try_from(units).map_err(|_| Error::TooLong {
        name: label.to_owned(),
        reason: format!(
            "it is {units} characters long and the limit is {}",
            u16::MAX
        ),
    })?;
    body.extend_from_slice(&length.to_be_bytes());
    body.extend(text.encode_utf16().flat_map(u16::to_be_bytes));
    Ok(())
}
