import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { portfolioData } from '../src/data/portfolio.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.join(__dirname, '..');

function esc(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function padNum(n) {
  return String(n).padStart(2, '0');
}

// -------------------------------------------------------------
// SCHEMA.ORG STRUCTURED DATA GRAPH GENERATOR (FACTUAL ONLY)
// -------------------------------------------------------------
function buildStructuredData(canonicalPath, pageTitle, pageDescription) {
  const info = portfolioData.personalInfo;
  const fullUrl = `https://panav.xyz${canonicalPath}`;

  const personNode = {
    '@type': 'Person',
    '@id': 'https://panav.xyz/#person',
    name: info.name,
    url: 'https://panav.xyz/',
    email: `mailto:${info.email}`,
    jobTitle: 'Computer Science Undergraduate & Applied ML Engineer',
    description: info.headline,
    address: {
      '@type': 'PostalAddress',
      addressCountry: 'IN'
    },
    affiliation: {
      '@type': 'CollegeOrUniversity',
      name: 'VIT-AP University'
    },
    knowsAbout: [
      'Applied Machine Learning',
      'Retrieval-Augmented Generation (RAG)',
      'Computer Vision',
      'Distributed Systems',
      'Remote Sensing & Geospatial Analysis',
      'Embedded Robotics',
      'Rust',
      'Python'
    ],
    award: [
      'Selected Fellow — Aspire Leaders Program Cohort 4 (Aspire Institute, Oct 2026)',
      'Summer Scholar — Amazon ML Summer School ’26 (135,000+ applicants, ~2.2% acceptance)',
      '1st Place Winner — SimVerse ’25 (Gravity Sandbox)',
      'Top 2% (23/1,290) — Microsoft Triwizardathon (SecureX)',
      'Top 5 Finalist — Radiothon ’26 (ClaimAgent)',
      'Double Finalist — IIT Bombay Techfest (Aarohan & AWS ImpactX)'
    ],
    sameAs: [
      ...portfolioData.socials.map(s => s.url),
      'https://panav-payappagoudar.github.io/'
    ]
  };

  const websiteNode = {
    '@type': 'WebSite',
    '@id': 'https://panav.xyz/#website',
    name: 'Panav Payappagoudar',
    url: 'https://panav.xyz/',
    author: { '@id': 'https://panav.xyz/#person' },
    publisher: { '@id': 'https://panav.xyz/#person' }
  };

  const graph = [websiteNode, personNode];

  if (canonicalPath === '/' || canonicalPath === '/about') {
    graph.push({
      '@type': 'ProfilePage',
      '@id': `${fullUrl}#webpage`,
      url: fullUrl,
      name: pageTitle,
      description: pageDescription,
      isPartOf: { '@id': 'https://panav.xyz/#website' },
      mainEntity: { '@id': 'https://panav.xyz/#person' }
    });
  } else if (canonicalPath === '/work') {
    graph.push({
      '@type': 'CollectionPage',
      '@id': `${fullUrl}#webpage`,
      url: fullUrl,
      name: pageTitle,
      description: pageDescription,
      isPartOf: { '@id': 'https://panav.xyz/#website' },
      author: { '@id': 'https://panav.xyz/#person' },
      mainEntity: {
        '@type': 'ItemList',
        itemListElement: portfolioData.projects.map((p, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          item: {
            '@type': p.repoUrl ? 'SoftwareSourceCode' : 'CreativeWork',
            name: p.title,
            description: p.description,
            url: `https://panav.xyz/work#${p.id}`,
            dateCreated: p.year,
            keywords: p.technologies.join(', '),
            author: { '@id': 'https://panav.xyz/#person' },
            ...(p.repoUrl ? { codeRepository: p.repoUrl, programmingLanguage: p.technologies.slice(0, 3) } : {})
          }
        }))
      }
    });
  } else if (canonicalPath === '/contact') {
    graph.push({
      '@type': 'ContactPage',
      '@id': `${fullUrl}#webpage`,
      url: fullUrl,
      name: pageTitle,
      description: pageDescription,
      isPartOf: { '@id': 'https://panav.xyz/#website' },
      mainEntity: { '@id': 'https://panav.xyz/#person' }
    });
  } else {
    graph.push({
      '@type': 'WebPage',
      '@id': `${fullUrl}#webpage`,
      url: fullUrl,
      name: pageTitle,
      description: pageDescription,
      isPartOf: { '@id': 'https://panav.xyz/#website' },
      about: { '@id': 'https://panav.xyz/#person' }
    });
  }

  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
}

