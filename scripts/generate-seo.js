import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';
import { portfolioData } from '../src/data/portfolio.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.join(__dirname, '..');
const publicDir = path.join(rootDir, 'public');

if (!fs.existsSync(publicDir)) {
  fs.mkdirSync(publicDir, { recursive: true });
}

function getLastModDate(relativePaths) {
  const candidates = Array.isArray(relativePaths) ? relativePaths : [relativePaths];
  let latestMs = 0;

  for (const rel of candidates) {
    const abs = path.join(rootDir, rel);
    if (fs.existsSync(abs)) {
      const mtimeMs = fs.statSync(abs).mtimeMs;
      if (mtimeMs > latestMs) latestMs = mtimeMs;
    }
    try {
      const gitDate = execSync(`git log -1 --format=%cI -- "${rel}"`, {
        cwd: rootDir,
        stdio: ['ignore', 'pipe', 'ignore']
      }).toString().trim();
      if (gitDate) {
        const parsed = Date.parse(gitDate);
        if (!Number.isNaN(parsed) && parsed > latestMs) {
          latestMs = parsed;
        }
      }
    } catch {
      // Fall back to filesystem mtime when git history is unavailable
    }
  }

  return new Date(latestMs || Date.now()).toISOString().split('T')[0];
}

const BLOG_URL = 'https://panav-payappagoudar.github.io/';
const portfolioMod = getLastModDate(['src/data/portfolio.js', 'scripts/generate-site.js']);
const privacyMod = getLastModDate('privacy.html');
const termsMod = getLastModDate('terms.html');

// -------------------------------------------------------------
// 1. robots.txt (Search & Retrieval vs Model Training Distinction)
// -------------------------------------------------------------
const robotsTxt = `# =============================================================
# robots.txt for https://panav.xyz/
# Policy: Permit search engines and user-initiated retrieval crawlers.
#         Restrict dedicated generative AI model-training crawlers.
# Limitation: robots.txt states crawler preferences for compliant bots;
#             it does not technically enforce blocking on non-compliant scrapers.
# =============================================================

# Traditional Search Crawlers (Search Indexing)
User-agent: Googlebot
Allow: /
Disallow: /api/
Disallow: /.netlify/

User-agent: Bingbot
Allow: /
Disallow: /api/
Disallow: /.netlify/

User-agent: Applebot
Allow: /
Disallow: /api/
Disallow: /.netlify/

# AI Search Discovery & User-Requested Retrieval Crawlers (Allowed)
User-agent: OAI-SearchBot
Allow: /
Disallow: /api/
Disallow: /.netlify/

User-agent: ChatGPT-User
Allow: /
Disallow: /api/
Disallow: /.netlify/

User-agent: Claude-SearchBot
Allow: /
Disallow: /api/
Disallow: /.netlify/

User-agent: Claude-User
Allow: /
Disallow: /api/
Disallow: /.netlify/

User-agent: PerplexityBot
Allow: /
Disallow: /api/
Disallow: /.netlify/

User-agent: Perplexity-User
Allow: /
Disallow: /api/
Disallow: /.netlify/

User-agent: DuckAssistBot
Allow: /
Disallow: /api/
Disallow: /.netlify/

User-agent: MistralAI-User
Allow: /
Disallow: /api/
Disallow: /.netlify/

User-agent: YouBot
Allow: /
Disallow: /api/
Disallow: /.netlify/

# Dedicated AI Model-Training & Bulk Dataset Crawlers (Restricted)
User-agent: GPTBot
Disallow: /

User-agent: Google-Extended
Disallow: /

User-agent: ClaudeBot
Disallow: /

User-agent: anthropic-ai
Disallow: /

User-agent: CCBot
Disallow: /

User-agent: Applebot-Extended
Disallow: /

User-agent: Bytespider
Disallow: /

User-agent: meta-externalagent
Disallow: /

User-agent: cohere-ai
Disallow: /

# Default rule for general compliant crawlers
User-agent: *
Allow: /
Disallow: /api/
Disallow: /.netlify/

# Machine-Readable Discovery References (GEO / ARD)
# Summary guide: https://panav.xyz/llms.txt
# Complete reference: https://panav.xyz/llms-full.txt
# Agentic Resource Discovery: https://panav.xyz/.well-known/ard.json
Sitemap: https://panav.xyz/sitemap.xml
`;

fs.writeFileSync(path.join(publicDir, 'robots.txt'), robotsTxt, 'utf8');
console.log('[SUCCESS] robots.txt generated');

