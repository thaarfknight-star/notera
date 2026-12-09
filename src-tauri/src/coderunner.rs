use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LanguageRuntimeInfo {
    pub id: String,
    pub name: String,
    pub extension: String,
    pub installed: bool,
    pub version: Option<String>,
    pub executable: Option<String>,
    pub compiled: bool,
    pub install_hint_fa: String,
    pub install_hint_en: String,
    pub install_cmd: String,
    pub download_url: String,
    pub default_code: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CodeRunResult {
    pub ok: bool,
    pub stdout: String,
    pub stderr: String,
    pub exit_code: Option<i32>,
    pub duration_ms: u64,
    pub timed_out: bool,
    pub stage: String,
    pub command_line: String,
}

struct LangSpec {
    id: &'static str,
    name: &'static str,
    extension: &'static str,
    compiled: bool,
    install_hint_fa: &'static str,
    install_hint_en: &'static str,
    install_cmd: &'static str,
    download_url: &'static str,
    default_code: &'static str,
}

const LANG_SPECS: &[LangSpec] = &[
    LangSpec {
        id: "python",
        name: "Python",
        extension: "py",
        compiled: false,
        install_hint_fa: "برای اجرای کد پایتون، Python 3 را نصب کنید و گزینه Add to PATH را فعال نمایید.",
        install_hint_en: "Install Python 3 and make sure 'Add Python to PATH' is enabled.",
        install_cmd: "winget install Python.Python.3.12",
        download_url: "https://www.python.org/downloads/",
        default_code: "def greet(name):\n    return f\"Hello, {name}!\"\n\nprint(greet(\"Notera\"))\nfor i in range(1, 6):\n    print(f\"{i}^2 = {i * i}\")\n",
    },
    LangSpec {
        id: "javascript",
        name: "JavaScript (Node.js)",
        extension: "js",
        compiled: false,
        install_hint_fa: "برای اجرای کد جاوااسکریپت، Node.js (نسخه LTS) را نصب کنید.",
        install_hint_en: "Install Node.js (LTS) to run JavaScript code.",
        install_cmd: "winget install OpenJS.NodeJS.LTS",
        download_url: "https://nodejs.org/",
        default_code: "const nums = [1, 2, 3, 4, 5];\nconst sum = nums.reduce((a, b) => a + b, 0);\nconsole.log(\"Sum:\", sum);\n",
    },
    LangSpec {
        id: "typescript",
        name: "TypeScript",
        extension: "ts",
        compiled: false,
        install_hint_fa: "برای اجرای مستقیم TypeScript یکی از ابزارهای tsx، Bun یا Deno را نصب کنید.",
        install_hint_en: "Install tsx (npm i -g tsx), Bun, or Deno to run TypeScript directly.",
        install_cmd: "npm install -g tsx",
        download_url: "https://www.typescriptlang.org/",
        default_code: "interface Student {\n  name: string;\n  score: number;\n}\n\nconst s: Student = { name: \"Ali\", score: 19.5 };\nconsole.log(`${s.name}: ${s.score}/20`);\n",
    },
    LangSpec {
        id: "c",
        name: "C (GCC / Clang)",
        extension: "c",
        compiled: true,
        install_hint_fa: "برای کامپایل و اجرای زبان C، کامپایلر GCC (مثلاً MSYS2/MinGW-w64) یا Clang را نصب کنید.",
        install_hint_en: "Install GCC (MinGW-w64 / MSYS2) or Clang to compile and run C.",
        install_cmd: "winget install BrechtSanders.WinLibs.POSIX.UCRT",
        download_url: "https://winlibs.com/",
        default_code: "#include <stdio.h>\n\nint main(void) {\n    printf(\"Hello from C in Notera!\\n\");\n    return 0;\n}\n",
    },
    LangSpec {
        id: "cpp",
        name: "C++ (G++ / Clang++)",
        extension: "cpp",
        compiled: true,
        install_hint_fa: "برای کامپایل و اجرای C++، کامپایلر g++ (MinGW-w64 / WinLibs) یا clang++ را نصب کنید.",
        install_hint_en: "Install g++ (MinGW-w64 / WinLibs) or clang++ to compile and run C++.",
        install_cmd: "winget install BrechtSanders.WinLibs.POSIX.UCRT",
        download_url: "https://winlibs.com/",
        default_code: "#include <iostream>\n#include <vector>\n\nint main() {\n    std::vector<int> v = {2, 4, 6, 8};\n    for (int x : v) std::cout << x << \" \";\n    std::cout << std::endl;\n    return 0;\n}\n",
    },
    LangSpec {
        id: "java",
        name: "Java (JDK)",
        extension: "java",
        compiled: true,
        install_hint_fa: "برای کامپایل و اجرای جاوا، Java Development Kit (JDK 17 یا 21) را نصب کنید.",
        install_hint_en: "Install Java Development Kit (JDK 17 or 21) with javac and java on PATH.",
        install_cmd: "winget install EclipseAdoptium.Temurin.21.JDK",
        download_url: "https://adoptium.net/",
        default_code: "public class Main {\n    public static void main(String[] args) {\n        System.out.println(\"Hello from Java in Notera!\");\n    }\n}\n",
    },
    LangSpec {
        id: "rust",
        name: "Rust",
        extension: "rs",
        compiled: true,
        install_hint_fa: "برای کامپایل و اجرای Rust، ابزار rustup (شامل rustc و cargo) را نصب کنید.",
        install_hint_en: "Install Rust via rustup so rustc is available on PATH.",
        install_cmd: "winget install Rustlang.Rustup",
        download_url: "https://rustup.rs/",
        default_code: "fn main() {\n    let nums = [1, 2, 3, 4, 5];\n    let sum: i32 = nums.iter().sum();\n    println!(\"Sum = {sum}\");\n}\n",
    },
    LangSpec {
        id: "go",
        name: "Go",
        extension: "go",
        compiled: true,
        install_hint_fa: "برای اجرای کد Go، بسته رسمی Go را نصب کنید.",
        install_hint_en: "Install Go from go.dev to run Go programs.",
        install_cmd: "winget install GoLang.Go",
        download_url: "https://go.dev/dl/",
        default_code: "package main\n\nimport \"fmt\"\n\nfunc main() {\n    fmt.Println(\"Hello from Go in Notera!\")\n}\n",
    },
    LangSpec {
        id: "csharp",
        name: "C# (.NET)",
        extension: "cs",
        compiled: true,
        install_hint_fa: "برای کامپایل و اجرای C#، کیت توسعه .NET SDK (نسخه 8 یا جدیدتر) را نصب کنید.",
        install_hint_en: "Install .NET SDK 8+ to compile and run C# code.",
        install_cmd: "winget install Microsoft.DotNet.SDK.8",
        download_url: "https://dotnet.microsoft.com/download",
        default_code: "using System;\n\nConsole.WriteLine(\"Hello from C# in Notera!\");\n",
    },
    LangSpec {
        id: "php",
        name: "PHP",
        extension: "php",
        compiled: false,
        install_hint_fa: "برای اجرای کد PHP، مفسر PHP را نصب و به PATH اضافه کنید.",
        install_hint_en: "Install PHP CLI and add it to your system PATH.",
        install_cmd: "winget install PHP.PHP",
        download_url: "https://www.php.net/downloads.php",
        default_code: "<?php\necho \"Hello from PHP in Notera!\\n\";\n",
    },
    LangSpec {
        id: "ruby",
        name: "Ruby",
        extension: "rb",
        compiled: false,
        install_hint_fa: "برای اجرای کد Ruby، مفسر RubyInstaller را نصب کنید.",
        install_hint_en: "Install Ruby to execute Ruby scripts.",
        install_cmd: "winget install RubyInstallerTeam.Ruby.3.3",
        download_url: "https://rubyinstaller.org/",
        default_code: "puts \"Hello from Ruby in Notera!\"\n",
    },
    LangSpec {
        id: "shell",
        name: "Shell (PowerShell / Bash)",
        extension: "sh",
        compiled: false,
        install_hint_fa: "در ویندوز PowerShell و در لینوکس/مک Bash به صورت پیش‌فرض در دسترس است.",
        install_hint_en: "PowerShell on Windows or Bash on Linux/macOS is used automatically.",
        install_cmd: "winget install Microsoft.PowerShell",
        download_url: "https://github.com/PowerShell/PowerShell",
        default_code: "echo \"Hello from Terminal in Notera!\"\n",
    },
];

fn find_spec(lang_id: &str) -> Option<&'static LangSpec> {
    let key = lang_id.trim().to_ascii_lowercase();
    LANG_SPECS.iter().find(|s| s.id == key)
}

