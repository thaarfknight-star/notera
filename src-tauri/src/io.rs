use crate::models::Page;
use encoding_rs::WINDOWS_1256;
use std::io::{Cursor, Read, Write};
use std::path::Path;
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

#[derive(Debug, Clone)]
pub struct ImportedDocument {
    pub title: String,
    pub content: String,
    pub content_html: String,
}

pub trait DocumentImporter: Send + Sync {
    fn extensions(&self) -> &'static [&'static str];
    fn import(&self, path: &Path, bytes: &[u8]) -> Result<ImportedDocument, String>;
}

pub trait DocumentExporter: Send + Sync {
    fn extension(&self) -> &'static str;
    fn export(&self, page: &Page, out_path: &Path) -> Result<(), String>;
}

/// Smart UTF-8 / UTF-16 / Windows-1256 (Persian/Arabic) text decoder.
pub fn decode_text_smart(bytes: &[u8]) -> String {
    if bytes.starts_with(&[0xEF, 0xBB, 0xBF]) {
        return String::from_utf8_lossy(&bytes[3..]).into_owned();
    }
    if bytes.starts_with(&[0xFF, 0xFE]) {
        let (cow, _, _) = encoding_rs::UTF_16LE.decode(&bytes[2..]);
        return cow.into_owned();
    }
    if bytes.starts_with(&[0xFE, 0xFF]) {
        let (cow, _, _) = encoding_rs::UTF_16BE.decode(&bytes[2..]);
        return cow.into_owned();
    }
    if let Ok(utf8) = std::str::from_utf8(bytes) {
        return utf8.to_string();
    }
    let (cow, _, _) = WINDOWS_1256.decode(bytes);
    cow.into_owned()
}

fn stem_title(path: &Path) -> String {
    path.file_stem()
        .and_then(|s| s.to_str())
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("Imported Note")
        .to_string()
}

fn detect_dir(text: &str) -> &'static str {
    for ch in text.chars() {
        let c = ch as u32;
        if (0x0591..=0x07FF).contains(&c) || (0xFB1D..=0xFEFC).contains(&c) {
            return "rtl";
        }
        if ch.is_ascii_alphabetic() {
            return "ltr";
        }
    }
    "ltr"
}

fn escape_html(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

fn escape_xml(s: &str) -> String {
    escape_html(s).replace('\'', "&apos;")
}

fn plain_to_html(plain: &str) -> String {
    plain
        .lines()
        .map(|line| {
            let trimmed = line.trim();
            if trimmed.is_empty() {
                "<p><br></p>".to_string()
            } else {
                format!(
                    "<p dir=\"{}\">{}</p>",
                    detect_dir(trimmed),
                    escape_html(trimmed)
                )
            }
        })
        .collect::<Vec<_>>()
        .join("\n")
}

// ---------- IMPORTERS ----------

pub struct TxtImporter;
impl DocumentImporter for TxtImporter {
    fn extensions(&self) -> &'static [&'static str] {
        &["txt"]
    }
    fn import(&self, path: &Path, bytes: &[u8]) -> Result<ImportedDocument, String> {
        let text = decode_text_smart(bytes).replace("\r\n", "\n");
        let html = plain_to_html(&text);
        Ok(ImportedDocument {
            title: stem_title(path),
            content: text,
            content_html: html,
        })
    }
}

