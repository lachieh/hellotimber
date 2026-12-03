import type { PageBlock, Section } from "../content/section";
import { SectionHeading, SpecSheet } from "./SectionDetails";

function Block({ block }: { block: PageBlock }) {
  switch (block.kind) {
    case "text":
      return <p>{block.text}</p>;
    case "list":
      return (
        <ul className="cat-list">
          {block.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      );
    case "links":
      return (
        <dl className="cat-specs">
          {block.links.map((link) => (
            <div key={link.href}>
              <dt>{link.name}</dt>
              <dd>
                <a href={link.href} rel={link.rel}>
                  {link.label}
                </a>
              </dd>
            </div>
          ))}
        </dl>
      );
    case "entries":
      return (
        <ul className="cat-entries">
          {block.entries.map((entry) => (
            <li key={entry.title}>
              <h2>{entry.title}</h2>
              <p className="cat-entries__when">
                {entry.datetime === undefined ? (
                  entry.when
                ) : (
                  <time dateTime={entry.datetime}>{entry.when}</time>
                )}
              </p>
              <p className="cat-entries__body">
                {entry.body}
                {entry.link !== undefined && (
                  <>
                    {" "}
                    <a href={entry.link.href} rel={entry.link.rel}>
                      {entry.link.label}
                    </a>
                  </>
                )}
              </p>
            </li>
          ))}
        </ul>
      );
  }
}

export function SectionPage({ section }: { section: Section }) {
  return (
    <article className="cat-page">
      <SectionHeading section={section} />
      <div className="cat-page__body">
        {section.kind === "page" ? (
          section.page.map((block, i) => <Block key={i} block={block} />)
        ) : (
          <>
            <dl className="cat-specs cat-keys" aria-label="Keys">
              {section.guide.map((key) => (
                <div key={key.label}>
                  <dt>
                    <kbd>{key.label}</kbd>
                  </dt>
                  <dd>{key.value}</dd>
                </div>
              ))}
            </dl>
            <SpecSheet specs={section.specs} label={`${section.label} details`} />
          </>
        )}
      </div>
    </article>
  );
}
