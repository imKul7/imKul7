import fs from 'node:fs';
import path from 'node:path';

const USERNAME = process.env.GITHUB_USERNAME || 'imKul7';
const TOKEN = process.env.GITHUB_TOKEN;

if (!TOKEN) {
  console.error('GITHUB_TOKEN is required');
  process.exit(1);
}

const query = `
query($login: String!) {
  user(login: $login) {
    createdAt
    followers { totalCount }
    repositories(first: 100, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC) {
      totalCount
      nodes {
        name
        stargazerCount
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
          edges {
            size
            node {
              name
              color
            }
          }
        }
      }
    }
    contributionsCollection {
      totalCommitContributions
      totalPullRequestContributions
      totalIssueContributions
      restrictedContributionsCount
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
          }
        }
      }
    }
  }
}
`;

const res = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${TOKEN}`,
    'Content-Type': 'application/json',
    'User-Agent': 'imKul7-profile-stats'
  },
  body: JSON.stringify({ query, variables: { login: USERNAME } })
});

if (!res.ok) {
  throw new Error(`GitHub GraphQL error: ${res.status} ${await res.text()}`);
}

const json = await res.json();
if (json.errors) {
  throw new Error(`GraphQL errors: ${JSON.stringify(json.errors)}`);
}

const user = json.data.user;
const cal = user.contributionsCollection.contributionCalendar;
const days = cal.weeks.flatMap((w) => w.contributionDays);

let longestStreak = 0;
let running = 0;
for (const d of days) {
  if (d.contributionCount > 0) {
    running += 1;
    if (running > longestStreak) longestStreak = running;
  } else {
    running = 0;
  }
}

let currentStreak = 0;
for (let i = days.length - 1; i >= 0; i -= 1) {
  const count = days[i].contributionCount;
  if (count > 0) {
    currentStreak += 1;
  } else if (i === days.length - 1) {
    continue;
  } else {
    break;
  }
}

const totalContributions = cal.totalContributions;
const publicRepos = user.repositories.totalCount;
const totalPRs = user.contributionsCollection.totalPullRequestContributions;
const totalCommits = user.contributionsCollection.totalCommitContributions;
const followers = user.followers.totalCount;
const totalStars = user.repositories.nodes.reduce((sum, r) => sum + r.stargazerCount, 0);

const langMap = new Map();
for (const repo of user.repositories.nodes) {
  for (const edge of repo.languages.edges) {
    const name = edge.node.name;
    const color = edge.node.color || '#10B981';
    const prev = langMap.get(name) || { name, color, size: 0 };
    prev.size += edge.size;
    langMap.set(name, prev);
  }
}

const sortedLangs = [...langMap.values()]
  .sort((a, b) => b.size - a.size)
  .slice(0, 6);

const totalLangBytes = sortedLangs.reduce((sum, l) => sum + l.size, 0) || 1;
const langItems = sortedLangs.map((l) => ({
  ...l,
  pct: ((l.size / totalLangBytes) * 100).toFixed(1)
}));

const updatedDate = new Date().toISOString().slice(0, 10);

const statsSvg = `<svg width="440" height="210" viewBox="0 0 440 210" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="440" height="210" rx="12" fill="#0D1117"/>
  <rect x="0.75" y="0.75" width="438.5" height="208.5" rx="11.25" stroke="#30363D" stroke-width="1.5"/>
  <rect x="20" y="20" width="4" height="20" rx="2" fill="#10B981"/>
  <text x="34" y="35" fill="#F8FAFC" font-family="'Segoe UI', -apple-system, sans-serif" font-size="15.5" font-weight="700">Engineering Snapshot</text>
  <text x="420" y="35" text-anchor="end" fill="#64748B" font-family="Consolas, monospace" font-size="11">@${USERNAME}</text>

  <line x1="20" y1="52" x2="420" y2="52" stroke="#21262D" stroke-width="1"/>

  <text x="24" y="84" fill="#10B981" font-family="'Segoe UI', -apple-system, sans-serif" font-size="22" font-weight="800">${totalContributions}</text>
  <text x="24" y="102" fill="#94A3B8" font-family="'Segoe UI', -apple-system, sans-serif" font-size="11.5">Contributions (1Y)</text>

  <text x="172" y="84" fill="#F8FAFC" font-family="'Segoe UI', -apple-system, sans-serif" font-size="22" font-weight="800">${publicRepos}</text>
  <text x="172" y="102" fill="#94A3B8" font-family="'Segoe UI', -apple-system, sans-serif" font-size="11.5">Public Repos</text>

  <text x="304" y="84" fill="#F8FAFC" font-family="'Segoe UI', -apple-system, sans-serif" font-size="22" font-weight="800">${totalPRs}</text>
  <text x="304" y="102" fill="#94A3B8" font-family="'Segoe UI', -apple-system, sans-serif" font-size="11.5">Pull Requests</text>

  <text x="24" y="146" fill="#F8FAFC" font-family="'Segoe UI', -apple-system, sans-serif" font-size="22" font-weight="800">${currentStreak}d</text>
  <text x="24" y="164" fill="#94A3B8" font-family="'Segoe UI', -apple-system, sans-serif" font-size="11.5">Current Streak</text>

  <text x="172" y="146" fill="#F8FAFC" font-family="'Segoe UI', -apple-system, sans-serif" font-size="22" font-weight="800">${longestStreak}d</text>
  <text x="172" y="164" fill="#94A3B8" font-family="'Segoe UI', -apple-system, sans-serif" font-size="11.5">Longest Streak</text>

  <text x="304" y="146" fill="#F8FAFC" font-family="'Segoe UI', -apple-system, sans-serif" font-size="22" font-weight="800">${followers}</text>
  <text x="304" y="164" fill="#94A3B8" font-family="'Segoe UI', -apple-system, sans-serif" font-size="11.5">Followers • ${totalStars} ★</text>

  <text x="24" y="194" fill="#64748B" font-family="Consolas, monospace" font-size="10.5">Auto-updated daily • ${updatedDate} (${totalCommits} commits)</text>
