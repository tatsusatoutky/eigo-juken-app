// 定数・設定値
const CONFIG = {
  STORAGE_PREFIX: "eigo-juken:v1:",
  // SM-2簡易版の復習間隔ステップ（日）。SPEC.md 4章を参照。
  INTERVAL_STEPS: [1, 3, 7, 14, 30, 60],
  MASTER_STREAK: 5,
  MASTER_MIN_INTERVAL: 60,
  // 意味を問う出題パターン（basic/pre2のみが対象）
  MEANING_QUIZ_TYPES: ["enToJa", "jaToEn", "fillBlank"],
  DATA_WORDS_URL: "data/words.json",
  DATA_PHRASES_URL: "data/phrases.json",
  DATA_DIALOGUES_URL: "data/dialogues.json",
  DATA_GRAMMAR_URL: "data/grammar.json",
};
