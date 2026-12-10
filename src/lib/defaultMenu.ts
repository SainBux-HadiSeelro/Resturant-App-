import type { Menu } from "./types";

/** Shuru ka namoona menu. Maalik Menu screen se sab badal sakta hai. */
export const DEFAULT_MENU: Menu = {
  categories: ["Chai", "Roti", "Sabzi", "Karahi"],
  items: [
    { id: "chai-doodh", name: "Doodh Patti", category: "Chai", price: 80, active: true },
    { id: "chai-green", name: "Green Tea", category: "Chai", price: 60, active: true },
    { id: "roti-tandoori", name: "Tandoori Roti", category: "Roti", price: 25, active: true },
    { id: "roti-naan", name: "Naan", category: "Roti", price: 40, active: true },
    { id: "sabzi-daal", name: "Daal Mash", category: "Sabzi", price: 350, active: true },
    { id: "sabzi-mix", name: "Mix Sabzi", category: "Sabzi", price: 300, active: true },
    { id: "karahi-chicken-half", name: "Chicken Karahi (Half)", category: "Karahi", price: 1200, active: true },
    { id: "karahi-chicken-full", name: "Chicken Karahi (Full)", category: "Karahi", price: 2200, active: true },
  ],
};
