import {
  defer,
  type MetaArgs,
  type LoaderFunctionArgs,
} from '@shopify/remix-oxygen';
import {Suspense} from 'react';
import {Await, useLoaderData} from '@remix-run/react';
import {flattenConnection, getSeoMeta} from '@shopify/hydrogen';

import {BlogCarousel} from '~/components/BlogCarousel';
import {Hero} from '~/components/Hero';
import {
  HomeBannerSlider,
  type HomeBannerSlide,
} from '~/components/HomeBannerSlider';
import {FeaturedCollections} from '~/components/FeaturedCollections';
import {ProductSwimlane} from '~/components/ProductSwimlane';
import {MEDIA_FRAGMENT, PRODUCT_CARD_FRAGMENT} from '~/data/fragments';
import {getHeroPlaceholder} from '~/lib/placeholders';
import {seoPayload} from '~/lib/seo.server';
import {routeHeaders} from '~/data/cache';
import type {ArticleFragment} from 'storefrontapi.generated';

export const headers = routeHeaders;

export async function loader(args: LoaderFunctionArgs) {
  const {params, context} = args;
  const {language, country} = context.storefront.i18n;

  if (
    params.locale &&
    params.locale.toLowerCase() !== `${language}-${country}`.toLowerCase()
  ) {
    // If the locale URL param is defined, yet we still are on `EN-US`
    // the the locale param must be invalid, send to the 404 page
    throw new Response(null, {status: 404});
  }

  // Start fetching non-critical data without blocking time to first byte
  const deferredData = loadDeferredData(args);

  // Await the critical data required to render initial state of the page
  const criticalData = await loadCriticalData(args);

  return defer({...deferredData, ...criticalData});
}

/**
 * Load data necessary for rendering content above the fold. This is the critical data
 * needed to render the page. If it's unavailable, the whole page should 400 or 500 error.
 */
async function loadCriticalData({context, request}: LoaderFunctionArgs) {
  const [{shop, hero, homepageSlides, homepageSliderGroups}] = await Promise.all([
    context.storefront.query(HOMEPAGE_SEO_QUERY, {
      variables: {
        handle: 'freestyle',
        country: context.storefront.i18n.country,
        language: context.storefront.i18n.language,
      },
    }),
    // Add other queries here, so that they are loaded in parallel
  ]);

  return {
    shop,
    primaryHero: hero,
    homepageSlides: [
      ...mapHomepageSlides(homepageSlides?.nodes ?? []),
      ...mapHomepageSliderGroups(homepageSliderGroups?.nodes ?? []),
    ],
    seo: seoPayload.home({url: request.url}),
  };
}

/**
 * Load data for rendering content below the fold. This data is deferred and will be
 * fetched after the initial page load. If it's unavailable, the page should still 200.
 * Make sure to not throw any errors here, as it will cause the page to 500.
 */
