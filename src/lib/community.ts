/** Shared types for the opt-in attendee community (no contact details are ever stored). */
export type CommunityProfile = {
  id: string;
  name: string;
  gender: "male" | "female" | "unspecified";
  institution: string;
  country: string;
  line: string; // what they work on, in one line
  topics: string[];
  connect: string[]; // how they like to be approached (chat, quiet, handshake, text)
  joinedAt: number;
};

/** World regions used for search; countries not listed fall under "Other". */
export const REGIONS = ["Africa", "Asia", "Europe", "Latin America & Caribbean", "Middle East", "North America", "Oceania"] as const;
export type Region = (typeof REGIONS)[number] | "Other";

const R: Record<string, Region> = {};
const add = (region: Region, list: string) => list.split(",").forEach((c) => (R[c.trim().toLowerCase()] = region));
add("Africa", "Algeria, Angola, Benin, Botswana, Burkina Faso, Cameroon, Côte d'Ivoire, Ivory Coast, Egypt, Ethiopia, Ghana, Kenya, Madagascar, Malawi, Mali, Mauritius, Morocco, Mozambique, Namibia, Niger, Nigeria, Rwanda, Senegal, Sierra Leone, Somalia, South Africa, Sudan, Tanzania, Togo, Tunisia, Uganda, Zambia, Zimbabwe");
add("Asia", "Afghanistan, Bangladesh, Bhutan, Brunei, Cambodia, China, Hong Kong, Hong Kong SAR, India, Indonesia, Japan, Kazakhstan, Korea, South Korea, Republic of Korea, Korea, Republic of, Kyrgyzstan, Laos, Macau, Macao, Malaysia, Maldives, Mongolia, Myanmar, Nepal, Pakistan, Philippines, Singapore, Sri Lanka, Taiwan, Thailand, Uzbekistan, Vietnam, Viet Nam");
add("Europe", "Albania, Austria, Belarus, Belgium, Bosnia and Herzegovina, Bulgaria, Croatia, Cyprus, Czech Republic, Czechia, Denmark, Estonia, Finland, France, Germany, Greece, Hungary, Iceland, Ireland, Italy, Latvia, Lithuania, Luxembourg, Malta, Moldova, Montenegro, Netherlands, The Netherlands, North Macedonia, Norway, Poland, Portugal, Romania, Russia, Russian Federation, Serbia, Slovakia, Slovenia, Spain, Sweden, Switzerland, Ukraine, United Kingdom, UK, England, Scotland, Wales");
add("Latin America & Caribbean", "Argentina, Bolivia, Brazil, Chile, Colombia, Costa Rica, Cuba, Dominican Republic, Ecuador, El Salvador, Guatemala, Honduras, Jamaica, Mexico, Nicaragua, Panama, Paraguay, Peru, Puerto Rico, Trinidad and Tobago, Uruguay, Venezuela");
add("Middle East", "Bahrain, Iran, Iraq, Israel, Jordan, Kuwait, Lebanon, Oman, Palestine, Qatar, Saudi Arabia, Syria, Turkey, Türkiye, United Arab Emirates, UAE, Yemen");
add("North America", "Canada, United States, United States of America, USA, US");
add("Oceania", "Australia, Fiji, New Zealand, Papua New Guinea");

export const regionOf = (country: string): Region => R[country.trim().toLowerCase()] ?? "Other";
