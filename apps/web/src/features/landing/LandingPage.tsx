import { Link } from "react-router";
import { CardFace } from "../../ui/PlayingCard";

const REPO_URL = "https://github.com/saifulshihab/card-32";

/** A resolved trick, drawn with the real card components: 31 wins. */
function TrickPreview() {
  return (
    <div className="felt relative mx-auto grid aspect-square w-full max-w-sm place-items-center rounded-[2rem]">
      <div className="grid grid-cols-3 grid-rows-3 place-items-center gap-2">
        <CardFace value={12} size="lg" className="col-start-2 row-start-1 -rotate-3" />
        <CardFace value={7} size="lg" className="col-start-1 row-start-2 rotate-6" />
        <div className="col-start-3 row-start-2 -rotate-2">
          <div className="winner-glow rounded-lg">
            <CardFace value={31} size="lg" />
          </div>
        </div>
        <CardFace value={24} size="lg" className="col-start-2 row-start-3 rotate-2" />
      </div>
    </div>
  );
}

const steps = [
  "Create a room and share its code. Your friends ask to join, and you let them in.",
  "Everyone gets 8 cards, numbered 1 to 32. Look at your hand and bid how many tricks you'll win.",
  "Take turns playing one card each. The highest card wins the trick, and its player leads the next one.",
  "After 8 tricks the hand is scored. Then the next hand is dealt, until the match is over.",
];

export function LandingPage() {
  return (
    <main className="min-h-screen bg-zinc-900">
      <header className="bg-zinc-800 shadow">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <Link to="/" className="flex items-center gap-3">
            <img src="/images/card-32-logo.png" alt="" className="h-9" />
            <span className="font-extrabold text-2xl">Card 32</span>
          </Link>
          <nav className="flex items-center gap-4 text-sm">
            <a href="#how-to-play" className="text-zinc-300 hover:text-white">
              How to play
            </a>
            <a
              href={REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="text-zinc-300 hover:text-white"
            >
              Source code
            </a>
          </nav>
        </div>
      </header>

      <section className="mx-auto grid max-w-6xl items-center gap-14 px-4 py-16 md:grid-cols-2 md:py-24">
        <div className="flex flex-col items-center gap-10 text-center md:items-start md:text-left">
          <h1 className="gradient-text max-w-[14ch] font-extrabold text-5xl leading-[1.05] sm:text-6xl">
            A card game for four friends, in your browser.
          </h1>
          <p className="max-w-[46ch] text-lg text-zinc-300">
            Thirty-two cards, eight tricks a hand. Say how many tricks you'll take, then play to
            make it.
          </p>
          <Link to="/play" className="play-now">
            Play now
          </Link>
        </div>
        <TrickPreview />
      </section>

      <section id="how-to-play" className="mx-auto max-w-6xl scroll-mt-8 px-4 py-16">
        <h2 className="gradient-text mb-10 w-max font-extrabold text-4xl">How to play</h2>
        <div className="grid gap-12 md:grid-cols-[3fr_2fr]">
          <ol className="flex flex-col gap-6">
            {steps.map((step, i) => (
              <li key={step} className="flex gap-4">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-zinc-800 font-extrabold text-primary-strong tabular">
                  {i + 1}
                </span>
                <p className="max-w-[60ch] pt-1.5 text-zinc-300">{step}</p>
              </li>
            ))}
          </ol>

          <div className="rounded-xl bg-zinc-800 p-6">
            <h3 className="mb-3 font-bold text-xl">Scoring</h3>
            <p className="mb-5 text-sm text-zinc-300">
              Make your bid and you get 10 points for each trick you bid, plus 1 for every trick
              over. Fall short and you lose 10 for each trick you bid.
            </p>
            <table className="w-full text-sm">
              <thead className="text-left text-zinc-400">
                <tr>
                  <th className="pb-2 font-semibold">Bid</th>
                  <th className="pb-2 font-semibold">Won</th>
                  <th className="pb-2 text-right font-semibold">Points</th>
                </tr>
              </thead>
              <tbody className="tabular">
                <tr className="border-zinc-700 border-t">
                  <td className="py-2">3</td>
                  <td>5</td>
                  <td className="text-right font-semibold text-primary-strong">+32</td>
                </tr>
                <tr className="border-zinc-700 border-t">
                  <td className="py-2">4</td>
                  <td>4</td>
                  <td className="text-right font-semibold text-primary-strong">+40</td>
                </tr>
                <tr className="border-zinc-700 border-t">
                  <td className="py-2">4</td>
                  <td>2</td>
                  <td className="text-right font-semibold text-red-400">−40</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <footer className="bg-zinc-800 py-8 text-sm">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 md:flex-row">
          <p>Copyright © 2022. All rights reserved.</p>
          <p>
            Designed and developed by{" "}
            <a
              className="text-primary-strong hover:underline"
              href="https://github.com/saifulshihab"
              target="_blank"
              rel="noreferrer"
            >
              Saiful Islam Shihab
            </a>
            .
          </p>
        </div>
      </footer>
    </main>
  );
}
