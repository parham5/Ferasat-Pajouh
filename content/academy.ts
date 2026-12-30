/**
 * Contact details have not been supplied yet. Fill a field in and it appears on the page;
 * while a field is null nothing is shown for it, so visitors never see an invented number.
 */
export const CONTACT: { phone: string | null; email: string | null; address: { fa: string; en: string } | null; hours: { fa: string; en: string } | null } = {
  phone: "09144102354",
  email: null,
  address: null,
  hours: null,
};
