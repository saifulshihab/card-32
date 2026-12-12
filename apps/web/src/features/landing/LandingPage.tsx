import { Link } from "react-router";
import { Logo } from "../../ui/Logo";
import { CardFace } from "../../ui/PlayingCard";

const REPO_URL = "https://github.com/saifulshihab/card-32";

const cta =
  "inline-flex min-h-14 items-center rounded-[14px] bg-accent px-7.5 font-extrabold text-[19px] text-ink transition hover:bg-accent-soft active:translate-y-0.5";

/** A finished trick on the felt, drawn with the real card components: 31 takes it. */
function TrickPreview() {
  const cards = [
    { value: 12, place: "col-start-2 row-start-1 -rotate-4" },
    { value: 7, place: "col-start-1 row-start-2 rotate-6" },
    { value: 31, place: "col-start-3 row-start-2 -translate-y-2.5 -rotate-3", won: true },
    { value: 24, place: "col-start-2 row-start-3 rotate-3" },
  ];
  return (
    <div
      role="img"
      aria-label="A finished trick: 31 beats 24, 12 and 7"
      className="felt relative grid aspect-square w-full max-w-[460px] grid-cols-3 grid-rows-3 place-items-center rounded-full shadow-[inset_0_0_0_12px_var(--color-felt-edge),inset_0_0_80px_rgb(0_0_0/0.5),0_30px_70px_rgb(0_0_0/0.5)]"
    >
      {cards.map((c) => (
        <div key={c.value} className={c.place}>
          <CardFace
            value={c.value}
            size="xl"
            className={`scale-80 sm:scale-100 ${c.won ? "outline-4 outline-accent outline-offset-3" : ""}`}
          />
        </div>
      ))}
      <span className="absolute right-[7%] bottom-[8%] rounded-full bg-accent px-3 py-1.5 font-extrabold text-ink text-sm">
        31 takes the trick
      </span>
    </div>
  );
}

const steps = [
  {
    title: "Gather four",
    text: "Create a room and send the link. Friends ask to join and you let them in.",
  },
  {
    title: "Look and bid",
    text: "Everyone gets 8 cards, numbered 1 to 32. Say how many of the 8 tricks you will win.",
  },
  {
    title: "Play face down",
    text: "Take turns playing one card. When all four are down, they turn over and the highest wins.",
  },
  {
    title: "Score the hand",
    text: "Hit your bid to score; fall short and lose points. Then the next hand is dealt.",
  },
];

const examples = [
  { bid: 3, won: 5, result: "Made, 2 over", points: "+32", made: true },
  { bid: 4, won: 4, result: "Made exactly", points: "+40", made: true },
  { bid: 4, won: 2, result: "Missed", points: "−40", made: false },
];

