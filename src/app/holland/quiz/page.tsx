import type { Metadata } from "next";
import QuizClient from "./QuizClient";

export const metadata: Metadata = { title: "Làm trắc nghiệm Holland | Tư vấn nghề nghiệp" };

export default function HollandQuizPage() {
  return <QuizClient />;
}