fn default_extension(spec: &LangSpec) -> String {
    if spec.id == "shell" && cfg!(target_os = "windows") {
        "ps1".to_string()
    } else {
        spec.extension.to_string()
    }
}

pub fn detect_java_class_name(code: &str) -> String {
    for line in code.lines() {
        let trimmed = line.trim();
        if let Some(rest) = trimmed.strip_prefix("public class ") {
            let name: String = rest
                .chars()
                .take_while(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '$')
                .collect();
            if !name.is_empty() {
                return name;
            }
        }
    }
    "Main".to_string()
}

pub fn sanitize_file_stem(name: &str) -> String {
    let cleaned: String = name
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '_' || c == '-' {
                c
            } else {
                '_'
            }
        })
        .collect();
    let trimmed = cleaned.trim_matches('_');
    if trimmed.is_empty() {
        "snippet".to_string()
    } else {
        trimmed.to_string()
    }
}

#[cfg(not(any(target_os = "android", target_os = "ios")))]
mod desktop {
    use super::*;
    use std::io::{Read, Write};
    use std::path::{Path, PathBuf};
    use std::process::{Command, Stdio};
    use std::time::{Duration, Instant};

    const MAX_OUTPUT_BYTES: usize = 256 * 1024;
    const EXEC_TIMEOUT_SECS: u64 = 15;
    const PROBE_TIMEOUT_MS: u64 = 5000;

