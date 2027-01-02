//! A program of a job that connects to this computer's own address finds nothing there: the job has a network of its
//! own. The kernel tells this helper of each connect before it is made, and where the job itself listens nowhere on the
//! port the person is asked, through the proxy. A yes puts a listener there that leads to their program, and the
//! connect then goes on as the program made it.
//!
//! Nothing is kept from the job by this: the network namespace does that, and what is read of a program here is only a
//! hint of what to ask. A kernel that cannot tell, before Linux 5.5 or with another already told, refuses the connect
//! as before.

// The two calls of the kernel this needs have no wrapper: installing a filter that tells, and answering it.
#![allow(unsafe_code)]

use super::{SOCKET, listen};
use crate::wall::{programs, proxy};
use std::{
    collections::HashMap,
    io,
    net::{IpAddr, Ipv4Addr, Ipv6Addr, SocketAddr},
    os::{
        fd::{AsRawFd, FromRawFd, OwnedFd},
        unix::fs::FileExt,
    },
    sync::{Arc, Mutex, PoisonError},
    time::Duration,
};
use tokio::{io::AsyncWriteExt, net::UnixStream, sync::mpsc, task::JoinHandle};

const SET_MODE_FILTER: libc::c_ulong = 1;
const NEW_LISTENER: libc::c_ulong = 1 << 3;
/// Since 5.19: once the helper has been told, only a signal that kills takes the call back.
const WAIT_KILLABLE: libc::c_ulong = 1 << 5;
const RECEIVE: u64 = 0xc050_2100;
const SEND: u64 = 0xc018_2101;
/// The second is what kernels before 5.17 call it.
const STILL_THERE: [u64; 2] = [0x4008_2102, 0x8008_2102];
const GO_ON: u32 = 1;
#[cfg(target_arch = "x86_64")]
const ARCH: u32 = 0xc000_003e;
#[cfg(target_arch = "aarch64")]
const ARCH: u32 = 0xc000_00b7;

/// Starts `command` with a filter that tells of its connects and binds, and of those of all it starts, and gives what
/// tells. The filter is of one thread, which the command is started from: the helper's own calls are not told.
pub(super) fn spawn(
    mut command: std::process::Command,
) -> io::Result<(std::process::Child, Option<OwnedFd>)> {
    let started = std::thread::spawn(move || {
        let told = filter().ok();
        command.spawn().map(|child| (child, told))
    });
    started
        .join()
        .map_err(|_| io::Error::other("the program could not be started"))?
}

fn filter() -> io::Result<OwnedFd> {
    let release = rustix::system::uname();
    let mut version = release
        .release()
        .to_bytes()
        .split(|b| !b.is_ascii_digit())
        .map(|n| std::str::from_utf8(n).ok()?.parse::<u32>().ok());
    // Before 5.5 the kernel tells and cannot be answered "go on".
    if (version.next().flatten(), version.next().flatten()) < (Some(5), Some(5)) {
        return Err(io::ErrorKind::Unsupported.into());
    }
    const fn step(code: u16, jt: u8, jf: u8, k: u32) -> libc::sock_filter {
        libc::sock_filter { code, jt, jf, k }
    }
    // Loads a word, jumps where it equals, returns.
    let (load, equals, give) = (0x20, 0x15, 0x06);
    let mut filter = [
        step(load, 0, 0, 4),
        step(equals, 0, 3, ARCH),
        step(load, 0, 0, 0),
        step(equals, 2, 0, libc::SYS_connect as u32),
        step(equals, 1, 0, libc::SYS_bind as u32),
        step(give, 0, 0, libc::SECCOMP_RET_ALLOW),
        step(give, 0, 0, libc::SECCOMP_RET_USER_NOTIF),
    ];
    let program = libc::sock_fprog {
        len: filter.len() as u16,
        filter: filter.as_mut_ptr(),
    };
    // SAFETY: `program` points at the filter above, which lives through the calls.
    let install = |flags: libc::c_ulong| unsafe {
        libc::syscall(
            libc::SYS_seccomp,
            SET_MODE_FILTER,
            flags,
            &raw const program,
        )
    };
    let mut fd = install(NEW_LISTENER | WAIT_KILLABLE);
    if fd < 0 {
        fd = install(NEW_LISTENER);
    }
    if fd < 0 {
        return Err(io::Error::last_os_error());
    }
    // SAFETY: the kernel just made this descriptor for us, and nothing else holds it.
    Ok(unsafe { OwnedFd::from_raw_fd(fd as i32) })
}

