import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles } from "@stylexjs/stylex";
import { Display, Standfirst } from "@hellotimber/ui/layout/Display";
import type { Section } from "../../content/section";
import { SECTIONS } from "../../content/sections";
import { color } from "@hellotimber/ui/tokens/color.stylex";

const styles = stylex.create({
  number: { fontWeight: 400, color: color.ink2, fontVariantNumeric: "tabular-nums" },
});

export function SectionHeading({
  section,
  standfirstStyle,
}: {
  section: Section;
  standfirstStyle?: StyleXStyles;
}) {
  const number = SECTIONS.findIndex((item) => item.id === section.id) + 1;
  return (
    <>
      <Display>
        {number > 0 && (
          <>
            <span {...stylex.props(styles.number)}>{number}</span>{" "}
          </>
        )}
        {section.label}
      </Display>
      <Standfirst style={standfirstStyle}>{section.summary}</Standfirst>
    </>
  );
}
