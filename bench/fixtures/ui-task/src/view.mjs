export function renderQueue({ state = 'ready', jobs = [], query = '', error = '' } = {}) {
  const content = state === 'loading' ? '<p>Loading jobs</p>' : state === 'error' ? `<p>${error}</p>` : state === 'empty' ? '<p>No jobs</p>' : `<ul>${jobs.map(job => `<li><a href="/jobs/${job.id}">${job.title}</a></li>`).join('')}</ul>`;
  return `<main><h1>Job queue</h1><form><input id="job-query" value="${query}"><button>Search</button></form><section id="queue-results">${content}</section></main>`;
}
