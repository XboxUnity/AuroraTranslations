//! The INI lists that Language Pack Downloader reads.

use aurora_lang::Details;

/// Where the console keeps language packs.
const INSTALL_PATH: &str = "Game:\\Media\\Locales\\";
const LINE_END: &str = "\r\n";

/// `list.ini`: where the list of each version is. `base` ends with a slash.
pub fn versions(base: &str, names: &[&str]) -> String {
    let lines: Vec<String> = names
        .iter()
        .flat_map(|name| {
            [
                format!("[{name}]"),
                format!("url={base}{name}.ini"),
                format!("path={INSTALL_PATH}"),
            ]
        })
        .collect();
    lines.join(LINE_END) + LINE_END
}

/// `<version>.ini`: the packs of one version, in the order given by their folder names.
/// `translated` is the percent that is done.
pub fn packs(base: &str, version: &str, packs: &[(&str, &Details, usize)]) -> String {
    let lines: Vec<String> = packs
        .iter()
        .flat_map(|(folder, details, translated)| {
            [
                format!("[{folder}]"),
                format!("lang={}", details.language),
                format!("translator={}", details.translator),
                format!("name={folder}.xzp"),
                format!("url={base}{version}/{folder}.xzp"),
                format!("translated={translated}"),
            ]
        })
        .collect();
    lines.join(LINE_END) + LINE_END
}
