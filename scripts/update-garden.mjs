import { writeFile } from 'node:fs/promises';

const login = 'Dhruvi0708';
const token = process.env.GITHUB_TOKEN;
const query = `query($login: String!) {
  user(login: $login) {
    contributionsCollection {
      contributionCalendar { totalContributions weeks { contributionDays { date contributionCount } } }
    }
    repositories(first: 50, privacy: PUBLIC, isFork: false, ownerAffiliations: OWNER,
      orderBy: {field: UPDATED_AT, direction: DESC}) { nodes { primaryLanguage { name } } }
  }
}`;

function escapeXml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;',
  })[character]);
}

function renderGarden({ contributionsCollection, repositories }) {
  const calendar = contributionsCollection.contributionCalendar;
  const weeks = calendar.weeks;
  const monthName = new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' });
  const monthLabels = weeks.map((week, column) => {
    const firstOfMonth = week.contributionDays.find(day => day.date.endsWith('-01'));
    if (!firstOfMonth) return '';
    const month = monthName.format(new Date(firstOfMonth.date + 'T00:00:00Z'));
    return `<text x="${32 + column * 14}" y="103">${month}</text>`;
  }).join('');
  const days = weeks.flatMap(week => week.contributionDays);
  let streak = 0;
  let longest = 0;
  for (const day of days) {
    streak = day.contributionCount > 0 ? streak + 1 : 0;
    longest = Math.max(longest, streak);
  }
  let current = 0;
  const recentDays = days.at(-1)?.contributionCount ? days : days.slice(0, -1);
  for (const day of recentDays.toReversed()) {
    if (!day.contributionCount) break;
    current++;
  }

  const languages = new Map();
  for (const repo of repositories.nodes) {
    const name = repo.primaryLanguage?.name;
    if (name) languages.set(name, (languages.get(name) ?? 0) + 1);
  }
  const primary = [...languages].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 5).map(([name, count]) => `${name} (${count})`).join(' · ');
  const peak = Math.max(1, ...days.map(day => day.contributionCount));
  const colors = ['#EAE0E9', '#BDE0FE', '#FFC8DD', '#CDB4DB', '#A78BFA'];
  const plots = weeks.map((week, column) => week.contributionDays.map(day => {
    const x = 32 + column * 14;
    const y = 110 + new Date(day.date + 'T00:00:00Z').getUTCDay() * 14;
    const count = day.contributionCount;
    const level = count ? Math.ceil(4 * Math.log1p(count) / Math.log1p(peak)) : 0;
    const flower = count
      ? `<path d="M${x+6} ${y+3}v6m-3-3h6" stroke="#59405C" stroke-width="1" stroke-linecap="round"/>`
      : '';
    return `<g><title>${day.date}: ${count}</title><rect x="${x}" y="${y}" width="12" height="12" rx="3" fill="${colors[level]}"/>${flower}</g>`;
  }).join('')).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="820" height="322" viewBox="0 0 820 322" role="img" aria-labelledby="title description">
<title id="title">Dhruvi’s contribution garden</title>
<desc id="description">Each flower marks a day with activity. Contribution totals and streaks use the dates displayed on the graph.</desc>
<style>.cat{animation:patrol 14s ease-in-out infinite alternate}@keyframes patrol{from{transform:translateX(0)}to{transform:translateX(685px)}}@media(prefers-reduced-motion:reduce){.cat{animation:none}}</style>
<rect width="820" height="322" rx="24" fill="#FFF5E4"/>
<path d="M0 234q230-26 440 0t380-4v68q0 24-24 24H24q-24 0-24-24Z" fill="#D4E8D7"/>
<g fill="#59405C" font-family="Georgia,serif">
<text x="32" y="48" font-size="28">The contribution garden</text>
<text x="32" y="79" font-size="17">${calendar.totalContributions} contributions · ${current}-day current streak · ${longest}-day longest streak</text>
<text x="32" y="264" font-size="15">${escapeXml(days[0]?.date ?? '')} to ${escapeXml(days.at(-1)?.date ?? '')} · lighter to deeper colours show more activity</text>
<text x="32" y="288" font-size="14">Primary languages across recent public repositories</text>
<text x="32" y="307" font-size="14">${primary ? escapeXml(primary) : 'No primary languages available'}</text>
</g>
<g fill="#59405C" font-family="sans-serif" font-size="10">${monthLabels}</g>
${plots}
<g class="cat"><g transform="translate(38 215)" fill="#FFC8DD" stroke="#59405C" stroke-width="1.5" stroke-linecap="round"><path d="M0 8 3 0l6 4h9l6-4 3 8q4 15-13 15T0 8Z"/><path d="M26 17q11 1 10-7M7 12l3 1m8-1 3-1" fill="none"/></g></g>
</svg>\n`;
}

let profile;
const fixturePath = process.argv[2];
if (fixturePath) {
  const { readFile } = await import('node:fs/promises');
  profile = JSON.parse(await readFile(fixturePath, 'utf8'));
} else {
  if (!token) throw new Error('GITHUB_TOKEN is required');
  const response = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables: { login } }),
  });
  if (!response.ok) throw new Error(`GitHub API returned ${response.status}`);
  const { data, errors } = await response.json();
  if (errors?.length || !data?.user) throw new Error('GitHub did not return contribution data');
  profile = data.user;
}
await writeFile(process.argv[3] ?? 'assets/animations/contribution-garden.svg', renderGarden(profile));
