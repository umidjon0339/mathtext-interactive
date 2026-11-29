"use client";

import { createContext, useContext } from "react";
import { type Lang } from "../_shared/lang";

/* Text may contain inline math as $…$. */
const en = {
  pageTitle: "Double integrals",
  lead: "Add up $f(x,y)$ over a region $R$. When $f$ is positive, the result is the volume of the solid under the surface.",
  back: "Back",
  theme: "Dark mode",
  dragHint: "Drag to rotate",
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  resetView: "Reset view",
  rotate: "Auto-rotate",
  play: "Play",
  pause: "Pause",
  surface: "surface",
  region: "region",
  modes: {
    surface: { name: "Volume", idea: "The solid between the region $R$ and the surface $z=f(x,y)$. Its volume is the double integral." },
    boxes: { name: "Boxes", idea: "Split $R$ into $n\\times n$ small rectangles and build a box on each. As $n$ grows, the boxes fill the solid exactly." },
    slices: { name: "Slices", idea: "Cut the solid at $x$. Each slice has area $A(x)$, and adding up the slices gives the volume." },
  },
  volume: "volume",
  boxSum: "sum of boxes",
  error: "difference",
  sliceArea: "slice area",
  sweptVolume: "volume so far",
};

type Strings = typeof en;

const uz: Strings = {
  pageTitle: "Ikki karrali integral",
  lead: "$f(x,y)$ qiymatlari $R$ soha boʻyicha yigʻiladi. $f$ musbat boʻlsa, natija sirt ostidagi jismning hajmiga teng.",
  back: "Orqaga",
  theme: "Tungi rejim",
  dragHint: "Aylantirish uchun suring",
  zoomIn: "Yaqinlashtirish",
  zoomOut: "Uzoqlashtirish",
  resetView: "Koʻrinishni tiklash",
  rotate: "Avto-aylanish",
  play: "Ijro",
  pause: "Pauza",
  surface: "sirt",
  region: "soha",
  modes: {
    surface: { name: "Hajm", idea: "$R$ soha va $z=f(x,y)$ sirt orasidagi jism. Uning hajmi — ikki karrali integral." },
    boxes: { name: "Ustunchalar", idea: "$R$ ni $n\\times n$ ta kichik toʻgʻri toʻrtburchakka boʻling va har biriga ustuncha quring. $n$ oshgani sari ustunchalar jismni toʻla egallaydi." },
    slices: { name: "Kesimlar", idea: "Jismni $x$ nuqtada kesing. Har bir kesimning yuzi $A(x)$, kesimlarni qoʻshib chiqsak, hajm hosil boʻladi." },
  },
  volume: "hajm",
  boxSum: "ustunchalar yigʻindisi",
  error: "farq",
  sliceArea: "kesim yuzi",
  sweptVolume: "hozirgacha hajm",
};

const ru: Strings = {
  pageTitle: "Двойной интеграл",
  lead: "Значения $f(x,y)$ суммируются по области $R$. Если $f$ положительна, результат равен объёму тела под поверхностью.",
  back: "Назад",
  theme: "Тёмная тема",
  dragHint: "Перетащите, чтобы вращать",
  zoomIn: "Приблизить",
  zoomOut: "Отдалить",
  resetView: "Сбросить вид",
  rotate: "Автовращение",
  play: "Пуск",
  pause: "Пауза",
  surface: "поверхность",
  region: "область",
  modes: {
    surface: { name: "Объём", idea: "Тело между областью $R$ и поверхностью $z=f(x,y)$. Его объём — это двойной интеграл." },
    boxes: { name: "Столбики", idea: "Разбейте $R$ на $n\\times n$ маленьких прямоугольников и постройте на каждом столбик. С ростом $n$ столбики точно заполняют тело." },
    slices: { name: "Сечения", idea: "Разрежьте тело в точке $x$. У каждого сечения площадь $A(x)$; сложив сечения, получим объём." },
  },
  volume: "объём",
  boxSum: "сумма столбиков",
  error: "разница",
  sliceArea: "площадь сечения",
  sweptVolume: "объём до x",
};

const DICT: Record<Lang, Strings> = { en, uz, ru };

const TContext = createContext<Strings>(en);
export const TProvider = ({ lang, children }: { lang: Lang; children: React.ReactNode }) => (
  <TContext.Provider value={DICT[lang]}>{children}</TContext.Provider>
);
export const useT = () => useContext(TContext);
