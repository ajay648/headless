import {json, type ActionFunctionArgs} from '@shopify/remix-oxygen';

type HistoryMessage = {
  role?: 'assistant' | 'user';
  text?: string;
};

type ToolDefinition = {
  type: 'function';
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  strict: boolean;
};

type StorePolicy = {
  title: string;
  handle: string;
  body: string;
};

type StoreContext = {
  shop: {
    name: string;
    description?: string | null;
    primaryDomain: {
      url: string;
    };
    refundPolicy?: StorePolicy | null;
    shippingPolicy?: StorePolicy | null;
    privacyPolicy?: StorePolicy | null;
    termsOfService?: StorePolicy | null;
  };
};

type ProductSearchResult = {
  id: string;
  title: string;
  handle: string;
  vendor?: string | null;
  description?: string | null;
  onlineStoreUrl?: string | null;
  featuredImage?: {
    url: string;
    altText?: string | null;
  } | null;
  priceRange?: {
    minVariantPrice?: {
      amount: string;
      currencyCode: string;
    } | null;
  } | null;
};

type ProductDetailsResult = ProductSearchResult & {
  descriptionHtml?: string | null;
  tags?: string[] | null;
  selectedOrFirstAvailableVariant?: {
    title: string;
    availableForSale: boolean;
    price?: {
      amount: string;
      currencyCode: string;
    } | null;
    selectedOptions?: Array<{
      name: string;
      value: string;
    }> | null;
  } | null;
};

type OpenAIResponse = {
  id?: string;
  output?: Array<{
    type?: string;
    name?: string;
    call_id?: string;
    arguments?: string;
  }>;
  output_text?: string;
  error?: {
    message?: string;
  };
};

const OPENAI_URL = 'https://api.openai.com/v1/responses';
const DEFAULT_OPENAI_MODEL = 'gpt-5';

const tools: ToolDefinition[] = [
  {
    type: 'function',
    name: 'search_products',
    description:
      'Search store products when the customer asks about items, categories, price, vendor, or availability.',
    parameters: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description:
            'A focused product search phrase, such as "black dress" or "cotton shirt under 2000".',
        },
      },
      required: ['query'],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    type: 'function',
    name: 'get_product_details',
    description:
      'Fetch details for a specific product when the handle is known or selected from search results.',
    parameters: {
      type: 'object',
      properties: {
        handle: {
          type: 'string',
          description: 'The Shopify product handle.',
        },
      },
      required: ['handle'],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    type: 'function',
    name: 'get_store_policies',
    description:
      'Get the store shipping, refund, privacy, and terms policies when customers ask policy questions.',
    parameters: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    strict: true,
  },
];

export async function action({request, context}: ActionFunctionArgs) {
  const formData = await request.formData();
  const message = String(formData.get('message') || '').trim();
  const historyInput = String(formData.get('history') || '[]');

  if (!message) {
    return json({error: 'Message is required.'}, {status: 400});
  }

  if (!context.env.OPENAI_API_KEY) {
    return json(
      {
        error:
          'OPENAI_API_KEY is missing. Add it to your environment before using the AI assistant.',
      },
      {status: 500},
    );
  }

  const history = parseHistory(historyInput);

  try {
    const storeContext = await getStoreContext(context);
    const model = context.env.OPENAI_MODEL || DEFAULT_OPENAI_MODEL;

    const input = buildConversationInput({
      history,
      message,
      storeContext,
    });

    let response = await createOpenAIResponse({
      apiKey: context.env.OPENAI_API_KEY,
      model,
      input,
      tools,
    });

    let steps = 0;
    while (hasToolCalls(response) && steps < 3) {
      const outputs = await executeToolCalls(response, context);
      response = await createOpenAIResponse({
        apiKey: context.env.OPENAI_API_KEY,
        model,
        input: outputs,
        tools,
        previousResponseId: response.id,
      });
      steps += 1;
    }

    const reply = extractAssistantText(response);

    if (!reply) {
      throw new Error('The assistant returned an empty response.');
    }

    return json({
      reply: {
        id: response.id || `assistant-${Date.now()}`,
        text: reply,
      },
    });
  } catch (error) {
    console.error('Live chat assistant error:', error);
    return json(
      {
        error:
          'The AI assistant is unavailable right now. Please try again in a moment.',
      },
      {status: 500},
    );
  }
}

export async function loader() {
  throw new Response('Method Not Allowed', {status: 405});
}

function parseHistory(historyInput: string): HistoryMessage[] {
  try {
    const parsed = JSON.parse(historyInput);
    return Array.isArray(parsed)
      ? parsed.filter(
          (entry): entry is HistoryMessage =>
            typeof entry === 'object' &&
            entry !== null &&
            'role' in entry &&
            'text' in entry,
        )
      : [];
  } catch {
    return [];
  }
}