pub struct MdImporter;
impl DocumentImporter for MdImporter {
    fn extensions(&self) -> &'static [&'static str] {
        &["md", "markdown"]
    }
    fn import(&self, path: &Path, bytes: &[u8]) -> Result<ImportedDocument, String> {
        let raw = decode_text_smart(bytes).replace("\r\n", "\n");
        let mut html_lines = Vec::new();
        let mut in_code = false;
        let mut code_buf = Vec::new();
        let mut title = stem_title(path);
        let mut found_h1 = false;

        for line in raw.lines() {
            let trimmed = line.trim();
            if trimmed.starts_with("```") {
                if in_code {
                    html_lines.push(format!(
                        "<pre dir=\"ltr\"><code>{}</code></pre>",
                        escape_html(&code_buf.join("\n"))
                    ));
                    code_buf.clear();
                    in_code = false;
                } else {
                    in_code = true;
                }
                continue;
            }
            if in_code {
                code_buf.push(line.to_string());
                continue;
            }
            if let Some(rest) = trimmed.strip_prefix("### ") {
                html_lines.push(format!(
                    "<h3 dir=\"{}\">{}</h3>",
                    detect_dir(rest),
                    escape_html(rest)
                ));
            } else if let Some(rest) = trimmed.strip_prefix("## ") {
                html_lines.push(format!(
                    "<h2 dir=\"{}\">{}</h2>",
                    detect_dir(rest),
                    escape_html(rest)
                ));
            } else if let Some(rest) = trimmed.strip_prefix("# ") {
                if !found_h1 {
                    title = rest.trim().to_string();
                    found_h1 = true;
                }
                html_lines.push(format!(
                    "<h1 dir=\"{}\">{}</h1>",
                    detect_dir(rest),
                    escape_html(rest)
                ));
            } else if let Some(rest) = trimmed
                .strip_prefix("- [x] ")
                .or_else(|| trimmed.strip_prefix("- [X] "))
            {
                html_lines.push(format!(
                    "<ul class=\"checklist\"><li data-checked=\"true\" dir=\"{}\"><input type=\"checkbox\" checked> <span>{}</span></li></ul>",
                    detect_dir(rest),
                    escape_html(rest)
                ));
            } else if let Some(rest) = trimmed.strip_prefix("- [ ] ") {
                html_lines.push(format!(
                    "<ul class=\"checklist\"><li data-checked=\"false\" dir=\"{}\"><input type=\"checkbox\"> <span>{}</span></li></ul>",
                    detect_dir(rest),
                    escape_html(rest)
                ));
            } else if let Some(rest) = trimmed
                .strip_prefix("- ")
                .or_else(|| trimmed.strip_prefix("* "))
            {
                html_lines.push(format!(
                    "<ul><li dir=\"{}\">{}</li></ul>",
                    detect_dir(rest),
                    escape_html(rest)
                ));
            } else if !trimmed.is_empty() {
                html_lines.push(format!(
                    "<p dir=\"{}\">{}</p>",
                    detect_dir(trimmed),
                    escape_html(trimmed)
                ));
            }
        }
        if in_code && !code_buf.is_empty() {
            html_lines.push(format!(
                "<pre dir=\"ltr\"><code>{}</code></pre>",
                escape_html(&code_buf.join("\n"))
            ));
        }

        Ok(ImportedDocument {
            title,
            content: raw,
            content_html: html_lines.join("\n"),
        })
    }
}

pub struct HtmlImporter;
impl DocumentImporter for HtmlImporter {
    fn extensions(&self) -> &'static [&'static str] {
        &["html", "htm"]
    }
    fn import(&self, path: &Path, bytes: &[u8]) -> Result<ImportedDocument, String> {
        let raw = decode_text_smart(bytes);
        let lower = raw.to_lowercase();
        let title = extract_tag_inner(&raw, &lower, "title").unwrap_or_else(|| stem_title(path));
        let body = extract_tag_inner(&raw, &lower, "body").unwrap_or_else(|| raw.clone());
        let sanitized = strip_dangerous_tags(&body);
        let plain = html_to_plain(&sanitized);
        Ok(ImportedDocument {
            title: title.trim().to_string(),
            content: plain,
            content_html: sanitized,
        })
    }
}

pub struct RtfImporter;
impl DocumentImporter for RtfImporter {
    fn extensions(&self) -> &'static [&'static str] {
        &["rtf"]
    }
    fn import(&self, path: &Path, bytes: &[u8]) -> Result<ImportedDocument, String> {
        let text = parse_rtf_text(bytes);
        let html = plain_to_html(&text);
        Ok(ImportedDocument {
            title: stem_title(path),
            content: text,
            content_html: html,
        })
    }
}

pub struct DocxImporter;
impl DocumentImporter for DocxImporter {
    fn extensions(&self) -> &'static [&'static str] {
        &["docx"]
    }
    fn import(&self, path: &Path, bytes: &[u8]) -> Result<ImportedDocument, String> {
        let cursor = Cursor::new(bytes);
        let mut archive = ZipArchive::new(cursor).map_err(|e| format!("Invalid DOCX zip: {e}"))?;
        let mut xml = String::new();
        archive
            .by_name("word/document.xml")
            .map_err(|e| format!("Missing word/document.xml: {e}"))?
            .read_to_string(&mut xml)
            .map_err(|e| format!("Read word/document.xml failed: {e}"))?;

        let paragraphs = extract_docx_paragraphs(&xml);
        let plain = paragraphs.join("\n");
        let html = plain_to_html(&plain);
        Ok(ImportedDocument {
            title: stem_title(path),
            content: plain,
            content_html: html,
        })
    }
}

