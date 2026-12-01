import { storefrontApiRequest } from "@/lib/shopify";
import { CATEGORIES, type Category, type Product } from "@/components/products";

export interface ShopifyVariant {
  id: string;
  title: string;
  availableForSale: boolean;
  price: { amount: string; currencyCode: string };
  selectedOptions: Array<{ name: string; value: string }>;
}

export interface ShopifyProduct {
  id: string;
  handle: string;
  title: string;
  description: string;
  productType: string;
  createdAt: string;
  priceRange: { minVariantPrice: { amount: string; currencyCode: string } };
  images: Array<{ url: string; altText: string | null }>;
  variants: ShopifyVariant[];
  options: Array<{ name: string; values: string[] }>;
}

const PRODUCT_FIELDS = `
  id
  handle
  title
  description
  productType
  createdAt
  priceRange { minVariantPrice { amount currencyCode } }
  images(first: 6) { edges { node { url altText } } }
  variants(first: 20) {
    edges {
      node {
        id
        title
        availableForSale
        price { amount currencyCode }
        selectedOptions { name value }
      }
    }
  }
  options { name values }
`;

const PRODUCTS_QUERY = `
  query GetProducts($first: Int!, $query: String) {
    products(first: $first, query: $query) { edges { node { ${PRODUCT_FIELDS} } } }
  }
`;

const PRODUCT_BY_HANDLE_QUERY = `
  query GetProduct($handle: String!) {
    product(handle: $handle) { ${PRODUCT_FIELDS} }
  }
`;

type RawProduct = Omit<ShopifyProduct, "images" | "variants"> & {
  images: { edges: Array<{ node: { url: string; altText: string | null } }> };
  variants: { edges: Array<{ node: ShopifyVariant }> };
};

function normalise(node: RawProduct): ShopifyProduct {
  return {
    ...node,
    images: node.images.edges.map((e) => e.node),
    variants: node.variants.edges.map((e) => e.node),
  };
}

export async function fetchShopifyProducts(first = 50, query?: string): Promise<ShopifyProduct[]> {
  const data = await storefrontApiRequest(PRODUCTS_QUERY, { first, query: query ?? null });
  const edges = data?.data?.products?.edges ?? [];
  return edges.map((e: { node: RawProduct }) => normalise(e.node));
}

const HOMEPAGE_ADDITION_HANDLES = [
  "celestial-petal-sapphire-ring",
  "rosewater-pearl-pendant",
  "emerald-moonlight-drop-earrings",
  "lotus-ruby-tennis-bracelet",
  "moonlit-silver-ghungroo-payal",
] as const;

const HOMEPAGE_ADDITION_QUERY = [
  'title:"Celestial Petal Sapphire Ring"',
  'title:"Rosewater Pearl Pendant"',
  'title:"Emerald Moonlight Drop Earrings"',
  'title:"Lotus Ruby Tennis Bracelet"',
  'title:"Moonlit Silver Ghungroo Payal"',
].join(" OR ");

export async function fetchHomepageShopifyAdditions(): Promise<Product[]> {
  const products = await fetchShopifyProducts(HOMEPAGE_ADDITION_HANDLES.length, HOMEPAGE_ADDITION_QUERY);
  const handleOrder = new Map<string, number>(
    HOMEPAGE_ADDITION_HANDLES.map((handle, index) => [handle, index]),
  );
  const additions: Product[] = [];

  for (const product of products
    .filter((item) => handleOrder.has(item.handle))
    .sort((a, b) => (handleOrder.get(a.handle) ?? 0) - (handleOrder.get(b.handle) ?? 0))) {
    const category = CATEGORIES.find((item): item is Category => item === product.productType);
    const image = product.images[0];
    const price = Number(product.priceRange.minVariantPrice.amount);
    if (!category || !image || !Number.isFinite(price)) continue;

    additions.push({
      id: `shopify-${product.handle}`,
      name: product.title,
      category,
      price,
      image: image.url,
      gallery: product.images.map((item) => item.url),
      description: product.description,
      isNew: true,
      createdAt: product.createdAt,
      shopifyHandle: product.handle,
      shopifyProductId: product.id,
      shopifyVariantId: product.variants[0]?.id ?? null,
    });
  }

  return additions;
}

export async function fetchShopifyProduct(handle: string): Promise<ShopifyProduct | null> {
  const data = await storefrontApiRequest(PRODUCT_BY_HANDLE_QUERY, { handle });
  const node = data?.data?.product;
  return node ? normalise(node) : null;
}

export function formatMoney(amount: string | number, currencyCode = "INR") {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: currencyCode,
    maximumFractionDigits: 0,
  }).format(Number(amount));
}
