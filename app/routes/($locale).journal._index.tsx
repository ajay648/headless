import {
  json,
  type MetaArgs,
  type LoaderFunctionArgs,
} from '@shopify/remix-oxygen';
import {useLoaderData} from '@remix-run/react';
import {flattenConnection, getSeoMeta, Image} from '@shopify/hydrogen';
import {useEffect, useRef, useState} from 'react';

import {PageHeader, Section} from '~/components/Text';
import {Link} from '~/components/Link';
import {IconArrow} from '~/components/Icon';
import {getImageLoadingPriority, PAGINATION_SIZE} from '~/lib/const';
import {seoPayload} from '~/lib/seo.server';
import {routeHeaders} from '~/data/cache';
import type {ArticleFragment} from 'storefrontapi.generated';

const DEFAULT_BLOG_HANDLE = 'journal';

export const headers = routeHeaders;

export const loader = async ({
  request,
  context: {storefront},
}: LoaderFunctionArgs) => {
  const {language, country} = storefront.i18n;
  let {blog} = await storefront.query(BLOGS_QUERY, {
    variables: {
      blogHandle: DEFAULT_BLOG_HANDLE,
      pageBy: PAGINATION_SIZE,
      language,
    },
  });

  if (!blog) {
    const fallback = await storefront.query(FALLBACK_BLOG_QUERY, {
      variables: {language},
    });
    blog = fallback.blogs?.nodes?.[0] ?? null;
  }

  if (!blog?.articles) {
    throw new Response('Not found', {status: 404});
  }

  const articles = flattenConnection(blog.articles).filter(Boolean).map((article) => {
    const {publishedAt} = article as ArticleFragment;
    return {
      ...(article as ArticleFragment),
      publishedAt: new Intl.DateTimeFormat(`${language}-${country}`, {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      }).format(new Date(publishedAt!)),
    };
  });

  const seo = seoPayload.blog({blog, url: request.url});

  return json({articles, blogTitle: blog.title, blogHandle: blog.handle, seo});
};

export const meta = ({matches}: MetaArgs<typeof loader>) => {
  return getSeoMeta(...matches.map((match) => (match.data as any).seo));
};

export default function Journals() {
  const {articles, blogTitle, blogHandle} = useLoaderData<typeof loader>();

  return (
    <>
      <PageHeader heading={blogTitle} />
      <Section>
        <BlogCarousel>
          {articles.map((article, i) => (
            <ArticleCard
              blogHandle={blogHandle}
              article={article}
              key={article.id}
              loading={getImageLoadingPriority(i, 2)}
            />
          ))}
        </BlogCarousel>
      </Section>
    </>
  );
}

function BlogCarousel({children}: {children: React.ReactNode}) {
  const scrollRef = useRef<HTMLOListElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const items = Array.isArray(children) ? children.length : 0;
  const showArrows = items > 4;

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
  }, [items]);

  const scrollByPage = (direction: 'left' | 'right') => {
    const node = scrollRef.current;
    if (!node) return;

    const amount = Math.max(node.clientWidth * 0.85, 280);
    node.scrollBy({
      left: direction === 'right' ? amount : -amount,
      behavior: 'smooth',
    });
  };

  return (
    <div className="relative">
      {showArrows ? (
        <>
          <button
            type="button"
            aria-label="Scroll blogs left"
            onClick={() => scrollByPage('left')}
            disabled={!canScrollLeft}
            className="hidden md:flex absolute left-0 top-1/2 z-10 -translate-y-1/2 items-center justify-center w-10 h-10 rounded-full border border-primary/20 bg-white/90 text-primary shadow-sm disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <IconArrow direction="left" />
          </button>
          <button
            type="button"
            aria-label="Scroll blogs right"
            onClick={() => scrollByPage('right')}
            disabled={!canScrollRight}
            className="hidden md:flex absolute right-0 top-1/2 z-10 -translate-y-1/2 items-center justify-center w-10 h-10 rounded-full border border-primary/20 bg-white/90 text-primary shadow-sm disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <IconArrow direction="right" />
          </button>
        </>
      ) : null}

      <ol
        ref={scrollRef}
        className="flex gap-6 overflow-x-auto scroll-smooth snap-x snap-mandatory pb-4 md:px-6 lg:px-8"
      >
        {children}
      </ol>
    </div>
  );
}

function ArticleCard({
  blogHandle,
  article,
  loading,
}: {
  blogHandle: string;
  article: ArticleFragment;
  loading?: HTMLImageElement['loading'];
}) {
  return (
    <li
      key={article.id}
      className="snap-start shrink-0 basis-[85%] sm:basis-[48%] lg:basis-[calc(25%-18px)]"
    >
      <Link
        to={`/${blogHandle}/${article.handle}`}
        className="block h-full rounded-lg border border-primary/10 bg-white p-3 transition hover:shadow-md"
      >
        {article.image && (
          <div className="card-image aspect-[3/2] overflow-hidden rounded-md bg-primary/5">
            <Image
              alt={article.image.altText || article.title}
              className="object-cover w-full h-full"
              data={article.image}
              aspectRatio="3/2"
              loading={loading}
              sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 85vw"
            />
          </div>
        )}
        <h2 className="mt-4 font-medium text-lg leading-snug">{article.title}</h2>
        <span className="block mt-1 text-sm opacity-70">{article.publishedAt}</span>
      </Link>
    </li>
  );
}

const BLOGS_QUERY = `#graphql
query Blog(
  $language: LanguageCode
  $blogHandle: String!
  $pageBy: Int!
  $cursor: String
) @inContext(language: $language) {
  blog(handle: $blogHandle) {
    handle
    title
    seo {
      title
      description
    }
    articles(first: $pageBy, after: $cursor) {
      edges {
        node {
          ...Article
        }
      }
    }
  }
}

fragment Article on Article {
  author: authorV2 {
    name
  }
  contentHtml
  handle
  id
  image {
    id
    altText
    url
    width
    height
  }
  publishedAt
  title
}
`;

const FALLBACK_BLOG_QUERY = `#graphql
query FallbackBlog($language: LanguageCode) @inContext(language: $language) {
  blogs(first: 1) {
    nodes {
      title
      handle
      seo {
        title
        description
      }
      articles(first: 12) {
        edges {
          node {
            author: authorV2 {
              name
            }
            contentHtml
            handle
            id
            image {
              id
              altText
              url
              width
              height
            }
            publishedAt
            title
          }
        }
      }
    }
  }
}
`;
