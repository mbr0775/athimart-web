import "server-only";

export function getPrivacyContact() {
  const email = process.env.ATHIMART_PRIVACY_EMAIL?.trim() || "tokilotech@gmail.com";
  if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email)) {
    throw new Error("ATHIMART_PRIVACY_EMAIL must be a valid monitored email address.");
  }
  return email;
}

export const legalBusiness = {
  name: "Athimart",
  address: "Thmbala, Polonnaruwa, Sri Lanka",
};
