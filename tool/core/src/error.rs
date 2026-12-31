/// Everything that can go wrong, worded for translators.
#[derive(Debug, thiserror::Error)]
pub enum Error {
    #[error("{file}: this is not a language pack or it is damaged ({reason})")]
    BadPackage { file: String, reason: String },
    #[error("{file}: the text table is damaged ({reason})")]
    BadTable { file: String, reason: String },
    #[error("{file}: the texts cannot be read ({reason})")]
    BadXml { file: String, reason: String },
    #[error("{file}: the text \"{name}\" is there twice")]
    DuplicateText { file: String, name: String },
    #[error("{file}: the details cannot be read ({reason})")]
    BadDetails { file: String, reason: String },
    #[error("the pack has no {0}")]
    MissingFile(&'static str),
    #[error(
        "this pack stores its main texts without names, and the English texts for version {version} do not fit it ({reason})"
    )]
    NamelessTexts { version: String, reason: String },
    #[error(
        "{file}: the table {table} stores its texts without names, which only the main table may do, so this pack cannot be opened"
    )]
    NamelessTable { file: String, table: String },
    #[error("{name}: too long to store ({reason})")]
    TooLong { name: String, reason: String },
    #[error(
        "there is no translation in this text, so copy all of it from the translation page, with the BEGIN and END lines"
    )]
    NoSharedBlock,
    #[error(
        "the shared translation is cut off before its END line, so copy it again from the translation page"
    )]
    SharedCutOff,
    #[error(
        "the shared translation was changed or damaged on the way, so copy it again from the translation page"
    )]
    SharedDamaged,
    #[error("there is more than one shared translation here, so keep only one of them")]
    TwoSharedBlocks,
    #[error(
        "the shared translation is in a newer format than this tool can read, so the tool has to be updated first"
    )]
    NewerSharedFormat,
    #[error(
        "the shared translation cannot be read, so copy it again from the translation page ({reason})"
    )]
    SharedUnreadable { reason: String },
    #[error(
        "the shared translation was made with other English texts than the current ones, so open it on the translation page again and share it again"
    )]
    OtherEnglish,
    #[error("the shared translation has a folder name that cannot be used. {reason}")]
    UnsafeFolder { reason: String },
    #[error(
        "the shared translation has a version that cannot be used, it has to be a number such as 0.7"
    )]
    UnsafeVersion,
    #[error("the text \"{name}\" cannot be shared, since {reason}")]
    BadSharedText { name: String, reason: &'static str },
    #[error("there are no texts in this translation, so there is nothing to share")]
    NoSharedTexts,
    #[error("the shared translation: {what} is too large, at most {limit} is allowed")]
    SharedTooBig { what: String, limit: String },
    #[error("{file}: this zip file cannot be opened, since {reason}")]
    BadZip { file: String, reason: String },
    #[error("{file}: there is no strings.xml in it")]
    NoStringsInZip { file: String },
    #[error("{file}: there is more than one {name} in it ({first} and {second}), so keep only one")]
    TwoInZip {
        file: String,
        name: &'static str,
        first: String,
        second: String,
    },
    #[error(
        "{name}: Aurora {version} fills in the values in the order of the English and cannot read numbers in placeholders, so write them in the order of the English"
    )]
    PlaceholderOrder { name: String, version: String },
    #[error("{file}: a .rar file cannot be read here, so unpack it first and open what is in it")]
    Rar { file: String },
    #[error(
        "{file}: this is not a translation that can be opened, such as an .xzp pack, an .xus file, an .xml file or a .zip with one of these"
    )]
    NotOpenable { file: String },
    #[error("{file}: there is no translation in this zip file")]
    NothingInZip { file: String },
    #[error("{file}: it does not say which Aurora version it is for, so choose one")]
    VersionNeeded { file: String },
    #[error("Aurora {version} only loads an .xzp pack, so there is no plain .xus file for it")]
    NoPlainTable { version: String },
    #[error(
        "a translation can only be upgraded to a newer Aurora version, and {new} is not newer than {old}"
    )]
    NotNewer { old: String, new: String },
    #[error("the source files are too large for a zip file")]
    TooLargeForZip,
    #[error("{file}: there is no language file such as AuroraLang[SV-SE].xus in this zip file")]
    NoTableInZip { file: String },
    #[error(
        "{file}: this is not a language file of Aurora 0.1 or 0.2, so if it came out of an .xzp pack, open the pack itself"
    )]
    NotLooseTable { file: String },
    #[error(
        "Aurora {version} only loads the language that the console is set to, so it would never load the code \"{code}\". It can load: {codes}"
    )]
    UnknownConsoleLanguage {
        code: String,
        version: String,
        codes: String,
    },
}

impl Error {
    /// The message for an error about an opened pack. Those about a part the pack lacks do
    /// not name the pack by themselves.
    pub fn for_pack(&self, file: &str) -> String {
        match self {
            Self::MissingFile(_) | Self::NamelessTexts { .. } => format!("{file}: {self}"),
            _ => self.to_string(),
        }
    }
}

pub type Result<T> = std::result::Result<T, Error>;