    fn configure_cmd(cmd: &mut Command) {
        #[cfg(target_os = "windows")]
        {
            use std::os::windows::process::CommandExt;
            const CREATE_NO_WINDOW: u32 = 0x0800_0000;
            cmd.creation_flags(CREATE_NO_WINDOW);
        }
    }

    fn read_capped<R: Read>(mut reader: R) -> String {
        let mut buf = Vec::new();
        let mut chunk = [0u8; 4096];
        let mut truncated = false;
        while let Ok(n) = reader.read(&mut chunk) {
            if n == 0 {
                break;
            }
            if buf.len() + n <= MAX_OUTPUT_BYTES {
                buf.extend_from_slice(&chunk[..n]);
            } else {
                let remaining = MAX_OUTPUT_BYTES.saturating_sub(buf.len());
                if remaining > 0 {
                    buf.extend_from_slice(&chunk[..remaining]);
                }
                truncated = true;
                break;
            }
        }
        let mut out = String::from_utf8_lossy(&buf).into_owned();
        if truncated {
            out.push_str("\n...[output truncated at 256 KB]");
        }
        out
    }

    fn user_home_dir() -> Option<PathBuf> {
        std::env::var_os("USERPROFILE")
            .or_else(|| std::env::var_os("HOME"))
            .map(PathBuf::from)
    }

    /// Collect well-known toolchain bin directories that may not yet be in the GUI process PATH
    /// (e.g., `%USERPROFILE%\.cargo\bin` after installing Rust via rustup on Windows).
    fn extra_search_dirs(lang_id: &str) -> Vec<PathBuf> {
        let mut dirs = Vec::new();
        let home = user_home_dir();

        match lang_id {
            "rust" => {
                if let Some(cargo_home) = std::env::var_os("CARGO_HOME") {
                    dirs.push(PathBuf::from(cargo_home).join("bin"));
                }
                if let Some(ref h) = home {
                    dirs.push(h.join(".cargo").join("bin"));
                }
                #[cfg(target_os = "windows")]
                {
                    if let Some(rustup_home) = std::env::var_os("RUSTUP_HOME") {
                        let tc = PathBuf::from(rustup_home).join("toolchains");
                        if let Ok(entries) = std::fs::read_dir(tc) {
                            for entry in entries.flatten() {
                                dirs.push(entry.path().join("bin"));
                            }
                        }
                    } else if let Some(ref h) = home {
                        let tc = h.join(".rustup").join("toolchains");
                        if let Ok(entries) = std::fs::read_dir(tc) {
                            for entry in entries.flatten() {
                                dirs.push(entry.path().join("bin"));
                            }
                        }
                    }
                }
            }
            "python" => {
                #[cfg(target_os = "windows")]
                {
                    if let Some(local) = std::env::var_os("LOCALAPPDATA") {
                        let py_root = PathBuf::from(local).join("Programs").join("Python");
                        if let Ok(entries) = std::fs::read_dir(py_root) {
                            for entry in entries.flatten() {
                                dirs.push(entry.path());
                            }
                        }
                    }
                    if let Ok(entries) = std::fs::read_dir("C:\\") {
                        for entry in entries.flatten() {
                            let name = entry.file_name().to_string_lossy().to_ascii_lowercase();
                            if name.starts_with("python3") {
                                dirs.push(entry.path());
                            }
                        }
                    }
                }
            }
            "javascript" | "typescript" => {
                #[cfg(target_os = "windows")]
                {
                    if let Some(pf) = std::env::var_os("ProgramFiles") {
                        dirs.push(PathBuf::from(pf).join("nodejs"));
                    }
                    if let Some(appdata) = std::env::var_os("APPDATA") {
                        dirs.push(PathBuf::from(appdata).join("npm"));
                    }
                }
                if let Some(ref h) = home {
                    dirs.push(h.join(".bun").join("bin"));
                    dirs.push(h.join(".deno").join("bin"));
                }
            }
            "go" => {
                #[cfg(target_os = "windows")]
                {
                    if let Some(pf) = std::env::var_os("ProgramFiles") {
                        dirs.push(PathBuf::from(pf).join("Go").join("bin"));
                    }
                }
                #[cfg(not(target_os = "windows"))]
                {
                    dirs.push(PathBuf::from("/usr/local/go/bin"));
                }
                if let Some(ref h) = home {
                    dirs.push(h.join("go").join("bin"));
                }
            }
            "java" => {
                if let Some(jh) = std::env::var_os("JAVA_HOME") {
                    dirs.push(PathBuf::from(jh).join("bin"));
                }
                #[cfg(target_os = "windows")]
                {
                    if let Some(pf) = std::env::var_os("ProgramFiles") {
                        let pf_p = PathBuf::from(pf);
                        for vendor in ["Eclipse Adoptium", "Java", "Microsoft", "Zulu"] {
                            if let Ok(entries) = std::fs::read_dir(pf_p.join(vendor)) {
                                for entry in entries.flatten() {
                                    dirs.push(entry.path().join("bin"));
                                }
                            }
                        }
                    }
                }
            }
            "c" | "cpp" => {
                #[cfg(target_os = "windows")]
                {
                    for p in [
                        "C:\\msys64\\ucrt64\\bin",
                        "C:\\msys64\\mingw64\\bin",
                        "C:\\mingw64\\bin",
                        "C:\\Program Files\\LLVM\\bin",
                    ] {
                        dirs.push(PathBuf::from(p));
                    }
                }
            }
            "csharp" => {
                #[cfg(target_os = "windows")]
                {
                    if let Some(pf) = std::env::var_os("ProgramFiles") {
                        dirs.push(PathBuf::from(pf).join("dotnet"));
                    }
                }
                if let Some(ref h) = home {
                    dirs.push(h.join(".dotnet"));
                }
            }
            "php" => {
                #[cfg(target_os = "windows")]
                {
                    for p in ["C:\\php", "C:\\xampp\\php"] {
                        dirs.push(PathBuf::from(p));
                    }
                }
            }
            "ruby" => {
                #[cfg(target_os = "windows")]
                {
                    if let Ok(entries) = std::fs::read_dir("C:\\") {
                        for entry in entries.flatten() {
                            let name = entry.file_name().to_string_lossy().to_ascii_lowercase();
                            if name.starts_with("ruby") {
                                dirs.push(entry.path().join("bin"));
                            }
                        }
                    }
                }
            }
            _ => {}
        }

        #[cfg(not(target_os = "windows"))]
        {
            dirs.push(PathBuf::from("/opt/homebrew/bin"));
            dirs.push(PathBuf::from("/usr/local/bin"));
        }

        dirs
    }

