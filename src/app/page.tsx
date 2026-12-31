import Footer from "@/components/footer";
import Contact from "@/components/home/contact";
import Games from "@/components/home/games";
import Hero from "@/components/home/hero";
import Me from "@/components/home/me";
import Road from "@/components/home/road";
import Stickers from "@/components/home/stickers";
import Things from "@/components/home/things";
import "./home.css";

export default function Page() {
  return (
    <>
      <main>
        <Hero />
        <Road />
        <Me />
        <Things />
        <Games />
        <Stickers />
        <Contact />
      </main>
      <Footer closable />
    </>
  );
}
