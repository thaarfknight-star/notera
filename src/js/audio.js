// Offline lecture audio recorder using built-in MediaRecorder API (zero extra binary size)
import { getLang } from "./i18n.js";

export class AudioNotesController {
  constructor(listEl, recBtn, onSave) {
    this.listEl = listEl;
    this.recBtn = recBtn;
    this.onSave = onSave;
    this.clips = [];
    this.recorder = null;
    this.chunks = [];
    this.timer = null;
    this.seconds = 0;

    this.recBtn.addEventListener("click", () => this.toggleRecord());
  }

  load(audioJson) {
    try {
      this.clips = audioJson ? JSON.parse(audioJson) : [];
    } catch {
      this.clips = [];
    }
    this.render();
  }

  async toggleRecord() {
    if (this.recorder && this.recorder.state === "recording") {
      this.recorder.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.chunks = [];
      this.seconds = 0;
      this.recorder = new MediaRecorder(stream);
      this.recorder.ondataavailable = (e) => {
        if (e.data.size > 0) this.chunks.push(e.data);
      };
      this.recorder.onstop = () => {
        clearInterval(this.timer);
        stream.getTracks().forEach((tr) => tr.stop());
        this.recBtn.classList.remove("recording");
        this.recBtn.textContent = "🎙️";
        const blob = new Blob(this.chunks, { type: "audio/webm" });
        const reader = new FileReader();
        reader.onload = () => {
          this.clips.push({
            id: crypto.randomUUID(),
            created_at: new Date().toISOString(),
            duration: this.seconds,
            data_url: reader.result,
          });
          this.render();
          this.onSave(JSON.stringify(this.clips));
        };
        reader.readAsDataURL(blob);
      };
      this.recorder.start();
      this.recBtn.classList.add("recording");
      this.recBtn.textContent = "⏹ 00:00";
      this.timer = setInterval(() => {
        this.seconds += 1;
        const mm = String(Math.floor(this.seconds / 60)).padStart(2, "0");
        const ss = String(this.seconds % 60).padStart(2, "0");
        this.recBtn.textContent = `⏹ ${mm}:${ss}`;
      }, 1000);
    } catch (err) {
      window.alert(
        getLang() === "fa"
          ? `دسترسی به میکروفون برقرار نشد: ${err.message || err}`
          : `Microphone unavailable: ${err.message || err}`
      );
    }
  }

  render() {
    if (!this.clips.length) {
      this.listEl.innerHTML = "";
      this.listEl.classList.add("hidden");
      return;
    }
    this.listEl.classList.remove("hidden");
    this.listEl.innerHTML = this.clips
      .map(
        (c, idx) => `
        <div class="audio-clip-row">
          <span>🎙️ #${idx + 1} (${c.duration || 0}s)</span>
          <audio controls src="${c.data_url}"></audio>
          <button class="icon-btn" data-del-audio="${c.id}" title="Delete">×</button>
        </div>`
      )
      .join("");
    this.listEl.querySelectorAll("[data-del-audio]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.clips = this.clips.filter((c) => c.id !== btn.dataset.delAudio);
        this.render();
        this.onSave(JSON.stringify(this.clips));
      });
    });
  }
}
