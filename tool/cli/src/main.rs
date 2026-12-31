//! `aurora-lang`, the command line tool for Aurora language packs.

mod build;
mod check;
mod cli;
mod command;
mod extract;
mod flag_library;
mod library;
mod lists;
mod output;
mod output_form;
mod progress;
mod publish;
mod receive;
mod receive_counts;
mod receive_message;
mod receive_report;
mod receive_status;
mod report;
mod staging;
mod translation;
mod upgrade;
mod usual;
mod version;

use std::process::ExitCode;

use clap::Parser;

use crate::cli::Cli;
use crate::command::Command;

fn main() -> ExitCode {
    let cli = Cli::parse();
    let translations = cli.translations;
    let result = match cli.command {
        Command::Build { folder, output } => build::run(&translations, &folder, &output),
        Command::Extract {
            pack,
            output,
            version,
            pick,
        } => extract::run(&translations, &pack, &output, version.as_deref(), pick),
        Command::Upgrade {
            folder,
            to,
            output,
            separate,
        } => upgrade::run(&translations, &folder, &to, &output, separate),
        Command::Check { folder, all: _ } => check::run(&translations, folder.as_deref()),
        Command::Publish { output, base_url } => publish::run(&translations, &output, &base_url),
        // Its exit codes tell the problems of a translation from other failures.
        Command::Receive { input, report } => {
            return receive::run(&translations, &input, &report).unwrap_or_else(|message| {
                eprintln!("{message}");
                ExitCode::from(receive::EXIT_FAILURE)
            });
        }
    };
    match result {
        Ok(()) => ExitCode::SUCCESS,
        Err(message) => {
            eprintln!("{message}");
            ExitCode::FAILURE
        }
    }
}