// -------------------------------------------------------------
// GLOBAL HEAD TEMPLATE
// Note: Inline panav-theme script MUST remain byte-for-byte identical
// to preserve the SHA-256 CSP hash declared in netlify.toml.
// -------------------------------------------------------------
function renderHead(pageTitle, pageDescription, canonicalPath = '/', options = {}) {
  const { robots = 'index, follow', includeJsonLd = true, includeCanonical = true } = options;
  const jsonLd = includeJsonLd ? buildStructuredData(canonicalPath, pageTitle, pageDescription) : '';

  return `
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=5.0, viewport-fit=cover">
    <meta name="color-scheme" content="light dark">
    <meta name="theme-color" content="#F6F6F5">
    <meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
    <meta name="apple-mobile-web-app-title" content="Panav">
    <meta name="mobile-web-app-capable" content="yes">
    
    <title>${esc(pageTitle)}</title>
    <meta name="description" content="${esc(pageDescription)}">
    <meta name="author" content="${esc(portfolioData.personalInfo.name)}">
    <meta name="robots" content="${esc(robots)}">
    ${includeCanonical ? `<link rel="canonical" href="https://panav.xyz${canonicalPath}">` : ''}
    
    <link rel="icon" type="image/x-icon" href="/favicon.ico">
    <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">
    <link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">
    <link rel="apple-touch-icon" href="/apple-touch-icon.png">
    <link rel="manifest" href="/manifest.json">
    <link rel="alternate" type="text/markdown" href="/llms.txt" title="AI & LLM Context">
    <link rel="alternate" type="text/markdown" href="/llms-full.txt" title="Complete AI Context Reference">

    <!-- Open Graph -->
    <meta property="og:site_name" content="Panav Payappagoudar">
    <meta property="og:type" content="${canonicalPath === '/' || canonicalPath === '/about' ? 'profile' : 'website'}">
    <meta property="og:url" content="https://panav.xyz${canonicalPath}">
    <meta property="og:title" content="${esc(pageTitle)}">
    <meta property="og:description" content="${esc(pageDescription)}">
    <meta property="og:image" content="https://panav.xyz/og-image.png">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta property="og:image:alt" content="Panav Payappagoudar — Portfolio Preview">
    
    <!-- Twitter -->
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:url" content="https://panav.xyz${canonicalPath}">
    <meta name="twitter:title" content="${esc(pageTitle)}">
    <meta name="twitter:description" content="${esc(pageDescription)}">
    <meta name="twitter:image" content="https://panav.xyz/og-image.png">

    ${includeJsonLd ? `<script type="application/ld+json">${jsonLd}</script>` : ''}
    <script>(()=>{try{var s=localStorage.getItem('panav-theme'),d=matchMedia('(prefers-color-scheme:dark)').matches,t=s?s==='dark':d;if(t){document.documentElement.setAttribute('data-theme','dark');document.documentElement.style.colorScheme='dark';}}catch{}})();</script>
    <link rel="stylesheet" href="/src/index.css">
  `;
}

// -------------------------------------------------------------
// GLOBAL NAVIGATION TEMPLATE (PRIESTACY WORDMARK UNTOUCHED)
// -------------------------------------------------------------
function renderNav(activePage = 'home') {
  const navItems = [
    { id: 'home', label: 'Home', href: '/' },
    { id: 'work', label: 'Work', href: '/work' },
    { id: 'experience', label: 'Experience', href: '/experience' },
    { id: 'achievements', label: 'Achievements', href: '/achievements' },
    { id: 'about', label: 'About', href: '/about' },
    { id: 'contact', label: 'Contact', href: '/contact' }
  ];

  return `
    <div id="site-loader" class="site-loader" aria-hidden="true" role="status" aria-live="polite">
      <div class="site-loader-inner">
        <span class="site-loader-label">Panav Payappagoudar</span>
        <div class="site-loader-track" aria-hidden="true">
          <div class="site-loader-bar"></div>
        </div>
      </div>
    </div>

    <div id="page-progress-bar" class="page-progress-bar" aria-hidden="true"></div>

    <a href="#main-content" class="sr-only">Skip to content</a>

    <nav class="nav" id="main-nav" aria-label="Main Navigation">
      <a href="/" class="nav-brand" aria-label="Panav Payappagoudar Homepage">
        <span class="nav-wordmark">Panav Payappagoudar</span>
      </a>

      <div class="nav-controls">
        <button type="button" class="theme-toggle" id="theme-toggle" aria-label="Switch to dark mode" aria-pressed="false" title="Toggle dark mode">
          <svg class="theme-icon theme-icon-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>
          </svg>
          <svg class="theme-icon theme-icon-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="4"></circle>
            <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"></path>
          </svg>
        </button>

        <button type="button" class="nav-toggle" id="nav-toggle" aria-label="Open navigation menu" aria-expanded="false" aria-controls="nav-overlay">
          <span></span>
          <span></span>
          <span></span>
        </button>
      </div>
    </nav>

    <div id="nav-overlay" class="nav-overlay" role="dialog" aria-modal="true" aria-label="Site navigation" aria-hidden="true" inert>
      <nav class="nav-overlay-nav" aria-label="Primary pages">
        <ul class="nav-overlay-list">
          ${navItems.map(item => `
            <li class="nav-overlay-item">
              <a href="${item.href}" class="nav-overlay-link ${activePage === item.id ? 'active' : ''}"${activePage === item.id ? ' aria-current="page"' : ''}>
                <span>${item.label}</span>
              </a>
            </li>
          `).join('')}
        </ul>
      </nav>
    </div>
  `;
}

// -------------------------------------------------------------
// GLOBAL FOOTER TEMPLATE
// -------------------------------------------------------------
function renderFooter() {
  return `
    <footer class="site-footer">
      <div class="px-frame">
        <div class="footer-inner">
          <span>© 2024–${new Date().getFullYear()} Panav Payappagoudar</span>
          <div class="footer-links">
            <a href="/privacy.html" class="link-subtle">Privacy</a>
            <a href="/terms.html" class="link-subtle">Terms</a>
            <a href="https://github.com/Panav-Payappagoudar" target="_blank" rel="noopener noreferrer" class="link-subtle">GitHub ↗</a>
            <a href="https://linkedin.com/in/panav-payappagoudar" target="_blank" rel="noopener noreferrer" class="link-subtle">LinkedIn ↗</a>
            <a href="https://panav-payappagoudar.medium.com/" target="_blank" rel="noopener noreferrer" class="link-subtle">Medium ↗</a>
          </div>
        </div>
      </div>
    </footer>
  `;
}

