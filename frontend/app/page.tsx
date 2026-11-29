import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Cta, ExplainShowcase, Faq, Features, Hero, How, Marquee, Problem, Solution, Trust } from "@/components/landing";

export default function Home() {
  return (
    <>
      <Navbar />
      <main>
        <Hero /><Marquee /><Problem /><Solution /><How /><Features /><ExplainShowcase /><Trust /><Faq /><Cta />
      </main>
      <Footer />
    </>
  );
}
