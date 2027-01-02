//! Which programs of this computer answer on a port, as the system says it from outside any wall: the name a person is
//! shown before their yes is the program's own file, which a job has no way to choose.

use std::{
    net::{IpAddr, Ipv4Addr, Ipv6Addr, SocketAddr},
    path::PathBuf,
};

/// One address of this computer where something answers.
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord)]
pub(crate) struct Answering {
    pub at: SocketAddr,
    /// The process and the file of its program. Nothing when the system does not say, as on Linux for a program of
    /// another user.
    pub program: Option<(u32, PathBuf)>,
}

/// A socket that waits for connections.
struct Listening {
    ip: IpAddr,
    port: u16,
    /// A wildcard of the sixth version, which may take connections of the fourth too.
    both: bool,
    #[cfg(target_os = "linux")]
    inode: u64,
    #[cfg(target_os = "macos")]
    pid: Option<u32>,
}

impl Listening {
    /// Whether a connection to `to` would be taken here. A wildcard of both versions takes one of the fourth only when
    /// nothing else of the fourth is there.
    fn takes(&self, to: SocketAddr, fourth_too: bool) -> bool {
        self.port == to.port()
            && (self.ip == to.ip()
                || self.ip.is_unspecified()
                    && (self.ip.is_ipv4() == to.is_ipv4() || fourth_too && self.both))
    }
}

/// The two ways a computer names itself, which a program is asked for by: one of them, or nothing of another address.
const ITSELF: [IpAddr; 2] = [
    IpAddr::V4(Ipv4Addr::LOCALHOST),
    IpAddr::V6(Ipv6Addr::LOCALHOST),
];

/// The addresses a connection found to lead to `found`, all on this computer, is asked about: both of the computer's
/// own names for either, so that one yes is for a program however it is reached, and any other address as it is.
pub(crate) fn asked(found: &[SocketAddr]) -> Vec<SocketAddr> {
    // A connection to "any address" arrives at this computer's own.
    let there: Vec<_> = found
        .iter()
        .map(|a| match a.ip() {
            IpAddr::V4(ip) if ip.is_unspecified() => (Ipv4Addr::LOCALHOST, a.port()).into(),
            IpAddr::V6(ip) if ip.is_unspecified() => (Ipv6Addr::LOCALHOST, a.port()).into(),
            ip => SocketAddr::new(ip.to_canonical(), a.port()),
        })
        .collect();
    match there.first() {
        Some(one) if there.iter().all(|a| ITSELF.contains(&a.ip())) => {
            ITSELF.map(|ip| SocketAddr::new(ip, one.port())).to_vec()
        }
        _ => there,
    }
}

/// The name a yes for the programs at `asked` is kept under.
pub(crate) fn base(asked: &[SocketAddr]) -> Option<String> {
    let first = asked.first()?.ip();
    Some(if ITSELF.contains(&first) {
        "localhost".to_owned()
    } else {
        first.to_string()
    })
}

/// Where of `asked`, all on one port, something answers, and what.
pub(crate) async fn answering(asked: &[SocketAddr]) -> Vec<Answering> {
    let Some(port) = asked.first().map(SocketAddr::port) else {
        return Vec::new();
    };
    let listening = listening(port).await;
    let mut found = Vec::new();
    for to in asked {
        let mut there: Vec<_> = listening.iter().filter(|l| l.takes(*to, false)).collect();
        if there.is_empty() && to.is_ipv4() {
            there = listening.iter().filter(|l| l.takes(*to, true)).collect();
        }
        for one in there {
            found.push(Answering {
                at: *to,
                program: program(one).await,
            });
        }
    }
    found.sort_unstable();
    found.dedup();
    found
}

#[cfg(target_os = "linux")]
async fn listening(port: u16) -> Vec<Listening> {
    let mut found = Vec::new();
    for table in ["/proc/net/tcp", "/proc/net/tcp6"] {
        let Ok(text) = tokio::fs::read_to_string(table).await else {
            continue;
        };
        found.extend(
            text.lines()
                .filter_map(row)
                .filter(|(_, p, _)| *p == port)
                .map(|(ip, port, inode)| Listening {
                    ip,
                    port,
                    both: ip == IpAddr::from(Ipv6Addr::UNSPECIFIED),
                    inode,
                }),
        );
    }
    found
}

/// The address, port and inode of a row of `/proc/net/tcp` or `tcp6` that listens.
#[cfg(target_os = "linux")]
pub(crate) fn row(line: &str) -> Option<(IpAddr, u16, u64)> {
    let mut fields = line.split_whitespace().skip(1);
    let local = fields.next()?;
    // 0A is LISTEN.
    if fields.nth(1)? != "0A" {
        return None;
    }
    let inode = fields.nth(5)?.parse().ok()?;
    let (address, port) = local.split_once(':')?;
    let port = u16::from_str_radix(port, 16).ok()?;
    // Each group of four bytes is written as the machine holds it.
    let word = |at: usize| {
        u32::from_str_radix(address.get(at..at + 8)?, 16)
            .ok()
            .map(u32::to_ne_bytes)
    };
    let ip = match address.len() {
        8 => IpAddr::from(Ipv4Addr::from(word(0)?)),
        32 => {
            let mut bytes = [0; 16];
            for (n, four) in bytes.as_chunks_mut::<4>().0.iter_mut().enumerate() {
                four.copy_from_slice(&word(n * 8)?);
            }
            Ipv6Addr::from(bytes).to_canonical()
        }
        _ => return None,
    };
    Some((ip, port, inode))
}

