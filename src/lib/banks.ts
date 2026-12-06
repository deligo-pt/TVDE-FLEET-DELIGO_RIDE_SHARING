/**
 * Bank name from a Portuguese IBAN (doc §5.1 step 7 "bank name derived"):
 * characters 5–8 are the Banco de Portugal bank code. Partial list of the
 * main banks; anything else shows no name (the IBAN is still valid).
 */
const BANKS: Record<string, string> = {
  "0007": "Novo Banco",
  "0010": "Banco BPI",
  "0018": "Santander Totta",
  "0023": "Banco ActivoBank",
  "0033": "Millennium BCP",
  "0035": "Caixa Geral de Depósitos",
  "0036": "Banco Montepio",
  "0045": "Crédito Agrícola",
  "0079": "Banco BIC Português",
  "0193": "Banco CTT",
  "0269": "Bankinter",
};

export function bankFromIban(iban: string): string | null {
  const clean = iban.replace(/\s+/g, "").toUpperCase();
  if (!clean.startsWith("PT") || clean.length < 8) return null;
  return BANKS[clean.slice(4, 8)] ?? null;
}
