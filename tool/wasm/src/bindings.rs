//! The functions the page calls, one for each in `web/src/core/core.ts`.

use aurora_lang::flags::{self, FlagCandidate};
use aurora_lang::source_zip::{self, SourceZip};
use aurora_lang::upgrade;
use aurora_lang::{Source, Strings, check, completion, import, pack, share, xml};
use serde::Serialize;
use serde::de::DeserializeOwned;
use wasm_bindgen::prelude::*;

use crate::convert::{pairs_from_strings, strings_from_pairs};
use crate::js_flag_candidate::JsFlagCandidate;
use crate::js_opened::JsOpened;
use crate::js_source::JsSource;
use crate::js_source_zip::JsSourceZip;
use crate::js_upgraded::JsUpgraded;

/// Makes a panic show what happened in the browser's console.
#[wasm_bindgen(start)]
pub fn start() {
    console_error_panic_hook::set_once();
}

#[wasm_bindgen(js_name = packDetails)]
pub fn pack_details(file: &str, xzp: &[u8]) -> Result<JsValue, JsError> {
    let details = pack::details(file, xzp).map_err(|error| pack_error(file, &error))?;
    to_js(&details)
}

#[wasm_bindgen(js_name = openPack)]
pub fn open_pack(file: &str, xzp: &[u8], english: JsValue) -> Result<JsValue, JsError> {
    let pairs: Option<Vec<(String, String)>> = from_js(english)?;
    let english = pairs.map(strings_from_pairs).transpose()?;
    let source =
        pack::extract(file, xzp, english.as_ref()).map_err(|error| pack_error(file, &error))?;
    to_js(&JsSource::from(source))
}

#[wasm_bindgen(js_name = readStrings)]
pub fn read_strings(file: &str, xml: &[u8]) -> Result<JsValue, JsError> {
    to_js(&pairs_from_strings(xml::read(file, xml)?))
}

#[wasm_bindgen(js_name = writeStrings)]
pub fn write_strings(strings: JsValue) -> Result<String, JsError> {
    Ok(xml::write(&texts(strings)?))
}

#[wasm_bindgen(js_name = check)]
pub fn check_source(source: JsValue, english: JsValue, folder: &str) -> Result<JsValue, JsError> {
    let source = translation(source)?;
    let english = texts(english)?;
    let version = &source.details.version;
    to_js(&check::run(&source, &english, folder, version))
}

/// The check for a pack somebody builds for their own console: what only the download list
/// needs warns. `check` is for sharing.
#[wasm_bindgen(js_name = checkPack)]
pub fn check_pack(source: JsValue, english: JsValue, folder: &str) -> Result<JsValue, JsError> {
    let source = translation(source)?;
    let english = texts(english)?;
    let version = &source.details.version;
    to_js(&check::run_for_pack(&source, &english, folder, version))
}

/// The typed `text` with its placeholders written the way `english` has them.
#[wasm_bindgen(js_name = typedForm)]
pub fn typed_form(name: &str, text: &str, english: &str) -> String {
    pack::typed_form(name, text, english)
}

/// The translations in a file of any kind that can be opened.
#[wasm_bindgen(js_name = listOpen)]
pub fn list_open(file: &str, data: &[u8]) -> Result<JsValue, JsError> {
    let items = import::list(file, data).map_err(|error| pack_error(file, &error))?;
    to_js(&items)
}

/// Opens the translation number `index` of `listOpen`, for the Aurora version `version`.
#[wasm_bindgen(js_name = openFile)]
pub fn open_file(
    file: &str,
    data: &[u8],
    index: usize,
    version: Option<String>,
    english: JsValue,
) -> Result<JsValue, JsError> {
    let pairs: Option<Vec<(String, String)>> = from_js(english)?;
    let english = pairs.map(strings_from_pairs).transpose()?;
    let opened = import::open(file, data, index, version.as_deref(), english.as_ref())
        .map_err(|error| pack_error(file, &error))?;
    to_js(&JsOpened::from(opened))
}

/// Which of `candidates` has the flag that fits the language `code` in `version` best.
#[wasm_bindgen(js_name = pickFlag)]
pub fn pick_flag(code: &str, version: &str, candidates: JsValue) -> Result<Option<usize>, JsError> {
    let candidates: Vec<JsFlagCandidate> = from_js(candidates)?;
    let candidates: Vec<FlagCandidate> = candidates.into_iter().map(FlagCandidate::from).collect();
    Ok(flags::pick(code, version, &candidates))
}

