export function NoteTable({ label, columns, rows, fields }: {
  label: string;
  fields?: Array<{ meaning: string; type: string; primary: boolean }>;
  columns: string[];
  rows: Array<Array<string | number | null>>;
}) {
  const compositeKey = (fields?.filter(field => field.primary).length ?? 0) > 1;
  return (
    <div role="region" aria-label={label} tabIndex={0} className="min-w-0 overflow-x-auto rounded-xl border border-border bg-surface focus-ring">
      <table className="w-full border-collapse text-left text-sm">
        <caption className="p-3 text-left font-semibold text-text">{label}</caption>
        <thead className="bg-surface-raised text-text">
          <tr>{columns.map((column, index) => (
            <th key={index} scope="col" className="whitespace-nowrap px-3 py-2 align-top">
              {column}
              {fields && (
                <span className="mt-1 block text-xs font-normal text-text-muted">
                  <span className="block">{fields[index].meaning}</span>
                  <span className="font-mono">{fields[index].type}</span>
                  {fields[index].primary && (compositeKey ? " · Part of primary key" : " · Primary key")}
                </span>
              )}
            </th>
          ))}</tr>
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
