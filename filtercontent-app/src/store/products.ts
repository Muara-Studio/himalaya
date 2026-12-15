// The product table: five SKUs plus one bundle (brief: shopee-pivot-brief.md).
// Example links are demo links registered in this table. They are not live Shopee or TikTok pages.
import type { Product } from "./types"

const p = (id: string, name: string, short: string, slug: string, tag: string, tiktokId: string, code: string, bundle = false): Product => ({
  id, name, short, bundle,
  variantHashtag: tag,
  shopeeUrlPattern: `^shopee\\.co\\.id/[^?#]*himalaya[^?#]*${slug}`,
  tiktokUrlPattern: `^shop\\.tiktok\\.com/view/product/${tiktokId}`,
  shopeeExample: `https://id.shp.ee/hm${code}`,
  tiktokExample: `https://vt.tiktok.com/ZShm${code}/`,
  registeredLinks: [`https://id.shp.ee/hm${code}`, `https://shope.ee/hm${code}`, `https://vt.tiktok.com/ZShm${code}/`],
})

export const PRODUCTS: Product[] = [
  p("neem", "Acne Calming Neem Moisturizer", "Neem", "neem", "#himalayaneem", "1729384750011", "Neem01"),
  p("turmeric", "Dark Spot Clearing Turmeric", "Turmeric", "turmeric", "#himalayaturmeric", "1729384750012", "Turm02"),
  p("orange", "Brightening Vitamin C Orange", "Orange", "vitamin-c", "#himalayavitaminc", "1729384750013", "Vitc03"),
  p("aloe", "Hydra Plump Aloe Vera", "Aloe", "aloe", "#himalayaaloevera", "1729384750014", "Aloe04"),
  p("boba", "Moisturizer Gel Micro Boba", "Micro Boba", "boba", "#himalayamicroboba", "1729384750015", "Boba05"),
  p("bundle", "Moisturizer Bundle", "Bundle", "bundle", "#himalayabundle", "1729384750016", "Bndl06", true),
]

export const productName = (id: string) => PRODUCTS.find((x) => x.id === id)?.name ?? id
