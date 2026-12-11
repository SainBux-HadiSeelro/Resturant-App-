import {
  Beef,
  CakeSlice,
  Coffee,
  CupSoda,
  Drumstick,
  EggFried,
  Fish,
  IceCreamCone,
  type LucideIcon,
  Pizza,
  Salad,
  Sandwich,
  Soup,
  UtensilsCrossed,
  Wheat,
} from "lucide-react";

/** Item ya category ke naam se andaza laga kar icon (sirf dikhawe ke liye) */
const RULES: [RegExp, LucideIcon][] = [
  [/chai|tea|patti|coffee|kahwa|qahwa/i, Coffee],
  [/drink|cola|pepsi|coke|sprite|juice|lassi|soda|water|shake|beverage/i, CupSoda],
  [/naan|roti|paratha|chapati|bread|kulcha|tandoor/i, Wheat],
  [/pizza/i, Pizza],
  [/burger|sandwich|shawarma|roll|wrap/i, Sandwich],
  [/soup|daal|dal|haleem|nihari|shorba/i, Soup],
  [/fish|machli|prawn|seafood/i, Fish],
  [/chicken|murgh|tikka|wing|broast|drumstick|bbq|tikka|kabab|kebab|seekh/i, Drumstick],
  [/mutton|beef|karahi|gosht|qorma|korma|handi|steak/i, Beef],
  [/egg|anda|omelette|breakfast/i, EggFried],
  [/salad|raita|veg|sabzi/i, Salad],
  [/ice ?cream|kulfi/i, IceCreamCone],
  [/sweet|dessert|kheer|halwa|cake|gulab|meetha/i, CakeSlice],
];

export function iconFor(...names: (string | undefined | null)[]): LucideIcon {
  for (const n of names) {
    if (!n) continue;
    for (const [re, icon] of RULES) if (re.test(n)) return icon;
  }
  return UtensilsCrossed;
}
