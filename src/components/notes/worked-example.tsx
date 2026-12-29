import { samples } from "@/server/notes/samples.mjs";
import { NoteCode } from "./note-code";
import { NoteTable } from "./note-table";

const datasetNames: Record<string, string> = {
  collegedb: "College",
  ecommercedb: "Online store",
  employeedb: "Employees",
  hr: "HR records",
};

type Example = {
  dataset: string;
  sources: string[];
  question: string;
  query: string;
  why: string;
  output: { columns: string[]; rows: Array<Array<string | number | null>> };
};

export function WorkedExample({ example, sqlLabel, resultLabel }: {
  example: Example;
  sqlLabel: string;
  resultLabel: string;
}) {
  const { dataset, sources, question, query, output, why } = example;
  return (
    <div className="min-w-0 space-y-5">
      <p className="text-lg font-semibold text-text">{question}</p>
      <div className="space-y-4">
        {sources.map(name => {
          const source = samples[dataset][name];
          return (
            <div key={name} className="space-y-2">
              <p className="text-sm">
                <span className="font-medium text-text">{datasetNames[dataset] ?? dataset}</span>
                {" · "}<code className="font-mono text-accent-ink">{dataset}.{name}</code>
                {" · "}Each row represents {source.description}.
              </p>
              <NoteTable label={name + " source rows"} {...source.before} fields={source.fields} />
            </div>
          );
        })}
      </div>
      <NoteCode code={query} label={sqlLabel} />
      <NoteTable label={resultLabel} {...output} />
      <p><strong className="text-text">Why these results?</strong> {why}</p>
    </div>
  );
}
