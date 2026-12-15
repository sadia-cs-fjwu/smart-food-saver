const crypto = require("crypto");
const mongoose = require("mongoose");
const CrawlLog = require("../models/CrawlLog");
const SearchIndex = require("../models/SearchIndex");

const maximumPages = 250;
const tokenPattern = /[a-z0-9]{2,}/g;
let crawlRunning = false;

function extractLinks(html) {
  const links = [];
  const anchorPattern = /<a\b[^>]*\bhref=(["'])(.*?)\1/gi;
  let match;
  while ((match = anchorPattern.exec(html)) !== null) {
    links.push(match[2].replace(/&amp;/g, "&"));
  }
  return links;
}

function extractTerms(html) {
  const text = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, " ")
    .replace(/&lt;/gi, " ")
    .replace(/&gt;/gi, " ")
    .replace(/&quot;/gi, " ")
    .replace(/&#39;/gi, " ")
    .toLowerCase();
  const terms = text.match(tokenPattern) || [];
  return terms.reduce((frequencies, term) => {
    frequencies.set(term, (frequencies.get(term) || 0) + 1);
    return frequencies;
  }, new Map());
}

function allowCrawlUrl(value, baseUrl) {
  let url;
  try {
    url = new URL(value, baseUrl);
  } catch {
    return null;
  }

  const base = new URL(baseUrl);
  if (
    url.origin !== base.origin ||
    (url.pathname !== "/crawl" &&
      !/^\/crawl\/deals\/[a-f\d]{24}$/i.test(url.pathname))
  ) {
    return null;
  }
  url.search = "";
  url.hash = "";
  return url;
}

async function writeSearchIndex(indexedPages) {
  const inverted = new Map();
  for (const [listingId, frequencies] of indexedPages) {
    for (const [term, frequency] of frequencies) {
      if (!inverted.has(term)) inverted.set(term, []);
      inverted.get(term).push({
        listing: new mongoose.Types.ObjectId(listingId),
        frequency,
      });
    }
  }

  await SearchIndex.deleteMany({});
  const documents = [...inverted].map(([term, postings]) => ({ term, postings }));
  if (documents.length) {
    await SearchIndex.insertMany(documents, { ordered: true });
  }
  return documents.length;
}

async function runSiteCrawler() {
  if (crawlRunning) {
    const error = new Error("A site crawl is already in progress.");
    error.status = 409;
    throw error;
  }

  crawlRunning = true;
  const port = Number(process.env.PORT) || 5000;
  const baseUrl = `http://127.0.0.1:${port}`;
  const queue = [new URL("/crawl", baseUrl)];
  const visited = new Set();
  const indexedPages = new Map();
  const runId = crypto.randomUUID();
  const logEntries = [];
  let fetchedPages = 0;
  const addLog = (level, pagePath, message) => {
    logEntries.push({ runId, level, path: pagePath, message, timestamp: new Date() });
  };

  try {
    while (queue.length && visited.size < maximumPages) {
      const currentUrl = queue.shift();
      const url = allowCrawlUrl(currentUrl.href, baseUrl);
      if (!url || visited.has(url.href)) continue;
      visited.add(url.href);

      try {
        const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
        addLog(
          response.ok ? "info" : "warning",
          url.pathname,
          `HTTP ${response.status}`
        );
        if (!response.ok) continue;

        const contentType = response.headers.get("content-type") || "";
        if (!contentType.includes("text/html")) continue;
        const html = await response.text();
        fetchedPages += 1;
        const match = url.pathname.match(/^\/crawl\/deals\/([a-f\d]{24})$/i);
        if (match) indexedPages.set(match[1], extractTerms(html));

        for (const href of extractLinks(html)) {
          const link = allowCrawlUrl(href, baseUrl);
          if (link && !visited.has(link.href)) queue.push(link);
        }
      } catch (error) {
        addLog("error", url.pathname, String(error.message).slice(0, 500));
      }
    }

    if (!fetchedPages) {
      throw new Error("The local crawl pages could not be fetched; the search index was not changed.");
    }
    const indexedTerms = await writeSearchIndex(indexedPages);
    addLog(
      "info",
      "/crawl",
      `Completed: ${fetchedPages} pages, ${indexedPages.size} listings, ${indexedTerms} terms.`
    );
    return {
      runId,
      pages: fetchedPages,
      listings: indexedPages.size,
      terms: indexedTerms,
    };
  } finally {
    try {
      if (logEntries.length) await CrawlLog.insertMany(logEntries, { ordered: true });
    } finally {
      crawlRunning = false;
    }
  }
}

module.exports = { runSiteCrawler };
