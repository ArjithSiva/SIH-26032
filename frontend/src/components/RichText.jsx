/** Renders the small Markdown subset AI models reply with, as React elements (no raw HTML). */
const INLINE = /(\*\*[^*]+\*\*|__[^_]+__|\*[^*\s][^*]*\*|`[^`]+`)/g;

function inline(text) {
  return text.split(INLINE).filter(Boolean).map((part, i) => {
    if (/^(\*\*|__)/.test(part) && part.length > 4) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.startsWith('`') && part.length > 2) return <code key={i} className="font-mono">{part.slice(1, -1)}</code>;
    if (/^\*[^*]+\*$/.test(part)) return <em key={i}>{part.slice(1, -1)}</em>;
    return part;
  });
}

const cells = (line) => line.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

export function parseBlocks(source) {
  const blocks = [];
  let list = null;
  let table = null;
  for (const raw of String(source || '').split('\n')) {
    const line = raw.trim();
    const bullet = line.match(/^[-*•]\s+(.*)$/);
    const number = line.match(/^(\d+)[.)]\s+(.*)$/);
    const heading = line.match(/^#{1,6}\s+(.*)$/);
    if (line.startsWith('|')) {
      list = null;
      if (/^\|[\s:|-]+\|?$/.test(line)) continue;
      if (!table) blocks.push((table = { type: 'table', rows: [] }));
      table.rows.push(cells(line));
      continue;
    }
    table = null;
    if (bullet || number) {
      const type = bullet ? 'ul' : 'ol';
      if (!list || list.type !== type) blocks.push((list = { type, start: number ? Number(number[1]) : 1, items: [] }));
      list.items.push(bullet ? bullet[1] : number[2]);
      continue;
    }
    if (!line) continue;
    list = null;
    if (/^(-{3,}|\*{3,})$/.test(line)) continue;
    blocks.push(heading ? { type: 'h', text: heading[1] } : { type: 'p', text: line });
  }
  return blocks;
}

export default function RichText({ text, className = '' }) {
  return (
    <div className={`space-y-2 break-words ${className}`}>
      {parseBlocks(text).map((b, i) => {
        if (b.type === 'h') return <p key={i} className="font-bold">{inline(b.text)}</p>;
        if (b.type === 'ul') return <ul key={i} className="list-disc space-y-1 pl-5">{b.items.map((t, j) => <li key={j}>{inline(t)}</li>)}</ul>;
        if (b.type === 'ol') return <ol key={i} start={b.start} className="list-decimal space-y-1 pl-5">{b.items.map((t, j) => <li key={j}>{inline(t)}</li>)}</ol>;
        if (b.type === 'table') {
          return (
            <div key={i} className="overflow-x-auto">
              <table className="w-full text-left text-small">
                <tbody>
                  {b.rows.map((row, r) => (
                    <tr key={r} className="border-b border-border">
                      {row.map((cell, c) => <td key={c} className={`px-2 py-1 align-top ${r === 0 ? 'font-bold' : ''}`}>{inline(cell)}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        return <p key={i}>{inline(b.text)}</p>;
      })}
    </div>
  );
}
