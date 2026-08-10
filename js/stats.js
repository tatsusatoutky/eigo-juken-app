// 統計画面向けの集計処理（SPEC.md 7章を参照）
const Stats = {
  TYPE_LABELS: { word: "単語", phrase: "熟語", dialogue: "会話表現", grammar: "文法" },

  // entryType別の 習得済み/総数
  byType(allEntryRefs, cards) {
    const result = { word: { total: 0, mastered: 0 }, phrase: { total: 0, mastered: 0 }, dialogue: { total: 0, mastered: 0 }, grammar: { total: 0, mastered: 0 } };
    allEntryRefs.forEach((ref) => {
      const bucket = result[ref.entryType];
      if (!bucket) return;
      bucket.total += 1;
      const c = cards[ref.id];
      if (c && c.state === "mastered") bucket.mastered += 1;
    });
    return result;
  },

  // basic/pre2レベル別の 習得済み/総数（introは対象外）
  byLevel(entryById, cards) {
    const result = { basic: { total: 0, mastered: 0 }, pre2: { total: 0, mastered: 0 } };
    Object.keys(entryById).forEach((id) => {
      const level = entryById[id].data.level;
      if (level !== "basic" && level !== "pre2") return;
      result[level].total += 1;
      const c = cards[id];
      if (c && c.state === "mastered") result[level].mastered += 1;
    });
    return result;
  },

  // 文法の単元別 正答数/出題数（一度も学習していない単元は含まない）
  grammarUnitAccuracy(grammarList, cards) {
    const byUnit = {};
    grammarList.forEach((g) => {
      const c = cards[g.id];
      if (!c || c.totalCount === 0) return;
      if (!byUnit[g.unit]) byUnit[g.unit] = { correct: 0, total: 0 };
      byUnit[g.unit].correct += c.correctCount;
      byUnit[g.unit].total += c.totalCount;
    });
    return byUnit;
  },
};