// -------------------------------------------------------------
// 2. sitemap.xml (Canonical Public URLs with Real Lastmod Dates)
// -------------------------------------------------------------
const urls = [
  { loc: 'https://panav.xyz/', lastmod: portfolioMod, changefreq: 'weekly', priority: '1.0' },
  { loc: 'https://panav.xyz/work', lastmod: portfolioMod, changefreq: 'weekly', priority: '0.9' },
  { loc: 'https://panav.xyz/experience', lastmod: portfolioMod, changefreq: 'monthly', priority: '0.8' },
  { loc: 'https://panav.xyz/achievements', lastmod: portfolioMod, changefreq: 'monthly', priority: '0.8' },
  { loc: 'https://panav.xyz/about', lastmod: portfolioMod, changefreq: 'monthly', priority: '0.8' },
  { loc: 'https://panav.xyz/contact', lastmod: portfolioMod, changefreq: 'monthly', priority: '0.7' },
  { loc: 'https://panav.xyz/privacy.html', lastmod: privacyMod, changefreq: 'monthly', priority: '0.3' },
  { loc: 'https://panav.xyz/terms.html', lastmod: termsMod, changefreq: 'monthly', priority: '0.3' }
];

const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `  <url>
    <loc>${u.loc}</loc>
    <lastmod>${u.lastmod}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`).join('\n')}
</urlset>
`;

fs.writeFileSync(path.join(publicDir, 'sitemap.xml'), sitemapXml, 'utf8');
console.log('[SUCCESS] sitemap.xml generated');

// -------------------------------------------------------------
// 3. Concise llms.txt (GEO / AI Retrieval Navigation Guide)
// Note: Kept concise (< 4,000 bytes) for audit-site.js and fast LLM ingestion.
// -------------------------------------------------------------
const featured = portfolioData.projects.filter(p => p.featured);
const llmsTxt = `# Panav Payappagoudar

> Official portfolio of Panav Payappagoudar (panav.xyz) — Computer Science and Engineering undergraduate at VIT-AP University (2024–2028) building applied AI pipelines, distributed systems, computer vision workflows, and embedded robotics.

- **Canonical URL**: https://panav.xyz/
- **Location**: India
- **Institution**: ${portfolioData.personalInfo.institution} (B.Tech CSE, 2024–2028)
- **Email**: ${portfolioData.personalInfo.email}
- **Last Updated**: ${portfolioMod}
- **Complete Markdown Reference**: https://panav.xyz/llms-full.txt
- **Discovery Manifest**: https://panav.xyz/.well-known/ard.json

## Key Verified Facts

- Selected Fellow, Aspire Leaders Program — Cohort 4 (Aspire Institute, founded at Harvard University, Oct 2026).
- Summer Scholar, Amazon ML Summer School ’26 (selected from 135,000+ applicants, ~2.2% acceptance rate).
- Hackathon record: 1× Winner (SimVerse ’25 — Gravity Sandbox), 2× Runner-up, 11× Finalist; Top 2% (23/1,290) at Microsoft Triwizardathon (SecureX); Top 5 at Radiothon ’26 (ClaimAgent); IIT Bombay Techfest Double Finalist.
- Open-source contributor for GirlScript Summer of Code (GSSoC ’25 & ’26).
- Publishes technical writing on Medium and mirrors articles on GitHub Pages (${BLOG_URL}).

## Site Sections

