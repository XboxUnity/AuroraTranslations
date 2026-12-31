use std::path::PathBuf;

use clap::Parser;

use crate::command::Command;

/// Builds, takes apart, checks and publishes language packs for the Aurora dashboard.
#[derive(Parser)]
#[command(name = "aurora-lang", version)]
pub struct Cli {
    /// The folder with the translations and the English texts
    #[arg(long, global = true, default_value = "translations")]
    pub translations: PathBuf,

    #[command(subcommand)]
    pub command: Command,
}