pub struct PdfImporter;
impl DocumentImporter for PdfImporter {
    fn extensions(&self) -> &'static [&'static str] {
        &["pdf"]
    }
    fn import(&self, path: &Path, bytes: &[u8]) -> Result<ImportedDocument, String> {
        let doc =
            lopdf::Document::load_mem(bytes).map_err(|e| format!("Failed to parse PDF: {e}"))?;
        let mut page_nums: Vec<u32> = doc.get_pages().keys().copied().collect();
        page_nums.sort_unstable();
        let mut chunks = Vec::new();
        for pno in page_nums {
            if let Ok(txt) = doc.extract_text(&[pno]) {
                let cleaned = txt.trim();
                if !cleaned.is_empty() {
                    chunks.push(cleaned.to_string());
                }
            }
        }
        let plain = if chunks.is_empty() {
            "[No selectable text found in PDF — may be a scanned image PDF]".to_string()
        } else {
            chunks.join("\n\n")
        };
        let html = plain_to_html(&plain);
        Ok(ImportedDocument {
            title: stem_title(path),
            content: plain,
            content_html: html,
        })
    }
}

// ---------- EXPORTERS ----------

pub struct TxtExporter;
impl DocumentExporter for TxtExporter {
    fn extension(&self) -> &'static str {
        "txt"
    }
    fn export(&self, page: &Page, out_path: &Path) -> Result<(), String> {
        let mut out = format!(
            "{}\n{}\n\n",
            page.title,
            "=".repeat(page.title.chars().count().min(60))
        );
        if !page.tags.is_empty() {
            out.push_str(&format!("Tags: {}\n\n", page.tags.join(", ")));
        }
        out.push_str(&page.content);
        std::fs::write(out_path, out.as_bytes()).map_err(|e| format!("Write TXT failed: {e}"))
    }
}

pub struct MdExporter;
impl DocumentExporter for MdExporter {
    fn extension(&self) -> &'static str {
        "md"
    }
    fn export(&self, page: &Page, out_path: &Path) -> Result<(), String> {
        let mut md = format!("# {}\n\n", page.title);
        if !page.tags.is_empty() {
            let tag_line: Vec<String> = page.tags.iter().map(|t| format!("#{t}")).collect();
            md.push_str(&format!("{}\n\n", tag_line.join(" ")));
        }
        if !page.content_html.trim().is_empty() {
            md.push_str(&html_to_markdown(&page.content_html));
        } else {
            md.push_str(&page.content);
        }
        std::fs::write(out_path, md.as_bytes()).map_err(|e| format!("Write MD failed: {e}"))
    }
}

pub struct HtmlExporter;
impl DocumentExporter for HtmlExporter {
    fn extension(&self) -> &'static str {
        "html"
    }
    fn export(&self, page: &Page, out_path: &Path) -> Result<(), String> {
        let dir = detect_dir(&page.title);
        let body = if page.content_html.trim().is_empty() {
            plain_to_html(&page.content)
        } else {
            page.content_html.clone()
        };
        let html = format!(
            "<!doctype html>\n<html dir=\"{dir}\">\n<head>\n<meta charset=\"UTF-8\">\n<title>{title}</title>\n<style>body{{font-family:Vazirmatn,Inter,Segoe UI,sans-serif;max-width:820px;margin:40px auto;padding:0 24px;color:#17243A;line-height:1.8}}h1{{border-bottom:2px solid #4169E1;padding-bottom:8px}}pre{{background:#101A2B;color:#E2E8F0;padding:12px 16px;border-radius:8px;overflow:auto}}table{{width:100%;border-collapse:collapse}}th,td{{border:1px solid #D0DAE8;padding:8px}}img{{max-width:100%;border-radius:10px}}</style>\n</head>\n<body>\n<h1>{title}</h1>\n{body}\n</body>\n</html>\n",
            title = escape_html(&page.title),
        );
        std::fs::write(out_path, html.as_bytes()).map_err(|e| format!("Write HTML failed: {e}"))
    }
}

