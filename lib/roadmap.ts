// Shared by the Roadmap page and its API. One roadmap item = one row in
// `records`, category 'roadmap'. due_date = the 1st of the target month.
export const ROADMAP_OWNERS = ['Seonma', 'Enstein', 'Ivy', 'Hui Yee']

export const ROADMAP_STATUSES = [
  { key: 'idea', label: 'Idea', pill: 'nurture' },
  { key: 'preparing', label: 'Preparing', pill: 'active' },
  { key: 'stuck', label: 'Stuck', pill: 'overdue' },
  { key: 'done', label: 'Done', pill: 'done' },
]