- [Home](https://panav.xyz/): Positioning across applied AI, distributed systems, and product software.
- [Work](https://panav.xyz/work): All ${portfolioData.projects.length} software, ML, GIS, security, and robotics projects.
- [Experience](https://panav.xyz/experience): ${portfolioData.experience.length} fellowships, research roles, internships, and mentorship entries.
- [Achievements](https://panav.xyz/achievements): ${portfolioData.achievements.length} verified recognitions and program selections.
- [About](https://panav.xyz/about): Education, technical capabilities, The Essentialist, and technical writing.
- [Contact](https://panav.xyz/contact): Direct email, Cal.com consultation link, profiles, and verified inquiry form.

## Flagship Projects

${featured.map(p => `- [${p.title}](https://panav.xyz/work#${p.id}): ${p.subtitle}${p.accolade ? ` (${p.accolade})` : ''}.`).join('\n')}

## Verified Profiles

${portfolioData.socials.map(s => `- [${s.name}](${s.url}): ${s.handle}`).join('\n')}
- [Technical Writing (GitHub Pages)](${BLOG_URL}): panav-payappagoudar.github.io
`;

fs.writeFileSync(path.join(publicDir, 'llms.txt'), llmsTxt, 'utf8');
console.log('[SUCCESS] llms.txt generated');

// -------------------------------------------------------------
// 4. Detailed llms-full.txt (Complete GEO Knowledge Base)
// -------------------------------------------------------------
const llmsFullTxt = `# Panav Payappagoudar — Complete Portfolio Reference

> Canonical Source: https://panav.xyz/
> Concise Index: https://panav.xyz/llms.txt
> Last Updated: ${portfolioMod}

## Entity Summary & Disambiguation

- **Full Name**: ${portfolioData.personalInfo.name}
- **Domain**: https://panav.xyz/
- **Role / Program**: ${portfolioData.personalInfo.title}
- **Core Areas**: Applied AI, RAG pipelines, computer vision, distributed systems, geospatial remote sensing, Rust systems experiments, embedded robotics, and full-stack engineering.
- **Summary**: ${portfolioData.personalInfo.subline}
- **Location**: ${portfolioData.personalInfo.location}
- **Direct Email**: ${portfolioData.personalInfo.email}
- **Consultation Booking**: ${portfolioData.personalInfo.calendar}
- **Technical Writing**: Medium (${portfolioData.personalInfo.medium}) and GitHub Pages (${BLOG_URL}).

## Quick Reference Q&A

- **Who is Panav Payappagoudar?**
  A Computer Science and Engineering undergraduate at VIT-AP University (2024–2028) building applied ML pipelines, distributed systems, simulation engines, and embedded robotics.
- **What fellowships and competitive selections has Panav earned?**
  Selected Fellow for the Aspire Leaders Program — Cohort 4 (Aspire Institute, founded at Harvard University, Oct 2026); Summer Scholar at Amazon ML Summer School ’26 (selected from 135,000+ applicants, ~2.2% acceptance rate); selected contributor for GSSoC ’25 & ’26.
- **What is Panav's verified hackathon record?**
  1× Winner (1st Place at SimVerse ’25 for Gravity Sandbox), 2× Runner-up, and 11× Finalist across collegiate and national events — including Top 2% (23/1,290) at Microsoft Triwizardathon (SecureX), Top 5 at Radiothon ’26 (ClaimAgent), Matrix Hackathon Top 10, and IIT Bombay Techfest Double Finalist (Aarohan & AWS ImpactX).
- **Where does Panav publish technical writing?**
  Exclusively on Medium (${portfolioData.personalInfo.medium}) and mirrored on GitHub Pages (${BLOG_URL}).
- **How can I contact or work with Panav?**
  Email ${portfolioData.personalInfo.email}, book a slot via ${portfolioData.personalInfo.calendar}, or submit an inquiry at https://panav.xyz/contact.

## Background & Education

${portfolioData.education.map(e => `- **${e.institution}** — ${e.degree} (${e.period})${e.detail ? `: ${e.detail}` : ''}`).join('\n')}

${portfolioData.personalInfo.about.lead}
${portfolioData.personalInfo.about.paragraphs.join('\n\n')}

## Technical Capabilities

${portfolioData.capabilities.map(c => `- **${c.discipline}**: ${c.skills.join(', ')} — ${c.description}`).join('\n')}

## Projects (${portfolioData.projects.length} Builds)

${portfolioData.projects.map(p => `### ${p.title} (${p.year}) — ${p.subtitle}
- **URL**: https://panav.xyz/work#${p.id}
- **Category**: ${p.category}
- **Status**: ${p.status}${p.accolade ? `\n- **Recognition**: ${p.accolade}` : ''}
- **Technologies**: ${p.technologies.join(', ')}${p.repoUrl ? `\n- **GitHub Repository**: ${p.repoUrl}` : ''}${p.liveUrl ? `\n- **Live Deployment**: ${p.liveUrl}` : ''}
- **Overview**: ${p.description}
${(p.specs || []).length ? `- **Technical Highlights**:\n${p.specs.map(s => `  - ${s}`).join('\n')}` : ''}${p.caseStudy ? `\n- **Context**: ${p.caseStudy.context}\n- **Approach**: ${p.caseStudy.approach}\n- **Outcome**: ${p.caseStudy.outcome}` : ''}
`).join('\n')}

## Experience (${portfolioData.experience.length} Entries)

${portfolioData.experience.map(e => `### ${e.role} — ${e.organization} (${e.period})
- **Type**: ${e.type}
${e.highlights.map(h => `- ${h}`).join('\n')}
`).join('\n')}

## Achievements (${portfolioData.achievements.length} Entries)

${portfolioData.achievements.map(a => `### ${a.title} (${a.date})
- **Organization**: ${a.org}
- **Status**: ${a.status}
- **Detail**: ${a.detail}
`).join('\n')}

## Verified Public Profiles

${portfolioData.socials.map(s => `- **${s.name}**: ${s.url}`).join('\n')}
- **GitHub Pages (Writing)**: ${BLOG_URL}
`;

fs.writeFileSync(path.join(publicDir, 'llms-full.txt'), llmsFullTxt, 'utf8');
console.log('[SUCCESS] llms-full.txt generated');

// -------------------------------------------------------------
// 5. Agentic Resource Discovery Manifest (/.well-known/ard.json)
// -------------------------------------------------------------
const wellKnownDir = path.join(publicDir, '.well-known');
if (!fs.existsSync(wellKnownDir)) {
  fs.mkdirSync(wellKnownDir, { recursive: true });
}

const ardManifest = {
  specVersion: '0.91',
  host: {
    displayName: 'Panav Payappagoudar',
    identifier: 'panav.xyz'
  },
  entries: [
    {
      identifier: 'urn:air:panav.xyz:profile:portfolio',
      displayName: 'Panav Payappagoudar — Portfolio',
      type: 'text/html',
      url: 'https://panav.xyz/',
      description: 'Personal portfolio of Panav Payappagoudar covering applied AI, distributed systems, product software, computer science education at VIT-AP University, and embedded robotics.',
      representativeQueries: [
        'Who is Panav Payappagoudar?',
        'What is Panav Payappagoudar studying and building?',
        'Where can I contact or hire Panav Payappagoudar?',
        'Where are Panav Payappagoudar’s GitHub, LinkedIn, LeetCode, and writing?'
      ],
      trustManifest: {
        identity: 'panav.xyz',
        contact: `mailto:${portfolioData.personalInfo.email}`
      }
    },
    {
      identifier: 'urn:air:panav.xyz:docs:llms-txt',
      displayName: 'AI Portfolio Navigation Guide (llms.txt)',
      type: 'text/markdown',
      url: 'https://panav.xyz/llms.txt',
      description: 'Concise machine-readable summary, verified facts, flagship project anchors, and canonical URL directory for panav.xyz.',
      representativeQueries: [
        'Overview of sections and verified facts on panav.xyz',
        'Verified public profiles for Panav Payappagoudar',
        'Panav Payappagoudar Aspire Leaders Program and Amazon ML Summer School'
      ],
      trustManifest: {
        identity: 'panav.xyz',
        contact: `mailto:${portfolioData.personalInfo.email}`
      }
    },
    {
      identifier: 'urn:air:panav.xyz:docs:llms-full',
      displayName: 'Complete Technical Portfolio Reference (llms-full.txt)',
      type: 'text/markdown',
      url: 'https://panav.xyz/llms-full.txt',
      description: `Structured markdown catalog of all ${portfolioData.projects.length} projects, ${portfolioData.experience.length} experience entries, ${portfolioData.achievements.length} achievements, education, technical skills, and quick-reference Q&A.`,
      representativeQueries: [
        'What projects has Panav Payappagoudar built?',
        'What fellowships, experience, and hackathons does Panav Payappagoudar have?',
        'What technologies does Panav Payappagoudar work with?'
      ],
      trustManifest: {
        identity: 'panav.xyz',
        contact: `mailto:${portfolioData.personalInfo.email}`
      }
    }
  ]
};

fs.writeFileSync(path.join(wellKnownDir, 'ard.json'), JSON.stringify(ardManifest, null, 2) + '\n', 'utf8');
console.log('[SUCCESS] .well-known/ard.json generated');

// -------------------------------------------------------------
// 6. Generate humans.txt from single-source portfolioData
// -------------------------------------------------------------
const humansTxt = `/* TEAM */
Name: ${portfolioData.personalInfo.name}
Role: ${portfolioData.personalInfo.title}
Contact: ${portfolioData.personalInfo.email.replace('@', ' [at] ')}
Location: ${portfolioData.personalInfo.location}
Website: https://panav.xyz/

/* ABOUT */
${portfolioData.personalInfo.headline}
${portfolioData.personalInfo.subline}

/* EDUCATION */
${portfolioData.education.map(e => `- ${e.institution} — ${e.degree} (${e.period})${e.detail ? `: ${e.detail}` : ''}`).join('\n')}

/* EXPERIENCE (${portfolioData.experience.length}) */
${portfolioData.experience.map(e => `- ${e.role} @ ${e.organization} (${e.period}) [${e.type}]`).join('\n')}

/* PROJECTS (${portfolioData.projects.length}) */
${portfolioData.projects.map(p => `- ${p.title} (${p.year}): ${p.subtitle}${p.repoUrl ? `\n  URL: ${p.repoUrl}` : ''}`).join('\n')}

/* PROFILES */
${portfolioData.socials.map(s => `${s.name}: ${s.url}`).join('\n')}
GitHub Pages (Writing): ${BLOG_URL}
`;

fs.writeFileSync(path.join(publicDir, 'humans.txt'), humansTxt, 'utf8');
console.log('[SUCCESS] humans.txt generated');
