import { useEffect, useState } from "react";
import { QuoteMood, randomQuote } from "../quotes";

/** A morale quote; a new one each time it appears, ↻ for another. */
export function QuoteCard({ mood }: { mood: QuoteMood }) {
  const [quote, setQuote] = useState(() => randomQuote(mood));
  useEffect(() => setQuote(randomQuote(mood)), [mood]);
  return (
    <figure className="quote">
      <button className="quote-next" onClick={() => setQuote(randomQuote(mood, quote))} aria-label="Another quote">↻</button>
      <blockquote>“{quote.text}”</blockquote>
      {quote.by && <figcaption>— {quote.by}</figcaption>}
    </figure>
  );
}
