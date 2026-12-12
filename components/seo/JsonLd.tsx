/**
 * A JSON-LD block.
 *
 * A server component, so the graph is in the statically generated HTML rather
 * than injected after hydration — which matters, because a crawler that reads
 * the HTML and not the DOM is the audience.
 *
 * `JSON.stringify` output cannot close the script element: `<` and the other
 * delimiters are escaped by the replacer below, so a `</script>` inside a
 * description stays data. The alternative — `dangerouslySetInnerHTML` with raw
 * stringify — is the usual recipe and the usual XSS, even if the only content
 * here is repo files.
 */
export default function JsonLd({ schema }: { schema: object }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(schema).replace(/</g, "\\u003c"),
      }}
    />
  );
}
