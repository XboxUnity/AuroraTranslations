//! Reading and writing files, with errors that name them.

use std::fs;
use std::path::{Path, PathBuf};

pub fn read(path: &Path) -> Result<Vec<u8>, String> {
    fs::read(path).map_err(|error| cannot_read(path, &error))
}

/// The paths in a folder, in name order. Files that operating systems add on their own are
/// left out.
pub fn list(folder: &Path) -> Result<Vec<PathBuf>, String> {
    const SYSTEM_FILES: [&str; 3] = [".DS_Store", "Thumbs.db", "desktop.ini"];

    let mut paths = Vec::new();
    for entry in fs::read_dir(folder).map_err(|error| cannot_read(folder, &error))? {
        let path = entry.map_err(|error| cannot_read(folder, &error))?.path();
        if !SYSTEM_FILES.contains(&name_of(&path).as_str()) {
            paths.push(path);
        }
    }
    paths.sort();
    Ok(paths)
}

/// The last part of a path, or nothing for a path without one.
pub fn name_of(path: &Path) -> String {
    path.file_name()
        .map(|name| name.to_string_lossy().into_owned())
        .unwrap_or_default()
}

/// Writes a file, making the folders it needs.
pub fn write(path: &Path, data: &[u8]) -> Result<(), String> {
    let cannot_write =
        |error: std::io::Error| format!("{}: cannot be written ({error})", path.display());
    if let Some(folder) = path
        .parent()
        .filter(|folder| !folder.as_os_str().is_empty())
    {
        fs::create_dir_all(folder).map_err(cannot_write)?;
    }
    fs::write(path, data).map_err(cannot_write)
}

/// Refuses a folder that holds anything, so nothing is overwritten or mixed with old files.
pub fn require_new_or_empty(folder: &Path) -> Result<(), String> {
    let exists = folder
        .try_exists()
        .map_err(|error| cannot_read(folder, &error))?;
    if !exists {
        return Ok(());
    }
    let mut entries = fs::read_dir(folder).map_err(|error| cannot_read(folder, &error))?;
    if entries.next().is_some() {
        return Err(format!(
            "{}: the folder is not empty, so choose a new or empty folder",
            folder.display()
        ));
    }
    Ok(())
}

fn cannot_read(path: &Path, error: &std::io::Error) -> String {
    format!("{}: cannot be read ({error})", path.display())
}
