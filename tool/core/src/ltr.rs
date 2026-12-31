//! Finds what reads from left to right inside a right-to-left line, following
//! Unicode's bidirectional rules as far as translations need them.

use std::ops::Range;

use crate::placeholders::placeholders;

/// Brackets that take the direction of what they enclose.
const PAIRS: [(char, char); 3] = [('(', ')'), ('[', ']'), ('{', '}')];
const PERCENT: char = '%';
/// What may stand between the digits of one number, the last two being the
/// Arabic decimal and thousands separators.
const NUMBER_SEPARATORS: [char; 6] = ['.', ',', ':', '/', '\u{66b}', '\u{66c}'];

/// The parts of a line that keep their own order, as positions of characters in
/// order and apart from each other. A phrase of words is one part, with
/// everything between them. Numbers and placeholders with no word to join are
/// each a part of their own.
pub(crate) fn left_to_right(line: &str) -> Vec<Range<usize>> {
    let characters: Vec<char> = line.chars().collect();
    let mut barriers = barriers(&characters);
    let mut words = Vec::new();
    let mut placeholders = Vec::new();
    let mut numbers = Vec::new();
    add_parts(
        line,
        &characters,
        &barriers,
        &mut words,
        &mut placeholders,
        &mut numbers,
    );
    let mut starts_value = vec![false; characters.len()];
    for value in placeholders.iter().chain(&numbers) {
        starts_value[value.start] = true;
    }
    settle_brackets(&characters, &mut barriers, &mut words, &starts_value);

    let mut starts_word = vec![false; characters.len()];
    for word in &words {
        starts_word[word.start] = true;
    }
    // Each part, with whether it is a number.
    let mut parts: Vec<(Range<usize>, bool)> = words
        .into_iter()
        .chain(placeholders)
        .map(|part| (part, false))
        .chain(numbers.into_iter().map(|number| (number, true)))
        .collect();
    parts.sort_by_key(|(part, _)| part.start);

    let is_blocked = |from: usize, to: usize| barriers[from..to].contains(&true);
    parts
        .chunk_by(|(left, _), (right, _)| !is_blocked(left.end, right.start))
        .flat_map(|stretch| {
            let has_word = stretch.iter().any(|(part, _)| starts_word[part.start]);
            join_stretch(stretch, has_word)
        })
        .collect()
}

/// Joins the parts between two right-to-left characters. Without a word each
/// stays on its own, and so do the numbers before the first word or placeholder.
fn join_stretch(stretch: &[(Range<usize>, bool)], has_word: bool) -> Vec<Range<usize>> {
    let each = || stretch.iter().map(|(part, _)| part.clone());
    let first = stretch.iter().position(|(_, is_number)| !is_number);
    let (true, Some(first)) = (has_word, first) else {
        return each().collect();
    };
    let start = stretch[first].0.start;
    let end = each().map(|part| part.end).fold(start, usize::max);
    each()
        .take(first)
        .chain(std::iter::once(start..end))
        .collect()
}

/// Which characters read from right to left and so end a phrase.
fn barriers(characters: &[char]) -> Vec<bool> {
    let is_persian_digit = |index: usize| {
        characters
            .get(index)
            .is_some_and(|&character| is_persian_digit(character))
    };
    characters
        .iter()
        .enumerate()
        .map(|(index, &character)| {
            // These separators are part of a Persian number, not text of their own.
            let in_persian_number = matches!(character, '\u{66b}' | '\u{66c}')
                && index > 0
                && is_persian_digit(index - 1)
                && is_persian_digit(index + 1);
            is_right_to_left(character) && !in_persian_number
        })
        .collect()
}

/// Whether the character reads from right to left. The Arabic comma is left out,
/// as it goes with whatever surrounds it, and Persian digits count like Latin ones.
fn is_right_to_left(character: char) -> bool {
    character != '\u{60c}'
        && !is_persian_digit(character)
        && matches!(
            character,
            '\u{590}'..='\u{8ff}' | '\u{fb1d}'..='\u{fdff}' | '\u{fe70}'..='\u{feff}'
        )
}

fn is_persian_digit(character: char) -> bool {
    matches!(character, '\u{6f0}'..='\u{6f9}')
}

fn is_digit(character: char) -> bool {
    character.is_ascii_digit() || is_persian_digit(character)
}

/// Goes through the line once, from start to end, so that no two parts overlap.
/// A placeholder takes the percent signs written after it. What is left between
/// placeholders, spaces, brackets and right-to-left text is a word if it has
/// letters, from its first letter or digit to its last, so that versions and
/// paths stay whole. Without letters its numbers count.
fn add_parts(
    line: &str,
    characters: &[char],
    barriers: &[bool],
    words: &mut Vec<Range<usize>>,
    found: &mut Vec<Range<usize>>,
    numbers: &mut Vec<Range<usize>>,
) {
    // Where a placeholder starts, the character it ends before.
    let mut placeholder_end = vec![None; characters.len()];
    let mut positions = line.char_indices().map(|(byte, _)| byte).enumerate();
    for placeholder in placeholders(line) {
        if let Some((start, _)) = positions.find(|&(_, byte)| byte == placeholder.start) {
            // Placeholders are plain ASCII, so each byte is one character.
            placeholder_end[start] = Some(start + placeholder.len());
            // Move past the placeholder's own characters.
            positions
                .by_ref()
                .take(placeholder.len() - 1)
                .for_each(drop);
        }
    }
    let is_apart = |index: usize| {
        let character = characters[index];
        barriers[index]
            || character.is_whitespace()
            || PAIRS
                .iter()
                .any(|&(open, close)| character == open || character == close)
    };

    let mut index = 0;
    while index < characters.len() {
        if let Some(mut end) = placeholder_end[index] {
            while characters.get(end) == Some(&PERCENT) && placeholder_end[end].is_none() {
                end += 1;
            }
            found.push(index..end);
            index = end;
        } else if is_apart(index) {
            index += 1;
        } else {
            let mut end = index + 1;
            while end < characters.len() && placeholder_end[end].is_none() && !is_apart(end) {
                end += 1;
            }
            add_token(&characters[index..end], index, words, numbers);
            index = end;
        }
    }
}

