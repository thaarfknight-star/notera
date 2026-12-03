use crate::models::{AppSettings, Notebook, Page, SearchHit, Section, TagInfo, WorkspaceSnapshot};
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use std::collections::HashMap;
use std::path::Path;
use uuid::Uuid;

pub struct Database {
    conn: Connection,
}

impl Database {
    pub fn open(path: &Path) -> Result<Self, String> {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent).map_err(|e| format!("create db dir failed: {e}"))?;
        }
        let conn = Connection::open(path).map_err(|e| format!("open sqlite failed: {e}"))?;
        let mut db = Self { conn };
        db.configure_pragmas()?;
        db.run_migrations()?;
        db.seed_if_empty()?;
        Ok(db)
    }

    #[cfg(test)]
    pub fn open_in_memory() -> Result<Self, String> {
        let conn =
            Connection::open_in_memory().map_err(|e| format!("open memory db failed: {e}"))?;
        let mut db = Self { conn };
        db.configure_pragmas()?;
        db.run_migrations()?;
        Ok(db)
    }

    fn configure_pragmas(&self) -> Result<(), String> {
        self.conn
            .execute_batch(
                "PRAGMA journal_mode = WAL;
                 PRAGMA synchronous = NORMAL;
                 PRAGMA foreign_keys = ON;
                 PRAGMA busy_timeout = 5000;",
            )
            .map_err(|e| format!("pragma failed: {e}"))
    }

    fn run_migrations(&mut self) -> Result<(), String> {
        self.conn
            .execute_batch(
                "CREATE TABLE IF NOT EXISTS schema_migrations (
                    version INTEGER PRIMARY KEY,
                    applied_at TEXT NOT NULL
                );",
            )
            .map_err(|e| format!("migrations table failed: {e}"))?;

        let current_version: i64 = self
            .conn
            .query_row(
                "SELECT COALESCE(MAX(version), 0) FROM schema_migrations",
                [],
                |row| row.get(0),
            )
            .map_err(|e| format!("read schema version failed: {e}"))?;

        if current_version < 1 {
            let tx = self
                .conn
                .transaction()
                .map_err(|e| format!("migration v1 tx failed: {e}"))?;

            tx.execute_batch(
                "CREATE TABLE IF NOT EXISTS notebooks (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    color TEXT NOT NULL DEFAULT '#4169E1',
                    position INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS sections (
                    id TEXT PRIMARY KEY,
                    notebook_id TEXT NOT NULL,
                    title TEXT NOT NULL,
                    color TEXT NOT NULL DEFAULT '#24A89A',
                    position INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    FOREIGN KEY (notebook_id) REFERENCES notebooks(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS pages (
                    id TEXT PRIMARY KEY,
                    section_id TEXT NOT NULL,
                    title TEXT NOT NULL,
                    content TEXT NOT NULL DEFAULT '',
                    excerpt TEXT NOT NULL DEFAULT '',
                    is_favorite INTEGER NOT NULL DEFAULT 0,
                    is_trashed INTEGER NOT NULL DEFAULT 0,
                    position INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    FOREIGN KEY (section_id) REFERENCES sections(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS app_settings (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL
                );

                CREATE INDEX IF NOT EXISTS idx_sections_notebook_pos
                    ON sections(notebook_id, position);
                CREATE INDEX IF NOT EXISTS idx_pages_section_pos
                    ON pages(section_id, position);
                CREATE INDEX IF NOT EXISTS idx_pages_trashed_fav
                    ON pages(is_trashed, is_favorite);

                CREATE VIRTUAL TABLE IF NOT EXISTS pages_fts USING fts5(
                    page_id UNINDEXED,
                    title,
                    content,
                    tokenize = 'unicode61'
                );",
            )
            .map_err(|e| format!("migration v1 failed: {e}"))?;

            tx.execute(
                "INSERT INTO schema_migrations (version, applied_at) VALUES (1, ?1)",
                params![now_iso()],
            )
            .map_err(|e| format!("record migration v1 failed: {e}"))?;

            tx.commit()
                .map_err(|e| format!("commit migration v1 failed: {e}"))?;
        }

        if current_version < 2 {
            let tx = self
                .conn
                .transaction()
                .map_err(|e| format!("migration v2 tx failed: {e}"))?;

            tx.execute_batch(
                "ALTER TABLE pages ADD COLUMN content_html TEXT NOT NULL DEFAULT '';
                 CREATE TABLE IF NOT EXISTS page_tags (
                    page_id TEXT NOT NULL,
                    tag TEXT NOT NULL,
                    PRIMARY KEY (page_id, tag),
                    FOREIGN KEY (page_id) REFERENCES pages(id) ON DELETE CASCADE
                 );
                 CREATE INDEX IF NOT EXISTS idx_page_tags_tag ON page_tags(tag);",
            )
            .map_err(|e| format!("migration v2 failed: {e}"))?;

            tx.execute(
                "INSERT INTO schema_migrations (version, applied_at) VALUES (2, ?1)",
                params![now_iso()],
            )
            .map_err(|e| format!("record migration v2 failed: {e}"))?;

            tx.commit()
                .map_err(|e| format!("commit migration v2 failed: {e}"))?;
        }

        if current_version < 3 {
            let tx = self
                .conn
                .transaction()
                .map_err(|e| format!("migration v3 tx failed: {e}"))?;

            tx.execute_batch(
                "ALTER TABLE pages ADD COLUMN ink_json TEXT NOT NULL DEFAULT '';
                 ALTER TABLE pages ADD COLUMN printout_json TEXT NOT NULL DEFAULT '';",
            )
            .map_err(|e| format!("migration v3 failed: {e}"))?;

            tx.execute(
                "INSERT INTO schema_migrations (version, applied_at) VALUES (3, ?1)",
                params![now_iso()],
            )
            .map_err(|e| format!("record migration v3 failed: {e}"))?;

            tx.commit()
                .map_err(|e| format!("commit migration v3 failed: {e}"))?;
        }

        if current_version < 4 {
            let tx = self
                .conn
                .transaction()
                .map_err(|e| format!("migration v4 tx failed: {e}"))?;

            tx.execute_batch(
                "ALTER TABLE sections ADD COLUMN is_locked INTEGER NOT NULL DEFAULT 0;
                 ALTER TABLE sections ADD COLUMN lock_salt TEXT NOT NULL DEFAULT '';
                 ALTER TABLE sections ADD COLUMN lock_verifier TEXT NOT NULL DEFAULT '';
                 ALTER TABLE pages ADD COLUMN audio_json TEXT NOT NULL DEFAULT '';",
            )
            .map_err(|e| format!("migration v4 failed: {e}"))?;

            tx.execute(
                "INSERT INTO schema_migrations (version, applied_at) VALUES (4, ?1)",
                params![now_iso()],
            )
            .map_err(|e| format!("record migration v4 failed: {e}"))?;

            tx.commit()
                .map_err(|e| format!("commit migration v4 failed: {e}"))?;
        }

        Ok(())
    }

    fn seed_if_empty(&mut self) -> Result<(), String> {
        let count: i64 = self
            .conn
            .query_row("SELECT COUNT(*) FROM notebooks", [], |r| r.get(0))
            .map_err(|e| format!("count notebooks failed: {e}"))?;
        if count > 0 {
            return Ok(());
        }

        let nb_uni = self.create_notebook("دانشگاه و جزوه‌ها", "#4169E1")?;
        let nb_personal = self.create_notebook("یادداشت‌های شخصی", "#24A89A")?;
        let nb_ideas = self.create_notebook("ایده‌ها و پروژه‌ها", "#9B7BEA")?;

        let sec_algo = self.create_section(&nb_uni.id, "طراحی الگوریتم", "#4169E1")?;
        let sec_os = self.create_section(&nb_uni.id, "سیستم‌عامل", "#24A89A")?;
        let sec_daily = self.create_section(&nb_personal.id, "برنامه‌ریزی هفتگی", "#24A89A")?;
        let sec_drafts = self.create_section(&nb_ideas.id, "پیش‌نویس‌ها", "#9B7BEA")?;

        let p1_html = "<h2 dir=\"rtl\">تحلیل پیچیدگی زمانی</h2><p dir=\"rtl\">به <strong>Notera</strong> خوش آمدید! ویرایشگر پیشرفته فاز ۲ از تیترها، چک‌لیست، جدول، بلوک کد، لینک و پیست تصویر پشتیبانی می‌کند.</p><p dir=\"ltr\">Big-O notation describes the upper bound of an algorithm's growth rate.</p><pre dir=\"ltr\"><code>fn binary_search(arr: &amp;[i32], target: i32) -&gt; Option&lt;usize&gt; {\n    arr.binary_search(&amp;target).ok()\n}</code></pre>";
        let p1 = self.create_page(
            &sec_algo.id,
            "جلسه اول — تحلیل پیچیدگی زمانی",
            "تحلیل پیچیدگی زمانی به Notera خوش آمدید! Big-O notation describes the upper bound of an algorithm's growth rate.",
            p1_html,
        )?;
        self.toggle_favorite(&p1.id, true)?;
        self.set_page_tags(&p1.id, &["الگوریتم".into(), "میان‌ترم".into()])?;

        let p2 = self.create_page(
            &sec_os.id,
            "مدیریت حافظه و صفحه‌بندی",
            "Paging allows the physical address space of a process to be non-contiguous. در معماری مدرن TLB نقش کش سریع جدول صفحه را بازی می‌کند.",
            "<p dir=\"ltr\">Paging allows the physical address space of a process to be non-contiguous.</p><p dir=\"rtl\">در معماری مدرن، TLB نقش کش سریع جدول صفحه را بازی می‌کند.</p>",
        )?;
        self.set_page_tags(&p2.id, &["سیستم‌عامل".into()])?;

        let p3 = self.create_page(
            &sec_daily.id,
            "کارهای این هفته",
            "مرور جزوه الگوریتم تمرین کدنویسی Rust و Tauri v2",
            "<ul class=\"checklist\"><li data-checked=\"true\"><input type=\"checkbox\" checked> <span>مرور جزوه الگوریتم قبل از امتحان میان‌ترم</span></li><li data-checked=\"false\"><input type=\"checkbox\"> <span>تمرین کدنویسی Rust و Tauri v2</span></li></ul>",
        )?;
        self.set_page_tags(&p3.id, &["برنامه‌ریزی".into()])?;

        self.create_page(
            &sec_drafts.id,
            "ایده‌های پروژه پایانی",
            "ساخت یک سیستم خلاصه‌سازی آفلاین جزوه‌های دانشگاهی با جستجوی سریع FTS5.",
            "<p dir=\"rtl\">ساخت یک سیستم خلاصه‌سازی آفلاین جزوه‌های دانشگاهی با جستجوی سریع FTS5.</p>",
        )?;

        Ok(())
    }

    pub fn load_workspace(&self, app_version: &str) -> Result<WorkspaceSnapshot, String> {
        let mut nb_stmt = self
            .conn
            .prepare(
                "SELECT id, title, color, position, created_at, updated_at
                 FROM notebooks ORDER BY position ASC, created_at ASC",
            )
            .map_err(|e| format!("prepare notebooks failed: {e}"))?;

        let notebooks = nb_stmt
            .query_map([], |row| {
                Ok(Notebook {
                    id: row.get(0)?,
                    title: row.get(1)?,
                    color: row.get(2)?,
                    position: row.get(3)?,
                    created_at: row.get(4)?,
                    updated_at: row.get(5)?,
                })
            })
            .map_err(|e| format!("query notebooks failed: {e}"))?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| format!("collect notebooks failed: {e}"))?;

        let mut sec_stmt = self
            .conn
            .prepare(
                "SELECT id, notebook_id, title, color, is_locked, position, created_at, updated_at
                 FROM sections ORDER BY notebook_id ASC, position ASC, created_at ASC",
            )
            .map_err(|e| format!("prepare sections failed: {e}"))?;

        let sections = sec_stmt
            .query_map([], |row| {
                Ok(Section {
                    id: row.get(0)?,
                    notebook_id: row.get(1)?,
                    title: row.get(2)?,
                    color: row.get(3)?,
                    is_locked: row.get::<_, i64>(4)? != 0,
                    position: row.get(5)?,
                    created_at: row.get(6)?,
                    updated_at: row.get(7)?,
                })
            })
            .map_err(|e| format!("query sections failed: {e}"))?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| format!("collect sections failed: {e}"))?;

        let mut tag_map: HashMap<String, Vec<String>> = HashMap::new();
        {
            let mut pt_stmt = self
                .conn
                .prepare("SELECT page_id, tag FROM page_tags ORDER BY tag ASC")
                .map_err(|e| format!("prepare page_tags failed: {e}"))?;
            let rows = pt_stmt
                .query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))
                .map_err(|e| format!("query page_tags failed: {e}"))?;
            for row in rows {
                let (pid, tag) = row.map_err(|e| format!("read page_tag failed: {e}"))?;
                tag_map.entry(pid).or_default().push(tag);
            }
        }

        let mut page_stmt = self
            .conn
            .prepare(
                "SELECT id, section_id, title, content, content_html, excerpt, is_favorite, is_trashed, position, created_at, updated_at, ink_json, printout_json, audio_json
                 FROM pages ORDER BY section_id ASC, position ASC, updated_at DESC",
            )
            .map_err(|e| format!("prepare pages failed: {e}"))?;

        let pages = page_stmt
            .query_map([], |row| {
                let id: String = row.get(0)?;
                Ok(Page {
                    tags: tag_map.remove(&id).unwrap_or_default(),
                    id,
                    section_id: row.get(1)?,
                    title: row.get(2)?,
                    content: row.get(3)?,
                    content_html: row.get(4)?,
                    excerpt: row.get(5)?,
                    is_favorite: row.get::<_, i64>(6)? != 0,
                    is_trashed: row.get::<_, i64>(7)? != 0,
                    position: row.get(8)?,
                    ink_json: row.get(11)?,
                    printout_json: row.get(12)?,
                    audio_json: row.get(13)?,
                    created_at: row.get(9)?,
                    updated_at: row.get(10)?,
                })
            })
            .map_err(|e| format!("query pages failed: {e}"))?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| format!("collect pages failed: {e}"))?;

        let tags = self.list_tags()?;
        let settings = self.get_settings()?;

        Ok(WorkspaceSnapshot {
            notebooks,
            sections,
            pages,
            tags,
            settings,
            app_version: app_version.to_string(),
        })
    }

    pub fn get_page_by_id(&self, page_id: &str) -> Result<Page, String> {
        let mut tags = Vec::new();
        {
            let mut stmt = self
                .conn
                .prepare("SELECT tag FROM page_tags WHERE page_id = ?1 ORDER BY tag ASC")
                .map_err(|e| format!("prepare page tags failed: {e}"))?;
            let rows = stmt
                .query_map(params![page_id], |r| r.get::<_, String>(0))
                .map_err(|e| format!("query page tags failed: {e}"))?;
            for r in rows {
                tags.push(r.map_err(|e| format!("read tag failed: {e}"))?);
            }
        }
        self.conn
            .query_row(
                "SELECT id, section_id, title, content, content_html, excerpt, is_favorite, is_trashed, position, created_at, updated_at, ink_json, printout_json, audio_json
                 FROM pages WHERE id = ?1",
                params![page_id],
                |row| {
                    Ok(Page {
                        id: row.get(0)?,
                        section_id: row.get(1)?,
                        title: row.get(2)?,
                        content: row.get(3)?,
                        content_html: row.get(4)?,
                        excerpt: row.get(5)?,
                        tags: tags.clone(),
                        is_favorite: row.get::<_, i64>(6)? != 0,
                        is_trashed: row.get::<_, i64>(7)? != 0,
                        position: row.get(8)?,
                        ink_json: row.get(11)?,
                        printout_json: row.get(12)?,
                        audio_json: row.get(13)?,
                        created_at: row.get(9)?,
                        updated_at: row.get(10)?,
                    })
                },
            )
            .map_err(|e| format!("page not found: {e}"))
    }

    pub fn list_tags(&self) -> Result<Vec<TagInfo>, String> {
        let mut stmt = self
            .conn
            .prepare(
                "SELECT pt.tag, COUNT(*) as cnt
                 FROM page_tags pt
                 INNER JOIN pages p ON p.id = pt.page_id
                 WHERE p.is_trashed = 0
                 GROUP BY pt.tag
                 ORDER BY cnt DESC, pt.tag ASC",
            )
            .map_err(|e| format!("prepare list_tags failed: {e}"))?;

        let rows = stmt
            .query_map([], |r| {
                Ok(TagInfo {
                    name: r.get(0)?,
                    count: r.get(1)?,
                })
            })
            .map_err(|e| format!("query list_tags failed: {e}"))?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| format!("collect list_tags failed: {e}"))?;
        Ok(rows)
    }

    pub fn set_page_tags(&mut self, page_id: &str, tags: &[String]) -> Result<Vec<String>, String> {
        let mut clean: Vec<String> = Vec::new();
        for t in tags {
            let trimmed = t.trim().trim_start_matches('#').to_string();
            if !trimmed.is_empty() && !clean.iter().any(|x| x.eq_ignore_ascii_case(&trimmed)) {
                clean.push(trimmed);
            }
        }
        let tx = self
            .conn
            .transaction()
            .map_err(|e| format!("tx failed: {e}"))?;
        tx.execute("DELETE FROM page_tags WHERE page_id = ?1", params![page_id])
            .map_err(|e| format!("clear page_tags failed: {e}"))?;
        for tag in &clean {
            tx.execute(
                "INSERT OR IGNORE INTO page_tags (page_id, tag) VALUES (?1, ?2)",
                params![page_id, tag],
            )
            .map_err(|e| format!("insert page_tag failed: {e}"))?;
        }
        tx.commit()
            .map_err(|e| format!("commit page_tags failed: {e}"))?;
        Ok(clean)
    }

    pub fn create_notebook(&mut self, title: &str, color: &str) -> Result<Notebook, String> {
        let now = now_iso();
        let id = Uuid::new_v4().to_string();
        let next_pos: i64 = self
            .conn
            .query_row(
                "SELECT COALESCE(MAX(position), -1) + 1 FROM notebooks",
                [],
                |r| r.get(0),
            )
            .map_err(|e| format!("next notebook pos failed: {e}"))?;

        let clean_title = if title.trim().is_empty() {
            "Untitled Notebook"
        } else {
            title.trim()
        };
        let clean_color = if color.trim().is_empty() {
            "#4169E1"
        } else {
            color.trim()
        };

        self.conn
            .execute(
                "INSERT INTO notebooks (id, title, color, position, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                params![id, clean_title, clean_color, next_pos, now, now],
            )
            .map_err(|e| format!("insert notebook failed: {e}"))?;

        Ok(Notebook {
            id,
            title: clean_title.to_string(),
            color: clean_color.to_string(),
            position: next_pos,
            created_at: now.clone(),
            updated_at: now,
        })
    }

    pub fn rename_notebook(
        &mut self,
        id: &str,
        title: &str,
        color: Option<&str>,
    ) -> Result<(), String> {
        let now = now_iso();
        if let Some(c) = color {
            self.conn
                .execute(
                    "UPDATE notebooks SET title = ?1, color = ?2, updated_at = ?3 WHERE id = ?4",
                    params![title.trim(), c.trim(), now, id],
                )
                .map_err(|e| format!("rename notebook failed: {e}"))?;
        } else {
            self.conn
                .execute(
                    "UPDATE notebooks SET title = ?1, updated_at = ?2 WHERE id = ?3",
                    params![title.trim(), now, id],
                )
                .map_err(|e| format!("rename notebook failed: {e}"))?;
        }
        Ok(())
    }

    pub fn delete_notebook(&mut self, id: &str) -> Result<(), String> {
        let tx = self
            .conn
            .transaction()
            .map_err(|e| format!("tx failed: {e}"))?;
        tx.execute(
            "DELETE FROM pages_fts WHERE page_id IN (
                SELECT p.id FROM pages p
                INNER JOIN sections s ON p.section_id = s.id
                WHERE s.notebook_id = ?1
            )",
            params![id],
        )
        .map_err(|e| format!("delete fts for notebook failed: {e}"))?;
        tx.execute("DELETE FROM notebooks WHERE id = ?1", params![id])
            .map_err(|e| format!("delete notebook failed: {e}"))?;
        tx.commit()
            .map_err(|e| format!("commit delete notebook failed: {e}"))
    }

    pub fn reorder_notebooks(&mut self, ordered_ids: &[String]) -> Result<(), String> {
        let tx = self
            .conn
            .transaction()
            .map_err(|e| format!("tx failed: {e}"))?;
        let now = now_iso();
        for (idx, id) in ordered_ids.iter().enumerate() {
            tx.execute(
                "UPDATE notebooks SET position = ?1, updated_at = ?2 WHERE id = ?3",
                params![idx as i64, now, id],
            )
            .map_err(|e| format!("reorder notebook failed: {e}"))?;
        }
        tx.commit()
            .map_err(|e| format!("commit reorder notebooks failed: {e}"))
    }

    pub fn create_section(
        &mut self,
        notebook_id: &str,
        title: &str,
        color: &str,
    ) -> Result<Section, String> {
        let now = now_iso();
        let id = Uuid::new_v4().to_string();
        let next_pos: i64 = self
            .conn
            .query_row(
                "SELECT COALESCE(MAX(position), -1) + 1 FROM sections WHERE notebook_id = ?1",
                params![notebook_id],
                |r| r.get(0),
            )
            .map_err(|e| format!("next section pos failed: {e}"))?;

        let clean_title = if title.trim().is_empty() {
            "Untitled Section"
        } else {
            title.trim()
        };
        let clean_color = if color.trim().is_empty() {
            "#24A89A"
        } else {
            color.trim()
        };

        self.conn
            .execute(
                "INSERT INTO sections (id, notebook_id, title, color, position, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                params![id, notebook_id, clean_title, clean_color, next_pos, now, now],
            )
            .map_err(|e| format!("insert section failed: {e}"))?;

        Ok(Section {
            id,
            notebook_id: notebook_id.to_string(),
            title: clean_title.to_string(),
            color: clean_color.to_string(),
            is_locked: false,
            position: next_pos,
            created_at: now.clone(),
            updated_at: now,
        })
    }

    pub fn rename_section(&mut self, id: &str, title: &str) -> Result<(), String> {
        self.conn
            .execute(
                "UPDATE sections SET title = ?1, updated_at = ?2 WHERE id = ?3",
                params![title.trim(), now_iso(), id],
            )
            .map_err(|e| format!("rename section failed: {e}"))?;
        Ok(())
    }

    pub fn delete_section(&mut self, id: &str) -> Result<(), String> {
        let tx = self
            .conn
            .transaction()
            .map_err(|e| format!("tx failed: {e}"))?;
        tx.execute(
            "DELETE FROM pages_fts WHERE page_id IN (SELECT id FROM pages WHERE section_id = ?1)",
            params![id],
        )
        .map_err(|e| format!("delete fts for section failed: {e}"))?;
        tx.execute("DELETE FROM sections WHERE id = ?1", params![id])
            .map_err(|e| format!("delete section failed: {e}"))?;
        tx.commit()
            .map_err(|e| format!("commit delete section failed: {e}"))
    }

    pub fn reorder_sections(
        &mut self,
        notebook_id: &str,
        ordered_ids: &[String],
    ) -> Result<(), String> {
        let tx = self
            .conn
            .transaction()
            .map_err(|e| format!("tx failed: {e}"))?;
        let now = now_iso();
        for (idx, id) in ordered_ids.iter().enumerate() {
            tx.execute(
                "UPDATE sections SET notebook_id = ?1, position = ?2, updated_at = ?3 WHERE id = ?4",
                params![notebook_id, idx as i64, now, id],
            )
            .map_err(|e| format!("reorder section failed: {e}"))?;
        }
        tx.commit()
            .map_err(|e| format!("commit reorder sections failed: {e}"))
    }

    pub fn create_page(
        &mut self,
        section_id: &str,
        title: &str,
        content: &str,
        content_html: &str,
    ) -> Result<Page, String> {
        let now = now_iso();
        let id = Uuid::new_v4().to_string();
        let next_pos: i64 = self
            .conn
            .query_row(
                "SELECT COALESCE(MAX(position), -1) + 1 FROM pages WHERE section_id = ?1",
                params![section_id],
                |r| r.get(0),
            )
            .map_err(|e| format!("next page pos failed: {e}"))?;

        let clean_title = if title.trim().is_empty() {
            "Untitled Page"
        } else {
            title.trim()
        };
        let excerpt = build_excerpt(content);

        let tx = self
            .conn
            .transaction()
            .map_err(|e| format!("tx failed: {e}"))?;
        tx.execute(
            "INSERT INTO pages (id, section_id, title, content, content_html, excerpt, is_favorite, is_trashed, position, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, 0, 0, ?7, ?8, ?9)",
            params![id, section_id, clean_title, content, content_html, excerpt, next_pos, now, now],
        )
        .map_err(|e| format!("insert page failed: {e}"))?;

        tx.execute(
            "INSERT INTO pages_fts (page_id, title, content) VALUES (?1, ?2, ?3)",
            params![id, clean_title, content],
        )
        .map_err(|e| format!("insert fts failed: {e}"))?;

        tx.commit()
            .map_err(|e| format!("commit create page failed: {e}"))?;

        Ok(Page {
            id,
            section_id: section_id.to_string(),
            title: clean_title.to_string(),
            content: content.to_string(),
            content_html: content_html.to_string(),
            excerpt,
            tags: Vec::new(),
            ink_json: String::new(),
            printout_json: String::new(),
            audio_json: String::new(),
            is_favorite: false,
            is_trashed: false,
            position: next_pos,
            created_at: now.clone(),
            updated_at: now,
        })
    }

    pub fn update_page(
        &mut self,
        id: &str,
        title: &str,
        content: &str,
        content_html: &str,
    ) -> Result<String, String> {
        let now = now_iso();
        let clean_title = if title.trim().is_empty() {
            "Untitled Page"
        } else {
            title.trim()
        };
        let excerpt = build_excerpt(content);

        let tx = self
            .conn
            .transaction()
            .map_err(|e| format!("tx failed: {e}"))?;
        tx.execute(
            "UPDATE pages SET title = ?1, content = ?2, content_html = ?3, excerpt = ?4, updated_at = ?5 WHERE id = ?6",
            params![clean_title, content, content_html, excerpt, now, id],
        )
        .map_err(|e| format!("update page failed: {e}"))?;

        tx.execute("DELETE FROM pages_fts WHERE page_id = ?1", params![id])
            .map_err(|e| format!("fts delete failed: {e}"))?;
        tx.execute(
            "INSERT INTO pages_fts (page_id, title, content) VALUES (?1, ?2, ?3)",
            params![id, clean_title, content],
        )
        .map_err(|e| format!("fts insert failed: {e}"))?;

        tx.commit()
            .map_err(|e| format!("commit update page failed: {e}"))?;
        Ok(now)
    }

    pub fn save_page_audio(&mut self, page_id: &str, audio_json: &str) -> Result<String, String> {
        let now = now_iso();
        self.conn
            .execute(
                "UPDATE pages SET audio_json = ?1, updated_at = ?2 WHERE id = ?3",
                params![audio_json, now, page_id],
            )
            .map_err(|e| format!("save audio failed: {e}"))?;
        Ok(now)
    }

    pub fn lock_section(&mut self, section_id: &str, password: &str) -> Result<(), String> {
        if password.len() < 4 {
            return Err("Password must be at least 4 characters.".to_string());
        }
        let salt = crate::crypto::generate_salt();
        let key = crate::crypto::derive_key(password, &salt)?;
        let verifier = crate::crypto::make_verifier(&key);

        let rows: Vec<(String, String, String, String, String, String)> = {
            let mut stmt = self
                .conn
                .prepare("SELECT id, content, content_html, ink_json, printout_json, audio_json FROM pages WHERE section_id = ?1")
                .map_err(|e| format!("select section pages failed: {e}"))?;
            let collected = stmt
                .query_map(params![section_id], |r| {
                    Ok((
                        r.get(0)?,
                        r.get(1)?,
                        r.get(2)?,
                        r.get(3)?,
                        r.get(4)?,
                        r.get(5)?,
                    ))
                })
                .map_err(|e| format!("query section pages failed: {e}"))?
                .collect::<Result<Vec<_>, _>>()
                .map_err(|e| format!("collect section pages failed: {e}"))?;
            collected
        };

        let tx = self
            .conn
            .transaction()
            .map_err(|e| format!("tx failed: {e}"))?;
        for (pid, content, html, ink, printout, audio) in rows {
            let e_content = crate::crypto::encrypt_string(&content, &key)?;
            let e_html = crate::crypto::encrypt_string(&html, &key)?;
            let e_ink = crate::crypto::encrypt_string(&ink, &key)?;
            let e_printout = crate::crypto::encrypt_string(&printout, &key)?;
            let e_audio = crate::crypto::encrypt_string(&audio, &key)?;
            tx.execute(
                "UPDATE pages SET content = ?1, content_html = ?2, excerpt = '🔒 Encrypted', ink_json = ?3, printout_json = ?4, audio_json = ?5 WHERE id = ?6",
                params![e_content, e_html, e_ink, e_printout, e_audio, pid],
            )
            .map_err(|e| format!("encrypt page failed: {e}"))?;
            tx.execute("DELETE FROM pages_fts WHERE page_id = ?1", params![pid])
                .map_err(|e| format!("clear fts on lock failed: {e}"))?;
        }
        tx.execute(
            "UPDATE sections SET is_locked = 1, lock_salt = ?1, lock_verifier = ?2, updated_at = ?3 WHERE id = ?4",
            params![salt, verifier, now_iso(), section_id],
        )
        .map_err(|e| format!("mark section locked failed: {e}"))?;
        tx.commit().map_err(|e| format!("commit lock failed: {e}"))
    }

    pub fn unlock_section(&mut self, section_id: &str, password: &str) -> Result<(), String> {
        let (salt, stored_verifier): (String, String) = self
            .conn
            .query_row(
                "SELECT lock_salt, lock_verifier FROM sections WHERE id = ?1 AND is_locked = 1",
                params![section_id],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .map_err(|_| "Section is not locked.".to_string())?;

        let key = crate::crypto::derive_key(password, &salt)?;
        if crate::crypto::make_verifier(&key) != stored_verifier {
            return Err("Incorrect password.".to_string());
        }

        let rows: Vec<(String, String, String, String, String, String, String)> = {
            let mut stmt = self
                .conn
                .prepare("SELECT id, title, content, content_html, ink_json, printout_json, audio_json FROM pages WHERE section_id = ?1")
                .map_err(|e| format!("select locked pages failed: {e}"))?;
            let collected = stmt
                .query_map(params![section_id], |r| {
                    Ok((
                        r.get(0)?,
                        r.get(1)?,
                        r.get(2)?,
                        r.get(3)?,
                        r.get(4)?,
                        r.get(5)?,
                        r.get(6)?,
                    ))
                })
                .map_err(|e| format!("query locked pages failed: {e}"))?
                .collect::<Result<Vec<_>, _>>()
                .map_err(|e| format!("collect locked pages failed: {e}"))?;
            collected
        };

        let tx = self
            .conn
            .transaction()
            .map_err(|e| format!("tx failed: {e}"))?;
        for (pid, title, content, html, ink, printout, audio) in rows {
            let d_content = crate::crypto::decrypt_string(&content, &key)?;
            let d_html = crate::crypto::decrypt_string(&html, &key)?;
            let d_ink = crate::crypto::decrypt_string(&ink, &key)?;
            let d_printout = crate::crypto::decrypt_string(&printout, &key)?;
            let d_audio = crate::crypto::decrypt_string(&audio, &key)?;
            let excerpt = build_excerpt(&d_content);
            tx.execute(
                "UPDATE pages SET content = ?1, content_html = ?2, excerpt = ?3, ink_json = ?4, printout_json = ?5, audio_json = ?6 WHERE id = ?7",
                params![d_content, d_html, excerpt, d_ink, d_printout, d_audio, pid],
            )
            .map_err(|e| format!("decrypt page failed: {e}"))?;
            tx.execute("DELETE FROM pages_fts WHERE page_id = ?1", params![pid])
                .map_err(|e| format!("fts clear failed: {e}"))?;
            tx.execute(
                "INSERT INTO pages_fts (page_id, title, content) VALUES (?1, ?2, ?3)",
                params![pid, title, d_content],
            )
            .map_err(|e| format!("fts restore failed: {e}"))?;
        }
        tx.execute(
            "UPDATE sections SET is_locked = 0, lock_salt = '', lock_verifier = '', updated_at = ?1 WHERE id = ?2",
            params![now_iso(), section_id],
        )
        .map_err(|e| format!("mark section unlocked failed: {e}"))?;
        tx.commit()
            .map_err(|e| format!("commit unlock failed: {e}"))
    }

    pub fn checkpoint_wal(&self) -> Result<(), String> {
        self.conn
            .execute_batch("PRAGMA wal_checkpoint(TRUNCATE);")
            .map_err(|e| format!("wal checkpoint failed: {e}"))
    }

    pub fn save_page_annotations(
        &mut self,
        page_id: &str,
        ink_json: &str,
        printout_json: &str,
    ) -> Result<String, String> {
        let now = now_iso();
        self.conn
            .execute(
                "UPDATE pages SET ink_json = ?1, printout_json = ?2, updated_at = ?3 WHERE id = ?4",
                params![ink_json, printout_json, now, page_id],
            )
            .map_err(|e| format!("save annotations failed: {e}"))?;
        Ok(now)
    }

    pub fn toggle_favorite(&mut self, id: &str, is_favorite: bool) -> Result<(), String> {
        self.conn
            .execute(
                "UPDATE pages SET is_favorite = ?1, updated_at = ?2 WHERE id = ?3",
                params![if is_favorite { 1 } else { 0 }, now_iso(), id],
            )
            .map_err(|e| format!("toggle favorite failed: {e}"))?;
        Ok(())
    }

    pub fn set_trashed(&mut self, id: &str, is_trashed: bool) -> Result<(), String> {
        self.conn
            .execute(
                "UPDATE pages SET is_trashed = ?1, updated_at = ?2 WHERE id = ?3",
                params![if is_trashed { 1 } else { 0 }, now_iso(), id],
            )
            .map_err(|e| format!("set trashed failed: {e}"))?;
        Ok(())
    }

    pub fn delete_page_permanently(&mut self, id: &str) -> Result<(), String> {
        let tx = self
            .conn
            .transaction()
            .map_err(|e| format!("tx failed: {e}"))?;
        tx.execute("DELETE FROM pages_fts WHERE page_id = ?1", params![id])
            .map_err(|e| format!("delete fts failed: {e}"))?;
        tx.execute("DELETE FROM pages WHERE id = ?1", params![id])
            .map_err(|e| format!("delete page failed: {e}"))?;
        tx.commit()
            .map_err(|e| format!("commit delete page failed: {e}"))
    }

    pub fn reorder_pages(
        &mut self,
        section_id: &str,
        ordered_ids: &[String],
    ) -> Result<(), String> {
        let tx = self
            .conn
            .transaction()
            .map_err(|e| format!("tx failed: {e}"))?;
        let now = now_iso();
        for (idx, id) in ordered_ids.iter().enumerate() {
            tx.execute(
                "UPDATE pages SET section_id = ?1, position = ?2, updated_at = ?3 WHERE id = ?4",
                params![section_id, idx as i64, now, id],
            )
            .map_err(|e| format!("reorder page failed: {e}"))?;
        }
        tx.commit()
            .map_err(|e| format!("commit reorder pages failed: {e}"))
    }

    pub fn search_pages(&self, query: &str, tag: Option<&str>) -> Result<Vec<SearchHit>, String> {
        let trimmed = query.trim();
        if trimmed.is_empty() {
            return Ok(Vec::new());
        }

        let safe_terms: Vec<String> = trimmed
            .split_whitespace()
            .map(|term| {
                let cleaned = term.replace('"', "");
                format!("\"{cleaned}\"*")
            })
            .collect();
        let fts_query = safe_terms.join(" ");

        if let Some(tag_filter) = tag.map(str::trim).filter(|t| !t.is_empty()) {
            let mut stmt = self
                .conn
                .prepare(
                    "SELECT p.id, p.section_id, p.title,
                            snippet(pages_fts, 2, '<mark>', '</mark>', '...', 18),
                            p.updated_at
                     FROM pages_fts
                     INNER JOIN pages p ON p.id = pages_fts.page_id
                     INNER JOIN page_tags pt ON pt.page_id = p.id
                     WHERE pages_fts MATCH ?1 AND p.is_trashed = 0 AND pt.tag = ?2
                     ORDER BY bm25(pages_fts) ASC
                     LIMIT 40",
                )
                .map_err(|e| format!("prepare tagged search failed: {e}"))?;
            let rows = stmt
                .query_map(params![fts_query, tag_filter], |row| {
                    Ok(SearchHit {
                        page_id: row.get(0)?,
                        section_id: row.get(1)?,
                        title: row.get(2)?,
                        snippet: row.get(3)?,
                        updated_at: row.get(4)?,
                    })
                })
                .map_err(|e| format!("query tagged search failed: {e}"))?
                .collect::<Result<Vec<_>, _>>()
                .map_err(|e| format!("collect tagged search failed: {e}"))?;
            return Ok(rows);
        }

        let mut stmt = self
            .conn
            .prepare(
                "SELECT p.id, p.section_id, p.title,
                        snippet(pages_fts, 2, '<mark>', '</mark>', '...', 18),
                        p.updated_at
                 FROM pages_fts
                 INNER JOIN pages p ON p.id = pages_fts.page_id
                 WHERE pages_fts MATCH ?1 AND p.is_trashed = 0
                 ORDER BY bm25(pages_fts) ASC
                 LIMIT 40",
            )
            .map_err(|e| format!("prepare search failed: {e}"))?;

        let rows = stmt
            .query_map(params![fts_query], |row| {
                Ok(SearchHit {
                    page_id: row.get(0)?,
                    section_id: row.get(1)?,
                    title: row.get(2)?,
                    snippet: row.get(3)?,
                    updated_at: row.get(4)?,
                })
            })
            .map_err(|e| format!("query search failed: {e}"))?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| format!("collect search failed: {e}"))?;

        Ok(rows)
    }

    pub fn rebuild_fts_index<F>(&mut self, mut on_progress: F) -> Result<usize, String>
    where
        F: FnMut(usize, usize),
    {
        let pages: Vec<(String, String, String)> = {
            let mut stmt = self
                .conn
                .prepare("SELECT id, title, content FROM pages")
                .map_err(|e| format!("prepare reindex failed: {e}"))?;
            let collected = stmt
                .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
                .map_err(|e| format!("query reindex failed: {e}"))?
                .collect::<Result<Vec<_>, _>>()
                .map_err(|e| format!("collect reindex failed: {e}"))?;
            collected
        };

        let total = pages.len();
        let tx = self
            .conn
            .transaction()
            .map_err(|e| format!("tx failed: {e}"))?;
        tx.execute("DELETE FROM pages_fts", [])
            .map_err(|e| format!("clear fts failed: {e}"))?;

        for (idx, (id, title, content)) in pages.iter().enumerate() {
            tx.execute(
                "INSERT INTO pages_fts (page_id, title, content) VALUES (?1, ?2, ?3)",
                params![id, title, content],
            )
            .map_err(|e| format!("reindex insert failed: {e}"))?;
            on_progress(idx + 1, total);
        }

        tx.commit()
            .map_err(|e| format!("commit reindex failed: {e}"))?;
        Ok(total)
    }

    pub fn get_settings(&self) -> Result<AppSettings, String> {
        let mut settings = AppSettings::default();
        if let Some(theme) = self.get_setting_raw("theme")? {
            settings.theme = theme;
        }
        if let Some(lang) = self.get_setting_raw("language")? {
            settings.language = lang;
        }
        if let Some(ver) = self.get_setting_raw("last_seen_version")? {
            settings.last_seen_version = ver;
        }
        Ok(settings)
    }

    pub fn save_settings(&mut self, settings: &AppSettings) -> Result<(), String> {
        let tx = self
            .conn
            .transaction()
            .map_err(|e| format!("tx failed: {e}"))?;
        for (k, v) in [
            ("theme", settings.theme.as_str()),
            ("language", settings.language.as_str()),
            ("last_seen_version", settings.last_seen_version.as_str()),
        ] {
            tx.execute(
                "INSERT INTO app_settings (key, value) VALUES (?1, ?2)
                 ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                params![k, v],
            )
            .map_err(|e| format!("save setting {k} failed: {e}"))?;
        }
        tx.commit()
            .map_err(|e| format!("commit settings failed: {e}"))
    }

    fn get_setting_raw(&self, key: &str) -> Result<Option<String>, String> {
        self.conn
            .query_row(
                "SELECT value FROM app_settings WHERE key = ?1",
                params![key],
                |row| row.get(0),
            )
            .optional()
            .map_err(|e| format!("read setting {key} failed: {e}"))
    }
}

