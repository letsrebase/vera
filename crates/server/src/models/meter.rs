//! What a request to a model costs: the most it may, worked out before it leaves, and what it took, read from the
//! answer as it passes. Money is in millionths of a dollar, which is a number of tokens times a price by the million.

use serde::Deserialize;
use vera_database::Took;
use vera_domain::models::Listed;

/// The bytes of a request that are at most one token of it: text has three or four, so the estimate is over.
const BYTES_A_TOKEN: usize = 3;
/// A run of base64 this long is a picture or a file, which a provider counts by what it shows and not by its bytes.
const ENCODED: usize = 4096;
/// The most tokens a provider counts for one of those.
const PICTURE_TOKENS: usize = 5000;

/// What is read of a request in omp's own form, and of the model's name in the others.
#[derive(Deserialize, Default)]
pub struct Request {
    #[serde(rename = "modelId", alias = "model", default)]
    pub model: String,
    #[serde(default)]
    options: Options,
    #[serde(default)]
    context: Context,
}

#[derive(Deserialize, Default)]
struct Options {
    #[serde(rename = "maxTokens")]
    max_tokens: Option<u64>,
}

#[derive(Deserialize, Default)]
struct Context {
    #[serde(default)]
    tools: Vec<Tool>,
}

#[derive(Deserialize)]
struct Tool {
    name: String,
}

impl Request {
    pub fn read(body: &[u8]) -> Self {
        serde_json::from_slice(body).unwrap_or_default()
    }

    /// omp gives a helper, and no agent that a person speaks to, the tool it hands its result back with.
    pub fn of_a_helper(&self) -> bool {
        self.context.tools.iter().any(|tool| tool.name == "yield")
    }
}

/// The tokens of a request, no fewer than the provider will count.
fn tokens(body: &[u8]) -> usize {
    let (mut plain, mut pictures, mut run) = (0, 0, 0);
    let mut end = |run: &mut usize| {
        if *run >= ENCODED {
            pictures += 1;
        } else {
            plain += *run;
        }
        *run = 0;
    };
    let mut other = 0;
    for byte in body {
        if byte.is_ascii_alphanumeric() || matches!(byte, b'+' | b'/' | b'=') {
            run += 1;
        } else {
            end(&mut run);
            other += 1;
        }
    }
    end(&mut run);
    (plain + other).div_ceil(BYTES_A_TOKEN) + pictures * PICTURE_TOKENS
}

#[allow(
    clippy::cast_precision_loss,
    clippy::cast_possible_truncation,
    clippy::cast_sign_loss
)]
fn money(tokens: u64, price: f64) -> i64 {
    (tokens as f64 * price).ceil().max(0.0) as i64
}

/// The most a request may cost: all of it written into the provider's cache, which is the dearest way to read it, and
/// an answer as long as it may be. Nothing where the price is not known.
pub fn most(request: &Request, body: &[u8], model: &Listed) -> Option<i64> {
    let out = model.price?;
    let read = model
        .input_price?
        .max(model.cache_write_price.unwrap_or(0.0));
    let longest = match (request.options.max_tokens, model.max_tokens) {
        (Some(asked), Some(most)) => asked.min(most),
        (asked, most) => asked.or(most)?,
    };
    Some(money(tokens(body) as u64, read) + money(longest, out))
}

#[derive(Deserialize)]
struct Event {
    message: Option<Said>,
    error: Option<Said>,
    partial: Option<Said>,
}

#[derive(Deserialize)]
struct Said {
    usage: Option<Usage>,
    #[serde(default)]
    content: Vec<Block>,
}

#[derive(Deserialize)]
struct Block {
    text: Option<String>,
    thinking: Option<String>,
}

#[derive(Deserialize, Default)]
#[serde(default, rename_all = "camelCase")]
struct Usage {
    input: i64,
    output: i64,
    cache_read: i64,
    cache_write: i64,
    cost: Cost,
}

#[derive(Deserialize, Default)]
#[serde(default, rename_all = "camelCase")]
struct Cost {
    total: f64,
    cache_write: f64,
}

#[allow(clippy::cast_possible_truncation)]
fn micros(dollars: f64) -> i64 {
    (dollars.max(0.0) * 1e6).round() as i64
}

impl Usage {
    fn took(&self) -> Took {
        Took {
            cost: micros(self.cost.total),
            cache_write_cost: micros(self.cost.cache_write),
            input: self.input.max(0),
            output: self.output.max(0),
            cache_read: self.cache_read.max(0),
            cache_write: self.cache_write.max(0),
        }
    }
}