pub struct DocxExporter;
impl DocumentExporter for DocxExporter {
    fn extension(&self) -> &'static str {
        "docx"
    }
    fn export(&self, page: &Page, out_path: &Path) -> Result<(), String> {
        let file =
            std::fs::File::create(out_path).map_err(|e| format!("Create DOCX failed: {e}"))?;
        let mut zip = ZipWriter::new(file);
        let opts = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);

        let content_types = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>"#;

        let rels = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>"#;

        let mut body_xml = String::new();
        let title_bidi = if detect_dir(&page.title) == "rtl" {
            "<w:bidi/>"
        } else {
            ""
        };
        body_xml.push_str(&format!(
            "<w:p><w:pPr>{title_bidi}</w:pPr><w:r><w:rPr><w:b/><w:sz w:val=\"36\"/></w:rPr><w:t xml:space=\"preserve\">{}</w:t></w:r></w:p>",
            escape_xml(&page.title)
        ));

        let text_src = if page.content.trim().is_empty() {
            html_to_plain(&page.content_html)
        } else {
            page.content.clone()
        };
        for line in text_src.lines() {
            let bidi = if detect_dir(line) == "rtl" {
                "<w:bidi/>"
            } else {
                ""
            };
            body_xml.push_str(&format!(
                "<w:p><w:pPr>{bidi}</w:pPr><w:r><w:t xml:space=\"preserve\">{}</w:t></w:r></w:p>",
                escape_xml(line)
            ));
        }

        let doc_xml = format!(
            "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\n<w:document xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\"><w:body>{body_xml}<w:sectPr/></w:body></w:document>"
        );

        zip.start_file("[Content_Types].xml", opts)
            .map_err(|e| e.to_string())?;
        zip.write_all(content_types.as_bytes())
            .map_err(|e| e.to_string())?;
        zip.start_file("_rels/.rels", opts)
            .map_err(|e| e.to_string())?;
        zip.write_all(rels.as_bytes()).map_err(|e| e.to_string())?;
        zip.start_file("word/document.xml", opts)
            .map_err(|e| e.to_string())?;
        zip.write_all(doc_xml.as_bytes())
            .map_err(|e| e.to_string())?;
        zip.finish()
            .map_err(|e| format!("Finish DOCX failed: {e}"))?;
        Ok(())
    }
}

pub struct PdfExporter;
impl DocumentExporter for PdfExporter {
    fn extension(&self) -> &'static str {
        "pdf"
    }
    fn export(&self, page: &Page, out_path: &Path) -> Result<(), String> {
        let mut lines = Vec::new();
        lines.push(page.title.clone());
        lines.push(String::new());
        let body = if page.content.trim().is_empty() {
            html_to_plain(&page.content_html)
        } else {
            page.content.clone()
        };
        for raw in body.lines() {
            for chunk in wrap_chars(raw, 86) {
                lines.push(chunk);
            }
        }
        let pdf_bytes = build_minimal_pdf(&lines);
        std::fs::write(out_path, &pdf_bytes).map_err(|e| format!("Write PDF failed: {e}"))
    }
}

pub fn import_document_from_path(path: &Path) -> Result<ImportedDocument, String> {
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_ascii_lowercase())
        .ok_or_else(|| "File has no extension".to_string())?;
    let bytes = std::fs::read(path).map_err(|e| format!("Read file failed: {e}"))?;

    let importers: Vec<Box<dyn DocumentImporter>> = vec![
        Box::new(TxtImporter),
        Box::new(MdImporter),
        Box::new(HtmlImporter),
        Box::new(RtfImporter),
        Box::new(DocxImporter),
        Box::new(PdfImporter),
    ];

    for imp in importers {
        if imp.extensions().contains(&ext.as_str()) {
            return imp.import(path, &bytes);
        }
    }
    Err(format!("Unsupported import format: .{ext}"))
}

pub fn export_document_to_path(page: &Page, format: &str, out_path: &Path) -> Result<(), String> {
    let fmt = format.trim().to_ascii_lowercase();
    let exporters: Vec<Box<dyn DocumentExporter>> = vec![
        Box::new(TxtExporter),
        Box::new(MdExporter),
        Box::new(HtmlExporter),
        Box::new(DocxExporter),
        Box::new(PdfExporter),
    ];
    for exp in exporters {
        if exp.extension() == fmt {
            return exp.export(page, out_path);
        }
    }
    Err(format!("Unsupported export format: {fmt}"))
}

