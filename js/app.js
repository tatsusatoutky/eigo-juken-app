// 画面制御・アプリ全体のロジック
(function () {
  const el = (id) => document.getElementById(id);

  const screens = {
    home: el("screen-home"),
    session: el("screen-session"),
    summary: el("screen-summary"),
  };

  function showScreen(name) {
    Object.values(screens).forEach((s) => s.classList.remove("is-active"));
    screens[name].classList.add("is-active");
  }

  const state = {
    entryById: {}, // id -> { entryType, data }
    allEntryRefs: [], // [{ id, entryType }, ...] 全コンテンツ（word+phrase+dialogue+grammar）
    wordMeaningPool: [], // basic/pre2の単語（4択の不正解選択肢の抽出元）
    phrasePool: [], // 熟語全件（4択の不正解選択肢の抽出元）
    cards: {},
    settings: {},
    queue: [],
    queueTotal: 0,
    current: null, // 現在の出題(Quiz.build の戻り値)
    lastWasWrong: false,
    sessionStudiedCount: 0,
    sessionCorrectCount: 0,
  };

  async function fetchJson(url) {
    const res = await fetch(url);
    return res.json();
  }

  async function loadAllContent() {
    const [words, phrases, dialogues, grammarQs] = await Promise.all([
      fetchJson(CONFIG.DATA_WORDS_URL),
      fetchJson(CONFIG.DATA_PHRASES_URL),
      fetchJson(CONFIG.DATA_DIALOGUES_URL),
      fetchJson(CONFIG.DATA_GRAMMAR_URL),
    ]);

    state.wordMeaningPool = words.filter((w) => w.level === "basic" || w.level === "pre2");
    state.phrasePool = phrases;

    const groups = [
      ["word", words],
      ["phrase", phrases],
      ["dialogue", dialogues],
      ["grammar", grammarQs],
    ];
    state.entryById = {};
    state.allEntryRefs = [];
    groups.forEach(([entryType, list]) => {
      list.forEach((data) => {
        state.entryById[data.id] = { entryType, data };
        state.allEntryRefs.push({ id: data.id, entryType });
      });
    });
  }

  function computeCounts() {
    const dueCount = Object.values(state.cards).filter((c) => SRS.isDue(c)).length;
    const newCount = state.allEntryRefs.filter((ref) => !state.cards[ref.id]).length;
    const masteredCount = Object.values(state.cards).filter((c) => c.state === "mastered").length;
    return { dueCount, newCount, masteredCount };
  }

  function renderHome() {
    const { dueCount, newCount, masteredCount } = computeCounts();
    el("dueCount").textContent = dueCount;
    el("newCount").textContent = newCount;
    el("totalWordsText").textContent = state.allEntryRefs.length + "件";
    el("masteredText").textContent = masteredCount + "件";

    const streak = state.settings.streak || 0;
    el("streakText").textContent = streak > 0 ? "連続学習 " + streak + "日" : "";

    const hasWork = dueCount > 0 || newCount > 0;
    el("startBtn").hidden = !hasWork;
    el("emptyMsg").hidden = hasWork;
    el("loadingMsg").hidden = true;
    el("statsMini").hidden = false;
  }

  function buildQueue() {
    const dueRefs = Object.values(state.cards)
      .filter((c) => SRS.isDue(c))
      .map((c) => ({ id: c.entryId, entryType: c.entryType }));
    const newRefs = state.allEntryRefs.filter((ref) => !state.cards[ref.id]);
    return Quiz.shuffle(dueRefs.concat(newRefs));
  }

  function startSession() {
    state.queue = buildQueue();
    state.queueTotal = state.queue.length;
    state.sessionStudiedCount = 0;
    state.sessionCorrectCount = 0;
    if (state.queue.length === 0) return;
    showScreen("session");
    nextQuestion();
  }

  function updateProgress() {
    const done = state.queueTotal - state.queue.length;
    const pct = state.queueTotal === 0 ? 0 : Math.round((done / state.queueTotal) * 100);
    el("progressFill").style.width = pct + "%";
    el("queueCount").textContent = done + " / " + state.queueTotal;
  }

  function nextQuestion() {
    if (state.queue.length === 0) {
      endSession();
      return;
    }
    const ref = state.queue.shift();
    updateProgress();
    const record = state.entryById[ref.id];
    if (!record) {
      // データ不整合時はスキップ
      nextQuestion();
      return;
    }
    state.current = Quiz.build(record.entryType, record.data, {
      wordMeaningPool: state.wordMeaningPool,
      phrasePool: state.phrasePool,
    });
    state.lastWasWrong = false;
    renderQuestion(state.current);
  }

  const TYPE_LABELS = {
    enToJa: "単語：英語 → 日本語",
    jaToEn: "単語：日本語 → 英語",
    fillBlank: "単語：例文の空所補充",
    spelling: "単語：スペル入力",
    phraseMeaning4: "熟語：意味",
    phraseFillBlank: "熟語：例文の空所補充",
    dialogue4: "会話表現",
    grammarChoice4: "文法：4択",
    grammarConjugate: "文法：語形変化",
  };

  function renderQuestion(q) {
    const isTyped = !q.choices;

    el("quizFeedback").hidden = true;
    el("rateButtons").hidden = true;
    el("continueBtn").hidden = true;
    el("quizInputArea").hidden = !isTyped;
    el("quizChoices").hidden = isTyped;
    el("quizChoices").innerHTML = "";
    el("spellingInput").value = "";
    el("spellingInput").placeholder = q.type === "grammarConjugate" ? "英語で答えを入力" : "英語でつづりを入力";

    el("quizTypeLabel").textContent = TYPE_LABELS[q.type] || "";
    el("quizPrompt").textContent = q.promptMain;
    el("quizPromptSub").textContent = q.promptSub || "";

    if (isTyped) {
      el("spellingInput").focus();
    } else {
      q.choices.forEach((choice) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "choice-btn";
        btn.textContent = choice;
        btn.addEventListener("click", () => handleAnswer(choice === q.correct, btn));
        el("quizChoices").appendChild(btn);
      });
    }
  }

  function handleAnswer(isCorrect, chosenBtn) {
    const q = state.current;
    if (q.choices) {
      const buttons = Array.from(el("quizChoices").children);
      buttons.forEach((b) => {
        b.classList.add("is-disabled");
        if (b.textContent === q.correct) b.classList.add("is-correct");
      });
      if (chosenBtn && !isCorrect) chosenBtn.classList.add("is-wrong");
    }
    showFeedback(isCorrect);
  }

  function handleSpellingSubmit() {
    const q = state.current;
    const input = el("spellingInput").value.trim();
    if (!input) return;
    const isCorrect = input.toLowerCase() === q.correct.toLowerCase();
    handleAnswer(isCorrect, null);
  }

  function showFeedback(isCorrect) {
    const q = state.current;
    state.sessionStudiedCount += 1;
    if (isCorrect) state.sessionCorrectCount += 1;

    const info = Quiz.describe(q.entryType, q.entry);
    const resultEl = el("feedbackResult");
    resultEl.textContent = isCorrect ? "正解！" : "不正解";
    resultEl.className = "feedback-result " + (isCorrect ? "correct" : "wrong");
    el("feedbackWord").textContent = info.term + (info.meaning ? "（" + info.meaning + "）" : "");
    el("feedbackExampleEn").textContent = info.exampleEn || "";
    el("feedbackExampleJa").textContent = info.exampleJa || "";
    el("quizFeedback").hidden = false;

    if (isCorrect) {
      el("rateButtons").hidden = false;
      el("continueBtn").hidden = true;
    } else {
      state.lastWasWrong = true;
      el("rateButtons").hidden = true;
      el("continueBtn").hidden = false;
    }
  }

  function applyGrade(grade) {
    const q = state.current;
    const entry = q.entry;
    const card = state.cards[entry.id] || SRS.newCard(entry.id, q.entryType);
    SRS.grade(card, grade);
    state.cards[entry.id] = card;
    Storage.saveCards(state.cards);

    state.settings = SRS.recordStudyActivity(state.settings);
    Storage.saveSettings(state.settings);

    nextQuestion();
  }

  function endSession() {
    const total = state.sessionStudiedCount;
    const correct = state.sessionCorrectCount;
    el("summaryStat").textContent =
      total > 0 ? "今回 " + total + "問中 " + correct + "問正解" : "";
    showScreen("summary");
  }

  function wireEvents() {
    el("startBtn").addEventListener("click", startSession);
    el("exitBtn").addEventListener("click", endSession);
    el("backHomeBtn").addEventListener("click", () => {
      renderHome();
      showScreen("home");
    });
    el("submitSpellingBtn").addEventListener("click", handleSpellingSubmit);
    el("spellingInput").addEventListener("keydown", (e) => {
      if (e.key === "Enter") handleSpellingSubmit();
    });
    el("continueBtn").addEventListener("click", () => applyGrade("again"));
    el("rateButtons").addEventListener("click", (e) => {
      const btn = e.target.closest(".rate-btn");
      if (!btn) return;
      applyGrade(btn.dataset.grade);
    });
  }

  async function init() {
    wireEvents();
    state.cards = Storage.getCards();
    state.settings = Storage.getSettings();
    try {
      await loadAllContent();
    } catch (err) {
      el("loadingMsg").textContent = "データの読み込みに失敗しました。ページを再読み込みしてください。";
      return;
    }
    renderHome();
  }

  init();
})();