    fn resolve_program_candidates(lang_id: &str, prog: &str) -> Vec<String> {
        let mut out = vec![prog.to_string()];
        let exe_names: Vec<String> = if cfg!(target_os = "windows") {
            vec![
                format!("{prog}.exe"),
                format!("{prog}.cmd"),
                format!("{prog}.bat"),
            ]
        } else {
            vec![prog.to_string()]
        };

        for dir in extra_search_dirs(lang_id) {
            if !dir.is_dir() {
                continue;
            }
            for name in &exe_names {
                let candidate = dir.join(name);
                if candidate.is_file() {
                    let s = candidate.to_string_lossy().into_owned();
                    if !out.contains(&s) {
                        out.push(s);
                    }
                }
            }
        }
        out
    }

    fn build_augmented_path(exe_path: &str) -> Option<std::ffi::OsString> {
        let p = Path::new(exe_path);
        let parent = p.parent()?;
        if !parent.is_dir() {
            return None;
        }
        let mut paths = vec![parent.to_path_buf()];
        if let Some(existing) = std::env::var_os("PATH") {
            paths.extend(std::env::split_paths(&existing));
        }
        std::env::join_paths(paths).ok()
    }

    struct ProcessOutcome {
        stdout: String,
        stderr: String,
        exit_code: Option<i32>,
        timed_out: bool,
        duration_ms: u64,
    }

    fn run_command_with_timeout(
        program: &str,
        args: &[&str],
        cwd: Option<&Path>,
        stdin_text: Option<&str>,
        timeout: Duration,
    ) -> Result<ProcessOutcome, String> {
        let mut cmd = Command::new(program);
        cmd.args(args)
            .stdin(if stdin_text.is_some() {
                Stdio::piped()
            } else {
                Stdio::null()
            })
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .env("PYTHONIOENCODING", "utf-8")
            .env("PYTHONUTF8", "1");
        if let Some(aug_path) = build_augmented_path(program) {
            cmd.env("PATH", aug_path);
        }
        if let Some(dir) = cwd {
            cmd.current_dir(dir);
        }
        configure_cmd(&mut cmd);

        let start = Instant::now();
        let mut child = cmd
            .spawn()
            .map_err(|e| format!("Failed to start `{program}`: {e}"))?;

        if let Some(input) = stdin_text {
            if let Some(mut child_stdin) = child.stdin.take() {
                let _ = child_stdin.write_all(input.as_bytes());
            }
        }

        let stdout_pipe = child.stdout.take();
        let stderr_pipe = child.stderr.take();

        let out_handle =
            std::thread::spawn(move || stdout_pipe.map(read_capped).unwrap_or_default());
        let err_handle =
            std::thread::spawn(move || stderr_pipe.map(read_capped).unwrap_or_default());

        let mut timed_out = false;
        let exit_code = loop {
            match child.try_wait() {
                Ok(Some(status)) => break status.code(),
                Ok(None) => {
                    if start.elapsed() >= timeout {
                        timed_out = true;
                        let _ = child.kill();
                        let _ = child.wait();
                        break None;
                    }
                    std::thread::sleep(Duration::from_millis(15));
                }
                Err(_) => break None,
            }
        };

        let stdout = out_handle.join().unwrap_or_default();
        let stderr = err_handle.join().unwrap_or_default();
        let duration_ms = start.elapsed().as_millis() as u64;

        Ok(ProcessOutcome {
            stdout,
            stderr,
            exit_code,
            timed_out,
            duration_ms,
        })
    }

