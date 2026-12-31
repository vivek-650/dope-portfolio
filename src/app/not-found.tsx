import Link from "next/link";
import Elastic from "@/components/home/elastic";

export default function NotFound() {
  return (
    <main className="lost" data-scene="lost">
      <h1 className="sr-only">Page not found</h1>
      <div className="lost-say">
        <p className="lede">Nothing lives at this address. Even he looked.</p>
        <Link href="/" className="btn">
          Take me home
        </Link>
      </div>
      <Elastic text="404" className="lost-big" />
      <div className="floor" data-perch="lost" data-at="0.5" />
    </main>
  );
}