function loadDeferredData({context}: LoaderFunctionArgs) {
  const {language, country} = context.storefront.i18n;

  const featuredProducts = context.storefront
    .query(HOMEPAGE_FEATURED_PRODUCTS_QUERY, {
      variables: {
        /**
         * Country and language properties are automatically injected
         * into all queries. Passing them is unnecessary unless you
         * want to override them from the following default:
         */
        country,
        language,
      },
    })
    .catch((error) => {
      // Log query errors, but don't throw them so the page can still render
      // eslint-disable-next-line no-console
      console.error(error);
      return null;
    });

  const secondaryHero = context.storefront
    .query(COLLECTION_HERO_QUERY, {
      variables: {
        handle: 'backcountry',
        country,
        language,
      },
    })
    .catch((error) => {
      // Log query errors, but don't throw them so the page can still render
      // eslint-disable-next-line no-console
      console.error(error);
      return null;
    });

  const featuredCollections = context.storefront
    .query(FEATURED_COLLECTIONS_QUERY, {
      variables: {
        country,
        language,
      },
    })
    .catch((error) => {
      // Log query errors, but don't throw them so the page can still render
      // eslint-disable-next-line no-console
      console.error(error);
      return null;
    });

  const tertiaryHero = context.storefront
    .query(COLLECTION_HERO_QUERY, {
      variables: {
        handle: 'winter-2022',
        country,
        language,
      },
    })
    .catch((error) => {
      // Log query errors, but don't throw them so the page can still render
      // eslint-disable-next-line no-console
      console.error(error);
      return null;
    });

  const homepageBlogs = context.storefront
    .query(HOMEPAGE_BLOGS_QUERY, {
      variables: {
        blogHandle: 'journal',
        language,
      },
    })
    .then((response) => {
      let blog = response.blog;

      if (!blog) {
        blog = response.blogs?.nodes?.[0] ?? null;
      }

      if (!blog?.articles) {
        return null;
      }

      const articles = flattenConnection(blog.articles)
        .filter(Boolean)
        .map((article) => {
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

      return {
        blogHandle: blog.handle,
        articles,
      };
    })
    .catch((error) => {
      // eslint-disable-next-line no-console
      console.error(error);
      return null;
    });

  return {
    featuredProducts,
    secondaryHero,
    featuredCollections,
    tertiaryHero,
    homepageBlogs,
  };
}

export const meta = ({matches}: MetaArgs<typeof loader>) => {
  return getSeoMeta(...matches.map((match) => (match.data as any).seo));
};

export default function Homepage() {
  const {
    primaryHero,
    homepageSlides,
    secondaryHero,
    tertiaryHero,
    featuredCollections,
    featuredProducts,
    homepageBlogs,
  } = useLoaderData<typeof loader>();

  // TODO: skeletons vs placeholders
  const skeletons = getHeroPlaceholder([{}, {}, {}]);

  return (
    <>
      {homepageSlides.length > 0 ? (
        <HomeBannerSlider slides={homepageSlides} />
      ) : primaryHero ? (
        <Hero {...primaryHero} height="full" top loading="eager" />
      ) : null}

      {featuredProducts && (
        <Suspense>
          <Await resolve={featuredProducts}>
            {(response) => {
              if (
                !response ||
                !response?.products ||
                !response?.products?.nodes
              ) {
                return <></>;
              }
              return (
                <ProductSwimlane
                  products={response.products}
                  title="Featured Products"
                  count={4}
                />
              );
            }}
          </Await>
        </Suspense>
      )}

      {secondaryHero && (
        <Suspense fallback={<Hero {...skeletons[1]} />}>
          <Await resolve={secondaryHero}>
            {(response) => {
              if (!response || !response?.hero) {
                return <></>;
              }
              return <Hero {...response.hero} />;
            }}
          </Await>
        </Suspense>
      )}

      {featuredCollections && (
        <Suspense>
          <Await resolve={featuredCollections}>
            {(response) => {
              if (
                !response ||
                !response?.collections ||
                !response?.collections?.nodes
              ) {
                return <></>;
              }
              return (
                <FeaturedCollections
                  collections={response.collections}
                  title="Collections"
                />
              );
            }}
          </Await>
        </Suspense>
      )}

      {tertiaryHero && (
        <Suspense fallback={<Hero {...skeletons[2]} />}>
          <Await resolve={tertiaryHero}>
            {(response) => {
              if (!response || !response?.hero) {
                return <></>;
              }
              return <Hero {...response.hero} />;
            }}
          </Await>
        </Suspense>
      )}

      {homepageBlogs && (
        <Suspense>
          <Await resolve={homepageBlogs}>
            {(response) => {
              if (!response?.articles?.length || !response.blogHandle) {
                return <></>;
              }

              return (
                <BlogCarousel
                  articles={response.articles}
                  blogHandle={response.blogHandle}
                  title="Latest Journal"
                />
              );
            }}
          </Await>
        </Suspense>
      )}
    </>
  );
}

function mapHomepageSlides(slides: HomepageSlideMetaobject[]) {
  const mappedSlides: HomeBannerSlide[] = [];

  for (const slide of slides) {
    const getField = (key: string) =>
      slide.fields?.find((field) => field?.key === key);

    const getValue = (key: string) => getField(key)?.value ?? '';
    const getImage = (key: string) => {
      const reference = getField(key)?.reference;

      if (reference?.__typename === 'MediaImage' && reference.image?.url) {
        return reference.image;
      }

      return null;
    };

    const heading = getValue('heading') || getValue('title');
    if (!heading) continue;

    mappedSlides.push({
      id: slide.id,
      heading,
      subheading: getValue('subheading') || getValue('byline') || undefined,
      ctaText: getValue('cta_text') || getValue('button_text') || undefined,
      ctaLink: getValue('cta_link') || getValue('button_link') || undefined,
      image: getImage('image') || getImage('desktop_image'),
      mobileImage: getImage('mobile_image'),
    });
  }

  return mappedSlides;
}

type HomepageSlideMetaobject = {
  id: string;
  fields?: Array<{
    key?: string | null;
    value?: string | null;
    reference?: {
      __typename?: string;
      image?: {
        url: string;
        altText?: string | null;
        width?: number | null;
        height?: number | null;
      } | null;
    } | null;
  } | null> | null;
};

type HomepageSliderGroupMetaobject = {
  id: string;
  fields?: Array<{
    key?: string | null;
    value?: string | null;
    references?: {
      nodes?: Array<{
        __typename?: string;
        image?: {
          url: string;
          altText?: string | null;
          width?: number | null;
          height?: number | null;
        } | null;
      } | null> | null;
    } | null;
  } | null> | null;
};

function mapHomepageSliderGroups(groups: HomepageSliderGroupMetaobject[]) {
  const slides: HomeBannerSlide[] = [];

  for (const group of groups) {
    const sliderField = group.fields?.find((field) => field?.key === 'slider');
    const images =
      sliderField?.references?.nodes?.filter(
        (
          node,
        ): node is {
          __typename?: string;
          image: {
            url: string;
            altText?: string | null;
            width?: number | null;
            height?: number | null;
          };
        } => node?.__typename === 'MediaImage' && Boolean(node.image?.url),
      ) ?? [];

    images.forEach((image, index) => {
      slides.push({
        id: `${group.id}-${index}`,
        image: image.image,
        mobileImage: image.image,
      });
    });
  }

  return slides;
}

const COLLECTION_CONTENT_FRAGMENT = `#graphql
  fragment CollectionContent on Collection {
    id
    handle
    title
    descriptionHtml
    heading: metafield(namespace: "hero", key: "title") {
      value
    }
    byline: metafield(namespace: "hero", key: "byline") {
      value
    }
    cta: metafield(namespace: "hero", key: "cta") {
      value
    }
    spread: metafield(namespace: "hero", key: "spread") {
      reference {
        ...Media
      }
    }
    spreadSecondary: metafield(namespace: "hero", key: "spread_secondary") {
      reference {
        ...Media
      }
    }
  }
  ${MEDIA_FRAGMENT}
` as const;

const HOMEPAGE_SEO_QUERY = `#graphql
  query seoCollectionContent($handle: String, $country: CountryCode, $language: LanguageCode)
  @inContext(country: $country, language: $language) {
    hero: collection(handle: $handle) {
      ...CollectionContent
    }
    homepageSlides: metaobjects(type: "homepage_slide", first: 8) {
      nodes {
        id
        fields {
          key
          value
          reference {
            ... on MediaImage {
              __typename
              image {
                url
                altText
                width
                height
              }
            }
          }
        }
      }
    }
    homepageSliderGroups: metaobjects(type: "home_page_slider", first: 4) {
      nodes {
        id
        fields {
          key
          value
          references(first: 12) {
            nodes {
              ... on MediaImage {
                __typename
                image {
                  url
                  altText
                  width
                  height
                }
              }
            }
          }
        }
      }
    }
    shop {
      name
      description
    }
  }
  ${COLLECTION_CONTENT_FRAGMENT}
` as const;

const COLLECTION_HERO_QUERY = `#graphql
  query heroCollectionContent($handle: String, $country: CountryCode, $language: LanguageCode)
  @inContext(country: $country, language: $language) {
    hero: collection(handle: $handle) {
      ...CollectionContent
    }
  }
  ${COLLECTION_CONTENT_FRAGMENT}
` as const;

// @see: https://shopify.dev/api/storefront/current/queries/products
export const HOMEPAGE_FEATURED_PRODUCTS_QUERY = `#graphql
  query homepageFeaturedProducts($country: CountryCode, $language: LanguageCode)
  @inContext(country: $country, language: $language) {
    products(first: 8) {
      nodes {
        ...ProductCard
      }
    }
  }
  ${PRODUCT_CARD_FRAGMENT}
` as const;

// @see: https://shopify.dev/api/storefront/current/queries/collections
export const FEATURED_COLLECTIONS_QUERY = `#graphql
  query homepageFeaturedCollections($country: CountryCode, $language: LanguageCode)
  @inContext(country: $country, language: $language) {
    collections(
      first: 4,
      sortKey: UPDATED_AT
    ) {
      nodes {
        id
        title
        handle
        image {
          altText
          width
          height
          url
        }
      }
    }
  }
` as const;

const HOMEPAGE_BLOGS_QUERY = `#graphql
  query homepageBlogs($blogHandle: String!, $language: LanguageCode)
  @inContext(language: $language) {
    blog(handle: $blogHandle) {
      handle
      articles(first: 8) {
        edges {
          node {
            ...HomepageArticle
          }
        }
      }
    }
    blogs(first: 1) {
      nodes {
        handle
        articles(first: 8) {
          edges {
            node {
              ...HomepageArticle
            }
          }
        }
      }
    }
  }

  fragment HomepageArticle on Article {
    handle
    id
    title
    publishedAt
    image {
      id
      altText
      url
      width
      height
    }
  }
` as const;
