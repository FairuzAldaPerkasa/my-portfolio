import Lenis from "lenis";
import gsap from "gsap";
import { TRANSLATIONS, type LangCode } from "../data/i18n";
import { initChibiAnimators, setChibiPose, setChibiScrollVelocity, triggerChibiPoke, type ChibiPose } from "./chibi-live2d";

const SUPPORTED_LANGS: LangCode[] = ["id", "en", "ja", "zh", "es", "de"];
const CONTACT_EMAIL = "fairuzaldaperkasa@gmail.com";
const WHATSAPP_NUMBER = "6285237693244";

let currentLang: LangCode = "id";
let activeLenis: Lenis | null = null;
let currentSectionId: string = "home";
const SECTION_ORDER = ["home", "about", "how-i-think", "projects", "stack", "credentials", "contact"] as const;

function t(key: string): string {
  return TRANSLATIONS[currentLang]?.[key] ?? TRANSLATIONS.id[key] ?? key;
}

function resolveInitialLang(): LangCode {
  try {
    const saved = localStorage.getItem("portfolio_lang") as LangCode | null;
    if (saved && SUPPORTED_LANGS.includes(saved)) return saved;
  } catch {
    // Ignore storage errors
  }
  const browser = (navigator.language || "id").slice(0, 2).toLowerCase() as LangCode;
  return SUPPORTED_LANGS.includes(browser) ? browser : "id";
}

function applyLanguage(lang: LangCode): void {
  currentLang = lang;
  document.documentElement.lang = lang;
  document.title = t("meta.title");

  const metaDesc = document.querySelector('meta[name="description"]');
  if (metaDesc) metaDesc.setAttribute("content", t("meta.description"));

  document.querySelectorAll<HTMLElement>("[data-i18n]").forEach((el) => {
    const key = el.dataset.i18n;
    if (key) el.textContent = t(key);
  });

  document.querySelectorAll<HTMLElement>("[data-i18n-placeholder]").forEach((el) => {
    const key = el.dataset.i18nPlaceholder;
    if (key && ("placeholder" in el)) {
      (el as HTMLInputElement | HTMLTextAreaElement).placeholder = t(key);
    }
  });

  document.querySelectorAll<HTMLElement>("[data-i18n-aria]").forEach((el) => {
    const key = el.dataset.i18nAria;
    if (key) el.setAttribute("aria-label", t(key));
  });

  document.querySelectorAll<HTMLSelectElement>("[data-lang-select]").forEach((select) => {
    if (select.value !== lang) select.value = lang;
  });

  const guideMsg = document.querySelector<HTMLElement>("[data-guide-message]");
  if (guideMsg) {
    guideMsg.textContent = t(`guide.${currentSectionId}`);
  }

  try {
    localStorage.setItem("portfolio_lang", lang);
  } catch {
    // Ignore storage errors
  }
}

function initLanguageSwitcher(): void {
  applyLanguage(resolveInitialLang());

  document.querySelectorAll<HTMLSelectElement>("[data-lang-select]").forEach((select) => {
    select.addEventListener("change", () => {
      const next = select.value as LangCode;
      if (SUPPORTED_LANGS.includes(next)) {
        applyLanguage(next);
      }
    });
  });
}

function initThemeToggle(): void {
  const buttons = document.querySelectorAll<HTMLButtonElement>("[data-theme-toggle]");

  function syncIcons(): void {
    const isLight = document.documentElement.classList.contains("light");
    buttons.forEach((btn) => {
      btn.setAttribute("aria-pressed", String(isLight));
      const sun = btn.querySelector<SVGElement>("[data-icon-sun]");
      const moon = btn.querySelector<SVGElement>("[data-icon-moon]");
      if (sun) sun.style.display = isLight ? "none" : "block";
      if (moon) moon.style.display = isLight ? "block" : "none";
    });
  }

  syncIcons();

  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      document.documentElement.classList.add("theme-switching");
      const isLight = document.documentElement.classList.toggle("light");
      try {
        localStorage.setItem("portfolio_theme", isLight ? "light" : "dark");
      } catch {
        // Ignore storage errors
      }
      syncIcons();
      // Force style flush then re-enable transitions on next frame
      void document.documentElement.offsetHeight;
      requestAnimationFrame(() => {
        document.documentElement.classList.remove("theme-switching");
      });
    });
  });
}