</svg>
`;

let barX = 20;
const barWidth = 400;
const barSegments = langItems
  .map((l, idx) => {
    const w = Math.max(4, Math.round((l.size / totalLangBytes) * barWidth));
    const clampedW = idx === langItems.length - 1 ? Math.max(4, 20 + barWidth - barX) : Math.min(w, 20 + barWidth - barX);
    const seg = `<rect x="${barX}" y="66" width="${clampedW}" height="10" fill="${l.color}"/>`;
    barX += clampedW;
    return seg;
  })
  .join('\n    ');

const legendRows = langItems
  .map((l, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = col === 0 ? 24 : 228;
    const y = 104 + row * 28;
    return `  <circle cx="${x + 5}" cy="${y - 4}" r="4.5" fill="${l.color}"/>
  <text x="${x + 16}" y="${y}" fill="#E2E8F0" font-family="'Segoe UI', -apple-system, sans-serif" font-size="12.5" font-weight="600">${l.name}</text>
  <text x="${x + 186}" y="${y}" text-anchor="end" fill="#94A3B8" font-family="Consolas, monospace" font-size="12">${l.pct}%</text>`;
  })
  .join('\n');

const langSvg = `<svg width="440" height="210" viewBox="0 0 440 210" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <clipPath id="barClip">
      <rect x="20" y="66" width="400" height="10" rx="5"/>
    </clipPath>
  </defs>
  <rect width="440" height="210" rx="12" fill="#0D1117"/>
  <rect x="0.75" y="0.75" width="438.5" height="208.5" rx="11.25" stroke="#30363D" stroke-width="1.5"/>
  <rect x="20" y="20" width="4" height="20" rx="2" fill="#10B981"/>
  <text x="34" y="35" fill="#F8FAFC" font-family="'Segoe UI', -apple-system, sans-serif" font-size="15.5" font-weight="700">Language Breakdown</text>
  <text x="420" y="35" text-anchor="end" fill="#64748B" font-family="Consolas, monospace" font-size="11">Public Code</text>

  <line x1="20" y1="52" x2="420" y2="52" stroke="#21262D" stroke-width="1"/>

  <g clip-path="url(#barClip)">
    ${barSegments}
  </g>

${legendRows}

  <text x="24" y="194" fill="#64748B" font-family="Consolas, monospace" font-size="10.5">Computed from GitHub API • ${updatedDate}</text>
</svg>
`;

fs.mkdirSync(path.resolve('assets'), { recursive: true });
fs.writeFileSync(path.resolve('assets/stats-card.svg'), statsSvg, 'utf8');
fs.writeFileSync(path.resolve('assets/languages-card.svg'), langSvg, 'utf8');
console.log('Generated assets/stats-card.svg and assets/languages-card.svg');