import type { Metadata } from "next";
import Lesson from "./lesson";

export const metadata: Metadata = {
  title: "Double integrals · MathText Interactive",
  description: "Volume under a surface in 3D: boxes, slices and the double integral.",
};

export default function DoubleIntegralsPage() {
  return <Lesson />;
}
