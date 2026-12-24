export type Unit = {
  name: string;
  area: string;
  price: string;
  beds: string;
  baths: string;
  location: string;
  plan: string;
};
export type PropertyData = {
  layout: "" | "residence" | "collection";
  video: string;
  units: Unit[];
};
export const emptyUnit = (): Unit => ({
  name: "",
  area: "",
  price: "",
  beds: "",
  baths: "",
  location: "",
  plan: "",
});
export const fields = {
  name: "Property / unit",
  area: "Built-up area",
  price: "Price",
  beds: "Bedrooms",
  baths: "Bathrooms",
  location: "Location",
  plan: "Floor plan image URL",
};
export function media(value: unknown) {
  if (
    typeof value !== "string" ||
    !(
      value.startsWith("https://") ||
      (value.startsWith("/") && !value.startsWith("//"))
    ) ||
    value.includes("\\")
  )
    return "";
  try {
    const u = new URL(value, "https://studio.invalid");
    if (u.protocol !== "https:" || u.username || u.password) return "";
    return u.origin === "https://studio.invalid"
      ? u.pathname + u.search
      : u.href;
  } catch {
    return "";
  }
}
export function tour(value: unknown) {
  const src = media(value);
  if (!src) return null;
  const u = new URL(src, "https://studio.invalid");
  const id =
    u.hostname === "youtu.be"
      ? u.pathname.slice(1)
      : ["youtube.com", "www.youtube.com", "www.youtube-nocookie.com"].includes(
            u.hostname,
          )
        ? u.pathname === "/watch"
          ? u.searchParams.get("v")
          : u.pathname.match(/^\/(?:embed|shorts)\/([^/]+)$/)?.[1]
        : null;
  if (id && /^[\w-]{11}$/.test(id))
    return { embed: true, src: "https://www.youtube-nocookie.com/embed/" + id };
  return /\.(mp4|webm)$/i.test(u.pathname) ? { embed: false, src } : null;
}
