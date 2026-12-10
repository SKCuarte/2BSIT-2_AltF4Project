import Link from "next/link";

type ModuleOverviewItem = {
  href: string;
  label: string;
};

export function ModuleOverview({
  title,
  titleId,
  items,
}: {
  title: string;
  titleId: string;
  items: ModuleOverviewItem[];
}) {
  return (
    <section className="module-overview" aria-labelledby={titleId}>
      <h2 id={titleId}>{title}</h2>
      <div className="module-overview-grid">
        {items.map((item) => (
          <Link
            className="module-overview-card"
            href={item.href}
            key={item.href}
          >
            {item.label}
          </Link>
        ))}
      </div>
    </section>
  );
}