export function LandingPage() {
  return (
    <div className="min-h-screen">
      <header className="border-line border-b">
        <div className="mx-auto flex max-w-[75rem] flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <Logo large />
          <nav aria-label="Main" className="flex items-center gap-1 text-base sm:gap-2">
            <a
              href="#how-to-play"
              className="hidden rounded-md px-3 py-2.5 text-soft hover:text-fg sm:block"
            >
              How to play
            </a>
            <a
              href="#scoring"
              className="hidden rounded-md px-3 py-2.5 text-soft hover:text-fg sm:block"
            >
              Scoring
            </a>
            <Link
              to="/play"
              className="inline-flex min-h-11 items-center rounded-[10px] border border-accent px-4.5 font-bold text-accent hover:bg-accent/10"
            >
              Play now
            </Link>
          </nav>
        </div>
      </header>

      <main>
        <section className="mx-auto flex max-w-[75rem] flex-wrap items-center gap-14 px-4 pt-14 pb-20 sm:px-6 sm:pt-18 sm:pb-22">
          <div className="flex min-w-0 flex-[1_1_28rem] flex-col gap-6.5">
            <h1 className="max-w-[11ch] font-extrabold text-5xl leading-[0.98] tracking-tighter sm:text-6xl lg:text-[76px]">
              Call your tricks. Then take them.
            </h1>
            <p className="max-w-[40ch] text-lg text-soft leading-relaxed sm:text-[21px]">
              A card game for four friends in the browser. Thirty-two numbered cards, eight tricks a
              hand, and a bid you have to live up to.
            </p>
            <div className="flex flex-wrap items-center gap-3.5">
              <Link to="/play" className={`${cta} shadow-[0_6px_0_var(--color-primary)]`}>
                Play now
              </Link>
              <span className="text-[15px] text-muted">
                No download, no sign-up. Pick a nickname and share a link.
              </span>
            </div>
          </div>
          <div className="flex min-w-0 flex-[1_1_28rem] justify-center">
            <TrickPreview />
          </div>
        </section>

        <section
          id="how-to-play"
          aria-labelledby="how-title"
          className="scroll-mt-6 border-line border-y bg-panel"
        >
          <div className="mx-auto flex max-w-[75rem] flex-col gap-9 px-4 py-18 sm:px-6">
            <h2 id="how-title" className="font-extrabold text-4xl tracking-tight sm:text-5xl">
              How a hand goes
            </h2>
            <ol className="grid grid-cols-[repeat(auto-fit,minmax(15rem,1fr))] gap-7">
              {steps.map((step, i) => (
                <li
                  key={step.title}
                  className="flex flex-col gap-3 border-accent border-t-3 pt-4.5"
                >
                  <span aria-hidden className="font-extrabold text-[44px] text-accent leading-none">
                    {i + 1}
                  </span>
                  <h3 className="font-extrabold text-[22px]">{step.title}</h3>
                  <p className="text-[17px] text-soft leading-normal">{step.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section
          id="scoring"
          aria-labelledby="scoring-title"
          className="mx-auto flex max-w-[75rem] scroll-mt-6 flex-wrap items-start gap-12 px-4 py-18 sm:px-6 sm:pb-22"
        >
          <div className="flex min-w-0 flex-[1_1_24rem] flex-col gap-4">
            <h2 id="scoring-title" className="font-extrabold text-4xl tracking-tight sm:text-5xl">
              Your bid is the score
            </h2>
            <p className="max-w-[46ch] text-lg text-soft leading-relaxed">
              Make your bid and you get 10 points for each trick you bid, plus 1 for every trick
              over. Fall short and you lose 10 for each trick you bid. Most points after the last
              hand wins.
            </p>
          </div>
          <table className="min-w-0 flex-[1_1_28rem] border-separate border-spacing-0 overflow-clip rounded-[14px] border border-line bg-panel text-base tabular [&_td]:border-line-soft [&_td]:border-b [&_td]:px-4 [&_td]:py-3 [&_th]:px-4 [&_th]:py-3 [&_tr:last-child_td]:border-b-0">
            <thead>
              <tr>
                <th
                  scope="col"
                  className="w-[22%] bg-raised text-left font-semibold text-muted text-sm"
                >
                  Bid
                </th>
                <th
                  scope="col"
                  className="w-[22%] bg-raised text-left font-semibold text-muted text-sm"
                >
                  Won
                </th>
                <th
                  scope="col"
                  className="w-[30%] bg-raised text-left font-semibold text-muted text-sm"
                >
                  Result
                </th>
                <th
                  scope="col"
                  className="w-[26%] bg-raised text-right font-semibold text-muted text-sm"
                >
                  Points
                </th>
              </tr>
            </thead>
            <tbody>
              {examples.map((e) => (
                <tr key={e.result}>
                  <td>{e.bid}</td>
                  <td>{e.won}</td>
                  <td>{e.result}</td>
                  <td
                    className={`text-right font-extrabold ${e.made ? "text-accent" : "text-coral"}`}
                  >
                    {e.points}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section aria-labelledby="cta-title" className="px-4 pb-18 sm:px-6">
          <div className="felt mx-auto flex max-w-[70rem] flex-wrap items-center justify-between gap-6 rounded-[40px] px-8 py-12 sm:px-12 sm:py-14">
            <div className="flex flex-col gap-2">
              <h2 id="cta-title" className="font-extrabold text-3xl tracking-tight sm:text-[42px]">
                Three friends away from a game
              </h2>
              <p className="text-lg text-soft">Create a room, send the link, and deal.</p>
            </div>
            <Link to="/play" className={cta}>
              Create a room
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-line border-t">
        <div className="mx-auto flex max-w-[75rem] flex-wrap items-center justify-between gap-3 px-4 py-6 text-[15px] text-muted sm:px-6">
          <p>Copyright © 2022. All rights reserved.</p>
          <p>
            Designed and developed by{" "}
            <a
              className="text-accent hover:text-accent-soft"
              href="https://github.com/saifulshihab"
              target="_blank"
              rel="noreferrer"
            >
              Saiful Islam Shihab
            </a>
          </p>
          <a
            className="text-accent hover:text-accent-soft"
            href={REPO_URL}
            target="_blank"
            rel="noreferrer"
          >
            Source code
          </a>
        </div>
      </footer>
    </div>
  );
}