    fn probe_binary(program: &str, version_args: &[&str]) -> Option<String> {
        let outcome = run_command_with_timeout(
            program,
            version_args,
            None,
            None,
            Duration::from_millis(PROBE_TIMEOUT_MS),
        )
        .ok()?;
        if outcome.timed_out {
            return None;
        }
        let combined = if !outcome.stdout.trim().is_empty() {
            outcome.stdout
        } else {
            outcome.stderr
        };
        let first_line = combined
            .lines()
            .map(str::trim)
            .find(|l| !l.is_empty())
            .unwrap_or("")
            .to_string();
        if outcome.exit_code == Some(0) || !first_line.is_empty() {
            if first_line.contains("Microsoft Store")
                || first_line.contains("App execution aliases")
            {
                return None;
            }
            Some(first_line)
        } else {
            None
        }
    }

    fn detect_executable(lang_id: &str) -> Option<(String, String)> {
        let candidates: &[(&str, &[&str])] = match lang_id {
            "python" => &[
                ("python3", &["--version"]),
                ("python", &["--version"]),
                ("py", &["-3", "--version"]),
            ],
            "javascript" => &[("node", &["--version"])],
            "typescript" => &[
                ("tsx", &["--version"]),
                ("bun", &["--version"]),
                ("deno", &["--version"]),
                ("ts-node", &["--version"]),
            ],
            "c" => &[("gcc", &["--version"]), ("clang", &["--version"])],
            "cpp" => &[("g++", &["--version"]), ("clang++", &["--version"])],
            "java" => &[("javac", &["-version"])],
            "rust" => &[("rustc", &["--version"])],
            "go" => &[("go", &["version"])],
            "csharp" => &[("dotnet", &["--version"])],
            "php" => &[("php", &["--version"])],
            "ruby" => &[("ruby", &["--version"])],
            "shell" => {
                if cfg!(target_os = "windows") {
                    &[
                        ("pwsh", &["--version"]),
                        (
                            "powershell",
                            &[
                                "-NoProfile",
                                "-Command",
                                "$PSVersionTable.PSVersion.ToString()",
                            ],
                        ),
                    ]
                } else {
                    &[("bash", &["--version"]), ("sh", &["-c", "echo sh"])]
                }
            }
            _ => &[],
        };

        for (prog, args) in candidates {
            for resolved in resolve_program_candidates(lang_id, prog) {
                if let Some(ver) = probe_binary(&resolved, args) {
                    return Some((resolved, ver));
                }
            }
        }
        None
    }

    pub fn detect_all() -> Vec<LanguageRuntimeInfo> {
        std::thread::scope(|s| {
            let handles: Vec<_> = LANG_SPECS
                .iter()
                .map(|spec| {
                    s.spawn(move || {
                        let detected = detect_executable(spec.id);
                        let (installed, executable, version) = match detected {
                            Some((exe, ver)) => (true, Some(exe), Some(ver)),
                            None => (false, None, None),
                        };
                        LanguageRuntimeInfo {
                            id: spec.id.to_string(),
                            name: spec.name.to_string(),
                            extension: default_extension(spec),
                            installed,
                            version,
                            executable,
                            compiled: spec.compiled,
                            install_hint_fa: spec.install_hint_fa.to_string(),
                            install_hint_en: spec.install_hint_en.to_string(),
                            install_cmd: spec.install_cmd.to_string(),
                            download_url: spec.download_url.to_string(),
                            default_code: spec.default_code.to_string(),
                        }
                    })
                })
                .collect();

            handles.into_iter().filter_map(|h| h.join().ok()).collect()
        })
    }

