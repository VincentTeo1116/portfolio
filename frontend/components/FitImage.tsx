import Image from "next/image";

/** Never crops: leftover space gets a blurred copy of the image. Parent must be `relative` with `overflow-hidden`. */
export default function FitImage({
  src,
  alt,
  sizes,
  className = "",
  priority = false,
}: {
  src: string;
  alt: string;
  sizes: string;
  /** Extra classes for the sharp image, e.g. a hover zoom. */
  className?: string;
  priority?: boolean;
}) {
  return (
    <>
      {/* Backdrop is requested at thumbnail size since it's blurred anyway, so it adds almost nothing to the download. */}
      <Image src={src} alt="" aria-hidden fill sizes="96px" className="scale-125 object-cover blur-2xl brightness-90 saturate-125" />
      <Image src={src} alt={alt} fill sizes={sizes} priority={priority} className={`object-contain ${className}`} />
    </>
  );
}
