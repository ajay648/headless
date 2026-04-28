import clsx from 'clsx';
import {useMemo, useState} from 'react';
import {
  flattenConnection,
  Image,
  Money,
  useMoney,
  type OptimisticCartLineInput,
} from '@shopify/hydrogen';
import type {
  MoneyV2,
  Product,
  ProductOption,
  ProductOptionValue,
  ProductVariant,
} from '@shopify/hydrogen/storefront-api-types';

import type {ProductCardFragment} from 'storefrontapi.generated';
import {Text} from '~/components/Text';
import {Link} from '~/components/Link';
import {Button} from '~/components/Button';
import {AddToCartButton} from '~/components/AddToCartButton';
import {JudgeMePreviewBadge} from '~/components/JudgeMe';
import {IconClose} from '~/components/Icon';
import {isDiscounted, isNewArrival} from '~/lib/utils';
import {getProductPlaceholder} from '~/lib/placeholders';

export function ProductCard({
  product,
  label,
  className,
  loading,
  onClick,
  quickAdd,
}: {
  product: ProductCardFragment;
  label?: string;
  className?: string;
  loading?: HTMLImageElement['loading'];
  onClick?: () => void;
  quickAdd?: boolean;
}) {
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  let cardLabel;

  const cardProduct: Product = product?.variants
    ? (product as Product)
    : getProductPlaceholder();
  if (!cardProduct?.variants?.nodes?.length) return null;

  const variants = flattenConnection(cardProduct.variants) as ProductVariant[];
  const firstVariant = variants[0];

  if (!firstVariant) return null;
  const {image, price, compareAtPrice} = firstVariant;

  if (label) {
    cardLabel = label;
  } else if (isDiscounted(price as MoneyV2, compareAtPrice as MoneyV2)) {
    cardLabel = 'Sale';
  } else if (isNewArrival(product.publishedAt)) {
    cardLabel = 'New';
  }

  const hasOptionsToChoose =
    variants.length > 1 &&
    ((cardProduct.options as ProductOption[] | undefined)?.some(
      (option) => ((option.optionValues as ProductOptionValue[] | undefined)?.length || 0) > 1,
    ) ||
      variants.some((variant) => (variant.selectedOptions?.length || 0) > 0));

  return (
    <>
      <div className="flex flex-col gap-2">
        <Link
          onClick={onClick}
          to={`/products/${product.handle}`}
          prefetch="viewport"
        >
          <div className={clsx('grid gap-4', className)}>
            <div className="card-image aspect-[4/5] bg-primary/5">
              {image && (
                <Image
                  className="object-cover w-full fadeIn"
                  sizes="(min-width: 64em) 25vw, (min-width: 48em) 30vw, 45vw"
                  aspectRatio="4/5"
                  data={image}
                  alt={image.altText || `Picture of ${product.title}`}
                  loading={loading}
                />
              )}
              <Text
                as="label"
                size="fine"
                className="absolute top-0 right-0 m-4 text-right text-notice"
              >
                {cardLabel}
              </Text>
            </div>
            <div className="grid gap-1">
              <Text
                className="w-full overflow-hidden whitespace-nowrap text-ellipsis "
                as="h3"
              >
                {product.title}
              </Text>
              <div className="flex gap-4">
                <Text className="flex gap-4">
                  <Money withoutTrailingZeros data={price!} />
                  {isDiscounted(price as MoneyV2, compareAtPrice as MoneyV2) && (
                    <CompareAtPrice
                      className={'opacity-50'}
                      data={compareAtPrice as MoneyV2}
                    />
                  )}
                </Text>
              </div>
            </div>
          </div>
        </Link>

        <JudgeMePreviewBadge
          productId={product.id}
          className="min-h-[1.25rem] text-sm"
        />

        {quickAdd ? (
          hasOptionsToChoose ? (
            <Button
              variant="secondary"
              className="mt-2"
              onClick={() => setIsQuickAddOpen(true)}
            >
              <Text as="span" className="flex items-center justify-center gap-2">
                Choose options
              </Text>
            </Button>
          ) : firstVariant.availableForSale ? (
            <AddToCartButton
              lines={[
                {
                  quantity: 1,
                  merchandiseId: firstVariant.id,
                },
              ]}
              variant="secondary"
              className="mt-2"
            >
              <Text as="span" className="flex items-center justify-center gap-2">
                Add to Cart
              </Text>
            </AddToCartButton>
          ) : (
            <Button variant="secondary" className="mt-2" disabled>
              <Text as="span" className="flex items-center justify-center gap-2">
                Sold out
              </Text>
            </Button>
          )
        ) : null}
      </div>

      {isQuickAddOpen ? (
        <QuickAddModal
          product={cardProduct}
          onClose={() => setIsQuickAddOpen(false)}
        />
      ) : null}
    </>
  );
}

