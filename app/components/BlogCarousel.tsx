import {useEffect, useRef, useState} from 'react';
import {Image} from '@shopify/hydrogen';

import {Link} from '~/components/Link';
import {Section, Heading} from '~/components/Text';
import {IconArrow} from '~/components/Icon';
import type {ArticleFragment} from 'storefrontapi.generated';

type BlogArticle = ArticleFragment & {
  publishedAt: string;
};

export function BlogCarousel({
  articles,
  blogHandle,
  title,
}: {
  articles: BlogArticle[];
  blogHandle: string;
  title?: string;

}) {
  console.log("Articles:", articles);
  const scrollRef = useRef<HTMLOListElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const showArrows = articles.length > 1;

  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;

    const updateButtons = () => {
      const maxScrollLeft = node.scrollWidth - node.clientWidth;
      setCanScrollLeft(node.scrollLeft > 8);
      setCanScrollRight(node.scrollLeft < maxScrollLeft - 8);
    };

    updateButtons();
    node.addEventListener('scroll', updateButtons, {passive: true});
    window.addEventListener('resize', updateButtons);

    return () => {
      node.removeEventListener('scroll', updateButtons);
      window.removeEventListener('resize', updateButtons);
    };
  }, [articles.length]);

  const scrollByPage = (direction: 'left' | 'right') => {
    const node = scrollRef.current;
    if (!node) return;

    const firstCard = node.querySelector('li');
    const cardWidth = firstCard?.getBoundingClientRect().width ?? node.clientWidth;
    const styles = window.getComputedStyle(node);
    const gap = Number.parseFloat(styles.columnGap || styles.gap || '0');
    const amount = cardWidth + gap;

    node.scrollBy({
      left: direction === 'right' ? amount : -amount,
      behavior: 'smooth',
    });
  };

  return (
    <Section>
      {title ? (
        <div className="mb-6 flex items-center justify-between gap-4">
          <Heading as="h2" size="lead">
            {title}
          </Heading>
          <Link to={`/${blogHandle}`} className="text-sm underline underline-offset-4">
            View all
          </Link>
        </div>
      ) : null}

      <div className="relative">
        {showArrows ? (
          <>
            <button
              type="button"
              aria-label="Scroll blogs left"
              onClick={() => scrollByPage('left')}
              disabled={!canScrollLeft}
              className="absolute left-2 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-primary/15 bg-white text-primary shadow-md transition hover:bg-primary hover:text-white disabled:cursor-not-allowed disabled:opacity-35 sm:left-3 sm:h-10 sm:w-10"
            >
              <IconArrow direction="left" />
            </button>
            <button
              type="button"
              aria-label="Scroll blogs right"
              onClick={() => scrollByPage('right')}
              disabled={!canScrollRight}
              className="absolute right-2 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-primary/15 bg-white text-primary shadow-md transition hover:bg-primary hover:text-white disabled:cursor-not-allowed disabled:opacity-35 sm:right-3 sm:h-10 sm:w-10"
            >
              <IconArrow direction="right" />
            </button>
          </>
        ) : null}

        <ol
          ref={scrollRef}
          className="hiddenScroll flex gap-4 overflow-x-auto scroll-smooth snap-x snap-mandatory px-12 py-2 sm:gap-5 sm:px-14 lg:gap-6 lg:px-16"
        >
          {articles.map((article) => (
            <li
              key={article.id}
              className="snap-start shrink-0 basis-[calc(100%-3rem)] sm:basis-[calc(50%-2.25rem)] lg:basis-[calc(33.333%-1rem)] xl:basis-[calc(25%-1.125rem)]"
            >
              <Link
                to={`/${blogHandle}/${article.handle}`}
                className="block h-full overflow-hidden rounded-xl border border-primary/10 bg-white p-3 shadow-sm transition hover:-translate-y-1 hover:shadow-lg"
              >
                {article.image && (
                  <div className="card-image aspect-[4/3] overflow-hidden rounded-lg bg-primary/5">
                    <Image
                      alt={article.image.altText || article.title}
                      className="object-cover w-full h-full"
                      data={article.image}
                      aspectRatio="4/3"
                      sizes="(min-width: 1280px) 25vw, (min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                    />
                  </div>
                )}
                <h3 className="mt-4 min-h-[3rem] text-base font-medium leading-snug sm:min-h-[3.5rem] sm:text-lg">
                  {article.title}
                </h3>
                <span className="mt-2 block text-sm opacity-70">{article.publishedAt}</span>
              </Link>
            </li>
          ))}
        </ol>
      </div>
    </Section>
  );
}
