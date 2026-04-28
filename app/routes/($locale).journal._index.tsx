import {
  json,
  type MetaArgs,
  type LoaderFunctionArgs,
} from '@shopify/remix-oxygen';
import {useLoaderData} from '@remix-run/react';
import {flattenConnection, getSeoMeta} from '@shopify/hydrogen';

import {PageHeader} from '~/components/Text';
import {BlogCarousel} from '~/components/BlogCarousel';
import {PAGINATION_SIZE} from '~/lib/const';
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
      <BlogCarousel articles={articles} blogHandle={blogHandle} />
    </>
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