// =============================================================
// 1. PAGE: HOME (/) — MONOLITH PERSONAL BRAND
// =============================================================
function generateHomePage() {
  const info = portfolioData.personalInfo;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  ${renderHead(
    'Panav Payappagoudar | Applied AI, Distributed Systems & Product Software',
    'Personal brand portfolio of Panav Payappagoudar — engineering applied AI, distributed systems, and reliable product software.',
    '/'
  )}
</head>
<body>
  ${renderNav('home')}

  <main id="main-content" class="hero-canvas">
    <div class="px-frame hero-inner">
      <div class="hero-body-block">
        <p class="kicker rise-1">
          <span class="hero-status-dot" aria-hidden="true"></span>
          <span>${esc(info.name)} · Software &amp; Applied AI</span>
        </p>

        <h1 class="hero-title rise-2">
          Applied AI, distributed systems, and product software.
        </h1>

        <p class="hero-sub rise-2">
          Partnering with founders, teams, and researchers to design and ship complex systems that hold up in production.
        </p>

        <div class="hero-actions rise-3">
          <a href="/contact" class="btn-primary">
            <span>Get in Touch</span>
            <span class="btn-arrow" aria-hidden="true">→</span>
          </a>
          <a href="/work" class="text-action">
            <span>Explore My Work</span>
          </a>
        </div>
      </div>
    </div>

    <div class="px-frame">
      <div class="hero-meta-strip rise-4">
        <div class="hero-meta-cell">
          <span class="micro-label">Focus</span>
          <span class="hero-meta-val">ML Pipelines · Distributed Systems · Full-Stack</span>
        </div>
        <div class="hero-meta-cell">
          <span class="micro-label">Based In</span>
          <span class="hero-meta-val">${esc(info.location || 'India')} · <span data-ist-clock>IST</span></span>
        </div>
        <div class="hero-meta-cell hero-meta-right">
          <span class="micro-label">Availability</span>
          <span class="hero-meta-val">Open for select engagements</span>
        </div>
      </div>
    </div>
  </main>

  ${renderFooter()}
  <script type="module" src="/src/main.js"></script>
</body>
</html>`;
}

// =============================================================
// 2. PAGE: WORK (/work)
// =============================================================
function generateWorkPage() {
  const projects = portfolioData.projects;
  const flagshipProjects = projects.filter(p => p.featured);
  const secondaryProjects = projects.filter(p => !p.featured);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  ${renderHead(
    'Projects & Engineering Work | Panav Payappagoudar',
    'Index of 12 software, applied machine learning, astrophysics simulation, remote sensing, and embedded robotics projects built by Panav Payappagoudar.',
    '/work'
  )}
</head>
<body>
  ${renderNav('work')}

  <main id="main-content" class="page-shell">
    <div class="px-frame">
      <header class="page-header">
        <p class="kicker">
          <span class="kicker-line" aria-hidden="true"></span>
          <span>Projects &amp; Builds</span>
        </p>
        <div class="page-header-grid">
          <h1 class="page-title">Work</h1>
          <p class="prose-lead">
            A curated index of 12 software, machine learning, security, and embedded systems projects spanning research prototypes, competition builds, and independent experiments.
          </p>
        </div>
      </header>

      <section class="work-section" aria-labelledby="flagship-heading">
        <div class="section-head">
          <div>
            <p class="micro-label">Selected Work</p>
            <h2 id="flagship-heading" class="section-title">Flagship Systems &amp; Architectures</h2>
          </div>
          <span class="micro-label tabular-nums">01 — ${padNum(flagshipProjects.length)}</span>
        </div>

        <div class="work-flagship-list">
          ${flagshipProjects.map((p, idx) => `
            <article id="${esc(p.id)}" class="work-entry">
              <div class="work-meta-bar">
                <div class="work-meta-left">
                  <span class="work-index">${padNum(idx + 1)}</span>
                  <span aria-hidden="true">/</span>
                  <span>${esc(p.category)}</span>
                  <span aria-hidden="true">·</span>
                  <span>${esc(p.year)}</span>
                  <span aria-hidden="true">·</span>
                  <span>${esc(p.status)}</span>
                </div>
                ${p.accolade ? `<span class="work-accolade">${esc(p.accolade)}</span>` : ''}
              </div>

              <div class="work-split">
                <div class="work-copy">
                  <div>
                    <h3 class="work-title">${esc(p.title)}</h3>
                    <p class="work-subtitle">${esc(p.subtitle)}</p>
                  </div>
                  <p class="prose-body">${esc(p.description)}</p>
                  <div class="work-tech">${p.technologies.map(t => esc(t)).join(' &nbsp;·&nbsp; ')}</div>
                </div>

                <div class="work-spec-panel">
                  <div class="micro-label work-spec-head">Technical Details</div>
                  <ul class="spec-list">
                    ${(p.specs || []).map(s => `
                      <li>
                        <span class="spec-dash" aria-hidden="true"></span>
                        <span>${esc(s)}</span>
                      </li>
                    `).join('')}
                  </ul>

                  <div class="work-links-row">
                    <div class="work-links-left">
                      ${p.repoUrl ? `<a href="${esc(p.repoUrl)}" target="_blank" rel="noopener noreferrer" class="text-action">GitHub ↗</a>` : ''}
                      ${p.liveUrl ? `<a href="${esc(p.liveUrl)}" target="_blank" rel="noopener noreferrer" class="text-action">Live Demo ↗</a>` : ''}
                    </div>
                    ${p.caseStudy ? `
                      <button type="button" class="case-study-toggle-btn text-action" data-target="case-${esc(p.id)}" aria-expanded="false" aria-controls="case-${esc(p.id)}">
                        <span>Case Study Details ↓</span>
                      </button>
                    ` : ''}
                  </div>
                </div>
              </div>

              ${p.caseStudy ? `
                <div id="case-${esc(p.id)}" class="case-study-drawer hidden">
                  <div class="drawer-grid">
                    <div class="drawer-cell">
                      <span class="micro-label tabular-nums">01 — Problem Context</span>
                      <p>${esc(p.caseStudy.context)}</p>
                    </div>
                    <div class="drawer-cell">
                      <span class="micro-label tabular-nums">02 — Implementation</span>
                      <p>${esc(p.caseStudy.approach)}</p>
                    </div>
                    <div class="drawer-cell">
                      <span class="micro-label tabular-nums">03 — Outcome</span>
                      <p>${esc(p.caseStudy.outcome)}</p>
                    </div>
                  </div>
                </div>
              ` : ''}
            </article>
          `).join('')}
        </div>
      </section>

      <section class="work-section" aria-labelledby="secondary-heading">
        <div class="section-head">
          <div>
            <p class="micro-label">Experiments &amp; Additional Builds</p>
            <h2 id="secondary-heading" class="section-title">Specialized Systems, Tooling &amp; Research Models</h2>
          </div>
          <span class="micro-label tabular-nums">${padNum(flagshipProjects.length + 1)} — ${padNum(projects.length)}</span>
        </div>

        <div class="work-secondary-grid">
          ${secondaryProjects.map((p, idx) => `
            <article id="${esc(p.id)}" class="work-secondary-card">
              <div class="work-card-top">
                <div class="work-meta-left">
                  <span class="work-index">${padNum(idx + flagshipProjects.length + 1)}</span>
                  <span aria-hidden="true">·</span>
                  <span>${esc(p.category)}</span>
                  <span aria-hidden="true">·</span>
                  <span>${esc(p.year)}</span>
                </div>
                <div>
                  <h3 class="work-card-title">${esc(p.title)}</h3>
                  <p class="work-subtitle">${esc(p.subtitle)}</p>
                </div>
                <p class="prose-body">${esc(p.description)}</p>
              </div>

              <div class="work-card-foot">
                <div class="work-tech">${p.technologies.map(t => esc(t)).join(' · ')}</div>
                ${p.repoUrl ? `<a href="${esc(p.repoUrl)}" target="_blank" rel="noopener noreferrer" class="text-action">GitHub ↗</a>` : ''}
              </div>
            </article>
          `).join('')}
        </div>
      </section>
    </div>
  </main>

  ${renderFooter()}
  <script type="module" src="/src/main.js"></script>
</body>
</html>`;
}

