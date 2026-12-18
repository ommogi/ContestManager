export const PASSWORD_RULES = [
  { label: "8+ caracteres", test: (value: string) => value.length >= 8 },
  { label: "Mayúscula", test: (value: string) => /[A-Z]/.test(value) },
  { label: "Minúscula", test: (value: string) => /[a-z]/.test(value) },
  { label: "Número", test: (value: string) => /\d/.test(value) },
  { label: "Símbolo (@$!%*?&)", test: (value: string) => /[@$!%*?&]/.test(value) },
] as const;

export function passwordStrength(value: string): { percent: number; color: string; label: string } {
  const score = PASSWORD_RULES.filter((rule) => rule.test(value)).length;
  if (score <= 2) return { percent: 25, color: "bg-red-500", label: "débil" };
  if (score === 3) return { percent: 50, color: "bg-amber-500", label: "media" };
  if (score === 4) return { percent: 75, color: "bg-sky-500", label: "buena" };
  return { percent: 100, color: "bg-emerald-500", label: "fuerte" };
}

/** What is wrong with a new password, or null. */
export function validateNewPassword(password: string, confirmation: string): string | null {
  if (password.length < 8) return "La contraseña debe tener al menos 8 caracteres.";
  if (!PASSWORD_RULES.every((rule) => rule.test(password))) {
    return "La contraseña debe incluir mayúscula, minúscula, número y símbolo (@$!%*?&).";
  }
  if (password !== confirmation) return "Las contraseñas no coinciden.";
  return null;
}
