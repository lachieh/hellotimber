import { formatDate } from "../sections/date";
import type { ReactNode } from "react";
import { fields, rhythm } from "@hellotimber/ui/tokens/rhythm.stylex";
import { type as typography } from "@hellotimber/ui/tokens/font.stylex";
import type { PageBlock, Section } from "../sections/section";
import * as stylex from "@stylexjs/stylex";
import {
  DatedEntries,
  DatedEntry,
  EntryTitle,
  entryTitleLink,
  EntryDate,
  EntryWhen,
  EntryBody,
} from "@hellotimber/ui/layout/DatedEntries";
import { Kbd } from "@hellotimber/ui/controls/Kbd";
import { PageLink, RouteLink, SpecValue, TextLink } from "../shell/Link";
import { RuledList, RuledItem } from "@hellotimber/ui/layout/RuledList";
import { SpecSheet, Spec } from "@hellotimber/ui/layout/SpecSheet";
import { color } from "@hellotimber/ui/tokens/color.stylex";
import { media } from "@hellotimber/ui/tokens/rhythm.stylex";
import { SectionHeading } from "./SectionDetails";
import { InkLabel } from "@hellotimber/ui/layout/InkLabel";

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
  },
  table: { marginBottom: rhythm.three },
  group: { display: "grid", gap: rhythm.step },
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
    case "specs":
      return (
        <div {...stylex.props(styles.group)}>
          {block.title !== undefined && <InkLabel>{block.title}</InkLabel>}
          <SpecSheet label={block.title} style={styles.table}>
            {block.specs.map((spec) => (
              <Spec
                key={spec.label}
                term={
                  spec.labelLink === undefined ? (
                    spec.label
                  ) : (
                    <TextLink href={spec.labelLink.href} rel={spec.labelLink.rel}>
                      {spec.label}
                    </TextLink>
                  )
                }
              >
                <SpecValue spec={spec} />
              </Spec>
            ))}
          </SpecSheet>
        </div>
      );
    case "entries":
      return (
        <DatedEntries style={styles.table}>
          {block.entries.map((entry) => (
            <DatedEntry key={entry.title}>
              <EntryTitle>
                {entry.link === undefined ? (
                  entry.title
                ) : "page" in entry.link ? (
                  <PageLink page={entry.link.page} style={entryTitleLink}>
                    {entry.title}
                  </PageLink>
                ) : (
                  <TextLink href={entry.link.href} rel={entry.link.rel} style={entryTitleLink}>
                    {entry.title}
                  </TextLink>
                )}
              </EntryTitle>
              {entry.datetime !== undefined ? (
                <EntryDate date={entry.datetime} formatDate={formatDate} />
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

export function SectionPage({ section, children }: { section: Section; children?: ReactNode }) {
  return (
    <article {...stylex.props(styles.page)}>
      <SectionHeading section={section} />
      <div {...stylex.props(styles.body)}>
        {children}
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
        {section.kind === "phone" &&
          section.page?.map((block, i) => <Block key={i} block={block} />)}
        {section.kind === "phone" && section.page === undefined && (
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
                  <SpecValue spec={spec} />
                </Spec>
              ))}
            </SpecSheet>
          </>
        )}
      </div>
    </article>
  );
}