// =============================================================
// 3. PAGE: EXPERIENCE (/experience)
// =============================================================
function generateExperiencePage() {
  const experiences = portfolioData.experience;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  ${renderHead(
    'Experience & Research | Panav Payappagoudar',
    'Chronological record of academic research, open-source participation, internships, and technical tutoring by Panav Payappagoudar.',
    '/experience'
  )}
</head>
<body>
  ${renderNav('experience')}

  <main id="main-content" class="page-shell">
    <div class="px-frame">
      <header class="page-header">
        <p class="kicker">
          <span class="kicker-line" aria-hidden="true"></span>
          <span>Timeline</span>
        </p>
        <div class="page-header-grid">
          <h1 class="page-title">Experience</h1>
          <p class="prose-lead">
            A chronological record of academic research, open-source cohorts, internships, independent projects, and technical mentoring.
          </p>
        </div>
      </header>

      <div class="timeline-wrap" id="timeline-container">
        <svg class="timeline-svg" aria-hidden="true" preserveAspectRatio="none">
          <line class="timeline-track-line" x1="1" y1="0" x2="1" y2="100%" stroke="#E4E4E7" stroke-width="1"></line>
          <line id="timeline-progress-line" x1="1" y1="0" x2="1" y2="100%" stroke="#0B0B0C" stroke-width="1" style="stroke-dasharray: 1000; stroke-dashoffset: 0;"></line>
        </svg>

        ${experiences.map(e => {
    const [expKind, expState] = (e.type || '').split(' · ');
    return `
          <div class="timeline-item">
            <div class="timeline-dot" aria-hidden="true"></div>
            <div class="timeline-date-rail">${esc(e.period)}</div>
            <article class="timeline-entry">
              <div class="timeline-meta-inline">
                <strong>${esc(expKind || e.type)}</strong>
                ${expState ? `<span aria-hidden="true">·</span><span>${esc(expState)}</span>` : ''}
                <span class="timeline-date-mobile" aria-hidden="true">·</span>
                <span class="timeline-date-mobile tabular-nums">${esc(e.period)}</span>
              </div>
              <h2 class="timeline-role">${esc(e.role)}</h2>
              <div class="timeline-org">${esc(e.organization)}</div>
              <ul class="spec-list">
                ${e.highlights.map(h => `
                  <li>
                    <span class="spec-dash" aria-hidden="true"></span>
                    <span>${esc(h)}</span>
                  </li>
                `).join('')}
              </ul>
            </article>
          </div>
        `;
  }).join('')}
      </div>
    </div>
  </main>

  ${renderFooter()}
  <script type="module" src="/src/main.js"></script>
</body>
</html>`;
}

// =============================================================
// 4. PAGE: ACHIEVEMENTS (/achievements)
// =============================================================
function generateAchievementsPage() {
  const achievements = portfolioData.achievements;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  ${renderHead(
    'Achievements & Recognition | Panav Payappagoudar',
    'Verified hackathon results, open-source selections, and training programs earned by Panav Payappagoudar.',
    '/achievements'
  )}
</head>
<body>
  ${renderNav('achievements')}

  <main id="main-content" class="page-shell">
    <div class="px-frame">
      <header class="page-header">
        <p class="kicker">
          <span class="kicker-line" aria-hidden="true"></span>
          <span>Recognition &amp; Programs</span>
        </p>
        <div class="page-header-grid">
          <h1 class="page-title">Achievements</h1>
          <p class="prose-lead">
            Hackathon placements, competitive program selections, and technical milestones across undergraduate study.
          </p>
        </div>
      </header>

      <div class="ach-list">
        ${achievements.map((a, idx) => `
          <article class="ach-row">
            <span class="ach-num">${padNum(idx + 1)}</span>
            <span class="ach-date">${esc(a.date)}</span>
            <div class="ach-body">
              <h2 class="ach-title">${esc(a.title)}</h2>
              <div class="ach-org">${esc(a.org)}</div>
              <p class="ach-detail">${esc(a.detail)}</p>
            </div>
            <span class="ach-status ${a.status === 'Winner' ? 'is-winner' : ''}">${esc(a.status)}</span>
          </article>
        `).join('')}
      </div>
    </div>
  </main>

  ${renderFooter()}
  <script type="module" src="/src/main.js"></script>
</body>
</html>`;
}