/// The process that holds the socket, looked for among those this user may look into.
#[cfg(target_os = "linux")]
async fn program(listening: &Listening) -> Option<(u32, PathBuf)> {
    let socket = PathBuf::from(format!("socket:[{}]", listening.inode));
    tokio::task::spawn_blocking(move || {
        let processes = std::fs::read_dir("/proc").ok()?;
        let mut pids: Vec<u32> = processes
            .filter_map(|entry| entry.ok()?.file_name().to_str()?.parse().ok())
            .collect();
        // The first of those that share it is the one that made it, as a server with workers.
        pids.sort_unstable();
        pids.into_iter().find_map(|pid| {
            let open = std::fs::read_dir(format!("/proc/{pid}/fd")).ok()?;
            open.filter_map(Result::ok)
                .any(|fd| std::fs::read_link(fd.path()).is_ok_and(|link| link == socket))
                .then(|| std::fs::read_link(format!("/proc/{pid}/exe")).ok())?
                .map(|exe| (pid, exe))
        })
    })
    .await
    .ok()?
}

/// macOS: `netstat` says the process of every socket that listens, whoever's it is.
#[cfg(target_os = "macos")]
async fn listening(port: u16) -> Vec<Listening> {
    let Ok(out) = tokio::process::Command::new("/usr/sbin/netstat")
        .args(["-anv", "-p", "tcp"])
        .kill_on_drop(true)
        .output()
        .await
    else {
        return Vec::new();
    };
    String::from_utf8_lossy(&out.stdout)
        .lines()
        .filter_map(netstat)
        .filter(|l| l.port == port)
        .collect()
}

/// A row of `netstat -anv` that listens. The address is before the last dot, and the process is written `name:pid`
/// after four numbers, its name with its spaces.
#[cfg(target_os = "macos")]
fn netstat(line: &str) -> Option<Listening> {
    let fields: Vec<_> = line.split_whitespace().collect();
    let (&proto, &local, &state) = (fields.first()?, fields.get(3)?, fields.get(5)?);
    if !proto.starts_with("tcp") || state != "LISTEN" {
        return None;
    }
    let (address, port) = local.rsplit_once('.')?;
    let ip = match address {
        "*" if proto == "tcp4" => Ipv4Addr::UNSPECIFIED.into(),
        "*" => Ipv6Addr::UNSPECIFIED.into(),
        address => address.split('%').next()?.parse::<IpAddr>().ok()?,
    };
    let pid = fields
        .iter()
        .skip(10)
        // The last, since a program chooses its own name and may write a colon and a number in it.
        .filter_map(|field| field.rsplit_once(':')?.1.parse().ok())
        .next_back();
    Some(Listening {
        ip,
        port: port.parse().ok()?,
        both: proto == "tcp46",
        pid,
    })
}

#[cfg(target_os = "macos")]
async fn program(listening: &Listening) -> Option<(u32, PathBuf)> {
    let pid = listening.pid?;
    let out = tokio::process::Command::new("/bin/ps")
        .args(["-p", &pid.to_string(), "-o", "comm="])
        .kill_on_drop(true)
        .output()
        .await
        .ok()?;
    let path = String::from_utf8(out.stdout).ok()?;
    let path = path.trim_end_matches('\n');
    (!path.is_empty()).then(|| (pid, PathBuf::from(path)))
}

#[cfg(not(any(target_os = "linux", target_os = "macos")))]
async fn listening(_: u16) -> Vec<Listening> {
    Vec::new()
}

#[cfg(not(any(target_os = "linux", target_os = "macos")))]
async fn program(_: &Listening) -> Option<(u32, PathBuf)> {
    None
}

#[cfg(test)]
#[allow(clippy::unwrap_used)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn a_port_is_answered_by_the_program_that_listens_there_and_no_other() {
        let listener = std::net::TcpListener::bind(("127.0.0.1", 0)).unwrap();
        let port = listener.local_addr().unwrap().port();
        let both = [
            SocketAddr::from((Ipv4Addr::LOCALHOST, port)),
            SocketAddr::from((Ipv6Addr::LOCALHOST, port)),
        ];
        let found = answering(&both).await;
        assert_eq!(found.len(), 1, "{found:?}");
        assert_eq!(found[0].at, both[0]);
        let (pid, path) = found[0].program.clone().unwrap();
        assert_eq!(pid, std::process::id());
        assert_eq!(
            path.file_name(),
            std::env::current_exe().unwrap().file_name()
        );
        drop(listener);
        assert!(answering(&both).await.is_empty());
    }
}