    struct TempDirGuard(PathBuf);
    impl Drop for TempDirGuard {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    fn make_temp_dir() -> Result<TempDirGuard, String> {
        let dir = std::env::temp_dir().join(format!("notera-code-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).map_err(|e| format!("Failed creating temp dir: {e}"))?;
        Ok(TempDirGuard(dir))
    }

    fn exe_name(stem: &str) -> String {
        if cfg!(target_os = "windows") {
            format!("{stem}.exe")
        } else {
            stem.to_string()
        }
    }

    fn display_exe_name(exe: &str) -> String {
        Path::new(exe)
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or(exe)
            .to_string()
    }

    pub fn run_snippet(language: &str, code: &str, stdin_text: Option<&str>) -> CodeRunResult {
        let Some(spec) = find_spec(language) else {
            return CodeRunResult {
                ok: false,
                stdout: String::new(),
                stderr: format!("Unsupported language: {language}"),
                exit_code: Some(1),
                duration_ms: 0,
                timed_out: false,
                stage: "missing_runtime".to_string(),
                command_line: String::new(),
            };
        };

        let Some((exe, _ver)) = detect_executable(spec.id) else {
            return CodeRunResult {
                ok: false,
                stdout: String::new(),
                stderr: format!(
                    "{} is not installed on this system.\nInstall hint: {}\nDownload: {}",
                    spec.name, spec.install_cmd, spec.download_url
                ),
                exit_code: None,
                duration_ms: 0,
                timed_out: false,
                stage: "missing_runtime".to_string(),
                command_line: String::new(),
            };
        };

        let guard = match make_temp_dir() {
            Ok(g) => g,
            Err(e) => {
                return CodeRunResult {
                    ok: false,
                    stdout: String::new(),
                    stderr: e,
                    exit_code: Some(1),
                    duration_ms: 0,
                    timed_out: false,
                    stage: "run".to_string(),
                    command_line: String::new(),
                };
            }
        };
        let dir = &guard.0;
        let timeout = Duration::from_secs(EXEC_TIMEOUT_SECS);
        let short_exe = display_exe_name(&exe);

        match spec.id {
            "python" => {
                let src = dir.join("main.py");
                if let Err(e) = std::fs::write(&src, code) {
                    return err_result("run", format!("Write error: {e}"));
                }
                let src_s = src.to_string_lossy().into_owned();
                let (args, cmd_line): (Vec<&str>, String) = if short_exe.eq_ignore_ascii_case("py")
                {
                    (vec!["-3", &src_s], "py -3 main.py".to_string())
                } else {
                    (vec![&src_s], format!("{short_exe} main.py"))
                };
                finish_run(&exe, &args, dir, stdin_text, timeout, cmd_line)
            }
            "javascript" => {
                let src = dir.join("main.js");
                if let Err(e) = std::fs::write(&src, code) {
                    return err_result("run", format!("Write error: {e}"));
                }
                let src_s = src.to_string_lossy().into_owned();
                finish_run(
                    &exe,
                    &[&src_s],
                    dir,
                    stdin_text,
                    timeout,
                    format!("{short_exe} main.js"),
                )
            }
            "typescript" => {
                let src = dir.join("main.ts");
                if let Err(e) = std::fs::write(&src, code) {
                    return err_result("run", format!("Write error: {e}"));
                }
                let src_s = src.to_string_lossy().into_owned();
                let (args, cmd_line): (Vec<&str>, String) =
                    match short_exe.to_ascii_lowercase().as_str() {
                        "deno" => (
                            vec!["run", "--quiet", &src_s],
                            "deno run main.ts".to_string(),
                        ),
                        "bun" => (vec!["run", &src_s], "bun run main.ts".to_string()),
                        _ => (vec![&src_s], format!("{short_exe} main.ts")),
                    };
                finish_run(&exe, &args, dir, stdin_text, timeout, cmd_line)
            }
            "c" | "cpp" => {
                let ext = spec.extension;
                let src = dir.join(format!("main.{ext}"));
                let out_bin = dir.join(exe_name("program"));
                if let Err(e) = std::fs::write(&src, code) {
                    return err_result("compile", format!("Write error: {e}"));
                }
                let src_s = src.to_string_lossy().into_owned();
                let out_s = out_bin.to_string_lossy().into_owned();
                let compile_args: Vec<&str> = if spec.id == "cpp" {
                    vec!["-std=c++17", &src_s, "-o", &out_s]
                } else {
                    vec!["-std=c11", &src_s, "-o", &out_s]
                };
                let compile_cmd = format!("{short_exe} main.{ext} -o program");
                match run_command_with_timeout(&exe, &compile_args, Some(dir), None, timeout) {
                    Ok(c) if c.exit_code == Some(0) && !c.timed_out => {
                        let mut res = finish_run(
                            &out_s,
                            &[],
                            dir,
                            stdin_text,
                            timeout,
                            format!("{compile_cmd} && ./program"),
                        );
                        res.duration_ms += c.duration_ms;
                        res
                    }
                    Ok(c) => CodeRunResult {
                        ok: false,
                        stdout: c.stdout,
                        stderr: if c.timed_out {
                            "Compilation timed out.".to_string()
                        } else {
                            c.stderr
                        },
                        exit_code: c.exit_code,
                        duration_ms: c.duration_ms,
                        timed_out: c.timed_out,
                        stage: "compile".to_string(),
                        command_line: compile_cmd,
                    },
                    Err(e) => err_result("compile", e),
                }
            }
            "java" => {
                let class_name = detect_java_class_name(code);
                let src = dir.join(format!("{class_name}.java"));
                if let Err(e) = std::fs::write(&src, code) {
                    return err_result("compile", format!("Write error: {e}"));
                }
                let src_s = src.to_string_lossy().into_owned();
                let compile_cmd = format!("javac {class_name}.java");
                let java_bin = Path::new(&exe)
                    .parent()
                    .map(|p| p.join(exe_name("java")))
                    .filter(|p| p.is_file())
                    .map(|p| p.to_string_lossy().into_owned())
                    .unwrap_or_else(|| "java".to_string());
                match run_command_with_timeout(&exe, &[&src_s], Some(dir), None, timeout) {
                    Ok(c) if c.exit_code == Some(0) && !c.timed_out => {
                        let dir_s = dir.to_string_lossy().into_owned();
                        let mut res = finish_run(
                            &java_bin,
                            &["-cp", &dir_s, &class_name],
                            dir,
                            stdin_text,
                            timeout,
                            format!("{compile_cmd} && java {class_name}"),
                        );
                        res.duration_ms += c.duration_ms;
                        res
                    }
                    Ok(c) => CodeRunResult {
                        ok: false,
                        stdout: c.stdout,
                        stderr: c.stderr,
                        exit_code: c.exit_code,
                        duration_ms: c.duration_ms,
                        timed_out: c.timed_out,
                        stage: "compile".to_string(),
                        command_line: compile_cmd,
                    },
                    Err(e) => err_result("compile", e),
                }
            }
            "rust" => {
                let src = dir.join("main.rs");
                let out_bin = dir.join(exe_name("program"));
                if let Err(e) = std::fs::write(&src, code) {
                    return err_result("compile", format!("Write error: {e}"));
                }
                let src_s = src.to_string_lossy().into_owned();
                let out_s = out_bin.to_string_lossy().into_owned();
                let compile_cmd = "rustc main.rs -o program".to_string();
                match run_command_with_timeout(
                    &exe,
                    &[&src_s, "-o", &out_s],
                    Some(dir),
                    None,
                    timeout,
                ) {
                    Ok(c) if c.exit_code == Some(0) && !c.timed_out => {
                        let mut res = finish_run(
                            &out_s,
                            &[],
                            dir,
                            stdin_text,
                            timeout,
                            format!("{compile_cmd} && ./program"),
                        );
                        res.duration_ms += c.duration_ms;
                        res
                    }
                    Ok(c) => CodeRunResult {
                        ok: false,
                        stdout: c.stdout,
                        stderr: c.stderr,
                        exit_code: c.exit_code,
                        duration_ms: c.duration_ms,
                        timed_out: c.timed_out,
                        stage: "compile".to_string(),
                        command_line: compile_cmd,
                    },
                    Err(e) => err_result("compile", e),
                }
            }
            "go" => {
                let src = dir.join("main.go");
                if let Err(e) = std::fs::write(&src, code) {
                    return err_result("run", format!("Write error: {e}"));
                }
                let src_s = src.to_string_lossy().into_owned();
                finish_run(
                    &exe,
                    &["run", &src_s],
                    dir,
                    stdin_text,
                    timeout,
                    "go run main.go".to_string(),
                )
            }
            "csharp" => {
                let csproj = dir.join("Snippet.csproj");
                let program_cs = dir.join("Program.cs");
                let csproj_xml = r#"<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net8.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
  </PropertyGroup>
</Project>"#;
                if let Err(e) = std::fs::write(&csproj, csproj_xml)
                    .and_then(|_| std::fs::write(&program_cs, code))
                {
                    return err_result("compile", format!("Write error: {e}"));
                }
                finish_run(
                    &exe,
                    &["run", "--nologo", "--verbosity", "quiet"],
                    dir,
                    stdin_text,
                    Duration::from_secs(25),
                    "dotnet run".to_string(),
                )
            }
            "php" => {
                let src = dir.join("main.php");
                if let Err(e) = std::fs::write(&src, code) {
                    return err_result("run", format!("Write error: {e}"));
                }
                let src_s = src.to_string_lossy().into_owned();
                finish_run(
                    &exe,
                    &[&src_s],
                    dir,
                    stdin_text,
                    timeout,
                    "php main.php".to_string(),
                )
            }
            "ruby" => {
                let src = dir.join("main.rb");
                if let Err(e) = std::fs::write(&src, code) {
                    return err_result("run", format!("Write error: {e}"));
                }
                let src_s = src.to_string_lossy().into_owned();
                finish_run(
                    &exe,
                    &[&src_s],
                    dir,
                    stdin_text,
                    timeout,
                    "ruby main.rb".to_string(),
                )
            }
            "shell" => {
                if cfg!(target_os = "windows") {
                    let src = dir.join("script.ps1");
                    if let Err(e) = std::fs::write(&src, code) {
                        return err_result("run", format!("Write error: {e}"));
                    }
                    let src_s = src.to_string_lossy().into_owned();
                    finish_run(
                        &exe,
                        &["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", &src_s],
                        dir,
                        stdin_text,
                        timeout,
                        format!("{short_exe} -File script.ps1"),
                    )
                } else {
                    let src = dir.join("script.sh");
                    if let Err(e) = std::fs::write(&src, code) {
                        return err_result("run", format!("Write error: {e}"));
                    }
                    let src_s = src.to_string_lossy().into_owned();
                    finish_run(
                        &exe,
                        &[&src_s],
                        dir,
                        stdin_text,
                        timeout,
                        format!("{short_exe} script.sh"),
                    )
                }
            }
            _ => err_result(
                "missing_runtime",
                format!("Unsupported language: {language}"),
            ),
        }
    }

    fn finish_run(
        program: &str,
        args: &[&str],
        cwd: &Path,
        stdin_text: Option<&str>,
        timeout: Duration,
        command_line: String,
    ) -> CodeRunResult {
        match run_command_with_timeout(program, args, Some(cwd), stdin_text, timeout) {
            Ok(out) => CodeRunResult {
                ok: out.exit_code == Some(0) && !out.timed_out,
                stdout: out.stdout,
                stderr: if out.timed_out {
                    format!(
                        "{}\n[Process timed out after {}s and was terminated]",
                        out.stderr.trim_end(),
                        timeout.as_secs()
                    )
                    .trim()
                    .to_string()
                } else {
                    out.stderr
                },
                exit_code: out.exit_code,
                duration_ms: out.duration_ms,
                timed_out: out.timed_out,
                stage: "run".to_string(),
                command_line,
            },
            Err(e) => err_result("run", e),
        }
    }

    fn err_result(stage: &str, msg: String) -> CodeRunResult {
        CodeRunResult {
            ok: false,
            stdout: String::new(),
            stderr: msg,
            exit_code: Some(1),
            duration_ms: 0,
            timed_out: false,
            stage: stage.to_string(),
            command_line: String::new(),
        }
    }
}

#[cfg(any(target_os = "android", target_os = "ios"))]
mod mobile {
    use super::*;

