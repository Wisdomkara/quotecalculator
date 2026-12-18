export type Product = {
  id: string;
  category: string;
  section?: string;
  name: string;
  type: string;
  company: string;
  size: string;
  priceKobo: number;
  status?: string;
  note?: string;
};

export const groups = ["PPR", "PVC", "General"] as const;
export const priceVariants = (group: string) =>
  group === "PPR" ? ["Sanica", "Formul", "China"]
    : group === "PVC" ? ["Top Choice Nigeria Long", "Top Choice Nigeria Short", "Nigeria", "Foreign"]
      : ["Standard"];

export const formatCompany = (company: string) =>
  company === "Top Choice Nigeria Long" ? "Top-Choice (Long)"
    : company === "Top Choice Nigeria Short" ? "Top-Choice (Short)"
      : company === "Top Choice" ? "Top-Choice"
        : company;

export const identity = (product: Pick<Product, "category" | "section" | "type" | "size" | "name">) =>
  [product.category, product.section || "", product.type, product.size, product.name]
    .map((value) => value.trim().toLocaleLowerCase()).join("|");

export const productId = () => crypto.randomUUID();
