import type { Metadata } from "next";
import Lesson from "./lesson";

export const metadata: Metadata = {
  title: "Derivatives · MathText Interactive",
  description: "See what a derivative is by zooming, dragging and shrinking.",
};

export default function DerivativesPage() {
  return <Lesson />;
}