function initLenisAndScrollEffects(): void {
  const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const heroDisplay = document.querySelector<HTMLElement>("[data-parallax-display]");
  const heroZoom = document.querySelector<HTMLElement>("[data-gta-zoom]");
  const depthEls = Array.from(document.querySelectorAll<HTMLElement>("[data-scroll-depth]"));
  const timelineWrap = document.querySelector<HTMLElement>("[data-timeline-track]");
  const timelineFill = document.querySelector<HTMLElement>("[data-timeline-progress]");
  const backToTop = document.querySelector<HTMLButtonElement>("[data-back-to-top]");
  const header = document.querySelector<HTMLElement>("[data-site-header]");

  let lenis: Lenis | null = null;

  function updateScrollDrivenUI(scrollY: number): void {
    if (header) {
      header.classList.toggle("is-scrolled", scrollY > 24);
    }

    if (backToTop) {
      const show = scrollY > 560;
      backToTop.classList.toggle("opacity-100", show);
      backToTop.classList.toggle("pointer-events-auto", show);
      backToTop.classList.toggle("translate-y-0", show);
      backToTop.classList.toggle("opacity-0", !show);
      backToTop.classList.toggle("pointer-events-none", !show);
      backToTop.classList.toggle("translate-y-2", !show);
    }

    if (!prefersReduced) {
      const clamped = Math.min(Math.max(scrollY, 0), 720);
      if (heroDisplay) {
        heroDisplay.style.transform = `translate3d(0, ${clamped * 0.14}px, 0)`;
      }
      if (heroZoom) {
        const scale = 1 - Math.min(clamped / 720, 1) * 0.05;
        heroZoom.style.transform = `translate3d(0, ${clamped * 0.08}px, 0) scale(${scale.toFixed(4)})`;
      }
      if (window.innerWidth >= 1024 && depthEls.length) {
        const vh = window.innerHeight;
        for (const el of depthEls) {
          const factor = parseFloat(el.dataset.scrollDepth || "0");
          if (!factor) continue;
          const r = el.getBoundingClientRect();
          if (r.bottom < -120 || r.top > vh + 120) continue;
          const centerOffset = r.top + r.height / 2 - vh / 2;
          el.style.transform = `translate3d(0, ${(centerOffset * factor).toFixed(1)}px, 0)`;
        }
      }
    }

    if (timelineWrap && timelineFill) {
      const rect = timelineWrap.getBoundingClientRect();
      const vh = window.innerHeight;
      const total = Math.max(rect.height, 1);
      const progress = Math.min(Math.max((vh * 0.68 - rect.top) / total, 0), 1);
      timelineFill.style.transform = `scaleY(${progress})`;
    }
  }

  if (!prefersReduced) {
    lenis = new Lenis({
      duration: 1.1,
      easing: (x: number) => Math.min(1, 1.001 - Math.pow(2, -10 * x)),
      smoothWheel: true,
      touchMultiplier: 1.4,
    });
    activeLenis = lenis;

    lenis.on("scroll", ({ scroll, velocity }: { scroll: number; velocity: number }) => {
      updateScrollDrivenUI(scroll);
      setChibiScrollVelocity(velocity);
      const guideEl = document.getElementById("chibi-guide");
      if (guideEl && !prefersReduced) {
        const glide = Math.max(-10, Math.min(10, velocity * 0.4));
        guideEl.style.transform = `translate3d(0, ${glide.toFixed(1)}px, 0)`;
      }
    });

    let rafId = 0;
    const raf = (time: number) => {
      lenis?.raf(time);
      rafId = requestAnimationFrame(raf);
    };
    rafId = requestAnimationFrame(raf);

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        cancelAnimationFrame(rafId);
      } else {
        rafId = requestAnimationFrame(raf);
      }
    });
  } else {
    window.addEventListener(
      "scroll",
      () => updateScrollDrivenUI(window.scrollY),
      { passive: true }
    );
  }

  updateScrollDrivenUI(window.scrollY);

  // Smooth anchor navigation integrated with Lenis
  document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener("click", (e) => {
      const href = anchor.getAttribute("href");
      if (!href || href === "#") return;
      const target = document.querySelector<HTMLElement>(href);
      if (!target) return;
      e.preventDefault();
      if (lenis) {
        lenis.scrollTo(target, { offset: -76 });
      } else {
        target.scrollIntoView({ behavior: "auto" });
      }
    });
  });

  if (backToTop) {
    backToTop.addEventListener("click", () => {
      if (lenis) {
        lenis.scrollTo(0);
      } else {
        window.scrollTo({ top: 0, behavior: "auto" });
      }
    });
  }

  // Expose pause/resume for dialogs so background scroll locks cleanly
  document.addEventListener("studio:dialog-open", () => lenis?.stop());
  document.addEventListener("studio:dialog-close", () => lenis?.start());
}