/// The answer as it passes: of it only the line under way and the last event are kept.
#[derive(Default)]
pub struct Answer {
    line: Vec<u8>,
    last: Vec<u8>,
}

impl Answer {
    pub fn feed(&mut self, piece: &[u8]) {
        let Some(end) = piece.iter().rposition(|b| *b == b'\n') else {
            self.line.extend_from_slice(piece);
            return;
        };
        self.line.extend_from_slice(&piece[..end]);
        let event = self
            .line
            .rsplit(|b| *b == b'\n')
            .find_map(|line| line.strip_prefix(b"data: ").filter(|d| d.starts_with(b"{")));
        if let Some(event) = event {
            self.last.clear();
            self.last.extend_from_slice(event);
        }
        self.line.clear();
        self.line.extend_from_slice(&piece[end + 1..]);
    }

    /// What the request took: as its last word says, or, cut short, what the provider had counted by then with what
    /// had been written. Nothing when neither is known: then the most it may cost stands.
    pub fn took(&self, model: Option<&Listed>) -> Option<Took> {
        // An answer that is not a stream is one object, with no line after it.
        let whole = if self.last.is_empty() {
            &self.line
        } else {
            &self.last
        };
        let event: Event = serde_json::from_slice(whole).ok()?;
        if let Some(said) = event.message.or(event.error) {
            return said.usage.map(|usage| usage.took());
        }
        let partial = event.partial?;
        let usage = partial.usage?;
        if usage.input + usage.cache_read + usage.cache_write == 0 {
            return None;
        }
        let written: usize = partial
            .content
            .iter()
            .map(|block| {
                let text = block.text.as_ref().or(block.thinking.as_ref());
                text.map_or(0, String::len)
            })
            .sum();
        let mut took = usage.took();
        let more = (written.div_ceil(BYTES_A_TOKEN) as i64 - took.output).max(0);
        took.output += more;
        took.cost += money(
            more.unsigned_abs(),
            model.and_then(|m| m.price).unwrap_or(0.0),
        );
        Some(took)
    }
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used)]

    use super::*;

    fn opus() -> Listed {
        Listed {
            id: "opus".into(),
            name: "Opus".into(),
            price: Some(25.0),
            input_price: Some(5.0),
            cache_write_price: Some(6.25),
            max_tokens: Some(1000),
            class: "anthropic".into(),
            revision: vec![5],
            images: true,
        }
    }

    #[test]
    fn the_most_counts_the_whole_answer_and_a_picture_by_what_it_shows() {
        let body = br#"{"modelId":"a/opus","options":{"maxTokens":90000},"context":{"tools":[{"name":"yield"}]}}"#;
        let request = Request::read(body);
        assert!(request.of_a_helper());
        let words = money(body.len().div_ceil(3) as u64, 6.25);
        // No longer an answer than the model gives.
        assert_eq!(most(&request, body, &opus()), Some(words + 25_000));
        let picture = format!("{{\"data\":\"{}\"}}", "A".repeat(3_000_000));
        let held = most(&request, picture.as_bytes(), &opus()).unwrap();
        assert!(held < 25_000 + money(6000, 6.25), "{held}");
        let unknown = Listed {
            price: None,
            ..opus()
        };
        assert_eq!(most(&request, body, &unknown), None);
    }

    #[test]
    fn what_was_taken_is_the_last_word_however_the_answer_is_cut_into_pieces() {
        let stream = concat!(
            ": keepalive\n\n",
            r#"data: {"type":"text_delta","partial":{"usage":{"input":10,"cost":{"total":0.00005}},"content":[{"text":"abcdef"}]}}"#,
            "\n\n",
            r#"data: {"type":"done","message":{"usage":{"input":10,"output":4,"cacheWrite":8,"cost":{"total":0.0002,"cacheWrite":0.00005}}}}"#,
            "\n\ndata: [DONE]\n\n",
        );
        for size in [1, 7, 4096] {
            let mut answer = Answer::default();
            stream.as_bytes().chunks(size).for_each(|p| answer.feed(p));
            let took = answer.took(None).unwrap();
            assert_eq!((took.cost, took.cache_write_cost), (200, 50), "{size}");
            assert_eq!((took.input, took.output, took.cache_write), (10, 4, 8));
        }
        // Cut before its end: what was counted, and what had been written.
        let mut cut = Answer::default();
        cut.feed(
            stream
                .split_inclusive("\n\n")
                .take(2)
                .collect::<String>()
                .as_bytes(),
        );
        let took = cut.took(Some(&opus())).unwrap();
        assert_eq!((took.output, took.cost), (2, 100));
        assert_eq!(Answer::default().took(None), None);
    }
}