/// What the kernel says of one call that waits.
struct Call {
    id: u64,
    thread: u32,
    connect: bool,
    fd: i32,
    address: u64,
    length: u64,
}

/// Reads the calls as they come, on a thread of its own, until nothing is left that could make one.
fn receive(told: Arc<OwnedFd>, calls: mpsc::UnboundedSender<Call>) {
    loop {
        let mut wait = [rustix::event::PollFd::new(
            &*told,
            rustix::event::PollFlags::IN,
        )];
        match rustix::event::poll(&mut wait, None) {
            Ok(_) => {}
            Err(rustix::io::Errno::INTR) => continue,
            Err(_) => return,
        }
        if !wait[0].revents().contains(rustix::event::PollFlags::IN) {
            return;
        }
        // SAFETY: a zeroed `seccomp_notif` is what the kernel asks to be given.
        let mut notice: libc::seccomp_notif = unsafe { std::mem::zeroed() };
        // SAFETY: the request writes one `seccomp_notif`, which this is.
        let read = unsafe { libc::ioctl(told.as_raw_fd(), RECEIVE as _, &raw mut notice) };
        // The one that called is gone.
        if read != 0 {
            continue;
        }
        let call = Call {
            id: notice.id,
            thread: notice.pid,
            connect: i64::from(notice.data.nr) == libc::SYS_connect,
            fd: notice.data.args[0] as i32,
            address: notice.data.args[1],
            length: notice.data.args[2],
        };
        if calls.send(call).is_err() {
            return;
        }
    }
}

/// The listeners that lead to programs of the person, by the address each is on.
#[derive(Default)]
pub(super) struct Opened(Mutex<HashMap<SocketAddr, JoinHandle<()>>>);

impl Opened {
    fn all(&self) -> std::sync::MutexGuard<'_, HashMap<SocketAddr, JoinHandle<()>>> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Listens at `address` and passes what comes there to the proxy after `ask`. One that cannot be taken, as below
    /// 1024 or where the job listens, is left: that port is reached through the proxy only.
    pub(super) async fn at(&self, address: SocketAddr, ask: String) {
        if self.all().contains_key(&address) {
            return;
        }
        if let Ok(listening) = listen(address, Some(ask)).await
            && let Some(before) = self.all().insert(address, listening)
        {
            before.abort();
        }
    }

    /// Gives the port back: the job is about to listen on it itself.
    async fn release(&self, port: u16) {
        let gone: Vec<_> = {
            let mut all = self.all();
            let there: Vec<_> = all.keys().filter(|a| a.port() == port).copied().collect();
            there.iter().filter_map(|a| all.remove(a)).collect()
        };
        for listening in gone {
            listening.abort();
            // Its socket is closed once the task is over.
            let _ = listening.await;
        }
    }

    fn on(&self, port: u16) -> bool {
        self.all().keys().any(|a| a.port() == port)
    }
}

/// Answers every call that `told` tells of.
pub(super) fn watch(told: OwnedFd, opened: Arc<Opened>, proof: String) {
    let told = Arc::new(told);
    let (calls, mut heard) = mpsc::unbounded_channel();
    let reader = told.clone();
    std::thread::spawn(move || receive(reader, calls));
    tokio::spawn(async move {
        while let Some(call) = heard.recv().await {
            let (told, opened, proof) = (told.clone(), opened.clone(), proof.clone());
            tokio::spawn(async move {
                let address = made_to(&call);
                // Read while the call still waits, or what was read is of another program.
                if !waits(&told, call.id) {
                    return;
                }
                if let Some(address) = address {
                    if !call.connect {
                        opened.release(address.port()).await;
                    } else if stream(&call) {
                        before_connecting(&told, &opened, &proof, call.id, address).await;
                    }
                }
                go_on(&told, call.id);
            });
        }
    });
}

fn go_on(told: &OwnedFd, id: u64) {
    let mut answer = libc::seccomp_notif_resp {
        id,
        val: 0,
        error: 0,
        flags: GO_ON,
    };
    // SAFETY: the request reads one `seccomp_notif_resp`, which this is. It fails only when the call is gone.
    unsafe { libc::ioctl(told.as_raw_fd(), SEND as _, &raw mut answer) };
}

fn waits(told: &OwnedFd, mut id: u64) -> bool {
    // SAFETY: both requests read one id.
    STILL_THERE
        .iter()
        .any(|request| unsafe { libc::ioctl(told.as_raw_fd(), *request as _, &raw mut id) } == 0)
}