// ---------- HELPERS ----------

fn extract_tag_inner(raw: &str, lower: &str, tag: &str) -> Option<String> {
    let open = format!("<{tag}");
    let close = format!("</{tag}>");
    let start_idx = lower.find(&open)?;
    let content_start = raw[start_idx..].find('>')? + start_idx + 1;
    let end_idx = lower[content_start..].find(&close)? + content_start;
    Some(raw[content_start..end_idx].to_string())
}

fn strip_dangerous_tags(html: &str) -> String {
    let mut out = html.to_string();
    for tag in ["script", "style", "iframe"] {
        loop {
            let lower = out.to_lowercase();
            let open = format!("<{tag}");
            let close = format!("</{tag}>");
            let Some(s) = lower.find(&open) else { break };
            if let Some(rel_e) = lower[s..].find(&close) {
                let e = s + rel_e + close.len();
                out.replace_range(s..e, "");
            } else {
                out.truncate(s);
                break;
            }
        }
    }
    out
}

fn html_to_plain(html: &str) -> String {
    let mut out = String::with_capacity(html.len());
    let mut in_tag = false;
    let mut tag_name = String::new();
    for ch in html.chars() {
        if ch == '<' {
            in_tag = true;
            tag_name.clear();
        } else if ch == '>' {
            in_tag = false;
            let low = tag_name.to_ascii_lowercase();
            if low.starts_with("/p")
                || low.starts_with("br")
                || low.starts_with("/div")
                || low.starts_with("/li")
                || low.starts_with("/h")
                || low.starts_with("/tr")
            {
                out.push('\n');
            }
        } else if in_tag {
            tag_name.push(ch);
        } else {
            out.push(ch);
        }
    }
    decode_xml_entities(&out).trim().to_string()
}

fn html_to_markdown(html: &str) -> String {
    let mut s = html.to_string();
    for (pat, rep) in [
        ("<h1>", "\n# "),
        ("</h1>", "\n"),
        ("<h2>", "\n## "),
        ("</h2>", "\n"),
        ("<h3>", "\n### "),
        ("</h3>", "\n"),
        ("<strong>", "**"),
        ("</strong>", "**"),
        ("<b>", "**"),
        ("</b>", "**"),
        ("<em>", "*"),
        ("</em>", "*"),
        ("<i>", "*"),
        ("</i>", "*"),
        ("<pre dir=\"ltr\"><code>", "\n```\n"),
        ("<pre><code>", "\n```\n"),
        ("</code></pre>", "\n```\n"),
        ("<li>", "- "),
        ("</li>", "\n"),
        ("<br>", "\n"),
        ("<br/>", "\n"),
    ] {
        s = s.replace(pat, rep);
    }
    html_to_plain(&s)
}

fn decode_xml_entities(s: &str) -> String {
    s.replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&apos;", "'")
        .replace("&nbsp;", " ")
}

fn extract_docx_paragraphs(xml: &str) -> Vec<String> {
    let mut paras = Vec::new();
    for chunk in xml.split("</w:p>") {
        let mut p_text = String::new();
        let mut rest = chunk;
        while let Some(idx) = rest.find("<w:t") {
            let after = &rest[idx..];
            if let Some(gt) = after.find('>') {
                let text_start = &after[gt + 1..];
                if let Some(end) = text_start.find("</w:t>") {
                    p_text.push_str(&decode_xml_entities(&text_start[..end]));
                    rest = &text_start[end + 6..];
                    continue;
                }
            }
            break;
        }
        if !p_text.trim().is_empty() {
            paras.push(p_text);
        }
    }
    paras
}

