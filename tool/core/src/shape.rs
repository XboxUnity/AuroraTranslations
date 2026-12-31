//! Prepares right-to-left text for Aurora, which draws every text from left to right and
//! cannot join letters itself.
//!
//! Arabic and Farsi are handled by a port of the converter in RTeeL, which the old compiler
//! used. Hebrew letters have no joined shapes, so its lines are only turned around, by the
//! same rules.

use crate::letter::Letter;
use crate::ltr::left_to_right;

const LINE_BREAKS: [char; 2] = ['\r', '\n'];
const LAM: char = '\u{644}';
const TATWEEL: char = '\u{640}';
/// The most marks in a row that are looked past to find a neighbouring letter.
const MARKS_LOOKED_PAST: usize = 2;
/// Every bracket stands next to the one that mirrors it.
const BRACKETS: [char; 10] = ['(', ')', '[', ']', '{', '}', '<', '>', '\u{ab}', '\u{bb}'];

/// Returns the text joined and in display order, with numbers, words of other
/// scripts and placeholders readable as they are.
/// Other text is unchanged, and so is text that was shaped before.
pub fn shape(text: &str) -> String {
    if is_shaped(text) || !text.chars().any(takes_a_form) {
        return text.to_string();
    }
    turn_lines(text, connect)
}

/// The text as the console must get it: shaped when it is Arabic or Farsi, and with its
/// Hebrew lines turned around otherwise. Drawing Hebrew twice turns it back.
pub fn draw(text: &str) -> String {
    if turns_as_hebrew(text) {
        turn_hebrew(text)
    } else {
        shape(text)
    }
}

/// Takes a stored text back to how it was typed. Turned Hebrew looks like typed Hebrew,
/// so the caller has to know whether the Hebrew was turned.
pub(crate) fn undraw(text: &str, is_hebrew_turned: bool) -> String {
    if is_hebrew_turned && turns_as_hebrew(text) {
        turn_hebrew(text)
    } else {
        unshape(text)
    }
}

/// Whether drawing the text turns Hebrew around. A text with Arabic letters to join, or
/// with joined ones, is left to `shape`, which turns all of its lines.
pub(crate) fn turns_as_hebrew(text: &str) -> bool {
    !is_shaped(text) && !text.chars().any(takes_a_form) && text.chars().any(is_hebrew_letter)
}

/// Turns the lines that have Hebrew letters.
fn turn_hebrew(text: &str) -> String {
    map_lines(text, |line| {
        if line.chars().any(is_hebrew_letter) {
            turn_line(line, connect)
        } else {
            line.to_string()
        }
    })
}

fn is_hebrew_letter(character: char) -> bool {
    matches!(character, '\u{5d0}'..='\u{5ea}' | '\u{5ef}'..='\u{5f2}')
}

/// Takes a shaped text back to normal letters in reading order. A text that
/// shaping would not turn into exactly the same again is returned unchanged.
pub fn unshape(text: &str) -> String {
    if !is_shaped(text) {
        return text.to_string();
    }
    let typed = turn_lines(text, disconnect);
    if shape(&typed) == text {
        typed
    } else {
        text.to_string()
    }
}

/// Whether the text holds joined letters, so it is in the order the console draws.
pub(crate) fn is_shaped(text: &str) -> bool {
    text.chars().any(is_presentation_form)
}

/// Whether shaping writes the character. Other presentation characters, such as
/// ligature signs, can be pasted into a text that still needs shaping.
fn is_presentation_form(character: char) -> bool {
    matches!(character, '\u{fb56}'..='\u{fbff}' | '\u{fe80}'..='\u{fefc}')
}

/// Whether shaping replaces the character, which marks the result as shaped.
fn takes_a_form(character: char) -> bool {
    character != TATWEEL && is_arabic_letter(character) && Letter::find(character).is_some()
}

/// Turns each line around and leaves the line breaks as they are.
fn turn_lines(text: &str, turn: fn(&[char]) -> String) -> String {
    map_lines(text, |line| turn_line(line, turn))
}

/// Changes each line and leaves the line breaks as they are.
fn map_lines(text: &str, change: impl Fn(&str) -> String) -> String {
    text.split_inclusive(LINE_BREAKS)
        .map(|piece| {
            let line = piece.trim_end_matches(LINE_BREAKS);
            change(line) + &piece[line.len()..]
        })
        .collect()
}

/// Turns a line around for a console that draws from left to right. What reads
/// from left to right keeps its order, and `turn` gives the rest backwards.
fn turn_line(line: &str, turn: fn(&[char]) -> String) -> String {
    let characters: Vec<char> = line.chars().collect();
    let mut out = String::new();
    let mut end = characters.len();
    for kept in left_to_right(line).into_iter().rev() {
        out.push_str(&turn(&characters[kept.end..end]));
        out.extend(&characters[kept.clone()]);
        end = kept.start;
    }
    out.push_str(&turn(&characters[..end]));
    out
}

