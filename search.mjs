// Take one result per topic per round, deduplicating by DOI.
export async function lookup(topics, request = fetch, exclude = []) {
  const since = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const until = new Date().toISOString().slice(0, 10);
  const groups = [],
    papers = [],
    seen = new Set(exclude.map((u) => u.toLowerCase()));
  let failed = 0;
  for (const field of topics) {
    try {
      const q = new URLSearchParams({
        "query.bibliographic": field,
        filter: "from-pub-date:" + since + ",until-pub-date:" + until,
        rows: "8",
        select: "DOI,title,abstract,published,type",
      });
      const r = await request("https://api.crossref.org/works?" + q, {
        signal: AbortSignal.timeout(8000),
        headers: { "User-Agent": "FolioPersonal/1.0" },
      });
      if (!r.ok) throw Error();
      const { message } = await r.json();
      groups.push(
        message.items
          .filter((x) => x.DOI && x.title?.[0])
          .map((x) => ({
            t: x.title[0],
            u: "https://doi.org/" + x.DOI,
            c: 0,
            field,
            date:
              (x.published?.["date-parts"]?.[0] || []).join("-") +
              " · " +
              x.type,
            s: x.abstract
              ? x.abstract
                  .replace(/<[^>]*>/g, " ")
                  .replace(/\s+/g, " ")
                  .trim()
                  .slice(0, 450) + "…"
              : "No abstract supplied by Crossref.",
          })),
      );
    } catch {
      failed++;
    }
    if (groups.filter((g) => g.length).length >= 5) break;
  }
  for (let i = 0; i < 8; i++)
    for (const g of groups) {
      let p = g[i];
      if (p && !seen.has(p.u.toLowerCase())) {
        seen.add(p.u.toLowerCase());
        papers.push(p);
      }
      if (papers.length === 5) return { papers, failed };
    }
  return { papers, failed };
}