fn parse_rtf_text(bytes: &[u8]) -> String {
    let mut out = String::new();
    let mut i = 0usize;
    let mut skip_depth = 0usize;
    let mut depth = 0usize;
    let mut hex_buf: Vec<u8> = Vec::new();

    let flush_hex = |buf: &mut Vec<u8>, out: &mut String| {
        if !buf.is_empty() {
            let (cow, _, _) = WINDOWS_1256.decode(buf);
            out.push_str(&cow);
            buf.clear();
        }
    };

    while i < bytes.len() {
        let b = bytes[i];
        match b {
            b'{' => {
                flush_hex(&mut hex_buf, &mut out);
                depth += 1;
                i += 1;
                if i + 1 < bytes.len()
                    && bytes[i] == b'\\'
                    && bytes[i + 1] == b'*'
                    && skip_depth == 0
                {
                    skip_depth = depth;
                }
            }
            b'}' => {
                flush_hex(&mut hex_buf, &mut out);
                if skip_depth == depth {
                    skip_depth = 0;
                }
                depth = depth.saturating_sub(1);
                i += 1;
            }
            b'\\' => {
                i += 1;
                if i >= bytes.len() {
                    break;
                }
                if bytes[i] == b'\'' && i + 2 < bytes.len() {
                    let hex = std::str::from_utf8(&bytes[i + 1..i + 3]).unwrap_or("");
                    if let Ok(val) = u8::from_str_radix(hex, 16) {
                        if skip_depth == 0 {
                            hex_buf.push(val);
                        }
                    }
                    i += 3;
                    continue;
                }
                flush_hex(&mut hex_buf, &mut out);
                if !bytes[i].is_ascii_alphabetic() {
                    if skip_depth == 0 && matches!(bytes[i], b'\\' | b'{' | b'}') {
                        out.push(bytes[i] as char);
                    }
                    i += 1;
                    continue;
                }
                let start = i;
                while i < bytes.len() && bytes[i].is_ascii_alphabetic() {
                    i += 1;
                }
                let word = std::str::from_utf8(&bytes[start..i]).unwrap_or("");
                let num_start = i;
                if i < bytes.len() && bytes[i] == b'-' {
                    i += 1;
                }
                while i < bytes.len() && bytes[i].is_ascii_digit() {
                    i += 1;
                }
                let param = std::str::from_utf8(&bytes[num_start..i])
                    .ok()
                    .and_then(|s| s.parse::<i32>().ok());
                if i < bytes.len() && bytes[i] == b' ' {
                    i += 1;
                }
                if matches!(word, "fonttbl" | "colortbl" | "stylesheet" | "info") && skip_depth == 0
                {
                    skip_depth = depth;
                } else if skip_depth == 0 {
                    if word == "par" || word == "line" {
                        out.push('\n');
                    } else if word == "tab" {
                        out.push('\t');
                    } else if word == "u" {
                        if let Some(n) = param {
                            let code = if n < 0 { (n + 65536) as u32 } else { n as u32 };
                            if let Some(ch) = char::from_u32(code) {
                                out.push(ch);
                            }
                            if i < bytes.len() && bytes[i] == b'?' {
                                i += 1;
                            }
                        }
                    }
                }
            }
            b'\r' | b'\n' => {
                i += 1;
            }
            _ => {
                flush_hex(&mut hex_buf, &mut out);
                if skip_depth == 0 {
                    out.push(b as char);
                }
                i += 1;
            }
        }
    }
    flush_hex(&mut hex_buf, &mut out);
    out.trim().to_string()
}

fn wrap_chars(s: &str, max_len: usize) -> Vec<String> {
    if s.is_empty() {
        return vec![String::new()];
    }
    let mut res = Vec::new();
    let mut cur = String::new();
    for ch in s.chars() {
        cur.push(ch);
        if cur.chars().count() >= max_len {
            res.push(std::mem::take(&mut cur));
        }
    }
    if !cur.is_empty() {
        res.push(cur);
    }
    res
}

fn pdf_escape_ascii(s: &str) -> String {
    let mut out = String::new();
    for ch in s.chars() {
        let c = if ch.is_ascii() && !ch.is_ascii_control() {
            ch
        } else {
            '?'
        };
        match c {
            '\\' => out.push_str("\\\\"),
            '(' => out.push_str("\\("),
            ')' => out.push_str("\\)"),
            _ => out.push(c),
        }
    }
    out
}