/// The word or the numbers in a stretch that nothing divides.
fn add_token(
    token: &[char],
    offset: usize,
    words: &mut Vec<Range<usize>>,
    numbers: &mut Vec<Range<usize>>,
) {
    let has_letter = token.iter().any(|character| character.is_alphabetic());
    if !has_letter {
        add_numbers(token, offset, numbers);
        return;
    }
    let first = token
        .iter()
        .position(|character| character.is_alphanumeric());
    let last = token
        .iter()
        .rposition(|character| character.is_alphanumeric());
    if let (Some(first), Some(last)) = (first, last) {
        let mut after = last + 1;
        // Accents written as marks of their own belong to their letter.
        while token
            .get(after)
            .is_some_and(|character| matches!(character, '\u{300}'..='\u{36f}'))
        {
            after += 1;
        }
        words.push(offset + first..offset + after);
    }
}

/// The numbers of a stretch without letters, with their percent signs, which may
/// also stand inside them.
fn add_numbers(token: &[char], offset: usize, numbers: &mut Vec<Range<usize>>) {
    let has_digit = |index: usize| token.get(index).copied().is_some_and(is_digit);
    let goes_on = |index: usize| match token.get(index) {
        Some(&PERCENT) => true,
        Some(&character) if NUMBER_SEPARATORS.contains(&character) => has_digit(index + 1),
        Some(&character) => is_digit(character),
        None => false,
    };
    let mut index = 0;
    while index < token.len() {
        let start = index;
        while token.get(index) == Some(&PERCENT) {
            index += 1;
        }
        if has_digit(index) {
            while goes_on(index) {
                index += 1;
            }
            numbers.push(offset + start..offset + index);
        } else if index == start {
            index += 1;
        }
    }
}

/// Brackets around words or values that follow a word belong to the phrase.
/// Other brackets with something inside go with the right-to-left line.
fn settle_brackets(
    characters: &[char],
    barriers: &mut [bool],
    words: &mut Vec<Range<usize>>,
    starts_value: &[bool],
) {
    // How many of the positions before each one are right-to-left, or start a part.
    let mut starts_part = starts_value.to_vec();
    let mut ends_word = vec![false; characters.len()];
    for word in words.iter() {
        starts_part[word.start] = true;
        ends_word[word.end - 1] = true;
    }
    let counted = |marks: &[bool]| {
        let mut total = 0_usize;
        std::iter::once(0)
            .chain(marks.iter().map(|&mark| {
                total += usize::from(mark);
                total
            }))
            .collect::<Vec<usize>>()
    };
    let right_to_left = counted(barriers);
    let part_starts = counted(&starts_part);

    // Whether the nearest word or right-to-left text before `reached` is a word.
    let mut follows_word = false;
    let mut reached = 0;
    for (start, end) in bracket_pairs(characters) {
        while reached < start {
            if barriers[reached] {
                follows_word = false;
            } else if ends_word[reached] {
                follows_word = true;
            }
            reached += 1;
        }
        // Earlier pairs never put a mark inside a later one, so the counts hold.
        let has_right_to_left = right_to_left[end] > right_to_left[start + 1];
        if !has_right_to_left && part_starts[end] == part_starts[start + 1] {
            continue;
        }
        if follows_word && !has_right_to_left {
            words.extend([start..start + 1, end..end + 1]);
            ends_word[start] = true;
            ends_word[end] = true;
        } else {
            barriers[start] = true;
            barriers[end] = true;
        }
    }
}

/// The matching brackets of a line, in the order they open.
fn bracket_pairs(characters: &[char]) -> Vec<(usize, usize)> {
    // The open brackets as their kind and position, and how many there are of each kind.
    let mut open: Vec<(usize, usize)> = Vec::new();
    let mut waiting = [0_usize; PAIRS.len()];
    let mut pairs = Vec::new();
    for (index, &character) in characters.iter().enumerate() {
        if let Some(kind) = PAIRS.iter().position(|&(open, _)| open == character) {
            open.push((kind, index));
            waiting[kind] += 1;
        } else if let Some(kind) = PAIRS.iter().position(|&(_, close)| close == character)
            && waiting[kind] > 0
        {
            // Brackets opened inside this pair and never closed are dropped.
            while let Some((other, start)) = open.pop() {
                waiting[other] -= 1;
                if other == kind {
                    pairs.push((start, index));
                    break;
                }
            }
        }
    }
    pairs.sort_unstable();
    pairs
}
