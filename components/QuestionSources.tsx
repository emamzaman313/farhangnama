export type QuestionSource = string | { citation?: unknown; title?: unknown; url?: unknown };

function sourceParts(source: QuestionSource) {
  if (typeof source === "string") {
    const url = /^https?:\/\/\S+$/i.test(source) ? source : null;
    return { label: source, url };
  }
  if (!source || typeof source !== "object") return { label: String(source), url: null };
  const label = typeof source.citation === "string" ? source.citation
    : typeof source.title === "string" ? source.title : JSON.stringify(source);
  const candidate = typeof source.url === "string" ? source.url : label;
  const url = /^https?:\/\/\S+$/i.test(candidate) ? candidate : null;
  return { label, url };
}

export function QuestionSources({ sources }: { sources: unknown }) {
  if (!Array.isArray(sources) || sources.length === 0) return null;
  return <section className="question-answer-sources" aria-label="منابع پاسخ">
    <h3>منابع</h3>
    <ol>{(sources as QuestionSource[]).map((source, index) => {
      const { label, url } = sourceParts(source);
      return <li key={`${index}-${label}`}>{url ? <a href={url} target="_blank" rel="noopener noreferrer">{label}</a> : label}</li>;
    })}</ol>
  </section>;
}