/// Whether the data can be used as a flag: a whole PNG picture of the flag's size.
#[wasm_bindgen(js_name = isUsableFlag)]
pub fn is_usable_flag(data: &[u8]) -> bool {
    flags::is_usable(data)
}

/// Where each of `english` stands: whether there is something to translate and it is done.
#[wasm_bindgen(js_name = textStates)]
pub fn text_states(
    english: JsValue,
    strings: JsValue,
    marked: JsValue,
    usual: JsValue,
) -> Result<JsValue, JsError> {
    let states = completion::states(
        &texts(english)?,
        &texts(strings)?,
        &from_js(marked)?,
        &from_js(usual)?,
    );
    to_js(&states)
}

#[wasm_bindgen(js_name = buildPack)]
pub fn build_pack(source: JsValue) -> Result<Vec<u8>, JsError> {
    Ok(pack::build(&translation(source)?)?)
}

/// How the file of `buildPack` ends for a version: `.xzp`, or `.zip` before 0.3.
#[wasm_bindgen(js_name = packExtension)]
pub fn pack_extension(version: &str) -> String {
    pack::file_extension(version).to_string()
}

/// The plain `.xus` file of Aurora 0.1 and 0.2.
#[wasm_bindgen(js_name = buildTable)]
pub fn build_table(source: JsValue) -> Result<Vec<u8>, JsError> {
    Ok(pack::build_table(&translation(source)?)?)
}

/// The name to save the file of `buildTable` as, such as `AuroraLang[SV-SE].xus`.
#[wasm_bindgen(js_name = tableFileName)]
pub fn table_file_name(code: &str, version: &str) -> Result<String, JsError> {
    Ok(pack::table_file_name(code, version)?)
}

/// Brings a translation to a newer version. `existing` is a translation for that version
/// to fill the missing texts of, or `undefined` for a new copy.
#[wasm_bindgen(js_name = upgrade)]
pub fn upgrade_translation(
    old: JsValue,
    old_english: JsValue,
    new_english: JsValue,
    new_version: &str,
    existing: JsValue,
) -> Result<JsValue, JsError> {
    let existing: Option<JsSource> = from_js(existing)?;
    let existing = existing.map(Source::try_from).transpose()?;
    let result = upgrade::run(
        &translation(old)?,
        &texts(old_english)?,
        &texts(new_english)?,
        new_version,
        existing.as_ref(),
    )?;
    to_js(&JsUpgraded::from(result))
}

#[wasm_bindgen(js_name = shareText)]
pub fn share_text(source: JsValue, english: JsValue, folder: &str) -> Result<String, JsError> {
    Ok(share::write(
        &translation(source)?,
        &texts(english)?,
        folder,
    )?)
}

/// The zip file of the three source files, each as it is saved on its own. No flag is an
/// empty one.
#[wasm_bindgen(js_name = writeSourceZip)]
pub fn write_source_zip(strings: &str, details: &str, flag: &[u8]) -> Result<Vec<u8>, JsError> {
    let files = SourceZip {
        strings: strings.as_bytes().to_vec(),
        details: Some(details.as_bytes().to_vec()),
        flag: (!flag.is_empty()).then(|| flag.to_vec()),
    };
    Ok(source_zip::write(&files)?)
}

#[wasm_bindgen(js_name = readSourceZip)]
pub fn read_source_zip(file: &str, data: &[u8]) -> Result<JsValue, JsError> {
    to_js(&JsSourceZip::from(source_zip::read(file, data)?))
}

fn pack_error(file: &str, error: &aurora_lang::Error) -> JsError {
    JsError::new(&error.for_pack(file))
}

fn translation(value: JsValue) -> Result<Source, JsError> {
    let source: JsSource = from_js(value)?;
    Ok(source.try_into()?)
}

fn texts(value: JsValue) -> Result<Strings, JsError> {
    Ok(strings_from_pairs(from_js(value)?)?)
}

fn from_js<T: DeserializeOwned>(value: JsValue) -> Result<T, JsError> {
    serde_wasm_bindgen::from_value(value).map_err(|error| {
        JsError::new(&format!(
            "The page gave the translation in a form that cannot be read ({error})."
        ))
    })
}

fn to_js<T: Serialize>(value: &T) -> Result<JsValue, JsError> {
    // So that a missing text name arrives as `null`, as the TypeScript types say.
    let missing_as_null = true;
    let serializer =
        serde_wasm_bindgen::Serializer::new().serialize_missing_as_null(missing_as_null);
    value.serialize(&serializer).map_err(|error| {
        JsError::new(&format!(
            "The result cannot be given to the page ({error})."
        ))
    })
}
