import './index.css';

// 1. Reduced Motion Detection (used strictly for background loading bars & decorative motion)
const prefersReducedMotion = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// 2. Conditional Non-Blocking Loader (>= 300ms threshold only)
const LOADER_DELAY_MS = 300;
const LOADER_FAILSAFE_MS = 2500;

let initialLoaderTimer = null;
let navLoaderTimer = null;
let failsafeTimer = null;

function setLoaderVisible(visible) {
  const el = document.getElementById('site-loader');
  if (!el) return;
  if (visible) {
    el.classList.add('active');
    el.setAttribute('aria-hidden', 'false');
  } else {
    el.classList.remove('active');
    el.setAttribute('aria-hidden', 'true');
  }
}

function clearAllLoaders() {
  if (initialLoaderTimer) {
    clearTimeout(initialLoaderTimer);
    initialLoaderTimer = null;
  }
  if (navLoaderTimer) {
    clearTimeout(navLoaderTimer);
    navLoaderTimer = null;
  }
  if (failsafeTimer) {
    clearTimeout(failsafeTimer);
    failsafeTimer = null;
  }
  setLoaderVisible(false);
}

// Handle browser back/forward (bfcache) and tab hide cleanly
window.addEventListener('pageshow', clearAllLoaders);
window.addEventListener('pagehide', () => {
  clearAllLoaders();
  document.documentElement.classList.remove('nav-locked');
  document.documentElement.style.overflow = '';
  if (document.body) document.body.style.overflow = '';
});

// Only arm the conditional loader if initial DOM/document is still loading
if (typeof document !== 'undefined' && document.readyState !== 'complete') {
  initialLoaderTimer = setTimeout(() => {
    if (document.readyState !== 'complete') {
      setLoaderVisible(true);
      failsafeTimer = setTimeout(clearAllLoaders, LOADER_FAILSAFE_MS);
    }
  }, LOADER_DELAY_MS);
}

// 3. Clean legacy service workers (if any old registration exists)
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.getRegistrations().then((registrations) => {
      for (const registration of registrations) {
        registration.unregister();
      }
    }).catch(() => { });
  });
}

function normalizePath(pathname) {
  if (!pathname || pathname === '/index.html') return '/';
  const cleaned = pathname.replace(/\/+$/, '');
  return cleaned || '/';
}