    pub fn detect_all() -> Vec<LanguageRuntimeInfo> {
        LANG_SPECS
            .iter()
            .map(|spec| {
                let is_python = spec.id == "python";
                LanguageRuntimeInfo {
                    id: spec.id.to_string(),
                    name: spec.name.to_string(),
                    extension: default_extension(spec),
                    installed: is_python,
                    version: if is_python {
                        Some("Python 3.12 (Offline WASM)".to_string())
                    } else {
                        None
                    },
                    executable: if is_python {
                        Some("pyodide-wasm".to_string())
                    } else {
                        None
                    },
                    compiled: spec.compiled,
                    install_hint_fa: if is_python {
                        "پایتون به‌صورت آفلاین روی اندروید (موتور Pyodide WASM) آماده اجراست."
                            .to_string()
                    } else {
                        "اجرای این زبان روی نسخه دسکتاپ پشتیبانی می‌شود؛ روی اندروید می‌توانید از Python (آفلاین) استفاده کنید."
                            .to_string()
                    },
                    install_hint_en: if is_python {
                        "Python runs directly on Android via the offline Pyodide WebAssembly engine."
                            .to_string()
                    } else {
                        "This language runs on Notera Desktop; on Android you can run Python offline."
                            .to_string()
                    },
                    install_cmd: spec.install_cmd.to_string(),
                    download_url: spec.download_url.to_string(),
                    default_code: spec.default_code.to_string(),
                }
            })
            .collect()
    }

