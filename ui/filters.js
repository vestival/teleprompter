// Pure list filters shared by the queue and the sidebar (no DOM, tested in node).
// category '' means all; query matches id or title, case-insensitive.
export function filterVideos(videos, { category = '', query = '' } = {}) {
  const q = query.trim().toLowerCase();
  return videos.filter((v) => (!category || v.category === category)
    && (!q || v.id.toLowerCase().includes(q) || (v.title ?? '').toLowerCase().includes(q)));
}
