// 発音読み上げ（Web Speech API、SPEC.md 11章を参照。追加ライブラリ不要でiOS Safariにも対応）
const Speech = {
  supported: typeof window !== "undefined" && "speechSynthesis" in window,
  enabled: true,

  speak(text) {
    if (!this.supported || !this.enabled || !text) return;
    try {
      window.speechSynthesis.cancel(); // 前の発話が残っていたら止めてから話す
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "en-US";
      utterance.rate = 0.95;
      window.speechSynthesis.speak(utterance);
    } catch (e) {
      // 読み上げに失敗しても学習の進行は止めない
    }
  },
};
