/** Plain quiz text with `backtick` spans rendered as inline code. */
export function InlineCodeText({ text }: { text: string }) {
  const parts = text.split(/(`[^`\n]+`)/g);
  return (
    <>
      {parts.map((p, i) =>
        p.length > 2 && p.startsWith("`") && p.endsWith("`") ? (
          <code key={i} className="font-mono text-[0.9em]">
            {p.slice(1, -1)}
          </code>
        ) : (
          p
        )
      )}
    </>
  );
}