function QuickAddModal({
  product,
  onClose,
}: {
  product: Product;
  onClose: () => void;
}) {
  const variants = useMemo(
    () => flattenConnection(product.variants) as ProductVariant[],
    [product],
  );
  const productOptions = (product.options || []) as ProductOption[];

  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>(
    () =>
      variants[0]?.selectedOptions?.reduce<Record<string, string>>(
        (acc, option) => {
          acc[option.name] = option.value;
          return acc;
        },
        {},
      ) || {},
  );

  const selectedVariant =
    variants.find((variant) =>
      variant.selectedOptions?.every(
        (option) => selectedOptions[option.name] === option.value,
      ),
    ) || variants[0];

  const selectedImage = selectedVariant?.image || variants[0]?.image;
  const selectedPrice = selectedVariant?.price || variants[0]?.price;
  const compareAtPrice = selectedVariant?.compareAtPrice;
  const variantPath = buildVariantPath(product.handle, selectedVariant);

  const lines: OptimisticCartLineInput[] = selectedVariant?.id
    ? [
        {
          merchandiseId: selectedVariant.id,
          quantity: 1,
        },
      ]
    : [];

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-primary/50 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl bg-contrast p-5 shadow-2xl sm:p-6"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h3 className="text-2xl font-semibold">{product.title}</h3>
            <div className="mt-2 flex items-center gap-3 text-sm">
              {selectedPrice ? <Money withoutTrailingZeros data={selectedPrice} /> : null}
              {selectedPrice &&
              compareAtPrice &&
              isDiscounted(selectedPrice as MoneyV2, compareAtPrice as MoneyV2) ? (
                <CompareAtPrice
                  className="opacity-50"
                  data={compareAtPrice as MoneyV2}
                />
              ) : null}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-primary/10"
            aria-label="Close quick add"
          >
            <IconClose className="h-4 w-4" stroke="currentColor" />
          </button>
        </div>

        <div className="grid gap-6 md:grid-cols-[220px_1fr]">
          <div className="overflow-hidden rounded-xl bg-primary/5">
            {selectedImage ? (
              <Image
                className="h-full w-full object-cover"
                data={selectedImage}
                sizes="220px"
                aspectRatio="4/5"
                alt={selectedImage.altText || product.title}
              />
            ) : null}
          </div>

          <div className="grid gap-5">
            {productOptions.map((option) => (
              <div key={option.name} className="grid gap-2">
                <Text as="label" className="font-medium">
                  {option.name}
                </Text>
                <div className="flex flex-wrap gap-2">
                  {((option.optionValues as ProductOptionValue[] | undefined) || []).map(
                    (optionValue) => {
                    const value = optionValue.name;
                    const optionVariant = variants.find((variant) =>
                      variant.selectedOptions?.some(
                        (selectedOption) =>
                          selectedOption.name === option.name &&
                          selectedOption.value === value,
                      ),
                    );

                    const isSelected = selectedOptions[option.name] === value;
                    const isAvailable = variants.some(
                      (variant) =>
                        variant.availableForSale &&
                        variant.selectedOptions?.some(
                          (selectedOption) =>
                            selectedOption.name === option.name &&
                            selectedOption.value === value,
                        ),
                    );

                    return (
                      <button
                        key={`${option.name}-${value}`}
                        type="button"
                        disabled={!optionVariant}
                        onClick={() =>
                          setSelectedOptions((current) => ({
                            ...current,
                            [option.name]: value,
                          }))
                        }
                        className={clsx(
                          'rounded-full border px-4 py-2 text-sm transition',
                          isSelected
                            ? 'border-primary bg-primary text-contrast'
                            : 'border-primary/15 bg-contrast text-primary',
                          !isAvailable && 'cursor-not-allowed opacity-40',
                        )}
                      >
                        {value}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            <div className="grid gap-3 pt-2">
              {selectedVariant?.availableForSale && lines.length ? (
                <AddToCartButton lines={lines} onClick={onClose}>
                  <Text as="span" className="flex items-center justify-center gap-2">
                    Add to Cart
                  </Text>
                </AddToCartButton>
              ) : (
                <Button disabled>
                  <Text as="span" className="flex items-center justify-center gap-2">
                    Sold out
                  </Text>
                </Button>
              )}

              <Button to={variantPath} variant="secondary" onClick={onClose}>
                Select and Purchase
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function buildVariantPath(handle: string, variant?: ProductVariant) {
  const params = new URLSearchParams();

  variant?.selectedOptions?.forEach((option) => {
    params.set(option.name, option.value);
  });

  const query = params.toString();
  return query ? `/products/${handle}?${query}` : `/products/${handle}`;
}

function CompareAtPrice({
  data,
  className,
}: {
  data: MoneyV2;
  className?: string;
}) {
  const {currencyNarrowSymbol, withoutTrailingZerosAndCurrency} =
    useMoney(data);

  const styles = clsx('strike', className);

  return (
    <span className={styles}>
      {currencyNarrowSymbol}
      {withoutTrailingZerosAndCurrency}
    </span>
  );
}
