// Public employeedb/sample.sql only. The hero has no connection to the runner.
export const people = [
  { id: 101, name: "Alice", dept: 1, hired: "2021-03-15" },
  { id: 102, name: "Bob", dept: 1, hired: "2022-06-01" },
  { id: 103, name: "Carol", dept: 2, hired: "2020-01-10" },
  { id: 104, name: "David", dept: 3, hired: "2023-04-20" },
];
const departments = ["Engineering", "Finance", "Marketing"];
export const queries = {
  JOIN: "SELECT first_name, name\nFROM employees\nJOIN departments USING (department_id);",
  WHERE: "SELECT first_name, hire_date\nFROM employees\nWHERE department_id = 1;",
  "ORDER BY": "SELECT first_name, hire_date\nFROM employees\nORDER BY hire_date;",
  "GROUP BY": "SELECT department_id, COUNT(*)\nFROM employees\nGROUP BY department_id;",
};
export type Clause = keyof typeof queries;
export type Block = {
  id: string;
  x: number;
  y: number;
  width: number;
  dept: number;
  label: string;
  detail: string;
};

export function arrange(clause: Clause) {
  const join = clause === "JOIN",
    group = clause === "GROUP BY";
  const rows = people.filter((row) => clause !== "WHERE" || row.dept === 1);
  if (clause === "ORDER BY") rows.sort((a, b) => a.hired.localeCompare(b.hired));
  const blocks: Block[] = rows.map(({ id, name, hired, dept }, index) => ({
    id: String(id),
    dept,
    label: name,
    detail: join ? String(dept) : group ? "" : hired,
    x: group
      ? 45 + rows.slice(0, index).filter((r) => r.dept === dept).length * 158
      : join
        ? 36
        : 86,
    y: group ? 116 + (dept - 1) * 92 : clause === "WHERE" ? 150 + index * 82 : 100 + index * 69,
    width: group ? 139 : join ? 260 : 430,
  }));
  const result = rows.map((r) => [r.name, join ? departments[r.dept - 1] : r.hired]);
  if (group) result.length = 0;
  if (group || join)
    departments.forEach((name, i) => {
      const dept = i + 1,
        count = rows.filter((r) => r.dept === dept).length;
      if (group) result.push([String(dept), String(count)]);
      blocks.push({
        id: "dept" + dept,
        dept,
        label: group ? "Dept " + dept : name,
        detail: group ? String(count) : "",
        x: 390,
        y: group ? 116 + i * 92 : [135, 242, 311][i],
        width: 188,
      });
    });
  return { blocks, result };
}
