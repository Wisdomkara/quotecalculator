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
export const priceVariants = (group: string, section: string) =>
  group === "PPR" ? ["Formul", "Sanica", "China"]
    : group === "PVC" && section === "Pipes" ? ["Top Choice Nigeria Long", "Top Choice Nigeria Short", "Nigeria", "Foreign"]
      : group === "PVC" ? ["Top Choice", "Nigeria", "Foreign"] : ["Standard"];

export const identity = (product: Pick<Product, "category" | "section" | "type" | "size" | "name">) =>
  [product.category, product.section || "", product.type, product.size, product.name]
    .map((value) => value.trim().toLocaleLowerCase()).join("|");

export const productId = () => crypto.randomUUID();
