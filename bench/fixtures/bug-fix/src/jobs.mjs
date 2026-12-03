export function listJobs(jobs, { query = '', status = 'all', page = 1, pageSize = 10, sort = 'newest' } = {}) {
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 50) throw new RangeError('Invalid pagination');
  if (!['all', 'pending', 'running', 'done'].includes(status) || !['newest', 'oldest'].includes(sort)) throw new RangeError('Invalid list option');
  const term = query.trim().toLowerCase();
  const ordered = [...jobs].sort((a, b) => {
    const time = Date.parse(a.createdAt) - Date.parse(b.createdAt);
    return (sort === 'newest' ? -time : time) || a.id.localeCompare(b.id);
  });
  const items = ordered.slice((page - 1) * pageSize, page * pageSize).filter(job =>
    (status === 'all' || job.status === status) && (!term || `${job.id} ${job.title}`.toLowerCase().includes(term))
  );
  return { items, total: ordered.length, page, pageSize, totalPages: Math.ceil(ordered.length / pageSize) };
}
