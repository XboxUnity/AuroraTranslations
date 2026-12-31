use std::path::PathBuf;

use clap::Subcommand;

#[derive(Subcommand)]
pub enum Command {
    /// Turn a translation folder into a language pack
    Build {
        /// The translation folder, such as translations/0.7/sv-SE_Sopor
        folder: PathBuf,
        /// The .xzp file to write. For Aurora 0.1 and 0.2 the .xus file that Aurora loads,
        /// or the .zip file to unpack in Aurora's folder
        #[arg(short, long)]
        output: PathBuf,
    },
    /// Turn a language pack or a shared file back into a translation folder
    Extract {
        /// An .xzp, .xus or .xml file, or a .zip file with one of these
        pack: PathBuf,
        /// A new or empty folder for strings.xml, details.json and flag.png
        #[arg(short, long)]
        output: PathBuf,
        /// The Aurora version the file is for, when it does not say
        #[arg(long = "for", value_name = "VERSION")]
        version: Option<String>,
        /// Which translation to take out of a file with several, counted from 1
        #[arg(long)]
        pick: Option<usize>,
    },
    /// Copy a translation to a newer Aurora version, keeping the work that is done
    Upgrade {
        /// The translation folder, such as translations/0.6/sv-SE_Sopor
        folder: PathBuf,
        /// The newer Aurora version, such as 0.7
        #[arg(long)]
        to: String,
        /// A new or empty folder for the new translation
        #[arg(short, long)]
        output: PathBuf,
        /// Make a separate copy even when there already is a translation for that version
        #[arg(long)]
        separate: bool,
    },
    /// Report what is wrong or missing in translations
    Check {
        /// The translation folder to check
        #[arg(required_unless_present = "all", conflicts_with = "all")]
        folder: Option<PathBuf>,
        /// Check every translation
        #[arg(long)]
        all: bool,
    },
    /// Build every pack and the download lists
    Publish {
        /// A new or empty folder for the finished files
        #[arg(long)]
        output: PathBuf,
        /// The web address where that folder will be served
        #[arg(long)]
        base_url: String,
    },
    /// Take in a translation that was shared as text, and write its folder
    Receive {
        /// The file with the shared text, with or without other text around it
        #[arg(long)]
        input: PathBuf,
        /// The file to write what was found to, as JSON
        #[arg(long)]
        report: PathBuf,
    },
}
