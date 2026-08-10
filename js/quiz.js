// 出題パターンの生成（SPEC.md 5章を参照）
// - intro（英検4〜5級）の単語はスペル入力でのみ出題する
// - basic/pre2の単語は enToJa / jaToEn / spelling / fillBlank をランダムに出題する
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

  pickDistractors(pool, correctWord, field, count) {
    const candidates = pool.filter((w) => w.id !== correctWord.id);
    return this.shuffle(candidates).slice(0, count).map((w) => w[field]);
  },

  // meaningPool: 意味を問う出題(4択)の不正解選択肢の抽出元。basic/pre2の単語一覧。
  build(word, meaningPool) {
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

    if (type === "enToJa") {
      const choices = this.shuffle([word.meaningJa, ...this.pickDistractors(meaningPool, word, "meaningJa", 3)]);
      return { type, word, promptMain: word.english, promptSub: word.pos, choices, correct: word.meaningJa };
    }
    if (type === "jaToEn") {
      const choices = this.shuffle([word.english, ...this.pickDistractors(meaningPool, word, "english", 3)]);
      return { type, word, promptMain: word.meaningJa, promptSub: "", choices, correct: word.english };
    }
    if (type === "fillBlank") {
      const re = new RegExp("\\b" + this.escapeRe(word.english) + "\\b", "i");
      const blanked = word.exampleEn.replace(re, "_____");
      const choices = this.shuffle([word.english, ...this.pickDistractors(meaningPool, word, "english", 3)]);
      return { type, word, promptMain: blanked, promptSub: word.exampleJa, choices, correct: word.english };
    }
    // spelling
    return { type, word, promptMain: word.meaningJa, promptSub: word.exampleJa, correct: word.english };
  },
};
