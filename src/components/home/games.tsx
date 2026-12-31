import Phone from "@/components/arcade/phone";
import Head from "./head";

export default function Games() {
  return (
    <section className="games wrap" id="games" data-scene="games">
      <Head title="One last match. Pakka.">
        When I&apos;m not building, I&apos;m on the floor, legs folded, four fingers on the glass, playing BGMI. These four games I made myself. He&apos;s busy, so use the big phone.
      </Head>
      <div className="games-phone">
        <div className="games-perch" data-perch="games" data-at="0.5" data-scale="1.5" data-turn="-0.3" data-pad="70" />
        <Phone />
      </div>
    </section>
  );
}