// =============================================================
// 5. PAGE: ABOUT (/about)
// =============================================================
function generateAboutPage() {
  const about = portfolioData.personalInfo.about || {};
  const educationList = portfolioData.education || [];
  const capabilities = portfolioData.capabilities || [];

  return `<!DOCTYPE html>
<html lang="en">
<head>
  ${renderHead(
    'About Panav Payappagoudar',
    'Education at VIT-AP University, technical capabilities across applied ML and systems programming, and background of Panav Payappagoudar.',
    '/about'
  )}
</head>
<body>
  ${renderNav('about')}

  <main id="main-content" class="page-shell">
    <div class="px-frame">
      <header class="page-header">
        <p class="kicker">
          <span class="kicker-line" aria-hidden="true"></span>
          <span>Background</span>
        </p>
        <div class="page-header-grid">
          <h1 class="page-title">About</h1>
          <p class="prose-lead">
            Education, focus areas, and independent work.
          </p>
        </div>
      </header>

      <section class="about-section">
        <div class="about-split">
          <div>
            <h2 class="micro-label">Education</h2>
            <div class="edu-rail">
              ${educationList.map(edu => `
                <div class="edu-item">
                  <span class="micro-label tabular-nums">${esc(edu.period)}</span>
                  <div class="edu-school">${esc(edu.institution)}</div>
                  <div class="edu-degree">${esc(edu.degree)}</div>
                  ${edu.detail ? `<p class="prose-body">${esc(edu.detail)}</p>` : ''}
                </div>
              `).join('')}
            </div>
          </div>

          <div class="about-narrative">
            <p class="about-lead">${esc(about.lead)}</p>
            ${(about.paragraphs || []).map(p => `<p class="prose-body">${esc(p)}</p>`).join('')}
          </div>
        </div>
      </section>

      <section class="about-section" aria-labelledby="capabilities-heading">
        <div class="section-head">
          <div>
            <p class="micro-label">Technical Focus</p>
            <h2 id="capabilities-heading" class="section-title">Tools &amp; Areas of Work</h2>
          </div>
        </div>

        <div class="cap-table">
          ${capabilities.map(c => `
            <div class="cap-row">
              <div>
                <h3 class="cap-name">${esc(c.discipline)}</h3>
                <p class="cap-desc">${esc(c.description)}</p>
              </div>
              <div class="cap-skills">${c.skills.map(s => esc(s)).join(' &nbsp;·&nbsp; ')}</div>
            </div>
          `).join('')}
        </div>
      </section>

      <section class="about-section" aria-labelledby="beyond-heading">
        <div class="section-head">
          <div>
            <p class="micro-label">Side Projects &amp; Writing</p>
            <h2 id="beyond-heading" class="section-title">Outside Research</h2>
          </div>
        </div>

        <div class="beyond-grid">
          <div class="beyond-card">
            <div class="beyond-top">
              <div class="beyond-meta micro-label tabular-nums">
                <span>Independent Venture</span>
                <span>Oct 2025 – Present</span>
              </div>
              <h3 class="work-card-title">The Essentialist</h3>
              <p class="prose-body">Minimalist apparel storefront built around typography and engineering culture.</p>
            </div>
            <div>
              <a href="https://the-essentialist-2.creator-spring.com" target="_blank" rel="noopener noreferrer" class="text-action">Visit Storefront ↗</a>
            </div>
          </div>

          <div class="beyond-card">
            <div class="beyond-top">
              <div class="beyond-meta micro-label">
                <span>Technical Writing</span>
                <span>Medium &amp; GitHub Pages</span>
              </div>
              <h3 class="work-card-title">Notes &amp; Walkthroughs</h3>
              <p class="prose-body">Essays on applied ML experiments, Web3 security, and system builds.</p>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:0.5rem 1.5rem;">
              <a href="https://panav-payappagoudar.medium.com/" target="_blank" rel="noopener noreferrer" class="text-action">Read on Medium ↗</a>
              <a href="https://panav-payappagoudar.github.io/" target="_blank" rel="noopener noreferrer" class="text-action">GitHub Pages ↗</a>
            </div>
          </div>
        </div>
      </section>
    </div>
  </main>

  ${renderFooter()}
  <script type="module" src="/src/main.js"></script>
</body>
</html>`;
}

// =============================================================
// 6. PAGE: CONTACT (/contact)
// =============================================================
function generateContactPage() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  ${renderHead(
    'Contact Panav Payappagoudar',
    'Get in touch with Panav Payappagoudar via direct email, Cal.com, or the verified contact form for internships and engineering research.',
    '/contact'
  )}
