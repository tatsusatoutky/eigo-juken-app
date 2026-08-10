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
    allWords: [], // basic + pre2 + intro
    meaningPool: [], // basic + pre2（4択の不正解選択肢の抽出元）
    wordById: {},
    cards: {},
    settings: {},
    queue: [],
    queueTotal: 0,
    current: null, // 現在の出題(Quiz.build の戻り値)
    lastWasWrong: false,
    sessionStudiedCount: 0,
    sessionCorrectCount: 0,
  };

  async function loadWords() {
    const res = await fetch(CONFIG.DATA_WORDS_URL);
    const words = await res.json();
    state.allWords = words;
    state.meaningPool = words.filter((w) => w.level === "basic" || w.level === "pre2");
    state.wordById = {};
    words.forEach((w) => {
      state.wordById[w.id] = w;
    });
  }

  function computeCounts() {
    const dueCount = Object.values(state.cards).filter((c) => SRS.isDue(c)).length;
    const newCount = state.allWords.filter((w) => !state.cards[w.id]).length;
    const masteredCount = Object.values(state.cards).filter((c) => c.state === "mastered").length;
    return { dueCount, newCount, masteredCount };
  }

  function renderHome() {
    const { dueCount, newCount, masteredCount } = computeCounts();
    el("dueCount").textContent = dueCount;
    el("newCount").textContent = newCount;
    el("totalWordsText").textContent = state.allWords.length + "語";
    el("masteredText").textContent = masteredCount + "語";

    const streak = state.settings.streak || 0;
    el("streakText").textContent = streak > 0 ? "連続学習 " + streak + "日" : "";

    const hasWork = dueCount > 0 || newCount > 0;
    el("startBtn").hidden = !hasWork;
    el("emptyMsg").hidden = hasWork;
    el("loadingMsg").hidden = true;
    el("statsMini").hidden = false;
  }

  function buildQueue() {
    const dueWords = Object.values(state.cards)
      .filter((c) => SRS.isDue(c))
      .map((c) => state.wordById[c.entryId])
      .filter(Boolean);
    const newWords = state.allWords.filter((w) => !state.cards[w.id]);
    return Quiz.shuffle(dueWords.concat(newWords));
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
    const word = state.queue.shift();
    updateProgress();
    state.current = Quiz.build(word, state.meaningPool);
    state.lastWasWrong = false;
    renderQuestion(state.current);
  }

  function renderQuestion(q) {
    el("quizFeedback").hidden = true;
    el("rateButtons").hidden = true;
    el("continueBtn").hidden = true;
    el("quizInputArea").hidden = q.type !== "spelling";
    el("quizChoices").hidden = q.type === "spelling";
    el("quizChoices").innerHTML = "";
    el("spellingInput").value = "";

    const typeLabels = {
      enToJa: "英語 → 日本語",
      jaToEn: "日本語 → 英語",
      fillBlank: "例文の空所補充",
      spelling: "スペル入力",
    };
    el("quizTypeLabel").textContent = typeLabels[q.type] || "";
    el("quizPrompt").textContent = q.promptMain;
    el("quizPromptSub").textContent = q.promptSub || "";

    if (q.type === "spelling") {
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
    if (q.type !== "spelling") {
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

    const resultEl = el("feedbackResult");
    resultEl.textContent = isCorrect ? "正解！" : "不正解";
    resultEl.className = "feedback-result " + (isCorrect ? "correct" : "wrong");
    el("feedbackWord").textContent = q.word.english + "（" + q.word.meaningJa + "）";
    el("feedbackExampleEn").textContent = q.word.exampleEn;
    el("feedbackExampleJa").textContent = q.word.exampleJa;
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
    const word = q.word;
    const card = state.cards[word.id] || SRS.newCard(word.id, "word");
    SRS.grade(card, grade);
    state.cards[word.id] = card;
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
      await loadWords();
    } catch (err) {
      el("loadingMsg").textContent = "単語データの読み込みに失敗しました。ページを再読み込みしてください。";
      return;
    }
    renderHome();
  }

  init();
})();