fn now_iso() -> String {
    Utc::now().to_rfc3339()
}

fn build_excerpt(content: &str) -> String {
    let single_line: String = content
        .lines()
        .map(str::trim)
        .filter(|l| !l.is_empty())
        .collect::<Vec<_>>()
        .join(" ");
    let mut chars = single_line.chars();
    let truncated: String = chars.by_ref().take(140).collect();
    if chars.next().is_some() {
        format!("{truncated}...")
    } else {
        truncated
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn crud_tags_rich_html_and_fts5_search_work() {
        let mut db = Database::open_in_memory().expect("in-memory db");
        let nb1 = db.create_notebook("Algorithms", "#4169E1").expect("nb1");
        let nb2 = db.create_notebook("Physics", "#24A89A").expect("nb2");
        db.reorder_notebooks(&[nb2.id.clone(), nb1.id.clone()])
            .expect("reorder notebooks");

        let sec = db
            .create_section(&nb1.id, "Week 1", "#4169E1")
            .expect("section");
        let p1 = db
            .create_page(
                &sec.id,
                "جستجوی دودویی",
                "Binary search runs in O(log n) time.",
                "<p>Binary search runs in <strong>O(log n)</strong> time.</p>",
            )
            .expect("p1");
        let saved_tags = db
            .set_page_tags(&p1.id, &["#exam".into(), "الگوریتم".into(), "exam".into()])
            .expect("set tags");
        assert_eq!(saved_tags, vec!["exam", "الگوریتم"]);

        let hits = db
            .search_pages("Binary", Some("exam"))
            .expect("tagged search");
        assert_eq!(hits.len(), 1);
        assert_eq!(hits[0].page_id, p1.id);
        assert!(hits[0].snippet.contains("<mark>"));

        let empty_hits = db.search_pages("Binary", Some("other")).expect("other tag");
        assert!(empty_hits.is_empty());

        let snap = db.load_workspace("0.2.0").expect("snapshot");
        assert_eq!(snap.tags.len(), 2);
        assert_eq!(snap.pages[0].tags.len(), 2);
        assert!(snap.pages[0].content_html.contains("<strong>"));
    }
}