</head>
<body>
  ${renderNav('contact')}

  <main id="main-content" class="page-shell">
    <div class="px-frame">
      <header class="page-header">
        <p class="kicker">
          <span class="kicker-line" aria-hidden="true"></span>
          <span>Get in Touch</span>
        </p>
        <div class="page-header-grid">
          <h1 class="page-title">Contact</h1>
          <p class="prose-lead">
            For professional enquiries, research collaborations, technical discussions and interesting opportunities, feel free to get in touch.
          </p>
        </div>
      </header>

      <div class="contact-grid">
        <div class="contact-left">
          <div>
            <span class="micro-label">Direct Email</span>
            <button type="button" id="copy-email-btn" class="copy-email-btn" title="Copy email address">
              <span id="copy-email-status" class="break-anywhere">${esc(portfolioData.personalInfo.email)}</span>
              <span class="copy-tag" aria-live="polite">
                <span class="copy-tag-inner">
                  <span class="copy-tag-label copy-tag-default">Copy</span>
                  <span class="copy-tag-label copy-tag-done" aria-hidden="true">Copied</span>
                </span>
              </span>
              <span class="sr-only">email address</span>
            </button>
          </div>

          <div class="info-ledger">
            <div class="info-row">
              <span class="micro-label">Availability</span>
              <span class="info-value">Open to internships, research collaborations &amp; technical discussions</span>
            </div>
            <div class="info-row">
              <span class="micro-label">Schedule a chat</span>
              <a href="https://cal.com/panav-payappagoudar/consulting" target="_blank" rel="noopener noreferrer" class="text-action">cal.com/panav-payappagoudar ↗</a>
            </div>
          </div>

          <div>
            <span class="micro-label" style="display:block;margin-bottom:0.65rem;">Profiles &amp; Writing</span>
            ${portfolioData.socials.map(s => `
              <div class="social-row">
                <span>${esc(s.name)}</span>
                <a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer" class="link-subtle" style="color:var(--ink);">${esc(s.handle)} ↗</a>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="contact-form-panel">
          <form id="contact-form" class="form-stack" novalidate>
            <div class="hidden" aria-hidden="true">
              <label>Leave blank: <input type="text" name="_honeypot" tabindex="-1" autocomplete="off" /></label>
            </div>

            <div class="form-two-col">
              <div class="field-group">
                <label for="form-name" class="micro-label">Name <span aria-hidden="true">*</span></label>
                <input type="text" id="form-name" name="name" required aria-required="true" autocomplete="name" class="field-input" placeholder="Your name" />
              </div>
              <div class="field-group">
                <label for="form-email" class="micro-label">Email <span aria-hidden="true">*</span></label>
                <input type="email" id="form-email" name="email" required aria-required="true" autocomplete="email" class="field-input" placeholder="you@example.com" />
              </div>
            </div>

            <div class="field-group">
              <label for="form-topic" class="micro-label">Topic</label>
              <select id="form-topic" name="topic" class="field-input">
                <option value="General Inquiry">General Inquiry</option>
                <option value="Internship / Engineering Role">Internship / Engineering Role</option>
                <option value="Research Collaboration">Research Collaboration</option>
                <option value="Project / Technical Question">Project / Technical Question</option>
              </select>
            </div>

            <div class="field-group">
              <label for="form-message" class="micro-label">Message <span aria-hidden="true">*</span></label>
              <textarea id="form-message" name="message" rows="6" required aria-required="true" class="field-input" placeholder="Share details regarding your inquiry, project, or question..."></textarea>
            </div>

            <div class="consent-box">
              <input type="checkbox" id="form-consent" name="consent" required aria-required="true" />
              <label for="form-consent">
                I voluntarily submit this information and acknowledge that it will be used solely to respond to my inquiry, in accordance with the <a href="/privacy.html">Privacy Policy</a>. <span aria-hidden="true">*</span>
              </label>
            </div>

            <div>
              <altcha-widget
                id="altcha-widget"
                challengeurl="/.netlify/functions/altcha"
                hidefooter="true"
                hidelogo="false"
                strings='{"label":"Verify you are human","verifying":"Verifying...","verified":"Verified"}'
              ></altcha-widget>
              <noscript>
                <p class="prose-body" style="margin-top:0.65rem;">JavaScript is required for proof-of-work verification. You can email directly at <a href="mailto:panav.p@proton.me" style="color:var(--ink);text-decoration:underline;">panav.p@proton.me</a>.</p>
              </noscript>
            </div>

            <div id="form-error-alert" class="form-error hidden" role="alert" aria-live="assertive"></div>

            <div class="form-actions">
              <button type="submit" id="submit-btn" class="btn-primary">
                <span>Send Message</span>
                <span class="btn-arrow" aria-hidden="true">→</span>
              </button>
              <span id="form-status-msg" class="form-status" aria-live="polite"></span>
            </div>
          </form>
        </div>
      </div>
    </div>

    <div id="success-modal" class="case-modal-overlay opacity-0 pointer-events-none" role="dialog" aria-modal="true" aria-labelledby="modal-success-title">
      <div class="case-modal-panel">
        <div class="modal-head">
          <span class="micro-label">Confirmation</span>
          <button type="button" class="close-success-btn modal-close-icon" aria-label="Close Notification">✕</button>
        </div>
        <h2 id="modal-success-title" class="section-title" style="margin-top:0;">Message Sent</h2>
        <p class="prose-body">
          Thank you for reaching out. Your message has been verified and sent. I will get back to you soon.
        </p>
        <button type="button" class="close-success-btn btn-primary" style="width:100%;">Close</button>
      </div>
    </div>
  </main>

  ${renderFooter()}
  <script type="module" src="/src/main.js"></script>
</body>
</html>`;
}

// =============================================================
// 7. LEGAL & ERROR PAGES
// =============================================================
function generatePrivacyPage() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  ${renderHead(
    'Privacy Policy | Panav Payappagoudar',
    'Privacy Policy for panav.xyz describing contact form handling, ALTCHA proof-of-work verification, third-party hosting, and user rights.',
    '/privacy.html',
    { includeJsonLd: false }
  )}
</head>
<body>
  ${renderNav('privacy')}

  <main id="main-content" class="page-shell">
    <div class="px-frame">
      <div class="prose-wrap">
        <header class="page-header">
          <p class="kicker">
            <span class="kicker-line" aria-hidden="true"></span>
            <span>Legal &amp; Governance</span>
          </p>
          <h1 class="page-title">Privacy Policy</h1>
          <p class="micro-label tabular-nums">Last updated: November 2026</p>
        </header>

        <article class="prose-custom">
          <p>Panav Payappagoudar operates this personal portfolio website (the "Service"). This Privacy Policy explains what information is collected when you use the website, how it is handled, and the choices available to you.</p>
          
          <p>It is written with reference to general data-handling transparency principles under applicable frameworks — including India’s Information Technology (Reasonable Security Practices and Procedures and Sensitive Personal Data or Information) Rules, 2011 and Digital Personal Data Protection Act, 2023, as well as GDPR and CCPA principles where relevant — while reflecting that this is a personal, non-commercial portfolio website.</p>

          <h2>1. Information Collected &amp; Technical Logs</h2>
          <p>Information processed when you visit or use the website falls into three narrow categories:</p>
          <ul>
            <li><strong>Contact Form Submissions:</strong> When you submit the contact form, you provide your <strong>Name</strong>, <strong>Email Address</strong>, optional <strong>Topic</strong>, <strong>Message Content</strong>, and affirmative communication consent so I can identify and reply to your inquiry (an invisible honeypot field is also present strictly to filter automated spam).</li>
            <li><strong>Security &amp; Abuse-Prevention Telemetry:</strong> When interacting with the contact verification or submission endpoints, the backend serverless functions read the request IP address for rate limiting, record redacted diagnostic logs on validation or delivery errors (storing only a partial IP prefix, timestamp, and error code — never message contents), and include the sender's IP address in the notification email sent to my inbox.</li>
            <li><strong>Infrastructure &amp; Self-Hosted Assets:</strong> Netlify (the hosting provider) may process standard HTTP request metadata (such as IP address, user-agent, and path) in edge and serverless access logs. All typography font files are self-hosted with the website, so browsing pages does not generate third-party font CDN requests.</li>
          </ul>

          <h2>2. Cookies, Local Storage &amp; Analytics</h2>
          <p>Based on the current implementation, this website does not load third-party analytics services, advertising pixels, or cross-site tracking scripts, and does not write tracking cookies or <code>sessionStorage</code> entries. If you toggle light or dark mode, the interface stores a single preference key (<code>panav-theme</code>) locally in your browser's <code>localStorage</code> purely to remember your display theme across visits. A minimal legacy service worker script (<code>/sw.js</code>) only clears obsolete caches and unregisters older registrations.</p>

          <h2>3. Proof-of-Work Verification (ALTCHA)</h2>
          <p>To prevent automated spam on the contact form without tracking cookies or image puzzles, the site uses <strong>ALTCHA</strong>, an open-source cryptographic proof-of-work mechanism. Verification spans both client and server:</p>
          <ul>
            <li><strong>Client-Side Computation:</strong> Your browser requests a short-lived challenge token from <code>/.netlify/functions/altcha</code> and computes a SHA-256 proof-of-work solution locally in memory.</li>
            <li><strong>Server-Side Validation:</strong> When the form is submitted, <code>/.netlify/functions/submit</code> checks the challenge signature with a server-side HMAC key, verifies expiration (10-minute validity window), and persists a cryptographic hash of used challenge tokens across ephemeral function memory and Netlify Blobs anti-replay storage so solutions cannot be reused.</li>
          </ul>

          <h2>4. Hosting &amp; Email Transmission</h2>
          <p>Contact submissions are processed by third-party infrastructure providers strictly to deliver your message: <strong>Netlify</strong> executes the serverless validation function, <strong>Gmail SMTP</strong> (via Nodemailer over TLS) dispatches the notification email to my inbox and an automated confirmation copy to your submitted email address, and <strong>Proton Mail</strong> receives the delivered correspondence at <a href="mailto:panav.p@proton.me">panav.p@proton.me</a>. Each provider handles data under its respective security and retention practices. Personal information is never sold, rented, or distributed for marketing or brokerage.</p>

          <h2>5. Data Retention &amp; Deletion Requests</h2>
          <p>This website maintains no application database. Rate-limit counters and hashed anti-replay keys expire automatically after short validity windows. Messages delivered to my email inbox are retained only as long as reasonably necessary to maintain correspondence. Automated deletion is not implemented; however, you may request manual deletion of prior messages at any time by emailing <a href="mailto:panav.p@proton.me">panav.p@proton.me</a>.</p>

          <h2>6. Contact Information</h2>
          <p>For questions about this policy or to request removal of a previous email inquiry, contact:</p>
          <p>
            Panav Payappagoudar<br>
            VIT-AP University, Andhra Pradesh, India<br>
            Email: <a href="mailto:panav.p@proton.me">panav.p@proton.me</a>
          </p>
        </article>
      </div>
    </div>
  </main>

  ${renderFooter()}
  <script type="module" src="/src/main.js"></script>
</body>
</html>`;
}

function generateTermsPage() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  ${renderHead(
    'Terms and Conditions | Panav Payappagoudar',
    'Terms and Conditions governing use of panav.xyz, personal portfolio website of Panav Payappagoudar.',
    '/terms.html',
    { includeJsonLd: false }
  )}
</head>
<body>
  ${renderNav('terms')}

  <main id="main-content" class="page-shell">
    <div class="px-frame">
      <div class="prose-wrap">
        <header class="page-header">
          <p class="kicker">
            <span class="kicker-line" aria-hidden="true"></span>
            <span>Legal &amp; Governance</span>
          </p>
          <h1 class="page-title">Terms and Conditions</h1>
          <p class="micro-label tabular-nums">Last updated: November 2026</p>
        </header>

        <article class="prose-custom">
          <p>Welcome to <strong>panav.xyz</strong>. By accessing or using this website, you agree to the following basic Terms and Conditions.</p>

          <h2>1. Purpose of the Website</h2>
          <p>This website presents the personal software portfolio, academic coursework and research notes, background, and contact details of Panav Payappagoudar for informational and professional communication purposes.</p>

          <h2>2. Intellectual Property &amp; Open-Source Licenses</h2>
          <p>Original site copy, project write-ups, and custom layout code authored for this site remain the property of Panav Payappagoudar unless noted otherwise. Third-party open-source packages and tools used in building or powering the site (such as Vite, Tailwind CSS, ALTCHA, Nodemailer, and Zod), as well as any external repositories linked from this portfolio, remain governed by their respective third-party or open-source licenses (such as MIT, Apache 2.0, or GPL).</p>

          <h2>3. Acceptable Use</h2>
          <p>Ordinary lawful browsing, academic or recruiter review, and reasonable automated indexing permitted by <code>/robots.txt</code> are welcome. When using the website or its serverless endpoints, you agree not to:</p>
          <ul>
            <li>Attempt to disrupt availability, exhaust server quotas, or conduct denial-of-service attacks against the site or its Netlify Functions.</li>
            <li>Attempt to bypass, replay, or exploit the ALTCHA proof-of-work verification workflow.</li>
            <li>Submit automated spam, malicious payloads, or abusive content through the contact form.</li>
          </ul>

          <h2>4. Disclaimer of Warranties</h2>
          <p>This website and all linked demos or project descriptions are provided on an "as is" and "as available" basis without warranties of any kind. Continuous availability or error-free operation is not guaranteed.</p>

          <h2>5. Governing Law</h2>
          <p>These terms are governed by and construed in accordance with the laws of India, without regard to conflict-of-law principles.</p>

          <h2>6. Contact</h2>
          <p>For questions regarding these terms, contact:</p>
          <p>
            Panav Payappagoudar<br>
            VIT-AP University, Andhra Pradesh, India<br>
            Email: <a href="mailto:panav.p@proton.me">panav.p@proton.me</a>
          </p>
        </article>
      </div>
    </div>
  </main>

  ${renderFooter()}
  <script type="module" src="/src/main.js"></script>
</body>
</html>`;
}

