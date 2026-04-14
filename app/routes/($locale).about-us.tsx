import {
  json,
  type LoaderFunctionArgs,
  type MetaArgs,
} from '@shopify/remix-oxygen';
import {useLoaderData} from '@remix-run/react';
import {getSeoMeta} from '@shopify/hydrogen';

import {PageHeader, Section} from '~/components/Text';
import {routeHeaders} from '~/data/cache';
import {seoPayload} from '~/lib/seo.server';

export const headers = routeHeaders;

export async function loader({request, context}: LoaderFunctionArgs) {
  const {language} = context.storefront.i18n;

  try {
    const response = await context.storefront.query(
      ABOUT_US_QUERY,
      {
        variables: {
          handle: 'about-us',
          language,
        },
      },
    );

    console.log('=== GRAPHQL RESPONSE ===');
    console.log('Page:', response.page?.title);
    console.log('Metaobjects count:', response.aboutUsMetaobjects?.nodes?.length ?? 0);
    console.log('Full response:', JSON.stringify(response, null, 2));

    const {page, aboutUsMetaobjects} = response;

    if (!page) {
      throw new Response('Page not found', {status: 404});
    }

    const seo = seoPayload.page({page, url: request.url});

    return json({page, aboutUsMetaobjects, seo});
  } catch (error: any) {
    console.error('=== LOADER ERROR ===');
    console.error('Error:', error?.message || error);
    console.error('Full error:', error);
    throw error;
  }
}

export const meta = ({matches}: MetaArgs<typeof loader>) => {
  return getSeoMeta(...matches.map((match) => (match.data as any).seo));
};

export default function AboutUsPage() {
  const {page, aboutUsMetaobjects} = useLoaderData<typeof loader>();

  const sections =
    aboutUsMetaobjects?.nodes?.filter((node: any) => node?.id) ?? [];

  console.log('=== COMPONENT RENDER ===');
  console.log('Page title:', page?.title);
  console.log('Sections available:', sections.length);
  if (sections.length > 0) {
    console.log('First section:', sections[0]);
  }

  return (
    <>
      <PageHeader heading={page.title} />

      <Section padding="x">
        {sections.length > 0 ? (
          <div className="space-y-16">
            {sections.map((section: any) => (
              <MetaobjectSection key={section.id} section={section} />
            ))}
          </div>
        ) : page.body ? (
          <div
            dangerouslySetInnerHTML={{__html: page.body}}
            className="prose max-w-none"
          />
        ) : (
          <div className="bg-yellow-50 border border-yellow-200 p-4 rounded text-sm">
            <p className="font-semibold">No content available</p>
            <p className="text-gray-600">
              Metaobjects available: {aboutUsMetaobjects?.nodes?.length ?? 0}
            </p>
            <p className="text-gray-600">
              Page body: {page?.body ? 'Yes' : 'No'}
            </p>
          </div>
        )}
      </Section>
    </>
  );
}

function MetaobjectSection({section}: {section: any}) {
  const getField = (key: string) =>
    section.fields?.find((f: any) => f?.key === key);

  const getValue = (key: string) => getField(key)?.value ?? '';

  const getImage = (key: string) => {
    const field = getField(key);
    return field?.reference?.image ?? null;
  };

  const title =
    getValue('title') ||
    getValue('heading') ||
    '';

  const content =
    getValue('richtex') || // your field from screenshot
    getValue('richtext') ||
    getValue('content') ||
    getValue('description');

  const image =
    getImage('image') ||
    getImage('media') ||
    getImage('banner_image');

  const renderedContent = normalizeContent(content);

  return (
    <article className="grid md:grid-cols-2 gap-10 items-center">
      {image?.url && (
        <div>
          <img
            src={image.url}
            alt={image.altText || title}
            width={image.width}
            height={image.height}
            className="w-full h-auto rounded-lg"
            loading="lazy"
          />
        </div>
      )}

      <div className="space-y-4">
        {title && (
          <h2 className="text-3xl font-semibold">{title}</h2>
        )}

        {renderedContent && (
          <div
            dangerouslySetInnerHTML={{__html: renderedContent}}
            className="prose max-w-none"
          />
        )}
      </div>
    </article>
  );
}

function normalizeContent(content: string) {
  if (!content) return '';

  if (content.trim().startsWith('<')) return content;

  try {
    const parsed = JSON.parse(content);

    if (parsed?.type === 'root' || parsed?.children) {
      const text = collectText(parsed).trim();
      return text ? `<p>${escapeHtml(text)}</p>` : '';
    }
  } catch {}

  return `<p>${escapeHtml(content)}</p>`;
}

function collectText(node: any): string {
  if (!node) return '';
  if (node.type === 'text') return node.value ?? '';
  if (!Array.isArray(node.children)) return '';
  return node.children.map((child: any) => collectText(child)).join(' ');
}

function escapeHtml(input: string) {
  return input
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const ABOUT_US_QUERY = `#graphql
query AboutUsPage($language: LanguageCode, $handle: String!)
@inContext(language: $language) {

  page(handle: $handle) {
    id
    title
    body
    seo {
      title
      description
    }
  }

  aboutUsMetaobjects: metaobjects(type: "about_us", first: 20) {
    nodes {
      id
      type
      fields {
        key
        value
        reference {
          ... on MediaImage {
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
`;