fn build_minimal_pdf(lines: &[String]) -> Vec<u8> {
    let mut stream = String::from("BT\n/F1 12 Tf\n50 760 Td\n16 TL\n");
    for (idx, line) in lines.iter().take(44).enumerate() {
        let esc = pdf_escape_ascii(line);
        if idx == 0 {
            stream.push_str(&format!("({esc}) Tj\n"));
        } else {
            stream.push_str(&format!("T* ({esc}) Tj\n"));
        }
    }
    stream.push_str("ET\n");

    let objs = [
        "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n".to_string(),
        "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n".to_string(),
        "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj\n".to_string(),
        "4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n".to_string(),
        format!("5 0 obj << /Length {} >> stream\n{}endstream endobj\n", stream.len(), stream),
    ];

    let mut pdf = Vec::new();
    pdf.extend_from_slice(b"%PDF-1.4\n");
    let mut offsets = Vec::new();
    for obj in &objs {
        offsets.push(pdf.len());
        pdf.extend_from_slice(obj.as_bytes());
    }
    let xref_pos = pdf.len();
    pdf.extend_from_slice(format!("xref\n0 {}\n0000000000 65535 f \n", objs.len() + 1).as_bytes());
    for off in offsets {
        pdf.extend_from_slice(format!("{off:010} 00000 n \n").as_bytes());
    }
    pdf.extend_from_slice(
        format!(
            "trailer << /Size {} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n",
            objs.len() + 1
        )
        .as_bytes(),
    );
    pdf
}

pub fn extract_pdf_printout(path: &Path) -> Result<crate::models::PdfPrintoutPayload, String> {
    let bytes = std::fs::read(path).map_err(|e| format!("Read PDF failed: {e}"))?;
    let doc = lopdf::Document::load_mem(&bytes).map_err(|e| format!("Parse PDF failed: {e}"))?;
    let mut page_nums: Vec<u32> = doc.get_pages().keys().copied().collect();
    page_nums.sort_unstable();
    let mut pages = Vec::new();
    for (idx, pno) in page_nums.iter().enumerate() {
        let txt = doc.extract_text(&[*pno]).unwrap_or_default();
        pages.push(crate::models::PdfPrintoutPage {
            number: idx + 1,
            text: txt.trim().to_string(),
        });
    }
    let filename = path
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("document.pdf")
        .to_string();
    Ok(crate::models::PdfPrintoutPayload {
        filename,
        page_count: pages.len(),
        pages,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_page() -> Page {
        Page {
            id: "p1".into(),
            section_id: "s1".into(),
            title: "جزوه الگوریتم".into(),
            content: "سلام دنیا\nBinary Search O(log n)".into(),
            content_html: "<p dir=\"rtl\">سلام دنیا</p><p dir=\"ltr\">Binary Search O(log n)</p>"
                .into(),
            excerpt: "سلام دنیا".into(),
            tags: vec!["الگوریتم".into()],
            ink_json: String::new(),
            printout_json: String::new(),
            audio_json: String::new(),
            is_favorite: false,
            is_trashed: false,
            position: 0,
            created_at: String::new(),
            updated_at: String::new(),
        }
    }

    #[test]
    fn decodes_windows_1256_persian_txt() {
        let (encoded, _, _) = WINDOWS_1256.encode("سلام نوترا");
        let decoded = decode_text_smart(&encoded);
        assert_eq!(decoded, "سلام نوترا");
    }

    #[test]
    fn parses_rtf_with_persian_unicode() {
        let rtf = br"{\rtf1\ansi {\fonttbl{\f0 Arial;}} \u1587?\u1604?\u1575?\u1605?\par Hello}";
        let parsed = parse_rtf_text(rtf);
        assert!(parsed.contains("سلام"));
        assert!(parsed.contains("Hello"));
    }

    #[test]
    fn docx_export_and_import_roundtrip_preserves_persian() {
        let page = sample_page();
        let tmp = std::env::temp_dir().join("notera_phase3_roundtrip.docx");
        export_document_to_path(&page, "docx", &tmp).expect("export docx");
        let imported = import_document_from_path(&tmp).expect("import docx");
        assert!(imported.content.contains("سلام دنیا"));
        assert!(imported.content.contains("Binary Search"));
        let _ = std::fs::remove_file(&tmp);
    }

    #[test]
    fn exports_pdf_md_html_and_txt() {
        let page = sample_page();
        for ext in ["txt", "md", "html", "pdf"] {
            let tmp = std::env::temp_dir().join(format!("notera_phase3_test.{ext}"));
            export_document_to_path(&page, ext, &tmp).expect("export");
            let data = std::fs::read(&tmp).expect("read");
            assert!(!data.is_empty());
            if ext == "pdf" {
                assert!(data.starts_with(b"%PDF-1.4"));
            }
            let _ = std::fs::remove_file(&tmp);
        }
    }
}