function initScrollReveal(): void {
  const animateEls = Array.from(document.querySelectorAll<HTMLElement>("[data-animate]"));
  const revealLines = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal-line]"));
  if (!animateEls.length && !revealLines.length) return;

  const revealAll = () => {
    animateEls.forEach((el) => el.classList.add("is-in"));
    revealLines.forEach((el) => el.classList.add("is-in"));
  };

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    revealAll();
    return;
  }

  // Reveal hero lines right after preloader (and fallback timeout) so they never get stuck clipped
  const heroLines = Array.from(document.querySelectorAll<HTMLElement>("#home [data-reveal-line]"));
  const revealHeroLines = () => {
    heroLines.forEach((el) => el.classList.add("is-in"));
  };
  document.addEventListener("studio:preloader-done", revealHeroLines, { once: true });
  window.setTimeout(revealHeroLines, 1900);

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const target = entry.target as HTMLElement;
        target.classList.add("is-in");
        target.querySelectorAll<HTMLElement>("[data-reveal-line]").forEach((line) => {
          line.classList.add("is-in");
        });
        observer.unobserve(target);
      });
    },
    { threshold: 0.05, rootMargin: "0px 0px -20px 0px" }
  );

  animateEls.forEach((el) => observer.observe(el));

  // Observe the un-transformed .reveal-mask wrapper so translateY(108%) never prevents intersection
  revealLines.forEach((line) => {
    const mask = line.closest<HTMLElement>(".reveal-mask");
    observer.observe(mask ?? line);
  });
}

function initFullscreenMenu(): void {
  const toggle = document.getElementById("fullscreen-menu-toggle");
  const overlay = document.getElementById("fullscreen-nav-overlay");
  if (!toggle || !overlay) return;

  function setOpen(open: boolean): void {
    overlay!.dataset.open = String(open);
    overlay!.setAttribute("aria-hidden", String(!open));
    toggle!.setAttribute("aria-expanded", String(open));
    if (open) {
      activeLenis?.stop();
    } else {
      activeLenis?.start();
    }
  }

  toggle.addEventListener("click", () => {
    const isOpen = toggle.getAttribute("aria-expanded") === "true";
    setOpen(!isOpen);
  });

  overlay.querySelectorAll<HTMLAnchorElement>("[data-overlay-link]").forEach((link) => {
    link.addEventListener("click", () => setOpen(false));
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && toggle.getAttribute("aria-expanded") === "true") {
      setOpen(false);
      toggle.focus();
    }
  });
}

function initPinnedTimelineCounter(): void {
  const cards = Array.from(document.querySelectorAll<HTMLElement>("[data-timeline-card]"));
  const counterEl = document.querySelector<HTMLElement>("[data-timeline-counter]");
  if (!cards.length) return;

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          const activeCard = entry.target as HTMLElement;
          const chapter = activeCard.dataset.chapter || "01";
          if (counterEl) counterEl.textContent = chapter;
          cards.forEach((c) => {
            c.dataset.active = String(c === activeCard);
          });
        }
      });
    },
    { rootMargin: "-38% 0px -42% 0px", threshold: 0.05 }
  );

  cards.forEach((card) => observer.observe(card));
}

function initStackFilters(): void {
  const tabs = document.querySelectorAll<HTMLButtonElement>("[data-stack-filter]");
  const cards = document.querySelectorAll<HTMLElement>("[data-stack-card]");
  if (!tabs.length || !cards.length) return;

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const filter = tab.dataset.stackFilter || "all";

      tabs.forEach((btn) => {
        const active = btn === tab;
        btn.setAttribute("aria-pressed", String(active));
        btn.dataset.active = String(active);
      });

      cards.forEach((card) => {
        const group = card.dataset.stackGroup || "";
        const visible = filter === "all" || group === filter;
        card.classList.toggle("hidden", !visible);
      });
    });
  });
}

