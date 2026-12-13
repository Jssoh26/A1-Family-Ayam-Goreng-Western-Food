/**
 * The owner-supplied dish photos (Dec 2026) that ship with the site under
 * public/brand/menu/. Untouched originals are in assets/source/menu-photos/.
 *
 * This is an asset inventory, not the menu: which dish shows which photo is
 * stored in app.menu_item_images and managed in Admin > Menu. Staff attach a
 * library photo to a dish from Admin > Menu > Photo library.
 *
 * The stall's menu boards say "photos for illustration purposes only", so
 * these are attached as illustrative photos (is_real_photo = false) and the
 * website labels them as such.
 *
 * `labelEn` / `labelZh` are the names printed on the supplied file (the
 * printed band was cropped off the web copy). `suggestedSlug` is set only
 * where the printed name clearly matches a dish already on the menu.
 */
export interface LibraryPhoto {
  file: string; width: number; height: number;
  labelEn: string; labelZh: string; alt: string;
  suggestedSlug: string | null;
}

export const LIBRARY_DIR = "/brand/menu/";

export const PHOTO_LIBRARY: readonly LibraryPhoto[] = [
  { file: "a1-family-2-pcs-chicken-meal.webp", width: 312, height: 254, labelEn: "2 PCS MEAL", labelZh: "两片装", alt: "Two pieces of fried chicken with french fries and a bread bun", suggestedSlug: "2-pcs-chicken-meal" },
  { file: "a1-family-3-pcs-chicken-meal.webp", width: 312, height: 256, labelEn: "3 PCS MEAL", labelZh: "三片装", alt: "Three pieces of fried chicken with french fries and a bread bun", suggestedSlug: "3-pcs-chicken" },
  { file: "a1-family-aglio-olio-black-pepper-chicken-chop.webp", width: 312, height: 242, labelEn: "AGLIO OLIO BLACK PEPPER CHICKEN CHOP", labelZh: "蒜蓉意大利面黑椒鸡扒", alt: "Black pepper chicken chop on aglio olio spaghetti, garnished with coriander", suggestedSlug: "aglio-olio-black-pepper-chicken-chop" },
  { file: "a1-family-aglio-olio-chicken-cutlet.webp", width: 312, height: 255, labelEn: "AGLIO OLIO CHICKEN CUTLET", labelZh: "蒜蓉意大利面鸡扒", alt: "Breaded chicken cutlet on aglio olio spaghetti, garnished with coriander", suggestedSlug: "aglio-olio-chicken-cutlet" },
  { file: "a1-family-aglio-olio-cod-fish-cutlet.webp", width: 312, height: 255, labelEn: "AGLIO OLIO COD FISH CUTLET", labelZh: "蒜蓉意大利面雪鱼扒", alt: "Breaded cod fish cutlet on aglio olio spaghetti, garnished with coriander", suggestedSlug: "aglio-olio-cod-fish-cutlet" },
  { file: "a1-family-aglio-olio-fish-cutlet.webp", width: 312, height: 255, labelEn: "AGLIO OLIO FISH CUTLET", labelZh: "蒜蓉意大利面鱼扒", alt: "Breaded fish cutlet on aglio olio spaghetti, garnished with coriander", suggestedSlug: "aglio-olio-fish-cutlet" },
  { file: "a1-family-aglio-olio-lamb-shoulder.webp", width: 312, height: 255, labelEn: "AGLIO OLIO LAMB SHOULDER", labelZh: "蒜蓉意大利面羊扒", alt: "Grilled lamb shoulder chop on aglio olio spaghetti, garnished with coriander", suggestedSlug: "aglio-olio-lamb-shoulder" },
  { file: "a1-family-aglio-olio-ribeye-steak.webp", width: 312, height: 255, labelEn: "AGLIO OLIO RIBEYE STEAK", labelZh: "蒜蓉意大利面牛扒", alt: "Ribeye steak with brown sauce on aglio olio spaghetti, garnished with coriander", suggestedSlug: "aglio-olio-ribeye-steak" },
  { file: "a1-family-aglio-olio.webp", width: 312, height: 255, labelEn: "AGLIO OLIO", labelZh: "蒜蓉意大利面", alt: "Aglio olio spaghetti garnished with coriander", suggestedSlug: "aglio-olio" },
  { file: "a1-family-black-pepper-chicken-cutlet-rice.webp", width: 312, height: 235, labelEn: "BLACK PEPPER CHICKEN CUTLET RICE", labelZh: "黑椒鸡吉利饭", alt: "Breaded chicken cutlet with black pepper sauce, rice and coleslaw", suggestedSlug: "black-pepper-chicken-cutlet-rice" },
  { file: "a1-family-burger-and-french-fries.webp", width: 312, height: 254, labelEn: "BURGER+FRENCH FRIES", labelZh: "汉堡薯条", alt: "Burger in a sesame bun with french fries", suggestedSlug: "burger-and-french-fries" },
  { file: "a1-family-carbonara.webp", width: 312, height: 251, labelEn: "CARBONARA", labelZh: "白酱意大利面", alt: "Carbonara spaghetti in cream sauce", suggestedSlug: "carbonara" },
  { file: "a1-family-cheese-fries.webp", width: 312, height: 254, labelEn: "CHEESE FRIES", labelZh: "起司薯条", alt: "French fries topped with shredded cheese and mayonnaise", suggestedSlug: "cheese-fries" },
  { file: "a1-family-cheese-sausages-with-bun.webp", width: 312, height: 254, labelEn: "CHEESE SAUSAGES W/BUN (EACH)", labelZh: "芝士香肠面包(每个)", alt: "Cheese sausages in sesame buns with ketchup and mayonnaise", suggestedSlug: "cheese-sausages-with-bun" },
  { file: "a1-family-chicken-chop-rice.webp", width: 312, height: 256, labelEn: "CHICKEN CHOP RICE", labelZh: "鸡扒饭", alt: "Grilled chicken chop with brown sauce, rice and coleslaw", suggestedSlug: "chicken-chop-rice" },
  { file: "a1-family-chicken-burger.webp", width: 312, height: 258, labelEn: "CHICKEN BURGER", labelZh: "鸡汉堡", alt: "Chicken burger with lettuce and cheese in a sesame bun", suggestedSlug: "chicken-burger" },
  { file: "a1-family-black-pepper-chicken-chop.webp", width: 312, height: 255, labelEn: "BLK PEPPER CHICKEN CHOP", labelZh: "黑椒鸡扒", alt: "Black pepper chicken chop with baked beans, coleslaw, french fries and a bread bun", suggestedSlug: "black-pepper-chicken-chop" },
  { file: "a1-family-chicken-cutlet-rice.webp", width: 312, height: 255, labelEn: "CHICKEN CUTLET RICE", labelZh: "鸡吉利饭", alt: "Breaded chicken cutlet with rice and coleslaw", suggestedSlug: "chicken-cutlet-rice" },
  { file: "a1-family-chicken-cutlet.webp", width: 312, height: 251, labelEn: "CHICKEN CUTLET", labelZh: "鸡吉利", alt: "Breaded chicken cutlet with baked beans, coleslaw, french fries and a bread bun", suggestedSlug: "chicken-cutlet" },
  { file: "a1-family-chicken-sausages-with-eggs.webp", width: 312, height: 254, labelEn: "CHICKEN SAUSAGES W/EGGS", labelZh: "鸡香肠+蛋", alt: "Chicken sausages with a fried egg, baked beans, coleslaw and french fries", suggestedSlug: "chicken-sausages-with-eggs" },
  { file: "a1-family-chicken-nuggets.webp", width: 312, height: 255, labelEn: "CHICKEN NUGGETS", labelZh: "麦金鸡", alt: "Chicken nuggets on a plate", suggestedSlug: "chicken-nuggets" },
  { file: "a1-family-chicken-wings-rice.webp", width: 312, height: 256, labelEn: "CHICKEN WINGS RICE", labelZh: "鸡翅饭", alt: "Fried chicken wings with rice and coleslaw", suggestedSlug: "chicken-wings-rice" },
  { file: "a1-family-chicken-wing.webp", width: 312, height: 235, labelEn: "CHICKEN WING (MIN. 2 PCS)", labelZh: "鸡翅膀", alt: "Fried chicken wings on a plate", suggestedSlug: "chicken-wing" },
  { file: "a1-family-cod-fish-cutlet-rice.webp", width: 312, height: 254, labelEn: "COD FISH CUTLET RICE", labelZh: "雪鱼扒饭", alt: "Breaded cod fish cutlets with rice and coleslaw", suggestedSlug: "cod-fish-cutlet-rice" },
];

export const libraryPath = (p: LibraryPhoto) => `${LIBRARY_DIR}${p.file}`;
export const findLibraryPhoto = (file: string) => PHOTO_LIBRARY.find((p) => p.file === file) ?? null;
