import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { BRAND_NAME } from "@/config/brand";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { getCurriculumLevels, getAllTopics } from "@/server/curriculum/catalog";

export const metadata: Metadata = {
  title: "Curriculum - " + BRAND_NAME,
  description: "Browse the MySQL 8.4 curriculum and interactive practice topics.",
};

export default function CurriculumPage() {
  const levels = getCurriculumLevels();
  const topics = getAllTopics();
  return (
    <>
      <Navbar />
      <main id="main-content" className="spread chapter curriculum">
        <h1>SQL Learning Path</h1>
        <p>
          <span className="normal-case">OPEN CURRICULUM</span> · {levels.length} levels ·{" "}
          <span>{levels.reduce((n, l) => n + l.questionCount, 0)} problems</span>
        </p>
        <ol className="pathway">
          {levels.map((l) => {
            const modules = topics.filter((t) => t.level === l.level);
            return (
              <li key={l.level} id={"level-" + l.level}>
                <div className="marker">Level {String(l.level).padStart(2, "0")}</div>
                <div>
                  <h2>{l.title}</h2>
                  <small className="text-muted">{l.questionCount} Interactive Problems</small>
                  <p>{l.description}</p>
                  {modules.map((t) => (
                    <Link prefetch={false} href={"/curriculum/" + t.slug} key={t.slug}>
                      <div>
                        <h3>{t.title}</h3>
                        <p>{t.description}</p>
                      </div>
                      <span>
                        {t.questionCount} questions <ArrowRight size={18} />
                      </span>
                    </Link>
                  ))}
                  {!modules.length && <small>No practice questions yet</small>}
                </div>
              </li>
            );
          })}
        </ol>
      </main>
      <Footer />
    </>
  );
}
