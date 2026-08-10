// 出題パターンの生成（SPEC.md 5章を参照）
// entryType ごとに出題形式が異なる：
//   word     … intro(英検4〜5級)はスペル入力のみ。basic/pre2はenToJa/jaToEn/spelling/fillBlankをランダム
//   phrase   … 意味の4択 or 例文の空所補充(4択)をランダム
//   dialogue … 会話の空所補充(4択)。選択肢はコンテンツ作成時に用意済み
//   grammar  … choice4(4択穴埋め) or conjugate(動詞活用などの自由記述)。データ側のquestionTypeに従う
const Quiz = {
  shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  },

  escapeRe(s) {
    return s.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&");
  },

  // pool内から正解以外をランダムに抜き出し、指定フィールドの値を返す（4択の不正解選択肢用）
  pickDistractors(pool, correctItem, field, count) {
    const candidates = pool.filter((item) => item.id !== correctItem.id);
    return this.shuffle(candidates).slice(0, count).map((item) => item[field]);
  },

  buildWordQuestion(word, meaningPool) {
    let type;
    if (word.level === "intro") {
      type = "spelling";
    } else {
      const candidates = ["enToJa", "jaToEn", "spelling", "fillBlank"];
      type = candidates[Math.floor(Math.random() * candidates.length)];
      if (type === "fillBlank") {
        const re = new RegExp("\\b" + this.escapeRe(word.english) + "\\b", "i");
        if (!re.test(word.exampleEn)) type = "enToJa"; // 例文中に語形そのままで見つからない場合の保険
      }
    }

    const base = { type, entryType: "word", entry: word };
    if (type === "enToJa") {
      // 品詞は正解の大きな手がかりになってしまうため出題文には出さず、解答解説側でのみ表示する（Quiz.describe参照）
      const choices = this.shuffle([word.meaningJa, ...this.pickDistractors(meaningPool, word, "meaningJa", 3)]);
      return { ...base, promptMain: word.english, promptSub: "", choices, correct: word.meaningJa };
    }
    if (type === "jaToEn") {
      const choices = this.shuffle([word.english, ...this.pickDistractors(meaningPool, word, "english", 3)]);
      return { ...base, promptMain: word.meaningJa, promptSub: "", choices, correct: word.english };
    }
    if (type === "fillBlank") {
      const re = new RegExp("\\b" + this.escapeRe(word.english) + "\\b", "i");
      const blanked = word.exampleEn.replace(re, "_____");
      const choices = this.shuffle([word.english, ...this.pickDistractors(meaningPool, word, "english", 3)]);
      return { ...base, promptMain: blanked, promptSub: word.exampleJa, choices, correct: word.english };
    }
    // spelling
    return { ...base, promptMain: word.meaningJa, promptSub: word.exampleJa, correct: word.english };
  },

  buildPhraseQuestion(phrase, phrasePool) {
    const candidates = ["meaning4", "fillBlank"];
    let type = candidates[Math.floor(Math.random() * candidates.length)];
    if (type === "fillBlank") {
      const re = new RegExp(this.escapeRe(phrase.phrase), "i");
      if (!re.test(phrase.exampleEn)) type = "meaning4"; // ~ing等プレースホルダや活用で例文中に原形のまま見つからない場合の保険
    }

    const base = { entryType: "phrase", entry: phrase };
    if (type === "meaning4") {
      const choices = this.shuffle([phrase.meaningJa, ...this.pickDistractors(phrasePool, phrase, "meaningJa", 3)]);
      return { ...base, type: "phraseMeaning4", promptMain: phrase.phrase, promptSub: "", choices, correct: phrase.meaningJa };
    }
    const re = new RegExp(this.escapeRe(phrase.phrase), "i");
    const blanked = phrase.exampleEn.replace(re, "_____");
    const choices = this.shuffle([phrase.phrase, ...this.pickDistractors(phrasePool, phrase, "phrase", 3)]);
    return { ...base, type: "phraseFillBlank", promptMain: blanked, promptSub: phrase.exampleJa, choices, correct: phrase.phrase };
  },

  buildDialogueQuestion(dialogue) {
    return {
      type: "dialogue4",
      entryType: "dialogue",
      entry: dialogue,
      promptMain: dialogue.questionText,
      promptSub: dialogue.meaningJa,
      choices: dialogue.choices,
      correct: dialogue.lineEn,
    };
  },

  buildGrammarQuestion(g) {
    const base = { entryType: "grammar", entry: g, promptMain: g.questionText, promptSub: g.unit };
    if (g.questionType === "choice4") {
      return { ...base, type: "grammarChoice4", choices: g.choices, correct: g.correctAnswer };
    }
    // conjugate（動詞活用などの自由記述、スペル入力と同じ扱いで比較する）
    return { ...base, type: "grammarConjugate", correct: g.correctAnswer };
  },

  // entryType, entry, pools({wordMeaningPool, phrasePool}) を受けて出題を1件生成する
  build(entryType, entry, pools) {
    if (entryType === "word") return this.buildWordQuestion(entry, pools.wordMeaningPool);
    if (entryType === "phrase") return this.buildPhraseQuestion(entry, pools.phrasePool);
    if (entryType === "dialogue") return this.buildDialogueQuestion(entry);
    if (entryType === "grammar") return this.buildGrammarQuestion(entry);
    throw new Error("unknown entryType: " + entryType);
  },

  // フィードバック画面表示用に、entryTypeごとに異なる項目形状を共通の見出し/説明に変換する
  describe(entryType, entry) {
    if (entryType === "word") {
      const meaning = entry.pos ? entry.pos + "・" + entry.meaningJa : entry.meaningJa;
      return { term: entry.english, meaning, exampleEn: entry.exampleEn, exampleJa: entry.exampleJa };
    }
    if (entryType === "phrase") {
      return { term: entry.phrase, meaning: entry.meaningJa, exampleEn: entry.exampleEn, exampleJa: entry.exampleJa };
    }
    if (entryType === "dialogue") {
      return { term: entry.lineEn, meaning: entry.meaningJa, exampleEn: "→ " + entry.replyEn, exampleJa: "" };
    }
    if (entryType === "grammar") {
      return { term: entry.correctAnswer, meaning: entry.unit, exampleEn: entry.questionText, exampleJa: entry.explanation };
    }
    return { term: "", meaning: "", exampleEn: "", exampleJa: "" };
  },
};
