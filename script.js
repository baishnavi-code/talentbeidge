/* =========================================================
   TalentBridge — script.js
   A small, dependency-free file that powers:
   1. The mobile menu
   2. The sticky header and scroll progress line
   3. Smooth in-page navigation (with keyboard focus)
   4. Active navigation link while scrolling
   5. Scroll-reveal animations
   6. Demo statistic counters
   7. The copyright year
   ========================================================= */

(function () {
  "use strict";

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const supportsObserver = "IntersectionObserver" in window;

  /* ---------- 1. Mobile menu ---------- */
  const menu = document.getElementById("mobile-menu");
  const menuToggle = document.querySelector(".menu-toggle");
  const menuLinks = menu ? menu.querySelectorAll("a") : [];

  function openMenu() {
    if (!menu || !menuToggle) return;
    menu.classList.add("is-open");
    menu.setAttribute("aria-hidden", "false");
    menu.removeAttribute("inert");
    menuToggle.setAttribute("aria-expanded", "true");
    menuToggle.setAttribute("aria-label", "Close menu");
    document.body.classList.add("menu-open");

    // Move focus into the menu so keyboard users are not left behind.
    const firstLink = menu.querySelector(".mobile-link");
    if (firstLink) {
      window.setTimeout(function () {
        firstLink.focus();
      }, 120);
    }
  }

  function closeMenu(returnFocus) {
    if (!menu || !menuToggle) return;
    const wasOpen = menu.classList.contains("is-open");

    menu.classList.remove("is-open");
    menu.setAttribute("aria-hidden", "true");
    menu.setAttribute("inert", "");
    menuToggle.setAttribute("aria-expanded", "false");
    menuToggle.setAttribute("aria-label", "Open menu");
    document.body.classList.remove("menu-open");

    if (wasOpen && returnFocus) {
      menuToggle.focus();
    }
  }

  if (menuToggle) {
    menuToggle.addEventListener("click", function () {
      if (menu.classList.contains("is-open")) {
        closeMenu(true);
      } else {
        openMenu();
      }
    });
  }

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && menu && menu.classList.contains("is-open")) {
      closeMenu(true);
    }
  });

  // Close the menu if the viewport grows back to desktop size.
  window.addEventListener("resize", function () {
    if (window.innerWidth > 1100) {
      closeMenu(false);
    }
  });

  // Clicking a menu link should close the menu; navigation is handled below.
  menuLinks.forEach(function (link) {
    link.addEventListener("click", function () {
      closeMenu(false);
    });
  });

  /* ---------- 2. Sticky header + scroll progress ---------- */
  const header = document.getElementById("site-header");
  const progressBar = document.querySelector(".scroll-progress span");
  let scrollQueued = false;

  function updateOnScroll() {
    const scrollTop = window.scrollY || document.documentElement.scrollTop;
    const pageHeight = document.documentElement.scrollHeight - window.innerHeight;

    if (header) {
      header.classList.toggle("is-scrolled", scrollTop > 8);
    }

    if (progressBar) {
      const progress = pageHeight > 0 ? (scrollTop / pageHeight) * 100 : 0;
      progressBar.style.width = Math.min(progress, 100) + "%";
    }

    scrollQueued = false;
  }

  function requestScrollUpdate() {
    if (!scrollQueued) {
      window.requestAnimationFrame(updateOnScroll);
      scrollQueued = true;
    }
  }

  window.addEventListener("scroll", requestScrollUpdate, { passive: true });
  updateOnScroll();

  /* ---------- 3. Smooth in-page navigation ---------- */
  function pulseDemoNote() {
    const note = document.getElementById("demo-note");
    if (!note) return;

    note.classList.remove("is-pulsing");
    // Reading offsetWidth restarts the CSS animation if it is clicked twice.
    void note.offsetWidth;
    note.classList.add("is-pulsing");

    window.setTimeout(function () {
      note.classList.remove("is-pulsing");
    }, 1600);
  }

  const pageLinks = document.querySelectorAll('a[href^="#"]');

  pageLinks.forEach(function (link) {
    link.addEventListener("click", function (event) {
      const hash = link.getAttribute("href");
      if (!hash || hash === "#") return;

      const target = document.querySelector(hash);
      if (!target) return;

      event.preventDefault();
      closeMenu(false);

      target.scrollIntoView({
        behavior: reduceMotion ? "auto" : "smooth",
        block: "start"
      });

      // Make the destination focusable so keyboard users land in the right place.
      target.setAttribute("tabindex", "-1");
      window.setTimeout(function () {
        target.focus({ preventScroll: true });
      }, reduceMotion ? 0 : 650);

      // Keep the URL in sync when the browser allows it (file:// can block this).
      try {
        window.history.replaceState(null, "", hash);
      } catch (error) {
        // Not important for the demo; the scroll already happened.
      }

      if (hash === "#demo-note") {
        pulseDemoNote();
      }
    });
  });

  /* ---------- 4. Active navigation link ---------- */
  const navLinks = Array.prototype.slice.call(document.querySelectorAll(".nav-link"));
  const sectionIds = ["home", "features", "how-it-works", "for-seekers", "for-companies"];

  function setActiveLink(id) {
    navLinks.forEach(function (link) {
      const isActive = link.getAttribute("href") === "#" + id;
      link.classList.toggle("is-active", isActive);
      if (isActive) {
        link.setAttribute("aria-current", "page");
      } else {
        link.removeAttribute("aria-current");
      }
    });
  }

  if (supportsObserver) {
    const spy = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            setActiveLink(entry.target.id);
          }
        });
      },
      { rootMargin: "-42% 0px -52% 0px", threshold: 0 }
    );

    sectionIds.forEach(function (id) {
      const section = document.getElementById(id);
      if (section) spy.observe(section);
    });
  }

  /* ---------- 5. Scroll reveal ---------- */
  const revealItems = document.querySelectorAll("[data-reveal]");

  if (reduceMotion || !supportsObserver) {
    // No animation: show everything immediately.
    revealItems.forEach(function (item) {
      item.classList.add("is-visible");
    });
  } else {
    document.documentElement.classList.add("js-reveal");

    const revealer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            revealer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -8% 0px" }
    );

    revealItems.forEach(function (item) {
      revealer.observe(item);
    });
  }

  /* ---------- 6. Demo statistic counters ---------- */
  const counters = document.querySelectorAll("[data-count]");

  function setCounterFinal(counter) {
    const target = Number(counter.dataset.count);
    const suffix = counter.dataset.suffix || "";
    counter.textContent = target.toLocaleString("en-US") + suffix;
  }

  function animateCounter(counter) {
    const target = Number(counter.dataset.count);
    const suffix = counter.dataset.suffix || "";
    const duration = 1300;
    const start = performance.now();

    function tick(now) {
      const elapsed = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - elapsed, 3);
      const value = Math.round(target * eased);
      counter.textContent = value.toLocaleString("en-US") + suffix;

      if (elapsed < 1) {
        window.requestAnimationFrame(tick);
      } else {
        counter.textContent = target.toLocaleString("en-US") + suffix;
      }
    }

    window.requestAnimationFrame(tick);
  }

  if (counters.length) {
    if (reduceMotion || !supportsObserver) {
      counters.forEach(setCounterFinal);
    } else {
      const counterObserver = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              animateCounter(entry.target);
              counterObserver.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.5 }
      );

      counters.forEach(function (counter) {
        counterObserver.observe(counter);
      });
    }
  }

  /* ---------- 7. Copyright year ---------- */
  const year = document.getElementById("copyright-year");
  if (year) {
    year.textContent = new Date().getFullYear();
  }
})();
