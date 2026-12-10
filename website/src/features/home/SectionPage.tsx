import { fields, rhythm, type as typography } from "../../tokens.stylex";
import type { PageBlock, Section } from "../../content/section";
import * as stylex from "@stylexjs/stylex";
import {
  DatedEntries,
  DatedEntry,
  EntryTitle,
  EntryDate,
  EntryWhen,
  EntryBody,
} from "../../components/DatedEntries";
import { Kbd } from "../../components/Kbd";
import { RouteLink, TextLink } from "../../components/Link";
import { RuledList, RuledItem } from "../../components/RuledList";
import { SpecSheet, Spec } from "../../components/SpecSheet";
import { color, media } from "@hellotimber/instrument-ui/tokens.stylex";
import { SectionHeading } from "./SectionDetails";

const styles = stylex.create({
  page: {
    display: "grid",
    gap: rhythm.three,
    maxWidth: { default: fields.sectionMeasure, [media.narrow]: "none" },
    paddingBottom: rhythm.ten,
  },
  body: {
    display: "grid",
    gap: rhythm.three,
    marginTop: rhythm.four,
    maxWidth: fields.bodyMeasure,
    fontSize: typography.reading,
    lineHeight: rhythm.five,
    textWrap: "pretty",
  },
  table: { marginBottom: rhythm.three },
  key: { fontKerning: "auto" },
  keyRow: { gridTemplateColumns: "5rem minmax(0, 1fr)" },
  keyTerm: { color: color.ink },
});

function Block({ block }: { block: PageBlock }) {
  switch (block.kind) {
    case "text":
      return <p>{block.text}</p>;
    case "list":
      return (
        <RuledList style={styles.table}>
          {block.items.map((item) => (
            <RuledItem key={item}>{item}</RuledItem>
          ))}
        </RuledList>
      );
    case "links":
      return (
        <SpecSheet style={styles.table}>
          {block.links.map((link) => (
            <Spec key={link.href} term={link.name}>
              <TextLink href={link.href} rel={link.rel}>
                {link.label}
              </TextLink>
            </Spec>
          ))}
        </SpecSheet>
      );
    case "entries":
      return (
        <DatedEntries style={styles.table}>
          {block.entries.map((entry) => (
            <DatedEntry key={entry.title}>
              <EntryTitle link={entry.link}>{entry.title}</EntryTitle>
              {entry.datetime !== undefined ? (
                <EntryDate date={entry.datetime} />
              ) : entry.when !== undefined ? (
                <EntryWhen>{entry.when}</EntryWhen>
              ) : null}
              <EntryBody>{entry.body}</EntryBody>
            </DatedEntry>
          ))}
        </DatedEntries>
      );
  }
}

export function SectionPage({ section }: { section: Section }) {
  return (
    <article {...stylex.props(styles.page)}>
      <SectionHeading section={section} />
      <div {...stylex.props(styles.body)}>
        {section.kind === "page" && section.page.map((block, i) => <Block key={i} block={block} />)}
        {section.kind === "games" && (
          <RuledList style={styles.table}>
            {section.entries.map((game) => (
              <RuledItem key={game.id}>
                <RouteLink to={game.route}>{game.label}</RouteLink>
              </RuledItem>
            ))}
          </RuledList>
        )}
        {section.kind === "phone" && (
          <>
            <SpecSheet label="Keys" style={styles.table}>
              {section.guide.map((key) => (
                <Spec
                  key={key.label}
                  term={<Kbd style={styles.key}>{key.label}</Kbd>}
                  style={styles.keyRow}
                  termStyle={styles.keyTerm}
                >
                  {key.value}
                </Spec>
              ))}
            </SpecSheet>
            <SpecSheet label={`${section.label} details`} style={styles.table}>
              {section.specs.map((spec) => (
                <Spec key={spec.label} term={spec.label}>
                  {spec.value}
                </Spec>
              ))}
            </SpecSheet>
          </>
        )}
      </div>
    </article>
  );
}