document.addEventListener('DOMContentLoaded', () => {
  const body = document.body;

  // Clear initial loader as soon as interactive DOM + critical fonts finish
  Promise.resolve(document.fonts ? document.fonts.ready : undefined)
    .catch(() => { })
    .finally(clearAllLoaders);

  // -------------------------------------------------------------
  // 4. NON-BLOCKING PAGE LOAD PROGRESS BAR
  // -------------------------------------------------------------
  const progressBar = document.getElementById('page-progress-bar');
  if (progressBar) {
    if (prefersReducedMotion) {
      progressBar.style.display = 'none';
    } else {
      requestAnimationFrame(() => {
        progressBar.style.transform = 'scaleX(0.65)';
      });
      let completed = false;
      const completeProgress = () => {
        if (completed) return;
        completed = true;
        progressBar.style.transform = 'scaleX(1)';
        setTimeout(() => {
          progressBar.classList.add('done');
          setTimeout(() => {
            progressBar.style.display = 'none';
          }, 350);
        }, 140);
      };

      if (document.readyState === 'complete') {
        completeProgress();
      } else {
        window.addEventListener('load', completeProgress, { once: true });
        setTimeout(completeProgress, 500);
      }
    }
  }

  // -------------------------------------------------------------
  // 5. PERSISTENT SHELL: OVERLAY NAVIGATION, THEME TOGGLE & FOCUS TRAPS
  // -------------------------------------------------------------
  const mainNav = document.getElementById('main-nav');
  const navToggle = document.getElementById('nav-toggle');
  const navOverlay = document.getElementById('nav-overlay');
  const navBrand = mainNav?.querySelector('.nav-brand');
  const themeToggleBtn = document.getElementById('theme-toggle');

  let modalReturnFocus = null;
  let activeSuccessModal = null;
  let activeCloseModalFn = null;
  let pageController = null;
  let lockedScrollY = 0;
  let lastOverlayTrigger = null;
  let isOverlayOpen = false;
  let overlayAnimToken = 0;

  const syncThemeToggleUI = (isDark) => {
    const themeColorMeta = document.querySelector('meta[name="theme-color"]');
    if (themeColorMeta) themeColorMeta.setAttribute('content', isDark ? '#111113' : '#F6F6F5');
    const colorSchemeMeta = document.querySelector('meta[name="color-scheme"]');
    if (colorSchemeMeta) colorSchemeMeta.setAttribute('content', isDark ? 'dark' : 'light');
    if (!themeToggleBtn) return;
    themeToggleBtn.setAttribute('aria-pressed', String(isDark));
    themeToggleBtn.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
    themeToggleBtn.setAttribute('title', isDark ? 'Switch to light mode' : 'Switch to dark mode');
  };

  const applyTheme = (theme, persist = true) => {
    const isDark = theme === 'dark';
    if (isDark) {
      document.documentElement.setAttribute('data-theme', 'dark');
      document.documentElement.style.colorScheme = 'dark';
    } else {
      document.documentElement.removeAttribute('data-theme');
      document.documentElement.style.colorScheme = 'light';
    }
    syncThemeToggleUI(isDark);
    if (persist) {
      try {
        localStorage.setItem('panav-theme', theme);
      } catch {
        // storage restricted
      }
    }
  };

  syncThemeToggleUI(document.documentElement.getAttribute('data-theme') === 'dark');

  themeToggleBtn?.addEventListener('click', (e) => {
    const isCurrentlyDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const nextTheme = isCurrentlyDark ? 'light' : 'dark';
    const root = document.documentElement;

    const animateVisibleIcon = () => {
      const activeIcon = themeToggleBtn.querySelector(nextTheme === 'dark' ? '.theme-icon-sun' : '.theme-icon-moon');
      if (activeIcon && typeof activeIcon.animate === 'function') {
        activeIcon.animate(
          [
            { opacity: 0, transform: 'rotate(-65deg) scale(0.65)' },
            { opacity: 1, transform: 'rotate(0deg) scale(1)' }
          ],
          { duration: 540, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
        );
      }
    };

    if (typeof document.startViewTransition === 'function') {
      const rect = themeToggleBtn.getBoundingClientRect();
      const hasPointerCoords = e && typeof e.clientX === 'number' && (e.clientX !== 0 || e.clientY !== 0);
      const x = hasPointerCoords ? e.clientX : rect.left + rect.width / 2;
      const y = hasPointerCoords ? e.clientY : rect.top + rect.height / 2;
      const endRadius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y)
      );

      const transition = document.startViewTransition(() => {
        root.classList.add('vt-freeze');
        applyTheme(nextTheme, true);
        void root.offsetHeight;
      });

      transition.ready.then(() => {
        root.classList.remove('vt-freeze');
        animateVisibleIcon();
        root.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${endRadius}px at ${x}px ${y}px)`
            ]
          },
          {
            duration: 820,
            easing: 'cubic-bezier(0.65, 0, 0.35, 1)',
            pseudoElement: '::view-transition-new(root)'
          }
        );
      }).catch(() => {
        root.classList.remove('vt-freeze');
      });

      transition.finished.finally(() => {
        root.classList.remove('vt-freeze');
      });
    } else {
      root.classList.add('theme-fallback-transition');
      applyTheme(nextTheme, true);
      animateVisibleIcon();
      setTimeout(() => root.classList.remove('theme-fallback-transition'), 700);
    }
  });

  const handleScrollState = () => {
    if (!mainNav) return;
    if (window.scrollY > 16) {
      mainNav.classList.add('scrolled');
    } else {
      mainNav.classList.remove('scrolled');
    }
  };
  window.addEventListener('scroll', handleScrollState, { passive: true });
  requestAnimationFrame(handleScrollState);

  const getFocusableElements = (container) => {
    if (!container) return [];
    const selector = 'a[href], button:not([disabled]), input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    return Array.from(container.querySelectorAll(selector)).filter((el) => {
      const style = window.getComputedStyle(el);
      return style.display !== 'none' && style.visibility !== 'hidden';
    });
  };

  const trapFocusIn = (e, elements) => {
    if (e.key !== 'Tab' || elements.length === 0) return;
    const first = elements[0];
    const last = elements[elements.length - 1];
    if (e.shiftKey) {
      if (document.activeElement === first || !elements.includes(document.activeElement)) {
        e.preventDefault();
        last.focus();
      }
    } else if (document.activeElement === last || !elements.includes(document.activeElement)) {
      e.preventDefault();
      first.focus();
    }
  };

  const setBackgroundInert = (isInert) => {
    const mainEl = document.getElementById('main-content');
    const footerEl = document.querySelector('footer');
    [mainEl, footerEl].forEach((el) => {
      if (!el) return;
      el.inert = isInert;
      if (isInert) el.setAttribute('aria-hidden', 'true');
      else el.removeAttribute('aria-hidden');
    });
  };

  const morphToggleIcon = (toOpen) => {
    const bars = Array.from(navToggle?.querySelectorAll('span') || []);
    if (bars.length !== 3 || typeof bars[0].animate !== 'function') {
      navToggle?.classList.toggle('open', toOpen);
      return;
    }

    const targets = toOpen
      ? [
        { transform: 'translateY(6.5px) rotate(45deg)', opacity: 1 },
        { transform: 'scaleX(0)', opacity: 0 },
        { transform: 'translateY(-6.5px) rotate(-45deg)', opacity: 1 }
      ]
      : [
        { transform: 'translateY(0px) rotate(0deg)', opacity: 1 },
        { transform: 'scaleX(1)', opacity: 1 },
        { transform: 'translateY(0px) rotate(0deg)', opacity: 1 }
      ];

    const liveFrom = bars.map((bar, i) => {
      const cs = getComputedStyle(bar);
      return {
        transform: cs.transform === 'none'
          ? (i === 1 ? 'scaleX(1)' : 'translateY(0px) rotate(0deg)')
          : cs.transform,
        opacity: Number(cs.opacity ?? 1)
      };
    });

    bars.forEach((bar) => bar.getAnimations().forEach((a) => a.cancel()));
    navToggle.classList.toggle('open', toOpen);

    bars.forEach((bar, i) => {
      const isMiddle = i === 1;
      const duration = toOpen
        ? (isMiddle ? 460 : 820)
        : (isMiddle ? 560 : 820);
      const delay = !toOpen && isMiddle ? 180 : 0;
      const easing = toOpen ? 'cubic-bezier(0.22, 1, 0.36, 1)' : 'cubic-bezier(0.65, 0, 0.35, 1)';
      bar.animate([liveFrom[i], targets[i]], {
        duration,
        delay,
        easing,
        fill: isMiddle && !toOpen ? 'backwards' : 'none'
      });
    });
  };

  const toggleNavOverlay = (forceState, { restoreFocus = true, preserveScroll = false, immediate = false } = {}) => {
    if (!navOverlay || !navToggle) return;
    const willOpen = forceState !== undefined ? forceState : !isOverlayOpen;
    if (willOpen === isOverlayOpen && (willOpen || !navOverlay.classList.contains('open'))) return;

    const token = ++overlayAnimToken;
    const overlayItems = Array.from(navOverlay.querySelectorAll('.nav-overlay-item'));

    if (willOpen) {
      isOverlayOpen = true;
      const startOpacity = navOverlay.classList.contains('open')
        ? (parseFloat(getComputedStyle(navOverlay).opacity) || 0)
        : 0;

      navOverlay.getAnimations().forEach((a) => a.cancel());
      overlayItems.forEach((item) => item.getAnimations().forEach((a) => a.cancel()));

      lockedScrollY = window.scrollY;
      syncScrollPos(lockedScrollY);
      lastOverlayTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : navToggle;

      document.documentElement.classList.add('nav-locked');
      document.documentElement.style.overflow = 'hidden';
      body.style.overflow = 'hidden';
      setBackgroundInert(true);

      navOverlay.inert = false;
      navOverlay.setAttribute('aria-hidden', 'false');
      navOverlay.scrollTop = 0;
      navOverlay.classList.remove('is-closing');
      navOverlay.classList.add('open');
      mainNav?.classList.add('overlay-open');

      morphToggleIcon(true);
      navToggle.setAttribute('aria-expanded', 'true');
      navToggle.setAttribute('aria-label', 'Close navigation menu');

      if (!immediate && typeof navOverlay.animate === 'function') {
        navOverlay.animate(
          [{ opacity: startOpacity }, { opacity: 1 }],
          { duration: 560, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
        );
        overlayItems.forEach((item, idx) => {
          item.animate(
            [
              { opacity: 0, transform: 'translate3d(0, 22px, 0)' },
              { opacity: 1, transform: 'translate3d(0, 0, 0)' }
            ],
            {
              duration: 640,
              delay: 80 + idx * 65,
              easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
              fill: 'backwards'
            }
          );
        });
      }

      requestAnimationFrame(() => {
        if (!isOverlayOpen || token !== overlayAnimToken) return;
        void navOverlay.offsetHeight;
        const activeOverlayLink = navOverlay.querySelector('.nav-overlay-link.active') || getFocusableElements(navOverlay)[0];
        activeOverlayLink?.focus({ preventScroll: true });
      });

      // Warm remaining overlay routes in the background so mobile taps (without hover) also transition immediately
      setTimeout(() => {
        if (!isOverlayOpen || token !== overlayAnimToken) return;
        navOverlay.querySelectorAll('.nav-overlay-link[href]').forEach((link) => {
          try {
            const u = new URL(link.href, window.location.origin);
            const routeKey = normalizePath(u.pathname) + u.search;
            const currentKey = normalizePath(window.location.pathname) + window.location.search;
            if (routeKey !== currentKey) warmRoute(routeKey, true);
          } catch {
            // Ignore malformed URL
          }
        });
      }, 180);
    } else {
      isOverlayOpen = false;
      const startOpacity = navOverlay.classList.contains('open')
        ? (parseFloat(getComputedStyle(navOverlay).opacity) || 1)
        : 0;
      const focusWasInNavUI =
        document.activeElement &&
        (navOverlay.contains(document.activeElement) || mainNav?.contains(document.activeElement));

      navOverlay.getAnimations().forEach((a) => a.cancel());
      overlayItems.forEach((item) => item.getAnimations().forEach((a) => a.cancel()));

      navOverlay.setAttribute('aria-hidden', 'true');
      navOverlay.inert = true;
      navOverlay.classList.add('is-closing');

      morphToggleIcon(false);
      navToggle.setAttribute('aria-expanded', 'false');
      navToggle.setAttribute('aria-label', 'Open navigation menu');

      setBackgroundInert(false);
      document.documentElement.classList.remove('nav-locked');
      document.documentElement.style.overflow = '';
      body.style.overflow = '';

      if (!preserveScroll) {
        syncScrollPos(lockedScrollY);
      }

      if (restoreFocus && focusWasInNavUI) {
        const returnTarget = (lastOverlayTrigger && document.contains(lastOverlayTrigger))
          ? lastOverlayTrigger
          : navToggle;
        returnTarget.focus({ preventScroll: true });
      }

      if (immediate || typeof navOverlay.animate !== 'function') {
        mainNav?.classList.remove('overlay-open');
        navOverlay.classList.remove('open', 'is-closing');
        return;
      }

      // Gentle reverse-stagger exit (Contact -> Home) with balanced S-curve easing
      const totalItems = overlayItems.length;
      overlayItems.forEach((item, idx) => {
        const cs = getComputedStyle(item);
        const reverseDelay = (totalItems - 1 - idx) * 45;
        item.animate(
          [
            {
              opacity: Number(cs.opacity ?? 1),
              transform: cs.transform === 'none' ? 'translate3d(0, 0, 0)' : cs.transform
            },
            { opacity: 0, transform: 'translate3d(0, 16px, 0)' }
          ],
          {
            duration: 420,
            delay: reverseDelay,
            easing: 'cubic-bezier(0.45, 0.05, 0.55, 0.95)',
            fill: 'both'
          }
        );
      });

      const closeAnim = navOverlay.animate(
        [{ opacity: startOpacity }, { opacity: 0 }],
        {
          duration: 560,
          delay: 140,
          easing: 'cubic-bezier(0.65, 0, 0.35, 1)',
          fill: 'both'
        }
      );

      closeAnim.finished.catch(() => { }).finally(() => {
        if (token !== overlayAnimToken || isOverlayOpen) return;
        mainNav?.classList.remove('overlay-open');
        navOverlay.classList.remove('open', 'is-closing');
        navOverlay.getAnimations().forEach((a) => a.cancel());
        overlayItems.forEach((item) => item.getAnimations().forEach((a) => a.cancel()));
      });
    }
  };

  const syncNavActiveState = (pathname) => {
    const currentPath = normalizePath(pathname);

    document.querySelectorAll('#nav-overlay a.nav-overlay-link[href]').forEach((link) => {
      try {
        const linkPath = normalizePath(new URL(link.href, window.location.origin).pathname);
        const isCurrent = linkPath === currentPath;
        link.classList.toggle('active', isCurrent);
        if (isCurrent) {
          link.setAttribute('aria-current', 'page');
        } else {
          link.removeAttribute('aria-current');
        }
      } catch {
        // Ignore malformed URL
      }
    });
  };

  if (navToggle && navOverlay) {
    navToggle.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleNavOverlay();
    });

    navOverlay.addEventListener('click', (e) => {
      if (!e.target?.closest?.('.nav-overlay-list')) {
        toggleNavOverlay(false);
      }
    });

    // iOS Safari rubber-band background scroll guard while overlay is open
    document.addEventListener('touchmove', (e) => {
      if (!isOverlayOpen) return;
      if (!navOverlay.contains(e.target) || navOverlay.scrollHeight <= navOverlay.clientHeight) {
        e.preventDefault();
      }
    }, { passive: false });

    const overlayLinks = Array.from(navOverlay.querySelectorAll('.nav-overlay-link'));
    overlayLinks.forEach((link, idx) => {
      link.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          overlayLinks[(idx + 1) % overlayLinks.length]?.focus();
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          overlayLinks[(idx - 1 + overlayLinks.length) % overlayLinks.length]?.focus();
        } else if (e.key === 'Home') {
          e.preventDefault();
          overlayLinks[0]?.focus();
        } else if (e.key === 'End') {
          e.preventDefault();
          overlayLinks[overlayLinks.length - 1]?.focus();
        }
      });
    });

    navBrand?.addEventListener('click', () => {
      if (isOverlayOpen && normalizePath(window.location.pathname) === '/') {
        toggleNavOverlay(false, { restoreFocus: false });
      }
    });
  }

  // Unified Focus Trapping & Global Escape Key
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      if (activeSuccessModal && !activeSuccessModal.classList.contains('opacity-0')) {
        trapFocusIn(e, getFocusableElements(activeSuccessModal));
        return;
      }
      if (isOverlayOpen) {
        const modalFocusables = [
          ...(mainNav ? getFocusableElements(mainNav) : []),
          ...getFocusableElements(navOverlay)
        ];
        trapFocusIn(e, modalFocusables);
      }
    }

    if (e.key === 'Escape') {
      if (activeSuccessModal && !activeSuccessModal.classList.contains('opacity-0') && activeCloseModalFn) {
        activeCloseModalFn();
      }
      if (isOverlayOpen) {
        toggleNavOverlay(false);
      }
    }
  });

  // -------------------------------------------------------------
  // 6. APPLE-WEIGHTED INERTIAL SCROLLING CONTROLLER
  // -------------------------------------------------------------
  let syncScrollPos = (y) => {
    window.scrollTo(0, y);
  };
  let glideScrollTo = (y) => {
    window.scrollTo(0, y);
  };

  const supportsFinePointer = typeof window !== 'undefined' && window.matchMedia('(any-pointer: fine)').matches;
  if (supportsFinePointer) {
    let wheelScrollInitialized = false;
    let currentY = 0;
    let targetY = 0;
    let scrollRaf = null;
    let lastFrameTime = 0;
    let isDrivingScroll = false;

    const ensureWheelScrollReady = () => {
      if (wheelScrollInitialized) return;
      wheelScrollInitialized = true;
      document.documentElement.classList.remove('scroll-smooth');
      document.documentElement.style.scrollBehavior = 'auto';
    };

    const maxScrollY = () => Math.max(0, document.documentElement.scrollHeight - window.innerHeight);

    const canConsumeScroll = (target, deltaY) => {
      let node = target;
      while (node && node !== document.body && node !== document.documentElement) {
        if (node.nodeType !== 1) {
          node = node.parentElement;
          continue;
        }
        const style = window.getComputedStyle(node);
        if ((style.overflowY === 'auto' || style.overflowY === 'scroll') && node.scrollHeight > node.clientHeight) {
          const atTop = node.scrollTop <= 0 && deltaY < 0;
          const atBottom = Math.ceil(node.scrollTop + node.clientHeight) >= node.scrollHeight && deltaY > 0;
          if (!atTop && !atBottom) return true;
        }
        node = node.parentElement;
      }
      return false;
    };

    const stepSmoothScroll = (now) => {
      const dt = lastFrameTime ? Math.min(32, now - lastFrameTime) : 16.67;
      lastFrameTime = now;

      // Calm Apple-weighted exponential glide (~0.068 damping per 60fps tick)
      const factor = 1 - Math.pow(1 - 0.068, dt / 16.67);
      const diff = targetY - currentY;

      if (Math.abs(diff) < 0.35) {
        isDrivingScroll = true;
        window.scrollTo(0, targetY);
        currentY = targetY;
        isDrivingScroll = false;
        scrollRaf = null;
        lastFrameTime = 0;
        return;
      }

      currentY += diff * factor;
      isDrivingScroll = true;
      window.scrollTo(0, currentY);
      isDrivingScroll = false;
      scrollRaf = requestAnimationFrame(stepSmoothScroll);
    };

    syncScrollPos = (y) => {
      if (scrollRaf) {
        cancelAnimationFrame(scrollRaf);
        scrollRaf = null;
        lastFrameTime = 0;
      }
      isDrivingScroll = true;
      window.scrollTo(0, y);
      currentY = y;
      targetY = y;
      isDrivingScroll = false;
    };

    glideScrollTo = (y) => {
      ensureWheelScrollReady();
      currentY = window.scrollY;
      targetY = Math.max(0, Math.min(maxScrollY(), y));
      if (!scrollRaf) {
        lastFrameTime = 0;
        scrollRaf = requestAnimationFrame(stepSmoothScroll);
      }
    };

    window.addEventListener('wheel', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      if (document.body.style.overflow === 'hidden' || document.documentElement.classList.contains('nav-locked')) return;
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      if (canConsumeScroll(e.target, e.deltaY)) return;

      e.preventDefault();
      ensureWheelScrollReady();

      let normalizedDelta = e.deltaY;
      if (e.deltaMode === 1) normalizedDelta *= 32;
      else if (e.deltaMode === 2) normalizedDelta *= window.innerHeight * 0.85;

      if (!scrollRaf) {
        currentY = window.scrollY;
        targetY = currentY;
      }

      // Weighted dampened velocity for slow, controlled trackpad & wheel travel
      targetY = Math.max(0, Math.min(maxScrollY(), targetY + normalizedDelta * 0.68));

      if (!scrollRaf) {
        lastFrameTime = 0;
        scrollRaf = requestAnimationFrame(stepSmoothScroll);
      }
    }, { passive: false });

    window.addEventListener('scroll', () => {
      if (isDrivingScroll) return;
      if (scrollRaf && Math.abs(window.scrollY - currentY) > 8) {
        cancelAnimationFrame(scrollRaf);
        scrollRaf = null;
        lastFrameTime = 0;
      }
      if (!scrollRaf) {
        currentY = window.scrollY;
        targetY = window.scrollY;
      }
    }, { passive: true });
  }

  // -------------------------------------------------------------
  // 7. PREFETCHING & HTML MEMORY CACHE FOR APPLE PAGE TRANSITIONS
  // -------------------------------------------------------------
  const prefetchedRoutes = new Set();
  const prefetchedHtml = new Map();

  const warmRoute = (href, withHtml = false) => {
    if (!href || href.startsWith('/#') || href.startsWith('#')) return;
    if (!prefetchedRoutes.has(href)) {
      const conn = navigator.connection;
      if (!conn || (!conn.saveData && conn.effectiveType !== 'slow-2g' && conn.effectiveType !== '2g')) {
        prefetchedRoutes.add(href);
        const linkEl = document.createElement('link');
        linkEl.rel = 'prefetch';
        linkEl.as = 'document';
        linkEl.href = href;
        document.head.appendChild(linkEl);
      }
    }

    if (withHtml && !prefetchedHtml.has(href)) {
      if (prefetchedHtml.size >= 24) {
        const oldestKey = prefetchedHtml.keys().next().value;
        if (oldestKey) prefetchedHtml.delete(oldestKey);
      }
      const fetchPromise = fetch(href, { credentials: 'same-origin' })
        .then((res) => (res.ok ? res.text() : null))
        .catch(() => null);
      prefetchedHtml.set(href, fetchPromise);
    }
  };

  const handlePrefetchHint = (e) => {
    const anchor = e.target?.closest?.('a[href]');
    if (!anchor || anchor.target === '_blank' || anchor.hasAttribute('download')) return;
    try {
      const targetUrl = new URL(anchor.href, window.location.origin);
      if (targetUrl.origin !== window.location.origin) return;
      const routeKey = normalizePath(targetUrl.pathname) + targetUrl.search;
      if (routeKey === normalizePath(window.location.pathname) + window.location.search) return;
      warmRoute(routeKey, true);
    } catch {
      // Ignore invalid URL
    }
  };

  document.addEventListener('pointerover', handlePrefetchHint, { passive: true });
  document.addEventListener('focusin', handlePrefetchHint, { passive: true });

  // -------------------------------------------------------------
  // 8. PER-PAGE FEATURE MOUNTER (CLEANLY RE-BOUND ON SOFT NAV)
  // -------------------------------------------------------------
  const mountPageFeatures = ({ syncNav = true } = {}) => {
    if (pageController) pageController.abort();
    pageController = new AbortController();
    const { signal } = pageController;

    activeSuccessModal = null;
    activeCloseModalFn = null;
    modalReturnFocus = null;

    if (syncNav) syncNavActiveState(window.location.pathname);

    // 8. Live IST Clock (subtle colophon detail on Home)
    const istClockEls = document.querySelectorAll('[data-ist-clock]');
    if (istClockEls.length) {
      const renderIst = () => {
        try {
          const time = new Intl.DateTimeFormat('en-GB', {
            timeZone: 'Asia/Kolkata',
            hour: '2-digit',
            minute: '2-digit',
            hour12: false
          }).format(new Date());
          istClockEls.forEach((el) => { el.textContent = `${time} IST`; });
        } catch {
          istClockEls.forEach((el) => { el.textContent = 'IST'; });
        }
      };
      renderIst();
      const clockId = setInterval(renderIst, 30000);
      signal.addEventListener('abort', () => clearInterval(clockId), { once: true });
    }

    // 8a. Contact Page: Copy Email Address
    const copyEmailBtn = document.getElementById('copy-email-btn');
    const copyEmailTag = copyEmailBtn?.querySelector('.copy-tag');
    if (copyEmailBtn && copyEmailTag) {
      let copyResetTimer = null;
      const hasDualLabels = Boolean(copyEmailTag.querySelector('.copy-tag-done'));
      const defaultTagLabel = copyEmailTag.querySelector('.copy-tag-default');
      const doneTagLabel = copyEmailTag.querySelector('.copy-tag-done');

      const setCopiedVisualState = (toCopied) => {
        const readTagColors = () => {
          const cs = getComputedStyle(copyEmailTag);
          return {
            backgroundColor: cs.backgroundColor,
            borderColor: cs.borderTopColor,
            color: cs.color
          };
        };

        const readLabelState = (el, fallbackTransform, fallbackOpacity) => {
          const cs = getComputedStyle(el);
          return {
            opacity: Number(cs.opacity ?? fallbackOpacity),
            transform: cs.transform === 'none' ? fallbackTransform : cs.transform
          };
        };

        // 1. Snapshot live visual state before mutating classes
        const fromTagColors = readTagColors();
        const fromDefault = defaultTagLabel ? readLabelState(defaultTagLabel, 'translate3d(0, 0, 0)', toCopied ? 1 : 0) : null;
        const fromDone = doneTagLabel ? readLabelState(doneTagLabel, 'translate3d(0, 0, 0)', toCopied ? 0 : 1) : null;

        copyEmailTag.getAnimations().forEach((a) => a.cancel());
        defaultTagLabel?.getAnimations().forEach((a) => a.cancel());
        doneTagLabel?.getAnimations().forEach((a) => a.cancel());

        // 2. Apply target DOM state cleanly with CSS transition temporarily bypassed to read exact final colors
        copyEmailTag.style.transition = 'none';
        copyEmailBtn.classList.toggle('is-copied', toCopied);
        copyEmailTag.classList.toggle('is-copied', toCopied);
        if (hasDualLabels) {
          if (toCopied) {
            defaultTagLabel?.setAttribute('aria-hidden', 'true');
            doneTagLabel?.removeAttribute('aria-hidden');
          } else {
            defaultTagLabel?.removeAttribute('aria-hidden');
            doneTagLabel?.setAttribute('aria-hidden', 'true');
          }
        } else {
          copyEmailTag.textContent = toCopied ? 'Copied' : 'Copy';
        }
        void copyEmailTag.offsetWidth;
        const toTagColors = readTagColors();
        copyEmailTag.style.transition = '';

        // 3. Gradual, unhurried surface fill & two-stage non-overlapping text glide
        if (typeof copyEmailTag.animate === 'function') {
          copyEmailTag.animate(
            [fromTagColors, toTagColors],
            { duration: 760, easing: 'cubic-bezier(0.45, 0, 0.25, 1)' }
          );
        }

        if (!hasDualLabels || typeof defaultTagLabel?.animate !== 'function' || typeof doneTagLabel?.animate !== 'function') {
          return;
        }

        if (toCopied) {
          const doneMidFlight = fromDone.opacity > 0.05;
          defaultTagLabel.animate(
            [fromDefault, { opacity: 0, transform: 'translate3d(0, -10px, 0)' }],
            { duration: 300, easing: 'cubic-bezier(0.4, 0, 0.6, 1)' }
          );
          doneTagLabel.animate(
            [
              doneMidFlight ? fromDone : { opacity: 0, transform: 'translate3d(0, 10px, 0)' },
              { opacity: 1, transform: 'translate3d(0, 0, 0)' }
            ],
            {
              duration: 540,
              delay: doneMidFlight ? 0 : 220,
              easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
              fill: 'backwards'
            }
          );
        } else {
          const defaultMidFlight = fromDefault.opacity > 0.05;
          doneTagLabel.animate(
            [fromDone, { opacity: 0, transform: 'translate3d(0, 10px, 0)' }],
            { duration: 300, easing: 'cubic-bezier(0.4, 0, 0.6, 1)' }
          );
          defaultTagLabel.animate(
            [
              defaultMidFlight ? fromDefault : { opacity: 0, transform: 'translate3d(0, -10px, 0)' },
              { opacity: 1, transform: 'translate3d(0, 0, 0)' }
            ],
            {
              duration: 540,
              delay: defaultMidFlight ? 0 : 220,
              easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
              fill: 'backwards'
            }
          );
        }
      };

      signal.addEventListener('abort', () => {
        if (copyResetTimer) clearTimeout(copyResetTimer);
      }, { once: true });

      copyEmailBtn.addEventListener('click', async () => {
        const emailText = 'panav.p@proton.me';
        const alreadyCopied = copyEmailTag.classList.contains('is-copied');
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(emailText);
          } else {
            const tempInput = document.createElement('input');
            tempInput.value = emailText;
            tempInput.setAttribute('readonly', '');
            tempInput.style.cssText = 'position:fixed;top:-9999px;left:-9999px;opacity:0;font-size:16px;';
            document.body.appendChild(tempInput);
            tempInput.select();
            document.execCommand('copy');
            tempInput.remove();
          }

          if (copyResetTimer) clearTimeout(copyResetTimer);
          if (!alreadyCopied) {
            setCopiedVisualState(true);
          }

          copyResetTimer = setTimeout(() => {
            copyResetTimer = null;
            setCopiedVisualState(false);
          }, 2600);
        } catch (err) {
          console.warn('Clipboard copy unavailable:', err);
        }
      }, { signal });
    }

    // 8a-2. Contact Page: Smooth Animated Custom Topic Dropdown
    const nativeTopicSelect = document.getElementById('form-topic');
    if (nativeTopicSelect && nativeTopicSelect.tagName === 'SELECT' && !nativeTopicSelect.dataset.enhanced) {
      nativeTopicSelect.dataset.enhanced = 'true';
      const fieldGroup = nativeTopicSelect.closest('.field-group');
      const topicLabel = fieldGroup?.querySelector('label[for="form-topic"]');
      if (topicLabel && !topicLabel.id) topicLabel.id = 'form-topic-label';

      const options = Array.from(nativeTopicSelect.options);
      const wrapper = document.createElement('div');
      wrapper.className = 'topic-select';

      const trigger = document.createElement('button');
      trigger.type = 'button';
      trigger.id = 'form-topic';
      trigger.className = 'topic-trigger';
      trigger.setAttribute('aria-haspopup', 'listbox');
      trigger.setAttribute('aria-expanded', 'false');
      if (topicLabel) trigger.setAttribute('aria-labelledby', topicLabel.id);

      const triggerValue = document.createElement('span');
      triggerValue.className = 'topic-trigger-value';
      const initialOpt = options[nativeTopicSelect.selectedIndex] || options[0];
      triggerValue.textContent = initialOpt?.textContent || 'General Inquiry';

      const svgNs = 'http://www.w3.org/2000/svg';
      const chevron = document.createElementNS(svgNs, 'svg');
      chevron.setAttribute('class', 'topic-chevron');
      chevron.setAttribute('viewBox', '0 0 12 12');
      chevron.setAttribute('fill', 'none');
      chevron.setAttribute('stroke', 'currentColor');
      chevron.setAttribute('stroke-width', '1.5');
      chevron.setAttribute('stroke-linecap', 'square');
      chevron.setAttribute('aria-hidden', 'true');
      const chevPath = document.createElementNS(svgNs, 'path');
      chevPath.setAttribute('d', 'M2.5 4.5L6 8L9.5 4.5');
      chevron.appendChild(chevPath);

      trigger.appendChild(triggerValue);
      trigger.appendChild(chevron);

      const menu = document.createElement('ul');
      menu.className = 'topic-menu';
      menu.id = 'form-topic-listbox';
      menu.setAttribute('role', 'listbox');
      if (topicLabel) menu.setAttribute('aria-labelledby', topicLabel.id);
      trigger.setAttribute('aria-controls', menu.id);

      let selectedIndex = Math.max(0, nativeTopicSelect.selectedIndex);
      let highlightedIndex = selectedIndex;
      let menuOpen = false;
      let menuAnimToken = 0;

      const optionEls = options.map((opt, idx) => {
        const li = document.createElement('li');
        li.id = `form-topic-option-${idx}`;
        li.className = 'topic-option';
        li.setAttribute('role', 'option');
        li.setAttribute('data-value', opt.value);
        li.setAttribute('aria-selected', String(idx === selectedIndex));
        if (idx === selectedIndex) li.classList.add('is-selected');

        const textSpan = document.createElement('span');
        textSpan.textContent = opt.textContent || opt.value;

        const checkSvg = document.createElementNS(svgNs, 'svg');
        checkSvg.setAttribute('class', 'topic-option-mark');
        checkSvg.setAttribute('viewBox', '0 0 14 14');
        checkSvg.setAttribute('fill', 'none');
        checkSvg.setAttribute('stroke', 'currentColor');
        checkSvg.setAttribute('stroke-width', '1.6');
        checkSvg.setAttribute('stroke-linecap', 'square');
        checkSvg.setAttribute('aria-hidden', 'true');
        const checkPath = document.createElementNS(svgNs, 'path');
        checkPath.setAttribute('d', 'M2.5 7.5L5.5 10.5L11.5 3.5');
        checkSvg.appendChild(checkPath);

        li.appendChild(textSpan);
        li.appendChild(checkSvg);
        menu.appendChild(li);
        return li;
      });

      // Keep underlying <select name="topic"> cleanly synced for form submission
      nativeTopicSelect.id = 'form-topic-native';
      nativeTopicSelect.classList.add('sr-only');
      nativeTopicSelect.setAttribute('tabindex', '-1');
      nativeTopicSelect.setAttribute('aria-hidden', 'true');

      nativeTopicSelect.parentNode.insertBefore(wrapper, nativeTopicSelect);
      wrapper.appendChild(trigger);
      wrapper.appendChild(menu);

      const syncHighlight = (idx) => {
        highlightedIndex = Math.max(0, Math.min(optionEls.length - 1, idx));
        optionEls.forEach((el, i) => {
          el.classList.toggle('is-highlighted', i === highlightedIndex);
        });
        if (menuOpen) {
          trigger.setAttribute('aria-activedescendant', optionEls[highlightedIndex]?.id || '');
        }
      };

      const snapshotChevronTransform = (fallback) => {
        const cs = getComputedStyle(chevron);
        return cs.transform === 'none' ? fallback : cs.transform;
      };

      const animateChevron = (toOpen, fromTransform) => {
        if (typeof chevron.animate !== 'function') return;
        chevron.getAnimations().forEach((a) => a.cancel());
        chevron.animate(
          [
            { transform: fromTransform },
            { transform: toOpen ? 'rotate(180deg)' : 'rotate(0deg)' }
          ],
          { duration: 500, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
        );
      };

      const openTopicMenu = () => {
        if (menuOpen) return;
        const token = ++menuAnimToken;
        menuOpen = true;

        const fromChev = snapshotChevronTransform('rotate(0deg)');
        const rect = trigger.getBoundingClientRect();
        const spaceBelow = window.innerHeight - rect.bottom;
        const spaceAbove = rect.top;
        const upward = spaceBelow < 230 && spaceAbove > spaceBelow;
        wrapper.classList.toggle('is-upward', upward);

        menu.getAnimations().forEach((a) => a.cancel());
        optionEls.forEach((el) => el.getAnimations().forEach((a) => a.cancel()));

        wrapper.classList.remove('is-closing', 'is-scrollable');
        wrapper.classList.add('is-open');
        trigger.setAttribute('aria-expanded', 'true');
        syncHighlight(selectedIndex);
        animateChevron(true, fromChev);

        if (typeof menu.animate === 'function') {
          const fromClip = upward ? 'inset(100% 0% 0% 0%)' : 'inset(0% 0% 100% 0%)';
          const fromY = upward ? '6px' : '-6px';
          const openAnim = menu.animate(
            [
              { opacity: 0, clipPath: fromClip, transform: `translate3d(0, ${fromY}, 0)` },
              { opacity: 1, clipPath: 'inset(0% 0% 0% 0%)', transform: 'translate3d(0, 0, 0)' }
            ],
            { duration: 480, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
          );

          let lastOptAnim = null;
          optionEls.forEach((el, idx) => {
            if (token !== menuAnimToken) return;
            lastOptAnim = el.animate(
              [
                { opacity: 0, transform: `translate3d(0, ${upward ? -8 : 8}px, 0)` },
                { opacity: 1, transform: 'translate3d(0, 0, 0)' }
              ],
              {
                duration: 420,
                delay: 65 + idx * 52,
                easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                fill: 'backwards'
              }
            );
          });

          Promise.all([
            openAnim.finished.catch(() => { }),
            lastOptAnim ? lastOptAnim.finished.catch(() => { }) : Promise.resolve()
          ]).then(() => {
            if (token !== menuAnimToken || !menuOpen) return;
            if (menu.scrollHeight > menu.clientHeight + 2) {
              wrapper.classList.add('is-scrollable');
            }
          });
        } else if (menu.scrollHeight > menu.clientHeight + 2) {
          wrapper.classList.add('is-scrollable');
        }
      };

      const closeTopicMenu = ({ restoreFocus = false } = {}) => {
        if (!menuOpen) return;
        const token = ++menuAnimToken;
        menuOpen = false;
        const fromChev = snapshotChevronTransform('rotate(180deg)');
        const upward = wrapper.classList.contains('is-upward');

        menu.getAnimations().forEach((a) => a.cancel());
        optionEls.forEach((el) => el.getAnimations().forEach((a) => a.cancel()));

        wrapper.classList.remove('is-scrollable');
        wrapper.classList.add('is-closing');
        trigger.setAttribute('aria-expanded', 'false');
        trigger.removeAttribute('aria-activedescendant');
        animateChevron(false, fromChev);

        if (restoreFocus) {
          trigger.focus({ preventScroll: true });
        }

        if (typeof menu.animate !== 'function') {
          wrapper.classList.remove('is-open', 'is-closing', 'is-upward', 'is-scrollable');
          return;
        }

        const totalOpts = optionEls.length;
        optionEls.forEach((el, idx) => {
          const reverseDelay = (totalOpts - 1 - idx) * 28;
          el.animate(
            [
              { opacity: 1, transform: 'translate3d(0, 0, 0)' },
              { opacity: 0, transform: `translate3d(0, ${upward ? -5 : 5}px, 0)` }
            ],
            { duration: 240, delay: reverseDelay, easing: 'cubic-bezier(0.45, 0.05, 0.55, 0.95)', fill: 'both' }
          );
        });

        const toClip = upward ? 'inset(100% 0% 0% 0%)' : 'inset(0% 0% 100% 0%)';
        const toY = upward ? '6px' : '-6px';
        const cs = getComputedStyle(menu);
        const startOp = Number(cs.opacity ?? 1);
        const closeAnim = menu.animate(
          [
            { opacity: startOp, clipPath: 'inset(0% 0% 0% 0%)', transform: 'translate3d(0, 0, 0)' },
            { opacity: 0, clipPath: toClip, transform: `translate3d(0, ${toY}, 0)` }
          ],
          { duration: 400, delay: 75, easing: 'cubic-bezier(0.65, 0, 0.35, 1)', fill: 'both' }
        );

        closeAnim.finished.catch(() => { }).finally(() => {
          if (token !== menuAnimToken || menuOpen) return;
          wrapper.classList.remove('is-open', 'is-closing', 'is-upward', 'is-scrollable');
          menu.getAnimations().forEach((a) => a.cancel());
          optionEls.forEach((el) => el.getAnimations().forEach((a) => a.cancel()));
        });
      };

      const selectTopicIndex = (idx, { closeAfter = true, animateText = true } = {}) => {
        const nextIdx = Math.max(0, Math.min(options.length - 1, idx));
        const opt = options[nextIdx];
        if (!opt) return;

        const changed = nextIdx !== selectedIndex;
        selectedIndex = nextIdx;
        highlightedIndex = nextIdx;

        optionEls.forEach((el, i) => {
          const active = i === selectedIndex;
          el.classList.toggle('is-selected', active);
          el.setAttribute('aria-selected', String(active));
        });

        if (nativeTopicSelect.value !== opt.value) {
          nativeTopicSelect.value = opt.value;
          nativeTopicSelect.dispatchEvent(new Event('change', { bubbles: true }));
        }

        const nextLabel = opt.textContent || opt.value;
        if (triggerValue.textContent !== nextLabel) {
          triggerValue.textContent = nextLabel;
          if (animateText && changed && typeof triggerValue.animate === 'function') {
            triggerValue.getAnimations().forEach((a) => a.cancel());
            triggerValue.animate(
              [
                { opacity: 0, transform: 'translate3d(0, 8px, 0)' },
                { opacity: 1, transform: 'translate3d(0, 0, 0)' }
              ],
              { duration: 440, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
            );
          }
        }

        if (closeAfter) {
          closeTopicMenu({ restoreFocus: true });
        }
      };

      trigger.addEventListener('click', (e) => {
        e.preventDefault();
        if (menuOpen) closeTopicMenu({ restoreFocus: true });
        else openTopicMenu();
      }, { signal });

      optionEls.forEach((el, idx) => {
        el.addEventListener('pointerenter', () => {
          if (menuOpen) syncHighlight(idx);
        }, { signal });

        el.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          selectTopicIndex(idx, { closeAfter: true, animateText: true });
        }, { signal });
      });

      trigger.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          if (!menuOpen) openTopicMenu();
          else syncHighlight(highlightedIndex + 1);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          if (!menuOpen) openTopicMenu();
          else syncHighlight(highlightedIndex - 1);
        } else if (e.key === 'Home' && menuOpen) {
          e.preventDefault();
          syncHighlight(0);
        } else if (e.key === 'End' && menuOpen) {
          e.preventDefault();
          syncHighlight(optionEls.length - 1);
        } else if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (!menuOpen) {
            openTopicMenu();
          } else {
            selectTopicIndex(highlightedIndex, { closeAfter: true, animateText: true });
          }
        } else if (e.key === 'Escape' && menuOpen) {
          e.preventDefault();
          e.stopPropagation();
          closeTopicMenu({ restoreFocus: true });
        } else if (e.key === 'Tab' && menuOpen) {
          closeTopicMenu({ restoreFocus: false });
        }
      }, { signal });

      document.addEventListener('click', (e) => {
        if (menuOpen && !wrapper.contains(e.target) && !topicLabel?.contains(e.target)) {
          closeTopicMenu({ restoreFocus: false });
        }
      }, { signal });

      nativeTopicSelect.addEventListener('change', () => {
        const idx = Math.max(0, nativeTopicSelect.selectedIndex);
        if (idx !== selectedIndex) {
          selectTopicIndex(idx, { closeAfter: false, animateText: true });
        }
      }, { signal });
    }

    // 8b. Work Page: Case Study Drawer Toggles
    document.querySelectorAll('.case-study-toggle-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const targetId = btn.getAttribute('data-target');
        if (!targetId) return;
        const drawer = document.getElementById(targetId);
        if (!drawer) return;

        const labelSpan = btn.querySelector('span');
        const isExpanded = btn.getAttribute('aria-expanded') === 'true';
        if (isExpanded) {
          drawer.classList.add('hidden');
          btn.setAttribute('aria-expanded', 'false');
          if (labelSpan) labelSpan.textContent = 'Case Study Details ↓';
        } else {
          drawer.classList.remove('hidden');
          btn.setAttribute('aria-expanded', 'true');
          if (labelSpan) labelSpan.textContent = 'Hide Details ↑';
        }
      }, { signal });
    });

    // 8c. Hash Fragment Navigation (e.g. /work#gravity-sandbox)
    if (window.location.hash) {
      try {
        const cleanHash = window.location.hash.slice(1);
        const targetEl = cleanHash ? document.getElementById(cleanHash) : null;
        if (targetEl) {
          targetEl.classList.remove('reveal-pending');
          targetEl.classList.add('reveal-visible');
          setTimeout(() => {
            if (signal.aborted) return;
            const topY = Math.max(0, window.scrollY + targetEl.getBoundingClientRect().top - 88);
            glideScrollTo(topY);
          }, 90);
        }
      } catch {
        // Ignore invalid fragment
      }
    }

    // 8d. Editorial Below-the-Fold Scroll Reveal + Experience Dot Focus
    if (typeof IntersectionObserver !== 'undefined') {
      const initScrollObservers = () => {
        if (signal.aborted) return;

        const rawCandidates = Array.from(document.querySelectorAll(
          'main article, main .timeline-item, main section > div:first-child, main .cap-row, main .beyond-card, main .contact-grid > div, .prose-custom > h2, .prose-custom > p, .prose-custom > ul'
        ));

        const candidateSet = new Set(rawCandidates);
        const revealTargets = rawCandidates.filter((el) => {
          let parent = el.parentElement;
          while (parent) {
            if (candidateSet.has(parent)) return false;
            parent = parent.parentElement;
          }
          return true;
        });

        let revealObserver = null;
        if (revealTargets.length > 0) {
          const initializedTargets = new WeakSet();
          const revealElement = (el, delayMs = 0) => {
            if (!el.classList.contains('reveal-pending')) return;
            el.classList.add('reveal-visible');
            el.classList.remove('reveal-pending');

            if (typeof el.animate === 'function') {
              el.animate(
                [
                  { opacity: 0, transform: 'translate3d(0, 28px, 0) scale(0.986)' },
                  { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' }
                ],
                {
                  duration: 860,
                  delay: delayMs,
                  easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                  fill: 'both'
                }
              );
            }
          };

          revealObserver = new IntersectionObserver((entries, observer) => {
            const viewportH = window.innerHeight || 800;
            let batchIndex = 0;
            entries.forEach((entry) => {
              const el = entry.target;
              if (!initializedTargets.has(el)) {
                initializedTargets.add(el);
                if (entry.isIntersecting || entry.boundingClientRect.top < viewportH + 24) {
                  observer.unobserve(el);
                  return;
                }
                el.classList.add('reveal-pending');
                return;
              }

              if (entry.isIntersecting || entry.boundingClientRect.top < 0) {
                const delay = entry.boundingClientRect.top < 0 ? 0 : Math.min(batchIndex, 5) * 65;
                if (entry.boundingClientRect.top >= 0) batchIndex += 1;
                revealElement(el, delay);
                observer.unobserve(el);
              }
            });
          }, {
            threshold: 0.06,
            rootMargin: '0px 0px -24px 0px'
          });

          revealTargets.forEach((el) => revealObserver.observe(el));

          let revealSweepTimer = null;
          const sweepPassedReveals = () => {
            revealSweepTimer = null;
            if (signal.aborted) return;
            const viewportH = window.innerHeight || 800;
            revealTargets.forEach((el) => {
              if (!el.classList.contains('reveal-pending')) return;
              if (el.getBoundingClientRect().top < viewportH * 0.96) {
                revealElement(el, 0);
                revealObserver.unobserve(el);
              }
            });
          };

          window.addEventListener('scroll', () => {
            if (!revealSweepTimer) {
              revealSweepTimer = setTimeout(sweepPassedReveals, 90);
            }
          }, { passive: true, signal });

          signal.addEventListener('abort', () => {
            if (revealSweepTimer) clearTimeout(revealSweepTimer);
            revealObserver?.disconnect();
          }, { once: true });
        }

        const timelineItems = document.querySelectorAll('.timeline-item');
        if (timelineItems.length > 0) {
          const timelineObserver = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
              entry.target.classList.toggle('is-in-view', entry.isIntersecting);
            });
          }, {
            threshold: 0.25,
            rootMargin: '-12% 0px -28% 0px'
          });
          timelineItems.forEach((item) => timelineObserver.observe(item));
          signal.addEventListener('abort', () => timelineObserver.disconnect(), { once: true });
        }
      };

      requestAnimationFrame(() => setTimeout(initScrollObservers, 0));
    }

    // 8e. Experience Page: Progressive Timeline Line
    const timelineProgressLine = document.getElementById('timeline-progress-line');
    const timelineContainer = document.getElementById('timeline-container');
    if (timelineProgressLine && timelineContainer) {
      let totalLen = 0;
      let rafPending = false;

      const updateTimelineProgress = () => {
        rafPending = false;
        if (signal.aborted) return;
        const rect = timelineContainer.getBoundingClientRect();
        const measuredLen = Math.round(rect.height) || 1000;
        const viewportHeight = window.innerHeight || 800;
        const reachedPageBottom = window.scrollY + viewportHeight >= document.documentElement.scrollHeight - 16;

        if (measuredLen !== totalLen) {
          totalLen = measuredLen;
          timelineProgressLine.setAttribute('y2', `${totalLen}`);
          timelineProgressLine.style.strokeDasharray = `${totalLen}`;
        }

        if (prefersReducedMotion || reachedPageBottom) {
          timelineProgressLine.style.strokeDashoffset = '0';
          return;
        }

        const triggerY = viewportHeight * 0.72;
        const passed = triggerY - rect.top;
        const progress = Math.max(0, Math.min(1, passed / Math.max(totalLen, 1)));
        timelineProgressLine.style.strokeDashoffset = `${totalLen * (1 - progress)}`;
      };

      const requestTimelineUpdate = () => {
        if (!rafPending) {
          rafPending = true;
          requestAnimationFrame(updateTimelineProgress);
        }
      };

      requestAnimationFrame(updateTimelineProgress);
      window.addEventListener('scroll', requestTimelineUpdate, { passive: true, signal });
      window.addEventListener('resize', requestTimelineUpdate, { passive: true, signal });
      if (typeof ResizeObserver !== 'undefined') {
        const timelineResizeObserver = new ResizeObserver(requestTimelineUpdate);
        timelineResizeObserver.observe(timelineContainer);
        signal.addEventListener('abort', () => timelineResizeObserver.disconnect(), { once: true });
      }
    }

    // 8f. Contact Page: ALTCHA Widget, Form Validation, and Success Modal
    const altchaHost = document.querySelector('altcha-widget');
    if (altchaHost) {
      requestAnimationFrame(() => setTimeout(() => {
        if (signal.aborted) return;
        import('altcha').catch((err) => {
          console.warn('Failed to initialize verification widget:', err);
        });

        const labelLogoLink = () => {
          const root = altchaHost.shadowRoot || altchaHost;
          const logoLink = root.querySelector('a.altcha-logo');
          if (logoLink && !logoLink.getAttribute('aria-label')) {
            logoLink.setAttribute('aria-label', 'Altcha verification website');
            return true;
          }
          return Boolean(logoLink);
        };

        if (!labelLogoLink()) {
          const observer = new MutationObserver(() => {
            if (labelLogoLink()) observer.disconnect();
          });
          observer.observe(altchaHost, { childList: true, subtree: true });
          const disconnectTimer = setTimeout(() => observer.disconnect(), 4000);
          signal.addEventListener('abort', () => {
            clearTimeout(disconnectTimer);
            observer.disconnect();
          }, { once: true });
        }
      }, 0));
    }

    const contactForm = document.getElementById('contact-form');
    const submitBtn = document.getElementById('submit-btn');
    const formStatusMsg = document.getElementById('form-status-msg');
    const formErrorAlert = document.getElementById('form-error-alert');
    const successModal = document.getElementById('success-modal');
    const closeSuccessBtns = document.querySelectorAll('.close-success-btn');

    activeSuccessModal = successModal;
    activeCloseModalFn = () => {
      if (successModal) {
        successModal.classList.add('opacity-0', 'pointer-events-none');
        modalReturnFocus?.focus?.();
        modalReturnFocus = null;
      }
    };

    closeSuccessBtns.forEach((btn) => {
      btn?.addEventListener('click', activeCloseModalFn, { signal });
    });

    const showStatus = (msg, isError = false) => {
      if (formStatusMsg) {
        formStatusMsg.textContent = msg;
        formStatusMsg.className = `form-status${isError ? ' is-error' : ''}`;
      }
    };

    const showFormError = (msg) => {
      if (formErrorAlert) {
        formErrorAlert.textContent = msg;
        formErrorAlert.classList.remove('hidden');
        formErrorAlert.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'nearest' });
      } else {
        showStatus(msg, true);
      }
    };

    const clearFormError = () => {
      if (formErrorAlert) {
        formErrorAlert.textContent = '';
        formErrorAlert.classList.add('hidden');
      }
      showStatus('');
    };

    const resetAltcha = () => {
      const widget = contactForm?.querySelector('altcha-widget');
      if (widget && typeof widget.reset === 'function') {
        try {
          widget.reset();
        } catch (err) {
          console.warn('Altcha reset warning:', err);
        }
      }
    };

    if (contactForm && submitBtn) {
      const altchaWidget = contactForm.querySelector('altcha-widget');
      if (altchaWidget) {
        altchaWidget.addEventListener('statechange', (ev) => {
          const state = ev.detail?.state;
          if (state === 'expired') {
            resetAltcha();
            showFormError('The security challenge expired. Please verify again to continue.');
          } else if (state === 'error') {
            showFormError('Security challenge encountered a connection error. Please try again or email directly at panav.p@proton.me.');
          } else if (state === 'verified') {
            clearFormError();
          }
        }, { signal });
      }

      contactForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        clearFormError();

        const nameInput = contactForm.querySelector('input[name="name"]');
        const emailInput = contactForm.querySelector('input[name="email"]');
        const topicSelect = contactForm.querySelector('select[name="topic"]');
        const messageInput = contactForm.querySelector('textarea[name="message"]');
        const consentInput = contactForm.querySelector('input[name="consent"]');
        const honeypotVal = contactForm.querySelector('input[name="_honeypot"]')?.value || '';

        const nameVal = nameInput?.value?.trim() || '';
        const emailVal = emailInput?.value?.trim() || '';
        const topicVal = topicSelect?.value?.trim() || '';
        const messageVal = messageInput?.value?.trim() || '';
        const hasConsent = Boolean(consentInput?.checked);

        if (nameVal.length < 2) {
          showFormError('Please enter your name (at least 2 characters).');
          nameInput?.focus();
          return;
        }

        const emailRegex = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;
        if (!emailRegex.test(emailVal)) {
          showFormError('Please provide a valid email address.');
          emailInput?.focus();
          return;
        }

        if (messageVal.length < 5) {
          showFormError('Please write a message containing at least 5 characters.');
          messageInput?.focus();
          return;
        }

        if (!hasConsent) {
          showFormError('Please confirm the communication consent checkbox before submitting.');
          consentInput?.focus();
          return;
        }

        let altchaPayload = null;
        if (altchaWidget) {
          altchaPayload = altchaWidget.value;
          if (!altchaPayload) {
            const hiddenInput = contactForm.querySelector('input[name="altcha"]');
            if (hiddenInput) altchaPayload = hiddenInput.value;
          }
        }

        if (!altchaPayload) {
          showFormError('Please complete the verification checkbox before submitting.');
          return;
        }

        const btnTextSpan = submitBtn.querySelector('span');
        const originalBtnLabel = btnTextSpan?.textContent || 'Send Message';
        if (btnTextSpan) btnTextSpan.textContent = 'Sending...';
        submitBtn.disabled = true;
        showStatus('Verifying & sending...');

        const payload = {
          name: nameVal,
          email: emailVal,
          ...(topicVal ? { topic: topicVal } : {}),
          message: messageVal,
          consent: hasConsent,
          altcha: altchaPayload,
          _honeypot: honeypotVal
        };

        const fetchWithTimeout = async (url) => {
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 15000);
          try {
            return await fetch(url, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload),
              signal: controller.signal
            });
          } finally {
            clearTimeout(timeoutId);
          }
        };

        try {
          let response = await fetchWithTimeout('/.netlify/functions/submit');

          if (!response.ok && response.status === 404) {
            response = await fetchWithTimeout('/.netlify/functions/api/submit');
          }

          const data = await response.json().catch(() => ({}));

          if (!response.ok || !data.success) {
            resetAltcha();
            throw new Error(data.message || 'Server error occurred while sending your message.');
          }

          if (successModal) {
            modalReturnFocus = document.activeElement;
            successModal.classList.remove('opacity-0', 'pointer-events-none');
            const closeBtn = successModal.querySelector('.close-success-btn');
            closeBtn?.focus();
          }

          contactForm.querySelectorAll('input:not([type="hidden"]), textarea').forEach((el) => {
            if (el.type === 'checkbox') el.checked = false;
            else el.value = '';
          });

          showStatus('');
          resetAltcha();
        } catch (err) {
          const friendlyMessage = err?.name === 'AbortError'
            ? 'Request timed out. Please try again or email directly at panav.p@proton.me.'
            : (err?.message || 'Unable to send right now. You can also email directly at panav.p@proton.me.');
          console.error('Submission error:', err);
          resetAltcha();
          showStatus('');
          showFormError(friendlyMessage);
        } finally {
          if (btnTextSpan) btnTextSpan.textContent = originalBtnLabel;
          submitBtn.disabled = false;
        }
      }, { signal });
    }
  };

  // Yield a macrotask after initial shell listeners to keep initial main-thread task < 50ms
  let activeNavToken = 0;

  setTimeout(() => {
    if (activeNavToken === 0) mountPageFeatures({ syncNav: false });
  }, 0);

  // -------------------------------------------------------------
  // 9. APPLE-INSPIRED SMOOTH ROUTE TRANSITIONS (PERSISTENT NAV SHELL)
  // -------------------------------------------------------------

  const fetchRouteHtml = async (routeKey) => {
    if (prefetchedHtml.has(routeKey)) {
      const cached = await prefetchedHtml.get(routeKey);
      if (cached) return cached;
      prefetchedHtml.delete(routeKey);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    try {
      const res = await fetch(routeKey, { credentials: 'same-origin', signal: controller.signal });
      if (!res.ok) return null;
      const text = await res.text();
      if (text) prefetchedHtml.set(routeKey, Promise.resolve(text));
      return text;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };

  const softNavigate = async (targetUrl, { pushHistory = true } = {}) => {
    const navToken = ++activeNavToken;
    const routeKey = normalizePath(targetUrl.pathname) + targetUrl.search;
    const cameFromOverlay = isOverlayOpen;

    clearAllLoaders();

    const currentMain = document.getElementById('main-content');
    const footerEl = document.querySelector('footer');
    const htmlPromise = fetchRouteHtml(routeKey);

    let exitMainAnim = null;
    if (!cameFromOverlay && currentMain && typeof currentMain.animate === 'function') {
      const startMainOpacity = parseFloat(getComputedStyle(currentMain).opacity);
      const safeMainOp = Number.isNaN(startMainOpacity) ? 1 : startMainOpacity;
      currentMain.getAnimations().forEach((a) => a.cancel());
      exitMainAnim = currentMain.animate(
        [
          { opacity: safeMainOp, transform: 'translate3d(0, 0, 0)' },
          { opacity: 0, transform: 'translate3d(0, -10px, 0)' }
        ],
        { duration: 360, easing: 'cubic-bezier(0.65, 0, 0.35, 1)', fill: 'forwards' }
      );
    }

    let exitFooterAnim = null;
    if (!cameFromOverlay && footerEl && typeof footerEl.animate === 'function') {
      const startFooterOpacity = parseFloat(getComputedStyle(footerEl).opacity);
      const safeFooterOp = Number.isNaN(startFooterOpacity) ? 1 : startFooterOpacity;
      footerEl.getAnimations().forEach((a) => a.cancel());
      exitFooterAnim = footerEl.animate(
        [{ opacity: safeFooterOp }, { opacity: 0 }],
        { duration: 300, easing: 'cubic-bezier(0.65, 0, 0.35, 1)', fill: 'forwards' }
      );
    }

    const [htmlString] = await Promise.all([
      htmlPromise,
      exitMainAnim ? exitMainAnim.finished.catch(() => { }) : Promise.resolve(),
      exitFooterAnim ? exitFooterAnim.finished.catch(() => { }) : Promise.resolve()
    ]);

    if (navToken !== activeNavToken) return;

    const restoreFooterOnAbort = () => {
      footerEl?.getAnimations().forEach((a) => a.cancel());
      currentMain?.getAnimations().forEach((a) => a.cancel());
    };

    if (!htmlString) {
      restoreFooterOnAbort();
      if (cameFromOverlay) toggleNavOverlay(false, { restoreFocus: false, immediate: true });
      window.location.assign(targetUrl.href);
      return;
    }

    let parsedDoc = null;
    try {
      parsedDoc = new DOMParser().parseFromString(htmlString, 'text/html');
    } catch {
      restoreFooterOnAbort();
      if (cameFromOverlay) toggleNavOverlay(false, { restoreFocus: false, immediate: true });
      window.location.assign(targetUrl.href);
      return;
    }

    const nextMain = parsedDoc.getElementById('main-content');
    if (!nextMain || !currentMain) {
      restoreFooterOnAbort();
      if (cameFromOverlay) toggleNavOverlay(false, { restoreFocus: false, immediate: true });
      window.location.assign(targetUrl.href);
      return;
    }

    // Sync head metadata cleanly
    if (parsedDoc.title) document.title = parsedDoc.title;
    const syncMeta = (selector, attr = 'content') => {
      const nextVal = parsedDoc.querySelector(selector)?.getAttribute(attr);
      const currEl = document.querySelector(selector);
      if (nextVal && currEl) currEl.setAttribute(attr, nextVal);
    };
    syncMeta('meta[name="description"]');
    syncMeta('link[rel="canonical"]', 'href');
    syncMeta('meta[property="og:title"]');
    syncMeta('meta[property="og:description"]');
    syncMeta('meta[property="og:url"]');
    syncMeta('meta[name="twitter:title"]');
    syncMeta('meta[name="twitter:description"]');
    syncMeta('meta[name="twitter:url"]');

    if (pushHistory) {
      history.pushState({ url: targetUrl.href }, '', targetUrl.href);
    }

    const importedMain = document.importNode(nextMain, true);
    currentMain.replaceWith(importedMain);

    footerEl?.getAnimations().forEach((a) => a.cancel());

    syncScrollPos(0);
    handleScrollState();
    mountPageFeatures();

    if (cameFromOverlay) {
      toggleNavOverlay(false, { restoreFocus: false, preserveScroll: true });
      importedMain.setAttribute('tabindex', '-1');
      importedMain.focus({ preventScroll: true });
    }

    if (typeof importedMain.animate === 'function') {
      importedMain.animate(
        [
          { opacity: 0, transform: 'translate3d(0, 18px, 0)' },
          { opacity: 1, transform: 'translate3d(0, 0, 0)' }
        ],
        {
          duration: cameFromOverlay ? 640 : 680,
          delay: cameFromOverlay ? 70 : 0,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          fill: cameFromOverlay ? 'backwards' : 'none'
        }
      );
    }

    if (footerEl && typeof footerEl.animate === 'function') {
      footerEl.animate(
        [{ opacity: 0 }, { opacity: 1 }],
        {
          duration: 540,
          delay: cameFromOverlay ? 90 : 80,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          fill: 'backwards'
        }
      );
    }
  };

  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const anchor = e.target?.closest?.('a[href]');
    if (!anchor) return;
    const href = anchor.getAttribute('href');
    if (!href || href.startsWith('mailto:') || anchor.hasAttribute('download')) return;
    if (anchor.target && anchor.target !== '_self') return;

    let targetUrl;
    try {
      targetUrl = new URL(anchor.href, window.location.origin);
    } catch {
      return;
    }

    if (targetUrl.origin !== window.location.origin) return;
    if (targetUrl.pathname.startsWith('/.netlify/') || targetUrl.pathname.startsWith('/api/')) return;

    const targetPath = normalizePath(targetUrl.pathname);
    const currentPath = normalizePath(window.location.pathname);

    // Smooth in-page hash scrolling & close overlay if already on target page
    if (targetPath === currentPath && targetUrl.search === window.location.search) {
      if (isOverlayOpen) {
        e.preventDefault();
        toggleNavOverlay(false, { restoreFocus: !targetUrl.hash });
      }
      if (targetUrl.hash) {
        const targetEl = document.getElementById(targetUrl.hash.slice(1));
        if (targetEl) {
          e.preventDefault();
          const topY = Math.max(0, window.scrollY + targetEl.getBoundingClientRect().top - 88);
          glideScrollTo(topY);
          history.replaceState(null, '', targetUrl.href);
        }
      }
      return;
    }

    e.preventDefault();
    softNavigate(targetUrl, { pushHistory: true });
  });

  window.addEventListener('popstate', () => {
    const targetUrl = new URL(window.location.href);
    softNavigate(targetUrl, { pushHistory: false });
  });
});
