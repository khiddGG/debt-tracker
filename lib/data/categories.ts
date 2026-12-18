export async function ensureDefaultCategories(supabaseAdmin: any, ownerId: string) {
  const defaults = [
    "Personal Loan",
    "Lending Institution",
    "Credit Card",
    "Buy Now, Pay Later",
    "Salary Loan",
    "Gadget Installment",
    "Family or Friends",
    "Other Debt",
  ];
  for (const name of defaults) {
    await supabaseAdmin.from("debt_categories").upsert({ owner_id: ownerId, name, is_default: true }, { onConflict: "owner_id,name" });
  }
}