    pub fn run_snippet(_language: &str, _code: &str, _stdin_text: Option<&str>) -> CodeRunResult {
        CodeRunResult {
            ok: false,
            stdout: String::new(),
            stderr: "Local native execution is available on Desktop. On Android, Python runs in-app via Offline WASM."
                .to_string(),
            exit_code: None,
            duration_ms: 0,
            timed_out: false,
            stage: "unsupported_platform".to_string(),
            command_line: String::new(),
        }
    }
}

pub fn detect_installed_languages() -> Vec<LanguageRuntimeInfo> {
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        desktop::detect_all()
    }
    #[cfg(any(target_os = "android", target_os = "ios"))]
    {
        mobile::detect_all()
    }
}

pub fn run_code_snippet(language: &str, code: &str, stdin_text: Option<&str>) -> CodeRunResult {
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        desktop::run_snippet(language, code, stdin_text)
    }
    #[cfg(any(target_os = "android", target_os = "ios"))]
    {
        mobile::run_snippet(language, code, stdin_text)
    }
}

pub fn resolve_extension(language: &str, fallback_ext: &str) -> String {
    if let Some(spec) = find_spec(language) {
        default_extension(spec)
    } else {
        let clean: String = fallback_ext
            .trim_start_matches('.')
            .chars()
            .filter(|c| c.is_ascii_alphanumeric())
            .collect();
        if clean.is_empty() {
            "txt".to_string()
        } else {
            clean
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_java_public_class_name() {
        let src = "import java.util.*;\npublic class Calculator {\n  public static void main(String[] a) {}\n}";
        assert_eq!(detect_java_class_name(src), "Calculator");
        assert_eq!(detect_java_class_name("class Helper {}"), "Main");
    }

    #[test]
    fn sanitizes_file_stem_safely() {
        assert_eq!(sanitize_file_stem("my_script 01"), "my_script_01");
        assert_eq!(sanitize_file_stem("!!!"), "snippet");
    }

    #[test]
    fn language_catalog_is_complete() {
        let langs = detect_installed_languages();
        assert!(langs.len() >= 10);
        assert!(langs.iter().any(|l| l.id == "python"));
        assert!(langs.iter().any(|l| l.id == "cpp"));
        assert!(langs.iter().any(|l| l.id == "rust"));
        assert!(langs.iter().any(|l| l.id == "javascript"));
    }
}
