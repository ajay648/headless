import {
  json,
  redirect,
  type MetaArgs,
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
} from '@shopify/remix-oxygen';
import {
  Form,
  useActionData,
  useLoaderData,
  useNavigation,
  useSearchParams,
} from '@remix-run/react';
import invariant from 'tiny-invariant';
import {getSeoMeta} from '@shopify/hydrogen';

import {Input} from '~/components/Input';
import {PageHeader, Section} from '~/components/Text';
import {routeHeaders} from '~/data/cache';
import {seoPayload} from '~/lib/seo.server';

export const headers = routeHeaders;

const CONTACT_PAGE_HANDLES = new Set(['contact', 'contact-us']);

type ActionData = {
  error?: string;
  fieldErrors?: {
    name?: string;
    email?: string;
    message?: string;
  };
  values?: {
    name: string;
    email: string;
    phone: string;
    message: string;
  };
};

export async function loader({request, params, context}: LoaderFunctionArgs) {
  invariant(params.pageHandle, 'Missing page handle');

  const {page} = await context.storefront.query(PAGE_QUERY, {
    variables: {
      handle: params.pageHandle,
      language: context.storefront.i18n.language,
    },
  });

  if (!page) {
    throw new Response(null, {status: 404});
  }

  const seo = seoPayload.page({page, url: request.url});

  return json({page, seo});
}

export async function action({request, params, context}: ActionFunctionArgs) {
  invariant(params.pageHandle, 'Missing page handle');

  if (!CONTACT_PAGE_HANDLES.has(params.pageHandle)) {
    throw new Response('Method Not Allowed', {status: 405});
  }

  const formData = await request.formData();
  const name = String(formData.get('name') || '').trim();
  const email = String(formData.get('email') || '').trim();
  const phone = String(formData.get('phone') || '').trim();
  const message = String(formData.get('message') || '').trim();

  const values = {name, email, phone, message};
  const fieldErrors: ActionData['fieldErrors'] = {};

  if (!name) fieldErrors.name = 'Name is required.';
  if (!email) {
    fieldErrors.email = 'Email is required.';
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    fieldErrors.email = 'Enter a valid email address.';
  }
  if (!message) fieldErrors.message = 'Message is required.';

  if (fieldErrors.name || fieldErrors.email || fieldErrors.message) {
    return json<ActionData>(
      {
        error: 'Please fix the highlighted fields.',
        fieldErrors,
        values,
      },
      {status: 400},
    );
  }

  const storeDomain = normalizeStoreDomain(context.env.PUBLIC_STORE_DOMAIN);
  const body = new URLSearchParams({
    form_type: 'contact',
    utf8: 'true',
    'contact[name]': name,
    'contact[email]': email,
    'contact[phone]': phone,
    'contact[body]': message,
  });

  try {
    const response = await fetch(`${storeDomain}/contact`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body,
    });

    if (!response.ok) {
      throw new Error(`Contact submission failed with ${response.status}`);
    }

    const url = new URL(request.url);
    url.searchParams.set('contact', 'success');
    return redirect(`${url.pathname}${url.search}`);
  } catch (error) {
    console.error('Contact form submission error:', error);
    return json<ActionData>(
      {
        error: 'We could not send your message right now. Please try again.',
        values,
      },
      {status: 500},
    );
  }
}

export const meta = ({matches}: MetaArgs<typeof loader>) => {
  return getSeoMeta(...matches.map((match) => (match.data as any).seo));
};

export default function Page() {
  const {page} = useLoaderData<typeof loader>();
  const actionData = useActionData<ActionData>();
  const navigation = useNavigation();
  const [searchParams] = useSearchParams();
  const isSubmitting = navigation.state === 'submitting';
  const isContactPage = CONTACT_PAGE_HANDLES.has(page.handle);
  const isSuccess = searchParams.get('contact') === 'success';

  return (
    <>
      <PageHeader heading={page.title} />
      <Section padding="x" className="pb-16">
        {page.body ? (
          <div
            dangerouslySetInnerHTML={{__html: page.body}}
            className="prose mb-10 max-w-none dark:prose-invert"
          />
        ) : null}

        {isContactPage ? (
          <div className="mx-auto max-w-3xl rounded-2xl border border-primary/10 bg-white p-6 shadow-sm sm:p-8">
            <div className="mb-6">
              <h2 className="text-2xl font-semibold">Send us a message</h2>
              <p className="mt-2 text-sm opacity-70">
                We&apos;ll get back to you as soon as possible.
              </p>
            </div>

            {isSuccess ? (
              <div className="mb-6 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
                Your message has been sent successfully.
              </div>
            ) : null}

            {actionData?.error ? (
              <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {actionData.error}
              </div>
            ) : null}

            <Form method="post" className="grid gap-5">
              <div className="grid gap-5 md:grid-cols-2">
                <Field
                  label="Name"
                  name="name"
                  variant="search"
                  autoComplete="name"
                  defaultValue={actionData?.values?.name}
                  error={actionData?.fieldErrors?.name}
                />
                <Field
                  label="Email"
                  name="email"
                  type="email"
                  variant="search"
                  autoComplete="email"
                  defaultValue={actionData?.values?.email}
                  error={actionData?.fieldErrors?.email}
                />
              </div>

              <Field
                label="Phone"
                name="phone"
                type="tel"
                variant="search"
                autoComplete="tel"
                defaultValue={actionData?.values?.phone}
              />

              <div className="grid gap-2">
                <label htmlFor="message" className="text-sm font-medium">
                  Message
                </label>
                <textarea
                  id="message"
                  name="message"
                  rows={6}
                  defaultValue={actionData?.values?.message}
                  className="w-full rounded border border-primary/20 px-3 py-3 text-primary/90 focus:border-primary/50 focus:outline-none focus:ring-0"
                />
                {actionData?.fieldErrors?.message ? (
                  <p className="text-sm text-red-600">{actionData.fieldErrors.message}</p>
                ) : null}
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex min-h-[3rem] items-center justify-center rounded bg-primary px-6 py-3 text-contrast transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSubmitting ? 'Sending...' : 'Send message'}
              </button>
            </Form>
          </div>
        ) : null}
      </Section>
    </>
  );
}

function Field({
  label,
  name,
  error,
  ...props
}: Parameters<typeof Input>[0] & {
  label: string;
  name: string;
  error?: string;
}) {
  return (
    <div className="grid gap-2">
      <label htmlFor={name} className="text-sm font-medium">
        {label}
      </label>
      <Input id={name} name={name} {...props} />
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
    </div>
  );
}

function normalizeStoreDomain(domain: string) {
  if (!domain) {
    throw new Error('Missing PUBLIC_STORE_DOMAIN');
  }

  return domain.startsWith('http') ? domain : `https://${domain}`;
}

const PAGE_QUERY = `#graphql
  query PageDetails($language: LanguageCode, $handle: String!)
  @inContext(language: $language) {
    page(handle: $handle) {
      id
      handle
      title
      body
      seo {
        description
        title
      }
    }
  }
`;