function initProjectDialog(): void {
  const dialog = document.getElementById("project-dialog") as HTMLDialogElement | null;
  if (!dialog) return;

  const closeBtn = dialog.querySelector<HTMLButtonElement>("[data-dialog-close]");
  const imgEl = dialog.querySelector<HTMLImageElement>("[data-pd-image]");
  const titleEl = dialog.querySelector<HTMLElement>("[data-pd-title]");
  const dateEl = dialog.querySelector<HTMLElement>("[data-pd-date]");
  const roleEl = dialog.querySelector<HTMLElement>("[data-pd-role]");
  const descEl = dialog.querySelector<HTMLElement>("[data-pd-desc]");
  const problemEl = dialog.querySelector<HTMLElement>("[data-pd-problem]");
  const impactEl = dialog.querySelector<HTMLElement>("[data-pd-impact]");
  const techEl = dialog.querySelector<HTMLElement>("[data-pd-tech]");
  const githubEl = dialog.querySelector<HTMLAnchorElement>("[data-pd-github]");
  const demoEl = dialog.querySelector<HTMLAnchorElement>("[data-pd-demo]");

  let lastTrigger: HTMLElement | null = null;

  function openProject(trigger: HTMLElement): void {
    lastTrigger = trigger;
    const key = trigger.dataset.projectKey || "";
    const resolvedTitle = key ? t(`proj.${key}.title`) : trigger.dataset.title || "";
    const resolvedRole = key ? t(`proj.${key}.role`) : trigger.dataset.role || "";
    const resolvedDesc = key ? t(`proj.${key}.desc`) : trigger.dataset.desc || "";
    const resolvedProblem = key ? t(`proj.${key}.problem`) : trigger.dataset.problem || "";
    const resolvedImpact = key ? t(`proj.${key}.impact`) : trigger.dataset.impact || "";

    if (titleEl) titleEl.textContent = resolvedTitle;
    if (dateEl) dateEl.textContent = trigger.dataset.date || "";
    if (roleEl) roleEl.textContent = resolvedRole;
    if (descEl) descEl.textContent = resolvedDesc;
    if (problemEl) problemEl.textContent = resolvedProblem;
    if (impactEl) impactEl.textContent = resolvedImpact;

    if (imgEl) {
      if (trigger.dataset.image) {
        imgEl.src = trigger.dataset.image;
        imgEl.alt = trigger.dataset.title || "";
        imgEl.classList.remove("hidden");
      } else {
        imgEl.classList.add("hidden");
      }
    }

    if (techEl) {
      techEl.innerHTML = "";
      try {
        const items: string[] = JSON.parse(trigger.dataset.tech || "[]");
        items.forEach((tech) => {
          const span = document.createElement("span");
          span.className =
            "inline-flex items-center rounded-md border border-studio-border bg-studio-inset px-2.5 py-1 font-mono text-xs text-studio-ink";
          span.textContent = tech;
          techEl.appendChild(span);
        });
      } catch {
        // Ignore malformed tech JSON
      }
    }

    if (githubEl) {
      if (trigger.dataset.github) {
        githubEl.href = trigger.dataset.github;
        githubEl.classList.remove("hidden");
      } else {
        githubEl.classList.add("hidden");
      }
    }

    if (demoEl) {
      if (trigger.dataset.demo) {
        demoEl.href = trigger.dataset.demo;
        demoEl.classList.remove("hidden");
      } else {
        demoEl.classList.add("hidden");
      }
    }

    dialog?.showModal();
    document.dispatchEvent(new CustomEvent("studio:dialog-open"));
    closeBtn?.focus();
  }

  document.querySelectorAll<HTMLElement>("[data-open-project]").forEach((btn) => {
    btn.addEventListener("click", () => openProject(btn));
  });

  closeBtn?.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });
  dialog.addEventListener("close", () => {
    document.dispatchEvent(new CustomEvent("studio:dialog-close"));
    lastTrigger?.focus();
  });
}

function initCertificateDialog(): void {
  const dialog = document.getElementById("cert-dialog") as HTMLDialogElement | null;
  if (!dialog) return;

  const closeBtn = dialog.querySelector<HTMLButtonElement>("[data-dialog-close]");
  const imgEl = dialog.querySelector<HTMLImageElement>("[data-cd-image]");
  const titleEl = dialog.querySelector<HTMLElement>("[data-cd-title]");
  const metaEl = dialog.querySelector<HTMLElement>("[data-cd-meta]");
  const descEl = dialog.querySelector<HTMLElement>("[data-cd-desc]");
  const verifyEl = dialog.querySelector<HTMLAnchorElement>("[data-cd-verify]");
  const idWrap = dialog.querySelector<HTMLElement>("[data-cd-id-wrap]");
  const idVal = dialog.querySelector<HTMLElement>("[data-cd-id]");

  let lastTrigger: HTMLElement | null = null;

  document.querySelectorAll<HTMLElement>("[data-open-cert]").forEach((btn) => {
    btn.addEventListener("click", () => {
      lastTrigger = btn;
      const cKey = btn.dataset.certKey;
      const resolvedName = cKey !== undefined ? t(`cert.${cKey}.name`) : btn.dataset.name || "";
      const resolvedDesc = cKey !== undefined ? t(`cert.${cKey}.desc`) : btn.dataset.desc || "";

      if (titleEl) titleEl.textContent = resolvedName;
      if (metaEl) metaEl.textContent = `${btn.dataset.issuer || ""} — ${btn.dataset.year || ""}`;
      if (descEl) descEl.textContent = resolvedDesc;

      if (imgEl && btn.dataset.image) {
        imgEl.src = btn.dataset.image;
        imgEl.alt = btn.dataset.name || "";
      }

      if (verifyEl) {
        if (btn.dataset.url && btn.dataset.url.startsWith("http")) {
          verifyEl.href = btn.dataset.url;
          verifyEl.classList.remove("hidden");
        } else {
          verifyEl.classList.add("hidden");
        }
      }

      if (idWrap && idVal) {
        if (btn.dataset.credId) {
          idVal.textContent = btn.dataset.credId;
          idWrap.classList.remove("hidden");
        } else {
          idWrap.classList.add("hidden");
        }
      }

      dialog.showModal();
      document.dispatchEvent(new CustomEvent("studio:dialog-open"));
      closeBtn?.focus();
    });
  });

  closeBtn?.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });
  dialog.addEventListener("close", () => {
    document.dispatchEvent(new CustomEvent("studio:dialog-close"));
    lastTrigger?.focus();
  });
}

