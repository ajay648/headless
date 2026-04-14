import {redirect, type LoaderFunctionArgs} from '@shopify/remix-oxygen';
import invariant from 'tiny-invariant';

export async function loader({params}: LoaderFunctionArgs) {
  invariant(params.newsHandle, 'Missing news handle');

  return redirect(
    params?.locale
      ? `/${params.locale}/journal/${params.newsHandle}`
      : `/journal/${params.newsHandle}`,
  );
}

