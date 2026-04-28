import {useState} from 'react';
import {Image} from '@shopify/hydrogen';

import {IconArrow} from '~/components/Icon';
import {Link} from '~/components/Link';

export type HomeBannerSlide = {
  id: string;
  heading?: string;
  subheading?: string;
  ctaText?: string;
  ctaLink?: string;
  image?: {
    url: string;
    altText?: string | null;
    width?: number | null;
    height?: number | null;
  } | null;
  mobileImage?: {
    url: string;
    altText?: string | null;
    width?: number | null;
    height?: number | null;
  } | null;
};

export function HomeBannerSlider({slides}: {slides: HomeBannerSlide[]}) {
  const [activeIndex, setActiveIndex] = useState(0);

  if (!slides.length) return null;

  const activeSlide = slides[activeIndex];

  return (
    <section className="relative -mt-nav overflow-hidden bg-primary text-contrast">
      <div className="relative h-[72svh] min-h-[28rem] w-full md:h-[78svh] md:min-h-[34rem]">
        <div className="absolute inset-0">
          {activeSlide.mobileImage?.url ? (
            <Image
              alt={
                activeSlide.mobileImage.altText ||
                activeSlide.heading ||
                'Homepage banner'
              }
              className="h-full w-full object-cover md:hidden"
              data={activeSlide.mobileImage}
              sizes="100vw"
            />
          ) : null}
          {activeSlide.image?.url ? (
            <Image
              alt={
                activeSlide.image.altText ||
                activeSlide.heading ||
                'Homepage banner'
              }
              className="hidden h-full w-full object-cover md:block"
              data={activeSlide.image}
              sizes="100vw"
            />
          ) : activeSlide.mobileImage?.url ? (
            <Image
              alt={
                activeSlide.mobileImage.altText ||
                activeSlide.heading ||
                'Homepage banner'
              }
              className="hidden h-full w-full object-cover md:block"
              data={activeSlide.mobileImage}
              sizes="100vw"
            />
          ) : (
            <div className="h-full w-full bg-[radial-gradient(circle_at_top_left,_rgba(255,255,255,0.18),_transparent_35%),linear-gradient(135deg,_rgba(255,255,255,0.08),_rgba(0,0,0,0.3))]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/35 to-black/10" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent" />
        </div>

        {activeSlide.heading || activeSlide.subheading || activeSlide.ctaText ? (
          <div className="relative z-10 flex h-full items-end px-6 pb-12 pt-24 sm:px-8 md:px-12 md:pb-16 lg:px-16">
            <div className="max-w-xl">
              <p className="mb-3 text-xs font-semibold uppercase tracking-[0.3em] text-white/70">
                Home Banner
              </p>
              {activeSlide.heading ? (
                <h1 className="max-w-[12ch] text-4xl font-semibold leading-none sm:text-5xl md:text-6xl">
                  {activeSlide.heading}
                </h1>
              ) : null}
              {activeSlide.subheading ? (
                <p className="mt-4 max-w-lg text-sm leading-6 text-white/80 sm:text-base">
                  {activeSlide.subheading}
                </p>
              ) : null}
              {activeSlide.ctaText && activeSlide.ctaLink ? (
                <div className="mt-7">
                  <BannerLink
                    href={activeSlide.ctaLink}
                    className="inline-flex min-h-[3rem] items-center rounded-full bg-white px-6 py-3 text-sm font-medium text-primary transition hover:bg-white/90"
                  >
                    {activeSlide.ctaText}
                  </BannerLink>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}

        {slides.length > 1 ? (
          <>
            <button
              type="button"
              aria-label="Previous banner"
              onClick={() =>
                setActiveIndex((current) =>
                  current === 0 ? slides.length - 1 : current - 1,
                )
              }
              className="absolute left-4 top-1/2 z-20 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-black/20 text-white backdrop-blur-sm transition hover:bg-black/35 md:left-6"
            >
              <IconArrow direction="left" />
            </button>
            <button
              type="button"
              aria-label="Next banner"
              onClick={() =>
                setActiveIndex((current) =>
                  current === slides.length - 1 ? 0 : current + 1,
                )
              }
              className="absolute right-4 top-1/2 z-20 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-black/20 text-white backdrop-blur-sm transition hover:bg-black/35 md:right-6"
            >
              <IconArrow direction="right" />
            </button>

            <div className="absolute bottom-5 left-1/2 z-20 flex -translate-x-1/2 gap-2">
              {slides.map((slide, index) => (
                <button
                  key={slide.id}
                  type="button"
                  aria-label={`Go to banner ${index + 1}`}
                  aria-pressed={activeIndex === index}
                  onClick={() => setActiveIndex(index)}
                  className={`h-2.5 rounded-full transition ${
                    activeIndex === index
                      ? 'w-8 bg-white'
                      : 'w-2.5 bg-white/45 hover:bg-white/70'
                  }`}
                />
              ))}
            </div>
          </>
        ) : null}
      </div>
    </section>
  );
}

function BannerLink({
  href,
  className,
  children,
}: {
  href: string;
  className: string;
  children: React.ReactNode;
}) {
  if (href.startsWith('http')) {
    return (
      <a href={href} className={className} target="_blank" rel="noreferrer">
        {children}
      </a>
    );
  }

  return (
    <Link to={href} className={className}>
      {children}
    </Link>
  );
}
