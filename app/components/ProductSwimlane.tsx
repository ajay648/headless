import type {ProductCardFragment} from 'storefrontapi.generated';
import {Section} from '~/components/Text';
import {ProductCard} from '~/components/ProductCard';
import {Grid} from '~/components/Grid';

const mockProducts = {
  nodes: new Array(12).fill(''),
};

type ProductSwimlaneProps = {
  products?: {
    nodes?: ProductCardFragment[];
  };
  title?: string;
  count?: number;
};

export function ProductSwimlane({
  title = 'Featured Products',
  products = mockProducts,
  count = 12,
  ...props
}: ProductSwimlaneProps) {
  const nodes = (products.nodes ?? []).slice(0, count);

  return (
    <Section heading={title} padding="y" {...props}>
      <Grid
        layout="products"
        items={4}
        data-test="product-swimlane-grid"
        className="px-6 md:px-8 lg:px-12"
      >
        {nodes.map((product) => (
          <ProductCard
            product={product}
            key={product.id}
            quickAdd
          />
        ))}
      </Grid>
    </Section>
  );
}
