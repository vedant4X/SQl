import fs from "node:fs";
import path from "node:path";

export interface DatasetMeta {
  name: string;
  displayName: string;
  category: "educational" | "scenario";
  description: string;
  tableCount: number;
}

const DESCRIPTIONS: Record<string, { displayName: string; category: "educational" | "scenario"; description: string }> = {
  employeedb: {
    displayName: "Employee DB",
    category: "educational",
    description: "Corporate organizational structure, departments, employee compensation, and job titles.",
  },
  ecommercedb: {
    displayName: "E-Commerce DB",
    category: "educational",
    description: "Online store customers, product catalogs, customer orders, and transaction payments.",
  },
  collegedb: {
    displayName: "College DB",
    category: "educational",
    description: "Academic institutions, professors, courses, student records, and course enrollments.",
  },
  airline: {
    displayName: "Airline System",
    category: "scenario",
    description: "Flight operations, airport schedules, passenger bookings, and ticket itineraries.",
  },
  banking: {
    displayName: "Banking Core",
    category: "scenario",
    description: "Customer accounts, branch networks, wire transactions, and loan balances.",
  },
  finance: {
    displayName: "Market Finance",
    category: "scenario",
    description: "Public companies, stock exchange tickers, portfolio executions, and dividends.",
  },
  food_delivery: {
    displayName: "Food Delivery",
    category: "scenario",
    description: "Restaurant menus, customer food orders, courier tracking, and meal dispatches.",
  },
  hospital: {
    displayName: "Hospital Clinical",
    category: "scenario",
    description: "Inpatient appointments, physicians, medical records, and departmental logs.",
  },
  hotel: {
    displayName: "Hotel Hospitality",
    category: "scenario",
    description: "Room inventory, guest stays, booking reservations, and folio checkout billing.",
  },
  hr: {
    displayName: "HR Talent",
    category: "scenario",
    description: "Job requisitions, applicant resumes, interview ratings, and offer letters.",
  },
  inventory: {
    displayName: "Supply Inventory",
    category: "scenario",
    description: "Warehouse stock levels, supplier shipments, product barcodes, and bin movements.",
  },
  library: {
    displayName: "Public Library",
    category: "scenario",
    description: "Catalog book editions, literary authors, patron cardholders, and loan checkouts.",
  },
  movie_streaming: {
    displayName: "Movie Streaming",
    category: "scenario",
    description: "Media content titles, genres, user subscriber tiers, and playback logs.",
  },
  sales: {
    displayName: "Enterprise Sales",
    category: "scenario",
    description: "Sales territories, enterprise CRM leads, deal pipelines, and commission payouts.",
  },
  social_media: {
    displayName: "Social Media",
    category: "scenario",
    description: "User profiles, content feeds, threaded discussions, likes, and follower graphs.",
  },
};

export function getDatasetsCatalog(): DatasetMeta[] {
  const datasetsDir = path.resolve(process.cwd(), "datasets");
  if (!fs.existsSync(datasetsDir)) {
    return [];
  }

  const entries = fs.readdirSync(datasetsDir, { withFileTypes: true });
  const datasetDirs = entries.filter((e) => e.isDirectory()).map((e) => e.name);

  const catalog: DatasetMeta[] = [];

  for (const name of datasetDirs) {
    const schemaPath = path.join(datasetsDir, name, "schema.sql");
    let tableCount = 0;
    if (fs.existsSync(schemaPath)) {
      const schemaSql = fs.readFileSync(schemaPath, "utf8");
      // Count CREATE TABLE matches dynamically from the schema.sql file
      const matches = schemaSql.match(/CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?`?([a-zA-Z0-9_]+)`?/gi);
      tableCount = matches ? matches.length : 0;
    }

    const meta = DESCRIPTIONS[name] || {
      displayName: name.toUpperCase(),
      category: "scenario",
      description: `Relational schema for ${name}.`,
    };

    catalog.push({
      name,
      displayName: meta.displayName,
      category: meta.category,
      description: meta.description,
      tableCount,
    });
  }

  // Sort educational first, then alphabetical
  return catalog.sort((a, b) => {
    if (a.category !== b.category) {
      return a.category === "educational" ? -1 : 1;
    }
    return a.name.localeCompare(b.name);
  });
}
