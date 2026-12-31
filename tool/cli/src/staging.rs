//! Fills a folder so that it is either complete or not there at all.

use std::fs;
use std::path::Path;

/// Lets `fill` write into a temporary folder next to `folder`, which then takes its name.
/// `folder` must be new or empty.
pub fn fill(folder: &Path, fill: impl FnOnce(&Path) -> Result<(), String>) -> Result<(), String> {
    let cannot_use = |reason: String| {
        format!(
            "{}: cannot be used as the output folder ({reason}), so choose a new folder",
            folder.display()
        )
    };
    // A full path has a parent and a name even when given as a single word.
    let target = std::path::absolute(folder).map_err(|error| cannot_use(error.to_string()))?;
    let (Some(parent), Some(name)) = (target.parent(), target.file_name()) else {
        return Err(cannot_use("it has no folder above it".to_string()));
    };
    let mut staging_name = name.to_os_string();
    staging_name.push(format!(".unfinished-{}", std::process::id()));
    let staging = parent.join(staging_name);
    fs::create_dir_all(parent)
        .and_then(|()| fs::create_dir(&staging))
        .map_err(|error| cannot_use(error.to_string()))?;

    let result = fill(&staging)
        .and_then(|()| replace(&staging, &target).map_err(|error| cannot_use(error.to_string())));
    result.map_err(|problem| match fs::remove_dir_all(&staging) {
        Ok(()) => problem,
        Err(error) => format!(
            "{problem}\n{}: this unfinished folder could not be removed ({error}), so delete it",
            staging.display()
        ),
    })
}

/// Gives the finished folder its name. Only an empty folder is removed to make room.
fn replace(staging: &Path, target: &Path) -> std::io::Result<()> {
    if target.try_exists()? {
        fs::remove_dir(target)?;
    }
    fs::rename(staging, target)
}

#[cfg(test)]
mod tests {
    use std::fs;

    use super::fill;

    #[test]
    fn a_failure_leaves_nothing_behind() {
        let parent =
            std::env::temp_dir().join(format!("aurora-lang-staging-{}", std::process::id()));
        fs::create_dir(&parent).unwrap();
        let folder = parent.join("site");

        let result = fill(&folder, |staging| {
            fs::create_dir_all(staging.join("0.7")).unwrap();
            fs::write(staging.join("0.7/a.xzp"), b"x").unwrap();
            Err("stopped".to_string())
        });

        let left = fs::read_dir(&parent).unwrap().count();
        fs::remove_dir_all(&parent).unwrap();
        assert_eq!(result, Err("stopped".to_string()));
        assert_eq!(left, 0);
    }
}