function generate404Page() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  ${renderHead(
    '404 — Page Not Found | Panav Payappagoudar',
    'The requested page could not be found. Return to Panav Payappagoudar’s portfolio.',
    '/404.html',
    { robots: 'noindex, nofollow', includeJsonLd: false, includeCanonical: false }
  )}
</head>
<body>
  ${renderNav('404')}

  <main id="main-content" class="notfound-wrap">
    <div class="px-frame">
      <div class="notfound-inner">
        <p class="kicker tabular-nums">
          <span class="kicker-line" aria-hidden="true"></span>
          <span>404 · Page Not Found</span>
        </p>
        <h1 class="page-title">This page could not be located.</h1>
        <p class="prose-lead">The page you requested may have moved, been renamed, or does not exist.</p>
        <div class="hero-actions" style="padding-top:1rem;border-top:1px solid var(--rule);">
          <a href="/" class="btn-primary">
            <span>Return Home</span>
            <span class="btn-arrow" aria-hidden="true">→</span>
          </a>
          <a href="/work" class="text-action">Explore Work</a>
          <a href="/contact" class="text-action">Contact</a>
        </div>
      </div>
    </div>
  </main>

  ${renderFooter()}
  <script type="module" src="/src/main.js"></script>
</body>
</html>`;
}

// -------------------------------------------------------------
// EXECUTE GENERATION
// -------------------------------------------------------------
fs.writeFileSync(path.join(rootDir, 'index.html'), generateHomePage(), 'utf8');
console.log('[SUCCESS] index.html generated');

for (const [dir, html] of [
  ['work', generateWorkPage()],
  ['experience', generateExperiencePage()],
  ['achievements', generateAchievementsPage()],
  ['about', generateAboutPage()],
  ['contact', generateContactPage()]
]) {
  fs.mkdirSync(path.join(rootDir, dir), { recursive: true });
  fs.writeFileSync(path.join(rootDir, dir, 'index.html'), html, 'utf8');
  console.log(`[SUCCESS] ${dir}/index.html generated`);
}

fs.writeFileSync(path.join(rootDir, 'privacy.html'), generatePrivacyPage(), 'utf8');
fs.writeFileSync(path.join(rootDir, 'terms.html'), generateTermsPage(), 'utf8');
fs.writeFileSync(path.join(rootDir, '404.html'), generate404Page(), 'utf8');
console.log('[SUCCESS] privacy.html, terms.html, & 404.html generated');
