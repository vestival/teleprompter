// Category of a video, derived from its script's file name. To add a prefix, add one line here.
const PREFIXES = [
  ['sra-', 'SUSE'],
  ['rancher-', 'SUSE'],
  ['suse-', 'SUSE'],
  ['aius-', 'AIUS'],
];
export const FALLBACK = 'Other';
export const CATEGORIES = [...new Set(PREFIXES.map(([, c]) => c)), FALLBACK];

export function categoryOf(file) {
  const name = String(file ?? '').toLowerCase();
  return PREFIXES.find(([prefix]) => name.startsWith(prefix))?.[1] ?? FALLBACK;
}
