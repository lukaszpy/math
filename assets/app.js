/* ==========================================================================
   PySI — Matematyka w AI od zera | Wspólny skrypt portalu (vanilla JS)
   Działa bez serwera (również z file://). Obsługuje:
   - przełącznik motywu jasny/ciemny (localStorage),
   - rozwijane podpowiedzi i odpowiedzi w kartach "Sprawdź, czy kumasz",
   - pytania wielokrotnego wyboru z natychmiastowym wyjaśnieniem,
   - zapamiętywanie ukończonych sesji (localStorage) i pasek postępu w index.html,
   - podświetlanie aktywnego punktu w spisie treści (TOC).
   ========================================================================== */

(function () {
  "use strict";

  var THEME_KEY = "pysi_portal_theme";
  var DONE_KEY = "pysi_portal_done_sessions";

  function safeGet(key, fallback) {
    try {
      var val = window.localStorage.getItem(key);
      return val !== null ? val : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function safeSet(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch (_) {
      /* ignore private mode / file:// storage restrictions */
    }
  }

  function getDoneSet() {
    try {
      var raw = safeGet(DONE_KEY, "[]");
      var arr = JSON.parse(raw);
      return new Set(Array.isArray(arr) ? arr : []);
    } catch (_) {
      return new Set();
    }
  }

  function saveDoneSet(set) {
    safeSet(DONE_KEY, JSON.stringify(Array.from(set)));
  }

  /* ---------- 1. Motyw jasny / ciemny ---------- */
  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    var btn = document.querySelector("[data-theme-toggle]");
    if (btn) {
      btn.textContent = theme === "dark" ? "☀️ Jasny motyw" : "🌙 Ciemny motyw";
    }
  }

  function initTheme() {
    var saved = safeGet(THEME_KEY, "light");
    applyTheme(saved);
    var btn = document.querySelector("[data-theme-toggle]");
    if (btn) {
      btn.addEventListener("click", function () {
        var current = document.documentElement.getAttribute("data-theme") || "light";
        var next = current === "dark" ? "light" : "dark";
        safeSet(THEME_KEY, next);
        applyTheme(next);
      });
    }
  }

  /* ---------- 2. Rozwijane podpowiedzi i odpowiedzi ---------- */
  function initReveals() {
    document.querySelectorAll("[data-reveal-target]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var targetId = btn.getAttribute("data-reveal-target");
        var panel = document.getElementById(targetId);
        if (!panel) return;
        var isOpen = panel.classList.toggle("open");
        var showLabel = btn.getAttribute("data-label-show") || btn.textContent;
        var hideLabel = btn.getAttribute("data-label-hide") || "Ukryj";
        if (!btn.getAttribute("data-label-show")) {
          btn.setAttribute("data-label-show", showLabel);
        }
        btn.textContent = isOpen ? hideLabel : btn.getAttribute("data-label-show");
      });
    });
  }

  /* ---------- 3. Pytania wielokrotnego wyboru ---------- */
  function initQuizzes() {
    document.querySelectorAll("[data-quiz]").forEach(function (card) {
      var options = card.querySelectorAll(".quiz-option");
      var feedback = card.querySelector(".quiz-feedback");
      options.forEach(function (opt) {
        opt.addEventListener("click", function () {
          options.forEach(function (o) {
            o.classList.remove("selected-ok", "selected-err");
          });
          var isCorrect = opt.getAttribute("data-correct") === "true";
          var msg = opt.getAttribute("data-explain") || "";
          opt.classList.add(isCorrect ? "selected-ok" : "selected-err");
          if (feedback) {
            feedback.classList.remove("ok", "err");
            feedback.classList.add("show", isCorrect ? "ok" : "err");
            feedback.innerHTML =
              (isCorrect ? "<strong>✅ Brawo!</strong> " : "<strong>💡 Prawie — sprawdź dlaczego:</strong> ") +
              msg;
          }
        });
      });
    });
  }

  /* ---------- 4. Odhaczanie sesji i postęp na stronie głównej ---------- */
  function initSessionCompletion() {
    var sessionId = document.body.getAttribute("data-session-id");
    var doneSet = getDoneSet();

    // Na podstronie sesji: przycisk ukończenia
    var toggleBtn = document.querySelector("[data-complete-toggle]");
    var banner = document.querySelector("[data-complete-banner]");
    if (sessionId && toggleBtn) {
      function renderButton() {
        var isDone = doneSet.has(sessionId);
        toggleBtn.textContent = isDone ? "✅ Sesja przerobiona (cofnij)" : "☑️ Oznacz sesję jako zrozumianą";
        toggleBtn.classList.toggle("btn-success", isDone);
        toggleBtn.classList.toggle("btn-primary", !isDone);
        if (banner) banner.classList.toggle("is-done", isDone);
      }
      renderButton();
      toggleBtn.addEventListener("click", function () {
        if (doneSet.has(sessionId)) {
          doneSet.delete(sessionId);
        } else {
          doneSet.add(sessionId);
        }
        saveDoneSet(doneSet);
        renderButton();
      });
    }

    // Na stronie głównej (index.html): aktualizacja kart i paska postępu
    var cards = document.querySelectorAll("[data-card-session]");
    if (cards.length > 0) {
      var total = cards.length;
      var completed = 0;
      cards.forEach(function (card) {
        var sid = card.getAttribute("data-card-session");
        var pill = card.querySelector("[data-status-pill]");
        if (doneSet.has(sid)) {
          completed += 1;
          card.classList.add("is-done");
          if (pill) {
            pill.textContent = "✅ Przerobiona";
            pill.classList.remove("ready");
            pill.classList.add("done");
          }
        }
      });
      var fill = document.querySelector("[data-progress-fill]");
      var label = document.querySelector("[data-progress-text]");
      if (fill && label) {
        var pct = Math.round((completed / total) * 100);
        fill.style.width = pct + "%";
        label.textContent = completed + " / " + total + " sesji (" + pct + "%)";
      }
    }
  }

  /* ---------- 5. Podświetlanie aktywnej sekcji w TOC ---------- */
  function initTocHighlight() {
    var tocLinks = Array.from(document.querySelectorAll(".toc-list a[href^='#']"));
    if (tocLinks.length === 0 || !("IntersectionObserver" in window)) return;

    var sections = tocLinks
      .map(function (a) {
        var id = a.getAttribute("href").slice(1);
        var el = document.getElementById(id);
        return el ? { link: a, el: el } : null;
      })
      .filter(Boolean);

    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            tocLinks.forEach(function (l) {
              l.classList.remove("active");
            });
            var match = sections.find(function (s) {
              return s.el === entry.target;
            });
            if (match) match.link.classList.add("active");
          }
        });
      },
      { rootMargin: "-15% 0px -70% 0px" }
    );

    sections.forEach(function (s) {
      observer.observe(s.el);
    });
  }

  /* ---------- Start ---------- */
  document.addEventListener("DOMContentLoaded", function () {
    initTheme();
    initReveals();
    initQuizzes();
    initSessionCompletion();
    initTocHighlight();
  });
})();
