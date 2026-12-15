function readCookie(name) {
  const entry = document.cookie
    .split("; ")
    .find((cookie) => cookie.startsWith(`${name}=`));
  return entry ? decodeURIComponent(entry.slice(name.length + 1)) : "";
}

export function getSavedBudget() {
  return readCookie("sfs-max-budget");
}

export function saveBudget(value) {
  if (!value) {
    document.cookie = "sfs-max-budget=; Max-Age=0; Path=/; SameSite=Lax";
    return;
  }
  document.cookie = `sfs-max-budget=${encodeURIComponent(value)}; Max-Age=2592000; Path=/; SameSite=Lax`;
}

export function rememberViewedListing(id) {
  const current = getRecentlyViewed();
  const updated = [String(id), ...current.filter((recentId) => recentId !== String(id))].slice(0, 5);
  document.cookie = `sfs-recent-deals=${encodeURIComponent(JSON.stringify(updated))}; Max-Age=2592000; Path=/; SameSite=Lax`;
}

export function getRecentlyViewed() {
  try {
    const stored = JSON.parse(readCookie("sfs-recent-deals") || "[]");
    return Array.isArray(stored) ? stored.filter((id) => typeof id === "string").slice(0, 5) : [];
  } catch {
    return [];
  }
}