/// The address of this computer's own the call names, if it names one: where a connect to it arrives.
fn made_to(call: &Call) -> Option<SocketAddr> {
    let length = usize::try_from(call.length).ok()?.min(28);
    let mut address = [0; 28];
    let memory = std::fs::File::open(format!("/proc/{}/mem", call.thread)).ok()?;
    memory
        .read_exact_at(&mut address[..length], call.address)
        .ok()?;
    let family = u16::from_ne_bytes([address[0], address[1]]);
    let port = u16::from_be_bytes([address[2], address[3]]);
    let ip: IpAddr = match i32::from(family) {
        libc::AF_INET if length >= 8 => {
            Ipv4Addr::from(<[u8; 4]>::try_from(&address[4..8]).ok()?).into()
        }
        libc::AF_INET6 if length >= 24 => {
            Ipv6Addr::from(<[u8; 16]>::try_from(&address[8..24]).ok()?).to_canonical()
        }
        _ => return None,
    };
    // A connect to "any address" arrives at this computer.
    let ip = match ip {
        IpAddr::V4(ip) if ip.is_unspecified() && call.connect => Ipv4Addr::LOCALHOST.into(),
        IpAddr::V6(ip) if ip.is_unspecified() && call.connect => Ipv6Addr::LOCALHOST.into(),
        ip => ip,
    };
    let here = ip.is_loopback() || (ip.is_unspecified() && !call.connect);
    (here && port != 0).then(|| SocketAddr::new(ip, port))
}

/// Whether the call is on a socket of a stream: a connect of any other only says where to send.
fn stream(call: &Call) -> bool {
    let socket = || -> Option<bool> {
        let status = std::fs::read_to_string(format!("/proc/{}/status", call.thread)).ok()?;
        let process = status.lines().find_map(|l| l.strip_prefix("Tgid:"))?;
        let process = rustix::process::Pid::from_raw(process.trim().parse().ok()?)?;
        let process =
            rustix::process::pidfd_open(process, rustix::process::PidfdFlags::empty()).ok()?;
        let theirs = rustix::process::pidfd_getfd(
            &process,
            call.fd,
            rustix::process::PidfdGetfdFlags::empty(),
        )
        .ok()?;
        let kind = rustix::net::sockopt::socket_type(&theirs).ok()?;
        Some(kind == rustix::net::SocketType::STREAM)
    };
    socket().unwrap_or(false)
}

/// Whether a program of the job listens where a connect to `port` of this computer would arrive.
fn the_jobs_own(opened: &Opened, port: u16) -> bool {
    !opened.on(port)
        && ["/proc/net/tcp", "/proc/net/tcp6"].iter().any(|table| {
            std::fs::read_to_string(table).is_ok_and(|text| {
                text.lines()
                    .filter_map(programs::row)
                    .any(|(_, at, _)| at == port)
            })
        })
}

/// Asks the person, when the job has nothing of its own there and a program of theirs does, and opens the way on a yes.
async fn before_connecting(told: &OwnedFd, opened: &Opened, proof: &str, id: u64, to: SocketAddr) {
    let port = to.port();
    if opened.on(port) || the_jobs_own(opened, port) {
        return;
    }
    let asked = async {
        let mut proxy = UnixStream::connect(SOCKET).await?;
        let ask = format!("ASK {to} HTTP/1.1\r\nproxy-authorization: Basic {proof}\r\n\r\n");
        proxy.write_all(ask.as_bytes()).await?;
        let (head, _) = proxy::head(&mut proxy, Vec::new()).await?;
        io::Result::Ok(head.first.contains(" 200 "))
    };
    tokio::pin!(asked);
    // Dropped, the question goes with the connection: the program gave up, or the job now listens there itself.
    let yes = loop {
        tokio::select! {
            answer = &mut asked => break answer.unwrap_or(false),
            () = tokio::time::sleep(Duration::from_millis(200)) => {
                if !waits(told, id) || the_jobs_own(opened, port) {
                    return;
                }
            }
        }
    };
    if !yes || the_jobs_own(opened, port) {
        return;
    }
    // At the address the program named and at both names of the computer, as `localhost` is either.
    let both = [
        to.ip(),
        Ipv4Addr::LOCALHOST.into(),
        Ipv6Addr::LOCALHOST.into(),
    ];
    for ip in both {
        let at = SocketAddr::new(ip, port);
        let named = if ip == to.ip() { to } else { at };
        let connect =
            format!("CONNECT {named} HTTP/1.1\r\nproxy-authorization: Basic {proof}\r\n\r\n");
        opened.at(at, connect).await;
    }
}