/// Turns a run back around, giving the letters of its joined shapes.
fn disconnect(run: &[char]) -> String {
    let mut out = String::new();
    let mut remaining = run.len();
    while remaining > 0 {
        remaining -= 1;
        let index = remaining;
        let character = run[index];
        if is_digit(character) {
            remaining = number_start(run, index);
            out.extend(&run[remaining..=index]);
        } else if let Some(bracket) = mirrored(character) {
            out.push(bracket);
        } else if let Some(alef) = Letter::find_by_lam_alef(character) {
            out.push(LAM);
            // Marks drawn before the pair were typed between the lam and the alef.
            for _ in 0..MARKS_LOOKED_PAST {
                if remaining > 0 && is_tashkeel(run[remaining - 1]) {
                    remaining -= 1;
                    out.push(run[remaining]);
                }
            }
            out.push(alef.id);
        } else if let Some(letter) = Letter::find_by_form(character) {
            out.push(letter.id);
        } else {
            out.push(character);
        }
    }
    out
}

/// The bracket that faces the other way, if the character is a bracket.
fn mirrored(character: char) -> Option<char> {
    let position = BRACKETS.iter().position(|&bracket| bracket == character)?;
    // Opening brackets have even positions, so flipping the last bit mirrors.
    Some(BRACKETS[position ^ 1])
}

/// Turns a run around, joining its letters and mirroring its brackets.
fn connect(run: &[char]) -> String {
    let mut out = String::new();
    let mut remaining = run.len();
    while remaining > 0 {
        remaining -= 1;
        let index = remaining;
        let character = run[index];
        if is_digit(character) {
            remaining = number_start(run, index);
            out.extend(&run[remaining..=index]);
            continue;
        }
        if let Some(bracket) = mirrored(character) {
            out.push(bracket);
            continue;
        }
        let Some(letter) = Letter::find(character).filter(|_| is_arabic_letter(character)) else {
            out.push(character);
            continue;
        };

        if index == run.len() - 1 || !letter.connects_to_next {
            if index == 0 || !letter.connects_to_previous {
                out.push(letter.isolated);
                continue;
            }
            let Some(previous) = previous_letter(run, index) else {
                out.push(letter.isolated);
                continue;
            };
            if let Some(lam_alef) = letter.lam_alef.filter(|_| previous.id == LAM) {
                let joined = index > 1
                    && previous_letter(run, index - 1)
                        .is_some_and(|before| before.connects_to_next);
                // The marks between the lam and the alef come before the joined pair.
                for _ in 0..MARKS_LOOKED_PAST {
                    if remaining > 1 && is_tashkeel(run[remaining - 1]) {
                        remaining -= 1;
                        out.push(run[remaining]);
                    }
                }
                if joined {
                    out.push(lam_alef.final_form);
                } else {
                    out.push(lam_alef.isolated);
                }
                // The lam is part of the pair.
                remaining -= 1;
            } else if previous.connects_to_next {
                out.push(letter.final_form);
            } else {
                out.push(letter.isolated);
            }
        } else {
            let next_joins = next_letter(run, index).is_some_and(|next| next.connects_to_previous);
            let previous_joins = index > 0
                && previous_letter(run, index).is_some_and(|previous| previous.connects_to_next);
            out.push(match (previous_joins, next_joins) {
                (true, true) => letter.mid,
                (true, false) => letter.final_form,
                (false, true) => letter.first,
                (false, false) => letter.isolated,
            });
        }
    }
    out.retain(|character| character != '\0');
    out
}

/// Arabic-Indic and Persian digits.
fn is_digit(character: char) -> bool {
    matches!(character, '\u{660}'..='\u{669}' | '\u{6f0}'..='\u{6f9}')
}

/// The decimal and thousands separators, and those of versions, times and fractions.
fn is_number_separator(character: char) -> bool {
    matches!(character, '\u{66b}' | '\u{66c}' | '.' | ',' | ':' | '/')
}

/// Where the number that ends at `end` begins. A separator is part of it only
/// with a digit on both sides.
fn number_start(run: &[char], end: usize) -> usize {
    let mut start = end;
    loop {
        match run[..start] {
            [.., before] if is_digit(before) => start -= 1,
            [.., before, separator] if is_digit(before) && is_number_separator(separator) => {
                start -= 2;
            }
            _ => return start,
        }
    }
}

/// The vowel and other marks that do not interrupt the joining of letters.
fn is_tashkeel(character: char) -> bool {
    matches!(character, '\u{618}'..='\u{61a}' | '\u{64b}'..='\u{65b}')
}

fn is_arabic_letter(character: char) -> bool {
    matches!(
        character,
        '\u{621}'
            ..='\u{64a}' | '\u{67e}' | '\u{686}' | '\u{698}' | '\u{6a9}' | '\u{6af}' | '\u{6cc}'
    )
}

/// The letter before `index` in reading order, looking past marks.
fn previous_letter(run: &[char], mut index: usize) -> Option<&'static Letter> {
    let first = 0;
    for _ in 0..MARKS_LOOKED_PAST {
        if index != first && is_tashkeel(run[index]) {
            index -= 1;
        }
    }
    for _ in 0..MARKS_LOOKED_PAST {
        if index != first && is_tashkeel(run[index - 1]) {
            index -= 1;
        }
    }
    if index == first {
        return None;
    }
    Letter::find(run[index - 1])
}

/// The letter after `index` in reading order, looking past marks.
fn next_letter(run: &[char], mut index: usize) -> Option<&'static Letter> {
    let last = run.len() - 1;
    for _ in 0..MARKS_LOOKED_PAST {
        if index != last && is_tashkeel(run[index]) {
            index += 1;
        }
    }
    for _ in 0..MARKS_LOOKED_PAST {
        if index != last && is_tashkeel(run[index + 1]) {
            index += 1;
        }
    }
    if index == last {
        return None;
    }
    Letter::find(run[index + 1])
}
