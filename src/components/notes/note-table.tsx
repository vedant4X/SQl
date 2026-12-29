export function NoteTable({ label, columns, rows }: {
  label: string;
  columns: string[];
  rows: Array<Array<string | number | null>>;
}) {
  return (
    <div role="region" aria-label={label} tabIndex={0} className="min-w-0 overflow-x-auto rounded-xl border border-border bg-surface focus-ring">
      <table className="w-full border-collapse text-left text-sm">
        <caption className="p-3 text-left font-semibold text-text">{label}</caption>
        <thead className="bg-surface-raised text-text">
          <tr>{columns.map((column) => <th key={column} scope="col" className="px-3 py-2 whitespace-nowrap">{column}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((row, rowIndex) => (
            <tr key={rowIndex}>
              {row.map((cell, columnIndex) => <td key={columnIndex} className="px-3 py-2 whitespace-nowrap">{cell ?? "NULL"}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
