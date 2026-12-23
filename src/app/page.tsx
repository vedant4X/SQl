import { Collection } from "@/components/Collection";
import { LenisScroller } from "@/components/lenis-scroller";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { HeroSlider } from "@/components/hero-slider";
import { RowDemo } from "@/components/rows/RowDemo";
import { Datasets } from "@/components/Datasets";
import { getDatasetsCatalog } from "@/server/datasets/catalog";
import { getAllTopics, getCurriculumLevels } from "@/server/curriculum/catalog";
import { schemaMap } from "./schema-map";

export default function LandingPage() {
  const datasets = getDatasetsCatalog()
    .sort((a, b) => Number(b.name === "employeedb") - Number(a.name === "employeedb"))
    .map((d) => ({ ...d, tables: schemaMap(d.name) }));
  const levels = getCurriculumLevels();
  return (
    <>
      <LenisScroller />
      <Navbar />
      <main id="main-content">
        <Collection topics={getAllTopics()} />
        <div className="spread hero" id="demo">
          <HeroSlider />
          <RowDemo />
        </div>
        <section className="band">
          <div className="spread grading">
            <h2>How grading works</h2>
            <p>
              <b>Write a query</b>Use SELECT or WITH in the editor. The schema shows you which
              columns to use.
            </p>
            <p>
              <b>Run on sample data</b>Check the columns and rows MySQL returns. Revise your query
              and run it again.
            </p>
            <p>
              <b>Submit your answer</b>Two hidden datasets test how your query handles cases like
              ties and missing values.
            </p>
          </div>
        </section>
        <section id="datasets" className="spread chapter">
          <h2>{datasets.length} practice datasets</h2>
          <p>Choose a dataset to see its tables and how their keys connect.</p>
          <Datasets datasets={datasets} />
        </section>
        <section className="spread chapter directory">
          <h2>Follow the curriculum</h2>
          <div>
            {levels.map((l) => (
              <Link key={l.level} href={"/curriculum#level-" + l.level}>
                <span>Level {String(l.level).padStart(2, "0")}</span>
                {l.title}
                <ArrowUpRight size={18} />
              </Link>
            ))}
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
