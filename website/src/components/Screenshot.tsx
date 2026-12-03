import type { CSSProperties, ReactNode } from "react";
import { Figure } from "./Figure";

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
  const image = (
    <img
      className="fig-shot__image"
      src={src}
      alt={alt}
      width={width}
      height={height}
      // Its file's width before it loads, for a gallery that sizes its slides by their images.
      style={{ "--shot-width": `${width}px` } as CSSProperties}
      loading="lazy"
      decoding="async"
    />
  );
  const shot =
    href === undefined ? (
      image
    ) : (
      <a className="fig-shot__link" href={href}>
        {image}
      </a>
    );
  return caption === undefined ? (
    <div className="fig-shot">{shot}</div>
  ) : (
    <Figure kind="screenshot" caption={caption}>
      {shot}
    </Figure>
  );
}