async function getStoreContext(context: ActionFunctionArgs['context']) {
  const data = await context.storefront.query<StoreContext>(STORE_CONTEXT_QUERY, {
    cache: context.storefront.CacheShort(),
  });

  return data;
}

function buildConversationInput({
  history,
  message,
  storeContext,
}: {
  history: HistoryMessage[];
  message: string;
  storeContext: StoreContext;
}) {
  const normalizedHistory = history
    .filter((entry): entry is Required<HistoryMessage> =>
      (entry.role === 'assistant' || entry.role === 'user') &&
      typeof entry.text === 'string' &&
      entry.text.trim().length > 0,
    )
    .slice(-8);

  const historyWithoutDuplicateTail =
    normalizedHistory.at(-1)?.role === 'user' &&
    normalizedHistory.at(-1)?.text?.trim() === message
      ? normalizedHistory.slice(0, -1)
      : normalizedHistory;

  return [
    {
      role: 'system',
      content: [
        {
          type: 'input_text',
          text: buildSystemPrompt(storeContext),
        },
      ],
    },
    ...historyWithoutDuplicateTail.map((entry) => ({
      role: entry.role,
      content: [{type: 'input_text', text: entry.text}],
    })),
    {
      role: 'user',
      content: [{type: 'input_text', text: message}],
    },
  ];
}

function buildSystemPrompt(storeContext: StoreContext) {
  const {shop} = storeContext;

  return [
    `You are the shopping assistant for ${shop.name}.`,
    shop.description ? `Store description: ${shop.description}` : null,
    `Answer only about this store, its products, policies, and general purchase help.`,
    `Use store tools for product questions, availability clues, pricing, and policy details instead of guessing.`,
    `If the customer asks for unsupported actions like changing an order, explain the limitation clearly and guide them to human support.`,
    `Be concise, friendly, and commercially helpful.`,
    `If you do not know something from the provided data, say that clearly.`,
    `When sharing products, mention the product title, price if available, and the product handle or link if helpful.`,
    `Never invent a refund policy, shipping timing, or stock level.`,
  ]
    .filter(Boolean)
    .join('\n');
}

async function createOpenAIResponse({
  apiKey,
  model,
  input,
  tools,
  previousResponseId,
}: {
  apiKey: string;
  model: string;
  input: unknown;
  tools?: ToolDefinition[];
  previousResponseId?: string;
}) {
  const payload = {
    model,
    input,
    tools,
    previous_response_id: previousResponseId,
  };

  const response = await fetch(OPENAI_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(payload),
  });

  const data = (await response.json()) as OpenAIResponse;

  if (!response.ok) {
    throw new Error(data.error?.message || `OpenAI request failed with ${response.status}`);
  }

  return data;
}

function hasToolCalls(response: OpenAIResponse) {
  return Boolean(
    response.output?.some(
      (item) => item.type === 'function_call' && item.name && item.call_id,
    ),
  );
}

async function executeToolCalls(
  response: OpenAIResponse,
  context: ActionFunctionArgs['context'],
) {
  const toolCalls =
    response.output?.filter(
      (item): item is Required<Pick<typeof item, 'name' | 'call_id'>> &
        typeof item =>
        item.type === 'function_call' &&
        typeof item.name === 'string' &&
        typeof item.call_id === 'string',
    ) || [];

  const outputs = [];

  for (const toolCall of toolCalls) {
    const args = safeJsonParse(toolCall.arguments);
    const result = await runTool(toolCall.name, args, context);

    outputs.push({
      type: 'function_call_output',
      call_id: toolCall.call_id,
      output: JSON.stringify(result),
    });
  }

  return outputs;
}

async function runTool(
  toolName: string,
  args: Record<string, unknown>,
  context: ActionFunctionArgs['context'],
) {
  switch (toolName) {
    case 'search_products':
      return searchProducts(context, String(args.query || ''));
    case 'get_product_details':
      return getProductDetails(context, String(args.handle || ''));
    case 'get_store_policies':
      return getStorePolicies(context);
    default:
      return {error: `Unknown tool: ${toolName}`};
  }
}

async function searchProducts(
  context: ActionFunctionArgs['context'],
  query: string,
) {
  const trimmedQuery = query.trim();
  if (!trimmedQuery) {
    return {products: [], note: 'No search query was provided.'};
  }

  const data = await context.storefront.query<{
    products: {nodes: ProductSearchResult[]};
  }>(PRODUCT_SEARCH_QUERY, {
    variables: {
      query: trimmedQuery,
      country: context.storefront.i18n.country,
      language: context.storefront.i18n.language,
    },
    cache: context.storefront.CacheShort(),
  });

  return {
    products: data.products.nodes.map((product) => ({
      title: product.title,
      handle: product.handle,
      vendor: product.vendor,
      description: truncate(product.description || '', 180),
      price: formatPrice(product.priceRange?.minVariantPrice),
      onlineStoreUrl: product.onlineStoreUrl,
      image: product.featuredImage?.url,
    })),
  };
}