function initContactForm(): void {
  const form = document.querySelector<HTMLFormElement>("[data-contact-form]");
  const copyBtn = document.querySelector<HTMLButtonElement>("[data-copy-email]");
  const statusEl = document.querySelector<HTMLElement>("[data-contact-status]");

  if (copyBtn) {
    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(CONTACT_EMAIL);
        if (statusEl) statusEl.textContent = t("contact.copied");
      } catch {
        if (statusEl) statusEl.textContent = CONTACT_EMAIL;
      }
    });
  }

  if (!form) return;

  const fields = Array.from(
    form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("[data-validate]")
  );

  function validateField(field: HTMLInputElement | HTMLTextAreaElement): boolean {
    const errEl = form?.querySelector<HTMLElement>(`[data-error-for="${field.name}"]`);
    let msg = "";

    if (field.validity.valueMissing) {
      msg = t("contact.errRequired");
    } else if (field.validity.typeMismatch) {
      msg = t("contact.errEmail");
    } else if (field.validity.tooShort) {
      msg = t("contact.errShort");
    }

    field.setAttribute("aria-invalid", msg ? "true" : "false");
    if (errEl) errEl.textContent = msg;
    return !msg;
  }

  fields.forEach((field) => {
    field.addEventListener("blur", () => validateField(field));
    field.addEventListener("input", () => {
      if (field.getAttribute("aria-invalid") === "true") {
        validateField(field);
      }
    });
  });

  function collectValidPayload(): { name: string; email: string; message: string } | null {
    const valid = fields.map(validateField).every(Boolean);
    if (!valid) {
      fields.find((f) => f.getAttribute("aria-invalid") === "true")?.focus();
      return null;
    }
    const fd = new FormData(form!);
    return {
      name: String(fd.get("name") || "").trim(),
      email: String(fd.get("email") || "").trim(),
      message: String(fd.get("message") || "").trim(),
    };
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const payload = collectValidPayload();
    if (!payload) return;

    const subject = encodeURIComponent(`Portfolio Inquiry — ${payload.name}`);
    const body = encodeURIComponent(
      `Name: ${payload.name}\nEmail: ${payload.email}\n\n${payload.message}`
    );
    if (statusEl) statusEl.textContent = t("contact.statusEmail");
    window.location.href = `mailto:${CONTACT_EMAIL}?subject=${subject}&body=${body}`;
  });

  const waBtn = form.querySelector<HTMLButtonElement>("[data-send-whatsapp]");
  waBtn?.addEventListener("click", () => {
    const payload = collectValidPayload();
    if (!payload) return;

    const text = encodeURIComponent(
      `Halo Fairuz, saya ${payload.name} (${payload.email}).\n\n${payload.message}`
    );
    if (statusEl) statusEl.textContent = t("contact.statusWhatsapp");
    window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${text}`, "_blank", "noopener,noreferrer");
  });
}

function initPreloader(): void {
  const loader = document.getElementById("studio-preloader");
  if (!loader) {
    document.dispatchEvent(new CustomEvent("studio:preloader-done"));
    return;
  }

  const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const percentEl = loader.querySelector<HTMLElement>("[data-loader-percent]");
  const skipBtn = loader.querySelector<HTMLButtonElement>("[data-loader-skip]");
  const lights = Array.from(loader.querySelectorAll<HTMLElement>("[data-loader-light]"));
  const sprite = loader.querySelector<HTMLElement>("[data-chibi-sprite]");

  let finished = false;
  let rafId = 0;

  function updateLights(pct: number): void {
    const litCount = Math.min(5, Math.floor((pct / 100) * 5));
    lights.forEach((light, i) => {
      const lit = i < litCount;
      light.classList.toggle("bg-studio-accent", lit);
      light.classList.toggle("border-studio-accent", lit);
      light.classList.toggle("bg-studio-inset", !lit);
    });
  }

  function dismiss(instant = false): void {
    if (finished) return;
    finished = true;
    if (rafId) cancelAnimationFrame(rafId);

    if (percentEl) percentEl.textContent = "100";
    updateLights(100);
    setChibiPose(sprite, "rocket");

    if (instant) {
      loader?.remove();
      activeLenis?.start();
      document.dispatchEvent(new CustomEvent("studio:preloader-done"));
      return;
    }

    loader.style.clipPath = "polygon(0 0, 100% 0, 100% 0, 0 0)";
    loader.classList.add("pointer-events-none");
    window.setTimeout(() => {
      loader?.remove();
      activeLenis?.start();
      document.dispatchEvent(new CustomEvent("studio:preloader-done"));
    }, 680);
  }

  if (prefersReduced) {
    dismiss(true);
    return;
  }

  activeLenis?.stop();
  skipBtn?.addEventListener("click", () => dismiss(false));

  const durationMs = 1550;
  const start = performance.now();

  const step = (now: number) => {
    if (finished) return;
    const raw = Math.min((now - start) / durationMs, 1);
    const eased = 1 - Math.pow(1 - raw, 3);
    const pct = Math.round(eased * 100);

    if (percentEl) percentEl.textContent = String(pct).padStart(2, "0");
    updateLights(pct);

    if (sprite) {
      const p: ChibiPose =
        pct < 24 ? "think" : pct < 48 ? "idea" : pct < 72 ? "code" : pct < 92 ? "wave" : "rocket";
      setChibiPose(sprite, p);
    }

    if (raw < 1) {
      rafId = requestAnimationFrame(step);
    } else {
      window.setTimeout(() => dismiss(false), 260);
    }
  };

  rafId = requestAnimationFrame(step);
}

function initHowIThinkToys(): void {
  const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // 1. Evasive Sticker Toy (MonoTheDesigner 'ignores' dodge!)
  const sticker = document.querySelector<HTMLButtonElement>("[data-evasive-sticker]");
  if (sticker && !prefersReduced) {
    let dodges = 0;
    const dodge = () => {
      dodges++;
      const dirX = dodges % 2 === 0 ? -1 : 1;
      const x = dirX * (28 + Math.random() * 44);
      const y = (Math.random() - 0.5) * 32;
      const rot = (Math.random() - 0.5) * 14;
      gsap.to(sticker, { x, y, rotation: rot, duration: 0.36, ease: "power3.out" });
    };
    sticker.addEventListener("mouseenter", dodge);
    sticker.addEventListener("click", dodge);
  }

  // 2. 5-Stage Interactive Process Switcher
  const tabs = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-process-tab]"));
  const titleEl = document.querySelector<HTMLElement>("[data-process-title]");
  const descEl = document.querySelector<HTMLElement>("[data-process-desc]");
  const processSprite = document.querySelector<HTMLElement>("#how-i-think [data-chibi-sprite]");

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const key = tab.dataset.processKey || "think.s1";
      const pose = (tab.dataset.processPose || "think") as ChibiPose;
      tabs.forEach((b) => {
        const active = b === tab;
        b.dataset.active = String(active);
        b.setAttribute("aria-selected", String(active));
      });
      if (titleEl) {
        titleEl.dataset.i18n = `${key}.title`;
        titleEl.textContent = t(`${key}.title`);
      }
      if (descEl) {
        descEl.dataset.i18n = `${key}.desc`;
        descEl.textContent = t(`${key}.desc`);
      }
      setChibiPose(processSprite, pose);
      triggerChibiPoke(processSprite);
    });
  });

  // Clicking the process chibi directly cycles to the next stage!
  const processChibiBtn = document.querySelector<HTMLButtonElement>("[data-process-chibi-next]");
  if (processChibiBtn && tabs.length) {
    processChibiBtn.addEventListener("click", () => {
      const activeIdx = tabs.findIndex((t) => t.dataset.active === "true");
      const nextTab = tabs[(activeIdx + 1) % tabs.length];
      nextTab?.click();
    });
  }

  // 3. Press-and-Hold Exploded Architecture Stack Toy (MonoTheDesigner hold-to-explode!)
  const toy = document.querySelector<HTMLElement>("[data-explode-toy]");
  const layers = Array.from(document.querySelectorAll<HTMLElement>("[data-explode-layer]"));
  const promptEl = document.querySelector<HTMLElement>("[data-explode-prompt]");

  if (toy && layers.length) {
    const offsets = [
      { y: -26, x: -12, rotation: -3.5, scale: 1.03 },
      { y: -8, x: 14, rotation: 2.5, scale: 1.01 },
      { y: 10, x: -10, rotation: -2, scale: 1.01 },
      { y: 28, x: 12, rotation: 3, scale: 1.02 },
    ];

    const setExploded = (exploded: boolean) => {
      toy.dataset.exploded = String(exploded);
      toy.setAttribute("aria-pressed", String(exploded));
      if (promptEl) {
        const key = exploded ? "think.releasePrompt" : "think.holdPrompt";
        promptEl.dataset.i18n = key;
        promptEl.textContent = t(key);
      }
      if (prefersReduced) return;
      layers.forEach((layer, idx) => {
        const target = exploded ? offsets[idx] : { y: 0, x: 0, rotation: 0, scale: 1 };
        gsap.to(layer, {
          ...target,
          duration: exploded ? 0.45 : 0.52,
          ease: exploded ? "back.out(1.6)" : "power3.out",
          overwrite: true,
        });
      });
    };

    toy.addEventListener("pointerdown", () => setExploded(true));
    window.addEventListener("pointerup", () => {
      if (toy.dataset.exploded === "true") setExploded(false);
    });
    toy.addEventListener("keydown", (e) => {
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        setExploded(toy.dataset.exploded !== "true");
      }
    });
  }
}

function initStoryBar(): void {
  const pctEl = document.querySelector<HTMLElement>("[data-scroll-pct]");
  const playBtn = document.querySelector<HTMLButtonElement>("[data-story-play]");
  const playLabel = document.querySelector<HTMLElement>("[data-play-label]");
  const wireBtn = document.querySelector<HTMLButtonElement>("[data-wireframe-toggle]");
  const scrubberLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>("[data-scrubber-link]"));

  // Update scroll percentage live
  const updatePct = () => {
    const h = document.documentElement;
    const max = Math.max(h.scrollHeight - h.clientHeight, 1);
    const pct = Math.min(100, Math.max(0, Math.round((window.scrollY / max) * 100)));
    if (pctEl) pctEl.textContent = `${pct}%`;
  };
  window.addEventListener("scroll", updatePct, { passive: true });
  updatePct();

  // Sync active chapter pill on scroll
  const sections = scrubberLinks
    .map((a) => document.getElementById(a.dataset.scrubberLink || ""))
    .filter((el): el is HTMLElement => Boolean(el));

  if (sections.length) {
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            scrubberLinks.forEach((a) => {
              a.dataset.active = String(a.dataset.scrubberLink === entry.target.id);
            });
          }
        });
      },
      { rootMargin: "-40% 0px -50% 0px", threshold: 0.01 }
    );
    sections.forEach((s) => obs.observe(s));
  }

  // Auto-Play smooth tour via Lenis
  let playing = false;
  let playRaf = 0;

  const stopPlay = () => {
    if (!playing) return;
    playing = false;
    cancelAnimationFrame(playRaf);
    playBtn?.setAttribute("aria-pressed", "false");
    if (playLabel) {
      playLabel.dataset.i18n = "bar.play";
      playLabel.textContent = t("bar.play");
    }
  };

  const stepPlay = () => {
    if (!playing) return;
    const h = document.documentElement;
    if (window.scrollY + window.innerHeight >= h.scrollHeight - 4) {
      stopPlay();
      return;
    }
    window.scrollBy(0, 1.8);
    playRaf = requestAnimationFrame(stepPlay);
  };

  playBtn?.addEventListener("click", () => {
    if (playing) {
      stopPlay();
    } else {
      playing = true;
      playBtn.setAttribute("aria-pressed", "true");
      if (playLabel) {
        playLabel.dataset.i18n = "bar.pause";
        playLabel.textContent = t("bar.pause");
      }
      playRaf = requestAnimationFrame(stepPlay);
    }
  });

  window.addEventListener("wheel", stopPlay, { passive: true });
  window.addEventListener("touchstart", stopPlay, { passive: true });

  // Blueprint / Wireframe "Taste Switch" Mode
  wireBtn?.addEventListener("click", () => {
    const on = document.documentElement.classList.toggle("wireframe-mode");
    wireBtn.setAttribute("aria-pressed", String(on));
  });
}

function initChibiGuide(): void {
  const toggleBtn = document.querySelector<HTMLButtonElement>("[data-guide-toggle]");
  const panel = document.querySelector<HTMLElement>("[data-guide-panel]");
  const closeBtn = document.querySelector<HTMLButtonElement>("[data-guide-close]");
  const nextBtn = document.querySelector<HTMLButtonElement>("[data-guide-next]");
  const msgEl = document.querySelector<HTMLElement>("[data-guide-message]");
  const sprite = toggleBtn?.querySelector<HTMLElement>("[data-chibi-sprite]");

  if (!toggleBtn || !panel || !msgEl) return;

  const POSE_BY_SECTION: Record<string, ChibiPose> = {
    home: "wave",
    about: "think",
    "how-i-think": "idea",
    projects: "rocket",
    stack: "code",
    credentials: "cheer",
    contact: "coffee",
  };

  let userDismissed = false;
  let revertTimer: number | null = null;

  function setOpen(open: boolean): void {
    panel?.classList.toggle("hidden", !open);
    toggleBtn?.setAttribute("aria-expanded", String(open));
  }

  function showGuidePose(pose: ChibiPose): void {
    setChibiPose(sprite, pose);
  }

  function updateSectionMessage(sectionId: string): void {
    currentSectionId = sectionId;
    if (msgEl) {
      msgEl.textContent = t(`guide.${sectionId}`);
    }
    showGuidePose(POSE_BY_SECTION[sectionId] || "wave");
  }

  updateSectionMessage("home");

  // Dynamic hover/focus reaction across ALL sections: Chibi changes pose & comments live!
  document.querySelectorAll<HTMLElement>("[data-chibi-hint]").forEach((el) => {
    const onEnter = () => {
      if (revertTimer !== null) {
        clearTimeout(revertTimer);
        revertTimer = null;
      }
      const hintKey = el.dataset.chibiHint;
      const pose = el.dataset.chibiPose as ChibiPose | undefined;
      if (hintKey && msgEl) {
        msgEl.textContent = t(hintKey);
      }
      if (pose) {
        showGuidePose(pose);
      }
    };

    const onLeave = () => {
      if (revertTimer !== null) clearTimeout(revertTimer);
      revertTimer = window.setTimeout(() => {
        updateSectionMessage(currentSectionId);
      }, 950);
    };

    el.addEventListener("mouseenter", onEnter);
    el.addEventListener("focusin", onEnter);
    el.addEventListener("mouseleave", onLeave);
    el.addEventListener("focusout", onLeave);
  });

  toggleBtn.addEventListener("click", () => {
    const isOpen = toggleBtn.getAttribute("aria-expanded") === "true";
    userDismissed = isOpen;
    setOpen(!isOpen);
  });

  closeBtn?.addEventListener("click", () => {
    userDismissed = true;
    setOpen(false);
    toggleBtn.focus();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && toggleBtn.getAttribute("aria-expanded") === "true") {
      userDismissed = true;
      setOpen(false);
      toggleBtn.focus();
    }
  });

  nextBtn?.addEventListener("click", () => {
    const idx = SECTION_ORDER.indexOf(currentSectionId as (typeof SECTION_ORDER)[number]);
    const nextId = SECTION_ORDER[(idx + 1) % SECTION_ORDER.length];
    const target = document.getElementById(nextId);
    if (!target) return;
    if (activeLenis) {
      activeLenis.scrollTo(target, { offset: -76 });
    } else {
      target.scrollIntoView({ behavior: "auto" });
    }
  });

  // Track which section is currently in view so the chibi gives contextual guidance
  const sections = SECTION_ORDER.map((id) => document.getElementById(id)).filter(
    (el): el is HTMLElement => Boolean(el)
  );

  if (sections.length) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && entry.target.id) {
            updateSectionMessage(entry.target.id);
          }
        });
      },
      { rootMargin: "-35% 0px -50% 0px", threshold: 0.01 }
    );
    sections.forEach((sec) => observer.observe(sec));
  }

  // Give a lively welcoming poke right after the preloader finishes without covering Hero cards
  document.addEventListener(
    "studio:preloader-done",
    () => {
      window.setTimeout(() => {
        triggerChibiPoke(sprite);
      }, 320);
    },
    { once: true }
  );
}

function boot(): void {
  initLanguageSwitcher();
  initThemeToggle();
  initLenisAndScrollEffects();
  initChibiAnimators();
  initPreloader();
  initHowIThinkToys();
  initStoryBar();
  initChibiGuide();
  initScrollReveal();
  initFullscreenMenu();
  initPinnedTimelineCounter();
  initStackFilters();
  initProjectDialog();
  initCertificateDialog();
  initContactForm();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot, { once: true });
} else {
  boot();
}
