//! Reads what each kind of file holds.

use super::details_fields;
use super::found_file::FoundFile;
use super::item_kind::ItemKind;
use super::raw_contents::RawContents;
use crate::pack::{section_of, table_stem};
use crate::table::salvage;
use crate::{
    DETAILS_FILE, Error, FLAG_FILE, MAIN_SECTION, MAIN_TABLE, Result, package, xml_salvage,
};

pub(super) fn pack(item: &FoundFile) -> Result<RawContents> {
    let file = &item.name;
    let (files, notes) = package::salvage(file, &item.data)?;
    let find = |wanted: &str| {
        files
            .iter()
            .find(|(name, _)| name.eq_ignore_ascii_case(wanted))
            .map(|(_, content)| content.as_slice())
    };
    let mut read = RawContents {
        is_drawn: true,
        notes,
        ..RawContents::default()
    };
    read.fields = details_fields::of_pack(
        file,
        find(DETAILS_FILE),
        item.details.as_deref(),
        &mut read.notes,
    );
    read.flag = find(FLAG_FILE)
        .map(<[u8]>::to_vec)
        .or_else(|| item.flag.clone())
        .unwrap_or_default();

    let mut has_main = false;
    for (name, content) in &files {
        let Some(stem) = table_stem(name) else {
            let is_read =
                name.eq_ignore_ascii_case(DETAILS_FILE) || name.eq_ignore_ascii_case(FLAG_FILE);
            if !is_read {
                read.notes.push(format!(
                    "{file}: the file \"{name}\" in the pack is not carried over."
                ));
            }
            continue;
        };
        let label = format!("{file}: {name}");
        let is_main = name.eq_ignore_ascii_case(MAIN_TABLE);
        let found = section_of(file, name, stem)
            .and_then(|section| Ok((section, salvage(&label, content)?)));
        let (section, mut table) = match found {
            Ok(found) => found,
            Err(error) if is_main => return Err(error),
            Err(error) => {
                read.notes
                    .push(format!("{error}. This table was left out."));
                continue;
            }
        };
        read.notes.append(&mut table.notes);
        if table.table.has_names {
            read.named
                .extend(table.table.rows.into_iter().filter_map(|row| {
                    let row_name = row.name?;
                    Some((format!("{section}.{row_name}"), row.value))
                }));
        } else if section == MAIN_SECTION {
            read.declared = table.declared;
            read.nameless = table.table.rows.into_iter().map(|row| row.value).collect();
        } else {
            read.notes.push(format!(
                "{label}: this table stores its texts without names, so it was left out."
            ));
            continue;
        }
        has_main |= section == MAIN_SECTION;
    }
    if !has_main {
        return Err(Error::MissingFile(MAIN_TABLE));
    }
    Ok(read)
}

pub(super) fn table(item: &FoundFile) -> Result<RawContents> {
    let mut table = salvage(&item.name, &item.data)?;
    let mut read = RawContents {
        is_drawn: true,
        flag: item.flag.clone().unwrap_or_default(),
        notes: std::mem::take(&mut table.notes),
        ..RawContents::default()
    };
    if let Some(details) = item.details.as_deref() {
        read.fields = details_fields::of_pack(&item.name, None, Some(details), &mut read.notes);
    }
    if table.table.has_names {
        read.named
            .extend(table.table.rows.into_iter().filter_map(|row| {
                let row_name = row.name?;
                Some((format!("{MAIN_SECTION}.{row_name}"), row.value))
            }));
    } else {
        read.declared = table.declared;
        read.nameless = table.table.rows.into_iter().map(|row| row.value).collect();
    }
    Ok(read)
}

pub(super) fn xml(item: &FoundFile) -> Result<RawContents> {
    let (strings, notes) = xml_salvage::read(&item.name, &item.data)?;
    let mut read = RawContents {
        named: strings.into_iter().collect(),
        flag: item.flag.clone().unwrap_or_default(),
        notes,
        ..RawContents::default()
    };
    if let Some(details) = item.details.as_deref() {
        read.fields = if item.kind == ItemKind::Sources {
            details_fields::of_source(&item.name, details, &mut read.notes)
        } else {
            details_fields::of_pack(&item.name, None, Some(details), &mut read.notes)
        };
    }
    Ok(read)
}
