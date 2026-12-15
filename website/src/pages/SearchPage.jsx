import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { getSearchResults } from "../api";
import ListingCard from "../components/ListingCard";

export default function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const query = searchParams.get("q") || "";
  const [input, setInput] = useState(query);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => setInput(query), [query]);

  useEffect(() => {
    let active = true;
    if (!query.trim()) {
      setResults([]);
      setError("");
      setLoading(false);
      return undefined;
    }

    setLoading(true);
    setError("");
    getSearchResults(query)
      .then(({ results: searchResults }) => {
        if (active) setResults(searchResults);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [query]);

  function submitSearch(event) {
    event.preventDefault();
    setSearchParams(input.trim() ? { q: input.trim() } : {});
  }

  return (
    <section className="content-page search-page">
      <div className="page-heading">
        <span className="eyebrow">SEARCH OUR DEAL INDEX</span>
        <h1>Find a good deal</h1>
        <p>Search crawled deal pages by food, category, seller, or pickup location.</p>
      </div>
      <form className="indexed-search-form" onSubmit={submitSearch}>
        <label className="visually-hidden" htmlFor="indexed-search">Search keywords</label>
        <input
          id="indexed-search"
          type="search"
          value={input}
          maxLength={120}
          onChange={(event) => setInput(event.target.value)}
          placeholder="Try “biryani”, “bread”, or “vegetables”"
        />
        <button className="button button-primary">Search deals</button>
      </form>

      {query && <h2 className="search-results-title">Results for “{query}”</h2>}
      {error && <div className="inline-message error-message" role="alert">{error}</div>}
      {loading ? (
        <div className="empty-state" role="status">Searching the crawled deal pages…</div>
      ) : query && results.length ? (
        <div className="listing-grid">
          {results.map(({ listing, score }) => (
            <div className="indexed-result" key={listing._id}>
              <span className="search-relevance">Keyword relevance {score.toFixed(1)}</span>
              <ListingCard listing={listing} />
            </div>
          ))}
        </div>
      ) : query ? (
        <div className="empty-state">
          <h2>No indexed matches</h2>
          <p>An administrator can refresh the search index from the Admin Panel. Try another keyword after the crawl completes.</p>
        </div>
      ) : (
        <div className="empty-state">
          <h2>Search the current deals</h2>
          <p>Enter a few keywords to find matching food and pickup locations.</p>
        </div>
      )}
    </section>
  );
}
