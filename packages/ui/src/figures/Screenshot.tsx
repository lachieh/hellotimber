import * as stylex from "@stylexjs/stylex";
import { use, type ReactNode } from "react";
import { GallerySlideContext } from "./Gallery";
import { TextLink } from "../text-link";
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
  Link = TextLink,
  caption,
}: {
  src: string;
  alt: string;
  width: number;
  height: number;
  href?: string;
  Link?: typeof TextLink;
  caption?: ReactNode;
}) {
  const shot = (
    <ScreenshotBody src={src} alt={alt} width={width} height={height} href={href} Link={Link} />
  );
  return caption === undefined ? <div>{shot}</div> : <Figure caption={caption}>{shot}</Figure>;
}

function ScreenshotBody({
  src,
  alt,
  width,
  height,
  href,
  Link,
}: {
  src: string;
  alt: string;
  width: number;
  height: number;
  href?: string;
  Link: typeof TextLink;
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
    <Link style={styles.link} href={href}>
      {image}
    </Link>
  );
}
