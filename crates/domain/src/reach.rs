//! The list of addresses a person narrows an agent to, as it is written and kept. A computer holds a job to it; without
//! one an agent connects anywhere on the internet.

/// The most addresses of one list.
pub const MOST: usize = 50;
/// The longest name there is.
const LONGEST: usize = 253;

/// One address as the list keeps it: `host`, `host:port`, `host:*` or `*.name`, where a host is a name or an address.
/// A whole web address is taken for its host. Nothing else is one: not the whole internet, which is the list left out,
/// and not this computer, which is asked when a job reaches it.
#[must_use]
pub fn entry(written: &str) -> Option<String> {
    let text = written.trim().to_ascii_lowercase();
    // A page pasted from the browser is its host.
    let text = match text.split_once("://") {
        Some(("http" | "https", rest)) => rest.split(['/', '?', '#']).next()?.to_owned(),
        Some(_) => return None,
        None => text.strip_suffix('/').unwrap_or(&text).to_owned(),
    };
    let (host, port) = match text.strip_prefix('[') {
        Some(rest) => {
            let (host, after) = rest.split_once(']')?;
            host.parse::<std::net::Ipv6Addr>().ok()?;
            let port = match after {
                "" => None,
                after => Some(after.strip_prefix(':')?),
            };
            (format!("[{host}]"), port)
        }
        None => match text.split_once(':') {
            Some((host, port)) => (host.to_owned(), Some(port)),
            None => (text.clone(), None),
        },
    };
    let host = match host.strip_suffix('.') {
        Some(host) => host.to_owned(),
        None => host,
    };
    if !host.starts_with('[') && !named(&host) {
        return None;
    }
    match port {
        None => Some(host),
        Some("*") => Some(format!("{host}:*")),
        Some(port) => {
            let port: u16 = port.parse().ok().filter(|port| *port > 0)?;
            Some(format!("{host}:{port}"))
        }
    }
}

/// A name with at least one dot, everything under it with `*.` before, or an address of the fourth version.
fn named(host: &str) -> bool {
    let name = host.strip_prefix("*.").unwrap_or(host);
    let label = |label: &str| {
        !label.is_empty()
            && label.len() <= 63
            && label
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
    };
    name.len() <= LONGEST
        && name.contains('.')
        && name.split('.').all(label)
        && name != "localhost.localdomain"
        // A number that is not an address, as 127.1, is read as one by some programs.
        && (name.parse::<std::net::Ipv4Addr>().is_ok()
            || name.rsplit('.').next().is_some_and(|top| {
                top.bytes().any(|b| b.is_ascii_alphabetic()) && !top.starts_with("0x")
            }))
}

/// A list as it is kept: each entry as [`entry`] writes it, once. Nothing when one is no address or there are too many.
#[must_use]
pub fn list(written: &[String]) -> Option<Vec<String>> {
    let mut list = Vec::with_capacity(written.len().min(MOST));
    for one in written {
        let one = entry(one)?;
        if !list.contains(&one) {
            list.push(one);
        }
    }
    (list.len() <= MOST).then_some(list)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_address_is_kept_as_it_will_be_matched() {
        for (written, kept) in [
            ("GitHub.com", "github.com"),
            (" https://example.com/a/page?q=1 ", "example.com"),
            ("example.com.", "example.com"),
            ("example.com/", "example.com"),
            ("*.example.com:8443", "*.example.com:8443"),
            ("192.0.2.7:*", "192.0.2.7:*"),
            ("[2001:db8::1]:443", "[2001:db8::1]:443"),
        ] {
            assert_eq!(entry(written).as_deref(), Some(kept), "{written}");
        }
    }

    #[test]
    fn the_whole_internet_this_computer_and_what_is_no_address_are_not_entries() {
        for written in [
            "",
            "*",
            "*.com",
            "localhost",
            "localhost:5432",
            "ftp://example.com",
            "user@example.com",
            "exa mple.com",
            "gіthub.com",
            "127.1",
            "0x7f.1",
            "example.com:0",
            "example.com:65536",
            "example.com:443:1",
            "[example.com]",
        ] {
            assert_eq!(entry(written), None, "{written}");
        }
    }

    #[test]
    fn a_list_says_each_address_once_and_is_not_endless() {
        let twice = ["example.com".to_owned(), "https://example.com/".to_owned()];
        assert_eq!(list(&twice), Some(vec!["example.com".to_owned()]));
        let many: Vec<_> = (0..=MOST).map(|n| format!("h{n}.example.com")).collect();
        assert_eq!(list(&many), None);
        assert_eq!(list(&["*".to_owned()]), None);
        assert_eq!(list(&[]), Some(Vec::new()));
    }
}
