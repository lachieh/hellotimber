import * as stylex from "@stylexjs/stylex";
import { use, type ReactNode } from "react";
import { GallerySlideContext } from "./Gallery";
import { TextLink } from "./Link";
import { Figure } from "./Figure";

const styles = stylex.create({
  image: { display: "block", width: "100%", height: "auto" },
  slideImage: (width: number) => ({ width: `min(${width}px, 85cqi)` }),
  link: { display: "block" },
});

/**
 * A screenshot, linked to the page it shows when `href` is given: a numbered figure with its
 * caption, or with no caption just the image (inside a TL;DR, say). A post imports its images
 * from its own folder; `width` and `height` are the file's, so the page doesn't jump as it
 * loads.
 */
export function Screenshot({
  src,
  alt,
  width,
  height,
  href,
  caption,
}: {
  src: string;
  alt: string;
  width: number;
  height: number;
  href?: string;
  caption?: ReactNode;
}) {
  const shot = <ScreenshotBody src={src} alt={alt} width={width} height={height} href={href} />;
  return caption === undefined ? (
    <div>{shot}</div>
  ) : (
    <Figure kind="screenshot" caption={caption}>
      {shot}
    </Figure>
  );
}

function ScreenshotBody({
  src,
  alt,
  width,
  height,
  href,
}: {
  src: string;
  alt: string;
  width: number;
  height: number;
  href?: string;
}) {
  const inSlide = use(GallerySlideContext);
  const image = (
    <img
      {...stylex.props(styles.image, inSlide && styles.slideImage(width))}
      src={src}
      alt={alt}
      width={width}
      height={height}
      loading="lazy"
      decoding="async"
    />
  );
  return href === undefined ? (
    image
  ) : (
    <TextLink style={styles.link} href={href}>
      {image}
    </TextLink>
  );
}