async function getProductDetails(
  context: ActionFunctionArgs['context'],
  handle: string,
) {
  const trimmedHandle = handle.trim();
  if (!trimmedHandle) {
    return {error: 'No product handle was provided.'};
  }

  const data = await context.storefront.query<{
    product: ProductDetailsResult | null;
  }>(PRODUCT_DETAILS_QUERY, {
    variables: {
      handle: trimmedHandle,
      country: context.storefront.i18n.country,
      language: context.storefront.i18n.language,
    },
    cache: context.storefront.CacheShort(),
  });

  if (!data.product) {
    return {error: `No product found for handle "${trimmedHandle}".`};
  }

  return {
    product: {
      title: data.product.title,
      handle: data.product.handle,
      vendor: data.product.vendor,
      description: truncate(stripHtml(data.product.descriptionHtml || data.product.description || ''), 450),
      price: formatPrice(data.product.priceRange?.minVariantPrice),
      availableForSale:
        data.product.selectedOrFirstAvailableVariant?.availableForSale ?? null,
      selectedVariant: data.product.selectedOrFirstAvailableVariant
        ? {
            title: data.product.selectedOrFirstAvailableVariant.title,
            price: formatPrice(data.product.selectedOrFirstAvailableVariant.price),
            options:
              data.product.selectedOrFirstAvailableVariant.selectedOptions?.map(
                (option) => `${option.name}: ${option.value}`,
              ) || [],
          }
        : null,
      tags: data.product.tags || [],
      onlineStoreUrl: data.product.onlineStoreUrl,
      image: data.product.featuredImage?.url,
    },
  };
}

async function getStorePolicies(context: ActionFunctionArgs['context']) {
  const data = await context.storefront.query<StoreContext>(STORE_CONTEXT_QUERY, {
    cache: context.storefront.CacheShort(),
  });

  return {
    policies: compactPolicies([
      data.shop.shippingPolicy,
      data.shop.refundPolicy,
      data.shop.privacyPolicy,
      data.shop.termsOfService,
    ]),
  };
}

function compactPolicies(policies: Array<StorePolicy | null | undefined>) {
  return policies
    .filter((policy): policy is StorePolicy => Boolean(policy?.handle))
    .map((policy) => ({
      title: policy.title,
      handle: policy.handle,
      body: truncate(stripHtml(policy.body), 500),
    }));
}

function extractAssistantText(response: OpenAIResponse) {
  if (response.output_text?.trim()) {
    return response.output_text.trim();
  }

  return '';
}

function safeJsonParse(input?: string): Record<string, unknown> {
  if (!input) return {};

  try {
    const parsed = JSON.parse(input);
    return isRecord(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function formatPrice(
  price?: {amount: string; currencyCode: string} | null,
) {
  if (!price?.amount || !price.currencyCode) return null;

  const numeric = Number(price.amount);
  if (Number.isNaN(numeric)) {
    return `${price.amount} ${price.currencyCode}`;
  }

  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: price.currencyCode,
  }).format(numeric);
}

function stripHtml(input: string) {
  return input.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

function truncate(input: string, maxLength: number) {
  if (input.length <= maxLength) return input;
  return `${input.slice(0, maxLength - 1).trimEnd()}…`;
}

const STORE_CONTEXT_QUERY = `#graphql
  query StoreContextForAssistant {
    shop {
      name
      description
      primaryDomain {
        url
      }
      refundPolicy {
        title
        handle
        body
      }
      shippingPolicy {
        title
        handle
        body
      }
      privacyPolicy {
        title
        handle
        body
      }
      termsOfService {
        title
        handle
        body
      }
    }
  }
` as const;

const PRODUCT_SEARCH_QUERY = `#graphql
  query AssistantProductSearch(
    $query: String!
    $country: CountryCode
    $language: LanguageCode
  ) @inContext(country: $country, language: $language) {
    products(first: 4, query: $query) {
      nodes {
        id
        title
        handle
        vendor
        description
        onlineStoreUrl
        featuredImage {
          url
          altText
        }
        priceRange {
          minVariantPrice {
            amount
            currencyCode
          }
        }
      }
    }
  }
` as const;

const PRODUCT_DETAILS_QUERY = `#graphql
  query AssistantProductDetails(
    $handle: String!
    $country: CountryCode
    $language: LanguageCode
  ) @inContext(country: $country, language: $language) {
    product(handle: $handle) {
      id
      title
      handle
      vendor
      description
      descriptionHtml
      tags
      onlineStoreUrl
      featuredImage {
        url
        altText
      }
      priceRange {
        minVariantPrice {
          amount
          currencyCode
        }
      }
      selectedOrFirstAvailableVariant {
        title
        availableForSale
        price {
          amount
          currencyCode
        }
        selectedOptions {
          name
          value
        }
      }
    }
  }
` as const;
