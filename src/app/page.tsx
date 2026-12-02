import { Hud } from "@/components/hud/Hud";
import { ClientLayers } from "@/components/providers/ClientLayers";
import { SmoothScroll } from "@/components/providers/SmoothScroll";
import { About } from "@/components/sections/About";
import { Achievements } from "@/components/sections/Achievements";
import { Contact } from "@/components/sections/Contact";
import { Footer } from "@/components/sections/Footer";
import { Hero } from "@/components/sections/Hero";
import { Projects } from "@/components/sections/Projects";
import { Publications } from "@/components/sections/Publications";
import { Skills } from "@/components/sections/Skills";
import { Strata } from "@/components/sections/Strata";
import { Designs } from "@/components/sections/Designs";
import { Videos } from "@/components/sections/Videos";
import { Hobby } from "@/components/sections/Hobby";
import { Journey } from "@/components/sections/Journey";

export default function Home() {
  return (
    <>
      <a href="#about" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[200] focus:bg-black focus:px-4 focus:py-2 focus:text-white">
        Skip to content
      </a>
      <SmoothScroll />
      <ClientLayers />
      <Hud />
      <main>
        <Hero />
        <About />
        <Strata />
        <Skills />
        <Projects />
        <Publications />
        <Achievements />
        <Designs />
        <Videos />
        <Hobby />
        <Journey />
        <Contact />
      </main>
      <Footer />
    </>
  );
}
